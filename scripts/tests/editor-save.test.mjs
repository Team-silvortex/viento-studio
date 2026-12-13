import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareEditorSave, dispatchEditorSave } from '../../engine/editor-save.mjs';
import { API_ERRORS } from '../../engine/document-contract.mjs';
import { editorBaseline } from '../../engine/editor-session.mjs';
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

test('a force decision preserves the original request, and even a second conflict ends the command', async () => {
  const writes = [];
  let reviews = 0;
  const result = await dispatchEditorSave(prepareEditorSave(draft, path), {
    isCurrent: () => true, resolveConflict: () => { reviews++; return 'force'; },
    write: async request => { writes.push(request); throw conflict(); },
  });
  assert.equal(result.kind, 'failed');
  assert.equal(reviews, 1);
  assert.deepEqual(writes, [false, true].map(force => ({ pathValue: path, content, expectedVersion: '1', force })));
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
