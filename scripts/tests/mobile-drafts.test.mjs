import test from 'node:test';
import assert from 'node:assert/strict';
import { createDraftStorage } from '../../mobile/drafts.mjs';
import { createDocumentSession } from '../../engine/editor-session.mjs';
import { editorHarness } from './editor-harness.mjs';

function storage() {
  const data = new Map();
  return { data, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: (key) => data.delete(key) };
}

test('mobile recovery isolates works, keeps the last good copy on quota failures and retries', () => {
  const disk = storage(), one = createDraftStorage(disk, 'one'), two = createDraftStorage(disk, 'two');
  one.save({ content: 'first' }); two.save({ content: 'other' });
  const write = disk.setItem;
  disk.setItem = () => { throw new Error('quota'); };
  assert.throws(() => one.save({ content: 'next' }), /quota/);
  assert.deepEqual(createDraftStorage(disk, 'one').load(), { content: 'first' });
  disk.setItem = write;
  one.save({ content: 'next' });
  assert.deepEqual(createDraftStorage(disk, 'one').load(), { content: 'next' });
  one.save(null);
  assert.equal(createDraftStorage(disk, 'one').load(), null);
  assert.deepEqual(two.load(), { content: 'other' });
  disk.setItem('viento-mobile-draft-v1:broken', '{invalid');
  assert.throws(() => createDraftStorage(disk, 'broken').load());
  assert.equal(disk.getItem('viento-mobile-draft-v1:broken'), '{invalid');
});

test('editor recovery preserves original bytes and revision after the saved file changes', async () => {
  const first = await editorHarness();
  const original = '\uFEFF# 角色\r\n生命：100\r\n\r\n不变的故事。\r\n';
  first.begin(original, '1');
  first.state.activeEditSource = first.doc.sourcePath;
  first.source.value = original.replace('100', '175');
  first.runtime.refreshEditSessionDirtyState();
  const recovered = JSON.parse(JSON.stringify(first.runtime.captureEditorDraft()));
  assert.equal(recovered.content, original.replace('100', '175'));
  const writes = [];
  const second = await editorHarness({
    readDocSource: async () => ({ content: original.replace('100', '200'), version: '2' }),
    writeDoc: async (payload) => { writes.push(payload); throw Object.assign(new Error('conflict'), { status: 409, payload: { currentVersion: '2' } }); },
  });
  second.runtime.renderDocList = () => {};
  second.runtime.selectDoc = (path) => { second.state.activePath = path; };
  assert.equal(await second.runtime.restoreEditorDraft(recovered), true);
  assert.equal(second.runtime.getCurrentEditContent(), recovered.content);
  assert.equal(second.state.editHasUnsavedChanges, true);
  await second.runtime.saveCurrentDoc();
  assert.equal(writes[0].expectedVersion, '1', 'recovery must not rebase onto a newer file silently');
  assert.equal(second.runtime.captureEditorDraft().content, recovered.content);
  assert.equal(second.state.editHasUnsavedChanges, true);
});

test('incomplete new filenames and their text survive recovery while saving stays disabled', async () => {
  const first = await editorHarness();
  await first.runtime.enterCreateMode();
  first.element('docCreatePathInput').value = 'design-data/.unfinished.md';
  first.runtime.updateCreatePathValidation();
  first.source.value = '还没有取好文件名的正文';
  first.runtime.refreshEditSessionDirtyState();
  const draft = JSON.parse(JSON.stringify(first.runtime.captureEditorDraft()));
  const second = await editorHarness();
  assert.equal(await second.runtime.restoreEditorDraft(draft), true);
  assert.equal(second.source.value, draft.content);
  assert.equal(second.element('docCreatePathInput').value, draft.path);
  assert.equal(second.element('docSaveBtn').disabled, true);
  assert.equal(second.state.isCreating, true);
});

test('a completed native creation with a lost reply reopens cleanly instead of duplicating its draft', async () => {
  const content = '# 已创建\r\n生命：100\r\n';
  const h = await editorHarness({ readDocSource: async () => ({ content, version: '2' }) });
  h.runtime.selectDoc = (path) => { h.state.activePath = path; };
  const recovered = { format: 'viento-editor-draft', version: 1, creating: true, path: h.doc.sourcePath,
    content, documentType: 'rule', baselineContent: '', baselinePath: h.doc.sourcePath, expectedVersion: '' };
  assert.equal(await h.runtime.restoreEditorDraft(recovered), true);
  assert.equal(h.state.isCreating, false);
  assert.equal(h.state.activeEditSourceVersion, '2');
  assert.equal(h.runtime.getCurrentEditContent(), content);
  assert.equal(h.runtime.captureEditorDraft(), null);
});

const story = '# 远行\r\n\r\n';
test('a recovery marker follows only a view change, never another session or an intervening edit', () => {
  const data = { creating: true, editing: true, mode: 'source', path: 'documents/a.md', documentType: 'story', content: story };
  const session = createDocumentSession({ read: () => data, present() {} });
  session.markCreation(session.publish(), true);
  data.mode = 'fields'; session.publish();
  assert.equal(session.capture().creationStatus, 'pending');
  data.content += '出发'; session.publish();
  data.content = story; session.publish();
  assert.equal(session.capture().creationStatus, 'new');
  session.markCreation(session.current(), true);
  session.advance();
  assert.equal(session.capture().creationStatus, 'new');
});

test('a missing index row leaves the pending creation intact until the registered file can be verified', async () => {
  const first = await editorHarness();
  const pending = { format: 'viento-editor-draft', version: 1, creating: true, creationStatus: 'pending',
    path: 'design-data/stories/远行.md', content: story, documentType: 'story', baselineContent: '', baselinePath: '', expectedVersion: '' };
  assert.equal(await first.runtime.restoreEditorDraft({ ...pending, creationStatus: 'no' }), false);
  assert.equal(await first.runtime.restoreEditorDraft(pending), true);
  assert.deepEqual(first.runtime.captureEditorDraft(), pending);
  assert.equal(first.element('docEditDirtyIndicator').textContent, '保存结果待核对');
  assert.match(first.element('docEditStatus').textContent, /先核对/);
  for (const version of ['', '2']) {
    const next = await editorHarness({ readDocSource: async () => ({ content: story, version }) });
    Object.assign(next.doc, { sourcePath: pending.path, documentType: pending.documentType });
    next.runtime.rebuildDocPathCaches([next.doc]);
    assert.equal(await next.runtime.restoreEditorDraft(first.runtime.captureEditorDraft()), true);
    assert.equal(next.state.isCreating, !version);
    if (version) assert.equal(next.runtime.captureEditorDraft(), null);
    else {
      assert.deepEqual(next.runtime.captureEditorDraft(), pending);
      assert.equal(next.element('docEditDirtyIndicator').textContent, '保存结果待核对');
    }
  }
});

for (const change of ['rename back', 'edit', 'undo edit', 'edit during save', 'rejected']) {
  test('a draft remembers a filename warning without claiming a previous creation after ' + change, async () => {
    const cache = createDraftStorage(storage(), 'journal');
    let dispatch, finish;
    const started = new Promise(resolve => { dispatch = resolve; });
    const reply = new Promise(resolve => { finish = resolve; });
    const first = await editorHarness({
      createDocumentSession(options) {
        const session = createDocumentSession(options);
        session.observe(record => cache.save(record));
        return session;
      },
      writeDoc: async () => {
        dispatch();
        if (change === 'rejected') {
          throw Object.assign(new Error('exists'), { status: 409, payload: { error: 'document already exists' } });
        }
        return reply;
      },
    });
    await first.runtime.enterCreateMode();
    const name = file => {
      first.element('docCreatePathInput').value = 'design-data/' + file + '.md';
      first.runtime.creation.pathChanged(true);
    };
    name('甲');
    first.source.value = story; first.runtime.handleSourceInput();
    const saving = first.runtime.saveCurrentDoc();
    await started;
    if (change === 'edit during save') {
      first.source.value += '更多文字'; first.runtime.handleSourceInput();
    }
    finish({});
    await saving;
    if (change === 'rename back') {
      name('乙');
      const other = await editorHarness();
      assert.equal(await other.runtime.restoreEditorDraft(cache.load()), true);
      assert.doesNotMatch(other.element('docEditStatus').textContent, /先核对/);
      name('甲');
    } else if (change === 'edit' || change === 'undo edit') {
      first.source.value += '续写。'; first.runtime.handleSourceInput();
      if (change === 'undo edit') { first.source.value = story; first.runtime.handleSourceInput(); }
    }
    const draft = cache.load();
    assert.deepEqual(draft, first.runtime.captureEditorDraft());
    const warning = change === 'rejected' ? /路径已存在/ : /先核对/;
    const second = await editorHarness();
    assert.equal(await second.runtime.restoreEditorDraft(draft), true);
    assert.match(second.element('docEditStatus').textContent, warning);
    second.runtime.creation.pathChanged(false);
    assert.match(second.element('docEditStatus').textContent, warning);
    assert.deepEqual(second.runtime.captureEditorDraft(), draft, 'restoring a warning cannot grant an old receipt');
    assert.equal(second.runtime.getCurrentEditContent(), draft.content);
    const reads = [];
    const third = await editorHarness({ readDocSource: async () => { reads.push('unexpected'); return { content: draft.content, version: '10' }; } });
    Object.assign(third.doc, { sourcePath: draft.path, documentType: draft.documentType });
    third.runtime.rebuildDocPathCaches([third.doc]);
    assert.equal(await third.runtime.restoreEditorDraft(second.runtime.captureEditorDraft()), true);
    assert.equal(third.state.isCreating, true);
    assert.equal(third.runtime.getCurrentEditContent(), draft.content);
    assert.match(third.element('docEditStatus').textContent, /路径已存在/);
    assert.deepEqual(reads, []);
  });
}

for (const outcome of ['unsubmitted', 'exists', 'unknown', 'unknown then edited', 'unknown then renamed']) {
  test('an identical file is not proof of creation during mobile recovery: ' + outcome, async () => {
    const disk = storage(), drafts = createDraftStorage(disk, 'journal');
    const readCopy = () => createDraftStorage(disk, 'journal').load();
    const writes = [];
    const first = await editorHarness({
      createDocumentSession(options) {
        const session = createDocumentSession(options);
        session.observe(record => drafts.save(record));
        return session;
      },
      writeDoc: async command => {
        writes.push({ command, snapshot: readCopy() });
        if (outcome === 'exists') {
          throw Object.assign(new Error('exists'), { status: 409, payload: { error: 'document already exists' } });
        }
        throw new Error('Reply lost');
      },
    });
    await first.runtime.enterCreateMode();
    const name = first.element('docCreatePathInput');
    name.value = first.doc.sourcePath; first.runtime.updateCreatePathValidation();
    first.source.value = '同文草稿'; first.runtime.handleSourceInput();
    if (outcome !== 'unsubmitted') await first.runtime.saveCurrentDoc();
    if (outcome === 'unknown then edited') {
      first.source.value += '，新的文字'; first.runtime.handleSourceInput();
    }
    if (outcome === 'unknown then renamed') {
      name.value = 'design-data/design-rules/另一篇.md'; first.runtime.updateCreatePathValidation();
    }
    const draft = readCopy(), recoverCommitted = outcome === 'unknown';
    assert.deepEqual(draft, first.runtime.captureEditorDraft());
    assert.equal(writes.length, outcome === 'unsubmitted' ? 0 : 1);
    const reads = [];
    const second = await editorHarness({
      readDocSource: async ({ pathValue }) => { reads.push(pathValue); return { content: draft.content, version: '2' }; },
    });
    Object.assign(second.doc, { sourcePath: draft.path, category: draft.documentType });
    second.runtime.rebuildDocPathCaches([second.doc]);
    assert.equal(await second.runtime.restoreEditorDraft(draft), true);
    assert.equal(second.state.isCreating, !recoverCommitted, 'must preserve the author’s choice of New');
    assert.equal(second.state.isEditing, true);
    assert.equal(second.state.activeEditSourceVersion, recoverCommitted ? '2' : '');
    assert.equal(second.runtime.getCurrentEditContent(), draft.content);
    assert.deepEqual(reads, recoverCommitted ? [draft.path] : []);
    assert.deepEqual(second.runtime.captureEditorDraft(), recoverCommitted ? null : { ...draft, creationStatus: 'exists' });
    if (!recoverCommitted) assert.match(second.element('docEditStatus').textContent, /路径已存在/);
    if (writes.length) assert.equal(writes[0].snapshot.creationStatus, 'pending', 'flush before dispatch');
    assert.equal(draft.creationStatus, recoverCommitted ? 'pending'
      : outcome === 'exists' ? 'exists' : outcome === 'unknown then edited' ? 'review' : 'new');
  });
}

for (const [reason, row, saved] of [
  ['a different registered type', { documentType: 'document', category: 'document' }, story],
  ['a misleading display category', { documentType: 'document', category: 'story' }, story],
  ['an unknown type', { category: undefined, type: 'story' }, story],
  ['different content', { documentType: 'story', category: 'story' }, '# 旧稿\r\n'],
]) {
  test('creation recovery keeps a colliding draft separate when the existing document has ' + reason, async () => {
    const writes = [];
    const h = await editorHarness({
      readDocSource: async () => ({ content: saved, version: '2' }),
      writeDoc: async command => {
        writes.push(command);
        throw Object.assign(new Error('exists'), { status: 409, payload: { error: 'document already exists' } });
      },
    });
    Object.assign(h.doc, row);
    const draft = { format: 'viento-editor-draft', version: 1, creating: true, path: h.doc.sourcePath,
      content: story, documentType: 'story', baselineContent: story, baselinePath: 'design-data/stories/新建.md', expectedVersion: '' };
    assert.equal(await h.runtime.restoreEditorDraft(draft), true);
    assert.deepEqual(h.runtime.captureEditorDraft(), { ...draft, creationStatus: 'exists' });
    assert.equal(writes.length, 0);

    h.source.value += '续写。';
    h.runtime.handleSourceInput();
    await h.runtime.saveCurrentDoc();
    assert.equal(writes.length, 1);
    assert.equal(writes[0].isCreate, true);
    assert.equal(writes[0].documentType, 'story');
    assert.equal(writes[0].pathValue, draft.path);
    assert.equal(writes[0].expectedVersion, undefined);
    assert.deepEqual(h.runtime.captureEditorDraft(), { ...draft, content: story + '续写。', creationStatus: 'exists' });
  });
}

test('a removed creation type cannot turn a recovery copy into a clean edit', async () => {
  const h = await editorHarness({ readDocSource: async () => ({ content: story, version: '2' }) });
  h.doc.documentType = 'removed';
  const draft = { format: 'viento-editor-draft', version: 1, creating: true, path: h.doc.sourcePath,
    content: story, documentType: 'removed', baselineContent: '', baselinePath: '', expectedVersion: '' };
  assert.equal(await h.runtime.restoreEditorDraft(draft), false);
  assert.equal(h.state.isEditing, false);
});
