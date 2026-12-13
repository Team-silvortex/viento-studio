import assert from 'node:assert/strict';
import test from 'node:test';
import { GODOT_PLATFORMER_COURSE_SCRIPT as starter, GODOT_PLATFORMER_COURSE_DEFAULTS as defaults } from '../../engine/godot-platformer-course-script.mjs';
import { inspectProjectPlatformerCourseReferences as inspect } from '../../engine/project-platformer-course-diagnostics.mjs';
import { SCENE_RESTART_CAPABILITY, sceneRestartCapabilities } from '../../engine/scene-restart-capability.mjs';
import { PROJECT_PAUSE_CAPABILITY, scenePauseCapabilities } from '../../engine/scene-pause-capability.mjs';
import { validateProjectAssemblyPlan } from '../../engine/project-assembly-plan-contract.mjs';
import { GODOT4_EXECUTION_ADAPTER as adapter } from '../backends/godot4-adapter.mjs';
import { captureBuildSnapshot } from '../adapters/node-build-snapshot.mjs';
import { scenePhysics2DCharacterMotionAuthor } from './helpers/scene-physics2d-character-motion-author-fixture.mjs';
import { runtimeId, runtimeProject } from './helpers/project-runtime-fixture.mjs';

function fixture(parameters = {}) {
  const { scenes } = runtimeProject({ behavior: true }), [scene] = scenes;
  const { behaviors } = scene, { manifest } = behaviors, [binding] = behaviors.bindings;
  behaviors.sources[0].content = starter;
  binding.parameters = parameters;
  binding.events = [];
  const bodies = scene.actors.map(actor => ({ instanceId: actor.instanceId, kind: 'character', characterMotion: { kind: 'platformer' } }));
  scene.physics = { document: { bodies } };
  const content = '\ufeff' + JSON.stringify({ bindings: behaviors.bindings }, null, '\t').replaceAll('\n', '\r\n') + '\r\n';
  const document = { record: { id: manifest.objectId, sourcePath: manifest.sourcePath },
    sourcePath: manifest.sourcePath, sourceRevision: manifest.sourceRevision, content };
  return { scene, scenes, behaviors, binding, bodies, document };
}

test('course admission applies defaults and accepts an empty destination or another assembly member', () => {
  const f = fixture();
  assert.deepEqual(inspect([f.scene]), []);
  f.binding.parameters = { ...defaults, spawn_x: -1000000, target_scene_id: f.scenes[1].scene.objectId };
  const before = structuredClone(f.scenes);
  assert.deepEqual(inspect(f.scenes), []);
  assert.deepEqual(f.scenes, before);
  assert.deepEqual(sceneRestartCapabilities(f.behaviors), [SCENE_RESTART_CAPABILITY]);
  assert.deepEqual(scenePauseCapabilities(f.behaviors), [PROJECT_PAUSE_CAPABILITY]);
});

test('exact author fields receive the failing coordinate, edge, scalar or target diagnostic', () => {
  for (const [key, value, issue] of [
    ['checkpoint_x', '300', 'parameter'], ['spawn_x', false, 'parameter'], ['speed', 42, 'parameter'],
    ['zone_width', 0, 'parameter'], ['zone_height', -1, 'parameter'], ['spawn_y', 1000001, 'parameter'],
    ['finish_x', defaults.checkpoint_x + defaults.zone_width, 'overlap'], ['zone_width', 468, 'overlap'],
    ['spawn_y', defaults.fall_y, 'fall'], ['fall_y', 488, 'fall'], ['checkpoint_y', 512, 'fall'],
    ['finish_y', 512, 'fall'], ['zone_height', 320, 'fall'],
    ['target_scene_id', false, 'target'], ['target_scene_id', runtimeId(91), 'target'],
    ['target_scene_id', fixture().scene.scene.objectId, 'target'],
  ]) {
    const f = fixture({ [key]: value });
    const rows = inspect(f.scenes, [f.document]);
    assert.equal(rows.length, 1, key);
    const [row] = rows;
    assert.equal(row.code, 'build_platformer_course_' + issue, key);
    assert.equal(row.parameter, key);
    assert.equal(row.instanceId, f.binding.instanceId);
    assert.equal(row.bindingId, f.binding.bindingId);
    assert.equal(row.sourceRevision, f.document.sourceRevision);
    assert.equal(row.sourcePath, f.document.sourcePath);
    assert.equal(row.propertyPath, '/bindings/0/parameters/' + key);
    assert.ok(Object.isFrozen(rows) && Object.isFrozen(row) && Object.isFrozen(row.sourceRange));
    assert.equal(row.sourceRange.exact, true);
    assert.equal(f.document.content.slice(row.sourceRange.start, row.sourceRange.end), JSON.stringify(value));
  }
});

test('a course needs gravity and a safe original spawn on the exact bound character', () => {
  for (const change of [
    f => { delete f.scene.physics; }, f => { f.bodies[0].kind = 'static'; },
    f => { delete f.bodies[0].characterMotion; }, f => { f.bodies.shift(); },
  ]) {
    const f = fixture(); change(f);
    const [row] = inspect(f.scenes, [f.document]);
    assert.equal(row.code, 'build_platformer_course_player');
    assert.equal(row.propertyPath, '/bindings/0/instanceId');
    assert.equal(f.document.content.slice(row.sourceRange.start, row.sourceRange.end), JSON.stringify(f.binding.instanceId));
  }
  const f = fixture();
  f.scene.actors[0].position[1] = defaults.fall_y;
  const [row] = inspect(f.scenes, [f.document]);
  assert.equal(row.code, 'build_platformer_course_fall');
  assert.equal(row.parameter, 'fall_y');
  assert.equal(row.sourceRange.exact, false);
  assert.equal(row.sourceRange.propertyPath, '/bindings/0/parameters');
});

test('player ownership uses the instance ID and allows separate uses of the same character', () => {
  const f = fixture(), copy = structuredClone(f.binding);
  copy.bindingId = runtimeId(22);
  f.behaviors.bindings.push(copy);
  assert.equal(inspect(f.scenes)[0].reason, 'duplicate');
  copy.instanceId = f.scene.actors[1].instanceId;
  assert.deepEqual(inspect(f.scenes), []);
});

test('an unbound, ambiguous or modified script never acquires course semantics', () => {
  for (const change of [
    f => { f.behaviors.sources[0].content += '\n'; }, f => { f.behaviors.sources[0].content = '\ufeff' + starter; },
    f => { f.behaviors.sources[0].content = starter.replaceAll('\n', '\r\n'); },
    f => { f.behaviors.sources.push(structuredClone(f.behaviors.sources[0])); },
    f => { f.behaviors.language = 'rust'; }, f => { f.behaviors.backendId = 'org.viento.custom'; },
    f => { f.binding.implementation.sourceObjectId = runtimeId(98); },
  ]) {
    const f = fixture({ zone_width: 0 }); change(f);
    assert.deepEqual(inspect(f.scenes), []);
    assert.deepEqual(sceneRestartCapabilities(f.behaviors), []);
    assert.deepEqual(scenePauseCapabilities(f.behaviors), []);
  }
});

test('ambiguous and stale documents never supply an editor range', () => {
  const f = fixture({ zone_width: 0 });
  for (const docs of [[f.document, f.document], [{ ...f.document, sourcePath: 'other.json' }], [{ ...f.document, sourceRevision: null }]]) {
    assert.equal(Object.hasOwn(inspect(f.scenes, docs)[0], 'sourceRange'), false);
  }
});

test('inspection reads only bounded data properties without invoking getters', () => {
  const f = fixture();
  let calls = 0;
  Object.defineProperty(f.binding.parameters, 'fall_y', { enumerable: true, get() { calls++; return 40; } });
  const invalid = { errorCode: 'build_platformer_course_invalid' };
  assert.throws(() => inspect(f.scenes), invalid);
  assert.throws(() => inspect(Array(1)), invalid);
  assert.throws(() => inspect(Array(33).fill(f.scene)), invalid);
  assert.equal(calls, 0);
});

test('more than 256 issues retain bounded diagnostics with a precise omitted count', () => {
  const f = fixture({ zone_width: 0 });
  const rows = inspect(Array(32).fill(f.scene).map(scene => {
    const copy = structuredClone(scene);
    copy.behaviors.bindings = Array(5).fill(f.binding);
    return copy;
  }));
  assert.equal(rows.length, 256);
  assert.equal(rows.at(-1).code, 'build_platformer_course_limit');
  assert.equal(rows.at(-1).omittedCount, 32 * 9 - 255);
});

test('saved assembly plans admit a valid target and reject bad course configuration before generation', async t => {
  const f = await scenePhysics2DCharacterMotionAuthor(t);
  const path = 'documents/behaviors/demo.json';
  await f.script('checkpoint', starter);
  await f.edit(path, manifest => { manifest.bindings[0].parameters.target_scene_id = f.sceneIds[1]; });
  const result = await captureBuildSnapshot(f.author, f.assemblyId);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const { plan } = result;
  assert.doesNotThrow(() => validateProjectAssemblyPlan(plan));
  for (const capability of [SCENE_RESTART_CAPABILITY, PROJECT_PAUSE_CAPABILITY]) {
    assert.ok(plan.scenes[0].requiredCapabilities.includes(capability));
    assert.ok(plan.requiredCapabilities.includes(capability));
    const copy = structuredClone(plan);
    for (const item of [copy, copy.scenes[0]]) item.requiredCapabilities = item.requiredCapabilities.filter(c => c !== capability);
    assert.throws(() => validateProjectAssemblyPlan(copy), { errorCode: 'build_assembly_invalid' });
  }
  const generated = await adapter.generate(plan);
  assert.ok(generated.backend.capabilities.includes(PROJECT_PAUSE_CAPABILITY));
  assert.ok(generated.backend.capabilities.includes(SCENE_RESTART_CAPABILITY));
  const bad = structuredClone(plan);
  bad.scenes[0].behaviors.bindings[0].parameters.target_scene_id = f.sceneIds[0];
  await assert.rejects(adapter.generate(bad), { errorCode: 'build_platformer_course_target' });
  const noGravity = structuredClone(plan);
  delete noGravity.scenes[0].physics.document.bodies[0].characterMotion;
  await assert.rejects(adapter.generate(noGravity), { errorCode: 'build_platformer_course_player' });
  await f.edit(path, manifest => { manifest.bindings[0].parameters.spawn_y = defaults.fall_y; });
  const rejected = await captureBuildSnapshot(f.author, f.assemblyId);
  assert.equal(rejected.ok, false);
  const [row] = rejected.diagnostics;
  assert.equal(row.code, 'build_platformer_course_fall');
  assert.equal(row.sourcePath, path);
  assert.equal(row.sourceRange.exact, true);
});
