import test from 'node:test';
import '../adapters/node-studio-core.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { captureSceneBaseline, compareSceneBaselines, sceneChangesPage, validateSceneChanges } from '../../engine/build-scene-changes.mjs';
import { createProjectBuildReads } from '../../engine/project-build-reads.mjs';

const id = n => '11111111-1111-4111-8111-' + String(n).padStart(12, '0');
const hash = text => createHash('sha256').update(text).digest('hex');
const rev = n => 'sha256:' + hash(String(n));
const backendId = 'org.viento.godot4', targetId = id(100);
const owner = n => ({ id: id(n), backendId, sceneId: targetId, targetId, targetKind: 'project',
  kind: 'plan', status: 'succeeded', diagnostics: [], plan: { snapshotId: rev(n) } });
function plan(ids, version = 1) {
  const common = { projectId: 'A', worldId: 'W', worldRevision: rev(version) };
  return { kind: 'project', ...common, assembly: { objectId: targetId, sourceRevision: rev(300),
    sourcePath: 'documents/projects/test.json' }, entrySceneId: id(ids[0]),
    scenes: ids.map(n => ({ ...common, kind: 'scene2d', scene: { objectId: id(n), sourcePath: 'documents/scenes/' + n + '.json', sourceRevision: rev(n), title: 'Part ' + n },
      actors: [{ speed: n }], behaviors: { source: 'private script' }, resources: [{ sha256: hash('image') }] })) };
}
const capture = (n, value) => captureSceneBaseline(owner(n), value, hash);
const diff = (a, b) => compareSceneBaselines(capture(101, a), capture(102, b));
const invalid = { errorCode: 'build_scene_changes_invalid' };

test('compare a scene once by stable identity, distinguish source edits from resolved inputs and ignore unrelated World edits', () => {
  const original = plan([1, 2, 3, 4], 1), later = plan([1, 2, 3, 4], 2);
  const baseline = capture(101, original);
  assert.ok(Object.isFrozen(baseline.scenes[0]));
  assert.doesNotMatch(JSON.stringify(baseline), /private script|speed|sha256":"|worldRevision/);
  original.scenes[3].scene.title = 'The old plan may be discarded';
  later.scenes[0].actors[0].speed = 99;
  later.scenes[0].scene.sourceRevision = rev(11);
  later.scenes[1].resources[0].sha256 = hash('updated');
  later.scenes[2].behaviors.source = 'updated script';
  const changes = compareSceneBaselines(baseline, capture(102, later));
  assert.deepEqual(changes.scenes.map(row => row.change), ['source', 'inputs', 'inputs', 'unchanged']);
  assert.deepEqual(changes.scenes.map(row => row.changedInputs), [['actors'], ['resources'], ['behaviors'], []]);
  assert.equal(changes.assemblyChanged, false);
  assert.equal(changes.orderChanged, false);
  assert.equal(changes.inputMapChange, 'unchanged');
  assert.doesNotMatch(JSON.stringify(changes), /script|sourceRevision|sha256|worldId|projectId/);
  assert.deepEqual(validateSceneChanges(changes), changes);
});

test('distinguish entry, shared input map, order and membership even when members have identical titles', () => {
  const a = plan([1, 2, 3]), b = plan([3, 4, 1]);
  b.assembly.sourceRevision = rev(400);
  for (const entry of [...a.scenes, ...b.scenes]) entry.scene.title = 'Repeated';
  b.inputMap = { objectId: id(50), sourceRevision: rev(1) };
  const changes = validateSceneChanges(diff(a, b));
  assert.deepEqual(changes.scenes.map(({ sceneId, change, previousIndex }) => [sceneId, change, previousIndex]), [
    [id(3), 'unchanged', 2], [id(4), 'added', null], [id(1), 'unchanged', 0], [id(2), 'removed', 1],
  ]);
  assert.equal(changes.assemblyChanged, true);
  assert.equal(changes.entrySceneId, id(3)); assert.equal(changes.previousEntrySceneId, id(1));
  assert.equal(changes.orderChanged, true); assert.equal(changes.inputMapChange, 'added');
  assert.equal(validateSceneChanges(diff(b, a)).inputMapChange, 'removed');
  const c = structuredClone(b);
  c.inputMap.sourceRevision = rev(2);
  const modified = validateSceneChanges(diff(b, c));
  assert.equal(modified.inputMapChange, 'changed'); assert.equal(modified.assemblyChanged, false);
  assert.ok(modified.scenes.every(row => row.change === 'unchanged'));
  const insert = plan([7, 1, 3, 8]); insert.assembly.sourceRevision = rev(401);
  for (const item of insert.scenes) item.scene.title = 'Repeated';
  assert.equal(validateSceneChanges(diff(a, insert)).orderChanged, false);
});

test('the earlier entry keeps its own name while a renamed member and multiple plan sections change', () => {
  const a = plan([1, 2]), b = plan([1, 2], 2);
  b.assembly.sourceRevision = rev(302); b.entrySceneId = id(2);
  b.scenes[0].scene = { ...b.scenes[0].scene, title: 'Lighthouse', sourceRevision: rev(404) };
  b.scenes[0].actors[0].speed++;
  b.scenes[1].futureInput = 'new feature';
  for (const key of ['camera2d', 'hud2d', 'physics', 'animation', 'audio']) b.scenes[0][key] = { document: {} };
  const receipt = validateSceneChanges(diff(a, b));
  assert.equal(receipt.previousEntryTitle, 'Part 1');
  assert.equal(receipt.scenes[0].title, 'Lighthouse');
  assert.deepEqual(receipt.scenes[0].changedInputs, ['scene', 'actors', 'audio', 'animation', 'physics', 'camera2d', 'hud2d']);
  assert.deepEqual(receipt.scenes[1].changedInputs, ['plan']);
});

test('attribute a member move once without masking definition, projection or local pointer changes', () => {
  const original = plan([1]), { scene, actors } = original.scenes[0];
  const declaration = { objectId: scene.objectId, sourcePath: scene.sourcePath, propertyPath: '/actors/0' };
  Object.assign(actors[0], { objectId: id(2), sourcePath: 'documents/projections/a.json', declaration,
    fieldSources: { position: { ...declaration, propertyPath: '/actors/0/position' },
      speed: { objectId: id(2), sourcePath: 'documents/projections/a.json', propertyPath: '/configuration/speed' } } });
  const moved = structuredClone(original), member = moved.scenes[0], actor = member.actors[0];
  member.scene.sourcePath = actor.declaration.sourcePath = actor.fieldSources.position.sourcePath = 'documents/scenes/new.json';
  const untouched = structuredClone(moved);
  const changes = () => diff(original, moved).scenes[0].changedInputs;
  assert.deepEqual(changes(), ['scenePath']);
  assert.deepEqual(moved, untouched);
  for (const [object, key, value] of [[actor, 'sourcePath', 'documents/projections/b.json'],
    [actor.fieldSources.speed, 'sourcePath', member.scene.sourcePath], [actor.fieldSources.position, 'objectId', id(9)],
    [actor.declaration, 'propertyPath', '/actors/1'], [actor.declaration, 'sourcePath', scene.sourcePath]]) {
    const before = object[key];
    object[key] = value;
    assert.deepEqual(changes(), ['scenePath', 'actors']);
    object[key] = before;
  }
});

test('no member baseline crosses an interrupted job, project, World, target or backend', () => {
  const a = plan([1]), first = capture(101, a), next = capture(102, a);
  for (const patch of [{ status: 'cancelled' }, { status: 'failed' }, { status: 'running' }, { diagnosticsIncomplete: true },
    { kind: 'build' }, { targetKind: 'scene2d' }, { targetId: id(400) }, { selection: {} },
    { diagnostics: [{ severity: 'error', code: 'build_input_changed', sourcePath: 'documents/test.json', propertyPath: '' }] }]) {
    assert.equal(captureSceneBaseline({ ...owner(101), ...patch }, a, hash), null);
  }
  for (const patch of [{ jobId: first.jobId }, { backendId: 'other' }, { targetId: id(11) }, { worldId: 'Z' }, { projectId: 'B' }]) {
    assert.equal(compareSceneBaselines(first, { ...next, ...patch }), null);
  }
  assert.equal(capture(102, { ...a, kind: 'scene2d' }), null);
  assert.equal(capture(102, plan([1, 1])), null);
  assert.equal(capture(102, { ...a, entrySceneId: id(44) }), null);
  const broken = plan([1, 2]); broken.scenes[1].worldRevision = rev(92);
  assert.equal(capture(102, broken), null);
});

test('all 64 distinct members round-trip as integral Unicode rows within each 4 KiB read', () => {
  const a = plan(Array.from({ length: 32 }, (_, i) => i)), b = plan(Array.from({ length: 32 }, (_, i) => i + 32));
  b.assembly.sourceRevision = rev(500);
  for (const item of [...a.scenes, ...b.scenes]) item.scene.title = '長い名前🌊'.repeat(26);
  const changes = diff(a, b);
  let offset = 0;
  const seen = [];
  do {
    const page = sceneChangesPage(changes, offset);
    assert.ok(Buffer.byteLength(JSON.stringify(page)) <= 4096);
    assert.equal(page.total, 64);
    assert.ok(page.scenes.length && page.scenes.length <= 16);
    assert.equal(page.offset, seen.length); assert.ok(Object.isFrozen(page.scenes[0]));
    seen.push(...page.scenes);
    offset = page.nextOffset;
    assert.ok(offset === null || offset === seen.length);
  } while (offset !== null);
  assert.deepEqual(seen, changes.scenes);
  assert.deepEqual(sceneChangesPage(changes, 64).scenes, []);
  for (const off of [-1, 65, 1.5, 0n]) assert.throws(() => sceneChangesPage(changes, off), { errorCode: 'build_scene_offset_invalid' });
});

test('reject ambiguous identities, impossible histories and bad rows beyond a requested page without invoking accessors', () => {
  const valid = diff(plan([1, 2, 3]), plan([1, 2, 3]));
  for (const patch of [{ extra: true }, { assemblyMoved: 'yes' }, { assemblyMoved: undefined },
    { assemblyPath: 'private.json' }, { backendId: '' }, { targetKind: 'scene2d' }, { jobId: valid.previousJobId },
    { orderChanged: true }, { entrySceneId: id(9) }, { previousEntrySceneId: id(2) }, { inputMapChange: 'removed' },
    { scenes: [] }, { scenes: [valid.scenes[0], valid.scenes[2]] }]) {
    assert.throws(() => sceneChangesPage({ ...valid, ...patch }, 0), invalid);
  }
  for (const patch of [{ change: 'unknown' }, { change: 'removed' }, { sceneId: id(2) }, { title: ' ' }, { title: 'bad\udfff' }, { title: 'x'.repeat(161) },
    { extra: true }, { previousIndex: 1 }, { previousIndex: 8 }, { previousIndex: null },
    { change: 'inputs', changedInputs: ['unknown'] }, { change: 'inputs', changedInputs: ['actors', 'actors'] },
    { change: 'inputs', changedInputs: [] }, { changedInputs: ['resources'] }]) {
    const damaged = structuredClone(valid);
    Object.assign(damaged.scenes[2], patch);
    assert.throws(() => validateSceneChanges(damaged), invalid);
  }
  const large = plan(Array.from({ length: 32 }, (_, i) => i));
  const receipt = structuredClone(diff(large, large));
  const last = receipt.scenes.at(-1);
  for (const changedInputs of [['scene', 'scenePath'], ['scenePath', 'scenePath'], [{ scenePath: null }]]) {
    Object.assign(last, { change: 'inputs', changedInputs });
    assert.throws(() => sceneChangesPage(receipt, 0), invalid);
  }
  Object.assign(last, { change: 'inputs', changedInputs: ['scenePath'] });
  assert.equal(sceneChangesPage(receipt, 0).total, 32);
  let invoked = false;
  Object.defineProperty(receipt.scenes[31], 'title', { get() { invoked = true; } });
  assert.throws(() => sceneChangesPage(receipt, 0), invalid);
  const untrusted = { ...capture(101, large), get jobId() { invoked = true; return id(101); } };
  assert.throws(() => compareSceneBaselines(untrusted, capture(102, large)), invalid);
  assert.equal(invoked, false);
});

test('read uses a single current review, refuses even a well-formed comparison for a different generation', () => {
  const changes = diff(plan([1, 2]), plan([1, 2]));
  const previousPlan = { jobId: changes.previousJobId, backendId, targetId, targetKind: 'project' };
  const job = { ...owner(102), previousPlanJobId: previousPlan.jobId, plan: { kind: 'project', sceneCount: 2, entrySceneId: id(1), sceneChanges: changes } };
  let count = 0;
  const reads = createProjectBuildReads(() => { count++; return { job, previousPlan }; });
  const read = () => reads.readSceneChanges(job.id, previousPlan.jobId);
  assert.deepEqual(read(), changes);
  assert.equal(count, 1);
  job.plan.sceneChanges = { ...changes, jobId: id(899) };
  assert.throws(read, invalid);
  job.plan.sceneChanges = changes;
  job.diagnosticsIncomplete = true;
  assert.throws(read, { errorCode: 'build_scene_changes_unavailable' });
});
