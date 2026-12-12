// A selected World document can produce a reading copy while a different source
// stays open. Drive the real HTTP editor, native Lese worker and Chrome download.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import yauzl from 'yauzl';
import { request, serve } from './helpers.mjs';
import { actorId, behaviorFixture, fingerprint, sceneId, json } from './helpers/world-behavior-create-fixture.mjs';
import { runCommand } from '../lib/process.mjs';

const appRoot = fileURLToPath(new URL('../../', import.meta.url));
const output = path.resolve(process.env.VIENTO_WORLD_DOCUMENT_EXPORT_OUTPUT || path.join(os.tmpdir(), 'viento-world-export-' + Date.now()));
assert.ok(output.startsWith(os.tmpdir() + path.sep), 'Use a new temporary directory for browser results.');
await fs.mkdir(output, { recursive: true });
assert.deepEqual(await fs.readdir(output), []);
const report = { startedAt: new Date().toISOString(), status: 'running', node: process.version, checks: [], requests: [],
  screenshots: [], layouts: {}, receipts: [], downloads: [], errors: [], limitations: ['Local Chrome and a disposable project. No installed desktop, mobile or engine execution.'] };
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const cleanups = [], fixture = { after: fn => cleanups.push(fn) };
const wait = async (check, label) => {
  for (const until = Date.now() + 15000; Date.now() < until; await delay(50)) if (await check()) return;
  throw Error('Timed out waiting for ' + label);
};
async function verifyZip(file, { source, bytes, selection, format }) {
  const zip = await yauzl.openPromise(file, { lazyEntries: true, autoClose: false }), files = new Map();
  try {
    for await (const entry of zip.eachEntry()) {
      assert.ok(!files.has(entry.fileName) && entry.uncompressedSize < 1024 ** 2);
      const chunks = [];
      for await (const chunk of await zip.openReadStreamPromise(entry)) chunks.push(chunk);
      files.set(entry.fileName, Buffer.concat(chunks));
    }
  } finally { zip.close(); }
  assert.deepEqual(files.get('sources/' + source), bytes);
  assert.ok(files.has(format === 'html' ? 'index.html' : 'document.md'));
  const manifest = JSON.parse(files.get('manifest.json'));
  assert.deepEqual(manifest.documents, [{ id: selection.objectId, sourcePath: source, depth: 0 }]);
  for (const entry of manifest.files) assert.equal(hash(files.get(entry.path)), entry.sha256);
  report.downloads.push({ format, source, sha256: hash(await fs.readFile(file)), sourceRevision: 'sha256:' + hash(bytes) });
}

let socket, capture;
try {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-world-export-host-'));
  fixture.after(() => fs.rm(tmp, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }));
  const { root, scenePath } = await behaviorFixture(fixture);
  const actorPath = 'documents/characters/traveler.md', actor = path.join(root, actorPath);
  await fs.writeFile(actor, '\uFEFF' + (await fs.readFile(actor, 'utf8')).replace(/\r?\n/g, '\r\n'));
  const authors = async () => Object.fromEntries(Object.entries(await fingerprint(root)).filter(([name]) => !name.startsWith('.viento/')));
  const env = { ...process.env, VIENTO_APP_ROOT: appRoot, VIENTO_WORKSPACE_ROOT: root, VIENTO_DISABLE_PROJECT_BUILD: '1',
    XDG_CACHE_HOME: path.join(tmp, 'cache'), XDG_CONFIG_HOME: path.join(tmp, 'config'), XDG_DATA_HOME: path.join(tmp, 'data') };
  for (const key of ['VIENTO_SESSION_TOKEN', 'VIENTO_PREFERENCES_PATH', 'VIENTO_EXECUTION_BACKEND', 'VIENTO_GODOT_BIN', 'VIENTO_BEVY_BIN']) delete env[key];
  assert.ok(env.VIENTO_LESELANG_WORKER, 'Set VIENTO_LESELANG_WORKER to the prepared native worker');
  report.workerSha256 = hash(await fs.readFile(env.VIENTO_LESELANG_WORKER));
  await runCommand(process.execPath, [path.join(appRoot, 'scripts/ops/rebuild.mjs')], { cwd: appRoot, env });
  const base = await serve(fixture, appRoot, env);
  assert.equal((await request(base, '/api/capabilities')).data.projectBuild, false);
  report.before = await authors();

  const profile = path.join(tmp, 'chrome'), downloads = path.join(tmp, 'downloads');
  await fs.mkdir(profile); await fs.mkdir(downloads);
  const chrome = spawn(process.argv[2] || '/usr/bin/google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu',
    '--no-first-run', '--no-default-browser-check', '--user-data-dir=' + profile, '--remote-debugging-port=0',
    '--window-size=1440,1080', 'about:blank'], { stdio: 'ignore' });
  fixture.after(async () => {
    if (chrome.exitCode === null && chrome.signalCode === null) {
      const exited = once(chrome, 'exit'); chrome.kill(); await exited;
    }
  });
  let port;
  await wait(async () => {
    try { port = (await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; return Boolean(port); }
    catch { return false; }
  }, 'Chrome');
  const tabs = await fetch('http://127.0.0.1:' + port + '/json/list').then(response => response.json());
  socket = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl);
  await once(socket, 'open');
  const pending = new Map(), requests = new Map();
  let sequence = 0;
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
    else if (method === 'Network.requestWillBeSent') {
      const req = params.request, { pathname } = new URL(req.url);
      if (!pathname.startsWith('/api/')) return;
      const entry = { path: pathname, method: req.method };
      if (pathname === '/api/export' && req.method === 'POST') entry.payload = JSON.parse(req.postData);
      requests.set(params.requestId, entry); report.requests.push(entry);
    } else if (method === 'Network.responseReceived' && requests.has(params.requestId)) {
      requests.get(params.requestId).status = params.response.status;
    }
  });
  const evaluate = async expression => {
    const reply = await call('Runtime.evaluate', { expression: '(async () => (' + expression + '))()', awaitPromise: true, returnByValue: true });
    if (reply.exceptionDetails) throw Error(JSON.stringify(reply.exceptionDetails));
    return reply.result.value;
  };
  const el = target => 'document.querySelector(' + JSON.stringify(target) + ')';
  const ready = target => wait(() => evaluate(el(target) + '?.checkVisibility() && !' + el(target) + '.disabled'), target);
  const click = async target => { await ready(target); await evaluate(el(target) + '.click()'); };
  capture = async name => {
    const result = await call('Page.captureScreenshot', { format: 'png' });
    await fs.writeFile(path.join(output, name), Buffer.from(result.data, 'base64')); report.screenshots.push(name);
  };
  await call('Runtime.enable'); await call('Page.enable'); await call('Network.enable');
  await call('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads });
  report.browser = (await call('Browser.getVersion')).product;
  await call('Page.navigate', { url: base + '/web/?mode=edit' });
  await click('#docList button[data-path*="scripts/checkpoint"]');
  const active = () => evaluate("(await import('/web/modules/app-state.js')).appState.activePath");
  await wait(async () => (await active()).includes('scripts/checkpoint'), 'unrelated script in the editor');
  report.active = await active();
  await click('#worldBrowserBtn');
  const posts = () => report.requests.filter(row => row.path === '/api/export' && row.method === 'POST');
  const saved = async (objectId, source, format, targetKind) => {
    await ready('#worldSearch');
    await evaluate(`(() => { const s = document.querySelector('#worldSearch'); s.value = '${objectId}';
      s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await click('#worldObjects button.world-object');
    if (await evaluate(el('#worldObjectActionList') + '.hidden')) await click('#worldObjectActions');
    await ready('[data-export-format="' + format + '"]');
    const { status, data } = await request(base, '/api/world?' + new URLSearchParams({ command: 'object.actions', objectId }));
    const bytes = await fs.readFile(path.join(root, source));
    assert.equal(status, 200); assert.equal(data.objectId, objectId); assert.equal(data.targetKind, targetKind);
    assert.equal(data.sourceRevision, 'sha256:' + hash(bytes));
    const { worldId, revision, sourceRevision } = data, selection = { worldId, revision, objectId, sourceRevision };
    const payload = { action: 'run', scope: 'object-actions', source: 'fn main(id: string) = studio.object.actions(object_id: id)',
      arguments: { id: objectId }, expectedWorldId: worldId, expectedRevision: revision };
    const run = await evaluate(`(await import('/web/modules/app-doc-service.js')).requestLeselangControl(${JSON.stringify(payload)})`);
    assert.equal(run.status, 'verified'); assert.deepEqual(run.proposals, []);
    assert.deepEqual(JSON.parse(run.report.result.value), data);
    report.receipts.push(selection);
    report.checks.push(targetKind + ' HTTP and native Lese receipts matched with no proposals.');
    return { source, format, bytes, selection };
  };
  const open = async ({ format, source }) => {
    const count = posts().length;
    await click('[data-export-format="' + format + '"]');
    await ready('#docExportStartBtn');
    assert.ok(await evaluate(el('#docExportDialog') + '.open'));
    assert.equal(await evaluate(el('#docExportFormat') + '.value'), format);
    assert.ok((await evaluate(el('#docExportContext') + '.textContent')).includes(source));
    assert.equal(posts().length, count);
    assert.equal(await active(), report.active);
  };
  const close = async () => {
    await click('#docExportCloseBtn'); await ready('#worldObjectActions');
    assert.equal(await active(), report.active);
  };
  const start = async ({ selection, source, format }, expectedStatus) => {
    const n = posts().length;
    await click('#docExportStartBtn');
    await wait(() => posts()[n]?.status, 'export response');
    const { status, payload } = posts()[n];
    assert.equal(status, expectedStatus);
    assert.equal(payload.kind, 'document'); assert.equal(payload.path, source);
    assert.equal(payload.format, format); assert.deepEqual(payload.selection, selection);
    assert.equal(posts().length, n + 1);
  };
  const download = async target => {
    await open(target); await start(target, 200);
    const existing = await fs.readdir(downloads);
    await click('#docExportDownload');
    let name;
    await wait(async () => {
      name = (await fs.readdir(downloads)).find(file => file.endsWith('.zip') && !existing.includes(file));
      return !!name;
    }, 'downloaded ZIP');
    await verifyZip(path.join(downloads, name), target);
    await close();
    report.checks.push(target.format + ' ZIP contained the selected source and registration with exact original bytes.');
  };
  const documentTarget = await saved(actorId, actorPath, 'html', 'document');
  await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  for (const language of ['zh-CN', 'en', 'ja']) {
    await evaluate(`(await import('/web/i18n/index.js')).applyLanguage('${language}')`);
    await ready('[data-export-format="html"]');
    const layout = await evaluate(`(() => {
      const panel = document.querySelector('#worldObjectActionList'), controls = [...panel.querySelectorAll('[data-export-format]')];
      controls[0].scrollIntoView({ block: 'center' });
      return { viewport: innerWidth, width: panel.clientWidth, content: panel.scrollWidth, labels: controls.map(b => b.textContent),
        fits: controls.every(b => b.checkVisibility() && b.getBoundingClientRect().right <= innerWidth
          && b.getBoundingClientRect().left >= 0 && b.scrollWidth <= b.clientWidth + 1) };
    })()`);
    report.layouts[language] = layout;
    assert.ok(layout.viewport === 390 && layout.labels.length === 2 && layout.width + 1 >= layout.content && layout.fits, json(layout));
    await capture('world-export-' + language + '-390.png');
    await open(documentTarget);
    assert.ok(await evaluate(`(() => { const d = document.querySelector('#docExportDialog');
      return d.scrollWidth <= d.clientWidth + 1 && d.getBoundingClientRect().right <= innerWidth; })()`));
    await capture('document-export-' + language + '-390.png');
    await close();
  }
  assert.equal(new Set(Object.values(report.layouts).map(item => item.labels.join(' '))).size, 3);
  assert.equal(posts().length, 0); assert.deepEqual(await authors(), report.before);
  report.checks.push('Both localized actions and the dialog fit at 390 px. Closing before Start issued no export.');
  await call('Emulation.clearDeviceMetricsOverride');
  await download(documentTarget);
  const scene = await saved(sceneId, scenePath, 'markdown', 'scene2d');
  await download(scene);
  assert.deepEqual(await authors(), report.before);
  await open(scene);
  await fs.appendFile(path.join(root, scenePath), '\n');
  const changed = await authors(), completed = await fs.readdir(downloads);
  assert.notEqual(changed[scenePath], report.before[scenePath]);
  await start(scene, 409);
  await wait(() => evaluate("document.querySelector('#docExportCancelBtn').hidden && !!document.querySelector('#docExportMessage').textContent"), 'revision conflict');
  assert.ok(await evaluate(el('#docExportDownload') + '.hidden'));
  report.staleMessage = await evaluate(el('#docExportMessage') + '.textContent');
  assert.ok(await evaluate(el('#docExportStartBtn') + '.disabled'));
  assert.match(report.staleMessage, /ワールドを更新/);
  await close(); await click('#worldClose');
  assert.deepEqual(await fs.readdir(downloads), completed);
  report.after = await authors();
  assert.deepEqual(report.after, changed);
  assert.deepEqual({ ...report.after, [scenePath]: report.before[scenePath] }, report.before);
  assert.equal(await active(), report.active);
  assert.equal(posts().length, 3);
  assert.ok(!report.requests.some(row => row.path.startsWith('/api/project-build')));
  assert.deepEqual(report.errors, []);
  report.checks.push('A changed scene returned 409 with no download. Only the external fixture edit changed author files.',
    'The original script stayed active and the browser issued no project build requests.');
  report.status = 'passed';
} catch (error) {
  report.status = 'failed'; report.failure = String(error.stack || error); process.exitCode = 1;
  await capture?.('failure.png').catch(() => {});
} finally {
  socket?.close();
  for (const cleanup of cleanups.reverse()) await cleanup();
  report.finishedAt = new Date().toISOString();
  await fs.writeFile(path.join(output, 'browser.json'), json(report));
  console.log(json({ status: report.status, checks: report.checks, failure: report.failure, errors: report.errors }));
}
