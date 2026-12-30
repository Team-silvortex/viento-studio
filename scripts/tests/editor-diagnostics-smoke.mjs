// Use the actual editor and Settings dialog. The first two attempts use
// staged responses for both catalog URLs. The server supplies the recovered index.
import { browserSourceHashes } from './helpers/browser-module-inputs.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { launchEditorBrowser } from './helpers/editor-browser.mjs';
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
  const { call, evaluate, paused, key } = await launchEditorBrowser({
    profile: path.join(temporary, 'profile'), fixture, report, height: 1080,
    request({ request }) {
      if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) report.writes.push(new URL(request.url).pathname);
    },
  });
  return { call, evaluate, key, requests: paused };
}

async function checkDirectory({ call, evaluate, click, visible }) {
  report.directory = [];
  for (const [width, height] of [[1280, 720], [1024, 380], [768, 500], [667, 350], [320, 480], [340, 220]]) {
    await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    if (!await visible('#docSidebar')) await click('#docSidebarToggleBtn');
    const layout = await evaluate(`(() => {
      const targets = ['#searchInput', '#runtimeErrorClearBtn', '.runtime-error-filter-tag', '#docList button[data-path]'];
      const bounds = ['#runtimeErrorList', '#runtimeErrorPanel', '#docSidebar', '#docList'].map(selector => {
        const node = document.querySelector(selector);
        return { selector, width:node.clientWidth, height:node.clientHeight, overflow:node.scrollWidth - node.clientWidth };
      });
      const blocked = targets.filter(selector => {
        const node = document.querySelector(selector);
        node.scrollIntoView({ block:'center', inline:'nearest' });
        const rect = node.getBoundingClientRect();
        return !node.contains(document.elementFromPoint(rect.x+rect.width/2, rect.y+rect.height/2));
      });
      return { bounds, blocked };
    })()`);
    report.directory.push({ width, height, ...layout });
    if (width === 320 || width === 1024 || width === 340) {
      const image = await call('Page.captureScreenshot', { format: 'png' });
      await fs.writeFile(path.join(output, 'directory-' + width + '.png'), Buffer.from(image.data, 'base64'));
    }
  }
  await call('Emulation.clearDeviceMetricsOverride');
  if (!await visible('#docSidebar')) await click('#docSidebarToggleBtn');
}

async function exercise({ call, evaluate, key, requests }, base) {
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
      const body = { errorCode: code, requestId: 'read-' + next + '-' + '0123456789abcdef'.repeat(4), message: 'Controlled index failure' };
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
  const codeButton = 'Array.from(document.querySelectorAll(".runtime-error-code-summary-item")).find(b=>b.textContent.includes("catalog_offline"))';
  await evaluate(codeButton + '.focus()');
  await key(' ', 'Space', 32);
  report.focus = { filter: await evaluate('document.activeElement === ' + codeButton) };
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
  await evaluate(el('.runtime-error-code-summary-clear') + '.focus()');
  await key(' ', 'Space', 32);
  report.focus.unfilter = await evaluate('document.activeElement === ' + codeButton);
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
  assert.match(await content('#docList'), /Ungrouped/);
  await checkDirectory({ call, evaluate, click, visible });
  report.sourcesShown = await evaluate('Array.from(document.querySelectorAll(".runtime-error-item-context"), el=>el.textContent)');
  await evaluate(el('#runtimeErrorClearBtn') + '.focus()');
  await key(' ', 'Space', 32);
  report.focus.clear = await evaluate('document.activeElement.id');
  assert.equal(await visible('#runtimeErrorPanel'), false);
  assert.equal(await count(), 0);
  assert.equal(await content('#docTitle'), doc.name);
  assert.equal(requests.length, 5);
  steps.push('The real server restored the document. Clearing the error history hid the panel and kept the selected document.');
  assert.deepEqual(report.focus, { filter: true, unfilter: true, clear: 'searchInput' });
  assert.deepEqual(report.sourcesShown, ['Source: Document index loading', 'Source: Document index loading']);
  steps.push('Keyboard filtering kept focus on the selected error code. Clearing the history returned focus to document search.');
  for (const { width, blocked, bounds } of report.directory) {
    assert.deepEqual(blocked, [], 'covered at ' + width);
    for (const item of bounds) assert.ok(item.height > 0 && item.overflow <= 1, width + ' ' + JSON.stringify(item));
    assert.ok(bounds.find(item => item.selector === '#docList').height >= 44, 'document title clipped at ' + width);
  }
  steps.push('With long error details still open, search, filters and the selected document stayed reachable across six window sizes.');

  assert.equal(await fs.readFile(path.join(root, doc.sourcePath), 'utf8'), doc.content);
  assert.deepEqual(report.writes, []);
  assert.deepEqual(report.errors, []);
  steps.push('The source remained byte-identical. No write request or uncaught exception occurred.');
}

async function inputs() {
  const sources = ['scripts/tests/editor-diagnostics-smoke.mjs', 'scripts/tests/helpers.mjs', 'scripts/tests/helpers/editor-browser.mjs',
    'scripts/tests/helpers/world-build-browser.mjs', 'web/index.html', 'web/editor-layout.css', 'web/styles.css',
    'web/app.js', 'web/i18n/index.js', 'web/i18n/settings.js', 'web/i18n/en.js', 'web/i18n/ja.js'];
  for (const dir of ['web/modules', 'engine']) {
    for (const file of (await fs.readdir(path.join(app, dir))).sort()) {
      if (/^(?:app-)?(?:doc-service\.|services\.|diagnostic|request-|index-|document-|editor-|runtime|state\.|helpers\.|catalog-)/.test(file)) sources.push(dir + '/' + file);
    }
  }
  return browserSourceHashes('editor', sources, transactionHash);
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
