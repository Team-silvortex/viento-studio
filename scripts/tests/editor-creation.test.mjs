import test from 'node:test';
import assert from 'node:assert/strict';
import { createDocumentFieldDraft } from '../lib/document-field-draft.mjs';
import { editorHarness, deferred } from './editor-harness.mjs';
import { dialogHarness } from './dialog-harness.mjs';
import { exclude } from './helpers/module-boundaries.mjs';

const template = '\uFEFF# 旅人\r\n\r\n## 资料\r\n姓名： 旅人  \r\n\r\n黎明。  \r\n';
function workspace(file = 'note.md') {
  return { version: 3, id: 'one', paths: { documents: 'documents' }, documentTypes: [
    { id: 'note', label: 'Card', directory: 'notes', template: file, templateSource: 'templates/' + file },
    { id: 'script', label: 'Script', directory: 'scripts', template: 'script.txt', content: '# Script' },
  ] };
}

test('creation and input policies stay host independent and the views cannot import the application', async () => {
  for (const name of ['creation', 'input']) await exclude('engine/editor-' + name + '.mjs', /^(?!engine\/)/);
  for (const name of ['document-create', 'editor-input']) {
    await exclude('web/modules/app-' + name + '.js', /^web\/modules\/app-(runtime|state|services|doc-service)\.js$/);
  }
});

test('pending creation never captures the reader preview or overwrites text entered during the read', async () => {
  const read = deferred();
  const h = await editorHarness({ loadTemplateContent: () => read.promise });
  h.state.workspace = workspace();
  h.runtime.setSourceEditorContent('Previous preview');
  const waiting = h.runtime.enterCreateMode();
  assert.equal(h.state.isLoadingTemplate, true);
  const draft = h.runtime.captureEditorDraft();
  assert.equal(draft.content, '');
  assert.equal(draft.baselineContent, '');
  assert.match(draft.path, /^documents\/notes\/.+\.md$/);
  h.source.value = 'Author text';
  read.resolve(template);
  await waiting;
  assert.equal(h.runtime.getCurrentEditContent(), 'Author text');
  assert.equal(h.state.isLoadingTemplate, false);
  const type = h.element('docCreateTypeSelect');
  type.value = 'script';
  await h.runtime.creation.typeChanged();
  assert.equal(type.value, 'note');
  assert.equal(h.runtime.captureEditorDraft().path, draft.path);
  assert.equal(h.runtime.getCurrentEditContent(), 'Author text');
  assert.ok(h.state.editHasUnsavedChanges);
});

test('an accepted index restarts only an untouched pending template and keeps its creation receipt', async () => {
  const requests = [];
  const h = await editorHarness({ loadTemplateContent({ templatePath, signal }) {
    const read = deferred();
    requests.push({ ...read, templatePath, signal });
    return read.promise;
  } });
  h.state.workspace = workspace();
  h.runtime.renderFilteredDocs = () => {};
  h.runtime.loadDocIndexPayload = () => ({ payload: { workspace: workspace('replacement.md'), docs: [] } });
  const opened = h.runtime.enterCreateMode();
  const path = h.runtime.captureEditorDraft().path;
  await h.runtime.loadData({ throwOnError: true });
  assert.ok(requests[0].signal.aborted);
  assert.deepEqual(requests.map(r => r.templatePath), ['/templates/note.md', '/templates/replacement.md']);
  assert.ok(h.state.isLoadingTemplate);
  requests[1].resolve(template);
  assert.equal(typeof await opened, 'number');
  assert.equal(h.runtime.getCurrentEditContent(), template);
  assert.equal(h.runtime.captureEditorDraft().path, path);
  requests[0].resolve('obsolete');
  h.source.value = 'Edited';
  await h.runtime.loadData({ throwOnError: true });
  assert.equal(requests.length, 2);
  assert.equal(h.runtime.getCurrentEditContent(), 'Edited');
});

test('live filename validation leaves spaces and separator keystrokes intact until blur or save', async () => {
  const h = await editorHarness({ loadTemplateContent: () => template });
  h.state.workspace = workspace();
  await h.runtime.enterCreateMode();
  const input = h.element('docCreatePathInput');
  input.value = 'documents/notes/Chapter';
  for (const part of [' ', 'One', '　', '到着']) {
    const value = input.value + part;
    input.value = value;
    h.runtime.creation.pathChanged(true);
    assert.equal(input.value, value);
  }
  const typed = 'documents/notes/Chapter One　到着';
  assert.equal(h.runtime.captureEditorDraft().path, typed);
  input.value = '  ' + typed.replaceAll('/', '\\') + ' ';
  h.runtime.creation.pathChanged(true);
  assert.equal(input.value, '  documents\\notes\\Chapter One　到着 ');
  assert.equal(h.state.activeCreatePath, typed);
  h.runtime.creation.pathChanged(false);
  assert.equal(input.value, typed);
  assert.equal(h.runtime.creation.validate(true, true).value, typed + '.md');
  assert.equal(input.value, typed + '.md');
  assert.equal(h.runtime.getCurrentEditContent(), template);
});

test('the path gate considers the implied suffix without appending it mid-keystroke', async () => {
  const h = await editorHarness();
  h.state.workspace = workspace();
  h.state.activeTab = 'type:script';
  await h.runtime.enterCreateMode();
  const path = h.element('docCreatePathInput');
  const long = 'documents/scripts/' + '文'.repeat(84);
  path.value = long;
  h.runtime.creation.pathChanged();
  assert.equal(path.value, long);
  assert.equal(path.getAttribute('aria-invalid'), 'true');
  assert.ok(h.element('docSaveBtn').disabled);
  path.value = 'documents/scripts/新文件';
  h.runtime.creation.pathChanged();
  assert.equal(path.value, 'documents/scripts/新文件');
  assert.equal(path.getAttribute('aria-invalid'), 'false');
  assert.equal(h.element('docSaveBtn').disabled, false);
  assert.equal(h.runtime.creation.validate(true, true).value, 'documents/scripts/新文件.txt');
});

test('an identical source at another path cannot adopt old fields or retain a stale loading notice', async () => {
  const reads = [];
  const h = await editorHarness({ loadTemplateContent: () => template, loadDocumentFields(bytes, path, type, signal) {
    const read = deferred();
    reads.push({ ...read, path, signal });
    return read.promise;
  } });
  h.state.workspace = workspace();
  await h.runtime.enterCreateMode();
  const input = h.element('docCreatePathInput');
  for (const dispatch of [true, false]) {
    const waiting = h.runtime.inputs.change('fields');
    const read = reads.at(-1);
    assert.ok(h.state.isLoadingFields);
    input.value = 'documents/notes/' + dispatch + '.md';
    if (dispatch) h.runtime.creation.pathChanged();
    assert.equal(read.signal.aborted, dispatch);
    read.resolve(createDocumentFieldDraft(template, read.path));
    await waiting;
    assert.equal(h.state.isLoadingFields, false);
    assert.equal(h.state.editInputMode, 'source');
    assert.equal(h.runtime.getCurrentEditContent(), template);
    assert.equal(h.element('docEditStatus').textContent, '');
  }
});

test('a field surface without a controller can supply a read-only snapshot but cannot save', async () => {
  const writes = [];
  const h = await editorHarness({ writeDoc: async request => writes.push(request) });
  h.begin(template, 'version');
  h.source.value += 'current';
  h.state.editInputMode = 'fields';
  assert.equal(h.runtime.getCurrentEditContent(), template + 'current');
  assert.equal(h.runtime.inputs.validate(), false);
  await h.runtime.saveCurrentDoc();
  assert.deepEqual(writes, []);
});

test('changing a field target returns losslessly to source without taking focus from the path', async () => {
  const ui = await dialogHarness('app-services');
  const h = await editorHarness({ document: ui.document, window: ui.runtime.window,
    loadTemplateContent: () => template,
    loadDocumentFields: (content, path) => createDocumentFieldDraft(content, path) });
  h.state.workspace = workspace();
  await h.runtime.enterCreateMode();
  await h.runtime.inputs.change('fields');
  assert.equal(h.state.editInputMode, 'fields');
  const field = ui.element('docFieldEditor').querySelector('.doc-field-input');
  field.value = '映雪';
  field.dispatch('input');
  const path = ui.element('docCreatePathInput');
  path.focus();
  path.value = 'documents/notes/changed.md';
  h.runtime.creation.pathChanged();
  assert.equal(ui.document.activeElement, path);
  assert.equal(h.state.editInputMode, 'source');
  assert.equal(h.runtime.getCurrentEditContent(), template.replace('姓名： 旅人', '姓名： 映雪'));
  assert.ok(h.state.editHasUnsavedChanges);
});
