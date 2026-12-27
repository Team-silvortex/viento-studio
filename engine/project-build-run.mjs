import { createError } from './service-error.mjs';
import { projectRuntimeUuid as uuid } from './project-runtime-contracts.mjs';
import { checkExecutionBackendSupport } from './backend-capabilities.mjs';
import { validateSceneControlProgram, validateSceneControlPlan } from './scene-control-program.mjs';
import { validateProjectPhysics2DInputReplay } from './project-physics2d-input-replay.mjs';
import { validateProjectPhysics2DReplayCase } from './project-physics2d-replay-case.mjs';
import { validateProjectPhysics2DReplayPlan } from './project-physics2d-replay-contract.mjs';
import { validateRuntimeCase, validateRuntimeCasePlan } from './runtime-verification-case.mjs';

const fail = (code, message, status = 400) => createError(status, message, {}, code);

// Validate and detach request data before the host awaits a tool probe.
// The general action shape has already been checked by checkBuildRequest.
export function captureBuildTask(payload) {
  if (Object.hasOwn(payload, 'runtimeCaseSceneId') && (!uuid(payload.runtimeCaseSceneId) || !Object.hasOwn(payload, 'runtimeCase'))) {
    throw fail('runtime_case_scene_mismatch', 'A scene binding requires a runtime case and a valid scene identity.', 422);
  }
  if (Object.hasOwn(payload, 'physicsReplaySceneId') && (!uuid(payload.physicsReplaySceneId) || !Object.hasOwn(payload, 'physicsControlProgram') && !Object.hasOwn(payload, 'physicsReplayCase'))) {
    throw fail('runtime_physics_replay_scene_mismatch', 'A physics replay scene binding requires its input program and a valid scene identity.', 422);
  }
  let controlProgram, runtimeCase, physicsControlProgram, physicsReplayCase;
  if (Object.hasOwn(payload, 'physicsReplayCase')) {
    if (['physicsControlProgram', 'controlProgram', 'runtimeCase'].some(key => Object.hasOwn(payload, key)))
      throw fail('runtime_physics2d_case_invalid', 'Select only one replay or verification program.');
    try { physicsReplayCase = validateProjectPhysics2DReplayCase(payload.physicsReplayCase); }
    catch (error) { throw fail(error.errorCode || 'runtime_physics2d_case_invalid', 'Invalid physics verification case.'); }
    if (payload.mode !== 'headless') throw fail('runtime_physics2d_input_unsupported', 'Physics verification requires headless mode.', 422);
  }
  if (Object.hasOwn(payload, 'physicsControlProgram')) {
    if (Object.hasOwn(payload, 'controlProgram') || Object.hasOwn(payload, 'runtimeCase'))
      throw fail('runtime_physics2d_input_invalid', 'Select only one replay or verification program.');
    try { physicsControlProgram = validateProjectPhysics2DInputReplay(payload.physicsControlProgram); }
    catch { throw fail('runtime_physics2d_input_invalid', 'Invalid physics input replay program.'); }
    if (payload.mode !== 'headless') throw fail('runtime_physics2d_input_unsupported', 'Physics input replay requires a finite headless run.', 422);
  }
  if (Object.hasOwn(payload, 'runtimeCase')) {
    try { runtimeCase = validateRuntimeCase(payload.runtimeCase); }
    catch (error) { throw fail(error.errorCode || 'runtime_case_invalid', 'Invalid runtime verification case.', error.errorCode === 'runtime_case_limit' ? 422 : 400); }
    if (Object.hasOwn(payload, 'controlProgram')) throw fail('runtime_case_invalid', 'Select either a verification case or a control program.');
    if (payload.mode !== 'headless') throw fail('runtime_case_unsupported', 'Runtime verification requires headless mode.', 422);
  }
  if (Object.hasOwn(payload, 'controlProgram')) {
    try { controlProgram = validateSceneControlProgram(payload.controlProgram); }
    catch (error) {
      throw fail(error.errorCode === 'runtime_control_limit' ? 'runtime_control_limit' : 'runtime_control_invalid',
        'Invalid finite control replay program.', error.errorCode === 'runtime_control_limit' ? 422 : 400);
    }
    if (payload.mode !== 'headless') throw fail('runtime_control_mode', 'Control replay requires headless mode.', 422);
  }
  // Capture request scalars and validated values before awaiting host state.
  // Callers cannot change the job after ownership admission begins.
  return { ...payload, ...(controlProgram ? { controlProgram } : {}), ...(runtimeCase ? { runtimeCase } : {}),
    ...(physicsControlProgram && !physicsReplayCase ? { physicsControlProgram } : {}),
    ...(physicsReplayCase ? { physicsReplayCase } : {}) };
}

// The host resolves the actual frozen build after the await. Never rely on
// the controller's projected capabilities or a caller-supplied plan here.
export function bindBuildRun(payload, { build: controlBuild, descriptor, backendId, platform, playtest }) {
  let { controlProgram, runtimeCase, physicsReplayCase } = payload;
  const physicsControlProgram = physicsReplayCase?.program ?? payload.physicsControlProgram;
  if (!uuid(payload.buildId) || !controlBuild) throw fail('build_artifact_missing', 'This build is no longer available; rebuild the scene.', 404);
  if (payload.mode === 'playtest' && (!playtest || controlBuild.targetKind !== 'project')) {
    throw fail('runtime_playtest_unsupported', 'Choose an eligible project assembly for a playtest.', 422);
  }
  if (!['headless', 'window', 'playtest', 'progress'].includes(payload.mode)) throw fail('build_request_invalid', 'Invalid runtime mode.');
  const diagnostics = checkExecutionBackendSupport(descriptor, { operation: payload.mode === 'headless' ? 'headlessLogic' : 'windowPreview', platform });
  if (diagnostics.length) throw fail(diagnostics[0].code, diagnostics[0].message, 422);
  if (physicsControlProgram && payload.physicsReplaySceneId && payload.physicsReplaySceneId !== controlBuild.entrySceneId) {
    throw fail('runtime_physics_replay_scene_mismatch', 'The physics replay belongs to a different frozen entry scene.', 422);
  }
  if (physicsControlProgram && !controlBuild.physicsReplayAvailable) {
    throw fail('runtime_physics2d_input_unsupported', 'This frozen project does not support physics input replay.', 422);
  }
  if (physicsControlProgram) {
    try { validateProjectPhysics2DReplayPlan(controlBuild.physicsReplayPlan,
      { backendId, capabilities: descriptor.capabilities, program: physicsControlProgram }); }
    catch (error) { throw fail(error.errorCode || 'runtime_physics2d_input_unsupported', 'Physics input does not match this frozen build.', 422); }
  }
  if (physicsReplayCase) {
    try { physicsReplayCase = validateProjectPhysics2DReplayCase(physicsReplayCase, controlBuild.physicsReplayPlan); }
    catch (error) { throw fail(error.errorCode || 'runtime_physics2d_case_invalid', 'Physics verification does not match this frozen build.', 422); }
  }
  const projectControl = controlBuild.targetKind === 'project';
  if (runtimeCase && projectControl && (controlBuild.planSchemaVersion !== 1
    || !descriptor.capabilities.includes('project.runtime-case')
    || !descriptor.capabilities.includes('project.control-replay') || !controlBuild.controlReplayAvailable)) {
    throw fail('runtime_case_unsupported', 'This project build does not support entry-scene runtime verification.', 422);
  }
  if (Object.hasOwn(payload, 'expectedSnapshotId') && (!runtimeCase || !projectControl
    || typeof payload.expectedSnapshotId !== 'string' || payload.expectedSnapshotId !== controlBuild.snapshotId)) {
    throw fail('runtime_case_snapshot_mismatch', 'The verification does not match this frozen project snapshot.', 422);
  }
  if (runtimeCase && projectControl && payload.expectedSnapshotId !== controlBuild.snapshotId) {
    throw fail('runtime_case_snapshot_mismatch', 'Select the frozen project snapshot for verification.', 422);
  }
  if (controlProgram && projectControl && (!descriptor.capabilities.includes('project.control-replay') || !controlBuild.controlReplayAvailable)) {
    throw fail('runtime_control_unsupported', 'This project build does not support entry-scene control replay.', 422);
  }
  if (controlProgram && (!descriptor.capabilities.includes('runtime.control-replay')
    || controlProgram.schemaVersion === 2 && !descriptor.capabilities.includes('runtime.control-replay.instances')
    || ![1, 2].includes(projectControl ? controlBuild.controlPlanSchemaVersion : controlBuild.planSchemaVersion))) {
    throw fail('runtime_control_unsupported', 'This build does not support finite control replay.', 422);
  }
  if (controlProgram) {
    try { controlProgram = validateSceneControlPlan(controlBuild.controlPlan, controlProgram); }
    catch (error) { throw fail(error.errorCode || 'runtime_control_invalid', 'Control replay does not match this frozen build.', 422); }
  }
  if (runtimeCase) {
    if (projectControl ? payload.runtimeCaseSceneId !== controlBuild.controlSceneId
      : payload.runtimeCaseSceneId && payload.runtimeCaseSceneId !== controlBuild.sceneId) {
      throw fail('runtime_case_scene_mismatch', 'The case belongs to a different frozen scene.', 422);
    }
    if (!descriptor.capabilities.includes('runtime.control-replay')
      || runtimeCase.program.schemaVersion === 2 && !descriptor.capabilities.includes('runtime.control-replay.instances')) {
      throw fail('runtime_case_unsupported', 'This backend does not support this verification program.', 422);
    }
    try { runtimeCase = validateRuntimeCasePlan(controlBuild.controlPlan, runtimeCase); }
    catch (error) { throw fail(error.errorCode || 'runtime_case_invalid', 'Runtime verification does not match this frozen build.', 422); }
  }
  return { controlProgram, runtimeCase, physicsReplayCase, physicsControlProgram };
}
