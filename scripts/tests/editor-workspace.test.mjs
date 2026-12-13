import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canonicalizeSourcePath, createWorkspaceIndex, getSourcePathKey, prepareWorkspaceRefresh, workspaceSelection,
} from '../../engine/editor-workspace.mjs';
import { createDocumentCatalog } from '../../engine/document-catalog.mjs';
import { editorHarness } from './editor-harness.mjs';

function row(path, sourcePath = 'documents/' + path + '.md', ...children) {
  return Object.freeze({ path, sourcePath, _searchText: path, ownedDocuments: children.map(path => ({ path })) });
}

test('workspace lookups retain row identity and normalize legacy source references independently of catalog IDs', () => {
  const first = row('item', 'docs-standard/documents/item.md');
  const next = row('item', 'documents/next.md');
  const previous = createWorkspaceIndex([null, first]);
  const current = createWorkspaceIndex([next]);
  assert.equal(previous.byPath(' item '), first);
  assert.equal(previous.bySourcePath(' /docs-standard\\documents//item.md '), first);
  assert.equal(previous.bySourcePath('documents/next.md'), null);
  assert.equal(current.byPath('item'), next);
  assert.equal(current.bySourcePath('documents/item.md'), null);
  assert.equal(getSourcePathKey({ source: { path: 'docs-standard/new' }, meta: { source: 'old' } }), 'new');
  assert.equal(canonicalizeSourcePath('documents/docs-standard/source.md'), 'documents/docs-standard/source.md');
  assert.equal(createWorkspaceIndex().byPath(''), null);
});

test('refresh maps editor and block selection by source and leaves unrelated draft and browse paths alone', () => {
  const original = 'documents/story.md';
  const now = row('catalog/story', 'docs-standard/' + original);
  const before = Object.freeze({ editingSource: original, activePath: original, activeEditPath: original, blockDraftSourcePath: original });
  const refresh = prepareWorkspaceRefresh([now], before);
  assert.equal(refresh.editingDoc, now);
  assert.deepEqual(refresh.selection, {
    activePath: now.path, activeEditPath: now.path, activeEditSource: now.sourcePath, blockDraftSourcePath: now.path,
  });
  assert.equal(prepareWorkspaceRefresh([now], { ...before, blockDraftSourcePath: 'other' }).selection.blockDraftSourcePath, 'other');
  assert.equal(prepareWorkspaceRefresh([now], { ...before, activePath: 'other' }).selection, null);
  assert.equal(prepareWorkspaceRefresh([row(original, 'documents/other.md')], before), null);
});

test('refresh accepts multiple views of the same source but rejects a catalog ID redirected to a different file', () => {
  const a = row('first', 'documents/same.md'), b = row('second', a.sourcePath);
  const options = { editingSource: a.sourcePath, activePath: a.path, activeEditPath: a.path };
  const shared = prepareWorkspaceRefresh([a, b], options);
  assert.equal(shared.editingDoc, a);
  assert.equal(shared.index.bySourcePath(a.sourcePath), b);
  const duplicate = row(a.path, 'docs-standard/' + a.sourcePath);
  assert.equal(prepareWorkspaceRefresh([a, duplicate], options).editingDoc, duplicate);
  assert.equal(prepareWorkspaceRefresh([a, row(a.path, 'documents/other.md')], options), null);
});

test('owned search and selection traverse descendants once per path and tolerate missing and circular references', () => {
  const parent = row('parent', undefined, 'child', 'gone');
  const child = row('child', undefined, 'detail');
  const detail = row('detail', undefined, 'parent');
  const other = row('other');
  const docs = [parent, child, detail, other];
  const { index } = prepareWorkspaceRefresh(docs);
  const catalog = createDocumentCatalog({ docs });
  for (const term of ['parent', 'child', 'detail']) assert.deepEqual(catalog.filter(term), [parent]);
  assert.equal(parent._searchText, 'parent');
  const select = options => workspaceSelection(index, [other, parent], options);
  assert.equal(select({ preferredSourcePath: detail.sourcePath, preferredPath: child.path, activePath: other.path }), detail.path);
  assert.equal(select({ preferredSourcePath: 'missing', preferredPath: child.path, activePath: other.path }), child.path);
  assert.equal(select({ preferredPath: 'unknown', activePath: ' detail ' }), detail.path);
  assert.equal(select({ activePath: 'hidden' }), other.path);
});

test('a hidden editor keeps its selection even with zero results and explicit preservation skips selection entirely', () => {
  const hidden = row('hidden'), match = row('match');
  const index = createWorkspaceIndex([hidden, match]);
  const editing = { keepEditorSelection: true, activePath: hidden.path, preferredPath: match.path };
  assert.equal(workspaceSelection(index, [match], editing), hidden.path);
  assert.equal(workspaceSelection(index, [], editing), hidden.path);
  assert.equal(workspaceSelection(index, [match], { ...editing, preserveSelection: true }), null);
  assert.equal(workspaceSelection(index, [], { activePath: hidden.path }), null);
  assert.equal(workspaceSelection(index, [match], { preferredSourcePath: hidden.sourcePath }), match.path);
});

test('a shadowed editor source aborts the index swap before changing settings, selection or dirty bytes', async () => {
  const source = '\uFEFF# before\r\n';
  const h = await editorHarness({
    readDocSource: async () => ({ content: source, version: '1' }),
    loadDocIndexPayload: async () => ({ payload: { workspace: { name: 'other' }, docs: [
      { path: 'reused', sourcePath: h.doc.sourcePath }, { path: 'reused', sourcePath: 'design-data/other.md' },
    ] } }),
  });  h.runtime.logRuntimeErrorOrMessage = () => {};
  h.state.workspace = { name: 'current' };
  const { workspace, docs } = h.state;
  await h.runtime.enterEditMode();
  h.source.value += 'draft';
  h.runtime.refreshEditSessionDirtyState();
  const draft = h.runtime.getCurrentEditContent();
  await assert.rejects(h.runtime.loadData({ throwOnError: true }), /正在编辑/);
  assert.equal(h.state.workspace, workspace);
  assert.equal(h.state.docs, docs);
  assert.equal(h.runtime.getActiveDoc(), h.doc);
  assert.equal(h.runtime.getDocBySourcePath(h.doc.sourcePath), h.doc);
  assert.equal(h.runtime.getCurrentEditContent(), draft);
  assert.equal(h.state.editHasUnsavedChanges, true);
  assert.equal(h.state.activeEditSourceVersion, '1');
});

for (const creating of [false, true]) {
  test('a different workspace cannot take over a draft with the same file path, creating=' + creating, async () => {
    let writes = 0;
    const h = await editorHarness({
      writeDoc: async () => { writes++; return { version: '3' }; },
      loadDocIndexPayload: async () => ({ payload: { workspace: { id: 'two' }, docs: [h.doc] } }),
    });
    h.runtime.logRuntimeErrorOrMessage = () => {};
    h.state.workspace = { id: 'one' };
    if (creating) await h.runtime.enterCreateMode();
    else h.begin();
    h.source.value = 'draft from one'; h.runtime.refreshEditSessionDirtyState();
    const draft = h.runtime.captureEditorDraft();
    await assert.rejects(h.runtime.loadData({ throwOnError: true }), /目录不属于/);
    await h.runtime.saveCurrentDoc();
    assert.equal(writes, 0);
    assert.equal(h.state.workspace.id, 'one');
    assert.deepEqual(h.runtime.captureEditorDraft(), draft);
    assert.ok(h.state.editHasUnsavedChanges);
  });
}
