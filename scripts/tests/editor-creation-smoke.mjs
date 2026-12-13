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

const app = fileURLToPath(new URL('../../', import.meta.url));
const output = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-editor-creation-'));
const report = { startedAt: new Date().toISOString(), node: process.version, steps: [], writes: [], dialogs: [], templates: [], fields: [], errors: [] };
const cleanup = [], fixture = { after: action => cleanup.push(action) };
const script = '#docList button[data-path*="scripts/checkpoint"]';
const created = '#docList button[data-path*="draft-journey"]';
const typeSelect = '#docCreateTypeSelect', name = 'documents/characters/draft-journey';
const template = '\ufeff# 角色 / Actor 😀\r\n\r\n## 资料\r\n姓名： 旅人  \r\n职业：向导\r\n\r\n黎明时出发。  \r\n';
const source = '#docSourceEditor', filename = '#docCreatePathInput';
const state = "(await import('/web/modules/app-state.js')).appState";

async function inputs() {
  const names = ['scripts/tests/editor-creation-smoke.mjs', 'scripts/tests/helpers.mjs',
    'scripts/tests/helpers/world-build-browser.mjs',
    'scripts/tests/helpers/world-behavior-create-fixture.mjs', 'scripts/lib/doc-api-service.mjs',
    'engine/document-contract.mjs', 'engine/source-draft.mjs', 'web/index.html',
    'web/modules/app-field-editor.js', 'web/modules/app-field-draft.js', 'web/modules/app-services.js',
    'examples/scene-behaviors/workspace.json', 'examples/scene-behaviors/templates/script.txt',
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
  const pending = new Map(), posts = new Map();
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
    else if (method === 'Page.loadEventFired') loads++;
    else if (method === 'Page.javascriptDialogOpening') {
      report.dialogs.push(params.type);
      void call('Page.handleJavaScriptDialog', { accept: false });
    } else if (method === 'Network.requestWillBeSent') {
      const req = params.request;
      const url = new URL(req.url);
      if (req.method === 'GET' && url.pathname.startsWith('/templates/')) report.templates.push(url.pathname);
      if (req.method !== 'POST') return;
      if (url.pathname === API_PATHS.FIELDS) {
        const { sourcePath, documentType } = JSON.parse(req.postData);
        report.fields.push({ sourcePath, documentType });
      }
      if (url.pathname !== API_PATHS.DOC) return;
      const data = JSON.parse(req.postData);
      const entry = { path: data[keys.path], expectedVersion: data[keys.expectedVersion], force: !!data[keys.force],
        create: !!data[keys.create], documentType: data[keys.documentType] };
      posts.set(params.requestId, entry);
      report.writes.push(entry);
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
  const fill = async (selector, text) => {
    await ready(selector);
    await evaluate('((e) => { e.focus(); e.select(); })(' + el(selector) + ')');
    await call('Input.insertText', { text });
  };
  const choose = async id => {
    await ready(typeSelect);
    await evaluate('((e) => { e.value=' + JSON.stringify(id) +
      '; e.dispatchEvent(new Event("change",{bubbles:true})); })(' + el(typeSelect) + ')');
  };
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
  await navigate(false);
  return { evaluate, click, ready, key, navigate, value, choose, fill };
}

async function exercise({ evaluate, click, ready, key, navigate, value, choose, fill }, root) {
  const { steps, writes } = report;
  const file = name + '.md';
  const authors = async () => Object.fromEntries(Object.entries(await fingerprint(root)).filter(([name]) => !name.startsWith('.viento/')));
  const before = await authors();
  const display = text => text.replaceAll('\r\n', '\n');
  const mode = kind => wait(() => evaluate(state + '.editInputMode===' + JSON.stringify(kind)), kind);
  const idle = () => wait(() => evaluate('((s)=>!s.isSaving&&!s.isRebuilding&&!s.isLoadingSource&&!s.isLoadingTemplate&&!s.isLoadingFields)(' + state + ')'), 'idle editor');
  const select = async id => { await choose(id); await idle(); };
  const field = '#docFieldEditor .doc-field-input[aria-label*="姓名"]';
  const assertOpen = async expected => {
    await ready(source);
    await idle();
    assert.equal(await value(source), display(expected));
    assert.equal(await evaluate(state + '.activeEditSourceVersion'), hash(expected));
    assert.equal(await evaluate(state + '.editHasUnsavedChanges'), false);
  };

  await click(script);
  await click('#docCreateBtn');
  await ready(filename);
  await idle();
  assert.equal(await value(typeSelect), 'script');
  assert.equal(await value(source), display(await fs.readFile(path.join(root, 'templates/script.txt'), 'utf8')));
  assert.match(await value(filename), /^documents\/scripts\/[^/]+\.txt$/);
  steps.push('New inherited the script type, directory and file extension from the selected document.');

  await select('character');
  assert.equal(await value(typeSelect), 'character');
  assert.match(await value(filename), /^documents\/characters\/[^/]+\.md$/);
  assert.equal(await value(source), display(template));
  assert.equal(await evaluate(state + '.editHasUnsavedChanges'), false);
  assert.deepEqual(report.templates, ['/templates/script.txt', '/templates/character.md']);
  steps.push('A clean type switch loaded the project Markdown template and replaced the suggested path.');

  await fill(filename, 'documents/characters/../draft.md');
  assert.equal(await evaluate('document.querySelector("#docSaveBtn").disabled'), true);
  await key('s', 'KeyS', 83, 2);
  await idle();
  assert.ok(await evaluate('document.querySelector("#docCreatePathInput").classList.contains("is-invalid")'));
  assert.equal(writes.length, 0);
  await fill(filename, name);
  await ready('#docSaveBtn');
  assert.equal(await evaluate(state + '.editHasUnsavedChanges'), true);
  steps.push('An invalid path blocked toolbar and keyboard saves. A valid filename restored Save and marked the draft dirty.');

  await click('#docEditFieldModeBtn');
  await ready(field);
  assert.equal(await value(field), '旅人');
  const changed = template.replace('旅人', '小春 / はる 😀');
  await fill(field, '小春 / はる 😀');
  await select('script');
  assert.deepEqual(report.dialogs, ['confirm']);
  assert.equal(await value(typeSelect), 'character');
  assert.equal(await value(filename), name);
  assert.equal(await value(field), '小春 / はる 😀');
  await mode('fields');
  await click('#docEditSourceModeBtn');
  await mode('source');
  assert.equal(await value(source), display(changed));
  assert.deepEqual(await authors(), before);
  assert.equal(writes.length, 0);
  steps.push('Declining a second type switch preserved the path and field draft. Source showed only the changed value.');

  await click('#docSaveBtn');
  await wait(() => evaluate('!' + state + '.isCreating'), 'created document');
  await assertOpen(changed);
  await ready(created + '.active');
  assert.deepEqual(writes, [{ path: file, expectedVersion: undefined, force: false, create: true, documentType: 'character', status: 200 }]);
  const after = await authors();
  const record = Object.keys(after).find(k => !Object.hasOwn(before, k) && /^metadata\/documents\/.+\.json$/.test(k));
  assert.ok(record);
  const registered = JSON.parse(await fs.readFile(path.join(root, record), 'utf8'));
  assert.equal(registered.sourcePath, file);
  assert.equal(registered.documentType, 'character');
  assert.deepEqual(after, { ...before, [file]: hash(changed), [record]: after[record] });
  steps.push('Save appended the template suffix, created one file and one registration and selected its exact revision.');

  await navigate(true);
  await click(created);
  await click('#docEditBtn');
  await assertOpen(changed);
  await click('#docEditBlockModeBtn');
  await mode('blocks');
  const block = '#docBlockEditor textarea[data-block-index="2"]';
  assert.equal(await value(block), '黎明时出发。  ');
  await fill(block, '日出时出发。  ');
  await click('#docEditFieldModeBtn');
  await ready(field);
  assert.equal(await value(field), '小春 / はる 😀');
  await fill(field, '晴');
  await click('#docEditSourceModeBtn');
  await mode('source');
  const final = changed.replace('黎明', '日出').replace('小春 / はる 😀', '晴');
  assert.equal(await value(source), display(final));
  assert.equal(writes.length, 1);
  const target = { sourcePath: file, documentType: 'character' };
  assert.deepEqual(report.fields, [target, target]);
  steps.push('After reload, paragraph and field edits flowed into the same source without an implicit write.');

  await click('#docSaveBtn');
  await assertOpen(final);
  assert.equal(writes.length, 2);
  assert.equal(writes[1].expectedVersion, hash(changed));
  assert.equal(writes[1].create, false);
  assert.equal(writes[1].force, false);
  assert.equal(writes[1].status, 200);
  assert.ok(writes[1].path.endsWith(file));
  assert.equal(await fs.readFile(path.join(root, file), 'utf8'), final);
  assert.deepEqual(await authors(), { ...after, [file]: hash(final) });
  assert.deepEqual(report.dialogs, ['confirm']);
  steps.push('The guarded update preserved the BOM, CRLF endings, whitespace and all other files.');
}

try {
  report.sources = await inputs();
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-creation-copy-'));
  fixture.after(() => fs.rm(temporary, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  const root = path.join(temporary, 'author');
  await fs.cp(path.join(app, 'examples/scene-behaviors'), root, { recursive: true });
  await fs.writeFile(path.join(root, 'templates/character.md'), template);
  const env = { ...process.env, VIENTO_APP_ROOT: app, VIENTO_WORKSPACE_ROOT: root,
    XDG_CACHE_HOME: path.join(temporary, 'cache'), XDG_CONFIG_HOME: path.join(temporary, 'config'),
    XDG_DATA_HOME: path.join(temporary, 'data') };
  delete env.VIENTO_SESSION_TOKEN;
  delete env.VIENTO_PREFERENCES_PATH;
  const build = await runCommand(process.execPath, [path.join(app, 'scripts/ops/rebuild.mjs')], { cwd: app, env });
  assert.equal(build.code, 0, build.stderr);
  const base = await serve(fixture, app, env);
  await exercise(await openBrowser(base, path.join(temporary, 'chrome')), root);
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
