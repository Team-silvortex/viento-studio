import test from 'node:test';
import assert from 'node:assert/strict';
import '../adapters/node-studio-core.mjs';
import { contentDigest as digest, contentRevision as revision } from '../lib/content-revision.mjs';
import { createProjectionFieldVisit, createSceneFieldVisit } from '../../engine/editor-scene-field.mjs';
import { createSceneSource } from '../../engine/editor-scene-source.mjs';
import { getProjectionTemplates, lockProjectionTemplate, projectionRegistration } from '../../engine/object-projection.mjs';
import { createWorldProjection } from '../../engine/world-projection.mjs';
import { queryWorldProjection } from '../../engine/world-query.mjs';
import { querySceneField } from '../../engine/world-scene-field.mjs';

const worldId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', objectId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const definitionId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', sibling = '11111111-1111-4111-8111-111111111111';
const instanceId = '22222222-2222-4222-8222-222222222222', sourcePath = 'documents/scenes/twins.json';
const baseRevision = revision('saved scene and projection'), conflict = { errorCode: 'scene_field_edit_conflict' };
const set = value => ({ action: 'set', value: String(value) });
const inherit = { action: 'inherit' };

// Independent expected bytes for the real core edit. Only the second actor
// can change. Its inherited zero equals the first actor's explicit zero.
function text(speed) {
  const scene = { format: 'viento-scene2d', schemaVersion: 2, title: '双子🦊', viewport: [640, 480], background: '#102030',
    actors: [
      { objectId: definitionId, instanceId: sibling, position: [100, 200], useProjectionDefaults: true, speed: 0 },
      { objectId: definitionId, instanceId, position: [300, 200], useProjectionDefaults: true, speed },
    ] };
  return '\uFEFF' + JSON.stringify(scene, null, 2).replaceAll('\n', '\r\n') + '\r\n';
}

function fixture(speed, { alreadyOpen = false } = {}) {
  const content = text(speed), sourceRevision = revision(content);
  const before = { origin: speed === undefined ? 'projection' : 'override', value: speed ?? 0 };
  const actors = [sibling, instanceId].map((id, i) => ({ instanceId: id, objectId: definitionId,
    name: '旅人', speed: i ? before.value : 0, fieldOrigins: { speed: i ? before.origin : 'override' } }));
  const model = { scene: { objectId, sourcePath, sourceRevision }, actors, sourceLocations: { actors },
    sceneEditing: { worldId, baseRevision, sourceRevision, content } };
  const target = { id: objectId, path: sourcePath, sourcePath };
  const other = { id: sibling, path: 'documents/scenes/copy.json', sourcePath: 'documents/scenes/copy.json' };
  const document = alreadyOpen ? target : other;
  const editor = { workspace: {}, generation: 1, document,
    source: document.sourcePath, editPath: document.path, editing: true, mode: 'source', canEdit: true,
    loadToken: 1, draftEpoch: 1, contentEpoch: 1, content, dirty: false, baseline: { content, version: sourceRevision } };
  const source = createSceneSource({ readEditor: () => editor, digest });
  const h = { editor, controller: new AbortController(), active: true, reads: 0, opens: 0, selections: 0, handoffs: 0, writes: 0 };
  const options = { signal: h.controller.signal, isCurrent: () => h.active, closeForHandoff() {
    h.handoffs++;
    if (h.onClose?.() === false) return false;
    h.active = false;
    return true;
  } };
  async function queryWorld(request, signal) {
    assert.ok(signal instanceof AbortSignal);
    const { action } = request, value = action === 'set' ? Number(request.value) : undefined;
    assert.deepEqual(request, { command: 'scene.actor_field_preview', expectedRevision: baseRevision,
      objectId, instanceId, field: 'speed', ...(action === 'set' ? set(value) : inherit) });
    const afterSourceRevision = revision(text(value));
    const row = { worldId, revision: baseRevision, objectId, instanceId, definitionId, sourceRevision,
      field: 'speed', action, propertyPath: '/actors/1/speed', before: { ...before },
      after: { origin: action === 'set' ? 'override' : 'projection', value: value ?? 0 },
      changed: sourceRevision !== afterSourceRevision, afterSourceRevision };
    h.reads++;
    await h.onRead?.(row, h.reads);
    return row;
  }
  h.options = options;
  h.ports = {
    source, digest,
    token: () => [editor.generation, editor.loadToken, editor.draftEpoch, editor.contentEpoch].join(':'),
    async open(path, spec) {
      h.opens++;
      assert.equal(path, sourcePath);
      assert.deepEqual([spec.objectId, spec.sourceRevision, spec.verifyBeforeSelect, spec.isCurrent()],
        [objectId, sourceRevision, true, true]);
      h.onOpen?.(editor);
      if (!await spec.beforeSelect() || !spec.isCurrent()) return false;
      h.selections++;
      Object.assign(editor, { document: target, source: sourcePath, editPath: sourcePath, loadToken: editor.loadToken + 1 });
      h.onSelect?.(editor);
      return true;
    },
    prepare(next, owner) {
      assert.equal(source.current(owner), true);
      return current => {
        if (!current()) return false;
        assert.equal(h.active, false);
        h.writes++;
        editor.content = next;
        editor.dirty = true;
        return h.onWrite?.() ?? true;
      };
    },
  };
  const visit = createSceneFieldVisit({ model, instanceId, field: 'speed', queryWorld }, h.ports);
  h.preview = (change = set(37.5), context = options) => visit.preview(change, context);
  h.apply = receipt => visit.apply(receipt, options);
  return h;
}

async function projectionFixture() {
  const h = fixture(), [snapshot] = getProjectionTemplates();
  snapshot.fields.find(f => f.id === 'speed').id = 'pace_2';
  snapshot.runtime.width = snapshot.runtime.speed = 'pace_2';
  const declaration = { format: 'viento-object-projection', schemaVersion: 1, title: '旅人', sourceObjectId: worldId,
    template: await lockProjectionTemplate(snapshot, { digest }),
    configuration: Object.fromEntries(snapshot.fields.map(f => [f.id, f.default])) };
  const doc = (sourcePath, record, content) => ({ sourcePath, record, content, sourceRevision: revision(content) });
  const source = { workspace: { id: 'twins', name: 'Twins', version: 3 }, definition: { documentTypes: [] },
    documents: [
      doc('documents/core.md', { id: worldId }, '# Traveller'),
      doc('documents/traveller.json', projectionRegistration({ id: definitionId }, declaration), JSON.stringify(declaration)),
      doc(sourcePath, { id: objectId, relations: [{ kind: 'references', targetId: definitionId }] }, text()),
    ] };
  const projection = await createWorldProjection(source, { digest });
  const world = queryWorldProjection(projection, { command: 'world.inspect' });
  const query = request => querySceneField({ source, projection }, request, { digest });
  const { instances } = await query({ command: 'scene.projection_uses', objectId: definitionId, expectedRevision: world.revision });
  h.rows = instances.map(row => ({ ...row, sourcePath, sceneName: '双子🦊' }));
  h.input = { world, projectionId: definitionId, occurrence: h.rows[1], field: 'speed', async queryWorld(request, signal) {
    assert.equal(signal, h.options.signal);
    assert.equal(request.expectedRevision, world.revision);
    const row = await query(request);
    h.reads++;
    h.onRead?.(row, h.reads);
    return row;
  } };
  h.sourceReads = 0;
  h.ports.readSource = async (path, signal) => {
    assert.equal(path, sourcePath); assert.equal(signal, h.options.signal);
    h.sourceReads++;
    const row = { content: text(), version: revision(text()) };
    h.onSource?.(row);
    return row;
  };
  h.start = () => createProjectionFieldVisit(h.input, h.ports, h.options);
  return h;
}

test('a projection visit pins the saved value only on the chosen twin through the ordinary editor handoff', async () => {
  const h = await projectionFixture(), visit = await h.start();
  assert.deepEqual([visit.actorName, visit.instanceId, visit.field, visit.origin, visit.value], ['旅人', instanceId, 'speed', 'projection', 160]);
  const receipt = await visit.preview(set(visit.value), h.options);
  assert.equal(receipt.after.origin, 'override');
  assert.equal(await visit.apply(receipt, h.options), true);
  assert.equal(h.editor.content, text(160));
  assert.equal(h.editor.baseline.content, text());
  assert.deepEqual([h.reads, h.sourceReads, h.selections, h.handoffs, h.writes], [3, 1, 1, 1, 1]);
});

test('color and controls retain the saved strings, while dimensions cannot enter the field editor', async () => {
  const h = await projectionFixture();
  for (const [field, value] of [['color', '#ffffff'], ['controls', 'arrows']]) {
    h.input.field = field;
    const visit = await h.start();
    const receipt = await visit.preview(set(visit.value), h.options);
    assert.deepEqual(receipt.after, { origin: 'override', value });
  }
  h.input.field = 'size/0';
  await assert.rejects(h.start(), conflict);
  assert.deepEqual([h.sourceReads, h.opens, h.writes], [2, 0, 0]);
});

test('inheriting width under a shared key never authorizes changing an overridden speed', async () => {
  const h = await projectionFixture();
  assert.ok(h.rows.every(row => row.keys.includes('pace_2')));
  h.input.occurrence = h.rows[0];
  await assert.rejects(h.start(), conflict);
  assert.deepEqual([h.sourceReads, h.opens, h.writes], [0, 0, 0]);
});

test('stale occurrence, World, field location and source observations never reach the editor', async () => {
  for (const alter of [
    h => { h.input.occurrence.actorIndex = 0; },
    h => { h.input.occurrence.keys = ['speed']; },
    h => { h.input.occurrence.sceneRevision = revision('stale'); },
    h => { h.input.occurrence.sourcePath = 'documents/scenes/copy.json'; },
    h => { h.input.world.objects.find(o => o.id === definitionId).provenance.identity = 'path-derived'; },
    h => { h.input.world.objects.push(h.input.world.objects.find(o => o.id === objectId)); },
    h => { h.onRead = row => { row.revision = revision('another World'); }; },
    h => { h.onRead = row => { row.definitionId = sibling; }; },
    h => { h.onRead = row => { row.location.sourceRevision = revision('another projection'); }; },
    h => { h.onSource = () => { h.input.world.world.revision = revision('reloaded'); }; },
    h => { h.onSource = row => { row.content = text(160); }; },
    h => { h.onSource = row => { row.version = revision('another scene'); }; },
    h => { h.onSource = row => { row.error = 'unavailable'; }; },
  ]) {
    const h = await projectionFixture(); alter(h);
    await assert.rejects(h.start(), conflict);
    assert.deepEqual([h.opens, h.handoffs, h.writes], [0, 0, 0]);
  }
});

test('cancellation or an editor replacement during either initial read retires a projection visit', async () => {
  for (const point of ['onRead', 'onSource']) for (const cancel of [true, false]) {
    const h = await projectionFixture();
    h[point] = () => { if (cancel) h.controller.abort(); else h.editor.loadToken++; };
    await assert.rejects(h.start(), conflict);
    assert.deepEqual([h.sourceReads, h.opens, h.writes], [point === 'onRead' ? 0 : 1, 0, 0]);
  }
});

test('only the latest exact reviewed change may transfer to the editor, including a same-value override', async () => {
  const h = fixture();
  await assert.rejects(h.apply(undefined), conflict);
  const old = await h.preview(), receipt = await h.preview(set(0));
  assert.equal(receipt.changed, true);
  assert.ok([receipt, receipt.before, receipt.after].every(Object.isFrozen));
  for (const stale of [old, structuredClone(receipt)]) await assert.rejects(h.apply(stale), conflict);
  assert.deepEqual([h.reads, h.opens, h.writes], [2, 0, 0]);
  assert.equal(await h.apply(receipt), true);
  assert.deepEqual([h.opens, h.selections, h.handoffs, h.writes], [1, 1, 1, 1]);
  assert.equal(h.editor.content, text(0));
  assert.equal(h.editor.baseline.content, text());
});

test('a no-op preview retires the prior receipt and grants no handoff', async () => {
  const h = fixture(0), old = await h.preview(inherit), noop = await h.preview(set(0));
  assert.equal(noop.changed, false);
  for (const receipt of [old, noop]) await assert.rejects(h.apply(receipt), conflict);
  assert.deepEqual([h.opens, h.writes], [0, 0]);
});

test('a World revision rejection on re-preview or confirmation cannot leave the old receipt usable', async () => {
  for (const previewAgain of [true, false]) {
    const h = fixture(), receipt = await h.preview();
    const errorCode = 'world_revision_conflict';
    h.onRead = () => { throw Object.assign(new Error('Projection changed'), { errorCode }); };
    await assert.rejects(previewAgain ? h.preview(set(40)) : h.apply(receipt), { errorCode });
    await assert.rejects(h.apply(receipt), conflict);
    assert.deepEqual([h.reads, h.selections, h.handoffs, h.writes], [2, 0, 0, 0]);
  }
});

test('a cancelled preview arriving after its replacement cannot displace the newer review', async () => {
  const h = fixture(), earlier = new AbortController();
  let release;
  h.onRead = (_, read) => read === 1 && new Promise(resolve => { release = resolve; });
  const delayed = h.preview(set(10), { signal: earlier.signal, isCurrent: () => !earlier.signal.aborted });
  earlier.abort();
  const receipt = await h.preview();
  release();
  await assert.rejects(delayed, conflict);
  assert.equal(await h.apply(receipt), true);
  assert.equal(h.editor.content, text(37.5));
  assert.equal(h.writes, 1);
});

test('an already active source keeps its session but still requires the final World check', async () => {
  const h = fixture(37.5, { alreadyOpen: true });
  assert.equal(await h.apply(await h.preview(inherit)), true);
  assert.deepEqual([h.reads, h.opens, h.editor.loadToken, h.writes], [2, 0, 1, 1]);
  assert.equal(h.editor.content, text());
  assert.equal(h.editor.baseline.content, text(37.5));
});

test('a catalog replacement during confirmation retires the active source even if its ID and bytes match', async () => {
  const h = fixture(37.5, { alreadyOpen: true }), receipt = await h.preview(inherit);
  h.onRead = () => { h.editor.document = { ...h.editor.document }; };
  await assert.rejects(h.apply(receipt), conflict);
  assert.deepEqual([h.reads, h.opens, h.handoffs, h.writes], [2, 0, 0, 0]);
});

for (const alreadyOpen of [false, true]) {
  const phase = alreadyOpen ? 'with the scene already open' : 'after reading the destination but before selection';
  test('an external projection revision ' + phase + ' blocks insertion despite identical scene bytes', async () => {
    const h = fixture(37.5, { alreadyOpen }), receipt = await h.preview(inherit);
    h.onRead = row => { row.revision = revision('changed projection only'); };
    await assert.rejects(h.apply(receipt), conflict);
    assert.deepEqual([h.reads, h.opens, h.selections, h.handoffs, h.writes], [2, alreadyOpen ? 0 : 1, 0, 0, 0]);
    assert.equal(h.editor.content, text(37.5));
  });
}

test('a changed inherited value, wrong sibling or incorrect source digest cannot authorize insertion', async () => {
  for (const alter of [row => { row.after.value = 32; }, row => { row.propertyPath = '/actors/0/speed'; },
    row => { row.afterSourceRevision = revision('different edit'); }]) {
    const h = fixture(37.5);
    h.onRead = (row, read) => { if (read === 2) alter(row); };
    await assert.rejects(h.apply(await h.preview(inherit)), conflict);
    assert.deepEqual([h.reads, h.selections, h.handoffs, h.writes], [2, 0, 0, 0]);
  }
  const h = fixture();
  h.onRead = row => { row.afterSourceRevision = revision('consistently wrong edit'); };
  await assert.rejects(h.apply(await h.preview()), conflict);
  assert.deepEqual([h.opens, h.handoffs, h.writes], [0, 0, 0]);
});

test('author edits during navigation survive even if saved by the time the source opens', async () => {
  for (const saved of [false, true]) {
    const h = fixture(), manual = text(85);
    h.onOpen = editor => {
      editor.content = manual;
      editor.contentEpoch++;
      editor.dirty = !saved;
      if (saved) editor.baseline = { content: manual, version: revision(manual) };
    };
    await assert.rejects(h.apply(await h.preview()), conflict);
    assert.equal(h.editor.content, manual);
    assert.equal(h.editor.dirty, !saved);
    assert.deepEqual([h.selections, h.handoffs, h.writes], [0, 0, 0]);
  }
});

test('an identical document reopened after review retires the receipt before any new navigation', async () => {
  const h = fixture(), receipt = await h.preview();
  h.editor.loadToken++;
  await assert.rejects(h.apply(receipt), conflict);
  assert.deepEqual([h.reads, h.opens, h.writes], [1, 0, 0]);
});

test('same bytes in a reopened document, replacement workspace or fresh draft do not inherit the visit', async () => {
  for (const change of [e => e.loadToken++, e => e.generation++, e => e.draftEpoch++, e => e.contentEpoch++]) {
    const h = fixture();
    h.onRead = (_, read) => { if (read === 2) change(h.editor); };
    await assert.rejects(h.apply(await h.preview()), conflict);
    assert.deepEqual([h.opens, h.selections, h.handoffs, h.writes], [1, 0, 0, 0]);
    assert.equal(h.editor.content, text());
  }
});

test('a different document identity or manual edit at selection cannot receive the reviewed change', async () => {
  for (const change of [e => { e.document = { ...e.document, id: sibling }; },
    e => { e.baseline.version = revision('external save'); },
    e => { e.content = text(92); e.dirty = true; }]) {
    const h = fixture();
    h.onSelect = change;
    await assert.rejects(h.apply(await h.preview()), conflict);
    assert.deepEqual([h.selections, h.handoffs, h.writes], [1, 0, 0]);
    assert.equal(h.editor.content, h.editor.dirty ? text(92) : text());
  }
});

test('cancelling before opening, during navigation, at the last read or declining handoff prevents writing', async () => {
  for (const phase of ['cancel', 'navigate', 'read', 'decline']) {
    const h = fixture(), receipt = await h.preview();
    if (phase === 'cancel') h.controller.abort();
    if (phase === 'navigate') h.onOpen = () => { h.active = false; };
    if (phase === 'read') h.onRead = () => h.controller.abort();
    if (phase === 'decline') h.onClose = () => false;
    await assert.rejects(h.apply(receipt), conflict);
    assert.deepEqual([h.opens, h.handoffs, h.writes], [phase === 'cancel' ? 0 : 1, phase === 'decline' ? 1 : 0, 0]);
  }
});

test('closing the modal may retire its own session but cannot transfer ownership to a newly focused editor', async () => {
  const h = fixture();
  h.onClose = () => { h.editor.loadToken++; };
  assert.equal(await h.apply(await h.preview()), false);
  assert.deepEqual([h.handoffs, h.writes], [1, 0]);
  assert.equal(h.editor.content, text());
});

test('a receipt is consumed before dispatch, even if a native edit lands without a success acknowledgement', async () => {
  const h = fixture(37.5), receipt = await h.preview(inherit);
  h.onWrite = () => false;
  const dispatched = h.apply(receipt);
  await assert.rejects(h.apply(receipt), conflict);
  assert.equal(await dispatched, false);
  assert.equal(h.editor.content, text());
  h.active = true;
  await assert.rejects(h.apply(receipt), conflict);
  assert.deepEqual([h.reads, h.opens, h.handoffs, h.writes], [2, 1, 1, 1]);
});
