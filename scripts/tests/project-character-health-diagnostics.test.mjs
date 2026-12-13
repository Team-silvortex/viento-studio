import assert from 'node:assert/strict';
import test from 'node:test';
import { GODOT_CHARACTER_HEALTH_SCRIPT as starter, GODOT_CHARACTER_HEALTH_DEFAULTS as defaults } from '../../engine/godot-character-health-script.mjs';
import { inspectProjectCharacterHealthReferences as inspect } from '../../engine/project-character-health-diagnostics.mjs';
import { GODOT4_EXECUTION_ADAPTER as adapter } from '../backends/godot4-adapter.mjs';
import { captureBuildSnapshot } from '../adapters/node-build-snapshot.mjs';
import { scenePhysics2DAuthor } from './helpers/scene-physics2d-author-fixture.mjs';
import { GODOT_ACTION_SCENE_RETRY_SCRIPT as retry } from '../../engine/godot-scene-retry-script.mjs';
import { GODOT_ACTION_SCENE_RESTART_SCRIPT as restart } from '../../engine/godot-scene-restart-script.mjs';
import { GODOT_PROJECT_MENU_SCRIPT as menu } from '../../engine/godot-project-menu-script.mjs';
import { runtimeId, runtimeProject } from './helpers/project-runtime-fixture.mjs';

function fixture(parameters = {}) {
  const { scenes } = runtimeProject({ behavior: true }), [scene] = scenes;
  const { behaviors } = scene, { manifest } = behaviors, [binding] = behaviors.bindings;
  behaviors.sources[0].content = starter;
  binding.parameters = parameters;
  binding.events = [];
  const bodies = scene.actors.map(actor => ({ instanceId: actor.instanceId, kind: 'character' }));
  scene.physics = { document: { bodies } };
  const content = '\ufeff' + JSON.stringify({ bindings: behaviors.bindings }, null, '\t').replaceAll('\n', '\r\n') + '\r\n';
  const document = { record: { id: manifest.objectId, sourcePath: manifest.sourcePath },
    sourcePath: manifest.sourcePath, sourceRevision: manifest.sourceRevision, content };
  return { scene, scenes, behaviors, binding, bodies, document };
}

test('planar and gravity characters can use defaults without requiring a sensor or a feedback consumer', () => {
  const f = fixture();
  assert.deepEqual(inspect(f.scenes), []);
  f.bodies[0].characterMotion = { kind: 'platformer' };
  f.binding.parameters = { ...defaults, health_key: 'stats.player-1.HP', max_health: 1, damage: 1000000 };
  const before = structuredClone(f.scenes);
  assert.deepEqual(inspect(f.scenes), []);
  assert.deepEqual(f.scenes, before);
  assert.equal(inspect([f.scene], [], { project: false })[0].code, 'build_character_health_requires_project');
});

test('health parameter errors locate the exact override in BOM and CRLF source', () => {
  for (const [key, value, issue] of [
    ['max_health', 0, 'parameter'], ['max_health', 1.5, 'parameter'], ['max_health', 1000001, 'parameter'],
    ['damage', -1, 'parameter'], ['damage', '1', 'parameter'], ['damage', false, 'parameter'], ['heal', 7, 'parameter'],
    ['health_key', '', 'key'], ['health_key', 1, 'key'], ['health_key', 'constructor', 'key'], ['health_key', '1hp', 'key'],
    ['damage_event', 'x'.repeat(65), 'event'], ['damage_event', 'health.hurt', 'event'], ['hurt_event', 'hazard.entered', 'event'],
    ['hurt_event', 'health.depleted', 'event'], ['depleted_event', 'health.hurt', 'event'], ['depleted_event', 'prototype', 'event'],
  ]) {
    const f = fixture({ [key]: value });
    const issues = inspect(f.scenes, [f.document]);
    assert.equal(issues.length, 1, key);
    const [row] = issues;
    assert.equal(row.code, 'build_character_health_' + issue);
    assert.equal(row.bindingId, f.binding.bindingId);
    assert.equal(row.instanceId, f.binding.instanceId);
    assert.equal(row.parameter, key);
    assert.equal(row.propertyPath, '/bindings/0/parameters/' + key);
    assert.equal(row.sourceRevision, f.document.sourceRevision);
    assert.ok(Object.isFrozen(issues) && Object.isFrozen(row) && Object.isFrozen(row.sourceRange));
    assert.equal(row.sourceRange.exact, true);
    assert.equal(f.document.content.slice(row.sourceRange.start, row.sourceRange.end), JSON.stringify(value));
  }
});

test('only one controller per actor and one state key per character in a scene, with event names reusable', () => {
  const f = fixture();
  const other = { ...structuredClone(f.binding), bindingId: runtimeId(22), parameters: { health_key: 'other' } };
  f.behaviors.bindings.push(other);
  const [duplicate] = inspect(f.scenes);
  assert.equal(duplicate.code, 'build_character_health_player');
  assert.equal(duplicate.propertyPath, '/bindings/1/instanceId');
  other.instanceId = f.bodies[1].instanceId;
  assert.deepEqual(inspect(f.scenes), []);
  other.parameters.health_key = defaults.health_key;
  const [key] = inspect(f.scenes);
  assert.equal(key.code, 'build_character_health_key');
  assert.equal(key.propertyPath, '/bindings/1/parameters/health_key');
  delete other.parameters.health_key;
  assert.equal(inspect(f.scenes)[0].reason, 'duplicate');
  f.behaviors.bindings.pop();
  const next = structuredClone(f.scene);
  next.scene.objectId = runtimeId(32);
  assert.deepEqual(inspect([f.scene, next]), []);
});

test('player diagnostics point at the bound instance, ignoring unrelated actors', () => {
  for (const change of [
    f => { delete f.scene.physics; }, f => { f.bodies[0].kind = 'sensor'; },
    f => { f.bodies[0].kind = 'static'; }, f => { f.bodies.shift(); }, f => { f.scene.actors.shift(); },
  ]) {
    const f = fixture(); change(f);
    const [issue] = inspect(f.scenes, [f.document]);
    assert.equal(issue.code, 'build_character_health_player');
    assert.equal(issue.propertyPath, '/bindings/0/instanceId');
    assert.equal(f.document.content.slice(issue.sourceRange.start, issue.sourceRange.end), JSON.stringify(f.binding.instanceId));
  }
});

test('only a unique, bound, exact official source triggers health checks', () => {
  for (const change of [
    f => { f.behaviors.sources[0].content += '\n'; }, f => { f.behaviors.sources[0].content = '\ufeff' + starter; },
    f => { f.behaviors.sources[0].content = starter.replaceAll('\n', '\r\n'); },
    f => { f.behaviors.sources.push(structuredClone(f.behaviors.sources[0])); }, f => { f.behaviors.language = 'rust'; },
    f => { f.behaviors.backendId = 'org.viento.custom'; }, f => { f.binding.implementation.sourceObjectId = runtimeId(98); },
  ]) {
    const f = fixture({ health_key: '' }); change(f);
    assert.deepEqual(inspect(f.scenes), []);
    assert.deepEqual(inspect(f.scenes, [], { project: false }), []);
  }
});

test('stale or duplicated sources cannot supply locations and getters are never called', () => {
  const f = fixture({ max_health: 0 });
  for (const docs of [[f.document, f.document], [{ ...f.document, sourcePath: 'other.json' }], [{ ...f.document, sourceRevision: null }]]) {
    assert.equal(Object.hasOwn(inspect(f.scenes, docs)[0], 'sourceRange'), false);
  }
  let calls = 0;
  Object.defineProperty(f.binding.parameters, 'damage', { enumerable: true, get() { calls++; return 1; } });
  const invalid = { errorCode: 'build_character_health_invalid' };
  assert.throws(() => inspect(f.scenes), invalid);
  assert.throws(() => inspect(Array(1)), invalid);
  assert.throws(() => inspect(Array(33).fill(f.scene)), invalid);
  assert.equal(calls, 0);
});

function addReset(f, source, parameters, sameScene) {
  const scene = sameScene ? f.scene : f.scenes[1];
  if (!sameScene) {
    scene.behaviors = { ...f.behaviors, bindings: [], sources: [], manifest: {
      ...f.behaviors.manifest, objectId: runtimeId(40), sourcePath: 'documents/failure.json',
    } };
  }
  const { manifest, bindings, sources } = scene.behaviors;
  sources.push({ ...f.behaviors.sources[0], objectId: runtimeId(41), content: source });
  const binding = { ...structuredClone(f.binding), bindingId: runtimeId(42), parameters };
  binding.implementation.sourceObjectId = runtimeId(41);
  bindings.push(binding);
  const content = JSON.stringify({ bindings }, null, 2);
  const doc = { record: { id: manifest.objectId }, sourcePath: manifest.sourcePath, sourceRevision: manifest.sourceRevision, content };
  return { doc, binding };
}

test('explicit retry and restart defaults are checked against the destination even when it appears later', () => {
  for (const sameScene of [true, false]) {
    const f = fixture(), parameters = sameScene ? {} : { target_scene_id: f.scene.scene.objectId };
    const { binding, doc } = addReset(f, sameScene ? restart : retry, parameters, sameScene);
    const scenes = [...f.scenes].reverse();
    const [issue] = inspect(scenes, [doc]);
    assert.equal(issue.code, 'build_character_health_reset');
    assert.equal(issue.bindingId, binding.bindingId);
    assert.equal(issue.sourcePath, doc.sourcePath);
    assert.equal(issue.propertyPath, '/bindings/' + Number(sameScene) + '/parameters/state_values_json');
    assert.equal(issue.sourceRange.exact, false);
    f.binding.parameters.max_health = 100;
    assert.deepEqual(inspect(scenes), []);
    for (const health of [-1, 1.5, '1', true, 101]) {
      parameters.state_values_json = JSON.stringify({ health });
      assert.equal(inspect(scenes)[0].code, 'build_character_health_reset');
    }
    for (const text of ['{}', '{"health":0}', '{"health":100}', '{"score":-1}', 'malformed']) {
      parameters.state_values_json = text;
      assert.deepEqual(inspect(scenes), []);
    }
    parameters.state_values_json = '{"health":101}';
    const sources = scenes[sameScene ? 1 : 0].behaviors.sources;
    sources.at(-1).content += '\n';
    assert.deepEqual(inspect(scenes), []);
  }
});

test('menu retry and restart check only written health keys with an exact menu location', () => {
  for (const sameScene of [true, false]) {
    const f = fixture({ health_key: 'player.hp', max_health: 4 });
    const item = { id: 'again', label: 'Try again', ...(sameScene ? { command: 'restart' }
      : { command: 'retry', targetSceneId: f.scene.scene.objectId }) };
    const items = values => JSON.stringify([{ id: 'exit', label: 'Exit', command: 'finish' }, { ...item, values }]);
    const parameters = { items_json: items({ 'player.hp': 5 }) };
    const { doc } = addReset(f, menu, parameters, sameScene);
    const [issue] = inspect(f.scenes, [doc]);
    assert.equal(issue.code, 'build_character_health_reset');
    assert.equal(issue.parameter, 'items_json');
    assert.equal(issue.sourceRange.exact, true);
    assert.equal(doc.content.slice(issue.sourceRange.start, issue.sourceRange.end), JSON.stringify(parameters.items_json));
    for (const values of [undefined, {}, { health: 100 }, { 'player.hp': 4 }, { 'player.hp': 0 }]) {
      parameters.items_json = items(values);
      assert.deepEqual(inspect(f.scenes), []);
    }
  }
});

test('assembly capture and Godot generation both check the original settings and player', async t => {
  const f = await scenePhysics2DAuthor(t), file = 'documents/behaviors/demo.json';
  await f.script('checkpoint', starter);
  await f.edit(file, manifest => { manifest.bindings[0].parameters = { max_health: 2 }; });
  const result = await captureBuildSnapshot(f.author, f.assemblyId);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const { plan } = result;
  await adapter.generate(plan);
  await assert.rejects(adapter.generate(plan.scenes[0]), { errorCode: 'build_character_health_requires_project' });
  const bad = structuredClone(plan);
  bad.scenes[0].behaviors.bindings[0].parameters.damage_event = defaults.depleted_event;
  await assert.rejects(adapter.generate(bad), { errorCode: 'build_character_health_event' });
  await f.script('sensor', restart);
  const reset = await captureBuildSnapshot(f.author, f.assemblyId);
  assert.equal(reset.ok, false);
  assert.equal(reset.diagnostics[0].code, 'build_character_health_reset');
  assert.equal(reset.diagnostics[0].propertyPath, '/bindings/1/parameters/state_values_json');
  await f.edit(file, manifest => { manifest.bindings[0].parameters.max_health = -5; });
  const rejected = await captureBuildSnapshot(f.author, f.assemblyId);
  assert.equal(rejected.ok, false);
  const [issue] = rejected.diagnostics;
  assert.equal(issue.code, 'build_character_health_parameter');
  assert.equal(issue.sourcePath, file);
  assert.equal(issue.propertyPath, '/bindings/0/parameters/max_health');
  assert.equal(issue.sourceRange.exact, true);
});
