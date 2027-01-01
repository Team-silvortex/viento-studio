import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { request, serve } from '../helpers.mjs';
import { fingerprint } from './world-behavior-create-fixture.mjs';
import { runCommand } from '../../lib/process.mjs';
import { API_PATHS, API_REQUEST_KEYS } from '../../../engine/document-contract.mjs';
import { PROJECT_BUILD_API_PATH } from '../../../engine/project-build-contract.mjs';

const source = fileURLToPath(new URL('../../../', import.meta.url));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

export async function wait(check, label) {
  for (const until = Date.now() + 20000; Date.now() < until; await delay(50)) if (await check()) return;
  throw Error('Timed out waiting for ' + label);
}

async function openEditor(base, profile, fixture, output, report, checkIndexStartup, confirmDialog) {
  await fs.mkdir(profile);
  const chrome = spawn(process.argv[2] || '/usr/bin/google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu',
    '--no-first-run', '--no-default-browser-check', '--user-data-dir=' + profile, '--remote-debugging-port=0',
    '--window-size=1440,1080', 'about:blank'], { stdio: 'ignore' });
  fixture.after(async () => {
    if (chrome.exitCode !== null || chrome.signalCode !== null) return;
    const exited = once(chrome, 'exit'); chrome.kill(); await exited;
  });
  let port;
  await wait(async () => {
    try { port = (await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; return !!port; }
    catch { return false; }
  }, 'Chrome');
  const tabs = await fetch('http://127.0.0.1:' + port + '/json/list').then(response => response.json());
  const socket = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl);
  await once(socket, 'open'); fixture.after(() => socket.close());
  const pending = new Map(), posts = new Map();
  let sequence = 0, pausedRequest;
  const call = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++sequence; pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  socket.addEventListener('message', event => {
    const { id, method, params, error, result } = JSON.parse(event.data);
    if (id) {
      const target = pending.get(id); pending.delete(id);
      if (error) target.reject(Error(error.message)); else target.resolve(result);
    } else if (method === 'Runtime.exceptionThrown') report.errors.push(params.exceptionDetails);
    else if (method === 'Page.javascriptDialogOpening' && confirmDialog) {
      const accept = confirmDialog({ type: params.type, message: params.message }) === true;
      void call('Page.handleJavaScriptDialog', { accept }).catch(error => report.errors.push(String(error)));
    }
    else if (method === 'Fetch.requestPaused') pausedRequest = { requestId: params.requestId, status: params.responseStatusCode };
    else if (method === 'Network.requestWillBeSent') {
      const req = params.request;
      if (req.method !== 'POST') return;
      const pathname = new URL(req.url).pathname;
      if (pathname === '/api/leselang/apply' && report.applies) {
        const fields = Object.keys(JSON.parse(req.postData)), apply = { fields };
        posts.set(params.requestId, apply); report.applies.push(apply);
      }
      if (pathname === API_PATHS.DOC && report.saves) {
        const { [API_REQUEST_KEYS.path]: source, [API_REQUEST_KEYS.expectedVersion]: expectedVersion,
          [API_REQUEST_KEYS.force]: force, [API_REQUEST_KEYS.create]: create } = JSON.parse(req.postData);
        const save = { source, guarded: Boolean(expectedVersion), forced: force === true, ...(create === true ? { create } : {}) };
        posts.set(params.requestId, save); report.saves.push(save);
      }
      if (pathname !== PROJECT_BUILD_API_PATH) return;
      const entry = { requestId: params.requestId, payload: JSON.parse(req.postData) };
      posts.set(params.requestId, entry); report.posts.push(entry);
    } else if (method === 'Network.responseReceived' && posts.has(params.requestId)) {
      posts.get(params.requestId).status = params.response.status;
    } else if (method === 'Network.loadingFinished' && posts.has(params.requestId)) {
      posts.get(params.requestId).finished = true;
    }
  });
  const evaluate = async expression => {
    const reply = await call('Runtime.evaluate', { expression: '(async () => (' + expression + '))()', awaitPromise: true, returnByValue: true });
    if (reply.exceptionDetails) throw Error(JSON.stringify(reply.exceptionDetails));
    return reply.result.value;
  };
  const el = selector => 'document.querySelector(' + JSON.stringify(selector) + ')';
  const ready = selector => wait(() => evaluate(el(selector) + '?.checkVisibility() && !' + el(selector) + '.disabled'), selector);
  const click = async selector => { await ready(selector); await evaluate(el(selector) + '.click()'); };
  const capture = async name => {
    const result = await call('Page.captureScreenshot', { format: 'png' });
    await fs.writeFile(path.join(output, name), Buffer.from(result.data, 'base64')); report.screenshots.push(name);
  };
  await call('Runtime.enable'); await call('Page.enable'); await call('Network.enable');
  report.browser = (await call('Browser.getVersion')).product;
  // Stop only the first project index request in this disposable editor.
  // At this point the host has advertised World but no workspace is bound.
  if (checkIndexStartup) await call('Fetch.enable', { patterns: [{ urlPattern: base + '/web/data/index.json*' }] });
  await call('Page.navigate', { url: base + '/web/?mode=edit' });
  if (checkIndexStartup) {
    await wait(() => pausedRequest, 'initial project index');
    const early = await evaluate("document.getElementById('worldBrowserBtn').checkVisibility()");
    await call('Fetch.continueRequest', { requestId: pausedRequest.requestId });
    await call('Fetch.disable');
    assert.equal(early, false, 'World appeared before the editor knew its workspace');
    await ready('#worldBrowserBtn');
    report.checks.push('World stayed hidden while the initial index was pending and became available once the project loaded.');
  }
  // Hold the real apply reply only in this disposable tab. Never replace
  // the request or its reply. The editor must handle a later writer.
  async function duringReply(pattern, submit, afterCommit) {
    pausedRequest = null;
    await call('Fetch.enable', { patterns: [{ urlPattern: base + pattern, requestStage: 'Response' }] });
    try {
      await submit();
      await wait(() => pausedRequest, 'response for ' + pattern);
      assert.equal(pausedRequest.status, 200);
      await afterCommit();
    } finally {
      try {
        if (pausedRequest) await call('Fetch.continueRequest', { requestId: pausedRequest.requestId });
      } finally { await call('Fetch.disable'); }
    }
  }
  const duringAppliedReply = (submit, check) => duringReply('/api/leselang/apply', submit, check);
  const duringIndexReply = (submit, check) => duringReply('/web/data/index.json*', submit, check);
  const duringMemberReply = (id, submit, check) => duringReply('/api/world?command=object.actions&objectId=' + id + '&*', submit, check);
  const duringRegistrationReply = (id, submit, check) => duringReply('/api/world?command=object.inspect&objectId=' + id + '&*', submit, check);
  return { call, evaluate, ready, click, capture, duringAppliedReply, duringIndexReply, duringMemberReply, duringRegistrationReply };
}

// Both tests use the ordinary HTTP editor and compare its actual requests with
// a native VM read. Only a test that opts in may use a configured engine.
export async function openBuildEditor({ app = source, fixture, temporary, author, output, report, generate = false, checkIndexStartup = false, confirmDialog }) {
  const authors = async () => Object.fromEntries(Object.entries(await fingerprint(author)).filter(([file]) => !file.startsWith('.viento/')));
  const env = { ...process.env, VIENTO_APP_ROOT: app, VIENTO_WORKSPACE_ROOT: author, VIENTO_EXECUTION_BACKEND: 'org.viento.godot4',
    VIENTO_GODOT_BIN: generate ? process.env.VIENTO_GODOT_BIN : '', VIENTO_BEVY_BIN: '', VIENTO_DISABLE_PROJECT_BUILD: '0',
    XDG_CACHE_HOME: path.join(temporary, 'cache'), XDG_CONFIG_HOME: path.join(temporary, 'config'), XDG_DATA_HOME: path.join(temporary, 'data') };
  delete env.VIENTO_SESSION_TOKEN; delete env.VIENTO_PREFERENCES_PATH;
  assert.ok(env.VIENTO_LESELANG_WORKER, 'Set VIENTO_LESELANG_WORKER to the prepared native worker');
  report.workerSha256 = hash(await fs.readFile(env.VIENTO_LESELANG_WORKER));
  const rebuild = await runCommand(process.execPath, [path.join(app, 'scripts/ops/rebuild.mjs')], { cwd: app, env });
  assert.equal(rebuild.code, 0, rebuild.stderr);
  const base = await serve(fixture, app, env);
  const state = async () => (await request(base, PROJECT_BUILD_API_PATH + '?raw=0')).data;
  const initial = await state();
  assert.equal(initial.supported, true); assert.equal(initial.available, generate); assert.equal(initial.job, null);
  report.before = await authors();
  const browser = await openEditor(base, path.join(temporary, 'chrome'), fixture, output, report, checkIndexStartup, confirmDialog);
  const { evaluate, ready, click } = browser;
  const active = () => evaluate("(await import('/web/modules/app-state.js')).appState.activePath");
  const review = '[data-action-id="build.plan"] button[data-build-review]';
  const posts = () => report.posts.filter(row => row.payload.action === 'plan');
  const lese = async input => {
    const result = await evaluate("(await import('/web/modules/app-doc-service.js')).requestLeselangControl(" + JSON.stringify({ action: 'run', ...input }) + ')');
    assert.equal(result.status, 'verified'); assert.deepEqual(result.proposals, []); assert.equal(result.report.effects, 1);
    return JSON.parse(result.report.result.value);
  };

  async function select(objectId, source, kind) {
    const count = posts().length;
    await ready('#worldRefresh');
    await evaluate("(() => {const s = document.querySelector('#worldSearch'); s.value = " + JSON.stringify(objectId)
      + "; s.dispatchEvent(new Event('input', { bubbles: true })); })()");
    await click('#worldObjects button.world-object');
    if (await evaluate("document.querySelector('#worldObjectActionList').hidden")) await click('#worldObjectActions');
    await ready(review);
    assert.equal(posts().length, count);
    return commandFor(objectId, source, kind);
  }
  async function commandFor(objectId, source, kind) {
    const count = posts().length, last = (await state()).job?.id;
    const { status, data } = await request(base, '/api/world?' + new URLSearchParams({ command: 'object.actions', objectId }));
    assert.equal(status, 200); assert.equal(data.targetKind, kind); assert.equal(data.objectId, objectId);
    const { worldId, revision, sourceRevision } = data;
    assert.equal(sourceRevision, 'sha256:' + hash(await fs.readFile(path.join(author, source))));
    const command = await lese({ scope: 'object-actions', source: 'fn main(id: string) = studio.object.build_review(object_id: id)',
      arguments: { id: objectId }, expectedWorldId: worldId, expectedRevision: revision });
    assert.deepEqual(command, { action: 'plan', targetId: objectId, selection: { worldId, revision, objectId, sourceRevision } });
    assert.equal(posts().length, count); assert.equal((await state()).job?.id, last);
    return command;
  }
  return { ...browser, state, authors, active, review, posts, lese, select, commandFor };
}
