import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { prepareEditorSave, dispatchEditorSave } from '../../engine/editor-save.mjs';
import { API_ERRORS, API_REQUEST_KEYS } from '../../engine/document-contract.mjs';
import { createDocumentStore } from '../../engine/document-store.mjs';
import { editorBaseline } from '../../engine/editor-session.mjs';
import { createNodeDocumentStorage } from '../adapters/node-document-storage.mjs';
import { documentContentVersion } from '../lib/doc-file-store.mjs';
import { bindEditorEvents } from '../../web/modules/app-editor-events.js';
import { applyLanguage, getLanguage } from '../../web/i18n/index.js';
import { dialogHarness } from './dialog-harness.mjs';
import { editorHarness, deferred } from './editor-harness.mjs';

const path = 'documents/test.md', content = '\uFEFF# 修改\r\n正文  \r\n';
const draft = { path, content, editing: true, creating: false, baseline: editorBaseline('first', '1') };
const conflict = () => Object.assign(new Error('editing conflict'), {
  status: 409, payload: { errorCode: API_ERRORS.conflict, currentVersion: '2' },
});

test('existing commands bind source and revision while creation binds the chosen type and carries no overwrite flag', () => {
  const command = prepareEditorSave(draft, 'docs-standard/' + path);
  assert.equal(command.pathValue, 'docs-standard/' + path);
  assert.equal(command.expectedVersion, '1');
  assert.equal(command.force, false);
  assert.throws(() => { command.content = 'after confirmation'; }, TypeError);
  assert.equal(prepareEditorSave(draft, 'documents/other.md'), null);
  assert.equal(prepareEditorSave({ ...draft, baseline: editorBaseline('first', 'invalid') }, path), null);
  const create = prepareEditorSave({ ...draft, creating: true, documentType: 'script' });
  assert.deepEqual(create, { isCreate: true, pathValue: path, content, documentType: 'script' });
});

test('an overwrite changes only the expected revision, and a second conflict ends the command', async () => {
  const writes = [];
  let reviews = 0;
  const result = await dispatchEditorSave(prepareEditorSave(draft, path), {
    isCurrent: () => true, resolveConflict: () => { reviews++; return 'force'; },
    write: async request => { writes.push(request); throw conflict(); },
  });
  assert.equal(result.kind, 'failed');
  assert.equal(reviews, 1);
  assert.deepEqual(writes, ['1', '2'].map(expectedVersion => ({ pathValue: path, content, expectedVersion, force: false })));
});

test('a line number in a diagnostic cannot open the overwrite dialog or clear an uncertain save', async () => {
  for (const status of ['line 409', 409.5, -409, [409], '4096', 'HTTP 409.0']) {
    let writes = 0, dialogs = 0;
    const result = await dispatchEditorSave(prepareEditorSave(draft, path), {
      isCurrent: () => true,
      resolveConflict: () => { dialogs++; return 'keep'; },
      write: async () => { writes++; throw Object.assign(conflict(), { status }); },
    });
    assert.deepEqual([writes, dialogs, result.kind, result.status, result.review],
      [1, 0, 'failed', 0, 'unconfirmed'], JSON.stringify(status));
  }
  const error = conflict();
  delete error.status;
  error.statusCode = 'HTTP/1.1 409 Conflict';
  const known = await dispatchEditorSave(prepareEditorSave(draft, path), {
    isCurrent: () => true, write: async () => { throw error; }, resolveConflict: () => 'keep',
  });
  assert.deepEqual(known, { kind: 'resolved', action: 'keep' });
});

test('the conflict dialog belongs to the matching file and an explicit error takes priority over quoted text', async () => {
  for (const [payload, expected] of [
    [{ path: 'documents/another.md', errorCode: API_ERRORS.conflict }, 'unconfirmed'],
    [{ path: null, errorCode: API_ERRORS.conflict }, 'unconfirmed'],
    [{ errorCode: API_ERRORS.missingExpectedVersion, error: API_ERRORS.conflict }, null],
    [{ errorCode: API_ERRORS.alreadyExists, message: API_ERRORS.conflict }, null],
    [{ error: 'previous response: ' + API_ERRORS.conflict }, null],
    [{ path: 'docs-standard/' + path, error: API_ERRORS.conflict }, 'keep'],
  ]) {
    const calls = [];
    const result = await dispatchEditorSave(prepareEditorSave(draft, path), {
      isCurrent: () => true,
      write: async () => {
        calls.push('write');
        throw Object.assign(new Error('editor feedback'), { status: 409, payload: { ...payload, currentVersion: '2' } });
      },
      resolveConflict: () => { calls.push('dialog'); return 'keep'; },
    });
    assert.deepEqual(calls, expected === 'keep' ? ['write', 'dialog'] : ['write'], JSON.stringify(payload));
    assert.equal(result.action ?? result.review, expected);
  }
});

test('overwrite approval is for the displayed revision only, even if another editor saves during confirmation', async t => {
  const root = await fs.mkdtemp(join(tmpdir(), 'viento-editor-conflict-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const file = join(root, 'draft.md'), original = '\uFEFF# 初稿\r\n正文  \r\n';
  const reviewed = original.replace('初稿', '外部一'), newer = original.replace('初稿', '外部二');
  await fs.writeFile(file, original);
  const requests = [], published = [], dialogs = [];
  const store = createDocumentStore({
    editablePrefixes: ['design-data/'], onWrite: path => published.push(path),
    storage: createNodeDocumentStorage({ root, resolvePath: async relativePath =>
      ({ relativePath, absolutePath: file, exists: true }) }),
  });
  const ui = await dialogHarness('app-doc-service', {
    API_REQUEST_KEYS,
    async fetchJsonApiRequest(_url, { body }) {
      const request = JSON.parse(body);
      requests.push(request);
      try { return { payload: await store.writeDoc(request) }; }
      catch (error) { throw Object.assign(error, { payload: { ...error.payload, errorCode: error.errorCode } }); }
    },
  });
  ui.document.addEventListener = (...args) => ui.document.body.addEventListener(...args);
  const h = await editorHarness({ document: ui.document, window: ui.runtime.window, writeDoc: ui.runtime.writeDoc,
    readDocSource: ({ pathValue }) => store.getDocByPath(pathValue) });
  h.bindPage({ bindEditorEvents });
  let rebuilds = 0;
  h.runtime.rebuildIndexForDoc = async () => { rebuilds++; };
  await h.runtime.enterEditMode();
  const source = ui.element('docSourceEditor');
  source.value = content;
  source.dispatch('input');
  const before = h.runtime.captureEditorDraft();
  assert.equal(before.content, content);
  await fs.writeFile(file, reviewed);
  const ask = h.runtime.openSaveConflictDialog;
  h.runtime.openSaveConflictDialog = async (payload, options) => {
    dialogs.push([payload.currentVersion, options?.mode || 'default']);
    const decision = ask(payload, options);
    assert.ok(ui.element('docSaveConflictDialogMessage').textContent.includes(payload.currentVersion.slice(7, 15)));
    if (dialogs.length === 2) await fs.writeFile(file, newer);
    ui.element('docSaveConflictForceBtn').click();
    return decision;
  };
  await h.runtime.saveCurrentDoc();
  assert.equal(await fs.readFile(file, 'utf8'), newer);
  assert.deepEqual(published, []);
  assert.equal(rebuilds, 0);
  assert.deepEqual(h.runtime.captureEditorDraft(), before);
  assert.equal(h.state.activeEditSourceVersion, documentContentVersion(original));
  assert.equal(h.state.isSaving, false);
  assert.equal(source.readOnly, false);
  assert.equal(ui.element('docSaveBtn').disabled, false);
  assert.match(ui.element('docEditStatus').textContent, /文件再次更改.*草稿已保留/);
  assert.equal(requests.length, 2);
  assert.equal(dialogs.length, 2);
  // The author can explicitly review and approve the now-current version.
  await h.runtime.saveCurrentDoc();
  assert.deepEqual(dialogs, [reviewed, newer].flatMap(text =>
    ['default', 'force'].map(mode => [documentContentVersion(text), mode])));
  assert.deepEqual(requests.map(r => r[API_REQUEST_KEYS.expectedVersion]),
    [original, reviewed, original, newer].map(documentContentVersion));
  assert.ok(requests.every(r => !r.force && r.content === content && r.path === h.doc.sourcePath));
  assert.deepEqual(published, [h.doc.sourcePath]);
  assert.equal(rebuilds, 1);
  assert.equal(h.runtime.captureEditorDraft(), null);
  assert.equal(h.state.activeEditSourceVersion, documentContentVersion(content));
  assert.equal(await fs.readFile(file, 'utf8'), content);
});

test('lost or inconsistent receipts keep the old revision and cannot trigger a preview rebuild', async () => {
  for (const reply of [undefined, { ok: false, version: '3' }, { version: 'bad' }, { version: '4', path: 'design-data/other.md' }]) {
    let writes = 0, rebuilds = 0;
    const h = await editorHarness({ writeDoc: async () => { writes++; return reply; } });
    h.runtime.rebuildIndexForDoc = () => { rebuilds++; };
    h.begin('start', '1'); h.source.value = 'my draft';
    await h.runtime.saveCurrentDoc();
    assert.equal(writes, 1);
    assert.equal(rebuilds, 0);
    assert.ok(h.state.editHasUnsavedChanges);
    assert.equal(h.state.activeEditSourceVersion, '1');
    assert.equal(h.doc._sourceVersion, '1');
    assert.match(h.element('docEditStatus').textContent, /无法确认/);
  }
});

for (const outcome of ['conflict', 'unconfirmed']) {
  test('undo after ' + outcome + ' cannot claim the visible draft matches the file', async () => {
    let writes = 0;
    const h = await editorHarness({ writeDoc: async () => {
      if (++writes > 1) return { version: '3' };
      if (outcome === 'unconfirmed') return {};
      throw Object.assign(new Error('conflict'), {
        status: 409, payload: { error: 'document was modified by another client', currentVersion: '2' },
      });
    } });
    h.runtime.openSaveConflictDialog = async () => '2';
    h.runtime.rebuildIndexForDoc = async () => {};
    h.begin('晨光', '1');
    h.source.value = '天亮'; h.runtime.handleSourceInput();
    await h.runtime.saveCurrentDoc();
    const indicator = h.element('docEditDirtyIndicator');
    h.runtime.setEditInputMode('blocks');
    h.runtime.setEditInputMode('source');
    h.source.value = '晨光'; h.runtime.handleSourceInput();
    assert.equal(h.state.editHasUnsavedChanges, false);
    assert.equal(indicator.textContent, outcome === 'conflict' ? '文件已在外部更改' : '保存结果待核对');
    assert.ok(indicator.classList.contains('is-unsaved'));
    assert.equal(h.runtime.sourceEditorContext().atSavedRevision, false);
    assert.equal(h.state.activeEditSourceVersion, '1');
    assert.equal(writes, 1);
    h.source.value = '新一稿'; h.runtime.handleSourceInput();
    await h.runtime.saveCurrentDoc();
    assert.equal(writes, 2);
    assert.equal(h.state.activeEditSourceVersion, '3');
    assert.equal(indicator.textContent, '与文件一致');
    assert.equal(h.runtime.sourceEditorContext().atSavedRevision, true);
  });
}

test('a new draft remembers each filename with an unconfirmed save until a verified save', async () => {
  const writes = [];
  const h = await editorHarness({ writeDoc: async command => {
    writes.push(command.pathValue);
    return writes.length === 3 ? { version: '3' } : {};
  } });
  h.runtime.rebuildIndexForDoc = async () => {};
  await h.runtime.enterCreateMode();
  h.source.value = '清晨的海边'; h.runtime.handleSourceInput();
  const label = h.element('docEditDirtyIndicator');
  function filename(name) {
    h.element('docCreatePathInput').value = 'design-data/' + name;
    h.runtime.creation.pathChanged(true);
  }
  for (const name of ['海边', '日出']) {
    filename(name);
    assert.equal(label.textContent, '未保存');
    await h.runtime.saveCurrentDoc();
    assert.equal(label.textContent, '保存结果待核对');
  }
  filename('新名字');
  assert.equal(label.textContent, '未保存');
  for (const name of ['海边', '日出.txt', '海边.txt']) {
    filename(name);
    assert.equal(label.textContent, '保存结果待核对');
  }
  assert.equal(h.runtime.captureEditorDraft().content, '清晨的海边');
  assert.deepEqual(writes, ['design-data/海边.txt', 'design-data/日出.txt']);
  await h.runtime.saveCurrentDoc();
  assert.equal(writes[2], writes[0]);
  assert.equal(label.textContent, '与文件一致');
  assert.equal(h.runtime.captureEditorDraft(), null);
});

for (const creating of [false, true]) test('an uncertain 503 asks for a file check before retry, creating=' + creating, async () => {
  let writes = 0;
  const h = await editorHarness({ writeDoc: async () => {
    writes++;
    throw Object.assign(new Error('保存失败（503）'), { status: 503, payload: { requestId: 'receipt-503' } });
  } });
  if (creating) await h.runtime.enterCreateMode();
  else h.begin();
  h.source.value = '待核对的草稿'; h.runtime.handleSourceInput();
  await h.runtime.saveCurrentDoc();
  const status = h.element('docEditStatus').textContent;
  assert.match(status, /无法确认.*503.*先核对文件内容再决定是否重试/);
  assert.doesNotMatch(status, /保存失败|创建失败|稍后再试|稍后请再尝试/);
  assert.match(h.element('runtimeErrorList').textContent, /receipt-503/);
  assert.equal(h.element('docEditDirtyIndicator').textContent, '保存结果待核对');
  assert.equal(h.runtime.captureEditorDraft().content, '待核对的草稿');
  assert.equal(writes, 1);
});

test('a missing response body or timeout after storage cannot certify the old text on undo', async () => {
  for (const cause of [{ name: 'TimeoutError' }, { status: 200 }, { status: 503 }, { name: 'TypeError' }]) {
    const writes = [];
    const h = await editorHarness({ writeDoc: async payload => {
      writes.push(payload.content);
      throw Object.assign(new Error('回执读取中断'), cause);
    } });
    h.runtime.logRuntimeErrorOrMessage = (_label, error) => error.message;
    h.begin('晨光', '1'); h.source.value = '天亮';
    await h.runtime.saveCurrentDoc();
    assert.match(h.element('docEditStatus').textContent, /无法确认.*回执读取中断.*先核对文件内容/);
    assert.equal(h.element('docEditDirtyIndicator').textContent, '保存结果待核对');
    h.source.value = '晨光'; h.runtime.handleSourceInput();
    assert.deepEqual(writes, ['天亮']);
    assert.equal(h.state.editHasUnsavedChanges, false);
    assert.equal(h.element('docEditDirtyIndicator').textContent, '保存结果待核对');
    assert.equal(h.runtime.sourceEditorContext().atSavedRevision, false);
    assert.equal(h.state.activeEditSourceVersion, '1');
  }
});

for (const [status, code, label] of [
  [404, API_ERRORS.docNotFound, '找不到原文件'],
  [409, API_ERRORS.conflict, '文件已在外部更改'],
]) test('undo after a rejected save retains the known file state for ' + status, async () => {
  const h = await editorHarness({ writeDoc: async () => {
    throw Object.assign(new Error(code), { status, payload: { errorCode: code } });
  } });
  h.begin('正午', '1'); h.source.value = '午后';
  await h.runtime.saveCurrentDoc();
  h.source.value = '正午'; h.runtime.handleSourceInput();
  assert.equal(h.element('docEditDirtyIndicator').textContent, label);
  assert.equal(h.runtime.sourceEditorContext().atSavedRevision, false);
  assert.equal(h.state.activeEditSourceVersion, '1');
});

test('an explicit invalid request keeps its diagnostic without suggesting a lost reply', async () => {
  const h = await editorHarness({ writeDoc: async () => {
    throw Object.assign(new Error('正文无效'), { status: 400 });
  } });
  h.runtime.logRuntimeErrorOrMessage = (_label, error) => error.message;
  h.begin('晨光', '1'); h.source.value = '天亮';
  await h.runtime.saveCurrentDoc();
  assert.match(h.element('docEditStatus').textContent, /正文无效/);
  assert.equal(h.element('docEditDirtyIndicator').textContent, '未保存');
});

for (const step of ['open', 'reload', 'save']) test('a failed ' + step + ' follows the language without a second request or diagnostic', async t => {
  const previous = getLanguage();
  t.after(() => applyLanguage(previous));
  applyLanguage('zh-CN');
  const failure = Object.assign(new Error('日记.md · 原始说明'), {
    status: 429, retryAfter: '4', payload: { errorCode: 'LIMIT', requestId: 'review-17' },
    attempts: [{ url: '/ordinary-draft', status: 429 }],
  });
  let writes = 0, reads = 0, reports = 0;
  const h = await editorHarness({
    translatePage() {},
    readDocSource: async () => { reads++; throw failure; },
    writeDoc: async () => { writes++; throw step === 'reload' ? conflict() : failure; },
  });
  const report = h.runtime.logRuntimeErrorOrMessage;
  h.runtime.logRuntimeErrorOrMessage = (...args) => { reports++; return report(...args); };
  if (step === 'open') await h.runtime.enterEditMode();
  else {
    h.runtime.openSaveConflictDialog = async () => '1';
    h.begin('晨光', '1');
    h.source.value = '海边的晨光'; h.runtime.handleSourceInput();
    await h.runtime.saveCurrentDoc();
  }
  const status = h.element('docEditStatus'), history = h.element('runtimeErrorList');
  assert.match(status.textContent, /请求过于频繁.*4 秒.*review-17/);
  failure.retryAfter = '99';
  failure.message = failure.payload.requestId = failure.payload.errorCode = 'unrelated';
  for (const [language, expected, reload, save] of [
    ['en', /Too many requests.*4 seconds.*Request ID: review-17.*Error code: LIMIT/, 'Unable to read the latest content: ', 'Save failed: '],
    ['ja', /リクエストが多すぎます.*4 秒後.*リクエスト ID：review-17.*エラーコード：LIMIT/, '最新の内容を読み込めません：', '保存に失敗しました：'],
    ['zh-CN', /请求过于频繁.*4 秒.*请求ID：review-17.*错误码：LIMIT/, '读取最新内容失败：', '保存失败：'],
  ]) {
    applyLanguage(language); h.runtime.refreshLanguageUi();
    assert.match(status.textContent, expected);
    assert.doesNotMatch(status.textContent, /ordinary-draft|[.。]，/);
    assert.match(history.textContent, /ordinary-draft/);
    if (step !== 'open') assert.ok(status.textContent.startsWith(step === 'reload' ? reload : save), status.textContent);
    assert.match(history.textContent, /日记.md · 原始说明/);
    assert.doesNotMatch(history.textContent, /unrelated/);
    assert.deepEqual([writes, reads, reports], [Number(step !== 'open'), Number(step !== 'save'), 1]);
    if (step !== 'open') {
      assert.equal(h.state.activeEditSourceVersion, '1');
      assert.equal(h.runtime.getCurrentEditContent(), '海边的晨光');
      assert.equal(h.state.editHasUnsavedChanges, true);
    }
  }
});

test('a failed preview refresh follows the UI language without replaying the save or diagnostic', async t => {
  const previous = getLanguage();
  t.after(() => applyLanguage(previous));
  applyLanguage('zh-CN');
  const failure = Object.assign(new Error('海边.md · 只读'), {
    status: 403, payload: { errorCode: 'FORBIDDEN', requestId: 'preview-17' },
  });
  let writes = 0, refreshes = 0, reports = 0;
  const h = await editorHarness({
    translatePage() {},
    writeDoc: async () => { writes++; return { version: '2' }; },
    rebuildDocIndex: async () => { refreshes++; throw failure; },
  });
  const report = h.runtime.logRuntimeErrorOrMessage;
  h.runtime.logRuntimeErrorOrMessage = (...args) => { reports++; return report(...args); };
  h.begin('晨光', '1');
  h.source.value = '海边的晨光'; h.runtime.handleSourceInput();
  await h.runtime.saveCurrentDoc();
  const status = h.element('docEditStatus'), history = h.element('runtimeErrorList');
  assert.match(status.textContent, /重建索引失败.*当前账号.*preview-17/);
  // A host can recycle its error object while the notice is still visible.
  failure.status = 500;
  failure.message = failure.payload.requestId = failure.payload.errorCode = 'unrelated';
  for (const [language, pattern] of [
    ['en', /Index rebuild failed: This account cannot write documents.*Editing token.*Request ID: preview-17.*Error code: FORBIDDEN/],
    ['ja', /インデックスの再構築に失敗しました.*現在のアカウント.*編集トークン.*リクエスト ID：preview-17.*エラーコード：FORBIDDEN/],
    ['zh-CN', /重建索引失败.*当前账号.*编辑令牌.*请求ID：preview-17.*错误码：FORBIDDEN/],
  ]) {
    applyLanguage(language); h.runtime.refreshLanguageUi();
    assert.match(status.textContent, pattern);
    assert.match(history.textContent, /海边.md · 只读/);
    assert.match(history.textContent, /preview-17/);
    assert.doesNotMatch(history.textContent, /unrelated/);
    assert.deepEqual([writes, refreshes, reports], [1, 1, 1]);
    assert.equal(h.state.activeEditSourceVersion, '2');
    assert.equal(h.runtime.captureEditorDraft(), null);
    assert.equal(h.source.value, '海边的晨光');
  }
  h.runtime.setEditorStatus('后来的消息');
  applyLanguage('en'); h.runtime.refreshLanguageUi();
  assert.equal(status.textContent, '后来的消息');
});

test('one failed catalog read is recorded once per refresh even when the same error is thrown again', async () => {
  const failure = Object.assign(new Error('原始诊断 · 只读'), {
    status: 403, payload: { errorCode: 'FORBIDDEN', requestId: 'catalog-29' },
  });
  let writes = 0, builds = 0, reads = 0;
  const h = await editorHarness({
    writeDoc: async () => { writes++; return { version: '2' }; },
    rebuildDocIndex: async () => { if (++builds === 2) throw failure; },
    loadDocIndexPayload: async () => { reads++; throw failure; },
  });
  const contexts = [], report = h.runtime.logRuntimeErrorOrMessage;
  h.runtime.logRuntimeErrorOrMessage = (label, error) => { contexts.push(label); return report(label, error); };
  h.begin('晨光', '1');
  h.source.value = '新正文'; h.runtime.handleSourceInput();
  await h.runtime.saveCurrentDoc();
  assert.deepEqual(contexts, ['加载文档索引']);
  assert.match(h.element('docEditStatus').textContent, /失败.*catalog-29/);
  assert.match(h.element('runtimeErrorList').textContent, /原始诊断 · 只读/);
  await h.runtime.rebuildIndexForDoc(h.doc);
  await h.runtime.rebuildIndexForDoc(h.doc);
  assert.deepEqual(contexts, ['加载文档索引', '重建索引', '加载文档索引']);
  assert.deepEqual([writes, builds, reads], [1, 3, 2]);
  assert.equal(h.state.activeEditSourceVersion, '2');
  assert.equal(h.source.value, '新正文');
  assert.equal(h.runtime.captureEditorDraft(), null);
});

test('a late receipt has no authority over a newer read, even for the same path', async () => {
  for (const different of [false, true]) {
    const reply = deferred(), h = await editorHarness({ writeDoc: () => reply.promise });
    h.begin('晨光', '1'); h.source.value = '天亮';
    const pending = h.runtime.saveCurrentDoc();
    if (different) h.state.activeEditSource = h.doc.sourcePath = 'design-data/second.md';
    h.source.value = '入夜'; h.runtime.setEditSessionClean('入夜', '7');
    h.runtime.setEditorStatus('已重新读取');
    reply.resolve({ version: '2' }); await pending;
    assert.equal(h.state.activeEditSourceVersion, '7');
    assert.equal(h.element('docEditStatus').textContent, '已重新读取');
    assert.equal(h.element('docEditDirtyIndicator').textContent, '与文件一致');
    assert.equal(h.source.value, '入夜');
  }
});

test('a replaced source row cannot redirect the current text through a reused document ID', async () => {
  const writes = [];
  const h = await editorHarness({ writeDoc: async cmd => writes.push(cmd) });
  h.begin(); h.source.value = 'kept';
  h.doc.sourcePath = 'design-data/other.md';
  await h.runtime.saveCurrentDoc();
  assert.deepEqual(writes, []);
  assert.equal(h.runtime.captureEditorDraft().content, 'kept');
  assert.equal(h.state.activeEditSourceVersion, '1');
});

test('a late save cannot commit an intervening draft or mark its new editor clean', async () => {
  const reply = deferred(), writes = [];
  const h = await editorHarness({ writeDoc: cmd => { writes.push(cmd); return reply.promise; } });
  h.begin(); h.source.value = 'sent';
  const pending = h.runtime.saveCurrentDoc();
  h.source.value = 'new draft'; h.runtime.refreshEditSessionDirtyState();
  reply.resolve({ ok: true, path: h.doc.sourcePath, version: '3' });
  await pending;
  assert.deepEqual(writes.map(row => row.content), ['sent']);
  assert.equal(h.state.activeEditSourceVersion, '1');
  assert.equal(h.runtime.captureEditorDraft().content, 'new draft');
  assert.equal(h.element('docEditDirtyIndicator').textContent, '保存结果待核对');
  assert.equal(h.doc._sourceCachedText, '原文\n');
});

for (const change of ['content', 'undo', 'source', 'workspace']) {
  test('a changed ' + change + ' invalidates overwrite approval before a second write', async () => {
    const writes = [];
    const h = await editorHarness({ writeDoc: async cmd => { writes.push(cmd); throw conflict(); } });
    h.begin(); h.source.value = 'reviewed draft';
    h.runtime.openSaveConflictDialog = async (_payload, options) => {
      if (options?.mode === 'force') {
        if (change === 'source') h.doc.sourcePath = 'design-data/next.md';
        if (change === 'workspace') h.state.workspace = { id: 'new-workspace' };
        if (change === 'content' || change === 'undo') {
          h.source.value = 'new draft'; h.runtime.refreshEditSessionDirtyState();
          if (change === 'undo') { h.source.value = 'reviewed draft'; h.runtime.refreshEditSessionDirtyState(); }
        }
      }
      return '3';
    };
    await h.runtime.saveCurrentDoc();
    assert.deepEqual(writes.map(row => row.force), [false]);
    assert.equal(h.state.activeEditSourceVersion, '1');
    assert.ok(h.state.editHasUnsavedChanges);
  });
}

for (const [reason, response] of [
  ['missing version', {}],
  ['unusable version', { version: 'bad' }],
  ['another path', { path: 'design-data/other.md', version: '2' }],
  ['negative response', { ok: false, version: '2' }],
]) {
  test('conflict reload refuses ' + reason + ' without touching the draft, lock or source cache', async () => {
    let writes = 0;
    const h = await editorHarness({
      writeDoc: async () => { writes++; throw conflict(); },
      readDocSource: async () => ({ content: 'invalid replacement', ...response }),
    });
    h.runtime.logRuntimeErrorOrMessage = (_context, error) => String(error);
    h.runtime.openSaveConflictDialog = async () => '1';
    h.begin();
    h.source.value = 'working draft';
    h.runtime.refreshEditSessionDirtyState();
    const before = h.runtime.captureEditorDraft();
    await h.runtime.saveCurrentDoc();
    assert.equal(writes, 1);
    assert.deepEqual(h.runtime.captureEditorDraft(), before);
    assert.equal(h.doc._sourceCachedText, before.baselineContent);
    assert.equal(h.doc._sourceVersion, '1');
    assert.equal(h.state.isSaving, false);
    assert.match(h.element('docEditStatus').textContent, /读取最新内容失败/);
  });
}

test('conflict reload can accept a canonical alias but cannot cache a late reply over a later draft', async () => {
  const load = deferred(), entered = deferred();
  const h = await editorHarness({
    writeDoc: async () => { throw conflict(); },
    readDocSource: async () => { entered.resolve(); return load.promise; },
  });
  h.runtime.openSaveConflictDialog = async () => '1';
  h.begin();
  h.source.value = 'first';
  const pending = h.runtime.saveCurrentDoc();
  await entered.promise;
  h.source.value = 'second';
  h.runtime.refreshEditSessionDirtyState();
  load.resolve({ path: 'docs-standard/' + h.doc.sourcePath, content, version: '3' });
  await pending;
  assert.equal(h.runtime.captureEditorDraft().content, 'second');
  assert.equal(h.doc._sourceVersion, '1');
  await h.runtime.saveCurrentDoc();
  assert.equal(h.runtime.captureEditorDraft(), null);
  assert.equal(h.doc._sourceCachedText, content);
  assert.equal(h.state.activeEditSourceVersion, '3');
});
