import test from 'node:test';
import assert from 'node:assert/strict';
import { deferred, editorHarness, Element } from './editor-harness.mjs';

const original = '\uFEFF# 原文\r\n\r\n保留格式。  \r\n';
const edited = original.replace('保留格式。', '保存后的正文。');

async function indexHarness() {
  const files = new Map(), writes = [], errors = [];
  let index = [], workspace = { name: '原项目' }, pendingWrite = null;
  const h = await editorHarness({
    readDocSource: async ({ pathValue }) => ({ ...files.get(pathValue.replace(/^docs-standard\//, '')) }),
    writeDoc: async (payload) => {
      writes.push(payload);
      if (pendingWrite) await pendingWrite.promise;
      files.set(payload.pathValue.replace(/^docs-standard\//, ''), { content: payload.content, version: '2' });
      return { version: '2' };
    },
    rebuildDocIndex: async () => ({}),
    loadDocIndexPayload: async () => ({ payload: { docs: structuredClone(index), workspace } }),
  });
  files.set(h.doc.sourcePath, { content: original, version: '1' });
  h.state.workspace = workspace;
  // Keep the production index replacement, selection, editor and save paths.
  h.runtime.formatTime = () => '';
  h.runtime.logRuntimeErrorOrMessage = (_label, error) => { errors.push(error); return error.message; };
  return { ...h, files, writes, errors,
    setIndex(docs, nextWorkspace = workspace) { index = docs; workspace = nextWorkspace; },
    pauseWrite() { pendingWrite = deferred(); return pendingWrite; },
  };
}

function catalogEntry(sourcePath, path = 'rule/重建后的条目') {
  return { path, source: { path: `docs-standard/${sourcePath}` }, category: 'rule', content: '仅供展示的索引摘要', lastModified: '2026-09-23T04:00:00Z' };
}

for (const firstText of ['甲新正文', '']) {
  test('a partial rebuild of B cannot restore an outdated catalog entry for A after saving ' + JSON.stringify(firstText), async () => {
    const h = await indexHarness(), work = { id: 'journal' };
    const a = 'design-data/design-rules/甲.md', b = 'design-data/design-rules/乙.md';
    const first = { ...catalogEntry(a, 'rule/甲'), id: 'A', content: '甲原文' };
    const next = { ...catalogEntry(b, 'rule/乙'), id: 'B', content: '乙原文' };
    const body = () => h.element('docContent').textContent;
    const flush = () => new Promise(setImmediate);
    h.files.set(a, { content: first.content, version: '1' });
    h.files.set(b, { content: next.content, version: '1' });
    h.setIndex([first, next], work);
    await h.runtime.loadData(first.path);
    await flush();
    const filters = [];
    h.runtime.rebuildDocIndex = async ({ sourceFilter }) => {
      filters.push(sourceFilter);
      if (filters.length === 1) throw new Error('first preview failed');
    };
    await h.runtime.enterEditMode();
    h.source.value = firstText; h.runtime.handleSourceInput();
    await h.runtime.saveCurrentDoc();
    h.runtime.exitEditMode();
    assert.equal(body(), firstText);
    h.runtime.selectDoc(next.path);
    await h.runtime.enterEditMode();
    h.source.value = '乙新正文'; h.runtime.handleSourceInput();
    h.setIndex([{ ...first, path: 'rule/甲改名' }, { ...next, content: h.source.value }]);
    await h.runtime.saveCurrentDoc();
    h.runtime.exitEditMode();
    assert.deepEqual(filters, [a, b]);
    h.runtime.selectDoc('rule/甲改名');
    await flush();
    assert.equal(h.source.value, firstText);
    assert.equal(body(), firstText);
    await h.runtime.enterEditMode();
    h.source.value += '未保存'; h.runtime.handleSourceInput();
    h.runtime.exitEditMode({ skipUnsavedConfirm: true });
    assert.equal(body(), firstText);
    assert.equal(h.files.get(a).content, firstText);
    assert.equal(h.writes.length, 2);

    // A carried display must not be mistaken for a new source read.
    h.files.set(a, { content: '外部重写', version: '3' });
    await h.runtime.loadData('rule/甲改名');
    await flush();
    assert.equal(body(), '外部重写');
    assert.equal(h.runtime.getActiveDoc()._sourceVersion, '3');
    h.setIndex([{ ...first, content: '外部重写' }, next]);
    await h.runtime.rebuildIndexForDoc(h.runtime.getActiveDoc());
    assert.equal(h.runtime.getActiveDoc()._sourceRenderedText, undefined);
    assert.equal(body(), '外部重写');
    assert.equal(h.writes.length, 2);
  });
}

for (const [reason, change, workspace] of [
  ['switched project', {}, { id: 'other' }],
  ['unidentified project', {}, {}],
  ['replaced registration', { id: 'replacement' }],
  ['changed category', { category: 'note' }],
  ['different content', { content: '新目录正文' }],
  ['changed index timestamp', { lastModified: '2026-12-29T00:00:00Z' }],
]) {
  test('a partial rebuild cannot transfer a prior display to a ' + reason, async () => {
    const h = await indexHarness(), path = h.doc.sourcePath;
    const row = { ...catalogEntry(path), id: 'entry' };
    h.setIndex([row], { id: 'journal' });
    await h.runtime.loadData();
    await h.runtime.enterEditMode();
    h.runtime.rebuildDocIndex = async () => { throw new Error('editor preview failed'); };
    h.source.value = '上一份正文';
    await h.runtime.saveCurrentDoc();
    h.runtime.exitEditMode();
    assert.equal(h.element('docContent').textContent, '上一份正文');
    h.setIndex([{ ...row, ...change }], workspace);
    h.files.set(path, { content: '新文件', version: '3' });
    await h.runtime.loadData();
    await new Promise(setImmediate);
    assert.equal(h.runtime.getActiveDoc()._sourceRenderedText, undefined);
    assert.notEqual(h.element('docContent').textContent, '上一份正文');
    assert.equal(h.writes.length, 1);
  });
}

for (const mode of ['source', 'blocks']) {
  test(`index refresh: a new ${mode} draft retires the last successful notice without hiding later diagnostics`, async () => {
    const h = await indexHarness();
    h.setIndex([catalogEntry(h.doc.sourcePath)]);
    await h.runtime.enterEditMode();
    if (mode === 'blocks') h.runtime.setEditInputMode(mode);
    const input = mode === 'blocks' ? h.element('docBlockEditor').querySelectorAll('textarea')[1] : h.source;
    const before = input.value;
    input.value = before.replace('保留格式。', '保存后的正文。');
    await h.runtime.saveCurrentDoc();
    const status = h.element('docEditStatus');
    assert.match(status.textContent, /重建完成/);
    h.runtime.updateEditUnsavedUi();
    assert.match(status.textContent, /重建完成/);
    input.value = before;
    assert.equal(h.runtime.refreshEditSessionDirtyState(), true);
    assert.equal(status.textContent, '');
    assert.equal(status.className, 'doc-edit-status');
    assert.equal(h.files.get(h.doc.sourcePath).content, edited);
    h.runtime.setEditorStatus('无法确认这次保存的结果');
    input.value += '继续写';
    h.runtime.refreshEditSessionDirtyState();
    assert.equal(status.textContent, '无法确认这次保存的结果');
    assert.equal(h.writes.length, 1);
  });
}

test('index refresh: a newer status survives completion of an earlier refresh', async () => {
  const h = await indexHarness();
  await h.runtime.enterEditMode();
  const gate = deferred();
  h.runtime.rebuildDocIndex = () => gate.promise;
  h.setIndex([catalogEntry(h.doc.sourcePath)]);
  const refresh = h.runtime.rebuildIndexForDoc(h.doc);
  assert.match(h.element('docEditStatus').textContent, /重建索引中/);
  h.runtime.setEditorStatus('请先核对当前文档');
  gate.resolve();
  assert.equal(await refresh, true);
  assert.equal(h.element('docEditStatus').textContent, '请先核对当前文档');
  assert.equal(h.state.isRebuilding, false);
});

test('index refresh: reusing a catalog ID for another source cannot redirect a dirty draft or its save', async () => {
  const h = await indexHarness();
  const otherPath = 'design-data/design-rules/另一份.md';
  h.files.set(otherPath, { content: original, version: '1' });
  await h.runtime.enterEditMode();
  h.source.value = edited;
  h.runtime.refreshEditSessionDirtyState();
  const documents = h.state.docs, workspace = h.state.workspace;
  h.setIndex([catalogEntry(otherPath, h.doc.path)], { name: '不应应用的新配置' });
  await h.runtime.loadData();
  assert.equal(h.element('docLoadRetryBtn').hidden, false);
  assert.match(h.element('status').textContent, /正在编辑/);
  h.setIndex([catalogEntry(h.doc.sourcePath)]);
  await h.runtime.saveCurrentDoc();
  assert.equal(h.writes[0].pathValue, h.doc.sourcePath);
  assert.equal(h.writes[0].expectedVersion, '1');
  assert.equal(h.files.get(otherPath).content, original);
  assert.equal(h.files.get(h.doc.sourcePath).content, edited);
  // Repeat with a dirty editor to check rejection is atomic for data/config.
  h.source.value += '还没有保存'; h.runtime.refreshEditSessionDirtyState();
  const currentDocuments = h.state.docs, currentWorkspace = h.state.workspace;
  h.setIndex([catalogEntry(otherPath, h.state.activePath)], { name: '不能替换' });
  await h.runtime.loadData();
  assert.equal(h.state.docs, currentDocuments);
  assert.equal(h.state.workspace, currentWorkspace);
  assert.equal(h.state.editHasUnsavedChanges, true);
  assert.ok(documents.includes(h.doc));
  assert.equal(workspace.name, '原项目');
});

for (const missing of ['empty', 'unrelated']) {
  test(`index refresh: a ${missing} rebuild result retains the successfully saved document and allows retry`, async () => {
    const h = await indexHarness();
    await h.runtime.enterEditMode(); h.source.value = edited;
    const documents = h.state.docs, workspace = h.state.workspace;
    h.setIndex(missing === 'empty' ? [] : [catalogEntry('design-data/design-rules/另一份.md')], { name: '不完整目录' });
    await h.runtime.saveCurrentDoc();
    assert.equal(h.files.get(h.doc.sourcePath).content, edited);
    assert.equal(h.state.docs, documents);
    assert.equal(h.state.workspace, workspace);
    assert.equal(h.state.activePath, h.doc.path);
    assert.equal(h.state.isEditing, true);
    assert.equal(h.state.isSaving, false);
    assert.equal(h.state.isRebuilding, false);
    assert.equal(h.state.editHasUnsavedChanges, false);
    assert.equal(h.state.activeEditSourceVersion, '2');
    assert.equal(h.runtime.getCurrentEditContent(), edited);
    assert.match(h.element('docEditStatus').textContent, /失败.*正在编辑/);
    h.setIndex([catalogEntry(h.doc.sourcePath)]);
    await h.runtime.rebuildIndexForDoc(h.doc);
    assert.equal(h.state.activePath, 'rule/重建后的条目');
    assert.match(h.element('docEditStatus').textContent, /重建完成/);
    assert.equal(h.writes.length, 1, 'retrying the index must not resubmit the saved file');
  });
}

test('manual preview refuses a reused catalog path and can retry by file without entering Edit', async () => {
  const h = await indexHarness(), path = h.doc.sourcePath;
  const previous = catalogEntry(path, 'rule/灯');
  h.setIndex([previous]);
  await h.runtime.loadData(previous.path);
  const shown = h.runtime.getActiveDoc();
  const other = catalogEntry('design-data/design-rules/另一份.md', previous.path);
  h.setIndex([other]);
  assert.equal(await h.runtime.rebuildIndexForDoc(shown), false);
  assert.equal(h.runtime.getActiveDoc(), shown);
  assert.match(h.element('docEditStatus').textContent, /找不到原文对应的条目/);
  const renamed = catalogEntry(path, 'rule/灯下');
  h.setIndex([other, renamed]);
  assert.equal(await h.runtime.rebuildIndexForDoc(shown), true);
  assert.equal(h.state.activePath, renamed.path);
  assert.equal(h.state.isEditing, false);
  assert.equal(h.runtime.getActiveDoc().sourcePath, previous.source.path);
  assert.match(h.element('docEditStatus').textContent, /重建完成/);
  assert.deepEqual(h.writes, []);
});

for (const overlapping of [false, true]) {
  test(`index refresh: saved source bytes survive reindexing and editor exit (overlapping refresh: ${overlapping})`, async () => {
    const h = await indexHarness();
    await h.runtime.enterEditMode(); h.source.value = edited;
    h.setIndex([catalogEntry(h.doc.sourcePath)]);
    const pending = overlapping ? h.pauseWrite() : null;
    const saving = h.runtime.saveCurrentDoc();
    if (pending) {
      await h.runtime.loadData();
      assert.equal(h.runtime.getCurrentEditContent(), edited);
      pending.resolve();
    }
    await saving;
    assert.equal(h.state.activePath, 'rule/重建后的条目');
    assert.equal(h.state.activeEditSourceVersion, '2');
    h.runtime.exitEditMode();
    const current = h.runtime.getActiveDoc();
    assert.equal(current._sourceCachedText, edited);
    assert.equal(current._sourceVersion, '2');
    assert.equal(h.source.value, edited.replaceAll('\r\n', '\n'));
    await h.runtime.enterEditMode();
    assert.equal(h.runtime.getCurrentEditContent(), edited);
    assert.equal(h.state.editHasUnsavedChanges, false);
    assert.deepEqual(h.errors, []);
  });
}

test('a confirmed creation publishes its row, cards and count even when the index is offline', async () => {
  const writes = [], reads = [];
  const h = await editorHarness({
    writeDoc: async request => { writes.push(request); return { version: '2' }; },
    readDocSource: async request => { reads.push(request); throw new Error('unexpected read'); },
    rebuildDocIndex: async () => { throw new Error('offline'); },
    getDocumentCards: doc => [Object.assign(new Element(), { textContent: 'card for ' + doc.name })],
    createDocButton: doc => Object.assign(new Element(), { textContent: doc.name }),
  });
  h.runtime.logRuntimeErrorOrMessage = (_label, error) => error.message;
  h.doc.name = 'before.md';
  h.runtime.directory.render(h.doc.path);
  h.runtime.documentView.show(h.doc);
  assert.equal(h.element('sectionCards').textContent, 'card for before.md');
  const sourcePath = 'design-data/design-rules/after.md';
  await h.runtime.enterCreateMode();
  h.element('docCreatePathInput').value = sourcePath;
  h.runtime.replaceMediaDraftSource(edited);
  await h.runtime.saveCurrentDoc();
  assert.match(h.element('docEditStatus').textContent, /offline/);
  assert.equal(h.state.editHasUnsavedChanges, false);
  h.runtime.exitEditMode();
  assert.equal(h.element('docTitle').textContent, 'after.md');
  assert.equal(h.element('sectionCards').textContent, 'card for after.md');
  assert.equal(h.element('docContent').textContent, edited);
  assert.match(h.element('docList').textContent, /before\.md/);
  assert.match(h.element('docList').textContent, /after\.md/);
  assert.match(h.element('status').textContent, /2/);
  assert.equal(writes.length, 1);
  assert.equal(reads.length, 0);
});

test('index refresh: a new file keeps its saved source and version when assigned its first catalog ID', async () => {
  const h = await indexHarness();
  const sourcePath = 'design-data/design-rules/首次建立.md';
  h.setIndex([catalogEntry(sourcePath)]);
  await h.runtime.enterCreateMode();
  h.element('docCreatePathInput').value = sourcePath;
  h.runtime.replaceMediaDraftSource(edited);
  await h.runtime.saveCurrentDoc();
  assert.equal(h.writes[0].isCreate, true);
  assert.equal(h.state.activePath, 'rule/重建后的条目');
  assert.equal(h.state.isCreating, false);
  h.runtime.exitEditMode();
  assert.equal(h.runtime.getActiveDoc()._sourceCachedText, edited);
  assert.equal(h.runtime.getActiveDoc()._sourceVersion, '2');
  assert.equal(h.source.value, edited.replaceAll('\r\n', '\n'));
  assert.deepEqual(h.errors, []);
});

test('the initial save preserves the source line map for a later undo and explicit save', async () => {
  const h = await indexHarness(), sourcePath = 'design-data/design-rules/日记.md';
  const body = '\uFEFF甲\n乙\r\n丙\r';
  h.setIndex([catalogEntry(sourcePath)]);
  await h.runtime.enterCreateMode();
  h.element('docCreatePathInput').value = sourcePath;
  h.runtime.setSourceEditorContent(body);
  const visible = h.source.value;
  h.source.value = visible.replace('乙', '晴');
  h.runtime.handleSourceInput();
  await h.runtime.saveCurrentDoc();
  assert.equal(h.writes.length, 1);
  assert.equal(h.writes[0].isCreate, true);
  assert.equal(h.state.editHasUnsavedChanges, false);
  h.source.value = visible;
  h.runtime.handleSourceInput();
  assert.equal(h.state.editHasUnsavedChanges, true);
  assert.equal(h.runtime.getCurrentEditContent(), body);
  assert.equal(h.writes.length, 1);
  await h.runtime.saveCurrentDoc();
  assert.equal(h.writes.length, 2);
  assert.equal(h.writes[1].expectedVersion, '2');
  assert.equal(h.files.get(sourcePath).content, body);
  assert.deepEqual(h.errors, []);
});

for (const mode of ['source', 'blocks']) {
  test(`index refresh: remapping a ${mode} draft preserves its dirty state and restores only the read baseline on discard`, async () => {
    const h = await indexHarness();
    await h.runtime.enterEditMode();
    if (mode === 'blocks') h.runtime.setEditInputMode('blocks');
    const input = mode === 'blocks' ? h.element('docBlockEditor').querySelectorAll('textarea')[1] : h.source;
    input.value += '未保存的草稿';
    h.runtime.refreshEditSessionDirtyState();
    const draft = h.runtime.getCurrentEditContent();
    h.setIndex([catalogEntry(h.doc.sourcePath)]);
    await h.runtime.loadData();
    assert.equal(h.state.activeEditPath, 'rule/重建后的条目');
    assert.equal(h.state.editInputMode, mode);
    assert.equal(h.state.editHasUnsavedChanges, true);
    assert.equal(h.state.activeEditSourceVersion, '1');
    assert.equal(h.runtime.getCurrentEditContent(), draft);
    h.runtime.window.confirm = () => true;
    h.runtime.exitEditMode();
    assert.equal(h.source.value, original.replaceAll('\r\n', '\n'));
    assert.equal(h.runtime.getActiveDoc()._sourceCachedText, original);
    assert.equal(h.files.get(h.doc.sourcePath).content, original);
    assert.deepEqual(h.writes, []);
    assert.deepEqual(h.errors, []);
  });
}

test('an identified draft can save again after the original workspace index returns', async () => {
  const h = await indexHarness();
  h.state.workspace = { id: 'original' };
  await h.runtime.enterEditMode();
  h.source.value = edited;
  h.runtime.refreshEditSessionDirtyState();
  const sameFile = [catalogEntry(h.doc.sourcePath)];
  h.setIndex(sameFile, { id: 'other' });
  await h.runtime.loadData();
  await h.runtime.saveCurrentDoc();
  assert.equal(h.writes.length, 0);
  assert.equal(h.state.editHasUnsavedChanges, true);
  h.setIndex(sameFile, { id: 'original' });
  await h.runtime.retryLoadData();
  await h.runtime.saveCurrentDoc();
  assert.equal(h.writes.length, 1);
  assert.equal(h.writes[0].content, edited);
  assert.equal(h.state.activeEditSourceVersion, '2');
  assert.equal(h.state.editHasUnsavedChanges, false);
});

test('a lost receipt stays visible through a catalogue alias for the same document', async () => {
  const h = await indexHarness(), path = h.doc.sourcePath;
  await h.runtime.enterEditMode();
  h.source.value = edited;
  h.runtime.writeDoc = async () => ({});
  await h.runtime.saveCurrentDoc();
  h.source.value = h.source.value.replace('保存后的正文。', '保留格式。');
  h.runtime.handleSourceInput();
  const label = h.element('docEditDirtyIndicator');
  assert.equal(label.textContent, '保存结果待核对');
  h.setIndex([catalogEntry(path)]);
  await h.runtime.loadData();
  assert.equal(h.state.activeEditSource, 'docs-standard/' + path);
  assert.equal(label.textContent, '保存结果待核对');
  assert.equal(h.runtime.sourceEditorContext().atSavedRevision, false);
});

test('a recovered lock survives remapping while discard shows the newer verified read', async () => {
  const h = await indexHarness(), path = h.doc.sourcePath;
  const disk = original.replace('原文', '来自磁盘的新版本');
  h.files.set(path, { content: disk, version: '2' });
  const stored = { format: 'viento-editor-draft', version: 1, creating: false, path,
    documentType: 'rule', content: edited, baselineContent: original, baselinePath: '', expectedVersion: '1' };
  assert.equal(await h.runtime.restoreEditorDraft(stored), true);
  h.setIndex([catalogEntry(path)]);
  assert.equal(await h.runtime.loadData(), true);
  const recovered = h.runtime.captureEditorDraft();
  assert.equal(recovered.content, edited);
  assert.equal(recovered.baselineContent, original);
  assert.equal(recovered.expectedVersion, '1');
  assert.match(h.element('docEditDirtyIndicator').textContent, /文件已在外部更改/);
  h.source.value = original;
  h.runtime.handleSourceInput();
  assert.equal(h.state.editHasUnsavedChanges, false);
  assert.equal(h.element('docEditDirtyIndicator').textContent, '文件已在外部更改');
  h.source.value = edited;
  h.runtime.handleSourceInput();
  assert.deepEqual(h.runtime.captureEditorDraft(), recovered);
  h.runtime.exitEditMode({ skipUnsavedConfirm: true });
  assert.equal(h.runtime.getSourceEditorContent(), disk);
  assert.equal(h.runtime.getActiveDoc()._sourceVersion, '2');
  assert.deepEqual(h.writes, []);
});

test('a superseded rebuild cannot claim success, change status or publish a draft to a foreign project', async () => {
  const h = await indexHarness(), path = h.doc.sourcePath;
  const workspace = h.state.workspace = { id: 'original' };
  await h.runtime.enterEditMode();
  h.source.value += 'draft';
  h.runtime.refreshEditSessionDirtyState();
  const started = deferred(), late = deferred();
  let rebuilds = 0;
  h.runtime.rebuildDocIndex = async () => { rebuilds++; };
  h.runtime.loadDocIndexPayload = () => { started.resolve(); return late.promise; };
  const first = h.runtime.rebuildIndexForDoc(h.doc);
  await started.promise;
  assert.equal(await h.runtime.rebuildIndexForDoc(h.doc), false);
  const docs = [catalogEntry(path)];
  h.runtime.loadDocIndexPayload = () => ({ payload: { workspace: { id: 'foreign' }, docs } });
  assert.equal(await h.runtime.loadData(), false);
  late.resolve({ payload: { workspace, docs } });
  assert.equal(await first, false);
  assert.equal(h.state.isRebuilding, false);
  assert.match(h.element('docEditStatus').textContent, /目录不属于/);
  assert.equal(await h.runtime.getScenePreviewDraft(path), null);
  assert.equal(await h.runtime.getSceneCompositionSource(path), null);
  assert.equal(await h.runtime.rebuildIndexForDoc(h.doc), false);
  assert.equal(rebuilds, 1);
  h.runtime.loadDocIndexPayload = () => ({ payload: { workspace, docs } });
  assert.equal(await h.runtime.loadData(), true);
  assert.equal((await h.runtime.getScenePreviewDraft(path)).content, h.runtime.getCurrentEditContent());
  assert.equal(await h.runtime.rebuildIndexForDoc(h.runtime.getActiveDoc()), true);
  assert.equal(rebuilds, 2);
  assert.deepEqual(h.writes, []);
});

test('a fresh catalog retires in-flight preview and composition snapshots even when the same file stays active', async () => {
  const h = await indexHarness(), path = h.doc.sourcePath;
  await h.runtime.enterEditMode();
  h.source.value += 'draft';
  h.runtime.refreshEditSessionDirtyState();
  let digests = 0;
  const first = deferred();
  h.runtime.crypto = { subtle: { digest: () => { digests++; return first.promise; } } };
  const draft = h.runtime.getScenePreviewDraft(path);
  const recipe = h.runtime.getSceneCompositionSource(path);
  assert.equal(digests, 1);
  h.setIndex([catalogEntry(path)]);
  assert.equal(await h.runtime.loadData(), true);
  first.resolve(new Uint8Array(32));
  assert.equal(await draft, null);
  assert.equal(await recipe, null);
  const fresh = await h.runtime.getSceneCompositionSource(path);
  assert.equal(fresh.content, h.runtime.getCurrentEditContent());
  assert.equal(digests, 1);
  assert.deepEqual(h.writes, []);
});
