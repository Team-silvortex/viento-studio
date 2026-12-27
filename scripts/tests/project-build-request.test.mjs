import test from 'node:test';
import assert from 'node:assert/strict';
import { checkBuildRequest } from '../../engine/project-build-request.mjs';
import { bindBuildRun, captureBuildTask } from '../../engine/project-build-run.mjs';

const id = '33333333-3333-4333-8333-333333333333';
const revision = 'sha256:' + 'a'.repeat(64);
const invalid = { errorCode: 'build_request_invalid' };

test('each document family routes its own slots and rejects unrelated author identities', () => {
  for (const family of ['case', 'suite', 'physics-case', 'physics-replay', 'assembly']) {
    const assembly = family === 'assembly';
    for (const operation of ['list', 'load', 'save']) {
      const binding = assembly ? { worldId: id, baseRevision: revision } : { sceneId: id, sceneVersion: revision };
      const fields = operation === 'list' ? assembly ? {} : { sceneId: id }
        : operation === 'load' ? { documentId: id }
          : { ...binding, content: '{}', documentId: id, expectedVersion: revision, sourcePath: 'cases/one.json', documentType: family };
      const payload = { action: family + '-' + operation, ...fields };
      const result = checkBuildRequest(payload);
      assert.deepEqual(result.document, { family, operation });
      assert.ok(Object.isFrozen(result.document));
      assert.equal(result.payload, payload);
      assert.throws(() => checkBuildRequest({ ...payload, [assembly ? 'sceneId' : 'worldId']: id }), invalid);
      assert.throws(() => checkBuildRequest({ ...payload, buildId: id }), invalid);
    }
  }
  const inspection = checkBuildRequest({ action: 'assembly-input-inspect', worldId: id, baseRevision: revision,
    documentId: id, expectedVersion: revision, inputMapId: id });
  assert.deepEqual(inspection.document, { family: 'assembly', operation: 'inspectInputs' });
});

test('a target review is captured once and cannot be supplied as an execution or save parameter', () => {
  const selection = { worldId: id, revision, objectId: id, sourceRevision: revision };
  const plan = { action: 'plan', targetId: id, selection };
  const input = checkBuildRequest(plan);
  assert.equal(input.document, null);
  assert.notEqual(input.payload.selection, selection);
  for (const action of ['build', 'run', 'case-save', 'suite-run', 'assembly-input-inspect']) {
    assert.throws(() => checkBuildRequest({ ...plan, action }), invalid);
  }
  assert.throws(() => checkBuildRequest({ ...plan, sceneId: id }), invalid);
  selection.objectId = 'changed';
  assert.equal(input.payload.selection.objectId, id);
  assert.throws(() => checkBuildRequest(plan), invalid);
  for (const unknown of [null, {}, [], { action: 'other' }, { action: 'run', targetId: id }]) {
    assert.throws(() => checkBuildRequest(unknown), invalid);
  }
});

test('non-document actions never select a document service', () => {
  for (const action of ['plan', 'build', 'run', 'cancel', 'inspect', 'inspect-project', 'select-project',
    'tool-check', 'suite-run', 'suite-report']) {
    assert.equal(checkBuildRequest({ action }).document, null);
    assert.throws(() => checkBuildRequest({ action, content: 'invalid' }), invalid);
  }
});

test('capture detaches input before waiting and frozen-build admission remains a separate step', () => {
  const released = { left: false, right: false, up: false, down: false };
  const controlProgram = { format: 'viento-runtime-control', schemaVersion: 1, fixedDelta: 0.25,
    steps: [{ ...released, right: true }, { ...released }] };
  const request = { action: 'run', mode: 'headless', buildId: id, controlProgram };
  const captured = captureBuildTask(checkBuildRequest(request).payload);
  request.buildId = 'other';
  request.controlProgram.steps[0].right = false;
  assert.equal(captured.buildId, id);
  assert.equal(captured.controlProgram.steps[0].right, true);
  assert.throws(() => bindBuildRun(captured, { build: null }), { errorCode: 'build_artifact_missing' });
  assert.throws(() => bindBuildRun({ mode: 'playtest', buildId: id }, { build: { targetKind: 'project' }, playtest: false }),
    { errorCode: 'runtime_playtest_unsupported' });
  assert.throws(() => captureBuildTask({ ...captured, mode: 'window' }), { errorCode: 'runtime_control_mode' });
  assert.throws(() => captureBuildTask({ ...captured, physicsControlProgram: {} }), { errorCode: 'runtime_physics2d_input_invalid' });
  assert.throws(() => captureBuildTask({ ...captured, physicsReplayCase: {} }), { errorCode: 'runtime_physics2d_case_invalid' });
  assert.throws(() => captureBuildTask({ ...captured, runtimeCaseSceneId: id }), { errorCode: 'runtime_case_scene_mismatch' });
  assert.throws(() => captureBuildTask({ ...captured, physicsReplaySceneId: id }), { errorCode: 'runtime_physics_replay_scene_mismatch' });
});
