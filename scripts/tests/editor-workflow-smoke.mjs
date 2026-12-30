// Run with Node 24 and VIENTO_CHROME_BIN or pass the Chrome executable as argv[2].
// Only the temporary copy of the bundled example is writable. The report lives
// in a separate fresh system temporary directory after the fixture is removed.
import { browserSourceHashes } from './helpers/browser-module-inputs.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { openDocumentEditor } from './helpers/editor-browser.mjs';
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
const characterPath = 'documents/characters/traveler.md';
const chapter = '\uFEFF# 旅程\n\n## 起点\r亮灯\n\n## 终点\r\n海边\r\n';
const script = '#docList button[data-path*="scripts/checkpoint"]';
const character = '#docList button[data-path*="characters/traveler"]';
const source = '#docSourceEditor', filename = '#docCreatePathInput';
const state = "(await import('/web/modules/app-state.js')).appState";

async function inputs() {
  const names = ['scripts/tests/editor-workflow-smoke.mjs', 'scripts/tests/helpers.mjs', 'scripts/tests/helpers/editor-browser.mjs',
    'scripts/tests/helpers/platformer-editor.mjs', 'scripts/tests/helpers/world-build-browser.mjs',
    'scripts/tests/helpers/world-behavior-create-fixture.mjs', 'scripts/lib/doc-api-service.mjs',
    'engine/document-contract.mjs', 'engine/source-draft.mjs', 'engine/field-changes.mjs', 'engine/section-fields.mjs',
    'engine/fields.mjs', 'engine/source-text.mjs', 'engine/source-search.mjs', 'engine/source-position.mjs',
    'web/modules/app-source-position.js', 'web/modules/app-source-reveal.js', 'web/modules/app-request-labels.js',
    'web/modules/app-source-history.js', 'web/modules/app-source-search.js', 'web/modules/app-field-editor.js', 'web/modules/app-keyboard.js',
    'web/modules/app-document-directory.js', 'web/modules/app-document-list.js', 'web/modules/app-document-create.js', 'engine/document-catalog.mjs',
    'web/modules/app-document-view.js', 'engine/document-presentation.mjs', 'engine/source-path.mjs',
    'web/index.html', 'web/styles.css', 'web/editor-layout.css', 'web/i18n/en.js', 'web/i18n/ja.js',
    'web/modules/app-runtime.js', 'web/modules/app-state.js', 'web/modules/app-doc-service.js', 'web/modules/app-helpers.js'];
  for (const dir of ['engine', 'web/modules']) {
    for (const file of (await fs.readdir(path.join(app, dir))).sort()) {
      if (/^(?:app-)?editor-.*\.m?js$/.test(file)) names.push(dir + '/' + file);
    }
  }
  return browserSourceHashes('editor', names, hash);
}

async function openBrowser(base, profile) {
  // Only the first script preview is controlled. Edit and every later read use the real server.
  const browser = await openDocumentEditor({ base, profile, fixture, report, writes: report.requests,
    intercept: API_PATHS.DOC + '*checkpoint.txt*' });
  return { ...browser, previews: browser.paused, fill: browser.setField };
}

// Pause one real startup response while the author chooses Browse. Releasing
// that response must refresh availability without replacing the user's mode.
async function chooseDuringStartup({ navigate, evaluate, paused, click, call, ready }, base) {
  const requests = report.requests.length, first = paused.length;
  await call('Fetch.enable', { patterns: [{ urlPattern: base + API_PATHS.CAPABILITIES + '*' }] });
  async function choose() {
    await wait(() => paused[first], 'startup capability request');
    const { requestId, request } = paused[first];
    try {
      assert.equal(request.method, 'GET');
      assert.equal(new URL(request.url).pathname, API_PATHS.CAPABILITIES);
      assert.equal(await evaluate("document.querySelector('#modeEditBtn').disabled"), true);
      await click('#modeBrowseBtn');
      assert.equal(await evaluate("localStorage.getItem('doc-site-mode')"), 'browse');
    } finally {
      await call('Fetch.continueRequest', { requestId });
    }
  }
  await Promise.all([navigate(true), choose()]);
  await call('Fetch.disable');
  assert.equal(paused.length, first + 1);
  await ready('#modeEditBtn');
  await ready(script);
  const readMode = () => evaluate('[' + state + '.mode, new URL(location.href).searchParams.get("mode"),' +
    'localStorage.getItem("doc-site-mode"), document.querySelector("#modeBrowseBtn").getAttribute("aria-pressed")]');
  assert.deepEqual(await readMode(), ['browse', 'browse', 'browse', 'true']);
  await click('#modeEditBtn');
  assert.deepEqual(await readMode(), ['edit', 'edit', 'edit', 'false']);
  assert.equal(report.requests.length, requests);
  report.steps.push('Browse stayed selected across a delayed startup probe. A new Edit click updated the page and preference without a write.');
}

async function checkNavigationEnter({ call, click, evaluate, fill, key, value }) {
  const initial = await value(source);
  const enter = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 };
  const down = (autoRepeat = false) => call('Input.dispatchKeyEvent', {
    type: 'keyDown', ...enter, text: '\r', unmodifiedText: '\r', autoRepeat,
  });
  const up = () => call('Input.dispatchKeyEvent', { type: 'keyUp', ...enter });
  const range = () => evaluate("((e) => [e.selectionStart,e.selectionEnd])(document.querySelector('#docSourceEditor'))");
  const results = report.navigationEnter = [];
  for (const find of [true, false]) {
    const query = '榆树与灯笼';
    const start = find ? initial.indexOf(query) : initial.indexOf('\n') + 1;
    assert.ok(start > 0);
    await click(find ? '#sourceSearchOpen' : '#sourcePositionOpen');
    await fill(find ? '#sourceSearchQuery' : '#sourcePositionLine', find ? query : '2');
    await down();
    assert.equal(await evaluate('document.activeElement.id'), 'docSourceEditor');
    assert.deepEqual(await range(), [start, start + (find ? query.length : 0)]);
    assert.equal(await value(source), initial);
    await down(true); await up();
    const kept = await value(source) === initial;
    results.push({ from: find ? 'find' : 'go to', kept, range: await range() });
    if (!kept) await key('z', 'KeyZ', 90, 2);
    assert.equal(await value(source), initial);
    if (find) await key('Escape', 'Escape', 27);
  }
  assert.ok(results.every(result => result.kept), JSON.stringify(results));
  const [at] = await range();
  await down(); await down(true); await up();
  assert.equal(await value(source), initial.slice(0, at) + '\n\n' + initial.slice(at));
  await key('z', 'KeyZ', 90, 2);
  if (await value(source) !== initial) await key('z', 'KeyZ', 90, 2);
  assert.equal(await value(source), initial);
  report.steps.push('Holding Enter through Find and Go to left the selection intact. A fresh Enter could still repeat and be undone in Source.');
}

async function checkDeclinedReload(browser, base, idle, language, checkDraft) {
  const { call, click, evaluate } = browser;
  const labels = [
    ['en', /Unable to read the latest content.*4 seconds.*Request ID: review-17.*Error code: LIMIT/],
    ['ja', /最新の内容を読み込めません.*4 秒後.*リクエスト ID：review-17.*エラーコード：LIMIT/],
    ['zh-CN', /读取最新内容失败.*4 秒后.*请求ID：review-17.*错误码：LIMIT/],
  ];
  const denied = browser.paused.length;
  await call('Fetch.enable', { patterns: [{ urlPattern: base + API_PATHS.DOC + '*' }] });
  try {
    await click('#docSaveConflictReloadBtn');
    await wait(() => browser.paused[denied], 'reread after conflict');
    const { request, requestId } = browser.paused[denied];
    assert.equal(request.method, 'GET');
    assert.equal(new URL(request.url).pathname, API_PATHS.DOC);
    await call('Fetch.fulfillRequest', { requestId, responseCode: 429,
      responseHeaders: [{ name: 'Content-Type', value: 'application/json' }, { name: 'Retry-After', value: '4' }],
      body: Buffer.from(JSON.stringify({ error: 'Try later', errorCode: 'LIMIT', requestId: 'review-17' })).toString('base64') });
    await idle();
    // Reflow the same selected word without touching the field or moving
    // the caret. The outer editor and the textarea can scroll independently.
    for (const [width, height] of [[720, 300], [390, 420], [792, 480]]) {
      await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      for (const [locale, expected] of labels) {
        await language(locale);
        const message = await evaluate("document.querySelector('#docEditStatus').textContent");
        assert.match(message, expected);
        assert.doesNotMatch(message, /\/api\/doc|[.。]，/);
        assert.match(await evaluate("document.querySelector('#runtimeErrorList').textContent"), /review-17.*\/api\/doc/);
        await fs.writeFile(path.join(output, `filtered-reload-error-${width}-${locale}.png`),
          Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
        await checkDraft(`${width} × ${height} · ${locale}`);
      }
    }
    assert.equal(browser.paused.length, denied + 1);
  } finally { await call('Fetch.disable'); }
}

async function exercise(browser, root, original, base) {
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
    await evaluate(`(s => {
      window.firstSourceFocus = null;
      document.addEventListener('focus', function first({ target }) {
        if (target !== document.querySelector('${source}')) return;
        window.firstSourceFocus = { value: target.value, dirty: s.editHasUnsavedChanges,
          editing: s.isEditing, version: s.activeEditSourceVersion };
        document.removeEventListener('focus', first, true);
      }, true);
    })(${state})`);
  });
  const { path: target, version } = await readState();
  const first = await evaluate('window.firstSourceFocus');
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
  const currentTab = '#categoryTabs [aria-selected="true"]';
  const tabState = () => evaluate("((tabs) => [tabs.indexOf(document.activeElement),tabs.findIndex(t=>t.getAttribute('aria-selected')==='true'),tabs.filter(t=>t.tabIndex===0).length])(Array.from(document.querySelectorAll('#categoryTabs [role=tab]')))");
  const lastTab = await evaluate("document.querySelectorAll('#categoryTabs [role=tab]').length - 1");
  assert.ok(lastTab > 0);
  await click(currentTab);
  for (const [name, code, at] of [['ArrowLeft', 37, lastTab], ['ArrowRight', 39, 0], ['End', 35, lastTab], ['Home', 36, 0]]) {
    await key(name, name, code);
    assert.deepEqual(await tabState(), [at, at, 1]);
    await assertDraft(edited, true);
  }
  assert.equal(requests.length, 0);
  assert.deepEqual(report.dialogs, ['confirm', 'confirm']);
  steps.push('Left, Right, End and Home moved one keyboard stop among empty categories and kept the active draft and revision.');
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
  const notice = () => evaluate("document.querySelector('#docEditStatus').textContent");
  assert.match(await notice(), /重建完成/);
  const language = code => evaluate(`(await import('/web/i18n/index.js')).applyLanguage('${code}')`);
  await language('en');
  assert.match(await notice(), /Index rebuilt/);
  await language('ja');
  assert.match(await notice(), /インデックスを再構築/);
  await language('zh-CN');
  await key('z', 'KeyZ', 90, 2);
  await assertDraft(original, true);
  assert.equal(await notice(), '');
  assert.equal(await evaluate("document.querySelector('#docEditDirtyIndicator').textContent"), '未保存');
  await key('Z', 'KeyZ', 90, 10);
  await assertDraft(edited, false);
  assert.equal(await notice(), '');
  assert.equal(requests.length, 1);
  assert.deepEqual(await authors(), after);
  steps.push('The completed refresh followed all three languages. Native undo cleared it and marked the draft unsaved. Redo kept the saved bytes without a write.');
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
  const conflict = async (keyboard = false) => {
    if (keyboard) await save();
    else await click('#docSaveBtn');
    await ready('#docSaveConflictKeepBtn');
    assert.equal(requests.at(-1).status, 409);
    assert.equal(requests.at(-1).expectedVersion, hash(edited));
    assert.equal((await readState()).busy, true);
  };
  const active = () => evaluate("document.activeElement.id");
  const backwards = () => evaluate("document.activeElement.setSelectionRange(1,4,'backward')");
  const range = () => evaluate("((e)=>[e.selectionStart,e.selectionEnd,e.selectionDirection])(document.activeElement)");
  await backwards();
  await conflict(true);
  const firstChoice = await active();
  await save();
  await click('#docSaveConflictKeepBtn');
  await idle();
  assert.equal(requests.length, 2);
  await assertDraft(draft, true);
  const returnedTo = await active();
  assert.deepEqual(await range(), [1, 4, 'backward']);
  const indicator = () => evaluate("document.querySelector('#docEditDirtyIndicator').textContent");
  assert.equal(await indicator(), '未保存 · 文件已在外部更改');
  await key('z', 'KeyZ', 90, 2);
  await assertDraft(edited, false);
  assert.equal(await indicator(), '文件已在外部更改');
  await language('en');
  assert.equal(await indicator(), 'File changed externally');
  await language('ja');
  assert.equal(await indicator(), 'ファイルが外部で変更されました');
  await language('zh-CN');
  await key('Z', 'KeyZ', 90, 10);
  await assertDraft(draft, true);
  assert.equal(requests.length, 2);
  assert.deepEqual(await authors(), externalTree);
  steps.push('Keep preserved the draft. Undo to the old local baseline still reported the external edit in all three languages. Redo needed no write.');
  await conflict();
  await click('#docSaveConflictForceBtn');
  await ready('#docSaveConflictDialogWarning');
  const secondChoice = await active();
  assert.equal(await evaluate("document.querySelector('#docSaveConflictDialog').matches(':modal')"), true);
  assert.equal(await evaluate("Array.from(document.querySelectorAll('.doc-conflict-actions button')).filter(e=>e.checkVisibility()).length"), 2);
  await call('Emulation.setDeviceMetricsOverride', { width: 340, height: 210, deviceScaleFactor: 1, mobile: false });
  const directoryShown = () => evaluate("document.querySelector('#docSidebarToggleBtn').getAttribute('aria-expanded')==='true'");
  await wait(async () => !(await directoryShown()), 'narrow document drawer');
  const fits = await evaluate("((e) => {const r=e.getBoundingClientRect();return r.top>=0 && r.bottom<=innerHeight && r.left>=0 && r.right<=innerWidth && e.scrollWidth<=e.clientWidth;})(document.querySelector('.doc-conflict-dialog'))");
  await fs.writeFile(path.join(output, 'conflict-small.png'), Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  await key('Tab', 'Tab', 9, 8);
  assert.equal(await active(), 'docSaveConflictForceBtn');
  await key('Tab', 'Tab', 9, 8);
  assert.ok(await evaluate("document.activeElement.classList.contains('doc-conflict-explanation')"));
  await key('End', 'End', 35);
  await wait(() => evaluate("((e) => e.scrollTop+e.clientHeight>=e.scrollHeight-1)(document.activeElement)"), 'end of overwrite warning');
  await fs.writeFile(path.join(output, 'conflict-warning.png'), Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  await call('Emulation.clearDeviceMetricsOverride');
  await wait(directoryShown, 'restored wide directory');
  await key('Escape', 'Escape', 27);
  await idle();
  assert.equal(requests.length, 3);
  await assertDraft(draft, true);
  assert.deepEqual(await authors(), externalTree);
  assert.deepEqual({ firstChoice, returnedTo, secondChoice, fits },
    { firstChoice: 'docSaveConflictKeepBtn', returnedTo: 'docSourceEditor', secondChoice: 'docSaveConflictCancelBtn', fits: true });
  steps.push('The 340 × 210 confirmation kept Cancel focused, exposed the warning to keyboard scrolling and restored the wide directory. Escape kept both versions.');
  await conflict();
  await click('#docSaveConflictReloadBtn');
  await savedIdle();
  await assertDraft(external, false);
  assert.equal(await indicator(), '与文件一致');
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
  const originalName = await value(filename), stem = 'documents/scripts/session-roundtrip', name = stem + ' 第一幕';
  assert.equal((await readState()).dirty, false);
  await browser.insert(filename, 'documents/scripts/上次的草稿.txt');
  await key('z', 'KeyZ', 90, 2);
  assert.equal(await value(filename), originalName);
  assert.equal((await readState()).dirty, false);
  await click('#docCancelBtn');
  await idle();
  assert.equal((await readState()).creating, false);
  await openCreate();
  const nextName = await value(filename);
  await click(filename);
  assert.equal(await evaluate('document.activeElement.id'), 'docCreatePathInput');
  await key('Z', 'KeyZ', 90, 10);
  assert.equal(await value(filename), nextName, 'Redo in a new document must not restore the previous filename');
  assert.equal((await readState()).dirty, false);
  assert.deepEqual(await authors(), beforeCreate);
  steps.push('Undo returned the original name. Redo in a subsequent draft did not recover a name from the cancelled draft.');
  await browser.insert(filename, stem);
  await call('Input.insertText', { text: ' ' });
  await call('Input.insertText', { text: '第一幕' });
  assert.equal(await value(filename), name);
  assert.equal((await readState()).dirty, true);
  await click('#docCancelBtn');
  assert.equal(report.dialogs.length, 3);
  assert.equal(await value(filename), name);
  assert.equal((await readState()).creating, true);
  await fill(filename, nextName);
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

  await leaveEditor();
  await click(character);
  await click('#docEditBtn');
  await savedIdle();
  const beforeModes = await value(source);
  await evaluate("((e) => {e.focus();const at=e.value.indexOf('海边')+2;e.setSelectionRange(at,at);})(document.querySelector('#docSourceEditor'))");
  await call('Input.insertText', { text: '！' });
  assert.equal((await readState()).dirty, true);
  await click('#docEditBlockModeBtn');
  await ready('.doc-block-editor-text');
  await click('#docEditFieldModeBtn');
  await ready('#docFieldValue-1');
  assert.equal(await value('#docFieldValue-1'), '海边！');
  await click('#docEditSourceModeBtn');
  await ready(source);
  await key('z', 'KeyZ', 90, 2);
  assert.equal(await value(source), beforeModes);
  assert.equal((await readState()).dirty, false, 'an unchanged mode visit must not rebase line endings on the edit');
  assert.deepEqual(await authors(), tree);
  steps.push('Visiting Blocks and Fields left native Source undo able to recover the exact clean mixed-ending draft.');
  await click('#docEditFieldModeBtn');
  await click('#docFieldValue-0');
  assert.equal(await value('#docFieldValue-0'), '亮灯');
  await key('a', 'KeyA', 65, 2);
  await key('Backspace', 'Backspace', 8);
  await browser.insert('#docFieldValue-1', '木桥');
  assert.equal(await value('#docFieldValue-0'), '');
  assert.deepEqual(await authors(), tree);
  await click('#docSaveBtn');
  await savedIdle();
  const expected = chapter.replace('亮灯\n', '\r\n').replace('海边', '木桥');
  assert.deepEqual(await authors(), { ...tree, [characterPath]: hash(expected) });
  assert.equal(requests.length, 7);
  assert.equal(requests.at(-1).expectedVersion, hash(chapter));
  await navigate(true);
  await click(character);
  await click('#docEditBtn');
  await savedIdle();
  assert.equal(await value(source), expected.replace(/\r\n?/g, '\n'));
  assert.equal((await readState()).version, hash(expected));
  await click('#docEditFieldModeBtn');
  await ready('#docFieldValue-1');
  assert.deepEqual(await Promise.all([value('#docFieldValue-0'), value('#docFieldValue-1')]), ['', '木桥']);
  steps.push('Fields kept both breaks after clearing a section between CR and LF. Saving its neighbor and reopening preserved the title, empty row and exact file.');

  await click('#docEditSourceModeBtn');
  await insert('\n前言');
  await key('f', 'KeyF', 70, 2);
  await browser.insert('#sourceSearchQuery', '木桥');
  await key('Enter', 'Enter', 13);
  const selected = () => evaluate("((e) => e.value.slice(e.selectionStart,e.selectionEnd))(document.activeElement)");
  assert.equal(await selected(), '木桥');
  await key('Escape', 'Escape', 27);
  const closed = await evaluate("document.querySelector('#sourceSearchPanel').hidden");
  assert.equal(await selected(), '木桥');
  await key('f', 'KeyF', 70, 2);
  await browser.insert('#sourceSearchReplacement', '石桥');
  await click('#sourceSearchReplace');
  const reminder = () => evaluate("document.querySelector('#sourceSearchStatus').textContent.includes('请按普通流程保存')");
  assert.equal(await reminder(), true);
  assert.equal(requests.length, 7);
  await save();
  await savedIdle();
  const last = expected.replace('旅程', '旅程\n前言').replace('木桥\r\n', '石桥\n');
  assert.deepEqual(await authors(), { ...tree, [characterPath]: hash(last) });
  assert.equal(requests.length, 8);
  assert.equal(await value('#sourceSearchQuery'), '木桥');
  assert.deepEqual({ closed, reminder: await reminder() }, { closed: true, reminder: false });
  steps.push('Enter selected a match, Escape closed search at that match. Saving a replacement cleared its reminder and kept shifted mixed endings.');

  await leaveEditor();
  await click('#docEditBtn');
  await savedIdle();
  assert.equal(await value(source), last.replace(/\r\n?/g, '\n'));
  await leaveEditor();
  const externalRevision = last.replace('石桥', '榆树与灯笼');
  await fs.writeFile(path.join(root, characterPath), externalRevision);
  await click('#docEditBtn');
  await savedIdle();
  assert.equal(await value(source), externalRevision.replace(/\r\n?/g, '\n'));
  await click('#modeBrowseBtn');
  await wait(() => evaluate("document.querySelector('#modeBrowseBtn').getAttribute('aria-pressed')==='true'"), 'browse outside the editor');
  const browse = await evaluate("['#docContent','#sectionCards'].map(s=>document.querySelector(s).innerText).join(' ')");
  await fs.writeFile(path.join(output, 'browse-external.png'), Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  assert.ok(browse.includes('榆树与灯笼') && !browse.includes('石桥'), 'Browse should show the latest read: ' + browse);
  assert.equal(requests.length, 8);
  await click('#modeEditBtn'); await click('#docEditBtn');
  await savedIdle();
  assert.equal(await value(source), externalRevision.replace(/\r\n?/g, '\n'));
  steps.push('Browse presented the last verified source without another write. Returning to Edit reopened the same bytes.');
  await leaveEditor();
  const reading = await evaluate("['#docContent','#sectionCards','#metaCards'].map(s=>document.querySelector(s)).filter(e=>e.getClientRects().length>0).map(e=>e.innerText).join(' ')");
  await fs.writeFile(path.join(output, 'reader-external.png'), Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  assert.ok(reading.includes('榆树与灯笼') && !reading.includes('石桥'), 'reader should match the revision just opened in Edit: ' + reading);
  assert.equal(requests.length, 8);
  assert.deepEqual(await authors(), { ...tree, [characterPath]: hash(externalRevision) });
  steps.push('Reading after an external change showed the text just read by Edit, without another save or manual rebuild.');
  assert.ok(reading.includes('刷新预览'));
  assert.equal(await evaluate("document.querySelector('#heroBanner').offsetHeight"), 0);
  await click('#docRebuildBtn');
  await wait(() => evaluate("document.querySelector('#sectionCards').innerText.includes('榆树与灯笼')"), 'updated reading cards');
  assert.equal(await evaluate("document.querySelector('#metaCards').textContent.includes('刷新预览')"), false);
  assert.equal(requests.length, 8);
  assert.deepEqual(await authors(), { ...tree, [characterPath]: hash(externalRevision) });
  steps.push('Refresh preview restored the current cards and retired the temporary source view without writing the document.');

  await click('#docEditBtn');
  await savedIdle();
  const beforeChange = await value(source);
  await evaluate("((e)=>{e.focus();const at=e.value.indexOf('起点')+2;e.setSelectionRange(at,at);})(document.querySelector('#docSourceEditor'))");
  await call('Input.insertText', { text: '站' });
  await save(); await savedIdle();
  const station = externalRevision.replace('起点\r', '起点站\n');
  assert.deepEqual(await authors(), { ...tree, [characterPath]: hash(station) });
  await key('z', 'KeyZ', 90, 2);
  assert.equal(await value(source), beforeChange);
  assert.equal((await readState()).dirty, true);
  assert.deepEqual(await authors(), { ...tree, [characterPath]: hash(station) });
  await key('Z', 'KeyZ', 90, 10);
  assert.equal((await readState()).dirty, false);
  await key('z', 'KeyZ', 90, 2);
  await save(); await savedIdle();
  assert.equal(requests.length, 10);
  assert.equal(requests[9].expectedVersion, hash(station));
  assert.equal(await fs.readFile(path.join(root, characterPath), 'utf8'), externalRevision);
  steps.push('Native undo across Save restored the exact mixed file on the next explicit Save. Redo kept the confirmed version clean.');
  await checkNavigationEnter(browser);
  assert.equal((await readState()).dirty, false);
  assert.equal(requests.length, 10);
  assert.deepEqual(await authors(), { ...tree, [characterPath]: hash(externalRevision) });

  // Fail only the preview for the first file. The two source writes,
  // subsequent partial rebuild of another file and rereads are real.
  const pending = browser.paused.length, accepted = externalRevision.replace('榆树与灯笼', '归途和月色');
  await fill(source, accepted.replace(/\r\n?/g, '\n'));
  await call('Fetch.enable', { patterns: [{ urlPattern: base + API_PATHS.REBUILD + '*' }] });
  try {
    await click('#docSaveBtn');
    await wait(() => browser.paused[pending], 'preview after the first write');
    await call('Fetch.fulfillRequest', { requestId: browser.paused[pending].requestId, responseCode: 422,
      responseHeaders: [{ name: 'Content-Type', value: 'application/json' }],
      body: Buffer.from(JSON.stringify({ error: 'Preview unavailable for this document' })).toString('base64') });
  } finally { await call('Fetch.disable'); }
  await savedIdle();
  assert.equal(requests.length, 11);
  assert.equal(await fs.readFile(path.join(root, characterPath), 'utf8'), accepted);
  assert.match(await evaluate("document.querySelector('#docEditStatus').textContent"), /失败/);
  await leaveEditor();
  await openScript();
  await insert(' # diary');
  await save(); await savedIdle(); await leaveEditor();
  await click(character);
  await wait(async () => await value(source) === accepted.replace(/\r\n?/g, '\n'), 'first file read again');
  const reader = () => evaluate("document.querySelector('#docContent').innerText + document.querySelector('#sectionCards').innerText");
  assert.match(await reader(), /归途和月色/);
  assert.doesNotMatch(await reader(), /榆树与灯笼/);
  await click('#docEditBtn'); await savedIdle();
  assert.equal((await readState()).version, hash(accepted));
  await leaveEditor();
  assert.match(await reader(), /归途和月色/);
  assert.equal(requests.length, 12);
  assert.deepEqual(await authors(), { ...tree, [characterPath]: hash(accepted),
    [sourcePath]: hash(final.replace('\r', ' # diary\r')) });
  await fs.writeFile(path.join(output, 'partial-refresh.png'), Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  steps.push('A failed preview after saving A and a successful save of B retained the text and revision of A in reading and editing.');

  const readingPath = (await readState()).path, savedFiles = await authors();
  await browser.insert('#searchInput', '榆树与灯笼');
  const rowCount = () => evaluate("document.querySelectorAll('#docList button[data-path]').length");
  await wait(async () => await rowCount() === 1, 'single entry in the older index');
  assert.equal((await readState()).path, readingPath);
  assert.match(await evaluate("document.querySelector('#metaCards').textContent"), /刷新预览/);
  await click('#docRebuildBtn');
  await wait(async () => await rowCount() === 0, 'old search term gone after refresh');
  await savedIdle();
  assert.equal((await readState()).path, readingPath);
  assert.equal(await value('#searchInput'), '榆树与灯笼');
  assert.match(await evaluate("document.querySelector('#sectionCards').innerText"), /归途和月色/);
  assert.doesNotMatch(await evaluate("document.querySelector('#metaCards').textContent"), /刷新预览/);
  assert.match(await evaluate("document.querySelector('#docEditStatus').innerText"), /重建完成/);
  await fs.writeFile(path.join(output, 'filter-refresh.png'), Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  await click('#searchClear'); await ready(character + '.active');
  assert.equal((await readState()).path, readingPath);
  assert.deepEqual(await authors(), savedFiles);
  assert.equal(requests.length, 12);
  steps.push('Refreshing a document under its old search term kept its new cards visible even with no matching rows. Clearing search restored the active marker without writing.');

  // The previous file can leave an *empty* search field with a native
  // Redo entry. It must not come back when the author edits a second file.
  const redo = () => key('Z', 'KeyZ', 90, 10);
  for (const [field, phrase] of [['#sourceSearchReplacement', '上篇的句子'], ['#sourceSearchQuery', '上篇的查找词'],
    ['#sourcePositionLine', '3']]) {
    const go = field === '#sourcePositionLine';
    const open = () => click(go ? '#sourcePositionOpen' : '#sourceSearchOpen');
    if ((await readState()).editing) await leaveEditor();
    await click(character); await click('#docEditBtn'); await savedIdle();
    await open();
    const initial = await value(field);
    await browser.insert(field, phrase);
    await key('z', 'KeyZ', 90, 2);
    assert.equal(await value(field), initial);
    await redo();
    assert.equal(await value(field), phrase);
    await key('z', 'KeyZ', 90, 2);
    assert.equal(await value(field), initial);
    if (go) await click('#sourcePositionCancel');
    await leaveEditor(); await openScript();
    await open();
    await click(field);
    assert.equal(await value(field), initial);
    await redo();
    assert.equal(await value(field), initial, field);
    if (go) await click('#sourcePositionCancel');
  }
  assert.equal((await readState()).dirty, false);
  assert.equal(requests.length, 12);
  steps.push('Undone Find, Replace and Go to values could be redone locally but did not return in another document.');
  const openFields = async () => {
    await leaveEditor(); await click(character); await click('#docEditBtn'); await savedIdle();
    await click('#docEditFieldModeBtn'); await ready('#docFieldValue-1');
  };
  await openFields();
  const filter = '.doc-field-search';
  await browser.insert(filter, '归途');
  await key('z', 'KeyZ', 90, 2);
  assert.equal(await value(filter), '');
  await openFields(); await click(filter); await redo();
  assert.equal(await value(filter), '');
  assert.equal((await readState()).dirty, false);
  assert.equal(requests.length, 12);
  steps.push('Field filtering reopened with no Redo entry from the previous session.');

  // A dialog temporarily takes focus. Reapplying the old-value filter on
  // that blur would hide the field before the browser can give it back.
  const sectionInput = '#docFieldValue-1', draftName = Array.from({ length: 90 }, (_, i) => `第${i}行。`).join('');
  const tail = [draftName.length - 4, draftName.length - 1, 'backward'];
  const tailVisible = () => evaluate(`((e) => {
    const box = e.getBoundingClientRect(), style = getComputedStyle(e);
    const y = box.top + e.clientTop + e.scrollHeight - e.scrollTop
      - parseFloat(style.paddingBottom) - parseFloat(style.lineHeight) / 2;
    return e.scrollHeight > e.clientHeight && document.elementFromPoint(box.x + 24, y) === e;
  })(document.activeElement)`);
  const heading = () => evaluate("document.getElementById('docTitle').textContent");
  const previousTitle = await heading();
  assert.notEqual(previousTitle, path.basename(characterPath));
  await call('Emulation.setDeviceMetricsOverride', { width: 792, height: 480, deviceScaleFactor: 1, mobile: false });
  await browser.insert(filter, '归途');
  await browser.insert(sectionInput, draftName);
  await key('End', 'End', 35, 2);
  await evaluate(`document.activeElement.setSelectionRange(...${JSON.stringify(tail)})`);
  assert.ok(await tailVisible(), 'the last field row should be readable before saving');
  const changedFile = accepted.replace('旅程', '冬日来信').replace('归途和月色', '收到来信');
  await fs.writeFile(path.join(root, characterPath), changedFile);
  const changedTree = { ...savedFiles, [characterPath]: hash(changedFile) };
  const fieldConflict = async () => {
    await save();
    await ready('#docSaveConflictKeepBtn');
    assert.equal(requests.at(-1).status, 409);
    assert.equal(requests.at(-1).expectedVersion, hash(accepted));
    assert.equal(requests.at(-1).force, false);
    assert.equal(await evaluate("document.getElementById('docFieldValue-1').closest('.doc-field-row').hidden"), false);
  };
  for (const decision of ['keep', 'cancel overwrite']) {
    await fieldConflict();
    if (decision === 'keep') await click('#docSaveConflictKeepBtn');
    else {
      await click('#docSaveConflictForceBtn');
      await ready('#docSaveConflictDialogWarning');
      await key('Escape', 'Escape', 27);
    }
    await idle();
    assert.equal(await active(), 'docFieldValue-1');
    assert.deepEqual(await range(), tail);
    assert.ok(await tailVisible(), `${decision} should return the selection above the footer`);
    assert.equal(await value(filter), '归途');
    assert.equal(await value(sectionInput), draftName);
    assert.equal(await indicator(), '未保存 · 文件已在外部更改');
    assert.equal(await heading(), previousTitle);
    assert.deepEqual(await authors(), changedTree);
  }
  await fs.writeFile(path.join(output, 'filtered-keep.png'), Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  steps.push('Keep and cancelling overwrite returned the selection to the visible last row of a filtered field at 792 × 480. The edited value, query, warning and external file survived.');

  // Decline only the next read of the disposable file. Changing language
  // should describe the same failure and keep the original draft editable.
  await fieldConflict();
  await checkDeclinedReload(browser, base, idle, language, async label => {
    assert.equal(await active(), 'docFieldValue-1');
    assert.deepEqual(await range(), tail);
    assert.ok(await tailVisible(), `the selected word must remain above the error at ${label}`);
    assert.equal(await value(sectionInput), draftName);
    assert.equal(await value(filter), '归途');
    assert.equal((await readState()).version, hash(accepted));
  });
  assert.equal(requests.length, 15);
  assert.deepEqual(await authors(), changedTree);
  steps.push('A declined reload kept the field edit, version and last selection visible in three languages at three window sizes. No second read or write.');

  await fieldConflict();
  await click('#docSaveConflictReloadBtn');
  await savedIdle();
  assert.equal(await active(), 'docSourceEditor');
  assert.deepEqual((await range()).slice(0, 2), [0, 0]);
  assert.equal(await value(source), changedFile.replace(/\r\n?/g, '\n'));
  assert.equal((await readState()).version, hash(changedFile));
  assert.equal(await heading(), path.basename(characterPath));
  await call('Emulation.clearDeviceMetricsOverride');
  await fs.writeFile(path.join(output, 'filtered-reload.png'), Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  await click('#docEditBlockModeBtn'); await ready('.doc-block-editor-text');
  assert.equal(await heading(), path.basename(characterPath));
  await click('#docEditFieldModeBtn'); await ready(sectionInput);
  assert.equal(await value(filter), '');
  assert.equal(await value(sectionInput), '收到来信');
  assert.equal(await heading(), path.basename(characterPath));
  assert.equal(requests.length, 16);
  assert.deepEqual(await authors(), changedTree);
  steps.push('Reload showed the newly read text and the source filename across all three modes. The old heading, range and filter were retired.');

  // Changing one character must not transfer a CR to the following blank
  // line. The textarea alone cannot distinguish LF from CRLF.
  await leaveEditor();
  const mixed = '\uFEFF# 江边\r天色渐暗。\n\n等船。\r\n';
  const mixedFile = path.join(root, characterPath);
  await fs.writeFile(mixedFile, mixed);
  await click(script);
  await click(character);
  await click('#docEditBtn');
  await savedIdle();
  const normalized = mixed.replace(/\r\n?/g, '\n');
  assert.equal(await value(source), normalized);
  const at = normalized.indexOf('暗');
  await evaluate('((e) => {e.focus();e.setSelectionRange(' + at + ',' + (at + 1) + ');})(document.querySelector("#docSourceEditor"))');
  await call('Input.insertText', { text: '亮' });
  await save(); await savedIdle();
  const changed = mixed.replace('暗', '亮');
  assert.equal(requests.length, 17);
  assert.equal(requests.at(-1).expectedVersion, hash(mixed));
  report.blankRow = { before: mixed, expected: changed, saved: await fs.readFile(mixedFile, 'utf8') };
  assert.equal(report.blankRow.saved, changed);
  await key('z', 'KeyZ', 90, 2);
  assert.equal(await value(source), normalized);
  assert.equal((await readState()).dirty, true);
  await redo();
  assert.equal(await value(source), normalized.replace('暗', '亮'));
  assert.equal((await readState()).dirty, false);
  await leaveEditor(); await click('#docEditBtn'); await savedIdle();
  assert.equal(await value(source), normalized.replace('暗', '亮'));
  assert.equal((await readState()).version, hash(changed));
  assert.deepEqual(await authors(), { ...changedTree, [characterPath]: hash(changed) });
  assert.equal(requests.length, 17);
  steps.push('One source character changed before an LF blank line. Save, Undo, Redo and reopen kept the exact surrounding bytes.');
}

try {
  report.sources = await inputs();
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-editor-fixture-'));
  fixture.after(() => fs.rm(temporary, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  const root = path.join(temporary, 'author');
  await fs.cp(path.join(app, 'examples/scene-behaviors'), root, { recursive: true });
  const original = '\ufeff# 脚本 / 場景 😀\r\nextends Node\r\n\r\nfunc _ready() -> void:\r\n\tpass\r\n';
  await fs.writeFile(path.join(root, sourcePath), original);
  await fs.writeFile(path.join(root, characterPath), chapter);
  const env = { ...process.env, VIENTO_APP_ROOT: app, VIENTO_WORKSPACE_ROOT: root,
    XDG_CACHE_HOME: path.join(temporary, 'cache'), XDG_CONFIG_HOME: path.join(temporary, 'config'),
    XDG_DATA_HOME: path.join(temporary, 'data') };
  delete env.VIENTO_SESSION_TOKEN;
  delete env.VIENTO_PREFERENCES_PATH;
  const build = await runCommand(process.execPath, [path.join(app, 'scripts/ops/rebuild.mjs')], { cwd: app, env });
  assert.equal(build.code, 0, build.stderr);
  const base = await serve(fixture, app, env);
  const browser = await openBrowser(base, path.join(temporary, 'chrome'));
  await exercise(browser, root, original, base);
  const saved = await fingerprint(root);
  await chooseDuringStartup(browser, base);
  assert.deepEqual(await fingerprint(root), saved);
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
