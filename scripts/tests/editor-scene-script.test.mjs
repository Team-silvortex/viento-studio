import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createEditorSceneScript } from '../../engine/editor-scene-script.mjs';
import { exclude } from './helpers/module-boundaries.mjs';

const revision = text => 'sha256:' + createHash('sha256').update(text).digest('hex');
const baseline = '\uFEFF{\r\n  "speed": 1e0, "name": "冰"  \r\n}\r\n';
const draft = baseline.replace('1e0', '2e0') + '  \t\r\n';
const path = 'documents/behavior.json';
const cursor = { start: 2, end: 11, top: 35, left: 7 };

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

function fixture(version = revision(baseline)) {
  const doc = { path: 'behavior', sourcePath: 'docs-standard/' + path, _sourceCachedText: baseline, _sourceVersion: version };
  const state = { workspace: { id: 'project' }, isEditing: true, isCreating: false, activeEditPath: doc.path,
    editInputMode: 'source', activeEditSource: doc.sourcePath, editHasUnsavedChanges: true };
  const session = { token: 3, epoch: 7, baseline: { content: baseline, version } };
  const source = { content: draft, sourcePath: path, token: 'editor-3', baseSourceRevision: revision(baseline),
    sourceRevision: revision(draft) };
  const scene = { objectId: 'scene', sourcePath: 'documents/game.json', sourceRevision: revision('scene') };
  const request = { source: { ...source }, scene: { ...scene }, backendId: 'org.viento.godot4', language: 'gdscript' };
  const directory = { format: 'viento-scene-behavior-directory', schemaVersion: 1, status: 'ready',
    worldId: 'world', documentRoot: 'documents', scene: { ...scene, objectRevision: revision('record') },
    manifest: { sourcePath: path, sourceRevision: revision(baseline) } };
  const changes = [], editor = { value: draft };
  const host = { state, session, content: () => editor.value, doc: () => doc, busy: () => Boolean(state.isSaving),
    creation: { path: () => 'documents/new.txt', context: () => ({ editable: true, dirty: state.editHasUnsavedChanges,
      busy: host.busy(), creating: state.isCreating }) },
    selection: () => ({ ...cursor }), inspect: async () => directory,
    clean(content, version) { session.baseline = { content, version }; },
    replace(value, selection) {
      editor.value = value;
      state.editHasUnsavedChanges = value !== session.baseline.content;
      changes.push({ value, selection });
    },
    open: async (sourcePath, options) => ({ sourcePath, ...options }),
    observer: () => null,
  };
  const exchange = createEditorSceneScript(host);
  const reader = { getSource: async () => ({ ...source }) };
  return { exchange, request, directory, host, state, doc, session, editor, reader, changes,
    prepare: options => exchange.prepare(request, reader, options) };
}

test('the script exchange depends only on the engine and exposes the ordinary save context', async () => {
  await exclude('engine/editor-scene-script.mjs', /^(?!engine\/)/);
  const { exchange, state } = fixture();
  assert.deepEqual(exchange.context(), { editable: true, dirty: true, busy: false, creating: false,
    sourcePath: path, workspaceId: 'project', editorSession: '3', content: draft });
  state.isCreating = true;
  assert.equal(exchange.context().sourcePath, 'documents/new.txt');
  assert.equal(exchange.captureSave(), null);
});

test('one handoff pins scene, script profile and source even while directory lookup is interrupted', async () => {
  const h = fixture(), paused = deferred();
  h.host.inspect = () => paused.promise;
  const first = h.prepare();
  h.request.scene.objectId = 'other';
  h.request.language = 'rust';
  h.request.source.token = 'other-source';
  assert.equal(await h.prepare(), null);
  paused.resolve(h.directory);
  const { ticket, origin } = await first;
  assert.equal(origin.language, 'gdscript');
  assert.deepEqual(origin.scene, h.directory.scene);
  assert.ok(h.exchange.dirty);
  assert.equal(h.editor.value, baseline);
  assert.equal(h.exchange.release({}), false);
  const opened = await h.exchange.open('documents/game.json', { isCurrent: () => true });
  assert.equal(opened.sourcePath, path);
  assert.equal(opened.sourceRevision, revision(baseline));
  assert.equal(opened.isCurrent(), true);
  assert.equal(h.exchange.restore(ticket), true);
  assert.deepEqual(h.changes, [{ value: baseline, selection: undefined }, { value: draft, selection: cursor }]);
  assert.ok(h.exchange.release(ticket));
  assert.equal(opened.isCurrent(), false);
  assert.equal(h.exchange.dirty, false);
  assert.equal((await h.exchange.open('documents/game.json', {})).sourcePath, 'documents/game.json');
});

test('a delayed directory cannot park a changed source, identical reopened file or another workspace', async () => {
  for (const change of [h => h.session.token++, h => h.session.epoch++, h => { h.editor.value += 'new'; },
    h => { h.state.workspace = { id: 'another' }; }, h => { h.state.isSaving = true; },
    h => { h.state.editInputMode = 'fields'; }, h => { h.host.doc = () => ({ ...h.doc }); },
    h => { h.session.baseline.version = '42'; }, h => { h.directory.manifest.sourceRevision = revision('new'); },
    h => { h.directory.scene.sourceRevision = revision('new'); }]) {
    const h = fixture(), gate = deferred(), entered = deferred();
    h.host.inspect = () => { entered.resolve(); return gate.promise; };
    const pending = h.prepare();
    await entered.promise;
    change(h);
    const expected = h.editor.value;
    gate.resolve(h.directory);
    assert.equal(await pending, null);
    assert.equal(h.exchange.dirty, false);
    assert.equal(h.editor.value, expected);
    assert.equal(h.doc._sourceCachedText, baseline);
    assert.deepEqual(h.changes, []);
  }
});

test('a delayed second snapshot and a synchronous guard cannot overwrite newer input', async () => {
  const h = fixture(), read = h.reader.getSource;
  let count = 0;
  h.reader.getSource = async () => {
    if (++count === 2) h.editor.value = 'later';
    return read();
  };
  assert.equal(await h.prepare(), null);
  assert.equal(h.editor.value, 'later');
  assert.deepEqual(h.changes, []);
  h.editor.value = draft;
  const { ticket } = await h.prepare();
  assert.equal(h.exchange.restore(ticket, { isCurrent: () => h.exchange.release(ticket) }), false);
  assert.equal(h.editor.value, baseline);
});

test('a failed inspection leaves the editor untouched and the same draft can be retried', async () => {
  const h = fixture();
  h.host.inspect = () => { throw Error('unavailable'); };
  await assert.rejects(h.prepare(), /unavailable/);
  assert.equal(h.editor.value, draft);
  assert.equal(h.exchange.dirty, false);
  h.host.inspect = () => h.directory;
  assert.ok((await h.prepare()).ticket);
});

test('return rechecks bytes and content revision, retaining the original numeric or hashed save precondition', async () => {
  for (const version of ['1', revision(baseline)]) {
    const h = fixture(version), { ticket } = await h.prepare();
    h.session.baseline = { content: 'external change', version: '2' };
    assert.equal(h.exchange.restore(ticket), false);
    h.session.baseline = { content: baseline, version: revision('unrelated') };
    assert.equal(h.exchange.restore(ticket), false);
    assert.equal(h.exchange.dirty, true);
    assert.equal(h.changes.length, 1);
    h.session.baseline = { content: baseline, version: version === '1' ? revision(baseline) : '2' };
    assert.equal(h.exchange.restore(ticket), true);
    assert.deepEqual(h.session.baseline, { content: baseline, version });
    assert.equal(h.doc._sourceVersion, version);
    assert.equal(h.doc._sourceCachedText, baseline);
    assert.equal(h.editor.value, draft);
  }
});

test('observer failure is isolated from ordinary Save and does not change the editor', () => {
  const h = fixture(), observed = [];
  h.host.observer = () => ({
    captureSave() { throw Error('observer unavailable'); },
    saved(ticket, receipt) { observed.push({ ticket, receipt }); throw Error('observer unavailable'); },
  });
  assert.equal(h.exchange.captureSave(), null);
  h.exchange.saved('ticket', path, revision(draft));
  assert.deepEqual(observed, [{ ticket: 'ticket', receipt: { sourcePath: path, sourceRevision: revision(draft) } }]);
  assert.deepEqual(h.changes, []);
});
