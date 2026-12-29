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
