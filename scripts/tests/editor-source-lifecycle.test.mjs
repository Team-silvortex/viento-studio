import test from 'node:test';
import assert from 'node:assert/strict';
import { API_ERRORS } from '../../engine/document-contract.mjs';
import { cacheEditorSource, editorSourcePreview, forgetEditorSource, readSourceReply } from '../../engine/editor-source-cache.mjs';
import { createDocumentSession } from '../../engine/editor-session.mjs';
import { deferred, editorHarness, Element } from './editor-harness.mjs';

test('source cache keeps exact replies separate from display fallbacks and normalizes only the revision', () => {
  const sourcePath = 'documents/story.md', row = { sourcePath, content: 'index', lastModified: '8' };
  const payload = { path: 'docs-standard/' + sourcePath, content: '', version: 0 };
  const reply = readSourceReply(payload, sourcePath);
  payload.content = 'changed';
  cacheEditorSource(row, reply);
  assert.equal(editorSourcePreview(row), '');
  assert.equal(row._sourceVersion, '0');
  assert.equal(row._sourceRenderedText, undefined);
  assert.equal(readSourceReply({ ...payload, ok: false }, sourcePath), null);
  assert.equal(readSourceReply({ ...payload, path: 5 }, sourcePath), null);
  assert.equal(readSourceReply({ ...payload, version: 'bad', lastModified: '7' }, sourcePath).version, '');
  forgetEditorSource(row);
  assert.deepEqual(row, { sourcePath, content: 'index', lastModified: '8' });
  assert.equal(editorSourcePreview(row), 'index');
});

function conflict() {
  throw Object.assign(new Error('conflict'), {
    status: 409, payload: { errorCode: API_ERRORS.conflict, currentVersion: '3' },
  });
}

async function replaceRow(h) {
  const row = { ...h.doc };
  h.runtime.loadDocIndexPayload = async () => ({ payload: { workspace: { ...h.state.workspace }, docs: [row] } });
  assert.equal(await h.runtime.loadData({ throwOnError: true }), true);
  assert.equal(h.runtime.getActiveDoc(), row);
  return row;
}

test('replacing a catalog row releases Edit even if the old source transport ignores abort', async () => {
  const reads = [];
  const h = await editorHarness({
    readDocSource({ signal }) {
      const pending = deferred();
      reads.push({ ...pending, signal });
      return pending.promise;
    },
  });
  h.state.workspace = { id: 'same-project' };
  const first = h.runtime.enterEditMode();
  const row = await replaceRow(h);
  assert.equal(reads[0].signal.aborted, true);
  assert.equal(h.state.isLoadingSource, false);
  assert.equal(h.element('docEditBtn').disabled, false);
  const second = h.runtime.enterEditMode();
  assert.equal(reads.length, 2);
  reads[0].resolve({ content: 'obsolete', version: '2' });
  await first;
  assert.equal(h.state.isLoadingSource, true);
  assert.equal(h.element('docEditBtn').disabled, true);
  assert.equal(reads[1].signal.aborted, false);
  assert.equal(row._sourceVersion, '1');
  reads[1].resolve({ content: 'current', version: '3' });
  await second;
  assert.equal(h.source.value, 'current');
  assert.equal(h.state.activeEditSourceVersion, '3');
  assert.equal(h.state.isLoadingSource, false);
});

test('opening installs the verified baseline before a single focus and retains edits from focus', async () => {
  const content = '\uFEFF# Current\r\n', drafts = [], focused = [];
  const h = await editorHarness({
    readDocSource: async () => ({ content, version: '2' }),
    createDocumentSession(options) {
      const session = createDocumentSession(options);
      session.observe(draft => { if (draft) drafts.push(draft); });
      return session;
    },
  });
  h.runtime.updateEditorForDoc(h.doc);
  h.source.focus = () => {
    focused.push(h.runtime.getCurrentEditContent());
    h.source.value += 'typed';
    h.runtime.refreshEditSessionDirtyState();
  };
  await h.runtime.enterEditMode();
  assert.deepEqual(focused, [content]);
  assert.deepEqual(drafts.map(draft => draft.content), [content + 'typed']);
  assert.equal(drafts[0].baselineContent, content);
  assert.equal(drafts[0].expectedVersion, '2');
  assert.equal(h.runtime.getCurrentEditContent(), content + 'typed');
  assert.equal(h.state.editHasUnsavedChanges, true);
});

test('a versionless source read cannot borrow a numeric catalog timestamp to save', async () => {
  const writes = [];
  const h = await editorHarness({
    readDocSource: async () => ({ content: 'unversioned' }),
    writeDoc: async request => { writes.push(request); return { version: '8' }; },
  });
  h.doc.lastModified = '7';
  await h.runtime.enterEditMode();
  assert.notEqual(h.state.activeEditSourceVersion, '7');
  h.source.value = 'edited';
  await h.runtime.saveCurrentDoc();
  assert.deepEqual(writes, []);
});

test('first conflict reload retires the old heading in Edit and uses the accepted revision on the next save', async () => {
  const latest = '\uFEFF# Latest\r\n', writes = [];
  const h = await editorHarness({
    readDocSource: async () => ({ content: latest, version: '3' }),
    writeDoc: async request => {
      writes.push(request.expectedVersion);
      return writes.length === 1 ? conflict() : { version: '4' };
    },
  });
  delete h.doc.blocks;
  h.doc.content = 'old catalog body';
  h.doc.title = '旧标题';
  h.runtime.selectDoc(h.doc.path);
  assert.equal(h.element('docTitle').textContent, '旧标题');
  h.runtime.openSaveConflictDialog = async () => '1';
  h.runtime.rebuildIndexForDoc = async () => true;
  h.begin();
  h.source.value = 'draft';
  await h.runtime.saveCurrentDoc();
  assert.deepEqual(writes, ['1']);
  assert.equal(h.state.activeEditSourceVersion, '3');
  assert.equal(h.state.editHasUnsavedChanges, false);
  assert.equal(h.runtime.getCurrentEditContent(), latest);
  assert.equal(h.element('docTitle').textContent, '编辑检查.md');
  assert.equal(h.element('docContent').textContent, latest);
  h.runtime.exitEditMode();
  assert.equal(h.element('docContent').textContent, latest);
  await h.runtime.enterEditMode();
  h.source.value += 'updated';
  await h.runtime.saveCurrentDoc();
  assert.deepEqual(writes, ['1', '3']);
});

test('a confirmed reread after an unconfirmed save supersedes the old reading text and cards', async () => {
  let disk = '旧正文', revision = '1';
  const h = await editorHarness({
    readDocSource: async () => ({ content: disk, version: revision }),
    writeDoc: async ({ content }) => { disk = content; revision = '2'; return {}; },
    renderStructuredBlocks: () => Object.assign(new Element('p'), { textContent: '旧正文' }),
  });
  forgetEditorSource(h.doc);
  await h.runtime.enterEditMode();
  h.source.value = '新正文'; h.runtime.handleSourceInput();
  await h.runtime.saveCurrentDoc();
  assert.equal(h.element('docEditDirtyIndicator').textContent, '保存结果待核对');
  h.source.value = '旧正文'; h.runtime.handleSourceInput();
  h.runtime.exitEditMode();
  assert.equal(h.element('docContent').querySelector('p').textContent, '旧正文');
  await h.runtime.enterEditMode();
  assert.equal(h.source.value, '新正文');
  h.runtime.exitEditMode();
  assert.equal(h.element('docContent').textContent, '新正文');
  assert.equal(h.element('docContent').querySelector('p'), null);
  disk = '';
  await h.runtime.enterEditMode();
  h.runtime.exitEditMode();
  assert.equal(h.element('docContent').textContent, '');
  assert.equal(h.element('docContent').style.display, 'none');
});

test('top-level Browse and Return to reading both show the revision just read in Edit', async () => {
  for (const exit of ['browse', 'return']) for (const external of ['外部新稿', '']) {
    let disk = '旧正文', version = '1';
    const h = await editorHarness({
      readDocSource: async () => ({ content: disk, version }),
      renderStructuredBlocks: () => Object.assign(new Element('p'), { textContent: '旧正文' }),
    });
    forgetEditorSource(h.doc);
    h.doc.title = '旧标题';
    h.runtime.selectDoc(h.doc.path);
    await h.runtime.editorSource.preview(h.doc);
    assert.equal(h.element('docTitle').textContent, '旧标题');
    disk = external; version = '2';
    await h.runtime.enterEditMode();
    assert.equal(h.source.value, external);
    assert.equal(h.element('docTitle').textContent, '编辑检查.md');
    if (exit === 'browse') h.runtime.setMode('browse');
    else h.runtime.exitEditMode();
    const body = h.element('docContent');
    assert.equal(body.hidden, false);
    assert.equal(body.textContent, external, exit);
    assert.equal(body.querySelector('p'), null);
    assert.equal(h.doc._sourceVersion, '2');
    if (!external) assert.equal(body.style.display, 'none');
  }
});

test('ordinary preview, Edit and a cancelled conflict keep the structured display', async () => {
  const h = await editorHarness({
    readDocSource: async () => ({ content: '# Heading', version: '1' }),
    renderStructuredBlocks: () => Object.assign(new Element('h1'), { textContent: 'Heading' }),
    writeDoc: conflict,
  });
  forgetEditorSource(h.doc);
  await h.runtime.editorSource.preview(h.doc);
  assert.equal(h.doc._sourceRenderedText, undefined);
  await h.runtime.enterEditMode();
  h.runtime.openSaveConflictDialog = async () => 'cancel';
  h.source.value = 'unsaved';
  await h.runtime.saveCurrentDoc();
  assert.equal(h.runtime.captureEditorDraft().content, 'unsaved');
  assert.equal(h.doc._sourceRenderedText, undefined);
  h.runtime.exitEditMode({ skipUnsavedConfirm: true });
  assert.equal(h.element('docContent').querySelector('h1').textContent, 'Heading');
});

test('a conflict reload replaces a prior saved display after the catalog rebuild failed', async () => {
  const writes = [];
  const h = await editorHarness({
    writeDoc: async request => {
      writes.push(request.expectedVersion);
      return writes.length === 1 ? { version: '2' } : conflict();
    },
    readDocSource: async () => ({ content: 'latest on disk', version: '3' }),
  });
  h.runtime.rebuildIndexForDoc = async () => { throw new Error('catalog offline'); };
  h.runtime.logRuntimeErrorOrMessage = (_label, error) => error.message;
  h.runtime.openSaveConflictDialog = async () => '1';
  h.begin();
  h.source.value = 'first save';
  await h.runtime.saveCurrentDoc();
  assert.equal(h.element('docContent').textContent, 'first save');
  h.source.value = 'second draft';
  await h.runtime.saveCurrentDoc();
  assert.deepEqual(writes, ['1', '2']);
  assert.equal(h.state.activeEditSourceVersion, '3');
  assert.equal(h.element('docContent').textContent, 'latest on disk');
  h.runtime.exitEditMode();
  assert.equal(h.state.isEditing, false);
  assert.equal(h.source.value, 'latest on disk');
  assert.equal(h.element('docContent').textContent, 'latest on disk');
});

test('a pending conflict reload cannot replace the draft after a same-path catalog refresh', async () => {
  const started = deferred(), late = deferred();
  const h = await editorHarness({
    writeDoc: conflict,
    readDocSource({ signal }) { started.resolve(signal); return late.promise; },
  });
  h.runtime.openSaveConflictDialog = async () => '1';
  h.state.workspace = { id: 'same-project' };
  h.begin();
  h.source.value = 'working draft';
  h.runtime.refreshEditSessionDirtyState();
  const draft = h.runtime.captureEditorDraft();
  const saving = h.runtime.saveCurrentDoc();
  const signal = await started.promise;
  const status = h.element('docEditStatus');
  assert.match(status.textContent, /正在保存/);
  const row = await replaceRow(h);
  assert.equal(signal.aborted, true);
  // Waiting on the abandoned read must not keep the save coordinator locked.
  await new Promise(setImmediate);
  assert.equal(h.state.isSaving, false);
  await saving;
  late.resolve({ content: 'obsolete', version: '3' });
  await new Promise(setImmediate);
  assert.deepEqual(h.runtime.captureEditorDraft(), draft);
  assert.equal(row._sourceCachedText, draft.baselineContent);
  assert.equal(row._sourceVersion, draft.expectedVersion);
  assert.equal(status.textContent, '');
  assert.match(h.element('docEditDirtyIndicator').textContent, /文件已在外部更改/);
  h.source.value += '继续写'; h.runtime.handleSourceInput();
  assert.equal(status.textContent, '');
});

test('conflict reload cannot rebase a newer draft on the same row', async () => {
  const started = deferred(), reply = deferred();
  const h = await editorHarness({
    writeDoc: conflict,
    readDocSource() { started.resolve(); return reply.promise; },
  });
  h.runtime.openSaveConflictDialog = async () => '1';
  h.begin();
  h.source.value = 'first draft';
  const saving = h.runtime.saveCurrentDoc();
  await started.promise;
  h.source.value = 'newer draft';
  h.runtime.refreshEditSessionDirtyState();
  h.runtime.setEditorStatus('请核对当前草稿');
  reply.resolve({ content: 'newer file', version: '3' });
  await saving;
  assert.equal(h.source.value, 'newer draft');
  assert.equal(h.state.editHasUnsavedChanges, true);
  assert.equal(h.state.activeEditSourceVersion, '1');
  assert.equal(h.doc._sourceVersion, '1');
  assert.equal(h.doc._sourceCachedText, '原文\n');
  assert.equal(h.element('docEditStatus').textContent, '请核对当前草稿');
});

test('an unexpected source path is rejected without caching or opening the wrong bytes', async () => {
  const h = await editorHarness({
    readDocSource: async () => ({ path: 'design-data/another.md', content: 'other source', version: '9' }),
  });
  h.runtime.logRuntimeErrorOrMessage = (_label, error) => String(error);
  h.runtime.updateEditorForDoc(h.doc);
  await h.runtime.enterEditMode();
  assert.equal(h.state.isEditing, false);
  assert.equal(h.state.isLoadingSource, false);
  assert.equal(h.doc._sourceVersion, '1');
  assert.equal(h.source.value, '原文\n');
  assert.ok(h.element('docEditStatus').textContent);
});
