import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  canonicalizeSourcePath, createWorkspaceIndex, getSourcePathKey, prepareWorkspaceRefresh, workspaceSelection,
} from '../../engine/editor-workspace.mjs';
import { createDocumentCatalog } from '../../engine/document-catalog.mjs';
import { createSourceNavigator } from '../../engine/editor-navigation.mjs';
import { deferred, editorHarness } from './editor-harness.mjs';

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

const movedScene = { id: 'harbor', sourcePath: 'documents/scenes/harbor.json', category: 'scene', name: '港口' };
const sceneText = '\uFEFF{\r\n  "title": "港口"\r\n}\r\n';
async function moveHarness({ read = () => sceneText, ...overrides } = {}) {
  const reads = [], writes = [];
  const h = await editorHarness({
    readDocSource: async input => { reads.push(input); return { content: await read(input), version: '2' }; },
    writeDoc: async input => { writes.push(input); return { version: '3' }; },
    ...overrides,
  });
  h.state.workspace = { version: 3, paths: { documents: 'documents' } };
  const old = { ...movedScene, path: 'documents/scenes/old.json', sourcePath: 'documents/scenes/old.json',
    _sourceCachedText: 'old cache', _sourceVersion: '1' };
  h.doc.sourcePath = 'documents/notes.md';
  h.state.docs.push(old);
  h.runtime.rebuildDocPathCaches();
  const original = h.doc._sourceCachedText, version = h.doc._sourceVersion;
  h.begin(original, version);
  const open = (lookup, isCurrent) => h.runtime.openAuthorSource(movedScene.sourcePath, {
    sourceRevision: 'sha256:' + createHash('sha256').update(sceneText).digest('hex'),
    verifyBeforeSelect: true, objectId: movedScene.id, lookup, isCurrent,
  });
  function retained(docs, reason, dirty = false) {
    assert.equal(h.state.docs, docs, reason);
    assert.equal(h.runtime.getActiveDoc(), h.doc, reason);
    assert.equal(h.runtime.getDocBySourcePath(old.sourcePath), old, reason);
    assert.equal(h.state.activeEditSource, h.doc.sourcePath, reason);
    assert.equal(h.state.activeEditSourceVersion, version, reason);
    assert.equal(h.runtime.getCurrentEditContent(), dirty ? original + '未保存' : original, reason);
    assert.equal(h.state.editHasUnsavedChanges, dirty, reason);
    assert.equal(writes.length, 0, reason);
  }
  return { ...h, old, reads, writes, open, retained };
}

test('a verified scene move pins the requested ID and lookup, replaces only its row and opens editable bytes', async () => {
  const row = { ...movedScene, assetRefs: ['harbor-image'] };
  const h = await moveHarness({
    read() {
      // The lookup owner reuses its row while the editor reads the file.
      Object.assign(row, { id: 'another', sourcePath: 'documents/other.json', name: '灯塔' });
      row.assetRefs[0] = 'other-image';
      return sceneText;
    },
    createSourceNavigator(host) {
      const navigator = createSourceNavigator(host);
      return { ...navigator, open(path, options) {
        // The approval callback may synchronously reuse the caller's options.
        return navigator.open(path, { ...options, isCurrent() {
          options.author.objectId = 'another';
          options.author.lookup = () => assert.fail('used a later request');
          return options.isCurrent();
        } });
      } };
    },
  });
  let registrationSignal;
  const receipt = await h.open(signal => {
    registrationSignal = signal;
    assert.equal(signal.aborted, false);
    assert.equal(h.reads.length, 0);
    assert.equal(h.runtime.getActiveDoc(), h.doc);
    return row;
  });
  assert.equal(receipt.focus(), true);
  assert.deepEqual(h.reads.map(read => read.pathValue), [movedScene.sourcePath]);
  assert.equal(h.reads[0].signal, registrationSignal);
  const doc = h.runtime.getActiveDoc();
  assert.equal(doc.id, movedScene.id);
  assert.equal(doc.name, movedScene.name);
  assert.deepEqual(doc.assetRefs, ['harbor-image']);
  assert.equal(h.runtime.getDocBySourcePath(row.sourcePath), null);
  assert.equal(h.runtime.getDocBySourcePath(movedScene.sourcePath), doc);
  assert.equal(h.runtime.getDocBySourcePath(h.old.sourcePath), null);
  assert.equal(h.runtime.getDocByPath(h.old.path), null);
  assert.equal(h.runtime.getDocBySourcePath(h.doc.sourcePath), h.doc);
  assert.equal(h.state.activeEditSource, movedScene.sourcePath);
  assert.equal(h.state.activeEditSourceVersion, '2');
  assert.equal(h.runtime.getCurrentEditContent(), sceneText);
  assert.equal(h.state.editHasUnsavedChanges, false);
  h.source.value = h.source.value.replace('港口', '新港口');
  assert.equal(h.runtime.refreshEditSessionDirtyState(), true);
  assert.equal(h.runtime.getCurrentEditContent(), sceneText.replace('港口', '新港口'));
  assert.equal(h.writes.length, 0);
});

test('an external edit while the scene registration is in transit invalidates the jump', async () => {
  let file = sceneText;
  const h = await moveHarness({ read: () => file });
  const docs = h.state.docs, started = deferred(), reply = deferred();
  const pending = h.open(() => { started.resolve(); return reply.promise; });
  await Promise.race([started.promise, pending]);
  file = sceneText.replace('港口', '夜港');
  reply.resolve(movedScene);
  assert.equal(await pending, false);
  assert.deepEqual(h.reads.map(read => read.pathValue), [movedScene.sourcePath]);
  h.retained(docs, 'external edit');
  assert.equal(h.runtime.getDocBySourcePath(movedScene.sourcePath), null);
});

for (const phase of ['registration', 'source read']) for (const reason of ['interaction', 'dirty draft', 'retired review', 'new registration']) {
  test('a late scene ' + phase + ' cannot take over after ' + reason, async () => {
    const started = deferred(), reply = deferred();
    const wait = signal => { started.resolve(signal); return reply.promise; };
    const registering = phase === 'registration';
    const h = await moveHarness({ read: ({ signal }) => registering ? sceneText : wait(signal) });
    let current = true;
    const pending = h.open(registering ? wait : () => movedScene, () => current);
    const signal = await Promise.race([started.promise, pending]);
    assert.equal(signal.aborted, false);
    const other = { ...movedScene, id: 'another', path: movedScene.sourcePath };
    if (reason === 'interaction') {
      h.runtime.markSourceInteraction();
      assert.equal(signal.aborted, true);
    } else if (reason === 'dirty draft') {
      h.source.value += '未保存';
      h.runtime.refreshEditSessionDirtyState();
    } else if (reason === 'retired review') current = false;
    else {
      h.state.docs.push(other);
      h.runtime.rebuildDocPathCaches();
    }
    h.source.setSelectionRange(0, 2);
    const docs = h.state.docs;
    reply.resolve(registering ? movedScene : sceneText);
    assert.equal(await pending, false);
    assert.equal(h.reads.length, registering ? 0 : 1);
    h.retained(docs, reason, reason === 'dirty draft');
    assert.equal(h.runtime.getDocBySourcePath(movedScene.sourcePath), reason === 'new registration' ? other : null);
    assert.deepEqual([h.source.selectionStart, h.source.selectionEnd], [0, 2]);
  });
}

test('stale scene bytes, a different registration or an ambiguous index leave the active editor intact', async () => {
  const invalidRows = ['missing', 'wrong id', 'wrong path'];
  for (const reason of [...invalidRows, 'stale', 'duplicate id', 'catalog path', 'occupied source', 'changed id']) {
    const h = await moveHarness({ read: () => reason === 'stale' ? sceneText.replaceAll('\r\n', '\n') : sceneText });
    if (reason === 'duplicate id') h.state.docs.push({ ...h.old, path: 'duplicate', sourcePath: 'documents/duplicate.json' });
    if (reason === 'catalog path') h.state.docs.push({ ...h.doc, path: movedScene.sourcePath, sourcePath: 'documents/other.md' });
    if (reason === 'occupied source') h.state.docs.push({ ...movedScene, id: 'another', path: 'occupied' });
    if (reason === 'changed id') h.state.docs.push({ ...movedScene, path: movedScene.sourcePath });
    h.runtime.rebuildDocPathCaches();
    const docs = h.state.docs;
    let lookups = 0;
    const pending = h.open(() => {
      lookups++;
      if (reason === 'missing') return null;
      if (reason === 'wrong id') return { ...movedScene, id: 'another' };
      if (reason === 'wrong path') return h.old;
      return movedScene;
    });
    if (reason === 'changed id') h.runtime.getDocBySourcePath(movedScene.sourcePath).id = 'another';
    assert.equal(await pending, false, reason);
    assert.equal(lookups, ['occupied source', 'changed id'].includes(reason) ? 0 : 1, reason);
    if (invalidRows.includes(reason) || reason === 'occupied source') assert.equal(h.reads.length, 0, reason);
    h.retained(docs, reason);
  }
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
