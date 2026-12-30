import test from 'node:test';
import assert from 'node:assert/strict';
import { createDocumentSession, editorBaseline, editorActivity, observeEditorDraft, editorRecoveryDraft, readEditorRecovery } from '../../engine/editor-session.mjs';
import { createSourceLineIndex } from '../../engine/source-position.mjs';
import { editorHarness, deferred } from './editor-harness.mjs';
import { exclude } from './helpers/module-boundaries.mjs';

const source = '\uFEFF# 旅人\r\n\r\nHello  \r\n';
const version = 'sha256:' + 'a'.repeat(64);
const input = () => ({ editing: true, creating: false, mode: 'source', path: 'documents/one.md',
  content: source, documentType: 'document', baseline: editorBaseline(source, version) });

test('portable editor decisions stay independent of presentation, storage and unrelated controllers', async () => {
  for (const file of ['editor-session', 'editor-save', 'editor-source', 'editor-source-cache', 'editor-preview', 'editor-workspace', 'leselang-control-session']) {
    await exclude('engine/' + file + '.mjs', /^(?!engine\/|yaml$|node_modules\/yaml\/)/);
    if (file.startsWith('editor-')) await exclude('engine/' + file + '.mjs', /\/(?:leselang-|scene|project-build-|film-)/);
  }
  await exclude('engine/leselang-control-session.mjs', /\/editor-(?:save|workspace|session)\.mjs/);
});

test('read activity is distinct from writes and independent hosts cannot clear one another', () => {
  for (const key of ['isLoadingSource', 'isLoadingTemplate', 'isLoadingFields']) {
    assert.deepEqual(editorActivity({ [key]: true }), { busy: true, writing: false });
  }
  for (const key of ['isSaving', 'isRebuilding', 'isExporting', 'isImportingMedia', 'isMutatingWorld', 'isConfiguringProject']) {
    assert.deepEqual(editorActivity({ [key]: true }), { busy: true, writing: true });
  }
  assert.equal(editorActivity({}, true, false).writing, true);
  assert.equal(editorActivity({}, false, true).writing, true);
  assert.equal(editorActivity({}, false, false).busy, false);
});

test('a repaint preserves identity while edits, undo, mode switches and revisions invalidate prior views', () => {
  const first = observeEditorDraft(null, input());
  assert.equal(editorRecoveryDraft(first), null);
  assert.equal(observeEditorDraft(first, input()), first);
  const edited = observeEditorDraft(first, { ...input(), content: source.replace('Hello', 'Hi') });
  assert.equal(edited.dirty, true);
  assert.throws(() => { edited.baseline.version = '5'; }, TypeError);
  const back = observeEditorDraft(edited, input());
  assert.equal(back.dirty, false);
  assert.equal(back.epoch, first.epoch + 2);
  for (const change of [{ mode: 'fields' }, { baseline: editorBaseline(source, '2') }, { path: 'documents/two.md' }]) {
    assert.notEqual(observeEditorDraft(back, { ...input(), ...change }), back);
  }
});

test('v1 recovery snapshots original bytes and versions before an asynchronous read', () => {
  const snapshot = observeEditorDraft(null, { ...input(), content: source + 'draft' });
  const stored = editorRecoveryDraft(snapshot);
  const draft = readEditorRecovery(stored);
  stored.content = 'changed'; stored.baselineContent = ''; stored.expectedVersion = '5';
  assert.equal(draft.content, source + 'draft');
  assert.equal(draft.baseline.content, source);
  assert.equal(draft.baseline.version, version);
  for (const bad of [{ version: 2 }, { baselinePath: null }, { creating: 'no' }, { expectedVersion: 1 }]) {
    assert.equal(readEditorRecovery({ ...stored, ...bad }), null);
  }
});

test('a cleared create filename stays empty across recovery and cannot become a suggested write', async () => {
  const first = await editorHarness();
  await first.runtime.enterCreateMode();
  const initial = first.runtime.captureEditorDraft();
  assert.ok(initial.path);
  first.element('docCreatePathInput').value = '';
  first.runtime.updateCreatePathValidation();
  assert.ok(first.state.editHasUnsavedChanges);
  const draft = first.runtime.captureEditorDraft();
  assert.equal(draft.path, '');
  const writes = [];
  const next = await editorHarness({ writeDoc: cmd => writes.push(cmd) });
  assert.ok(await next.runtime.restoreEditorDraft(draft));
  assert.equal(next.element('docCreatePathInput').value, '');
  assert.ok(next.element('docSaveBtn').disabled);
  await next.runtime.saveCurrentDoc();
  assert.equal(writes.length, 0);
  assert.equal(next.runtime.captureEditorDraft().baselinePath, initial.path);
});

test('leaving during template recovery cannot replace a later editor with the old draft', async () => {
  const first = await editorHarness();
  await first.runtime.enterCreateMode();
  first.source.value = 'old draft';
  const stored = first.runtime.captureEditorDraft();
  const load = deferred();
  const next = await editorHarness();
  next.runtime.loadTemplateContent = () => load.promise;
  const pending = next.runtime.restoreEditorDraft(stored);
  assert.ok(next.state.isLoadingTemplate);
  next.runtime.exitEditMode({ skipUnsavedConfirm: true });
  next.begin('other file', '5');
  load.resolve('old template');
  assert.equal(await pending, false);
  assert.equal(next.runtime.getCurrentEditContent(), 'other file');
  assert.equal(next.state.activeEditSourceVersion, '5');
});

for (const creating of [false, true]) {
  test('recovery rejects a shadowed source even with identical bytes, creating=' + creating, async () => {
    let reads = 0;
    const h = await editorHarness({ readDocSource: async () => { reads++; return { content: source, version: '2' }; } });
    const other = { ...h.doc, sourcePath: 'design-data/other.md' };
    h.state.docs.push(other); h.runtime.rebuildDocPathCaches(h.state.docs);
    const pending = { ...input(), path: h.doc.sourcePath, creating, content: source + 'draft' };
    const stored = editorRecoveryDraft(observeEditorDraft(null, pending));
    stored.content = source;
    assert.equal(await h.runtime.restoreEditorDraft(stored), false);
    assert.equal(reads, 0);
    assert.equal(h.state.isEditing, false);
  });

  test('a delayed recovery cannot overwrite a second session for the same source, creating=' + creating, async () => {
    const wait = deferred();
    let reads = 0;
    const h = await editorHarness({ readDocSource: async () => ++reads === 1 ? wait.promise : { content: 'fresh', version: '2' } });
    h.runtime.selectDoc = path => { h.state.activePath = path; };
    const data = { ...input(), path: h.doc.sourcePath, creating, content: source + 'recovered' };
    const pending = h.runtime.restoreEditorDraft(editorRecoveryDraft(observeEditorDraft(null, data)));
    assert.equal(h.state.isLoadingSource, true);
    h.runtime.setMode('browse');
    h.runtime.setMode('edit');
    await h.runtime.enterEditMode();
    h.source.value = 'fresh draft'; h.runtime.refreshEditSessionDirtyState();
    wait.resolve({ content: source, version: '1' });
    assert.equal(await pending, false);
    assert.equal(h.runtime.getCurrentEditContent(), 'fresh draft');
    assert.equal(h.state.activeEditSourceVersion, '2');
    assert.ok(h.state.editHasUnsavedChanges);
  });
}

test('draft metrics agree with the editable line count in an empty file and after clearing text', () => {
  let content = '', summary;
  const session = createDocumentSession({
    read: () => ({ ...input(), content }),
    present(value) { summary = value; },
  });
  session.accept('', version);
  for (const value of ['', '\uFEFF', '   ', '\n', '甲\r\n\r\n', '乙\n\r丙\r', '😀', '']) {
    content = value;
    session.publish();
    const expected = createSourceLineIndex(content.replace(/\r\n?/g, '\n')).lineCount;
    assert.equal(summary.lines, expected, JSON.stringify(content));
    assert.equal(summary.dirty, content !== '');
  }
  assert.equal(summary.characters, 0);
  assert.equal(session.capture(), null);
});

test('repainting draft metrics neither exposes text to the view nor rewrites recovery storage', () => {
  const summaries = [], stored = [];
  let value = source;
  const session = createDocumentSession({
    read: () => ({ ...input(), content: value }),
    present: summary => summaries.push(summary),
  });
  session.accept(source, version);
  session.observe(draft => stored.push(draft));
  session.publish();
  value = '雪 😀\r\n日本語\n';
  const published = session.publish();
  assert.equal(session.publish(), published);
  assert.equal(summaries[1], summaries[2]);
  assert.deepEqual(summaries[1], { editing: true, creating: false, dirty: true, characters: 5, lines: 3 });
  assert.equal(stored.length, 2);
  assert.equal(stored.at(-1).baselineContent, source);
  assert.equal(stored.at(-1).content, value);
  assert.equal(stored.at(-1).expectedVersion, version);
  assert.equal(session.capture().content, value);
});
