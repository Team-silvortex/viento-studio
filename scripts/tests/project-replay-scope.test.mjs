import test from 'node:test';
import assert from 'node:assert/strict';
import { physicsReplayScope, projectReplayScope, runtimeCaseBinding } from '../../engine/project-replay-scope.mjs';

const id = n => 'aaaaaaaa-aaaa-4aaa-8aaa-' + String(n).padStart(12, '0');
function fixture() {
  const scene = { id: id(1), sourcePath: 'scenes/one.json' };
  const build = {
    id: 'first', snapshotId: 'snapshot', targetKind: 'project', sceneCount: 1,
    planSchemaVersion: 1, controlPlanSchemaVersion: 2, controlReplayAvailable: true,
    controlSceneId: scene.id, entrySceneId: scene.id, controlSourcePath: scene.sourcePath,
    controlActorCount: 2, controlTargets: [2, 3].map(n => ({ name: 'Actor', instanceId: id(n), objectId: id(4) })),
    scenes: [{ sceneId: scene.id, sourceRevision: 'entry' }],
    physicsReplayAvailable: true, physicsReplayInstancesAvailable: true,
  };
  const backend = { id: 'org.viento.godot4', capabilities: ['runtime.control-replay', 'project.control-replay',
    'project.runtime-case', 'physics.observe2d', 'physics.input-replay-instances2d'] };
  return { backend, build, headless: true, project: true, backendIdentity: 'host', targetId: id(5), scene };
}

test('global input can check distinct instances without granting per-instance input', () => {
  const state = fixture();
  const scope = projectReplayScope(state);
  assert.equal(scope.control, true);
  assert.equal(scope.instances, false);
  assert.equal(scope.controlPlan, null);
  assert.deepEqual(scope.controlTargets, []);
  assert.deepEqual(scope.casePlan.actors, [2, 3].map(n => ({ instanceId: id(n), objectId: id(4) })));
  assert.deepEqual(scope.casePlan.scene, { objectId: id(1), sourcePath: 'scenes/one.json' });
  state.backend.capabilities.push('runtime.control-replay.instances');
  const both = projectReplayScope(state);
  assert.deepEqual(both.controlPlan, scope.casePlan);
  assert.equal(both.controlTargets.length, 2);
  state.backend.capabilities = state.backend.capabilities.filter(c => c !== 'project.runtime-case');
  assert.equal(projectReplayScope(state).casePlan, null);
  assert.deepEqual(projectReplayScope(state).controlPlan, scope.casePlan);
});

test('a partial, duplicate or malformed frozen target list cannot produce either plan', () => {
  for (const change of [
    b => b.controlTargets.pop(), b => { b.controlTargets[1].instanceId = id(2); },
    b => { b.controlTargets[0].objectId = ''; }, b => { b.controlTargets[1].name = null; },
  ]) {
    const state = fixture();
    state.backend.capabilities.push('runtime.control-replay.instances');
    change(state.build);
    const result = projectReplayScope(state);
    assert.equal(result.controlPlan, null);
    assert.equal(result.casePlan, null);
    assert.deepEqual(result.controlTargets, []);
  }
});

test('a project entry cannot inherit scene capabilities or the wrong frozen source', () => {
  for (const change of [
    s => { s.build.controlSceneId = id(6); }, s => { s.headless = false; },
    s => { s.backend.capabilities = ['runtime.control-replay']; },
    s => { s.build.controlSourcePath = '../scenes/other.json'; }, s => { s.build.controlActorCount = 129; },
    s => { s.build = null; },
  ]) {
    const state = fixture(); change(state);
    const scope = projectReplayScope(state);
    assert.equal(scope.control, false);
    assert.equal(scope.casePlan, null);
  }
  const scene = { ...fixture(), project: false, build: null, plan: { actorCount: 8, behaviorBindingCount: 1 } };
  assert.equal(projectReplayScope(scene).actorCount, 8);
  assert.equal(projectReplayScope(scene).sceneSupported, false);
  assert.equal(projectReplayScope({ ...scene, plan: null }).sceneSupported, true);
});

test('a case binding follows frozen project, backend and snapshot, independently of scene drafts', () => {
  const state = fixture();
  const initial = runtimeCaseBinding(state);
  assert.equal(initial.sceneId, state.build.entrySceneId);
  assert.equal(initial.frozenSceneVersion, 'entry');
  for (const change of [
    s => { s.targetId = id(6); }, s => { s.backendIdentity = 'replacement'; },
    s => { s.build.id = 'next'; }, s => { s.build.snapshotId = 'new'; }, s => { s.build.controlSceneId = id(7); },
  ]) {
    const next = fixture(); change(next);
    assert.notEqual(runtimeCaseBinding(next).contextKey, initial.contextKey);
  }
  assert.deepEqual(runtimeCaseBinding({ ...state, project: false }), {
    sceneId: state.scene.id, project: false, contextKey: 'scene', frozenSceneVersion: '',
  });
});

test('physics controls require the observed project, a single scene and headless support', () => {
  const state = fixture();
  assert.deepEqual(physicsReplayScope(state), { available: true, supported: true, instances: true });
  state.build.sceneCount = 2;
  assert.equal(physicsReplayScope(state).supported, false);
  state.build.sceneCount = 1;
  state.backend.capabilities = ['physics.observe2d'];
  assert.equal(physicsReplayScope(state).instances, false);
  for (const override of [{ project: false }, { headless: false }, { build: null }, { backend: { id: 'another' } }]) {
    assert.equal(physicsReplayScope({ ...state, ...override }).available, false);
  }
});
