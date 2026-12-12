import test from 'node:test';
import assert from 'node:assert/strict';
import { validateGameProgressRuntimeAnchor, selectGameProgressRuntimeEntries } from '../../engine/game-progress-runtime.mjs';
import { createProjectSharedState } from '../../engine/project-shared-state.mjs';
import { sharedStateProject, stateOrigin } from './helpers/project-shared-state-fixture.mjs';
import { runtimeId } from './helpers/project-runtime-fixture.mjs';

function fixture() {
  const plan = sharedStateProject(); plan.projectId = runtimeId(99);
  for (const scene of plan.scenes) scene.projectId = plan.projectId;
  const scene = plan.scenes[0], binding = scene.behaviors.bindings[0];
  const profile = { format: 'viento-game-progress-profile', schemaVersion: 1, gameId: plan.projectId, assemblyId: plan.assembly.objectId,
    slotId: 'main', contentVersion: 1, keys: ['best_score', 'flag', 'label'] };
  const state = createProjectSharedState();
  for (const [key, value] of [['best_score', 0], ['flag', false], ['label', '旅人🌿'], ['session_only', 9]])
    state.apply({ operation: 'set', key, value, revision: state.revision + 1, origin: stateOrigin(scene) });
  const anchor = { visitIndex: 1, sceneId: scene.scene.objectId, bindingId: binding.bindingId, instanceId: binding.instanceId,
    objectId: binding.objectId, stateRevision: state.revision };
  return { profile, anchor, plan, project: { assemblyId: profile.assemblyId, activeSceneId: scene.scene.objectId,
    visits: [{ index: 1, sceneId: scene.scene.objectId, phase: 'ready', elapsedSeconds: 0 }], sharedState: state.snapshot() } };
}
test('checkpoint selection uses admitted scalar values, filters session keys and detaches results', () => {
  const f = fixture(), result = selectGameProgressRuntimeEntries(f);
  assert.deepEqual(result, [{ key: 'best_score', value: 0 }, { key: 'flag', value: false }, { key: 'label', value: '旅人🌿' }]);
  assert.ok(Object.isFrozen(result) && result.every(Object.isFrozen));
  f.project.sharedState.entries[0].value = 77;
  assert.equal(result[0].value, 0);
});
test('only the current ready visit, exact state revision and frozen binding can save', () => {
  const edits = [f => f.anchor.stateRevision--, f => f.anchor.stateRevision++, f => f.anchor.visitIndex++,
    f => f.anchor.bindingId = runtimeId(85), f => f.anchor.instanceId = runtimeId(86), f => f.anchor.objectId = runtimeId(87),
    f => f.project.visits[0].phase = 'finished', f => f.project.activeSceneId = runtimeId(88),
    f => f.project.visits = [], f => f.project.sharedState.entries[0].revision = 1024];
  for (const edit of edits) { const f = fixture(); edit(f); assert.throws(() => selectGameProgressRuntimeEntries(f), { errorCode: 'game_progress_runtime_anchor_invalid' }); }
});
test('profile identity is bound to the actual frozen project and assembly', () => {
  for (const key of ['gameId', 'assemblyId']) { const f = fixture(); f.profile[key] = runtimeId(89); assert.throws(() => selectGameProgressRuntimeEntries(f), { errorCode: 'game_progress_runtime_identity_mismatch' }); }
});
test('no values, paths, malformed identifiers or executable properties cross the anchor', () => {
  for (const extra of [{ entries: [] }, { dataRoot: '/tmp' }, { revision: 1 }]) assert.throws(() => validateGameProgressRuntimeAnchor({ ...fixture().anchor, ...extra }));
  for (const value of [-1, 1.2, 1025, Infinity]) assert.throws(() => validateGameProgressRuntimeAnchor({ ...fixture().anchor, stateRevision: value }));
  let evaluated = 0; const f = fixture(); Object.defineProperty(f.anchor, 'stateRevision', { enumerable: true, get() { evaluated++; return 4; } });
  assert.throws(() => validateGameProgressRuntimeAnchor(f.anchor)); assert.equal(evaluated, 0);
  const g = fixture(); Object.defineProperty(g.project, 'sharedState', { enumerable: true, get() { evaluated++; return {}; } });
  assert.throws(() => selectGameProgressRuntimeEntries(g)); assert.equal(evaluated, 0);
});
test('a current revision-zero checkpoint may intentionally replace selected entries with empty data', () => {
  const f = fixture(); f.anchor.stateRevision = 0; f.project.sharedState = createProjectSharedState().snapshot();
  assert.deepEqual(selectGameProgressRuntimeEntries(f), []);
});
