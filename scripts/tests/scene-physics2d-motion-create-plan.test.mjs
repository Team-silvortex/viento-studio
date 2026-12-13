import '../adapters/node-studio-core.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createScenePhysics2DCreationBodiesDraft as create, createScenePhysics2DCreationDraft as single }
  from '../../engine/scene-physics2d-create-plan.mjs';
import { createScenePhysics2DProposal, readScenePhysics2DDocument, prepareScenePhysics2DApply }
  from '../../engine/scene-physics2d-edit.mjs';
import { scenePhysics2DCapabilities, SCENE_PHYSICS2D_MAX_BYTES } from '../../engine/scene-physics2d.mjs';

const id = n => n.toString(16).padStart(8, '0') + '-1111-4111-8111-111111111111';
const sceneObjectId = id(1);
const box = n => ({ bodyId: id(n + 100), instanceId: id(n + 1000), kind: 'static', shape: { kind: 'box', size: [144, 20] },
  offset: [0, 0], layer: 1, mask: 1 });
const player = (n = 0) => ({ ...box(n), kind: 'character', collisionResponse: 'slide', shape: { kind: 'box', size: [32, 40] },
  characterMotion: { kind: 'platformer', gravity: 980, jumpSpeed: 420, maxFallSpeed: 1100 } });
const ferry = () => ({ ...box(2), oneWay: { margin: 3 }, platformMotion: { kind: 'horizontal', offsetX: 128, speed: 64 } });
const lift = () => ({ ...box(3), platformMotion: { kind: 'vertical', offsetY: -96, speed: 48 } });
const created = bodies => {
  const result = create({ sceneObjectId, bodies });
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  return JSON.parse(result.content);
};
const reject = row => {
  const result = create({ sceneObjectId, bodies: [box(66), row] });
  assert.equal(result.ok, false);
  assert.equal(result.content, null);
  assert.equal(result.diagnostics[0].code, 'build_physics_invalid');
};

test('first creation chooses the least schema for each feature and keeps both entry points identical', () => {
  for (const [row, version] of [[player(), 3], [{ ...box(1), oneWay: { margin: 1 } }, 4], [ferry(), 5], [lift(), 6]]) {
    const before = structuredClone(row);
    assert.deepEqual(single({ sceneObjectId, ...row }), create({ sceneObjectId, bodies: [row] }));
    assert.equal(created([row]).schemaVersion, version);
    assert.deepEqual(row, before);
  }
  const still = player();
  still.characterMotion.jumpSpeed = 0;
  assert.equal(created([still]).bodies[0].characterMotion.jumpSpeed, 0);
});

test('reused boxes keep separate body and instance identities, optional data and source order', () => {
  for (const rows of [[player(), box(1), ferry(), lift()], [lift(), ferry(), box(1), player()]]) {
    const doc = created(rows);
    assert.equal(doc.schemaVersion, 6);
    assert.deepEqual(doc.bodies, rows.map(({ bodyId, ...body }) => ({ id: bodyId, ...body })));
    assert.deepEqual(scenePhysics2DCapabilities(doc), ['physics.bodies2d', 'physics.character2d', 'physics.character-slide2d',
      'physics.character-motion2d', 'physics.one-way-platform2d', 'physics.platform-motion2d', 'physics.platform-vertical2d']);
  }
});

test('one incomplete, misplaced or invalid motion rejects the whole declaration', () => {
  const { characterMotion, ...plain } = player();
  for (const row of [
    { ...player(), collisionResponse: 'stop' }, { ...box(1), kind: 'character', characterMotion },
    { ...box(1), characterMotion }, { ...player(), oneWay: { margin: 1 } },
    { ...player(), platformMotion: lift().platformMotion }, { ...lift(), kind: 'sensor' },
    { ...lift(), shape: { kind: 'circle', radius: 20 } }, { ...ferry(), shape: { kind: 'circle', radius: 20 } },
    { ...box(1), oneWay: true }, { ...ferry(), oneWay: { margin: 65 } }, { ...ferry(), oneWay: { margin: 0 } },
    { ...ferry(), oneWay: { margin: 3, enabled: true } }, { ...plain, characterMotion: undefined },
    ...[{ gravity: 0 }, { kind: 'planar' }, { jumpSpeed: -1 }, { maxFallSpeed: NaN }, { gravity: '980' },
      { jumpSpeed: 4001 }, { maxFallSpeed: 0 }].map(patch => ({ ...plain, characterMotion: { ...characterMotion, ...patch } })),
    ...[{ offsetX: 1 }, { kind: 'horizontal' }, { offsetY: Infinity }, { speed: 2001 }, { speed: 0 },
      { offsetY: 0 }, { offsetY: -8193 }].map(patch => ({ ...lift(), platformMotion: { ...lift().platformMotion, ...patch } })),
  ]) reject(row);
});

test('motion capture rejects nested getters, serializers and extra keys without evaluating them', () => {
  let calls = 0;
  for (const [make, name, field] of [[player, 'characterMotion', 'gravity'], [ferry, 'oneWay', 'margin'],
    [ferry, 'platformMotion', 'kind'], [lift, 'platformMotion', 'offsetY']]) {
    const a = make(), b = make(), c = make(), d = make();
    Object.defineProperty(a[name], field, { enumerable: true, get() { calls++; return 1; } });
    Object.defineProperty(b, name, { enumerable: true, get() { calls++; return {}; } });
    c[name].toJSON = () => { calls++; return {}; };
    Object.defineProperty(d[name], 'hidden', { value: true });
    for (const row of [a, b, c, d]) reject(row);
  }
  assert.equal(calls, 0);
});

test('a full collection with gravity still fits the saved-source limit without dropping a row', async () => {
  const bodies = Array.from({ length: 128 }, (_, i) => player(i));
  const result = create({ sceneObjectId, bodies });
  assert.equal(result.ok, true);
  assert.ok(Buffer.byteLength(result.content) <= SCENE_PHYSICS2D_MAX_BYTES);
  assert.ok(result.content.includes('\n'), 'preserve multiline source when one space per level fits');
  const document = await readScenePhysics2DDocument(result.content);
  assert.ok(Buffer.byteLength(JSON.stringify(document, null, 2)) > SCENE_PHYSICS2D_MAX_BYTES);
  assert.deepEqual(document.bodies, bodies.map(({ bodyId, ...row }) => ({ id: bodyId, ...row })));
});

test('editing a new mixed declaration preserves untouched bytes and its version when vertical travel is removed', async () => {
  const doc = created([player(), box(1), ferry(), lift()]);
  const content = '\ufeff' + JSON.stringify(doc, null, 2).replaceAll('\n', '\r\n').replace('"gravity": 980', '"gravity": 9.8e2') + '\r\n';
  const digest = text => createHash('sha256').update(text).digest('hex');
  const revision = 'sha256:' + digest(content);
  const source = { sourcePath: 'documents/physics/crossing.json', token: 'motion:1', baseSourceRevision: revision, sourceRevision: revision, content };
  delete doc.bodies[3].platformMotion;
  const proposal = await createScenePhysics2DProposal(source, { bodies: doc.bodies });
  assert.deepEqual(proposal.changedPaths, ['/bodies/3/platformMotion']);
  assert.equal(proposal.afterContent.split('"id": "' + doc.bodies[3].id)[0], content.split('"id": "' + doc.bodies[3].id)[0]);
  assert.deepEqual(await readScenePhysics2DDocument(proposal.afterContent), doc);
  assert.equal((await prepareScenePhysics2DApply(source, proposal, { digest })).afterContent, proposal.afterContent);
});
