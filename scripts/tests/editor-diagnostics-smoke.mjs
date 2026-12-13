// Use the actual editor and Settings dialog. The first two attempts use
// staged responses for both catalog URLs. The server supplies the recovered index.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { serve, write } from './helpers.mjs';
import { wait } from './helpers/world-build-browser.mjs';
import { transactionHash } from '../lib/world-transaction-state.mjs';
import { PROJECT_DEFAULTS } from '../lib/project-layout.mjs';
import { registerWorkspace } from '../lib/workspace.mjs';

const app = fileURLToPath(new URL('../../', import.meta.url));
const output = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-diagnostics-report-'));
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-diagnostics-test-'));
const cleanup = [], fixture = { after: action => cleanup.push(action) };
const report = { startedAt: new Date().toISOString(), node: process.version, steps: [], errors: [], writes: [], requests: [] };
const root = path.join(temporary, 'project');
const doc = { category: 'note', path: 'note/one', sourcePath: 'documents/notes/one.md', name: 'Dawn', content: 'A quiet morning.\n' };

async function workspace() {
  const documentTypes = [{ id: 'note', label: 'Notes', directory: 'notes', parserProfile: 'structured', template: 'note.md' }];
  const workspace = { format: 'viento-workspace', version: 3, id: randomUUID(), createdAt: 0, name: 'Production',
    paths: PROJECT_DEFAULTS.paths, assetStores: PROJECT_DEFAULTS.assetStores, documentTypes };
  await write(root, 'workspace.json', JSON.stringify(workspace));
  await write(root, 'templates/note.md', '# New\n');
  await write(root, doc.sourcePath, doc.content);
  await registerWorkspace(root);
  await write(root, '.viento/cache/indexes/documents.json', JSON.stringify({ workspace, docs: [doc], count: 1 }));
  return serve(fixture, app, { VIENTO_APP_ROOT: app, VIENTO_WORKSPACE_ROOT: root,
    XDG_CONFIG_HOME: path.join(root, '.config'), XDG_CACHE_HOME: path.join(root, '.cache'), XDG_DATA_HOME: path.join(root, '.data') });
}

async function launch() {
  const profile = path.join(temporary, 'profile');
  const chrome = spawn(process.argv[2] || process.env.VIENTO_CHROME_BIN || '/usr/bin/google-chrome', [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--user-data-dir=' + profile, '--remote-debugging-port=0', '--window-size=1440,1080', 'about:blank',
  ], { stdio: 'ignore' });
  await once(chrome, 'spawn');
  fixture.after(async () => {
    if (chrome.exitCode !== null || chrome.signalCode !== null) return;
    const exited = once(chrome, 'exit'); chrome.kill(); await exited;
  });
  let port;
  await wait(async () => {
    port = (await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '')).split('\n')[0];
    return !!port;
  }, 'Chrome');
  const pages = await fetch('http://127.0.0.1:' + port + '/json/list').then(r => r.json());
  const socket = new WebSocket(pages.find(page => page.type === 'page').webSocketDebuggerUrl);
  await once(socket, 'open');
  fixture.after(() => socket.close());
  const pending = new Map(), requests = [];
  let next = 0;
  const call = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++next;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  socket.addEventListener('message', event => {
    const { id, result, error, method, params } = JSON.parse(event.data);
    if (id) {
      const task = pending.get(id); pending.delete(id);
      if (error) task.reject(Error(error.message)); else task.resolve(result);
    } else if (method === 'Runtime.exceptionThrown') report.errors.push(params.exceptionDetails);
    else if (method === 'Fetch.requestPaused') requests.push(params);
    else if (method === 'Network.requestWillBeSent' && !['GET', 'HEAD', 'OPTIONS'].includes(params.request.method)) report.writes.push(new URL(params.request.url).pathname);
  });
  await call('Page.enable'); await call('Runtime.enable'); await call('Network.enable');
  report.browser = (await call('Browser.getVersion')).product;
  const evaluate = async expression => {
    const reply = await call('Runtime.evaluate', { expression: '(async () => (' + expression + '))()', awaitPromise: true, returnByValue: true });
    if (reply.exceptionDetails) throw Error(JSON.stringify(reply.exceptionDetails));
    return reply.result.value;
  };
  return { call, evaluate, requests };
}

async function exercise({ call, evaluate, requests }, base) {
  const el = selector => 'document.querySelector(' + JSON.stringify(selector) + ')';
  const click = async selector => {
    await wait(() => evaluate(el(selector) + '?.checkVisibility() && !' + el(selector) + '.disabled'), selector);
    await evaluate(el(selector) + '.click()');
  };
  const visible = selector => evaluate(el(selector) + '?.checkVisibility()');
  const content = selector => evaluate(el(selector) + '.textContent');
  const language = async value => {
    await click('#settingsBtn');
    await wait(() => visible('#languageSelect'), 'language menu');
    await evaluate('((s)=>{s.value=' + JSON.stringify(value) + ';s.dispatchEvent(new Event("change",{bubbles:true}))})(' + el('#languageSelect') + ')');
    await click('#settingsDialog button[type="submit"]');
    assert.equal(await evaluate(el('#languageSelect') + '.value'), value);
  };

  const retry = '#docLoadRetryBtn', errors = '#runtimeErrorList';
  const count = () => evaluate('document.querySelectorAll("#runtimeErrorList .runtime-error-item").length');
  const paths = ['/web/data/index.json', '/data/index.json'];
  const { steps } = report;
  await call('Fetch.enable', { patterns: paths.map(path => ({ urlPattern: base + path + '*' })) });
  await call('Page.navigate', { url: base + '/web/?mode=edit' });
  let next = 0;
  async function read(path) {
    await wait(() => requests[next], 'index request ' + (next + 1));
    const { request, requestId } = requests[next++], url = new URL(request.url);
    assert.equal(request.method, 'GET');
    assert.equal(url.pathname, path);
    report.requests.push({ path, cacheBust: url.searchParams.has('_cacheBust') });
    return { requestId, url };
  }
  async function fail(status, code) {
    for (const path of paths) {
      const { requestId, url } = await read(path);
      assert.equal(url.searchParams.has('_cacheBust'), false);
      const body = { errorCode: code, requestId: 'read-' + next, message: 'Controlled index failure' };
      await call('Fetch.fulfillRequest', { requestId, responseCode: status,
        responseHeaders: [{ name: 'Content-Type', value: 'application/json' }, { name: 'Retry-After', value: '9' }],
        body: Buffer.from(JSON.stringify(body)).toString('base64') });
    }
    await wait(() => visible(retry), 'retry button');
    assert.match(await content(errors), new RegExp(code));
  }
  await fail(503, 'catalog_offline');
  assert.equal(await content(retry), '重试加载');
  assert.equal(await count(), 1);
  assert.match(await content(errors), /read-2/);
  steps.push('The primary index and fallback both failed. The editor showed one diagnostic with the final request ID and a normal retry.');

  await language('en');
  assert.equal(await content('#runtimeErrorPanelTitle'), 'Recent errors');
  assert.equal(await content(retry), 'Retry');
  assert.match(await content('#status'), /Loading failed/);
  assert.equal(requests.length, 2);
  steps.push('Switching to English in Settings relabeled the failure and retry button without requesting the index again.');

  await click(retry);
  await fail(429, 'catalog_busy');
  assert.equal(await count(), 2);
  assert.equal(await content(retry), 'Clear cache and retry');
  assert.match(await content('#status'), /9 seconds/);
  await evaluate('Array.from(document.querySelectorAll(".runtime-error-code-summary-item")).find(b=>b.textContent.includes("catalog_offline")).click()');
  assert.equal(await count(), 1);
  const item = errors + ' .runtime-error-item';
  assert.match(await content(item), /read-2/);
  assert.doesNotMatch(await content(item), /read-4/);
  steps.push('The rate-limit hint retained the nine-second interval and offered a cache-clearing retry. Filtering by the first code left only its matching row.');

  await language('ja');
  assert.equal(await content('#runtimeErrorPanelTitle'), '最近のエラー');
  assert.equal(await content(retry), 'キャッシュを消去して再試行');
  assert.match(await content('#status'), /9 秒後/);
  assert.equal(await count(), 1);
  assert.match(await content(item), /read-2/);
  await click('.runtime-error-code-summary-clear');
  assert.equal(await count(), 2);
  assert.match(await content(errors), /read-4/);
  assert.equal(requests.length, 4);
  steps.push('Switching to Japanese retained the filter and force-retry choice. Clearing the filter restored both records.');

  await click(retry);
  const { requestId, url } = await read(paths[0]);
  assert.match(url.searchParams.get('_cacheBust') || '', /^\d+$/, 'the force retry must bypass the old index');
  assert.equal(await visible(retry), false);
  await language('en');
  assert.equal(await content('#status'), 'Loading document index…');
  assert.equal(requests.length, 5);
  steps.push('The forced retry issued one cache-busted read. Switching language during that read preserved the loading state.');

  await call('Fetch.continueRequest', { requestId });
  await wait(() => evaluate(el('#docTitle') + '.textContent===' + JSON.stringify(doc.name)), 'recovered index');
  assert.match(await content('#docContent'), /A quiet morning/);
  assert.equal(await visible(retry), false);
  assert.doesNotMatch(await content('#status'), /Loading|failed|catalog_offline|catalog_busy/);
  assert.equal(await count(), 2);
  await click('#runtimeErrorClearBtn');
  assert.equal(await visible('#runtimeErrorPanel'), false);
  assert.equal(await count(), 0);
  assert.equal(await content('#docTitle'), doc.name);
  assert.equal(requests.length, 5);
  steps.push('The real server restored the document. Clearing the error history hid the panel and kept the selected document.');

  assert.equal(await fs.readFile(path.join(root, doc.sourcePath), 'utf8'), doc.content);
  assert.deepEqual(report.writes, []);
  assert.deepEqual(report.errors, []);
  steps.push('The source remained byte-identical. No write request or uncaught exception occurred.');
}

async function inputs() {
  const sources = ['scripts/tests/editor-diagnostics-smoke.mjs', 'scripts/tests/helpers.mjs',
    'scripts/tests/helpers/world-build-browser.mjs', 'web/index.html', 'web/app.js', 'web/i18n/index.js', 'web/i18n/settings.js', 'web/i18n/en.js', 'web/i18n/ja.js'];
  for (const dir of ['web/modules', 'engine']) {
    for (const file of (await fs.readdir(path.join(app, dir))).sort()) {
      if (/^(?:app-)?(?:doc-service\.|services\.|diagnostic|request-|index-|document-|editor-|runtime|state\.|helpers\.|catalog-)/.test(file)) sources.push(dir + '/' + file);
    }
  }
  return Object.fromEntries(await Promise.all(sources.map(async file => [file, transactionHash(await fs.readFile(path.join(app, file)))])));
}

try {
  report.sources = await inputs();
  const base = await workspace();
  await exercise(await launch(), base);
  assert.deepEqual(await inputs(), report.sources);
  report.sourceSnapshotUnchanged = true;
} catch (error) {
  report.failure = error.stack || String(error);
  process.exitCode = 1;
} finally {
  for (const action of cleanup.reverse()) {
    try { await action(); } catch (error) { report.errors.push(String(error)); process.exitCode = 1; }
  }
  await fs.rm(temporary, { recursive: true, force: true, maxRetries: 6 });
  report.finishedAt = new Date().toISOString();
  report.ok = !report.failure && !report.errors.length;
  await fs.writeFile(path.join(output, 'browser.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ ok: report.ok, output, steps: report.steps.length, failure: report.failure }));
}
