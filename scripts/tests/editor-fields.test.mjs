import test from 'node:test';
import assert from 'node:assert/strict';
import { createDocumentFieldDraft } from '../lib/document-field-draft.mjs';
import { editorHarness, deferred } from './editor-harness.mjs';
import { dialogHarness } from './dialog-harness.mjs';
import { applyLanguage, getLanguage } from '../../web/i18n/index.js';
import { createFieldEditor } from '../../web/modules/app-field-editor.js';

const original = '\uFEFF# 属性\r\n\r\n## 基础\r\n生命： 100  \r\n开关：true\r\n姓名：小春\r\n\r\n故事原文。  \r\n';
async function setup(overrides = {}, sourcePath) {
  const ui = await dialogHarness('app-services'), writes = [];
  const h = await editorHarness({ document: ui.document, window: ui.runtime.window,
    readDocSource: async () => ({ content: original, version: '1' }),
    loadDocumentFields: async (content, sourcePath) => createDocumentFieldDraft(content, sourcePath),
    writeDoc: async request => { writes.push(request); return { version: '2' }; }, ...overrides });
  h.doc._sourceCachedText = original; h.runtime.rebuildIndexForDoc = async () => {};
  h.runtime.logRuntimeErrorOrMessage = (_label, error) => error.message;
  const source = ui.element('docSourceEditor');
  if (sourcePath) {
    h.doc.sourcePath = sourcePath;
    h.runtime.rebuildDocPathCaches(h.state.docs);
  }
  await h.runtime.enterEditMode();
  return { ...h, document: ui.document, element: ui.element, source, writes, fields: () => ui.element('docFieldEditor').querySelectorAll('.doc-field-input') };
}

test('visiting Blocks and Fields leaves an unchanged source edit reversible down to mixed line endings', async () => {
  const first = '\uFEFF# 名册\r\n姓名：晴\n备注：再见\r尾声。\r\n';
  const h = await setup({ readDocSource: async () => ({ content: first, version: '1' }) });
  const text = h.source.value;
  h.source.value = text.replace('晴', '晴天');
  h.runtime.handleSourceInput();
  const pending = h.runtime.getCurrentEditContent();
  for (const mode of ['blocks', 'fields', 'source']) {
    if (mode === 'fields') await h.runtime.enterFieldEditMode();
    else h.runtime.setEditInputMode(mode);
    assert.equal(h.state.editInputMode, mode);
    assert.equal(h.runtime.getCurrentEditContent(), pending);
  }
  h.source.value = text;
  h.runtime.handleSourceInput();
  assert.equal(h.runtime.getCurrentEditContent(), first);
  assert.equal(h.state.editHasUnsavedChanges, false);
  assert.equal(h.runtime.captureEditorDraft(), null);
  assert.deepEqual(h.writes, []);
});

for (const visit of [['fields'], ['source', 'fields'], ['fields', 'source']]) {
  test('block return via ' + visit.join(' and ') + ' keeps authored edges, selection and an empty block', async () => {
    const first = '姓名：晴\r\n\r\n乙\r\n\r\n丙';
    const h = await setup({ readDocSource: async () => ({ content: first, version: '1' }) });
    const rows = () => h.element('docBlockEditor').querySelectorAll('textarea');
    h.runtime.setEditInputMode('blocks');
    const middle = rows()[1];
    for (const value of ['\n乙\n', '']) {
      middle.value = value;
      middle.focus(); middle.dispatch('focusin', { bubbles: true });
      if (value) middle.setSelectionRange(1, 2, 'backward');
      h.runtime.refreshEditSessionDirtyState();
      const expected = first.replace('乙', value.replaceAll('\n', '\r\n'));
      for (const mode of visit) {
        if (mode === 'fields') await h.runtime.enterFieldEditMode();
        else h.runtime.setEditInputMode(mode);
        assert.equal(h.state.editInputMode, mode);
        assert.equal(h.runtime.getCurrentEditContent(), expected);
      }
      h.runtime.setEditInputMode('blocks');
      assert.deepEqual(rows().map(row => row.value), ['姓名：晴', value, '丙']);
      assert.ok(rows()[1] === middle && h.document.activeElement === middle);
      if (value) assert.deepEqual([middle.selectionStart, middle.selectionEnd, middle.selectionDirection], [1, 2, 'backward']);
      assert.equal(h.runtime.captureEditorDraft().content, expected);
    }
    assert.deepEqual(h.writes, []);
  });
}

test('block return after a real field edit shows the new bytes and retires the old controls', async () => {
  const first = '姓名：晴\n\n乙\n\n丙';
  const h = await setup({ readDocSource: async () => ({ content: first, version: '1' }) });
  const rows = () => h.element('docBlockEditor').querySelectorAll('textarea');
  h.runtime.setEditInputMode('blocks');
  const middle = rows()[1];
  middle.value = '\n乙\n';
  h.runtime.refreshEditSessionDirtyState();
  await h.runtime.enterFieldEditMode();
  const field = h.fields().find(input => input.value === '晴');
  field.value = '雨'; field.dispatch('input');
  h.runtime.setEditInputMode('blocks');
  assert.ok(!rows().includes(middle));
  assert.equal(rows()[0].value, '姓名：雨');
  assert.equal(h.runtime.getCurrentEditContent(), '姓名：雨\n\n\n乙\n\n\n丙');
  assert.deepEqual(h.writes, []);
});

test('clearing a section in Fields keeps the blank row through Source, save and reopen', async () => {
  const first = '\uFEFF# 旅程\n\n## 起点\r亮灯\n\n## 终点\r\n海边\r\n';
  const expected = first.replace('亮灯\n', '\r\n').replace('海边', '木桥');
  let file = { content: first, version: '1' };
  const h = await setup({
    readDocSource: async () => file,
    loadDocumentFields: async (content, path) => createDocumentFieldDraft(content, path, {}, { includeSections: true }),
    writeDoc: async request => {
      assert.equal(request.expectedVersion, '1');
      file = { content: request.content, version: '2' };
      return { version: file.version };
    },
  });
  await h.runtime.enterFieldEditMode();
  const [start, end] = h.fields();
  start.value = ''; start.dispatch('input');
  end.value = '木桥'; end.dispatch('input');
  assert.equal(file.content, first);
  assert.equal(h.runtime.captureEditorDraft().content, expected);
  h.runtime.setEditInputMode('source');
  assert.equal(h.source.value, expected.replace(/\r\n?/g, '\n'));
  assert.equal(h.runtime.getCurrentEditContent(), expected);
  await h.runtime.saveCurrentDoc();
  assert.equal(file.content, expected);
  h.runtime.exitEditMode();
  await h.runtime.enterEditMode();
  await h.runtime.enterFieldEditMode();
  assert.deepEqual(h.fields().map(row => row.value), ['', '木桥']);
  assert.equal(h.runtime.captureEditorDraft(), null);
});

test('fields, blocks and source share a lossless draft; saving twice retains only intended changes and advances the lock', async () => {
  const h = await setup();
  await h.runtime.enterFieldEditMode();
  assert.equal(h.state.editInputMode, 'fields'); assert.equal(h.runtime.getCurrentEditContent(), original);
  h.fields()[0].value = '150'; h.fields()[0].dispatch('input');
  h.fields()[1].value = 'false'; h.fields()[1].dispatch('change');
  const expected = original.replace('100', '150').replace('true', 'false');
  assert.equal(h.state.editHasUnsavedChanges, true);
  h.runtime.setEditInputMode('blocks'); assert.equal(h.runtime.getCurrentEditContent(), expected);
  h.runtime.setEditInputMode('source'); assert.equal(h.runtime.getCurrentEditContent(), expected);
  await h.runtime.enterFieldEditMode(); await h.runtime.saveCurrentDoc();
  assert.equal(h.writes[0].content, expected); assert.equal(h.writes[0].expectedVersion, '1');
  assert.equal(h.state.editInputMode, 'fields'); assert.equal(h.state.editHasUnsavedChanges, false);
  h.fields()[0].value = '200'; h.fields()[0].dispatch('input');
  await h.runtime.saveCurrentDoc(); assert.equal(h.writes[1].content, expected.replace('150', '200')); assert.equal(h.writes[1].expectedVersion, '2');
});

for (const extension of ['json', 'yaml']) test('editing a multiline ' + extension + ' field retains the untouched decoded breaks through save and re-open', async () => {
  const before = '\uFEFF清晨\r\n白昼\r夜晚\n星';
  const document = text => extension === 'json'
    ? '\uFEFF{"body": ' + JSON.stringify(text) + ', "end": 1}\r\n'
    : '\uFEFFbody: ' + JSON.stringify(text) + ' # 原注\r\nend: 1\r\n';
  let disk = document(before);
  const h = await setup({
    readDocSource: async () => ({ content: disk, version: '1' }),
    writeDoc: async ({ content }) => { disk = content; return { version: '2' }; },
  }, 'design-data/段落.' + extension);
  await h.runtime.enterFieldEditMode();
  const [body] = h.fields();
  assert.equal(body.value, '\uFEFF清晨\n白昼\n夜晚\n星');
  body.value = '序\n' + body.value.slice(0, -2); body.dispatch('input');
  assert.equal(h.runtime.getCurrentEditContent(), document('序\r\n\uFEFF清晨\r\n白昼\r夜晚'));
  body.value = '\uFEFF清晨\n白昼\n夜晚\n星'; body.dispatch('input');
  body.value += '空'; body.dispatch('input');
  assert.equal(h.runtime.getCurrentEditContent(), document(before + '空'));
  body.value = body.value.replace('白昼', '午后'); body.dispatch('input');
  const expected = document(before.replace('白昼', '午后') + '空');
  assert.equal(h.runtime.getCurrentEditContent(), expected);
  await h.runtime.saveCurrentDoc();
  assert.equal(disk, expected);
  h.runtime.exitEditMode();
  await h.runtime.enterEditMode();
  assert.equal(h.runtime.getCurrentEditContent(), expected);
});

for (const [extension, text] of [
  ['json', '\uFEFF{ "name": "旅人", "body": "朝\\r\\n昼\\r夜\\n🌙" }\r\n'],
  ['yaml', '\uFEFFname: "旅人"\r\nbody: "朝\\r\\n昼\\r夜\\n🌙" # keep  \r\n'],
]) test(extension + ' escaped line breaks survive Fields, batch undo, row reset and a neighboring save', async () => {
  const h = await setup({ readDocSource: async () => ({ content: text, version: '1' }) }, 'design-data/story.' + extension);
  await h.runtime.enterFieldEditMode();
  const [name, body] = h.fields();
  const reset = h.element('docFieldEditor').querySelectorAll('.doc-field-reset')[1];
  assert.equal(body.value, '朝\n昼\n夜\n🌙');
  assert.equal(h.runtime.getCurrentEditContent(), text);
  assert.equal(h.runtime.captureEditorDraft(), null);
  assert.ok(reset.disabled);
  const selection = h.runtime.editorModulePorts().leselang.workload.capture().select([1]);
  assert.deepEqual(selection.original, ['朝\r\n昼\r夜\n🌙']);
  await selection.inspect();
  const preview = await selection.preview(['临时正文']);
  assert.equal(selection.adopt(['临时正文']), true);
  assert.equal(h.runtime.getCurrentEditContent(), preview.candidate);
  h.element('docFieldRevert').click();
  assert.equal(h.runtime.getCurrentEditContent(), text);
  assert.equal(h.state.editHasUnsavedChanges, false);
  name.value = '同伴'; name.dispatch('input');
  body.value = '试写'; body.dispatch('input'); reset.click();
  const expected = text.replace('旅人', '同伴');
  assert.equal(h.runtime.getCurrentEditContent(), expected);
  assert.equal(h.writes.length, 0);
  await h.runtime.saveCurrentDoc();
  assert.deepEqual(h.writes.map(write => write.content), [expected]);
  assert.equal(h.state.editHasUnsavedChanges, false);
  h.runtime.setEditInputMode('source');
  assert.equal(h.runtime.getCurrentEditContent(), expected);
});

test('invalid numeric input stays editable, blocks saving and is focused without losing other field changes', async () => {
  const h = await setup(); await h.runtime.enterFieldEditMode();
  h.fields()[0].value = '-'; h.fields()[0].dispatch('input');
  h.fields()[2].value = '変更'; h.fields()[2].dispatch('input');
  await h.runtime.saveCurrentDoc();
  assert.equal(h.writes.length, 0); assert.equal(h.document.activeElement, h.fields()[0]);
  assert.equal(h.fields()[0].getAttribute('aria-invalid'), 'true'); assert.equal(h.fields()[2].value, '変更');
  h.fields()[0].value = '-2'; h.fields()[0].dispatch('input'); await h.runtime.saveCurrentDoc();
  assert.equal(h.writes[0].content, original.replace('100', '-2').replace('小春', '変更'));
});

test('the last marked number retires its save warning without clearing a later diagnostic', async () => {
  const content = '{"x":1,"y":2,"title":"窗"}\n';
  const h = await setup({ readDocSource: async () => ({ content, version: '1' }) }, 'design-data/position.json');
  await h.runtime.enterFieldEditMode();
  const [x, y] = h.fields();
  const set = (row, value) => { row.value = value; row.dispatch('input'); };
  set(x, '-'); set(y, '1e');
  const pane = h.element('docFieldEditor'), search = pane.querySelector('.doc-field-search');
  search.value = 'title'; search.dispatch('input');
  pane.querySelector('details').open = false;
  await h.runtime.saveCurrentDoc();
  assert.equal(search.value, '');
  assert.equal(pane.querySelector('details').open, true);
  assert.ok(h.document.activeElement === x);
  const status = h.element('docEditStatus');
  assert.match(status.textContent, /修正/);
  set(x, '-5');
  assert.match(status.textContent, /修正/);
  assert.ok(h.document.activeElement === x);
  set(y, '1e2');
  assert.equal(status.textContent, '');
  assert.equal(h.state.editHasUnsavedChanges, true);
  set(y, '-');
  await h.runtime.saveCurrentDoc();
  h.runtime.setEditorStatus('请先核对当前文档');
  set(y, '3');
  assert.equal(status.textContent, '请先核对当前文档');
  assert.deepEqual(h.writes, []);
  await h.runtime.saveCurrentDoc();
  assert.equal(h.writes[0].content, '{"x":-5,"y":3,"title":"窗"}\n');
});

test('a failed or cancelled field load leaves the source draft and can be retried; late replies cannot reopen a closed session', async () => {
  const h = await setup({ loadDocumentFields: async () => { throw new Error('离线'); } });
  h.source.value += '未保存'; h.runtime.refreshEditSessionDirtyState(); const draft = h.runtime.getCurrentEditContent();
  await h.runtime.enterFieldEditMode(); assert.equal(h.state.editInputMode, 'source'); assert.equal(h.state.isLoadingFields, false);
  assert.equal(h.runtime.getCurrentEditContent(), draft); assert.match(h.element('docEditStatus').textContent, /离线/);
  const result = deferred(); let signal;
  h.runtime.loadDocumentFields = (...args) => { signal = args[3]; return result.promise; };
  const loading = h.runtime.enterFieldEditMode(); assert.equal(h.state.isLoadingFields, true); assert.equal(h.source.readOnly, true);
  h.runtime.resetDocEditorState(); assert.equal(signal.aborted, true);
  result.resolve(createDocumentFieldDraft(draft, 'design-data/doc.md')); await loading;
  assert.equal(h.state.isEditing, false); assert.equal(h.state.isLoadingFields, false); assert.equal(h.state.editInputMode, 'source');
});

test('a delayed field view respects the directory search focused while loading, including a reused selection', async () => {
  for (const returning of [false, true]) {
    const h = await setup();
    if (returning) {
      await h.runtime.enterFieldEditMode();
      const old = h.fields()[2]; old.focus(); old.setSelectionRange(0, 2, 'backward');
      h.runtime.setEditInputMode('source');
    }
    const result = deferred();
    h.runtime.loadDocumentFields = () => result.promise;
    const loading = h.runtime.enterFieldEditMode();
    assert.equal(h.state.isLoadingFields, true);
    const filter = h.element('searchInput'); filter.focus(); filter.value = '晚';
    result.resolve(createDocumentFieldDraft(original, 'design-data/doc.md'));
    await loading;
    assert.equal(h.state.editInputMode, 'fields');
    assert.ok(h.document.activeElement === filter);
    assert.equal(filter.value, '晚');
    assert.equal(h.runtime.getCurrentEditContent(), original);
    assert.deepEqual(h.writes, []);
  }
});

test('new template fields save through the normal create workflow and remain editable after registration', async () => {
  const h = await setup(); h.runtime.loadTemplateContent = async () => original;
  await h.runtime.enterCreateMode();
  h.runtime.replaceMediaDraftSource(original);
  await h.runtime.enterFieldEditMode(); h.fields()[0].value = '220'; h.fields()[0].dispatch('input');
  const path = h.element('docCreatePathInput').value;
  await h.runtime.saveCurrentDoc();
  assert.equal(h.writes[0].isCreate, true); assert.equal(h.writes[0].pathValue, path);
  assert.equal(h.writes[0].content, original.replace('100', '220'));
  assert.equal(h.state.isCreating, false); assert.equal(h.state.editInputMode, 'fields');
});

test('field keyboard save ignores IME confirmation and sends one correctly versioned write afterwards', async () => {
  const h = await setup(); await h.runtime.enterFieldEditMode();
  const input = h.fields()[2]; input.value = '日本語'; input.dispatch('input');
  const event = extra => ({ target: input, key: 'Enter', ctrlKey: true, preventDefault() { this.defaultPrevented = true; }, ...extra });
  for (const composing of [{ isComposing: true }, { keyCode: 229 }, { repeat: true }]) h.runtime.handleWindowKeydown(event(composing));
  assert.equal(h.writes.length, 0);
  h.runtime.handleWindowKeydown(event({})); await new Promise(setImmediate);
  assert.equal(h.writes.length, 1); assert.equal(h.writes[0].content, original.replace('小春', '日本語'));
});

test('field save conflicts retain dirty values and reloading the latest source does not restore stale field spans', async () => {
  const h = await setup({ writeDoc: async () => { throw Object.assign(new Error('conflict'), { status: 409, payload: { error: 'document was modified by another client', currentVersion: '2' } }); } });
  await h.runtime.enterFieldEditMode(); h.fields()[0].value = '160'; h.fields()[0].dispatch('input');
  h.runtime.openSaveConflictDialog = async () => '2';
  await h.runtime.saveCurrentDoc(); assert.equal(h.fields()[0].value, '160'); assert.equal(h.state.editHasUnsavedChanges, true);
  const latest = original.replace('100', '175');
  h.runtime.openSaveConflictDialog = async () => '1';
  h.runtime.readDocSource = async () => ({ content: latest, version: '2' });
  await h.runtime.saveCurrentDoc();
  assert.equal(h.state.editInputMode, 'source'); assert.equal(h.runtime.getCurrentEditContent(), latest); assert.equal(h.state.editHasUnsavedChanges, false);
});

test('grouped JSON rows retain source identities despite a different visual order', async () => {
  const source = '{"title":"原标题", "stats":{"hp":1}, "notes":"原文"}\n';
  const h = await setup({ readDocSource: async () => ({ content: source, version: '1' }) }, 'design-data/角色.json');
  await h.runtime.enterFieldEditMode();
  assert.deepEqual(h.fields().map(input => input.id), ['docFieldValue-0', 'docFieldValue-2', 'docFieldValue-1']);
  h.element('docFieldValue-1').value = '25'; h.element('docFieldValue-1').dispatch('input');
  h.element('docFieldValue-2').value = '修改后的说明'; h.element('docFieldValue-2').dispatch('input');
  await h.runtime.saveCurrentDoc();
  assert.equal(h.writes[0].pathValue, 'design-data/角色.json');
  assert.equal(h.writes[0].content, source.replace('"hp":1', '"hp":25').replace('原文', '修改后的说明'));
});

for (const mode of ['source', 'blocks']) test('field return via unchanged ' + mode + ' keeps modified rows and their original values', async () => {
  let reads = 0;
  const h = await setup({ loadDocumentFields(content, path) { reads++; return createDocumentFieldDraft(content, path); } });
  await h.runtime.enterFieldEditMode();
  const [, flag, name] = h.fields();
  flag.value = 'false'; flag.dispatch('change');
  name.value = '晴'; name.dispatch('input');
  const pane = h.element('docFieldEditor');
  const expected = original.replace('true', 'false').replace('小春', '晴');
  for (let visit = 1; visit <= 2; visit++) {
    h.runtime.setEditInputMode(mode);
    await h.runtime.enterFieldEditMode();
    assert.equal(reads, visit + 1);
    assert.ok(h.fields()[2] === name, 'the fresh parse matches the same input and its native history');
    if (visit > 1) assert.equal(pane.querySelector('.doc-field-modified-filter').querySelector('input').checked, true);
    assert.equal(h.runtime.getCurrentEditContent(), expected);
    const filter = pane.querySelector('.doc-field-modified-filter').querySelector('input');
    filter.checked = true; filter.dispatch('change');
    assert.deepEqual(pane.querySelectorAll('.doc-field-row').map(row => row.hidden), [true, false, false]);
  }
  const resets = pane.querySelectorAll('.doc-field-reset');
  h.fields()[2].value = '夏'; h.fields()[2].dispatch('input');
  resets[2].click();
  assert.equal(h.fields()[2].value, '小春');
  assert.equal(h.runtime.getCurrentEditContent(), original.replace('true', 'false'));
  resets[1].click();
  assert.equal(h.runtime.getCurrentEditContent(), original);
  assert.equal(h.state.editHasUnsavedChanges, false);
  assert.deepEqual(h.writes, []);
});

for (const [view, cover] of [
  ['source', '清晨![花园](asset:11111111-2222-3333-4444-555555555555)'],
  ['blocks', '清晨\n花园里'],
]) test('field return via ' + view + ' keeps the right resets around a section that left the table', async () => {
  const first = '\uFEFF# 画册\r\n\r\n## 说明\r\n 春天  \r\n\r\n## 封面\r\n清晨\r\n\r\n## 说明\r\n文字\r\n';
  const h = await setup({
    readDocSource: async () => ({ content: first, version: '1' }),
    loadDocumentFields: async (content, path) => createDocumentFieldDraft(content, path, {}, { includeSections: true }),
  });
  await h.runtime.enterFieldEditMode();
  const change = (i, value) => { const input = h.fields()[i]; input.value = value; input.dispatch('input'); };
  const reset = i => h.element('docFieldEditor').querySelectorAll('.doc-field-reset')[i];
  change(0, '夏日清晨');
  change(1, cover);
  change(2, '夏日清晨');
  const after = first.replace('清晨', cover.replace('\n', '\r\n'));
  const draft = after.replace('春天', '夏日清晨').replace('文字', '夏日清晨');
  assert.equal(h.runtime.getCurrentEditContent(), draft);
  for (let visit = 0; visit < 2; visit++) {
    h.runtime.setEditInputMode(view);
    await h.runtime.enterFieldEditMode();
    assert.equal(h.fields().length, 2);
    assert.equal(h.runtime.getCurrentEditContent(), draft);
    assert.ok(!reset(0).disabled && !reset(1).disabled, 'lost the remaining section baselines');
  }
  change(1, '晚霞');
  reset(1).click();
  assert.equal(h.runtime.getCurrentEditContent(), after.replace('春天', '夏日清晨'));
  reset(0).click();
  assert.equal(h.runtime.getCurrentEditContent(), after);
  assert.equal(h.state.editHasUnsavedChanges, true);
  assert.deepEqual(h.writes, []);
});

test('field return keeps empty section resets when multiple paragraphs leave a mixed-ending table', async () => {
  const first = '# 画册\r\n\r\n## 开篇\r初稿\n\n## 前页\n文字\n\n## 后页\n配图\n\n## 署名\n';
  const h = await setup({
    readDocSource: async () => ({ content: first, version: '1' }),
    loadDocumentFields: async (content, path) => createDocumentFieldDraft(content, path, {}, { includeSections: true }),
  });
  await h.runtime.enterFieldEditMode();
  for (const [i, value] of ['', '文字\n第二行', '配图\n第三行', '暮春'].entries()) {
    const input = h.fields()[i]; input.value = value; input.dispatch('input');
  }
  const draft = h.runtime.getCurrentEditContent();
  h.runtime.setEditInputMode('source');
  await h.runtime.enterFieldEditMode();
  assert.deepEqual(h.fields().map(input => input.value), ['', '暮春']);
  assert.equal(h.runtime.getCurrentEditContent(), draft);
  for (const button of h.element('docFieldEditor').querySelectorAll('.doc-field-reset')) {
    assert.equal(button.disabled, false);
    button.click();
  }
  assert.equal(h.runtime.getCurrentEditContent(), first.replace('文字', '文字\r\n第二行').replace('配图', '配图\r\n第三行'));
  assert.deepEqual(h.writes, []);
});

test('field return does not transfer reset points to newly introduced headings', async () => {
  const first = '# 画册\n\n## 说明\n一\n\n## 说明\n二\n\n## 说明\n三\n';
  const h = await setup({
    readDocSource: async () => ({ content: first, version: '1' }),
    loadDocumentFields: async (content, path) => createDocumentFieldDraft(content, path, {}, { includeSections: true }),
  });
  await h.runtime.enterFieldEditMode();
  for (const [i, value] of ['新的\n段落\n\n## 说明\n另写', '另写', '另外\n一段'].entries()) {
    const input = h.fields()[i]; input.value = value; input.dispatch('input');
  }
  const draft = h.runtime.getCurrentEditContent();
  h.runtime.setEditInputMode('source');
  await h.runtime.enterFieldEditMode();
  assert.deepEqual(h.fields().map(input => input.value), ['另写', '另写']);
  assert.equal(h.runtime.getCurrentEditContent(), draft);
  assert.ok(h.element('docFieldEditor').querySelectorAll('.doc-field-reset').every(button => button.disabled));
  assert.deepEqual(h.writes, []);
});

test('field table distinguishes repeated names and identical draft values even when filtered', async () => {
  const first = '# 画册\n\n## 说明\n甲\n\n## 封面\n图\n\n## 说明\n乙\n';
  const h = await setup({
    readDocSource: async () => ({ content: first, version: '1' }),
    loadDocumentFields: async (content, path) => createDocumentFieldDraft(content, path, {}, { includeSections: true }),
  });
  await h.runtime.enterFieldEditMode();
  const names = () => h.fields().map(input => input.getAttribute('aria-label'));
  const pane = h.element('docFieldEditor');
  const labels = ['说明 (1/2)', '封面', '说明 (2/2)'];
  assert.deepEqual(names(), labels);
  assert.deepEqual(pane.querySelectorAll('.doc-field-reset').map(button => button.getAttribute('aria-label')),
    labels.map(name => '恢复字段：' + name));
  h.fields()[2].value = '甲'; h.fields()[2].dispatch('input');
  const filter = pane.querySelector('.doc-field-modified-filter').querySelector('input');
  filter.checked = true; filter.dispatch('change');
  assert.deepEqual(pane.querySelectorAll('.doc-field-row').map(row => row.hidden), [true, true, false]);
  assert.deepEqual(names(), labels);
  assert.equal(h.runtime.getCurrentEditContent(), first.replace('乙', '甲'));
  assert.deepEqual(h.writes, []);
});

test('field return keeps unrelated edits when a nested media reference changes kind', async () => {
  const text = '{"title":"晴","gallery":[{"type":"image","src":"asset:old"}],"notes":"晴"}\r\n';
  const h = await setup({ readDocSource: async () => ({ content: text, version: '1' }) }, 'design-data/gallery.json');
  const field = i => h.element('docFieldValue-' + i);
  const reset = i => field(i).parentElement.querySelector('.doc-field-reset');
  const edit = (i, value) => { field(i).value = value; field(i).dispatch('input'); };
  await h.runtime.enterFieldEditMode();
  edit(0, '新画册'); edit(1, 'audio'); edit(2, 'asset:new-voice'); edit(3, '晚霞');
  const draft = '{"title":"新画册","gallery":[{"type":"audio","src":"asset:new-voice"}],"notes":"晚霞"}\r\n';
  h.runtime.setEditInputMode('source');
  await h.runtime.enterFieldEditMode();
  assert.equal(h.runtime.getCurrentEditContent(), draft);
  assert.equal(h.runtime.mediaDraftContext(field(2)).mediaReference, 'audio');
  assert.equal(reset(2).disabled, true);
  assert.equal(reset(0).disabled, false);
  assert.equal(reset(3).disabled, false);
  reset(3).click();
  assert.equal(h.runtime.getCurrentEditContent(), draft.replace('晚霞', '晴'));
  edit(2, 'asset:retry');
  reset(0).click();
  assert.equal(h.runtime.getCurrentEditContent(), draft.replace('晚霞', '晴').replace('新画册', '晴').replace('new-voice', 'retry'));
  reset(2).click();
  assert.equal(h.runtime.getCurrentEditContent(), draft.replace('晚霞', '晴').replace('新画册', '晴'));
  assert.deepEqual(h.writes, []);
});

test('field return keeps the original spellings around a number normalized during serialization', async () => {
  const text = 'title: 晴 # 标题\r\ncount: 1\r\nnote: 春 # 保留\r\n';
  const h = await setup({ readDocSource: async () => ({ content: text, version: '1' }) }, 'design-data/note.yaml');
  await h.runtime.enterFieldEditMode();
  for (const [index, value] of ['夏天', ' 250 ', '晚风'].entries()) {
    h.fields()[index].value = value; h.fields()[index].dispatch('input');
  }
  const draft = text.replace('晴', '"夏天"').replace('1', '250').replace('春', '"晚风"');
  h.runtime.setEditInputMode('blocks');
  await h.runtime.enterFieldEditMode();
  assert.equal(h.runtime.getCurrentEditContent(), draft);
  assert.equal(h.fields()[1].value, '250');
  const pane = h.element('docFieldEditor');
  const filter = pane.querySelector('.doc-field-modified-filter').querySelector('input');
  filter.checked = true; filter.dispatch('change');
  assert.deepEqual(pane.querySelectorAll('.doc-field-row').map(row => row.hidden), [false, true, false]);
  const resets = pane.querySelectorAll('.doc-field-reset');
  resets[0].click();
  assert.equal(h.runtime.getCurrentEditContent(), draft.replace('"夏天"', '晴'));
  resets[2].click();
  assert.equal(h.runtime.getCurrentEditContent(), text.replace('1', '250'));
  assert.equal(h.state.editHasUnsavedChanges, true);
  assert.deepEqual(h.writes, []);
});

test('field return drops a stale reference baseline when its type binding changes', async () => {
  const text = '{"title":"附近","audio":{"type":"audio","src":"asset:a"}}\n';
  let first = true;
  const h = await setup({
    readDocSource: async () => ({ content: text, version: '1' }),
    loadDocumentFields(content, path) {
      const model = createDocumentFieldDraft(content, path);
      if (first) delete model.fields[2].mediaTypeFieldId;
      first = false;
      return model;
    },
  }, 'design-data/sound.json');
  await h.runtime.enterFieldEditMode();
  h.fields()[0].value = '远处'; h.fields()[0].dispatch('input');
  h.fields()[2].value = 'asset:b'; h.fields()[2].dispatch('input');
  h.runtime.setEditInputMode('source');
  await h.runtime.enterFieldEditMode();
  const resets = h.element('docFieldEditor').querySelectorAll('.doc-field-reset');
  assert.equal(resets[2].disabled, true);
  resets[0].click();
  assert.equal(h.runtime.getCurrentEditContent(), text.replace('asset:a', 'asset:b'));
});

test('field return keeps the current source if restoring old spans would lose typed spaces', async () => {
  const h = await setup();
  await h.runtime.enterFieldEditMode();
  h.fields()[1].value = 'false'; h.fields()[1].dispatch('change');
  h.fields()[2].value = '  夏 天  '; h.fields()[2].dispatch('input');
  const expected = original.replace('true', 'false').replace('小春', '  夏 天  ');
  h.runtime.setEditInputMode('source');
  await h.runtime.enterFieldEditMode();
  assert.equal(h.fields()[2].value, '夏 天');
  assert.equal(h.runtime.getCurrentEditContent(), expected);
  const resets = h.element('docFieldEditor').querySelectorAll('.doc-field-reset');
  assert.equal(resets[2].disabled, true);
  h.fields()[2].value = '秋'; h.fields()[2].dispatch('input');
  assert.equal(h.runtime.getCurrentEditContent(), expected.replace('夏 天', '秋'));
  resets[2].click();
  assert.equal(h.runtime.getCurrentEditContent(), expected);
  assert.deepEqual(h.writes, []);
});

test('field return restores original YAML spelling and leaves adjacent edits intact', async () => {
  const text = 'name: 晴 # 初稿\r\nnote: 春\r\n';
  const h = await setup({ readDocSource: async () => ({ content: text, version: '1' }) }, 'design-data/story.yaml');
  await h.runtime.enterFieldEditMode();
  const [name, note] = h.fields();
  name.value = '夏天'; name.dispatch('input');
  note.value = '雨'; note.dispatch('input');
  h.runtime.setEditInputMode('source');
  await h.runtime.enterFieldEditMode();
  const resets = h.element('docFieldEditor').querySelectorAll('.doc-field-reset');
  resets[0].click();
  assert.equal(h.runtime.getCurrentEditContent(), text.replace('春', '"雨"'));
  resets[1].click();
  assert.equal(h.runtime.getCurrentEditContent(), text);
  assert.equal(h.state.editHasUnsavedChanges, false);
});

for (const mode of ['fields', 'source']) test('field return accepts a save in ' + mode + ' as the new restore point', async () => {
  const h = await setup();
  await h.runtime.enterFieldEditMode();
  h.fields()[2].value = '夏'; h.fields()[2].dispatch('input');
  h.runtime.setEditInputMode(mode);
  await h.runtime.saveCurrentDoc();
  const saved = original.replace('小春', '夏');
  assert.deepEqual(h.writes.map(write => write.content), [saved]);
  if (mode === 'fields') {
    h.fields()[2].value = '冬'; h.fields()[2].dispatch('input');
  }
  h.runtime.setEditInputMode('blocks');
  await h.runtime.enterFieldEditMode();
  const reset = h.element('docFieldEditor').querySelectorAll('.doc-field-reset')[2];
  assert.equal(reset.disabled, mode !== 'fields');
  h.fields()[2].value = '秋'; h.fields()[2].dispatch('input');
  reset.click();
  assert.equal(h.runtime.getCurrentEditContent(), saved);
  assert.equal(h.state.editHasUnsavedChanges, false);
});

test('field return never applies a previous restore point to a renamed new draft with identical bytes', async () => {
  const h = await setup({ loadTemplateContent: async () => original });
  await h.runtime.enterCreateMode();
  await h.runtime.enterFieldEditMode();
  const old = h.fields()[2];
  old.value = '秋'; old.dispatch('input');
  const bytes = h.runtime.getCurrentEditContent();
  h.element('docCreatePathInput').value = 'design-data/秋天.md';
  h.runtime.creation.pathChanged();
  assert.equal(h.state.editInputMode, 'source');
  await h.runtime.enterFieldEditMode();
  assert.ok(h.fields()[2] !== old, 'the renamed draft cannot inherit the previous history');
  assert.equal(h.element('docFieldEditor').querySelectorAll('.doc-field-reset')[2].disabled, true);
  assert.equal(h.runtime.getCurrentEditContent(), bytes);
  assert.deepEqual(h.writes, []);
});

test('field return uses fresh field definitions if the same text now has a different type of value', async () => {
  const h = await setup();
  await h.runtime.enterFieldEditMode();
  const old = h.fields()[2];
  old.value = '123'; old.dispatch('input');
  h.runtime.setEditInputMode('source');
  await h.runtime.enterFieldEditMode();
  const number = h.fields()[2];
  assert.ok(number !== old);
  assert.equal(number.inputMode, 'decimal');
  assert.equal(h.element('docFieldEditor').querySelectorAll('.doc-field-reset')[2].disabled, true);
  number.value = '124'; number.dispatch('input');
  assert.equal(h.runtime.getCurrentEditContent(), original.replace('小春', '124'));
  assert.deepEqual(h.writes, []);
});

const sameWords = '开头：晚风\r\n\r\n结尾：晚风\r\n\r\n备注：丁';
async function selectEnding(text = sameWords, path) {
  const h = await setup({ readDocSource: async () => ({ content: text, version: '1' }) }, path);
  await h.runtime.enterFieldEditMode();
  const ending = h.fields()[1];
  ending.focus(); ending.dispatch('focus'); ending.setSelectionRange(0, 2, 'backward');
  return { h, ending };
}

test('field return follows the unique named row across other edits, without reusing its old input or baseline', async () => {
  for (const change of ['source', 'blocks', 'shift', 'reorder', 'changed value']) {
    const { h, ending } = await selectEnding();
    if (change === 'blocks') {
      h.runtime.setEditInputMode('blocks');
      const other = h.element('docBlockEditor').querySelectorAll('textarea')[2];
      other.focus(); other.value = '备注：戊'; h.runtime.refreshEditSessionDirtyState();
    } else {
      h.runtime.setEditInputMode('source');
      const parts = sameWords.split('\r\n\r\n');
      if (change === 'shift') parts.unshift('序言：晚风');
      if (change === 'reorder') [parts[0], parts[1]] = [parts[1], parts[0]];
      if (change === 'changed value') parts[1] = '结尾：窗边';
      if (change === 'source') parts[0] += '吹过桥边';
      h.source.value = parts.join('\r\n\r\n'); h.runtime.handleSourceInput();
    }
    const draft = h.runtime.getCurrentEditContent();
    await h.runtime.enterFieldEditMode();
    const current = h.document.activeElement;
    assert.ok(current !== ending && current === h.fields()[change === 'shift' ? 2 : change === 'reorder' ? 0 : 1], change);
    if (change === 'changed value') {
      assert.equal(current.value, '窗边'); assert.equal(current.selectionStart, current.selectionEnd);
    } else {
      assert.deepEqual([current.selectionStart, current.selectionEnd, current.selectionDirection], [0, 2, 'backward'], change);
    }
    assert.equal(h.runtime.getCurrentEditContent(), draft);
    assert.equal(h.state.editHasUnsavedChanges, true);
    assert.ok(h.element('docFieldEditor').querySelectorAll('.doc-field-reset').every(button => button.disabled));
    assert.deepEqual(h.writes, []);
  }
});

test('field return moves to the filter when an edited table no longer identifies the previous row', async () => {
  const twice = sameWords + '\r\n\r\n结尾：风停了';
  for (const [first, after, file] of [
    [sameWords, sameWords.replace('结尾：晚风\r\n\r\n', '')],
    [sameWords, sameWords.replace('结尾', '插曲')],
    [sameWords, twice], [twice, sameWords],
    ['["晚风","晚风","丁"]', '["朝霞","晚风","晚风","丁"]', 'design-data/entries.json'],
  ]) {
    const { h } = await selectEnding(first, file);
    h.runtime.setEditInputMode('source');
    h.source.value = after; h.runtime.handleSourceInput();
    await h.runtime.enterFieldEditMode();
    assert.ok(h.document.activeElement === h.element('docFieldEditor').querySelector('.doc-field-search'));
    assert.equal(h.runtime.getCurrentEditContent(), after);
    assert.deepEqual(h.writes, []);
  }
});

test('field return reads an edited source and a reopened session as fresh values', async () => {
  const h = await setup();
  await h.runtime.enterFieldEditMode();
  h.fields()[2].value = '夏'; h.fields()[2].dispatch('input');
  h.runtime.setEditInputMode('source');
  h.source.value = h.source.value.replace('夏', '秋'); h.runtime.handleSourceInput();
  await h.runtime.enterFieldEditMode();
  assert.equal(h.fields()[2].value, '秋');
  assert.equal(h.element('docFieldEditor').querySelectorAll('.doc-field-reset')[2].disabled, true);
  h.fields()[2].value = '冬'; h.fields()[2].dispatch('input');
  const bytes = h.runtime.getCurrentEditContent();
  h.runtime.setEditInputMode('source');
  h.runtime.exitEditMode({ skipUnsavedConfirm: true });
  h.runtime.readDocSource = async () => ({ content: bytes, version: '2' });
  await h.runtime.enterEditMode();
  await h.runtime.enterFieldEditMode();
  assert.equal(h.fields()[2].value, '冬');
  assert.equal(h.element('docFieldEditor').querySelectorAll('.doc-field-reset')[2].disabled, true);
  assert.deepEqual(h.writes, []);
});

test('field table filters in WebKitGTK keep only one empty input between visits and release the previous listeners', async () => {
  const h = await setup();
  let disconnected = 0;
  h.document.defaultView = {
    navigator: { vendor: 'Apple Computer, Inc.', userAgent: 'Linux x86_64) AppleWebKit/605.1.15' },
    ResizeObserver: class { observe() {} disconnect() { disconnected++; } },
  };
  const pane = h.element('docFieldEditor');
  const filter = () => pane.querySelector('.doc-field-search');
  await h.runtime.enterFieldEditMode();
  const input = filter(), first = h.fields()[0];
  input.value = '生命'; input.dispatch('input');
  assert.equal(input.listeners.get('input').length, 1);
  h.runtime.exitEditMode({ skipUnsavedConfirm: true });
  assert.equal(disconnected, 1);
  assert.ok(filter() === input);
  assert.ok(input.hidden);
  assert.equal(input.value, '');
  assert.equal(pane.children.length, 1);
  assert.equal(h.fields().length, 0);
  for (const listeners of input.listeners.values()) assert.equal(listeners.length, 0);
  await h.runtime.enterEditMode();
  await h.runtime.enterFieldEditMode();
  assert.ok(filter() === input && !input.hidden);
  assert.equal(input.value, '');
  assert.equal(input.listeners.get('input').length, 1);
  assert.ok(h.fields()[0] !== first);
  assert.ok(h.document.activeElement === h.fields()[0]);
  input.value = '姓名'; input.dispatch('input');
  assert.equal(pane.querySelectorAll('.doc-field-row').filter(item => !item.hidden).length, 1);
  input.dispatch('compositionstart');
  h.runtime.exitEditMode({ skipUnsavedConfirm: true });
  assert.equal(disconnected, 2);
  assert.ok(!filter());
  assert.deepEqual(h.writes, []);
});

test('field return ignores late text and composition events from a retired row', async () => {
  const ui = await dialogHarness('app-services'), pane = ui.element('docFieldEditor');
  let changes = 0;
  const editor = createFieldEditor({ document: ui.document, element: pane, changed() { changes++; } });
  const load = text => editor.load(text, createDocumentFieldDraft(text, 'design-data/doc.md'));
  load('姓名：春');
  const retired = pane.querySelector('.doc-field-input');
  load('姓名：夏');
  const live = pane.querySelector('.doc-field-input');
  function lateEvents(text) {
    retired.dispatch('focus');
    retired.dispatch('compositionstart');
    retired.value = text;
    for (const type of ['input', 'compositionend', 'change']) retired.dispatch(type);
  }
  lateEvents('秋');
  editor.focus();
  assert.ok(ui.document.activeElement === live);
  assert.equal(editor.content(), '姓名：夏');
  assert.equal(changes, 0);
  live.value = '新'; live.dispatch('input');
  assert.equal(changes, 1);
  editor.release();
  lateEvents('冬');
  live.value = '旧'; live.dispatch('input');
  assert.equal(changes, 1);
});

test('field table filters, resets, collapses and switches language without replacing inputs or authored labels', async t => {
  t.after(() => applyLanguage('zh-CN'));
  const ui = await dialogHarness('app-services'); let changes = 0;
  const editor = createFieldEditor({ document: ui.document, element: ui.element('docFieldEditor'), changed: () => changes++ });
  editor.load(original, createDocumentFieldDraft(original, 'design-data/doc.md'));
  const pane = ui.element('docFieldEditor'), input = pane.querySelectorAll('.doc-field-input')[2], search = pane.querySelector('.doc-field-search');
  input.value = '未保存'; input.selectionStart = 1; input.selectionEnd = 2; input.dispatch('input');
  const group = pane.querySelector('details'); group.open = false;
  for (const locale of ['en', 'ja', 'zh-CN']) {
    applyLanguage(locale); editor.refreshLanguage();
    assert.equal(pane.querySelectorAll('.doc-field-input')[2], input); assert.equal(input.value, '未保存'); assert.equal(input.selectionStart, 1);
    assert.equal(group.open, false); assert.match(input.getAttribute('aria-label'), /姓名/);
  }
  search.value = '姓名'; search.dispatch('input');
  assert.equal(pane.querySelectorAll('.doc-field-row').filter(row => !row.hidden).length, 1);
  pane.querySelectorAll('.doc-field-reset')[2].click(); assert.equal(input.value, '小春'); assert.equal(editor.content(), original);
  assert.equal(changes, 2);
});

test('field table reset reports a rejected or partial native edit without retrying or discarding text', async t => {
  t.after(() => applyLanguage('zh-CN'));
  const h = await setup(); await h.runtime.enterFieldEditMode();
  const input = h.fields()[2], pane = h.element('docFieldEditor');
  const reset = pane.querySelectorAll('.doc-field-reset')[2], error = pane.querySelectorAll('.doc-field-error')[2];
  input.value = '黄昏的信'; input.dispatch('input'); input.setSelectionRange(1, 3, 'backward');
  let calls = 0;
  h.document.execCommand = () => { calls++; throw new Error('Unavailable'); };
  reset.click();
  assert.equal(calls, 1);
  assert.deepEqual([input.value, input.selectionStart, input.selectionEnd, input.selectionDirection], ['黄昏的信', 1, 3, 'backward']);
  assert.equal(error.hidden, false); assert.match(error.textContent, /未恢复/);
  assert.equal(input.getAttribute('aria-invalid'), 'false');
  h.document.execCommand = () => { calls++; input.value = '小'; return false; };
  reset.click();
  assert.equal(calls, 2);
  assert.equal(input.value, '小');
  assert.match(error.textContent, /未能完整/);
  assert.equal(h.runtime.getCurrentEditContent(), original.replace('小春', '小'));
  input.value = '小春'; input.dispatch('input');
  assert.equal(error.hidden, true);
  assert.equal(h.state.editHasUnsavedChanges, false);
  assert.deepEqual(h.writes, []);
});

test('field table reset checks focus, selection and the current draft before a native replacement', async () => {
  const h = await setup(); await h.runtime.enterFieldEditMode();
  const [number, , input] = h.fields(), pane = h.element('docFieldEditor');
  const reset = pane.querySelectorAll('.doc-field-reset')[2], native = input.select.bind(input);
  let calls = 0;
  h.document.execCommand = () => { calls++; return true; };
  input.value = '未完成'; input.dispatch('input');
  input.select = () => { native(); number.focus(); };
  reset.click();
  assert.ok(h.document.activeElement === number);
  input.select = () => { native(); input.setSelectionRange(0, 1); };
  reset.click();
  input.select = () => { native(); input.value = '改主意'; input.dispatch('input'); };
  reset.click();
  input.select = native;
  input.dispatch('compositionstart'); reset.click(); input.dispatch('compositionend');
  assert.equal(calls, 0);
  assert.equal(h.runtime.getCurrentEditContent(), original.replace('小春', '改主意'));
  assert.deepEqual(h.writes, []);
});

test('reverting a filtered switch or using Restore returns focus to the filter that hid it', async () => {
  const h = await setup(); await h.runtime.enterFieldEditMode();
  const pane = h.element('docFieldEditor'), checkbox = pane.querySelector('.doc-field-modified-filter').querySelector('input');
  const search = pane.querySelector('.doc-field-search'), [, flag, text] = h.fields();
  flag.value = 'false'; flag.dispatch('change');
  checkbox.checked = true; checkbox.dispatch('change');
  flag.focus(); flag.value = 'true'; flag.dispatch('change');
  assert.ok(h.document.activeElement === checkbox);
  checkbox.checked = false; checkbox.dispatch('change');
  text.value = '晴天'; text.dispatch('input');
  search.value = '晴天'; search.dispatch('input');
  pane.querySelectorAll('.doc-field-reset')[2].click();
  assert.ok(h.document.activeElement === search);
  assert.equal(h.runtime.getCurrentEditContent(), original);
  assert.equal(h.state.editHasUnsavedChanges, false);
  assert.deepEqual(h.writes, []);
});

test('field table filters keep a pending text edit visible when labels change with or without a modal', async t => {
  const previous = getLanguage();
  t.after(() => applyLanguage(previous));
  const ui = await dialogHarness('app-services'), pane = ui.element('docFieldEditor');
  const editor = createFieldEditor({ document: ui.document, element: pane, changed() {} });
  editor.load(original, createDocumentFieldDraft(original, 'design-data/doc.md'));
  const row = pane.querySelectorAll('.doc-field-row')[2], field = row.querySelector('.doc-field-input');
  const search = pane.querySelector('.doc-field-search'), count = pane.querySelector('.doc-field-count');
  search.value = '小春'; search.dispatch('input');
  field.focus(); field.value = '晚晴'; field.dispatch('input');
  field.setSelectionRange(0, 2, 'backward');
  for (const locale of ['en', 'ja', 'zh-CN']) {
    const target = locale === 'ja' ? ui.element('docSaveConflictKeepBtn') : field;
    target.focus();
    applyLanguage(locale); editor.refreshLanguage();
    assert.equal(row.hidden, false, 'label refresh must not dismiss an in-progress edit');
    assert.match(count.textContent, /Showing 1 of|件中 1 件|显示 1 \//);
    assert.equal(ui.document.activeElement, target);
    assert.deepEqual([field.selectionStart, field.selectionEnd, field.selectionDirection], [0, 2, 'backward']);
    assert.equal(field.value, '晚晴');
  }
  row.dispatch('focusout', { relatedTarget: search });
  assert.equal(row.hidden, true, 'real departure reapplies the old-value search');
});

test('field table reset remains reachable when editing a value that matched the search', async () => {
  const h = await setup(); await h.runtime.enterFieldEditMode();
  const pane = h.element('docFieldEditor'), search = pane.querySelector('.doc-field-search');
  for (const [index, query, replacement] of [[2, '小春', '雪'], [0, '100', '27']]) {
    const field = h.fields()[index], row = pane.querySelectorAll('.doc-field-row')[index];
    const reset = pane.querySelectorAll('.doc-field-reset')[index];
    search.value = query; search.dispatch('input');
    field.focus(); field.value = replacement; field.dispatch('input');
    field.dispatch('change');
    assert.equal(row.hidden, false, 'native change runs before focus is transferred to Reset');
    const modalButton = h.element('docSaveConflictKeepBtn');
    modalButton.closest = selector => selector === 'dialog[open]' ? h.element('docSaveConflictDialog') : null;
    row.dispatch('focusout', { relatedTarget: modalButton });
    assert.equal(row.hidden, false, 'a modal will return focus to the edited row');
    row.dispatch('focusout', { relatedTarget: reset });
    reset.focus();
    assert.equal(row.hidden, false);
    reset.click();
    assert.equal(field.value, query);
    assert.equal(h.document.activeElement, field);
    assert.equal(search.value, query);
    assert.equal(h.runtime.getCurrentEditContent(), original);
    field.value = replacement; field.dispatch('input'); field.dispatch('change');
    row.dispatch('focusout', { relatedTarget: search });
    assert.equal(row.hidden, true, 'leaving the row reapplies the search');
    search.value = ''; search.dispatch('input'); reset.click();
  }
  assert.deepEqual(h.writes, []);
});

test('saving a filtered field retains a keyboard path back without stealing focus from a later choice', async () => {
  const h = await setup();
  await h.runtime.enterFieldEditMode();
  const pane = h.element('docFieldEditor'), filter = pane.querySelector('.doc-field-modified-filter').querySelector('input');
  const input = h.fields()[2], search = pane.querySelector('.doc-field-search');
  input.value = '春天'; input.dispatch('input');
  filter.checked = true; filter.dispatch('change');
  input.focus();
  await h.runtime.saveCurrentDoc();
  assert.equal(filter.checked, true);
  assert.ok(pane.querySelectorAll('.doc-field-row').every(row => row.hidden));
  assert.ok(h.document.activeElement === filter, 'focus should move to the filter');

  filter.checked = false; filter.dispatch('change');
  input.value = '夏天'; input.dispatch('input');
  filter.checked = true; filter.dispatch('change');
  const done = deferred();
  h.runtime.writeDoc = () => done.promise;
  input.focus();
  const pending = h.runtime.saveCurrentDoc();
  search.focus();
  done.resolve({ version: '3' });
  await pending;
  assert.ok(h.document.activeElement === search, 'saving should respect a newer focus');
  assert.equal(h.state.editHasUnsavedChanges, false);
});

test('a field visit rechecks saved bytes, in-place edits, undo and the original input surface', async () => {
  let disk = original;
  const h = await setup({ readDocSource: async () => ({ content: disk, version: '1' }) });
  const port = h.runtime.editorModulePorts().leselang.workload;
  assert.equal(port.capture(), null);
  await h.runtime.enterFieldEditMode();
  const set = (index, value) => { const input = h.fields()[index]; input.value = value; input.dispatch('input'); };
  set(2, '私の下書き');
  const start = port.capture(), offer = start.select([0, 1]);
  await offer.inspect();
  await offer.preview(['12', 'false']);
  set(2, '中途');
  set(2, '私の下書き');
  assert.equal(start.current(), false);
  assert.equal(offer.adopt(['12', 'false']), false);
  assert.equal(h.fields()[0].value, '100');
  const next = port.capture().select([0, 1]);
  disk = original.replace('故事', '外部');
  await assert.rejects(next.inspect(), { errorCode: 'leselang_workload_source_changed' });
  disk = original;
  await next.inspect();
  await next.preview(['12', 'false']);
  h.runtime.setEditInputMode('source');
  await h.runtime.enterFieldEditMode();
  assert.equal(next.current(), false);
  assert.equal(next.adopt(['12', 'false']), false);
  assert.equal(h.runtime.getCurrentEditContent(), original.replace('小春', '私の下書き'));
  const final = port.capture().select([0, 1]);
  await final.inspect();
  const candidate = await final.preview(['12', 'false']);
  assert.equal(final.adopt(['12', 'false']), true);
  assert.equal(h.runtime.getCurrentEditContent(), candidate.candidate);
  assert.equal(candidate.candidate, original.replace('100', '12').replace('true', 'false').replace('小春', '私の下書き'));
  assert.deepEqual(h.writes, []);
  await h.runtime.saveCurrentDoc();
  assert.equal(h.writes[0].content, candidate.candidate);
  assert.equal(h.writes[0].expectedVersion, '1');
});
