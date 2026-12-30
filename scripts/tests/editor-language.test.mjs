import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import { formatMessage } from '../../web/i18n/messages.js';
import { supportedLanguages, isSupportedLanguage } from '../../web/i18n/languages.js';
import { createDocumentFieldDraft } from '../lib/document-field-draft.mjs';
import { deferred, editorHarness } from './editor-harness.mjs';
import { dialogHarness, flushDialogs } from './dialog-harness.mjs';

const original = '\uFEFF# 角色\r\n\r\n保留正文和格式。  \r\n';
const stripImports = (source) => source.replace(/^import[\s\S]*?from ['"][^'"]+['"];\n/gm, '');

async function languageHarness(overrides = {}) {
  const writes = [], reads = [], errors = [];
  const ui = await dialogHarness('../i18n/settings', { formatMessage, supportedLanguages, isSupportedLanguage });
  const translations = await fs.readFile(new URL('../../web/i18n/index.js', import.meta.url), 'utf8');
  const i18n = vm.runInContext(`(() => { ${stripImports(translations).replaceAll('export ', '')}\nreturn { t, localize, getLanguage, onLanguageChange, applyLanguage, translatePage, translateMessage, asUiMessage, isLanguage, LANGUAGES }; })()`, ui.runtime);
  Object.assign(ui.runtime, i18n);
  const h = await editorHarness({
    ...i18n, document: ui.document, window: ui.runtime.window,
    readDocSource: async (request) => { reads.push(request); return { content: original, version: '1' }; },
    writeDoc: async (payload) => { writes.push(payload); return { version: '2' }; },
    ...overrides,
  });
  // The editor and directory share the settings controller and translated DOM.
  h.runtime.formatTime = (value) => value || '';
  h.runtime.logRuntimeErrorOrMessage = (_label, error) => { errors.push(error.message); return error.message; };
  h.runtime.rebuildIndexForDoc = async () => {};
  Object.assign(h.doc, { owners: [], name: '角色', _sourceCachedText: original });
  h.runtime.renderCreateTypeOptions();
  h.runtime.updateEditorForDoc(h.doc);
  await ui.runtime.setupSettings({ load: async () => 'zh-CN', save: async () => {}, subscribe: (receive) => {
    ui.runtime.window.addEventListener('viento-language-changed', (event) => receive(event.detail.language));
  } });
  i18n.onLanguageChange(h.runtime.refreshLanguageUi);
  const switchLanguage = (language) => ui.runtime.window.dispatch('viento-language-changed', { detail: { language } });
  const begin = () => h.runtime.enterEditMode();
  const snapshot = () => ({ payload: { docs: h.state.docs.map((doc) => ({ ...doc })), workspace: h.state.workspace, generatedAt: '2026-09-23' } });
  return { ...h, ...ui, runtime: h.runtime, source: ui.element('docSourceEditor'), writes, reads, errors, switchLanguage, begin, snapshot, i18n };
}

test('language: collapsed directory groups follow their category and name when sorting changes', async () => {
  const h = await languageHarness({
    createDetailsGroup(label, count, open) {
      const node = h.document.createElement('details');
      node.className = 'doc-group'; node.open = open; node.dataset.label = label;
      return node;
    },
  });
  const rows = [h.doc, ...['太阳', '其他'].map(name => ({
    ...h.doc, name, path: 'rule/' + name, sourcePath: 'design-data/' + name + '.md', group: name,
  })), { ...h.doc, path: 'item/太阳', category: 'item', group: '太阳', sourcePath: 'design-data/other.md' }];
  h.doc.group = '海边';
  h.state.workspace = { version: 3, documentTypes: [{ id: 'rule', label: '随笔' }, { id: 'item', label: '收藏' }] };
  h.state.docs = rows;
  h.runtime.rebuildDocPathCaches(rows);
  h.runtime.renderFilteredDocs();
  await h.begin();
  h.source.value += '草稿'; h.runtime.handleSourceInput();
  const groups = () => h.element('docList').children[0].children;
  const entry = name => groups().find(group => group.dataset.label === name);
  const firstOrder = groups().map(group => group.dataset.label);
  entry('太阳').open = false; h.element('docList').scrollTop = 34;
  h.switchLanguage('en');
  assert.notDeepEqual(groups().map(group => group.dataset.label), firstOrder);
  for (const language of ['en', 'ja', 'zh-CN']) {
    h.switchLanguage(language);
    assert.equal(entry('海边').open, true);
    assert.equal(entry('太阳').open, false);
    assert.equal(h.element('docList').children[1].children[0].open, true);
    assert.equal(h.element('docList').scrollTop, 34);
    assert.equal(h.state.activePath, h.doc.path);
    assert.ok(h.source.value.endsWith('草稿'));
  }
  assert.deepEqual(h.writes, []);
});

test('language: ungrouped documents stay separate from a group the author named 其他', async () => {
  const h = await languageHarness({
    createDetailsGroup(label, count, open) {
      const node = h.document.createElement('details');
      node.className = 'doc-group'; node.open = open; node.dataset.label = label;
      return node;
    },
  });
  const rows = [h.doc, { ...h.doc, name: '其他', path: 'rule/other', sourcePath: 'design-data/other.md', group: '其他' }];
  delete h.doc.group;
  h.state.workspace = { version: 3, documentTypes: [{ id: 'rule', label: '随笔' }] };
  h.state.docs = rows;
  h.runtime.rebuildDocPathCaches(rows);
  h.runtime.renderFilteredDocs();
  const groups = () => h.element('docList').children[0].children;
  const group = name => groups().find(entry => entry.dataset.label === name);
  assert.equal(groups().length, 2);
  group('未归组').open = false;
  for (const [language, missing] of [['en', 'Ungrouped'], ['ja', '所属なし'], ['zh-CN', '未归组']]) {
    h.switchLanguage(language);
    assert.equal(group('其他').open, true);
    assert.equal(group(missing).open, false);
  }
  assert.equal(Object.hasOwn(h.doc, 'group'), false);
  assert.equal(rows[1].group, '其他');
});

test('directory tabs transfer keyboard focus to the selected category without discarding a draft', async () => {
  const h = await languageHarness();
  h.state.workspace = { version: 3, documentTypes: [{ id: 'rule', label: '随笔' }, { id: 'item', label: '收藏' }] };
  h.runtime.renderFilteredDocs(); await h.begin();
  h.source.value += '草稿'; h.runtime.handleSourceInput();
  const tabs = () => h.element('categoryTabs').querySelectorAll('button');
  tabs()[0].focus();
  for (const extras of [{ ctrlKey: true }, { shiftKey: true }, { altKey: true }, { metaKey: true }, { isComposing: true }, { keyCode: 229 }, { key: 'Tab' }]) {
    const event = tabs()[0].dispatch('keydown', { key: 'ArrowRight', ...extras });
    assert.ok(!event.defaultPrevented); assert.equal(h.state.activeTab, 'all');
  }
  for (const [key, index] of [['ArrowLeft', 2], ['ArrowRight', 0], ['End', 2], ['ArrowLeft', 1], ['Home', 0]]) {
    const event = h.document.activeElement.dispatch('keydown', { key });
    assert.equal(event.defaultPrevented, true);
    assert.ok(h.document.activeElement === tabs()[index]);
    assert.equal(tabs()[index].getAttribute('aria-selected'), 'true');
    assert.deepEqual(tabs().map(tab => tab.getAttribute('tabindex')), [0, 1, 2].map(i => i === index ? '0' : '-1'));
    assert.equal(h.state.activePath, h.doc.path);
    assert.ok(h.source.value.endsWith('草稿'));
  }
  h.switchLanguage('ja'); assert.ok(h.document.activeElement === tabs()[0]);
  h.source.focus(); h.switchLanguage('en'); assert.ok(h.document.activeElement === h.source);
  assert.deepEqual(h.writes, []);
});

test('language: source location keeps the authored path instead of exposing the generated cache prefix', async () => {
  const h = await languageHarness();
  h.doc.sourcePath = 'docs-standard/design-data/design-rules/编辑检查.md';
  for (const language of ['ja', 'en', 'zh-CN']) {
    h.switchLanguage(language);
    assert.ok(h.element('docEditPath').textContent.endsWith('design-data/design-rules/编辑检查.md'));
    assert.ok(!h.element('docEditPath').textContent.includes('docs-standard/'));
  }
  assert.deepEqual(h.writes, []);
});

for (const mode of ['source', 'blocks']) test(`language: ${mode} draft, cursor and original bytes survive settings changes and save`, async () => {
  const h = await languageHarness(); await h.begin();
  if (mode === 'blocks') h.runtime.setEditInputMode('blocks');
  const input = mode === 'blocks' ? h.element('docBlockEditor').querySelectorAll('textarea')[1] : h.source;
  input.value += '未保存的内容'; input.selectionStart = 2; input.selectionEnd = 5; input.scrollTop = 37; input.focus();
  h.runtime.refreshEditSessionDirtyState();
  const content = h.runtime.getCurrentEditContent();
  for (const language of ['en', 'ja', 'zh-CN', 'ja', 'en']) {
    h.switchLanguage(language);
    assert.equal(h.i18n.getLanguage(), language);
    assert.equal(h.element('languageSelect').value, language);
    assert.equal(h.document.activeElement, input);
    assert.deepEqual([input.selectionStart, input.selectionEnd, input.scrollTop], [2, 5, 37]);
    assert.equal(h.runtime.getCurrentEditContent(), content);
    assert.equal(h.state.editInputMode, mode);
    assert.equal(h.state.editHasUnsavedChanges, true);
    assert.equal(h.state.activeEditSourceVersion, '1');
    assert.equal(mode === 'blocks' ? h.element('docBlockEditor').querySelectorAll('textarea')[1] : h.source, input);
  }
  await h.runtime.saveCurrentDoc();
  assert.equal(h.writes.length, 1);
  assert.equal(h.writes[0].content, content);
  assert.equal(h.writes[0].expectedVersion, '1');
  assert.ok(content.startsWith('\uFEFF'));
  assert.ok(content.includes('\r\n'));
  assert.equal(h.state.editHasUnsavedChanges, false);
  assert.equal(h.state.activeEditSourceVersion, '2');
});

test('language: switching during an original-source read preserves the pending request and opens its result', async () => {
  const response = deferred(); let reads = 0;
  const h = await languageHarness({ readDocSource: () => { reads += 1; return response.promise; } });
  const opening = h.begin();
  assert.equal(h.state.isLoadingSource, true);
  h.switchLanguage('en');
  assert.equal(h.state.isLoadingSource, true);
  assert.equal(h.element('docSaveBtn').disabled, true);
  assert.equal(h.source.readOnly, true);
  response.resolve({ content: original, version: '3' }); await opening;
  assert.equal(reads, 1);
  assert.equal(h.runtime.getCurrentEditContent(), original);
  assert.equal(h.state.activeEditSourceVersion, '3');
  assert.equal(h.source.readOnly, false);
  assert.deepEqual(h.writes, []);
});

for (const [locale, settings, save] of [['en', 'Settings', 'Save changes'], ['ja', '設定', '変更を保存']]) test(`language: choosing ${locale} in settings updates the editor without changing its draft or selection`, async () => {
  const h = await languageHarness(); await h.begin();
  h.source.value += '未保存'; h.source.selectionStart = 3; h.source.selectionEnd = 6;
  h.runtime.refreshEditSessionDirtyState(); const content = h.runtime.getCurrentEditContent();
  h.element('settingsBtn').click();
  h.element('languageSelect').value = locale; h.element('languageSelect').dispatch('change');
  await flushDialogs();
  assert.equal(h.element('settingsTitle').textContent, settings);
  assert.equal(h.element('docSaveBtn').textContent, save);
  assert.equal(h.element('languageSelect').disabled, false);
  assert.equal(h.runtime.getCurrentEditContent(), content);
  assert.deepEqual([h.source.selectionStart, h.source.selectionEnd], [3, 6]);
  assert.equal(h.state.editHasUnsavedChanges, true);
  assert.deepEqual(h.writes, []);
});

test('language: built-in create options translate in place without restarting the pending template or changing its path', async () => {
  const template = deferred(); let requests = 0;
  const h = await languageHarness({ loadTemplateContent: () => { requests += 1; return template.promise; } });
  const creating = h.runtime.enterCreateMode();
  const type = h.state.activeCreateType, path = h.element('docCreatePathInput').value;
  const option = h.element('docCreateTypeSelect').querySelectorAll('option').find((item) => item.value === 'item');
  assert.equal(option.textContent, '物品');
  const heading = h.element('docCreateTypeName');
  assert.equal(heading.textContent, h.runtime.paths.getCreateTypeLabel(type));
  h.switchLanguage('en');
  assert.equal(option.textContent, 'Items');
  assert.equal(heading.textContent, h.runtime.paths.getCreateTypeLabel(type));
  assert.equal(h.element('docCreateTypeSelect').querySelectorAll('option').find((item) => item.value === 'item'), option);
  assert.equal(h.state.activeCreateType, type);
  assert.equal(h.element('docCreatePathInput').value, path);
  assert.equal(h.state.isLoadingTemplate, true);
  template.resolve(original); await creating;
  assert.equal(requests, 1);
  assert.equal(h.runtime.getCurrentEditContent(), original);
  assert.equal(h.state.isCreating, true);
  assert.deepEqual(h.writes, []);
});

test('language: a failed template is still explained after correcting the draft name', async () => {
  const reason = '空白の手紙.md / 17';
  const h = await languageHarness({ loadTemplateContent: async () => { throw new Error(reason); } });
  await h.runtime.enterCreateMode();
  const path = h.element('docCreatePathInput'), status = () => h.element('docEditStatus').textContent;
  assert.match(status(), /模板加载失败/);
  path.value = '';
  h.runtime.creation.pathChanged(true);
  assert.match(status(), /请先填写新建路径/);
  path.value = 'design-data/今日の物語.md';
  h.runtime.creation.pathChanged(true);
  h.runtime.creation.pathChanged(false);
  assert.match(status(), /模板加载失败/);
  for (const [language, text] of [['en', /blank template/i], ['ja', /空のテンプレート/], ['zh-CN', /模板加载失败/]]) {
    h.switchLanguage(language);
    assert.match(status(), text);
    assert.ok(status().includes(reason));
    assert.equal(h.source.value, '');
    assert.equal(path.value, 'design-data/今日の物語.md');
  }
  assert.deepEqual(h.errors, [reason]);
  assert.deepEqual(h.writes, []);
});

test('language: a missing template explains the blank draft once and leaves the original in diagnostics', async () => {
  const reason = '模板加载失败（404：Not found） / 草稿 № 7';
  const error = Object.assign(new Error(reason), { status: 'HTTP/1.1 404 Not Found', code: 'not_found' });
  const h = await languageHarness({ loadTemplateContent: async () => { throw error; } });
  await h.runtime.enterCreateMode();
  const path = h.element('docCreatePathInput'), status = () => h.element('docEditStatus').textContent;
  path.value = 'design-data/'; h.runtime.creation.pathChanged(true);
  assert.match(status(), /新建路径无效/);
  path.value = 'design-data/归途 正文.txt'; h.runtime.creation.pathChanged(true);
  error.status = 500;
  for (const [language, expected] of [
    ['zh-CN', '模板加载失败（404），当前草稿使用空模板，可继续编辑。'],
    ['en', 'Template not found (404). This draft uses a blank template. You can keep writing.'],
    ['ja', 'テンプレートが見つかりません（404）。空のテンプレートで編集を続けられます。'],
  ]) {
    h.switchLanguage(language);
    assert.equal(status(), expected);
    assert.equal(path.value, 'design-data/归途 正文.txt');
    assert.equal(h.source.value, '');
    assert.equal(h.element('docSaveBtn').disabled, false);
  }
  assert.deepEqual(h.errors, [reason]);
  assert.deepEqual(h.writes, []);
});

test('language: template failure and filename validation can change language while a draft is open', async () => {
  const h = await languageHarness({ loadTemplateContent: async () => { throw new Error('草稿 / 17'); } });
  await h.runtime.enterCreateMode();
  const status = () => h.element('docEditStatus').textContent;
  h.switchLanguage('en');
  assert.match(status(), /blank template/i);
  assert.ok(status().includes('草稿 / 17'));
  h.element('docCreatePathInput').value = 'design-data/';
  h.runtime.creation.pathChanged(true);
  assert.match(status(), /Invalid document path/);
  h.switchLanguage('ja');
  assert.match(status(), /ドキュメントのパスが無効です/);
  h.switchLanguage('zh-CN');
  assert.match(status(), /新建路径无效/);
  assert.deepEqual(h.errors, ['草稿 / 17']);
});

test('language: a collision notice belongs to its target through blur, rename and undo', async () => {
  const writes = [];
  const h = await languageHarness({ writeDoc: async request => {
    writes.push(request);
    throw Object.assign(new Error('exists'), { status: 409, payload: { error: 'document already exists' } });
  } });
  await h.runtime.enterCreateMode();
  const path = h.element('docCreatePathInput'), status = () => h.element('docEditStatus').textContent;
  path.value = 'design-data/上篇.md';
  h.runtime.creation.pathChanged(true);
  await h.runtime.saveCurrentDoc();
  assert.match(status(), /路径已存在/);
  h.runtime.creation.pathChanged(false);
  assert.match(status(), /路径已存在/);
  path.value = 'design-data/下篇.md';
  h.runtime.creation.pathChanged(true);
  assert.doesNotMatch(status(), /路径已存在/);
  path.value = 'design-data/上篇.md';
  h.runtime.creation.pathChanged(true);
  assert.match(status(), /路径已存在/);
  h.switchLanguage('en');
  assert.match(status(), /path exists/i);
  assert.equal(writes.length, 1);
});

for (const result of ['exists', 'unconfirmed']) test('language: switching editing surfaces keeps the new-file warning for ' + result, async () => {
  const calls = [];
  const h = await languageHarness({
    loadTemplateContent: async () => { throw Object.assign(new Error('template missing'), { status: 404 }); },
    loadDocumentFields: async (content, path) => createDocumentFieldDraft(content, path),
    writeDoc: async request => {
      calls.push(request);
      if (calls.length > 1) return { version: '7' };
      if (result === 'unconfirmed') return {};
      throw Object.assign(new Error('exists'), { status: 409, payload: { error: 'document already exists' } });
    },
  });
  const status = () => h.element('docEditStatus').textContent;
  const path = name => {
    h.element('docCreatePathInput').value = 'design-data/' + name + '.txt';
    h.runtime.creation.pathChanged(true);
  };
  await h.runtime.enterCreateMode();
  h.source.value = '标题：傍晚\n'; h.runtime.handleSourceInput();
  path('傍晚');
  await h.runtime.saveCurrentDoc();
  const before = status();
  assert.match(before, result === 'exists' ? /路径已存在/ : /无法确认/);
  await h.runtime.enterFieldEditMode();
  assert.equal(h.state.editInputMode, 'fields');
  assert.equal(status(), before);
  h.runtime.setEditInputMode('source');
  assert.equal(status(), before);
  h.switchLanguage('en');
  assert.match(status(), result === 'exists' ? /path exists/i : /not confirm|unable to confirm/i);
  path('清晨');
  assert.match(status(), /blank template/i);
  h.switchLanguage('zh-CN');
  path('傍晚');
  assert.equal(status(), before);
  path('清晨');
  assert.match(status(), /模板加载失败/);
  assert.equal(calls.length, 1);
  assert.equal(h.runtime.getCurrentEditContent(), '标题：傍晚\n');
  await h.runtime.saveCurrentDoc();
  assert.equal(calls.length, 2);
  assert.equal(h.state.isCreating, false);
  await h.runtime.enterFieldEditMode();
  h.runtime.setEditInputMode('source');
  assert.doesNotMatch(status(), /模板加载失败|路径已存在|无法确认/);
  assert.deepEqual(h.errors, ['template missing']);
});

test('language: authored type labels and new draft paths are never translated', async () => {
  const h = await languageHarness({ loadTemplateContent: async () => original });
  h.state.workspace = { documentTypes: [{ id: 'item', label: '物品', directory: 'items', templateSource: 'templates/item.md' }] };
  h.runtime.renderCreateTypeOptions(); await h.runtime.enterCreateMode();
  h.element('docCreatePathInput').value = 'design-data/items/保存.md';
  h.source.value += '创作者写的保存与物品'; h.runtime.refreshEditSessionDirtyState();
  const content = h.runtime.getCurrentEditContent();
  h.switchLanguage('en');
  assert.equal(h.element('docCreateTypeSelect').querySelector('option').textContent, '物品');
  assert.equal(h.element('docCreateTypeName').textContent, '物品');
  assert.equal(h.element('docCreatePathInput').value, 'design-data/items/保存.md');
  assert.equal(h.runtime.getCurrentEditContent(), content);
  assert.equal(h.state.editHasUnsavedChanges, true);
  assert.equal(h.state.isCreating, true);
});

test('language: a pending save retains disabled mode controls and cannot be submitted twice', async () => {
  const response = deferred(); const writes = [];
  const h = await languageHarness({ writeDoc: (payload) => { writes.push(payload); return response.promise; } });
  await h.begin(); h.source.value += '继续编辑'; h.runtime.refreshEditSessionDirtyState();
  const saving = h.runtime.saveCurrentDoc();
  h.switchLanguage('en');
  assert.equal(h.element('docSaveBtn').textContent, 'Saving…');
  assert.equal(h.element('modeEditBtn').disabled, true);
  assert.equal(h.element('modeEditBtn').getAttribute('aria-disabled'), 'true');
  assert.equal(h.element('modeBrowseBtn').disabled, true);
  assert.equal(h.source.readOnly, true);
  await h.runtime.saveCurrentDoc(); h.runtime.setMode('browse');
  assert.equal(h.state.mode, 'edit'); assert.equal(writes.length, 1);
  response.resolve({ version: '2' }); await saving;
  assert.equal(h.element('modeEditBtn').disabled, false);
  assert.equal(h.element('modeEditBtn').getAttribute('aria-disabled'), 'false');
  assert.equal(h.source.readOnly, false);
});

test('language: a read-only backend keeps edit mode unavailable after refresh', async () => {
  const h = await languageHarness(); h.state.mode = 'browse'; h.state.editBackendAvailable = false;
  h.runtime.setModeUi(); h.switchLanguage('en');
  assert.equal(h.element('modeEditBtn').disabled, true);
  assert.equal(h.element('modeEditBtn').getAttribute('aria-disabled'), 'true');
  h.runtime.setMode('edit'); assert.equal(h.state.mode, 'browse');
});

for (const mode of ['default', 'force']) test(`language: ${mode} conflict retains its draft, decision and overwrite warning`, async () => {
  const h = await languageHarness(); await h.begin();
  h.source.value += '冲突草稿'; h.runtime.refreshEditSessionDirtyState();
  const content = h.runtime.getCurrentEditContent();
  const decision = h.runtime.openSaveConflictDialog({ currentVersion: `sha256:12345678${'a'.repeat(56)}`, lastModified: '2026-09-23' }, { mode });
  let settled = false; decision.then(() => { settled = true; });
  h.switchLanguage('en'); await flushDialogs();
  assert.equal(settled, false);
  assert.equal(h.runtime.getCurrentEditContent(), content);
  assert.equal(h.state.editHasUnsavedChanges, true);
  assert.match(h.element('docSaveConflictDialogMessage').textContent, /12345678/);
  assert.match(h.element('docSaveConflictDialogTitle').textContent, mode === 'force' ? /overwrite/i : /conflict/i);
  assert.equal(h.element('docSaveConflictDialogWarning').classList.contains('is-hidden'), mode !== 'force');
  assert.equal(h.element('docSaveConflictReloadBtn').classList.contains('is-hidden'), mode === 'force');
  if (mode === 'force') {
    for (const [locale, message] of [['en', /version shown above/], ['ja', /上記のバージョン/], ['zh-CN', /只会覆盖上面显示的版本/]]) {
      h.switchLanguage(locale);
      assert.match(h.element('docSaveConflictDialogWarning').textContent, message);
      assert.match(h.element('docSaveConflictDialogMessage').textContent, /12345678/);
      assert.equal(settled, false);
    }
  }
  h.runtime.resolveSaveConflictAction('cancel'); assert.equal(await decision, 'cancel');
  assert.equal(h.runtime.getCurrentEditContent(), content);
  assert.deepEqual(h.writes, []);
});

for (const populated of [false, true]) test(`language: index loading remains visible with ${populated ? 'an existing draft' : 'an empty catalog'}`, async () => {
  const response = deferred(); let reads = 0;
  const h = await languageHarness({ loadDocIndexPayload: () => { reads += 1; return response.promise; } });
  if (populated) { await h.begin(); h.source.value += '草稿'; h.runtime.refreshEditSessionDirtyState(); }
  else { h.state.docs = []; h.state.activePath = ''; h.runtime.rebuildDocPathCaches([]); }
  const content = h.runtime.getCurrentEditContent();
  const loading = h.runtime.loadData();
  h.switchLanguage('en');
  assert.equal(h.element('status').textContent, 'Loading document index…');
  assert.match(h.element('docList').textContent, /Loading document index/);
  assert.equal(h.element('docLoadRetryBtn').hidden, true);
  response.resolve(h.snapshot()); await loading;
  assert.equal(reads, 1);
  assert.equal(h.runtime.getCurrentEditContent(), content);
  assert.doesNotMatch(h.element('status').textContent, /Loading document index/);
  assert.deepEqual(h.errors, []);
});

test('language: failed index retains the error and force-retry action, then recovers after a successful retry', async () => {
  const h = await languageHarness({ loadDocIndexPayload: async () => { throw new Error('fixture-index-offline'); } });
  await h.begin(); h.source.value += '草稿'; h.runtime.refreshEditSessionDirtyState();
  const content = h.runtime.getCurrentEditContent();
  await h.runtime.loadData({ isRetryAttempt: true });
  h.switchLanguage('en');
  assert.match(h.element('status').textContent, /Loading failed.*fixture-index-offline/);
  assert.match(h.element('docList').textContent, /fixture-index-offline/);
  assert.equal(h.element('docLoadRetryBtn').textContent, 'Clear cache and retry');
  assert.equal(h.element('docLoadRetryBtn').dataset.retryMode, 'force');
  assert.equal(h.element('docLoadRetryBtn').hidden, false);
  const response = deferred(); h.runtime.loadDocIndexPayload = () => response.promise;
  const retrying = h.runtime.retryLoadData({ forceCacheBust: true });
  h.switchLanguage('zh-CN');
  assert.match(h.element('status').textContent, /正在加载文档索引/);
  assert.equal(h.element('docLoadRetryBtn').hidden, true);
  response.resolve(h.snapshot()); await retrying; h.switchLanguage('en');
  assert.doesNotMatch(h.element('status').textContent, /failed|Loading|fixture-index-offline/);
  assert.equal(h.element('docLoadRetryBtn').hidden, true);
  assert.equal(h.runtime.getCurrentEditContent(), content);
  assert.equal(h.state.editHasUnsavedChanges, true);
  assert.deepEqual(h.writes, []);
});

test('language: late index failures cannot replace the current loading or successful view', async () => {
  const requests = [];
  const h = await languageHarness({ loadDocIndexPayload: () => { const response = deferred(); requests.push(response); return response.promise; } });
  await h.begin();
  const first = h.runtime.loadData(), second = h.runtime.loadData(), current = h.runtime.loadData();
  requests[0].reject(new Error('stale-first')); await first;
  h.switchLanguage('en');
  assert.equal(h.element('status').textContent, 'Loading document index…');
  requests[2].resolve(h.snapshot()); await current;
  requests[1].reject(new Error('stale-second')); await second;
  h.switchLanguage('zh-CN');
  assert.match(h.element('status').textContent, /当前显示/);
  assert.equal(h.element('docLoadRetryBtn').hidden, true);
  assert.deepEqual(h.errors, []);
  assert.equal(h.runtime.getCurrentEditContent(), original);
});
