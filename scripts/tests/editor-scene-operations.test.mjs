import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createSceneSource } from '../../engine/editor-scene-source.mjs';
import { createSceneOperations } from '../../engine/editor-scene-operations.mjs';
import { createEditorSourcePorts } from '../../engine/editor-source-ports.mjs';
import { exclude } from './helpers/module-boundaries.mjs';

const content = '\ufeff{\r\n  "room": 1e0\r\n}\r\n';
const sourcePath = 'documents/rooms/a.json';
const digest = value => createHash('sha256').update(value).digest('hex');
const conflict = { errorCode: 'scene_composition_override_conflict' };

function setup({ hash = digest, prepare = async (_, proposal) => proposal } = {}) {
  const row = {
    workspace: {}, generation: 1, document: { path: 'room', sourcePath }, editPath: 'room',
    source: 'docs-standard/' + sourcePath, editing: true, creating: false, mode: 'source',
    canEdit: true, busy: false, loadToken: 2, draftEpoch: 3, contentEpoch: 4,
    content, baseline: { content, version: 'sha256:' + digest(content) }, dirty: false,
  };
  const readEditor = () => row;
  const source = createSceneSource({ readEditor, digest: hash });
  const ports = createEditorSourcePorts({ readEditor });
  const writes = [];
  let focuses = 0;
  const operations = createSceneOperations({
    source, digest: hash, preparers: { instance: prepare },
    writeDraft(kind, text) {
      writes.push({ kind, text });
      row.content = text;
      row.dirty = text !== row.baseline.content;
      row.draftEpoch++;
    },
    focus() { focuses++; },
  });
  return { row, writes, ports, source, apply: operations.applySceneCompositionOverrideDraft,
    get focuses() { return focuses; } };
}
const request = () => ({ sourcePath, afterContent: content.replace('1e0', '7') });

test('the handoff and creation engines have no host or persistence imports', async () => {
  for (const part of ['source', 'operations', 'navigation', 'creation', 'script']) {
    await exclude('engine/editor-scene-' + part + '.mjs', /^(?!engine\/)|editor-save|document-store|world-transaction/);
  }
});

test('preview, composition, behavior and resource tools agree on the selected registered source', async () => {
  const h = setup();
  const hosts = ['audio', 'physics', 'animation', 'behavior'].map(name => h.ports[name](() => ({ available: true })));
  const tokens = hosts.map(host => host.getState().token);
  h.row.generation++;
  for (const [i, host] of hosts.entries()) assert.notEqual(host.getState().token, tokens[i]);
  for (const change of [{ document: { ...h.row.document, sourcePath: 'documents/other.json' } },
    { mismatch: true }, { editPath: 'other' }, { creating: true }, { mode: 'fields' }]) {
    const prior = { ...h.row };
    Object.assign(h.row, change);
    for (const host of hosts) assert.equal(host.getState().editable, false);
    assert.equal(await h.source.getScene3DSourceSnapshot(), null);
    assert.equal(await h.source.getScene3DTransformSourceSnapshot(), null);
    await assert.rejects(h.apply(request()), conflict);
    Object.assign(h.row, prior);
  }
  assert.deepEqual(h.writes, []);
});

test('a plain 2D request is captured before hashing and has no task, write or navigation ports', async () => {
  const gate = Promise.withResolvers();
  const h = setup({
    hash: () => gate.promise,
    prepare(snapshot, proposal, dependencies) {
      assert.deepEqual(Object.keys(snapshot).sort(), ['baseSourceRevision', 'content', 'sourcePath']);
      assert.deepEqual(Object.keys(dependencies), ['digest']);
      return proposal;
    },
  });
  const proposal = request(), original = proposal.afterContent;
  const pending = h.apply(proposal);
  proposal.afterContent = 'later';
  gate.resolve(digest(content));
  const receipt = await pending;
  assert.deepEqual(h.writes, [{ kind: 'instance', text: original }]);
  assert.equal(h.row.baseline.content, content);
  h.row.contentEpoch++;
  receipt.focus();
  assert.equal(h.focuses, 0);
});

test('catalog, document, same-byte replacement and cancellation retire a prepared handoff', async () => {
  for (const change of [
    row => { row.workspace = {}; }, row => { row.generation++; }, row => { row.contentEpoch++; },
    row => { row.document = { ...row.document }; }, row => { row.baseline.version = 'newer'; },
    (_, controller) => controller.abort(),
  ]) {
    const start = Promise.withResolvers(), done = Promise.withResolvers();
    const h = setup({ prepare: async (_, proposal) => { start.resolve(); await done.promise; return proposal; } });
    const controller = new AbortController();
    const pending = h.apply(request(), { signal: controller.signal });
    await start.promise;
    change(h.row, controller);
    done.resolve();
    await assert.rejects(pending, conflict);
    assert.deepEqual(h.writes, []);
    assert.equal(h.row.content, content);
  }
});

test('a final caller check can itself replace the active row, and only one simultaneous draft wins', async () => {
  let ready = false;
  const h = setup({ prepare: (_, proposal) => { ready = true; return proposal; } });
  await assert.rejects(h.apply(request(), { isCurrent() {
    if (ready) h.row.document = { ...h.row.document };
    return true;
  } }), conflict);
  assert.deepEqual(h.writes, []);
  const a = h.apply(request()), b = h.apply(request());
  const results = await Promise.allSettled([a, b]);
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  assert.equal(results.find(r => r.status === 'rejected').reason.errorCode, conflict.errorCode);
  assert.equal(h.writes.length, 1);
});
