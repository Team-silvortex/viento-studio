// Run with Node 24 and VIENTO_CHROME_BIN or pass the Chrome executable as argv[2].
// Only the temporary copy of the bundled example is writable. The report lives
// in a separate fresh system temporary directory after the fixture is removed.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { API_PATHS, API_REQUEST_KEYS as keys } from '../../engine/document-contract.mjs';
import { runCommand } from '../lib/process.mjs';
import { transactionHash as hash } from '../lib/world-transaction-state.mjs';
import { serve } from './helpers.mjs';
import { fingerprint } from './helpers/world-behavior-create-fixture.mjs';
import { wait } from './helpers/world-build-browser.mjs';
import { editorPorts } from './helpers/platformer-editor.mjs';

const app = fileURLToPath(new URL('../../', import.meta.url));
const output = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-editor-workflow-'));
const report = { startedAt: new Date().toISOString(), node: process.version, steps: [], requests: [], dialogs: [], errors: [] };
const cleanup = [], fixture = { after: action => cleanup.push(action) };
const sourcePath = 'documents/scripts/checkpoint.txt';
const script = '#docList button[data-path*="scripts/checkpoint"]';
const character = '#docList button[data-path*="characters/traveler"]';
const source = '#docSourceEditor', filename = '#docCreatePathInput';
const state = "(await import('/web/modules/app-state.js')).appState";

async function inputs() {
  const names = ['scripts/tests/editor-workflow-smoke.mjs', 'scripts/tests/helpers.mjs',
    'scripts/tests/helpers/platformer-editor.mjs', 'scripts/tests/helpers/world-build-browser.mjs',
    'scripts/tests/helpers/world-behavior-create-fixture.mjs', 'scripts/lib/doc-api-service.mjs',
    'engine/document-contract.mjs', 'engine/source-draft.mjs', 'web/index.html',
    'web/modules/app-runtime.js', 'web/modules/app-state.js', 'web/modules/app-doc-service.js', 'web/modules/app-helpers.js'];
  for (const dir of ['engine', 'web/modules']) {
    for (const file of (await fs.readdir(path.join(app, dir))).sort()) {
      if (/^(?:app-)?editor-.*\.m?js$/.test(file)) names.push(dir + '/' + file);
    }
  }
  return Object.fromEntries(await Promise.all(names.map(async name => [name, hash(await fs.readFile(path.join(app, name)))])));
}

async function openBrowser(base, profile) {
  await fs.mkdir(profile);
  const chrome = spawn(process.argv[2] || process.env.VIENTO_CHROME_BIN || '/usr/bin/google-chrome', [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--user-data-dir=' + profile, '--remote-debugging-port=0', '--window-size=1440,1100', 'about:blank',
  ], { stdio: 'ignore' });
  await once(chrome, 'spawn');
  fixture.after(async () => {
    if (chrome.exitCode !== null || chrome.signalCode !== null) return;
    const exited = once(chrome, 'exit');
    chrome.kill();
    await exited;
  });
  let port;
  await wait(async () => {
    const file = await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '');
    port = file.split('\n')[0];
    return !!port;
  }, 'Chrome');
  const tabs = await fetch('http://127.0.0.1:' + port + '/json/list').then(r => r.json());
  const socket = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl);
  await once(socket, 'open');
  fixture.after(() => socket.close());
  const pending = new Map(), posts = new Map(), previews = [];
  let sequence = 0, loads = 0;
  const call = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++sequence;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  socket.addEventListener('message', event => {
    const { id, method, params, result, error } = JSON.parse(event.data);
    if (id) {
      const request = pending.get(id);
      pending.delete(id);
      if (error) request.reject(Error(error.message));
      else request.resolve(result);
    } else if (method === 'Runtime.exceptionThrown') report.errors.push(params.exceptionDetails);
    else if (method === 'Fetch.requestPaused') previews.push(params);
    else if (method === 'Page.loadEventFired') loads++;
    else if (method === 'Page.javascriptDialogOpening') {
      report.dialogs.push(params.type);
      void call('Page.handleJavaScriptDialog', { accept: false });
    } else if (method === 'Network.requestWillBeSent') {
      const req = params.request;
      if (req.method !== 'POST' || new URL(req.url).pathname !== API_PATHS.DOC) return;
      const data = JSON.parse(req.postData);
      const entry = { path: data[keys.path], expectedVersion: data[keys.expectedVersion], force: !!data[keys.force],
        create: !!data[keys.create], documentType: data[keys.documentType] };
      posts.set(params.requestId, entry);
      report.requests.push(entry);
    } else if (method === 'Network.responseReceived' && posts.has(params.requestId)) {
      posts.get(params.requestId).status = params.response.status;
    }
  });
  const evaluate = async expression => {
    const reply = await call('Runtime.evaluate', { expression: '(async () => (' + expression + '))()', awaitPromise: true, returnByValue: true });
    if (reply.exceptionDetails) throw Error(JSON.stringify(reply.exceptionDetails));
    return reply.result.value;
  };
  const el = selector => 'document.querySelector(' + JSON.stringify(selector) + ')';
  const ready = selector => wait(() => evaluate(el(selector) + '?.checkVisibility() && !' + el(selector) + '.disabled'), selector);
  const click = async selector => {
    await ready(selector);
    const point = await evaluate('((e) => { e.scrollIntoView({block:"nearest"}); const r=e.getBoundingClientRect();' +
      'const x=r.left+r.width/2, y=r.top+r.height/2; return e.contains(document.elementFromPoint(x,y)) && {x,y}; })(' + el(selector) + ')');
    assert.ok(point, 'Covered control ' + selector);
    for (const type of ['mousePressed', 'mouseReleased']) {
      await call('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 });
    }
  };
  const key = async (key, code, windowsVirtualKeyCode, modifiers = 0) => {
    for (const type of ['keyDown', 'keyUp']) await call('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode, modifiers });
  };
  const value = selector => evaluate(el(selector) + '.value');
  const fill = (selector, text, event = 'input') => evaluate('((e) => {e.value=' + JSON.stringify(text) +
    ';e.dispatchEvent(new Event(' + JSON.stringify(event) + ',{bubbles:true}));})(' + el(selector) + ')');
  const navigate = async reload => {
    const prior = loads;
    if (reload) await call('Page.reload', { ignoreCache: true });
    else await call('Page.navigate', { url: base + '/web/?mode=edit' });
    await wait(() => loads > prior, 'navigation');
    await wait(() => evaluate(state + '.editBackendAvailable'), 'editor startup');
  };
  await call('Runtime.enable');
  await call('Page.enable');
  await call('Network.enable');
  report.browser = (await call('Browser.getVersion')).product;
  // Only the first script preview is controlled. Edit and every later read use the real server.
  await call('Fetch.enable', { patterns: [{ urlPattern: base + API_PATHS.DOC + '*checkpoint.txt*' }] });
  await navigate(false);
  return { evaluate, click, ready, key, navigate, value, call, fill, previews };
}

async function exercise(browser, root, original) {
  const { evaluate, click, ready, key, navigate, value, call, fill } = browser;
  const { leaveEditor, savedIdle } = editorPorts(browser, { wait, fill });
  const readState = () => evaluate('((s) => ({path:s.activePath,dirty:s.editHasUnsavedChanges,editing:s.isEditing,' +
    'busy:s.isSaving||s.isRebuilding||s.isLoadingSource||s.isLoadingTemplate,version:s.activeEditSourceVersion,creating:s.isCreating}))(' + state + ')');
  const idle = () => wait(async () => !(await readState()).busy, 'idle editor');
  const authors = async () => Object.fromEntries(Object.entries(await fingerprint(root)).filter(([name]) => !name.startsWith('.viento/')));
  const openScript = async beforeEdit => {
    await click(script);
    if (beforeEdit) await beforeEdit();
    await click('#docEditBtn');
    await ready('#sourcePositionOpen');
    await savedIdle();
  };
  const insert = async text => {
    await evaluate("((e) => {e.focus();const at=e.value.indexOf('\\n');e.setSelectionRange(at,at);})(document.querySelector('#docSourceEditor'))");
    await call('Input.insertText', { text });
  };
  const save = () => key('s', 'KeyS', 83, 2);
  const file = path.join(root, sourcePath), baseline = await authors(), { requests, steps } = report;
  const display = text => text.replaceAll('\r\n', '\n');
  const assertDraft = async (content, dirty) => {
    const current = await readState();
    assert.equal(current.path, target);
    assert.equal(current.editing, true);
    assert.equal(current.dirty, dirty);
    assert.equal(await value(source), display(content));
  };

  await openScript(async () => {
    await wait(() => browser.previews.length, 'initial script preview');
    const [{ request, requestId }] = browser.previews;
    assert.equal(request.method, 'GET');
    const path = new URL(request.url).searchParams.get(keys.path);
    assert.ok(path.endsWith(sourcePath));
    const content = '# Older cached preview';
    const body = { ok: true, path, content, version: hash(content) };
    await call('Fetch.fulfillRequest', { requestId, responseCode: 200,
      responseHeaders: [{ name: 'Content-Type', value: 'application/json' }, { name: 'Cache-Control', value: 'no-store' }],
      body: Buffer.from(JSON.stringify(body)).toString('base64') });
    await wait(async () => await value(source) === content, 'old preview in the source surface');
    await call('Fetch.disable');
    assert.equal(browser.previews.length, 1);
    // Observe the synchronous focus event. Sampling after click misses a transient stale or dirty draft.
    await evaluate(`((s, e) => e.addEventListener('focus', () => {
      e.dataset.firstFocus = JSON.stringify({ value: e.value, dirty: s.editHasUnsavedChanges,
        editing: s.isEditing, version: s.activeEditSourceVersion });
    }, { once: true }))(${state}, document.querySelector('${source}'))`);
  });
  const { path: target, version } = await readState();
  const first = await evaluate(`JSON.parse(document.querySelector('${source}').dataset.firstFocus || 'null')`);
  assert.deepEqual(first, { value: display(original), dirty: false, editing: true, version: hash(original) });
  steps.push('Edit replaced an older preview with the verified script and its clean revision before the first focus event.');
  assert.match(target, /scripts\/checkpoint/);
  assert.equal(version, hash(original));
  await assertDraft(original, false);
  steps.push('A registered script opened clean with BOM, CRLF, Chinese, Japanese and non-BMP characters.');
  await insert(' # 编辑 / 変更');
  const edited = original.replace('\r', ' # 编辑 / 変更\r');
  for (const control of [character, '#docEditBtn']) {
    await click(control);
    await assertDraft(edited, true);
  }
  assert.deepEqual(report.dialogs, ['confirm', 'confirm']);
  assert.deepEqual(await authors(), baseline);
  assert.equal(requests.length, 0);
  steps.push('Declining the file switch and Return confirmations preserved the active draft and all author bytes.');
  await fill('#searchInput', 'no-match-editor-039-xyz');
  await wait(() => evaluate("document.querySelectorAll('#docList button[data-path]').length===0"), 'empty filter');
  await assertDraft(edited, true);
  await evaluate("document.querySelector('#docSourceEditor').focus()");
  await save();
  await savedIdle();
  await assertDraft(edited, false);
  const after = await authors();
  assert.deepEqual(after, { ...baseline, [sourcePath]: hash(edited) });
  assert.equal(requests.length, 1);
  assert.equal(requests[0].expectedVersion, version);
  assert.equal(requests[0].status, 200);
  steps.push('With an empty result list Ctrl+S wrote one script and preserved BOM and CRLF. Index refresh retained its selection.');
  await click('#searchClear');
  await ready(script + '.active');
  await leaveEditor();
  await click(character);
  await wait(async () => /characters\/traveler/.test((await readState()).path), 'character selection');
  await openScript();
  await assertDraft(edited, false);
  assert.equal((await readState()).version, hash(edited));
  steps.push('Clearing the filter restored the active marker. Switching away and reopening the script recovered its exact revision.');

  await insert(' # draft');
  const draft = edited.replace('\r', ' # draft\r');
  // Change just the on-disk fixture while the author is editing the earlier bytes.
  const external = edited.replace('extends Node', 'extends Node # external change');
  await fs.writeFile(file, external);
  const externalTree = await authors();
  const conflict = async () => {
    await click('#docSaveBtn');
    await ready('#docSaveConflictKeepBtn');
    assert.equal(requests.at(-1).status, 409);
    assert.equal(requests.at(-1).expectedVersion, hash(edited));
    assert.equal((await readState()).busy, true);
  };
  await conflict();
  await save();
  await click('#docSaveConflictKeepBtn');
  await idle();
  assert.equal(requests.length, 2);
  await assertDraft(draft, true);
  assert.deepEqual(await authors(), externalTree);
  steps.push('External edits caused a conflict. Ctrl+S in the dialog issued no extra request and Keep preserved the local draft.');
  await conflict();
  await click('#docSaveConflictForceBtn');
  await ready('#docSaveConflictDialogWarning');
  await click('#docSaveConflictCancelBtn');
  await idle();
  assert.equal(requests.length, 3);
  await assertDraft(draft, true);
  assert.deepEqual(await authors(), externalTree);
  steps.push('Cancelling the second overwrite confirmation sent no forced write and preserved both versions.');
  await conflict();
  await click('#docSaveConflictReloadBtn');
  await savedIdle();
  await assertDraft(external, false);
  assert.equal((await readState()).version, hash(external));
  assert.deepEqual(await authors(), externalTree);
  await leaveEditor();
  assert.equal(await evaluate("document.querySelector('#docContent').textContent"), external);
  await openScript();
  await assertDraft(external, false);
  assert.equal((await readState()).version, hash(external));
  assert.equal(requests.length, 4);
  steps.push('Reload showed the external bytes after leaving the editor. Reopening kept their clean revision without an extra write.');
  await insert(' # after reload');
  await click('#docSaveBtn');
  await savedIdle();
  assert.deepEqual(requests.map(r => r.status), [200, 409, 409, 409, 200]);
  assert.ok(requests.every(r => r.path.endsWith(sourcePath) && !r.force && !r.create));
  assert.equal(requests.at(-1).expectedVersion, hash(external));
  const final = external.replace('\r', ' # after reload\r');
  const beforeCreate = await authors();
  assert.deepEqual(beforeCreate, { ...baseline, [sourcePath]: hash(final) });
  report.originalAuthorFiles = Object.keys(baseline).length;
  steps.push('The next explicit save used the external revision. All other author files stayed byte-identical.');
  await navigate(true);
  await openScript();
  await assertDraft(final, false);
  steps.push('Reloading the page and reopening the script recovered the final document as a clean draft.');

  const openCreate = async () => {
    await leaveEditor();
    await click('#docCreateBtn');
    await wait(async () => (await readState()).creating, 'new draft');
    await idle();
    if (await value('#docCreateTypeSelect') !== 'script') {
      await fill('#docCreateTypeSelect', 'script', 'change');
      await idle();
    }
    await ready(filename);
  };
  await openCreate();
  const originalName = await value(filename), name = 'documents/scripts/session-roundtrip';
  assert.equal((await readState()).dirty, false);
  await fill(filename, name);
  assert.equal((await readState()).dirty, true);
  await click('#docCancelBtn');
  assert.equal(report.dialogs.length, 3);
  assert.equal(await value(filename), name);
  assert.equal((await readState()).creating, true);
  await fill(filename, originalName);
  assert.equal((await readState()).dirty, false);
  await click('#docCancelBtn');
  await idle();
  assert.equal((await readState()).creating, false);
  assert.equal((await readState()).path, target);
  assert.equal(report.dialogs.length, 3);
  assert.deepEqual(await authors(), beforeCreate);
  steps.push('A filename-only change prompted on Cancel. Restoring the name made Cancel prompt-free and returned to the original document.');
  await openCreate();
  await fill(filename, 'documents/scripts/');
  await save();
  await idle();
  assert.equal((await readState()).creating, true);
  assert.ok(await evaluate("document.querySelector('#docSaveBtn').disabled"));
  assert.equal(requests.length, 5);
  assert.deepEqual(await authors(), beforeCreate);
  steps.push('An incomplete filename blocked toolbar and keyboard saves without sending a request.');
  const template = await value(source);
  assert.ok(template.length);
  const added = '# 新建 / 追加 / new\n' + template;
  await fill(filename, name);
  await fill(source, added);
  await click(filename);
  await key('Enter', 'Enter', 13);
  await wait(async () => !(await readState()).creating, 'create accepted');
  await savedIdle();
  await ready('#docList button.active[data-path*="session-roundtrip"]');
  assert.equal((await readState()).editing, true);
  const newPath = name + '.txt', tree = await authors();
  assert.equal(requests.length, 6);
  assert.deepEqual(requests.at(-1), { path: newPath, expectedVersion: undefined, force: false, create: true, documentType: 'script', status: 200 });
  const registration = Object.keys(tree).find(k => !Object.hasOwn(beforeCreate, k) && /^metadata\/documents\/.+\.json$/.test(k));
  assert.ok(registration);
  const record = JSON.parse(await fs.readFile(path.join(root, registration), 'utf8'));
  assert.equal(record.sourcePath, newPath);
  assert.equal(record.documentType, 'script');
  assert.deepEqual(tree, { ...beforeCreate, [newPath]: hash(added), [registration]: tree[registration] });
  steps.push('Enter applied the template suffix, created one script and registered it once. Index refresh selected the new script.');
}

try {
  report.sources = await inputs();
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-editor-fixture-'));
  fixture.after(() => fs.rm(temporary, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  const root = path.join(temporary, 'author');
  await fs.cp(path.join(app, 'examples/scene-behaviors'), root, { recursive: true });
  const original = '\ufeff# 脚本 / 場景 😀\r\nextends Node\r\n\r\nfunc _ready() -> void:\r\n\tpass\r\n';
  await fs.writeFile(path.join(root, sourcePath), original);
  const env = { ...process.env, VIENTO_APP_ROOT: app, VIENTO_WORKSPACE_ROOT: root,
    XDG_CACHE_HOME: path.join(temporary, 'cache'), XDG_CONFIG_HOME: path.join(temporary, 'config'),
    XDG_DATA_HOME: path.join(temporary, 'data') };
  delete env.VIENTO_SESSION_TOKEN;
  delete env.VIENTO_PREFERENCES_PATH;
  const build = await runCommand(process.execPath, [path.join(app, 'scripts/ops/rebuild.mjs')], { cwd: app, env });
  assert.equal(build.code, 0, build.stderr);
  const base = await serve(fixture, app, env);
  await exercise(await openBrowser(base, path.join(temporary, 'chrome')), root, original);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(await inputs(), report.sources);
  report.sourceSnapshotUnchanged = true;
} catch (error) {
  report.failure = error.stack || String(error);
  process.exitCode = 1;
} finally {
  for (const action of cleanup.reverse()) {
    try { await action(); }
    catch (error) { report.errors.push(String(error)); process.exitCode = 1; }
  }
  report.finishedAt = new Date().toISOString();
  report.ok = !report.failure && !report.errors.length;
  await fs.writeFile(path.join(output, 'browser.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ ok: report.ok, output, steps: report.steps.length, failure: report.failure }));
}
