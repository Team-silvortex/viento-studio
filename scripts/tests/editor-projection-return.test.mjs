import test from 'node:test';
import assert from 'node:assert/strict';
import { createProjectionReturn } from '../../engine/editor-projection-return.mjs';
import { contentRevision } from '../lib/content-revision.mjs';

const sceneId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', sourcePath = 'documents/twins.json';
const original = '{"actors":[{}]}\r\n', override = '{"actors":[{"speed":160}]}\r\n';
const baseline = content => ({ content, version: contentRevision(content) });

function fixture() {
  const document = { id: sceneId, sourcePath, path: 'scenes/twins' };
  const editor = { workspace: { id: 'project' }, generation: 1, loadToken: 7, document,
    source: sourcePath, editPath: document.path, editing: true, mode: 'source', canEdit: true,
    dirty: false, creating: false, busy: false, content: original, baseline: baseline(original) };
  const route = createProjectionReturn(() => ({ ...editor }));
  const target = { workspace: editor.workspace, sceneId, sourcePath, sourceRevision: editor.baseline.version };
  const commit = (content = override) => Object.assign(editor, { content, baseline: baseline(content), dirty: false });
  function publish() {
    editor.workspace = { ...editor.workspace };
    editor.document = { ...editor.document };
    editor.generation++;
    return true;
  }
  return { editor, route, target, commit, publish };
}

test('parking requires the reviewed clean scene in this source editor and never replaces an occupied return', () => {
  const { route, editor, target } = fixture();
  for (const change of [{ workspace: { ...target.workspace } }, { sceneId: 'other' },
    { sourcePath: 'documents/other.json' }, { sourceRevision: contentRevision(override) }]) {
    assert.equal(route.park({ ...target, ...change }), null);
  }
  const clean = { ...editor };
  for (const change of [{ editing: false }, { mode: 'fields' }, { creating: true }, { busy: true },
    { canEdit: false }, { dirty: true }, { content: override }, { baseline: { content: original, version: '' } },
    { editPath: 'other' }, { source: 'documents/other.json' }]) {
    Object.assign(editor, clean, change);
    assert.equal(route.park(target), null);
  }
  Object.assign(editor, clean);
  assert.equal(route.pending, false);
  const ticket = route.park(target);
  assert.equal(route.pending, true);
  assert.equal(route.park(target), null);
  assert.equal(ticket.status(), 'ready');
  ticket.release();
  assert.equal(route.pending, false);
});

test('undo permits a return without saving, while the matching save is busy until its index is accepted', async () => {
  const { editor, route, target, commit, publish } = fixture(), ticket = route.park(target);
  Object.assign(editor, { content: override, dirty: true });
  assert.equal(ticket.status(), 'dirty');
  editor.dirty = false;
  assert.equal(ticket.status(), 'dirty');
  editor.content = original;
  assert.equal(ticket.status(), 'ready');
  editor.busy = true;
  commit();
  assert.equal(ticket.status(), 'busy');
  assert.equal(await route.refresh(editor.document, async () => {
    publish();
    assert.equal(ticket.status(), 'busy');
    return true;
  }), true);
  assert.equal(ticket.status(), 'busy');
  editor.busy = false;
  assert.equal(ticket.status(), 'saved');
  Object.assign(editor, { content: original, dirty: true });
  assert.equal(ticket.status(), 'dirty');
  commit(original);
  assert.equal(await route.refresh(editor.document, () => false), false);
  assert.notEqual(ticket.status(), 'saved', 'an earlier refresh cannot vouch for the later save');
});

test('normal save can follow the same source session after switching the input view', async () => {
  for (const mode of ['blocks', 'fields']) {
    const { editor, route, target, publish, commit } = fixture();
    const ticket = route.park(target);
    editor.mode = mode;
    commit();
    assert.equal(await route.refresh(editor.document, publish), true);
    assert.equal(ticket.status(), 'saved');
  }
});

test('a clean switch allows reviewing the form, but saving another document or a reopened scene cannot carry it across indexes', async () => {
  for (const change of [
    editor => { editor.loadToken++; },
    editor => { editor.document = { ...editor.document, id: 'other' }; },
    editor => { editor.document = { ...editor.document, sourcePath: 'documents/other.json' }; editor.source = editor.document.sourcePath; },
  ]) {
    const { editor, route, target, publish } = fixture(), ticket = route.park(target);
    change(editor);
    assert.equal(ticket.status(), 'ready');
    assert.equal(await route.refresh(editor.document, publish), true);
    assert.equal(ticket.status(), 'retired');
  }
});

test('only the exact saved document, session, baseline and next catalog can advance the return', async () => {
  for (const change of [
    editor => { editor.loadToken++; },
    editor => { editor.generation++; },
    editor => { editor.workspace = { id: 'other-project' }; },
    editor => { editor.document = { ...editor.document, id: 'other' }; },
    editor => { editor.baseline = baseline(original); },
    editor => { editor.canEdit = false; },
  ]) {
    const { editor, route, target, commit, publish } = fixture(), ticket = route.park(target);
    commit();
    await route.refresh(editor.document, async () => { publish(); change(editor); return true; });
    editor.canEdit = true;
    assert.equal(ticket.status(), 'retired');
  }
  const { editor, route, target, publish } = fixture(), ticket = route.park(target);
  await route.refresh({ ...editor.document }, publish);
  assert.equal(ticket.status(), 'retired');
});

test('a revoked permission or unrelated index replacement cannot revive an old return', () => {
  for (const change of [{ canEdit: false }, { workspace: { id: 'project' } }, { generation: 2 }]) {
    const { route, editor, target } = fixture(), ticket = route.park(target), previous = { ...editor };
    Object.assign(editor, change);
    assert.equal(ticket.status(), 'retired');
    Object.assign(editor, previous);
    assert.equal(ticket.status(), 'retired');
  }
});

test('failed rebuilds neither claim a save nor strand the return in a busy state', async () => {
  const { editor, route, target, commit, publish } = fixture(), ticket = route.park(target);
  commit();
  await assert.rejects(route.refresh(editor.document, async () => { throw Error('offline'); }), /offline/);
  assert.equal(ticket.status(), 'ready');
  assert.equal(await route.refresh(editor.document, () => { publish(); return false; }), false);
  assert.equal(ticket.status(), 'retired');
});

test('a released return cannot mark its successor saved or release it on a late completion', async () => {
  const { editor, route, target, commit, publish } = fixture(), first = route.park(target);
  commit();
  let finish;
  const pending = route.refresh(editor.document, () => new Promise(resolve => { finish = resolve; }));
  assert.equal(first.status(), 'busy');
  first.release();
  publish();
  const next = route.park({ ...target, workspace: editor.workspace, sourceRevision: editor.baseline.version });
  finish(true);
  await pending;
  first.release();
  assert.equal(first.status(), 'retired');
  assert.equal(next.status(), 'ready');
  assert.equal(route.pending, true);
  next.release();
  assert.equal(route.pending, false);
});
