import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { fixture, write, serve, request } from './helpers.mjs';
import { registerWorkspace } from '../lib/workspace.mjs';
import { PROJECT_DEFAULTS } from '../lib/project-layout.mjs';
import { API_PATHS } from '../lib/doc-api-contract.mjs';
import { dialogHarness, flushDialogs } from './dialog-harness.mjs';
import { deferred } from './editor-harness.mjs';
import { fetchWithTimeout, fetchJsonApiRequest, makeRequestError, safeParseJsonResponse } from '../../web/modules/app-services.js';
import { applyLanguage, onLanguageChange } from '../../web/i18n/index.js';

const prepared = { id: 'prepared', fileName: '角色 #100%.zip', bytes: 1234, assetCount: 3 };

async function browser(t, overrides = {}) {
  const checks = [], requests = [], releases = [], handoffs = [], languageListeners = [];
  const current = { path: 'documents/角色.md', title: '角色', dirty: false, creating: false, busy: false };
  const h = await dialogHarness('app-export', {
    API_PATHS,
    requestExport: (payload, signal) => { const task = deferred(); requests.push({ ...task, payload, signal }); return task.promise; },
    checkExport: (id, signal) => { const task = deferred(); checks.push({ ...task, id, signal }); return task.promise; },
    releaseExport: async id => { releases.push(id); },
    onLanguageChange: callback => { const stop = onLanguageChange(callback); languageListeners.push(stop); return stop; },
    ...overrides,
  });
  t.after(() => { languageListeners.forEach(stop => stop()); applyLanguage('zh-CN'); });
  const createElement = h.document.createElement;
  h.document.createElement = tag => {
    const node = createElement(tag);
    if (tag.toLowerCase() === 'a') node.click = () => handoffs.push({ href: node.href, fileName: node.download });
    return node;
  };
  // Simulate the default navigation of the old anchor too. A controller test
  // must notice when the click is handed off before any validity check.
  const button = h.element('docExportDownload');
  button.click = () => {
    if (button.disabled) return;
    const event = button.dispatch('click', { bubbles: true });
    if (!event.defaultPrevented && button.tagName === 'A' && button.href) handoffs.push({ href: button.href, fileName: button.download });
    return event;
  };
  const controller = h.runtime.setupExport({ getContext: () => ({ ...current }), setBusy: value => { current.busy = value; }, recoveryReview: overrides.recoveryReview });
  const editor = h.element('docSourceEditor'); editor.value = '\uFEFF# 原始正文\r\n'; editor.selectionStart = 2; editor.selectionEnd = 5;
  const displayedDraft = editor.value; // Textareas normalize CRLF on assignment.
  t.after(() => { assert.equal(editor.value, displayedDraft); assert.equal(editor.selectionStart, 2); assert.equal(editor.selectionEnd, 5); });
  async function prepare(job = prepared) {
    h.element('docExportBtn').click(); h.element('docExportStartBtn').click();
    requests.at(-1).resolve(job); await flushDialogs();
  }
  return { ...h, current, checks, requests, releases, handoffs, prepare, controller };
}

test('an interrupted export opens a fresh World review only on request and never resubmits the export', async t => {
  let allowed = true, opens = 0;
  const h = await browser(t, { recoveryReview: { available: () => allowed, open: () => { opens++; return allowed; } } });
  const e = h.element, link = e('docExportRecoveryBtn');
  e('docExportBtn').click();
  for (const option of e('docExportOptions').querySelectorAll('input[name="exportKind"]')) option.checked = option.value === 'workspace';
  assert.equal(link.hidden, true);
  e('docExportStartBtn').click();
  assert.equal(h.requests[0].payload.kind, 'workspace');
  h.requests[0].reject(Object.assign(new Error('unfinished transaction'), { code: 'world_recovery_required', status: 409 }));
  await flushDialogs();
  assert.equal(opens, 0);
  assert.equal(link.hidden, false);
  assert.equal(e('docExportDownload').hidden, true);
  for (const [language, expected] of [['zh-CN', /世界与对象/], ['en', /World and objects/], ['ja', /ワールドとオブジェクト/]]) {
    applyLanguage(language);
    assert.match(e('docExportMessage').textContent, expected);
  }
  allowed = false;
  link.click();
  assert.equal(e('docExportDialog').open, true);
  assert.equal(link.hidden, true);
  allowed = true;
  applyLanguage('zh-CN');
  link.click();
  assert.equal(e('docExportDialog').open, false);
  assert.equal(opens, 2);
  assert.equal(h.requests.length, 1);
  e('docExportBtn').click();
  assert.equal(link.hidden, true);
  e('docExportStartBtn').click();
  h.requests[1].reject(Object.assign(new Error('file changed'), { code: 'export_failed', status: 409 }));
  await flushDialogs();
  assert.equal(link.hidden, true);
  link.click();
  assert.equal(opens, 2);
  assert.deepEqual(h.handoffs, []);
});

test('without a recovery view export stays retryable and has no inactive navigation', async t => {
  const h = await browser(t), e = h.element;
  e('docExportBtn').click();
  e('docExportStartBtn').click();
  h.requests[0].reject(Object.assign(new Error('unfinished transaction'), { code: 'world_recovery_required' }));
  await flushDialogs();
  assert.equal(e('docExportRecoveryBtn').hidden, true);
  assert.equal(e('docExportStartBtn').disabled, false);
  e('docExportStartBtn').click();
  h.requests[1].resolve(prepared);
  await flushDialogs();
  assert.equal(e('docExportDownload').hidden, false);
  assert.equal(e('docExportRecoveryBtn').hidden, true);
  e('docExportCloseBtn').click();
});

const worldReview = {
  path: 'documents/notes/summary.md', title: 'Saved note', format: 'markdown',
  selection: Object.freeze({ worldId: 'world:author', objectId: 'note',
    revision: 'sha256:' + '0'.repeat(64), sourceRevision: 'sha256:' + '1'.repeat(64) }),
  isCurrent: () => true,
};

test('World export reviews the saved selection without an eager job, then restores ordinary document export', async t => {
  const h = await browser(t), e = h.element, previous = e('docExportFormat').value;
  assert.equal(h.controller.exportDocument(worldReview), true);
  assert.equal(e('docExportDialog').open, true);
  assert.equal(e('docExportFormat').value, 'markdown');
  assert.match(e('docExportContext').textContent, /Saved note/);
  assert.ok(e('docExportContext').textContent.includes(worldReview.path));
  assert.equal(h.requests.length, 0);
  e('docExportCloseBtn').click();
  assert.equal(h.requests.length, 0);
  assert.equal(e('docExportFormat').value, previous);
  assert.equal(h.controller.exportDocument(worldReview), true);
  e('docExportBtn').click();
  applyLanguage('ja');
  assert.match(e('docExportContext').textContent, /選択した文書/);
  e('docExportStartBtn').click();
  assert.deepEqual({ ...h.requests[0].payload }, { path: worldReview.path, selection: worldReview.selection,
    language: 'ja', kind: 'document', format: 'markdown', includeChildren: true });
  h.requests[0].resolve(prepared); await flushDialogs();
  e('docExportCloseBtn').click();
  assert.deepEqual(h.releases, [prepared.id]);
  await h.prepare();
  assert.equal(h.requests[1].payload.path, h.current.path);
  assert.equal(h.requests[1].payload.format, previous);
  assert.equal(Object.hasOwn(h.requests[1].payload, 'selection'), false);
});

test('an expired saved selection cannot be retried or alter ordinary export preferences', async t => {
  const h = await browser(t), e = h.element;
  assert.equal(h.controller.exportDocument(worldReview), true);
  e('docExportChildren').checked = false;
  e('docExportStartBtn').click();
  h.requests[0].reject(Object.assign(new Error('stale'), { code: 'export_selection_conflict', status: 409 }));
  await flushDialogs();
  assert.equal(e('docExportStartBtn').disabled, true);
  assert.match(e('docExportMessage').textContent, /刷新世界/);
  applyLanguage('en');
  assert.match(e('docExportMessage').textContent, /refreshing the world/);
  e('docExportStartBtn').click();
  assert.equal(h.requests.length, 1);
  e('docExportCloseBtn').click();
  assert.equal(e('docExportChildren').checked, true);
  assert.equal(h.controller.exportDocument(worldReview), true);
  assert.equal(e('docExportStartBtn').disabled, false);
  e('docExportCloseBtn').click();
});

test('a detached World selection blocks preparation and releases a late job or checked download', async t => {
  for (const phase of ['open', 'prepare', 'pending', 'download']) {
    const h = await browser(t), e = h.element;
    h.current.path = '';
    let valid = phase !== 'open';
    assert.equal(h.controller.exportDocument({ ...worldReview, format: 'html', isCurrent: () => valid }), valid);
    if (!valid) { assert.equal(e('docExportDialog').open, false); continue; }
    if (phase === 'prepare') valid = false;
    e('docExportStartBtn').click();
    if (phase === 'prepare') assert.equal(h.requests.length, 0);
    else {
      if (phase === 'pending') valid = false;
      h.requests[0].resolve(prepared); await flushDialogs();
      if (phase === 'download') {
        e('docExportDownload').click();
        valid = false; h.checks[0].resolve(); await flushDialogs();
      }
      assert.deepEqual(h.releases, [prepared.id]);
    }
    assert.deepEqual(h.handoffs, []);
    assert.equal(e('docExportStartBtn').disabled, true);
    assert.match(e('docExportHint').textContent, /所选对象已变化/);
    assert.equal(h.current.busy, false);
    e('docExportCloseBtn').click();
  }
});

test('an expired browser download is stopped and can be regenerated in the same dialog', async t => {
  const h = await browser(t); await h.prepare(); h.element('docExportDownload').click();
  assert.deepEqual(h.handoffs, [], 'an unchecked link must not download an error response as a ZIP');
  assert.equal(h.checks.length, 1); h.checks[0].reject(Object.assign(new Error('expired'), { status: 410 })); await flushDialogs();
  assert.equal(h.element('docExportDialog').open, true); assert.equal(h.current.busy, false);
  assert.equal(h.element('docExportDownload').hidden, true); assert.equal(h.element('docExportStartBtn').disabled, false);
  assert.match(h.element('docExportMessage').textContent, /已过期.*重新导出/); assert.deepEqual(h.releases, ['prepared']);
  h.element('docExportStartBtn').click(); h.requests[1].resolve({ ...prepared, id: 'replacement' }); await flushDialogs();
  h.element('docExportDownload').click(); h.checks[1].resolve(); await flushDialogs();
  assert.deepEqual(h.handoffs, [{ href: '/api/export?id=replacement', fileName: prepared.fileName }]);
  h.element('docExportCloseBtn').click(); assert.deepEqual(h.releases, ['prepared'], 'handed-off downloads must stay available to the browser');
});

test('an export captures the selected language and keeps it when the interface switches during preparation', async t => {
  const h = await browser(t);
  applyLanguage('ja');
  h.element('docExportBtn').click(); h.element('docExportStartBtn').click();
  assert.equal(h.requests[0].payload.language, 'ja');
  applyLanguage('en');
  assert.equal(h.requests[0].payload.language, 'ja');
  h.requests[0].resolve(prepared); await flushDialogs();
  h.element('docExportCloseBtn').click();
  h.element('docExportBtn').click(); h.element('docExportStartBtn').click();
  assert.equal(h.requests[1].payload.language, 'en');
  h.requests[1].resolve({ ...prepared, id: 'second' }); await flushDialogs();
  h.element('docExportCloseBtn').click();
});

for (const failure of [new TypeError('network unavailable'), Object.assign(new Error('temporary server failure'), { status: 500 }), Object.assign(new Error('check timed out'), { name: 'TimeoutError' })]) {
  test(`browser download ${failure.name}: ${failure.message} retains the package for retry`, async t => {
    const h = await browser(t); await h.prepare(); h.element('docExportDownload').click();
    assert.equal(h.current.busy, true); assert.equal(h.handoffs.length, 0);
    h.checks[0].reject(failure); await flushDialogs();
    assert.equal(h.current.busy, false); assert.equal(h.element('docExportDownload').disabled, false);
    assert.equal(h.element('docExportDownload').hidden, false); assert.equal(h.element('docExportStartBtn').disabled, true);
    assert.ok(h.element('docExportMessage').textContent.includes(failure.message)); assert.deepEqual(h.releases, []);
    h.element('docExportDownload').click(); h.checks[1].resolve(); await flushDialogs(); assert.equal(h.handoffs.length, 1);
  });
}

test('cancelling a browser availability check preserves the prepared package and allows retry', async t => {
  const h = await browser(t); await h.prepare(); h.element('docExportDownload').click();
  assert.equal(h.checks.length, 1); assert.equal(h.element('docExportCancelBtn').hidden, false);
  h.element('docExportCancelBtn').click(); assert.equal(h.checks[0].signal.aborted, true);
  h.checks[0].resolve(); await flushDialogs();
  assert.equal(h.current.busy, false); assert.deepEqual(h.handoffs, []); assert.deepEqual(h.releases, []);
  assert.equal(h.element('docExportDownload').hidden, false);
  h.element('docExportDownload').click(); h.checks[1].resolve(); await flushDialogs(); assert.equal(h.handoffs.length, 1);
});

for (const outcome of ['success', 'expired']) test(`a late ${outcome} check cannot download or alter a closed and reopened dialog`, async t => {
  const h = await browser(t); await h.prepare(); h.element('docExportDownload').click();
  assert.equal(h.checks.length, 1); h.element('docExportCloseBtn').click(); h.element('docExportBtn').click();
  assert.equal(h.checks[0].signal.aborted, true); assert.deepEqual(h.releases, ['prepared']);
  if (outcome === 'success') h.checks[0].resolve(); else h.checks[0].reject(Object.assign(new Error('expired'), { status: 410 }));
  await flushDialogs(); assert.deepEqual(h.handoffs, []); assert.equal(h.element('docExportMessage').textContent, '');
  assert.equal(h.current.busy, false); assert.equal(h.element('docExportStartBtn').disabled, false);
  h.element('docExportStartBtn').click(); h.requests[1].resolve({ ...prepared, id: 'fresh' }); await flushDialogs();
  h.element('docExportDownload').click(); h.checks[1].resolve(); await flushDialogs();
  assert.equal(h.handoffs[0].href, '/api/export?id=fresh');
});

test('closing during a repeated check does not revoke an earlier browser handoff', async t => {
  const h = await browser(t); await h.prepare(); h.element('docExportDownload').click();
  assert.equal(h.checks.length, 1); h.checks[0].resolve(); await flushDialogs();
  h.element('docExportDownload').click(); h.element('docExportCloseBtn').click();
  assert.equal(h.checks[1].signal.aborted, true); h.checks[1].resolve(); await flushDialogs();
  assert.equal(h.handoffs.length, 1); assert.deepEqual(h.releases, []); assert.equal(h.current.busy, false);
});

for (const [kind, fileName, instructions] of [
  ['workspace', '角色.viento.zip', [/\.viento\.zip.*导入迁移包.*新文件夹/, /\.viento\.zip.*Import project archive.*new folder/, /移行用アーカイブを読み込む.*\.viento\.zip.*新しいフォルダー/]],
  ['resources', '角色.viento-package.zip', [/资源包可在其他项目中导入/, /Import this package into another project/, /別のプロジェクトにインポート/]],
]) test(`browser ${kind} download gives the right import instructions across language changes`, async t => {
  const h = await browser(t, { loadResourcePackageCatalog: async () => ({ revision: 'catalog', entries: [
    { id: 'hero', category: 'document', kind: 'document', name: '角色', path: 'documents/角色.md',
      size: 100, status: 'available', problems: [], dependencies: [], children: [] },
  ] }) });
  h.element('docExportBtn').click();
  const radios = h.element('docExportOptions').querySelectorAll('input[name="exportKind"]');
  for (const radio of radios) radio.checked = radio.value === kind;
  radios.find(radio => radio.checked).dispatch('change', { bubbles: true });
  await flushDialogs();
  h.element('docExportStartBtn').click();
  assert.equal(h.requests[0].payload.kind, kind);
  h.requests[0].resolve({ ...prepared, fileName }); await flushDialogs();
  h.element('docExportDownload').click();
  h.checks[0].resolve(); await flushDialogs();
  for (const [index, language] of ['zh-CN', 'en', 'ja'].entries()) {
    applyLanguage(language);
    assert.match(h.element('docExportMessage').textContent, instructions[index]);
  }
  assert.deepEqual(h.handoffs, [{ href: '/api/export?id=prepared', fileName }]);
});

test('repeated activation checks once, locks options and translates status without changing the download name', async t => {
  const h = await browser(t); await h.prepare(); h.element('docExportDownload').click(); h.element('docExportDownload').click();
  assert.equal(h.checks.length, 1); assert.equal(h.handoffs.length, 0); assert.equal(h.element('docExportOptions').disabled, true);
  assert.equal(h.element('docExportCloseBtn').disabled, false); assert.match(h.element('docExportMessage').textContent, /检查/);
  applyLanguage('en'); assert.match(h.element('docExportMessage').textContent, /Checking/);
  h.checks[0].resolve(); await flushDialogs(); assert.equal(h.handoffs.length, 1);
  assert.equal(h.handoffs[0].fileName, prepared.fileName); assert.match(h.element('docExportMessage').textContent, /Your browser is handling the download.*Extract the entire archive/);
  applyLanguage('ja');
  assert.match(h.element('docExportMessage').textContent, /ブラウザーでダウンロードを開始.*アーカイブ全体を展開/);
  assert.equal(h.handoffs[0].fileName, prepared.fileName);
  assert.equal(h.element('docExportOptions').disabled, false); assert.equal(h.document.querySelectorAll('a[download]').length, 0);
});

async function client(base, overrides = {}) {
  const probes = [];
  const h = await dialogHarness('app-doc-service', {
    API_PATHS, makeRequestError, safeParseJsonResponse,
    fetchJsonApiRequest: (url, ...args) => fetchJsonApiRequest(new URL(url, base).href, ...args),
    fetchWithTimeout: (url, options, timeout, label, consume) => {
      probes.push({ url, options, timeout });
      return fetchWithTimeout(new URL(url, base).href, options, timeout, label, async response => {
        probes.at(-1).status = response.status; probes.at(-1).bytes = Number(response.headers.get('content-length'));
        return consume(response);
      });
    },
    ...overrides,
  });
  return { ...h, probes };
}

for (const script of ['doc-site-server.mjs', 'browse-server.mjs']) test(`browser check uses one HTTP byte and recovers an unavailable job against ${script}`, async t => {
  const root = await fixture(t);
  await write(root, 'workspace.json', JSON.stringify({ format: 'viento-workspace', version: 3, id: randomUUID(), name: '浏览器导出验证', createdAt: 0,
    paths: { documents: 'documents', templates: 'templates', metadata: 'metadata' }, assetStores: { main: { path: 'assets' } }, documentTypes: PROJECT_DEFAULTS.documentTypes }));
  await write(root, 'documents/角色.md', '\uFEFF# 角色\r\n\r\n![图片](../assets/立绘.png)\r\n');
  await write(root, 'assets/立绘.png', 'original image'); await registerWorkspace(root);
  const source = await fs.readFile(path.join(root, 'documents/角色.md')), image = await fs.readFile(path.join(root, 'assets/立绘.png'));
  const base = await serve(t, root, {}, script), c = await client(base), jobs = [];
  const pending = [];
  const h = await browser(t, {
    requestExport: async (...args) => { const job = await c.runtime.requestExport(...args); jobs.push(job); return job; },
    checkExport: (...args) => { const check = c.runtime.checkExport(...args); pending.push(check); return check; },
    releaseExport: id => c.runtime.releaseExport(id),
  });
  async function settled(check) {
    const end = Date.now() + 3000;
    while (!check()) { assert.ok(Date.now() < end, 'controller must settle'); await delay(10); }
  }
  try {
    h.element('docExportBtn').click(); h.element('docExportStartBtn').click();
    await settled(() => !h.current.busy); assert.equal(jobs.length, 1);
    const staged = path.join(root, '.viento/cache/exports', jobs[0].id, 'payload.zip'), bytes = await fs.readFile(staged);
    const spare = [await c.runtime.requestExport({ kind: 'workspace' }), await c.runtime.requestExport({ kind: 'workspace' })]; jobs.push(...spare);
    h.element('docExportDownload').click(); await settled(() => !h.current.busy);
    assert.equal(pending.length, 1, 'real client must probe before handing the file off'); await pending[0];
    assert.equal(c.probes[0].status, 206); assert.equal(c.probes[0].bytes, 1); assert.equal(h.handoffs.length, 1);
    assert.equal((await request(base, '/api/export', { kind: 'workspace' })).status, 409, 'a one-byte check must not count as a completed download');
    const response = await fetch(new URL(h.handoffs[0].href, base)); assert.equal(response.status, 200);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes);
    await c.runtime.releaseExport(jobs[0].id);
    h.element('docExportDownload').click(); await settled(() => !h.current.busy);
    assert.equal(h.handoffs.length, 1); assert.match(h.element('docExportMessage').textContent, /已过期.*重新导出/);
    assert.equal(h.element('docExportStartBtn').disabled, false);
    h.element('docExportStartBtn').click(); await settled(() => !h.current.busy); assert.equal(jobs.length, 4);
    h.element('docExportCloseBtn').click();
    assert.deepEqual(await fs.readFile(path.join(root, 'documents/角色.md')), source); assert.deepEqual(await fs.readFile(path.join(root, 'assets/立绘.png')), image);
  } finally { await Promise.all(jobs.map(job => c.runtime.releaseExport(job.id))); }
});

test('a non-range or malformed probe is rejected without reading a full archive into memory', async () => {
  for (const [status, contentRange] of [[200, null], [206, 'bytes 5-5/10'], [206, 'bytes 0-0/0']]) {
    let cancelled = false, consumed = false;
    const response = { ok: true, status, headers: { get: key => key === 'content-range' ? contentRange : null },
      body: { cancel: async () => { cancelled = true; } }, arrayBuffer: async () => { consumed = true; throw new Error('must not buffer an unexpected archive'); } };
    const c = await client('http://127.0.0.1', { fetchWithTimeout: async (_url, _options, _timeout, _label, consume) => consume(response) });
    assert.equal(typeof c.runtime.checkExport, 'function'); await assert.rejects(c.runtime.checkExport('one'));
    assert.equal(cancelled, true); assert.equal(consumed, false);
  }
});
