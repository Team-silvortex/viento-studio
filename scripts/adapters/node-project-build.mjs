import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { randomUUID } from 'node:crypto';
import { canonicalJson } from '../../engine/world-projection.mjs';
import { buildTargetIdentity, scenePlans, isProjectControlEntryEligible } from '../../engine/build-target.mjs';
import { createSceneRuntimeObservation } from '../../engine/scene-runtime-query.mjs';
import { createProjectRuntimeObservation } from '../../engine/project-runtime-query.mjs';
import { PLAYTEST } from '../../engine/project-playtest.mjs';
import { stageProjectPlaytest, runPlaytestWindow, finalizePlaytest } from './node-project-playtest.mjs';
import { createProjectCausalAnchors } from '../../engine/project-causal-anchors.mjs';
import { validateProjectPhysics2DObservation } from '../../engine/project-physics2d-trace.mjs';
import { validateProjectPhysics2DInputReplay } from '../../engine/project-physics2d-input-replay.mjs';
import { validateProjectPhysics2DReplayCase, evaluateProjectPhysics2DReplayCase } from '../../engine/project-physics2d-replay-case.mjs';
import { validateProjectPhysics2DReplayPlan, validateProjectPhysics2DReplayObservation } from '../../engine/project-physics2d-replay-contract.mjs';
import { validateSceneControlProgram, validateSceneControlPlan, createSceneControlTraceReader } from '../../engine/scene-control-program.mjs';
import { validateRuntimeCase, validateRuntimeCasePlan, evaluateRuntimeCase } from '../../engine/runtime-verification-case.mjs';
import { checkExecutionBackendSupport } from '../../engine/backend-capabilities.mjs';
import { captureBuildSnapshot, buildHash, buildError, readBuildFile } from './node-build-snapshot.mjs';
import { resolveContainedPath } from '../lib/contained-path.mjs';
import { resolveAssetRoot } from '../lib/workspace.mjs';
import { DEFAULT_EXECUTION_BACKEND, createExecutionBackendRegistry, assertBackendOperation,
  executionAdapterFingerprint, validateGeneratedExecutionProject, executionPhaseDiagnostics, attachFrozenDiagnosticSources } from './node-execution-backends.mjs';
import { readFrozenProjectBuild } from './node-frozen-project.mjs';
import { createBackendProjectManifest } from './node-backend-project.mjs';
import { PROJECT_RETENTION_PIN, createProjectRetentionPin, pinProjectFile } from './node-backend-project-retention.mjs';
import { validateGameProgressProfile, gameProgressIdentity } from '../../engine/game-progress.mjs';
import { copyProjectRuntimeData } from '../../engine/project-runtime-contracts.mjs';
import { GAME_PROGRESS_RUNTIME_CAPABILITY, validateGameProgressRuntimeAnchor, selectGameProgressRuntimeEntries } from '../../engine/game-progress-runtime.mjs';
import { startGameProgressRuntimeService } from '../lib/game-progress-runtime-service.mjs';
import { appStoragePaths } from '../lib/app-storage.mjs';
import { setTimeout as delay } from 'node:timers/promises';

export { readFrozenProjectBuild };

const json = value => JSON.stringify(value, null, 2) + '\n';
const within = (root, target) => { const relative = path.relative(root, target); return relative === '' || relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative); };
const diagnostic = (error, plan) => ({ severity: 'error', code: error.errorCode || 'build_failed', message: error.errorCode ? error.message : 'Build operation failed.',
  objectId: buildTargetIdentity(plan)?.objectId || null, sourcePath: buildTargetIdentity(plan)?.sourcePath || '', propertyPath: '' });
// Only this known author-parameter failure may select a binding. Reconstruct
// paths and ranges from the captured plan/documents, never from error paths.
function buildDiagnostic(error, plan, documents) {
  const fallback = diagnostic(error, plan);
  if (error?.errorCode !== 'build_animation_state_parameters_invalid' || !plan
    || typeof error.parameter !== 'string' || !/^clip_[a-z][a-z0-9_]{0,31}$/.test(error.parameter)) return fallback;
  const bindings = scenePlans(plan).flatMap(scene => scene.behaviors?.bindings || []);
  const binding = bindings.find(binding => binding.bindingId === error.bindingId && binding.instanceId === error.instanceId
    && binding.declaration.objectId === error.objectId && Object.hasOwn(binding.parameters, error.parameter));
  if (!binding) return fallback;
  const source = { ...fallback, ...binding.declaration, propertyPath: `${binding.declaration.propertyPath}/parameters/${error.parameter}`,
    bindingId: binding.bindingId, instanceId: binding.instanceId, parameter: error.parameter };
  return attachFrozenDiagnosticSources([source], documents, [binding.declaration.objectId])[0];
}
const aborted = signal => { if (signal?.aborted) throw buildError('build_cancelled', 'Build operation cancelled.'); };

export function projectBuildCacheRoot(env = process.env) {
  const base = env.XDG_CACHE_HOME && path.isAbsolute(env.XDG_CACHE_HOME) ? env.XDG_CACHE_HOME : path.join(os.homedir(), '.cache');
  return path.join(base, 'io.viento.studio', 'builds');
}

async function physicalDestination(destination) {
  const parts = [];
  let existing = path.resolve(destination);
  for (;;) {
    try { return path.join(await fs.realpath(existing), ...parts); }
    catch (error) {
      if (error.code !== 'ENOENT') throw error;
      // A dangling symlink is also an existing path, never a create parent.
      try { await fs.lstat(existing); throw buildError('build_output_invalid', 'Output must not contain a dangling link.'); }
      catch (statError) { if (statError.code !== 'ENOENT') throw statError; }
      parts.unshift(path.basename(existing)); existing = path.dirname(existing);
    }
  }
}

async function reserveBuildDirectory(root, requested, id) {
  const output = await physicalDestination(requested || path.join(projectBuildCacheRoot(), id));
  const assets = await physicalDestination(resolveAssetRoot(root));
  if (within(root, output) || within(assets, output)) throw buildError('build_output_in_source', 'Build output must be outside the source workspace and asset store.');
  await fs.mkdir(path.dirname(output), { recursive: true });
  try { await fs.mkdir(output, { mode: 0o700 }); }
  catch (error) { throw buildError(error.code === 'EEXIST' ? 'build_output_exists' : 'build_output_invalid', 'Output must be a new writable directory. Existing output is preserved.'); }
  return output;
}

async function saveRecord(directory, name, record, retentionPin) {
  const temporary = path.join(directory, `.${name}.${randomUUID()}`);
  const bytes = json(record);
  try {
    await fs.writeFile(temporary, bytes, { flag: 'wx', mode: 0o600 });
    await fs.rename(temporary, path.join(directory, name));
    pinProjectFile(retentionPin, name, bytes);
  }
  finally { await fs.rm(temporary, { force: true }); }
}

// A physics acceptance result has exactly one commit. The asynchronous temp
// write can be cancelled; after its last cancellation check, synchronous rename
// makes the check and atomic publication indivisible with respect to JS abort
// callbacks. Once rename succeeds, later cancellation cannot change the result.
async function commitPhysicsCaseRecord(directory, record, signal, plan) {
  const temporary = path.join(directory, `.session.json.${randomUUID()}`);
  let committed = false;
  try {
    await fs.writeFile(temporary, json(record), { flag: 'wx', mode: 0o600 });
    if (signal?.aborted && record.status !== 'cancelled') {
      record.status = 'cancelled';
      record.diagnostics.push(diagnostic(buildError('runtime_cancelled', 'Runtime cancelled.'), plan));
      record.physicsControl.complete = false;
      if (record.physics) record.physics.phase = 'incomplete';
      record.physicsVerification.evaluation = { status: 'incomplete', checks: [] };
      await fs.writeFile(temporary, json(record), { flag: 'w', mode: 0o600 });
    }
    fsSync.renameSync(temporary, path.join(directory, 'session.json'));
    committed = true;
  } finally {
    // After rename there is no temporary path to clean up, and no awaited work
    // may turn a successful commit into an apparent failure.
    if (!committed) await fs.rm(temporary, { force: true });
  }
}

export async function buildProject({ root, scene, targetId, godot, tool = godot, backendId = DEFAULT_EXECUTION_BACKEND,
  backendRegistry = createExecutionBackendRegistry(), output, signal, timeoutMs = 30000, expectedSnapshotId, onProgress = () => {} }) {
  let directory, plan, record, retentionPin, adapter, generated, sourceDocuments = [];
  try {
    if (targetId !== undefined && scene !== undefined) throw buildError('build_request_invalid', 'Choose one build target identity.');
    root = await fs.realpath(root);
    onProgress({ phase: 'snapshot' });
    const captured = await captureBuildSnapshot(root, targetId ?? scene, { signal });
    plan = captured.plan;
    if (!captured.ok) return { ok: false, status: 'rejected', diagnostics: captured.diagnostics };
    sourceDocuments = captured.snapshot.source.documents;
    if (expectedSnapshotId && expectedSnapshotId !== captured.snapshotId) throw buildError('build_snapshot_changed', 'Saved project inputs changed; check the build plan again.');
    adapter = backendRegistry.resolve(backendId);
    const missing = checkExecutionBackendSupport(adapter.descriptor, { operation: 'build', platform: process.platform, plan });
    if (missing.length) return { ok: false, status: 'rejected', diagnostics: missing };
    onProgress({ phase: 'tool' });
    const identifiedTool = await adapter.identify(tool, { signal });
    onProgress({ phase: 'generate' });
    generated = validateGeneratedExecutionProject(adapter, plan, await adapter.generate(plan));
    const executionAdapter = await executionAdapterFingerprint(adapter);
    const snapshotBytes = Buffer.from(json(captured.snapshot));
    if (snapshotBytes.length > 80 * 1024 * 1024) throw buildError('build_input_limit', 'Serialized build snapshot exceeds 80 MiB.');
    aborted(signal);
    const buildId = randomUUID();
    directory = await reserveBuildDirectory(root, output, buildId);
    retentionPin = await createProjectRetentionPin(directory);
    record = { format: 'viento-build-record', schemaVersion: 1, buildId, status: 'building',
      snapshotId: captured.snapshotId, backend: generated.backend, executionAdapter,
      tool: { version: identifiedTool.version, sha256: identifiedTool.sha256, platform: identifiedTool.platform, arch: identifiedTool.arch },
      artifact: { ...generated.artifact, entry: `project/${generated.artifact.entry}`, files: [] },
      diagnostics: [], phases: [] };
    await saveRecord(directory, 'build.json', record, retentionPin);
    await fs.writeFile(path.join(directory, 'snapshot.json'), snapshotBytes, { flag: 'wx' });
    pinProjectFile(retentionPin, 'snapshot.json', snapshotBytes);
    const sourceMapBytes = json(generated.sourceMap);
    await fs.writeFile(path.join(directory, 'source-map.json'), sourceMapBytes, { flag: 'wx' });
    pinProjectFile(retentionPin, 'source-map.json', sourceMapBytes);
    const project = path.join(directory, 'project');
    await fs.mkdir(project);
    retentionPin.directories.add('project');
    for (const resource of plan.resources) generated.files.set(generated.resourceFiles.get(resource.id), captured.resources.get(resource.id));
    for (const [relative, bytes] of generated.files) {
      aborted(signal);
      const file = path.join(project, relative);
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, bytes, { flag: 'wx' });
      pinProjectFile(retentionPin, `project/${relative}`, bytes);
      record.artifact.files.push({ path: relative, size: bytes.length, sha256: buildHash(bytes) });
    }
    const onOutput = output => onProgress({ output });
    for (const phase of adapter.buildPhases) {
      onProgress({ phase });
      const result = await adapter.executePhase({ phase, tool: identifiedTool, directory: project, signal, timeoutMs, targetKind: plan.kind, onOutput });
      record.phases.push({ phase, ...result });
      record.diagnostics.push(...executionPhaseDiagnostics(adapter, result, plan));
      if (record.diagnostics.length) break;
    }
    // Caches are regenerable. Keep the small generated project, not editor or
    // shader caches in every build. Runtime gets its own temporary project.
    await adapter.cleanupProject(project, { generatedFiles: [...generated.files.keys()], resourceFiles: [...generated.resourceFiles.values()] });
    const diagnosticSources = scenePlans(plan).flatMap(scene => [...(scene.behaviors ? [scene.behaviors.manifest.objectId, ...scene.behaviors.sources.map(source => source.objectId)] : []), ...(scene.animation ? [scene.animation.manifest.objectId] : []), ...(scene.physics ? [scene.physics.manifest.objectId] : [])]);
    if (diagnosticSources.length) record.diagnostics = attachFrozenDiagnosticSources(record.diagnostics, captured.snapshot.source.documents, diagnosticSources);
    record.status = record.diagnostics.length ? (record.phases.some(item => item.status === 'cancelled') ? 'cancelled' : record.phases.some(item => item.status === 'timeout') ? 'timeout' : 'failed') : 'succeeded';
    await saveRecord(directory, 'build.json', record, retentionPin);
    if (record.status === 'succeeded') {
      const manifest = createBackendProjectManifest({ build: record, snapshot: captured.snapshot, sourceMap: generated.sourceMap, generated });
      await saveRecord(directory, 'backend-project.json', manifest, retentionPin);
    }
    return { ok: record.status === 'succeeded', status: record.status, buildDirectory: directory, record,
      [PROJECT_RETENTION_PIN]: retentionPin };
  } catch (error) {
    const status = signal?.aborted ? 'cancelled' : 'failed';
    const item = buildDiagnostic(signal?.aborted ? buildError('build_cancelled', 'Build operation cancelled.') : error, plan, sourceDocuments);
    if (record && directory) {
      record.status = status; record.diagnostics.push(item);
      // Keep the partial generated input for diagnosis. Later host retention
      // only removes bytes it wrote, so external edits cannot disappear here.
      try {
        await adapter.cleanupProject(path.join(directory, 'project'), {
          generatedFiles: [...generated.files.keys()], resourceFiles: [...generated.resourceFiles.values()],
        });
      } catch { /* Unremoved or unknown paths make retention preserve the output. */ }
      await saveRecord(directory, 'build.json', record, retentionPin);
      return { ok: false, status, buildDirectory: directory, record, [PROJECT_RETENTION_PIN]: retentionPin };
    }
    return { ok: false, status, diagnostics: [item] };
  }
}

// Trusted host configuration is captured before the first await. Runtime HTTP
// never supplies a profile, path or values to persist.
function captureProgressConfiguration(input) {
  if (input === undefined) return null;
  let value;
  try { value = copyProjectRuntimeData(input); } catch { throw buildError('game_progress_runtime_invalid', 'Expected a trusted progress profile and optional external data root.'); }
  if (!value || typeof value !== 'object' || Array.isArray(value) || !Object.hasOwn(value, 'profile')
    || Object.hasOwn(value, 'expectedRevision') && value.expectedRevision !== null
      && (typeof value.expectedRevision !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(value.expectedRevision))
    || Object.keys(value).some(key => !['profile', 'dataRoot', 'expectedRevision'].includes(key))) throw buildError('game_progress_runtime_invalid', 'Expected a trusted progress profile and optional external data root.');
  const profile = validateGameProgressProfile(value.profile), dataRoot = Object.hasOwn(value, 'dataRoot') ? value.dataRoot : appStoragePaths().dataRoot;
  if (typeof dataRoot !== 'string' || !path.isAbsolute(dataRoot) || path.resolve(dataRoot) !== dataRoot) throw buildError('game_progress_runtime_invalid', 'Progress data must use an absolute normalized external root.');
  return Object.freeze({ profile, dataRoot, ...(Object.hasOwn(value, 'expectedRevision') ? { expectedRevision: value.expectedRevision } : {}) });
}
export async function assertProgressLocation(configuration, protectedRoots) {
  const namespace = path.join(configuration.dataRoot, 'game-progress'), physical = await physicalDestination(namespace);
  if (physical !== namespace) throw buildError('game_progress_runtime_location', 'Progress storage must use a physical external directory.');
  for (const root of protectedRoots) {
    if (!root) continue;
    const protectedRoot = await physicalDestination(root);
    if (within(protectedRoot, namespace) || within(namespace, protectedRoot)) throw buildError('game_progress_runtime_location', 'Progress storage must remain separate from generated builds, sessions and caches.');
  }
}

export async function runProjectBuild({ buildDirectory, godot, tool = godot, backendId,
  backendRegistry = createExecutionBackendRegistry(), signal, playtest = false, timeoutMs = playtest ? PLAYTEST.timeoutMs : 30000, headless = true, smoke = true, capture = false,
  controlProgram: inputControlProgram, physicsControlProgram: inputPhysicsControlProgram, physicsReplayCase: inputPhysicsReplayCase, physicsReplaySceneId, runtimeCase: inputRuntimeCase, runtimeCaseSceneId, expectedBuildId, expectedSnapshotId, gameProgress: inputGameProgress, onProgress = () => {} }) {
  let sessionDirectory, record, plan, runtimeCasePlan, frozenSourceDocuments, observation, controlProgram, physicsControlProgram, physicsReplayCase, runtimeCase, physicsReader, runtimeReader, traceReader;
  let physicsReplayObserved = false, gameProgress = null, progressService = null, progressRuntimeActive = false;
  // Callback consumers receive detached DTOs and cannot alter admitted input,
  // events, samples or the session record while a process is running.
  const publish = event => onProgress(JSON.parse(JSON.stringify(event)));
  const captureRuntime = () => {
    const runtime = observation.snapshot();
    const causalAnchors = plan.kind === 'project' ? createProjectCausalAnchors(runtime) : null;
    // Commit both views before notifying consumers. Raw tails and clock windows
    // never determine which semantic references remain necessary.
    record.runtime = runtime;
    if (causalAnchors) record.causalAnchors = causalAnchors;
    return { runtime, ...(causalAnchors ? { causalAnchors } : {}) };
  };
  try {
    if (typeof playtest !== 'boolean' || playtest && (headless !== false || smoke !== false || capture !== false
      || inputControlProgram !== undefined || inputPhysicsControlProgram !== undefined || inputPhysicsReplayCase !== undefined
      || physicsReplaySceneId !== undefined || runtimeCaseSceneId !== undefined
      || inputRuntimeCase !== undefined || inputGameProgress !== undefined || !Number.isSafeInteger(timeoutMs)
      || timeoutMs <= 0 || timeoutMs > PLAYTEST.timeoutMs)) {
      throw buildError('runtime_playtest_mode', 'Playtests require an interactive window without replay, capture or progress storage.');
    }
    gameProgress = captureProgressConfiguration(inputGameProgress);
    if (gameProgress && (smoke !== false || capture !== false || backendId !== undefined && backendId !== DEFAULT_EXECUTION_BACKEND
      || inputControlProgram !== undefined || inputPhysicsControlProgram !== undefined || inputPhysicsReplayCase !== undefined || inputRuntimeCase !== undefined)) {
      throw buildError('game_progress_runtime_unsupported', 'Progress requires an interactive Godot project run without smoke, replay, cases or capture.');
    }
    if (inputPhysicsReplayCase !== undefined) {
      if (inputPhysicsControlProgram !== undefined || inputControlProgram !== undefined || inputRuntimeCase !== undefined) throw buildError('runtime_physics2d_case_invalid', 'Select only one replay or verification program.');
      physicsReplayCase = validateProjectPhysics2DReplayCase(inputPhysicsReplayCase);
      physicsControlProgram = physicsReplayCase.program;
      if (headless !== true || smoke !== true || capture !== false) throw buildError('runtime_physics2d_input_unsupported', 'Physics verification requires a finite headless run.');
    }
    if (inputPhysicsControlProgram !== undefined) {
      if (inputControlProgram !== undefined || inputRuntimeCase !== undefined) throw buildError('runtime_physics2d_input_invalid', 'Select only one replay or verification program.');
      physicsControlProgram = validateProjectPhysics2DInputReplay(inputPhysicsControlProgram);
      if (headless !== true || smoke !== true || capture !== false) throw buildError('runtime_physics2d_input_unsupported', 'Physics input replay requires a finite headless run.');
    }
    if (physicsReplaySceneId !== undefined && (inputPhysicsControlProgram === undefined && inputPhysicsReplayCase === undefined || typeof physicsReplaySceneId !== 'string'
      || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(physicsReplaySceneId))) {
      throw buildError('runtime_physics_replay_scene_mismatch', 'A physics replay scene binding requires its input program and a valid scene identity.');
    }
    if (runtimeCaseSceneId !== undefined && (inputRuntimeCase === undefined || typeof runtimeCaseSceneId !== 'string'
      || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(runtimeCaseSceneId))) {
      throw buildError('runtime_case_scene_mismatch', 'A scene binding requires a runtime case and a valid scene identity.');
    }
    if (inputRuntimeCase !== undefined) {
      runtimeCase = validateRuntimeCase(inputRuntimeCase);
      if (inputControlProgram !== undefined) throw buildError('runtime_case_invalid', 'Select either a verification case or a control program.');
      if (headless !== true || smoke !== true || capture !== false) throw buildError('runtime_case_unsupported', 'Runtime verification requires a finite headless smoke run.');
      controlProgram = runtimeCase.program;
    }
    if (inputControlProgram !== undefined) {
      controlProgram = validateSceneControlProgram(inputControlProgram);
      if (headless !== true || smoke !== true || capture !== false) throw buildError('runtime_control_mode', 'Control replay requires a finite headless smoke run.');
    }
    if (capture && (headless || !smoke)) throw buildError('runtime_capture_mode', 'Preview capture requires a windowed smoke run.');
    const frozen = await readFrozenProjectBuild(buildDirectory, { backendId, backendRegistry, signal });
    buildDirectory = frozen.buildDirectory; plan = frozen.plan;
    const { build, snapshot, adapter } = frozen;
    if (playtest && (plan.kind !== 'project' || !adapter.preparePlaytest || !build.executionAdapter)) {
      throw buildError('runtime_playtest_unsupported', 'Playtests require an eligible frozen project assembly.');
    }
    if (gameProgress) {
      if (plan.kind !== 'project' || adapter.descriptor.id !== DEFAULT_EXECUTION_BACKEND) throw buildError('game_progress_runtime_unsupported', 'Player progress requires a frozen Godot project assembly.');
      if (gameProgress.profile.gameId !== plan.projectId || gameProgress.profile.assemblyId !== plan.assembly.objectId) {
        throw buildError('game_progress_runtime_identity', 'The trusted progress identity differs from this frozen game and assembly.');
      }
      // Frozen source is deliberately portable and carries no original author
      // path. Protect known build/cache owners without guessing a workspace.
      await assertProgressLocation(gameProgress, [buildDirectory, projectBuildCacheRoot()]);
    }

    if (expectedBuildId !== undefined && build.buildId !== expectedBuildId
      || expectedSnapshotId !== undefined && build.snapshotId !== expectedSnapshotId) {
      throw buildError('runtime_build_invalid', 'The owned frozen build changed before execution.');
    }
    const read = async (name, limit) => readBuildFile(await resolveContainedPath(buildDirectory, path.join(buildDirectory, name)), limit, signal);
    const operation = capture ? 'windowCapture' : headless ? 'headlessLogic' : 'windowPreview';
    assertBackendOperation(adapter, operation);
    if (physicsReplaySceneId !== undefined && (plan.kind !== 'project' || plan.entrySceneId !== physicsReplaySceneId)) {
      throw buildError('runtime_physics_replay_scene_mismatch', 'The physics replay belongs to a different frozen entry scene.');
    }
    if (physicsControlProgram) validateProjectPhysics2DReplayPlan(plan, { backendId: adapter.descriptor.id, capabilities: adapter.descriptor.capabilities, program: physicsControlProgram });
    if (physicsReplayCase) physicsReplayCase = validateProjectPhysics2DReplayCase(physicsReplayCase, plan);
    if (controlProgram && (!adapter.descriptor.capabilities.includes('runtime.control-replay')
      || controlProgram.schemaVersion === 2 && !adapter.descriptor.capabilities.includes('runtime.control-replay.instances'))) {
      throw buildError(runtimeCase ? 'runtime_case_unsupported' : 'runtime_control_unsupported', 'This backend does not support control replay.');
    }
    const controlScene = plan.kind === 'project' ? plan.scenes.find(scene => scene.scene.objectId === plan.entrySceneId) : plan;
    if (runtimeCase && plan.kind === 'project' && runtimeCaseSceneId === undefined) {
      throw buildError('runtime_case_scene_mismatch', 'Project runtime verification requires the frozen entry scene identity.');
    }
    if (runtimeCaseSceneId !== undefined && (plan.kind === 'project' ? plan.entrySceneId : buildTargetIdentity(plan)?.objectId) !== runtimeCaseSceneId) {
      throw buildError('runtime_case_scene_mismatch', 'The runtime case belongs to a different frozen scene.');
    }
    if (controlProgram && (plan.kind === 'project' ? !isProjectControlEntryEligible(plan)
      || !adapter.descriptor.capabilities.includes('project.control-replay')
      || runtimeCase && !adapter.descriptor.capabilities.includes('project.runtime-case')
      : !controlScene || ![1, 2].includes(controlScene.schemaVersion) || controlScene.behaviors || controlScene.animation)) {
      throw buildError(runtimeCase ? 'runtime_case_unsupported' : 'runtime_control_unsupported', 'Control replay requires a supported data-only entry scene.');
    }
    // A project continues to execute and report its full frozen plan. Only case
    // validation and evaluation use the frozen entry, never the author catalog.
    if (runtimeCase) {
      runtimeCasePlan = controlScene;
      runtimeCase = validateRuntimeCasePlan(runtimeCasePlan, runtimeCase);
    }
    if (controlProgram) controlProgram = validateSceneControlPlan(controlScene, controlProgram);
    frozenSourceDocuments = snapshot.source.documents;
    assertBackendOperation(adapter, operation, plan);
    const generated = validateGeneratedExecutionProject(adapter, plan, await adapter.generate(plan));
    if (runtimeCase && plan.kind === 'project' && (!Array.isArray(generated.backend.capabilities)
      || ['project.runtime-case', 'project.control-replay', 'runtime.control-replay',
        ...(controlProgram.schemaVersion === 2 ? ['runtime.control-replay.instances'] : [])]
        .some(capability => !generated.backend.capabilities.includes(capability)))) {
      throw buildError('runtime_case_unsupported', 'The frozen generated project does not declare this entry verification capability.');
    }
    if (physicsControlProgram && !generated.backend.capabilities.includes('physics.observe2d'))
      throw buildError('runtime_physics2d_input_unsupported', 'The frozen project does not provide physics observation.');
    // Capabilities select protocol readers, so bind the entire declaration to
    // regenerated metadata instead of trusting editable build-record fields.
    if (canonicalJson(generated.backend) !== canonicalJson(build.backend)) throw buildError('runtime_adapter_changed', 'Backend code or declaration changed; rebuild this project before running.');
    if (gameProgress && !generated.backend.capabilities.includes(GAME_PROGRESS_RUNTIME_CAPABILITY)) {
      throw buildError('game_progress_runtime_unsupported', 'This frozen backend does not provide the declared progress port.');
    }
    const executionAdapter = await executionAdapterFingerprint(adapter);
    if (build.executionAdapter !== undefined ? canonicalJson(build.executionAdapter) !== canonicalJson(executionAdapter)
      : !adapter.acceptsLegacyBuildRecords) throw buildError('runtime_adapter_changed', 'Execution adapter changed; rebuild this project before running.');
    if (build.artifact?.kind !== generated.artifact.kind || build.artifact?.entry !== `project/${generated.artifact.entry}`
      || build.artifact?.requiresTool !== generated.artifact.requiresTool) throw buildError('runtime_artifact_changed', 'Generated artifact declaration changed.');
    publish({ phase: 'tool' });
    const identifiedTool = await adapter.identify(tool, { signal });
    if (identifiedTool.sha256 !== build.tool.sha256 || identifiedTool.version !== build.tool.version) throw buildError('runtime_tool_changed', 'Use the exact toolchain recorded by this build, or rebuild.');
    // Reconstruct the allowed outputs from the frozen plan, never accept an
    // arbitrary path or executable from a stored build record.
    const allowed = new Set([...generated.files.keys(), ...generated.resourceFiles.values()]);
    if (!Array.isArray(build.artifact.files) || build.artifact.files.length !== allowed.size) throw buildError('runtime_artifact_changed', 'Generated artifact inventory changed.');
    const bytes = new Map();
    for (const file of build.artifact.files) {
      if (!allowed.delete(file.path)) throw buildError('runtime_artifact_changed', 'Generated artifact inventory changed.');
      const content = await read(`project/${file.path}`, 32 * 1024 * 1024);
      const expected = generated.files.get(file.path);
      const resource = plan.resources.find(item => generated.resourceFiles.get(item.id) === file.path);
      if (content.length !== file.size || buildHash(content) !== file.sha256
        || (expected && !content.equals(expected)) || (resource && buildHash(content) !== resource.sha256)) throw buildError('runtime_artifact_changed', 'Generated artifact bytes changed; rebuild instead of editing the output.');
      bytes.set(file.path, content);
    }
    aborted(signal);
    // Runtime identities and navigation come only from the revalidated frozen
    // plan. No process frame can introduce an object or author location.
    observation = playtest ? null : plan.kind === 'project' ? createProjectRuntimeObservation(plan, { protocolVersion: build.backend.protocolVersion, allowSceneRestart: build.backend.capabilities.includes('project.scene-restart'), ...(controlProgram ? { controlProgram } : {}) })
      : createSceneRuntimeObservation(plan, { ...(controlProgram ? { controlProgram } : {}) });
    const sessions = await resolveContainedPath(buildDirectory, path.join(buildDirectory, 'sessions'), { allowMissing: true });
    await fs.mkdir(sessions, { recursive: true });
    const sessionId = randomUUID(); sessionDirectory = path.join(sessions, sessionId);
    await fs.mkdir(sessionDirectory, { mode: 0o700 });
    record = { format: 'viento-runtime-session', schemaVersion: 1, sessionId, buildId: build.buildId,
      snapshotId: build.snapshotId, backendId: build.backend.id, executionAdapter, tool: build.tool,
      mode: playtest ? 'playtest' : headless ? 'headless-logic' : 'window-preview', smoke, status: 'starting', events: [], diagnostics: [], phases: [],
      runtime: observation?.snapshot() ?? null,
      ...(plan.kind === 'project' ? { target: { kind: 'project', objectId: plan.assembly.objectId, entrySceneId: plan.entrySceneId } } : {}),
      ...(controlProgram ? { control: { program: controlProgram, sha256: `sha256:${buildHash(canonicalJson(controlProgram))}`, samples: [] } } : {}),
      ...(physicsControlProgram ? { physicsControl: { program: physicsControlProgram, sha256: `sha256:${buildHash(canonicalJson(physicsControlProgram))}`, complete: false } } : {}),
      ...(physicsReplayCase ? { physicsVerification: { definition: physicsReplayCase, sha256: `sha256:${buildHash(canonicalJson(physicsReplayCase))}`,
        evaluation: { status: 'incomplete', checks: [] } } } : {}),
      ...(runtimeCase ? { verification: { definition: runtimeCase, sha256: `sha256:${buildHash(canonicalJson(runtimeCase))}`,
        evaluation: evaluateRuntimeCase(runtimeCasePlan, runtimeCase, [], { complete: false }) } } : {}) };
    if (playtest) await stageProjectPlaytest({ adapter, generated, bytes, record, signal });
    const initialRuntime = playtest ? { phase: 'preparing' } : captureRuntime();
    await saveRecord(sessionDirectory, 'session.json', record);
    publish({ ...initialRuntime, ...(record.verification ? { verification: record.verification } : {}) });
    const project = path.join(sessionDirectory, 'project'); await fs.mkdir(project);
    for (const [relative, content] of bytes) {
      await fs.mkdir(path.dirname(path.join(project, relative)), { recursive: true });
      await fs.writeFile(path.join(project, relative), content, { flag: 'wx' });
    }
    for (const phase of adapter.runtimePhases) {
      publish({ phase });
      const result = await adapter.executePhase({ phase, tool: identifiedTool, directory: project, signal,
        timeoutMs: playtest ? Math.min(30000, timeoutMs) : timeoutMs, targetKind: plan.kind, onOutput: output => publish({ output }) });
      record.phases.push({ phase, ...result }); record.diagnostics.push(...executionPhaseDiagnostics(adapter, result, plan));
      if (record.diagnostics.length) break;
    }
    if (!record.diagnostics.length && playtest) {
      await runPlaytestWindow({ adapter, plan, record, directory: project, tool: identifiedTool, timeoutMs, signal, publish,
        start: () => saveRecord(sessionDirectory, 'session.json', record) });
    } else if (!record.diagnostics.length) {
      const physicsExpected = smoke === true && plan.kind === 'project' && generated.backend.capabilities.includes('physics.observe2d');
      // Project completion is held until EOF and a successful process exit, so
      // later malformed frames cannot publish a completed project lifecycle.
      let replayTerminal = null, replayFinalized = false, replayInvalidTail = false;
      const projectReplay = plan.kind === 'project' && Boolean(controlProgram);
      const runtime = runtimeReader = adapter.createEventReader(plan, { smoke, mode: operation, protocolVersion: build.backend.protocolVersion,
        // Interactive sessions keep a raw tail; finite verification retains its original complete record.
        ...(plan.kind === 'project' && !smoke ? { retainedEvents: 128 } : {}),
        capabilities: generated.backend.capabilities, ...(plan.kind === 'project' && controlProgram ? { controlProgram,
          canFinishReplay: () => replayFinalized && !replayInvalidTail && !signal?.aborted && traceReader?.diagnostics.length === 0 && traceReader.samples.length === controlProgram.steps.length } : {}), onPauseSnapshot: snapshot => {
          record.pause = snapshot; publish({ pause: snapshot });
        }, onEventPositionsSnapshot: snapshot => {
          record.eventPositions = snapshot; publish({ eventPositions: snapshot });
        }, onAudioRequestsSnapshot: snapshot => {
          record.audioRequests = snapshot; publish({ audioRequests: snapshot });
        }, onAnimationRequestsSnapshot: snapshot => {
          record.animationRequests = snapshot; publish({ animationRequests: snapshot });
        }, onExecutionFramesSnapshot: snapshot => {
          record.executionFrames = snapshot; publish({ executionFrames: snapshot });
        }, onExecutionClockSnapshot: snapshot => {
          record.executionClock = snapshot; publish({ executionClock: snapshot });
        }, onPhysicsSnapshot: snapshot => {
          if (!physicsExpected) return;
          const view = validateProjectPhysics2DObservation(snapshot);
          if (view.assemblyId !== plan.assembly.objectId) throw buildError('runtime_physics2d_trace_invalid', 'Physics observation belongs to a different frozen project.');
          record.physics = view; publish({ physics: view });
        }, onEvent: event => {
        if (observation.push(event)) {
          // A consumer may cancel in response to ready. Capture semantic
          // anchors before publishing, so failure cannot hide admitted evidence.
          publish(captureRuntime());
        }
        publish({ event, ...(event.event === 'ready' ? { phase: 'running' } : {}) });
      } });
      if (physicsExpected) {
        physicsReader = runtime;
        if (!record.physics) throw buildError('runtime_physics2d_trace_invalid', 'Physics observation was not initialized.');
      }
      const trace = traceReader = controlProgram ? createSceneControlTraceReader(controlScene, controlProgram, {
        onRuntime: text => {
          if (projectReplay) {
            if (replayTerminal) { replayInvalidTail = true; return; }
            let event; try { event = JSON.parse(text.slice('VIENTO_RUNTIME:'.length)).event; } catch { /* Runtime reader reports malformed lines. */ }
            if (event === 'finished') { replayTerminal = text; return; }
          }
          runtime.push(text);
        },
        onSample: sample => {
          record.control.samples.push(JSON.parse(JSON.stringify(sample)));
          if (runtimeCase) record.verification.evaluation = evaluateRuntimeCase(runtimeCasePlan, runtimeCase, record.control.samples, { complete: false });
          if (observation.pushSample(sample)) {
            record.runtime = observation.snapshot();
            publish({ runtime: observation.snapshot(), controlSample: sample,
              ...(record.verification ? { verification: record.verification } : {}) });
          }
        },
      }) : null;
      record.status = 'running'; await saveRecord(sessionDirectory, 'session.json', record);
      publish({ phase: 'starting' });
      if (gameProgress) {
        await assertProgressLocation(gameProgress, [buildDirectory, sessionDirectory, projectBuildCacheRoot()]);
        const preview = Object.hasOwn(gameProgress, 'expectedRevision');
        progressService = await startGameProgressRuntimeService({ ...gameProgress, signal,
          ...(preview ? { onReceipts: receipts => publish({ previewProgressReceipts: receipts }) } : {}),
          captureSelectedState: async (inputAnchor, { signal: requestSignal } = {}) => {
            const anchor = validateGameProgressRuntimeAnchor(inputAnchor), deadline = performance.now() + 1500;
            for (;;) {
              if (requestSignal?.aborted || signal?.aborted || !progressRuntimeActive || !runtimeReader || runtimeReader.diagnostics.length) {
                throw buildError('game_progress_runtime_unavailable', 'The active admitted runtime state is unavailable.');
              }
              if (performance.now() >= deadline) throw buildError('game_progress_runtime_unobserved', 'The runtime did not admit the requested state in time.');
              // captureRuntime commits a detached view on each admitted event.
              // Polling that view avoids copying the whole session while waiting.
              const projectState = record.runtime.project, visit = projectState.visits.at(-1);
              if (projectState.sharedState?.revision >= anchor.stateRevision && visit?.index === anchor.visitIndex && visit.phase === 'ready') {
                return selectGameProgressRuntimeEntries({ profile: gameProgress.profile, anchor, project: projectState, plan });
              }
              if (projectState.sharedState?.revision > anchor.stateRevision || visit?.index > anchor.visitIndex
                || visit?.index === anchor.visitIndex && ['left', 'finished'].includes(visit.phase)) {
                throw buildError('game_progress_runtime_unobserved', 'The requested exact state was not admitted by this live runtime.');
              }
              await delay(5, undefined, { signal: requestSignal });
            }
          } });
        record.progress = { identity: gameProgressIdentity(gameProgress.profile), initial: progressService.snapshot, receipts: [] };
        if (preview) publish({ previewProgressReceipts: [] });
      }
      progressRuntimeActive = true;
      let result;
      try { result = await adapter.executePhase({ phase: 'run', tool: identifiedTool, directory: project, signal, timeoutMs, targetKind: plan.kind, mode: operation, smoke,
        ...(progressService ? { progressEnvironment: progressService.environment, onStop: () => {
          progressRuntimeActive = false;
          void progressService.close(); // Awaited in finally after process drain.
        } } : {}),
        ...(controlProgram ? { controlProgram: JSON.parse(JSON.stringify(controlProgram)) } : {}),
        ...(physicsControlProgram ? { physicsControlProgram: JSON.parse(JSON.stringify(physicsControlProgram)) } : {}),
        ...(capture ? { capturePath: path.join(sessionDirectory, 'preview.png') } : {}),
        onOutput: output => { publish({ output }); if (output.stream === 'stdout') (trace || runtime).push(output.text); } });
      } finally { progressRuntimeActive = false; }
      if (trace) trace.finish({ requireComplete: result.status === 'succeeded' });
      if (projectReplay && result.status === 'succeeded' && !signal?.aborted && replayTerminal && !replayInvalidTail && !trace.diagnostics.length) {
        replayFinalized = true; runtime.push(replayTerminal);
      }
      runtime.finish();
      record.phases.push({ phase: 'run', ...result }); record.events = runtime.events;
      record.diagnostics.push(...executionPhaseDiagnostics(adapter, result, plan), ...runtime.diagnostics, ...(trace?.diagnostics || []));
      if (replayInvalidTail) record.diagnostics.push({ severity: 'error', code: 'runtime_control_trace_invalid',
        message: 'Runtime frames followed the finite replay terminal.', objectId: controlScene.scene.objectId,
        sourcePath: controlScene.scene.sourcePath, propertyPath: '' });
      const lifecycle = runtime.lifecycle || { started: runtime.events.some(item => item.event === 'ready'),
        completed: runtime.events.some(item => item.event === 'finished') };
      if (!record.diagnostics.length && (!lifecycle.started || smoke && !lifecycle.completed)) {
        record.diagnostics.push(diagnostic(buildError('runtime_protocol_incomplete', 'Runtime exited without the required lifecycle events.'), plan));
      }
      if (physicsControlProgram && result.status === 'succeeded' && !record.diagnostics.length) {
        validateProjectPhysics2DReplayObservation(plan, record.physics);
        physicsReplayObserved = true;
      }
    }
    record.status = record.diagnostics.length ? (record.phases.some(item => item.status === 'cancelled') ? 'cancelled' : record.phases.some(item => item.status === 'timeout') ? 'timeout' : 'failed') : 'succeeded';
    if (capture && record.status === 'succeeded') record.capture = 'preview.png';
  } catch (error) {
    const status = signal?.aborted ? 'cancelled' : 'failed';
    const item = diagnostic(signal?.aborted ? buildError('runtime_cancelled', 'Runtime cancelled.') : error, plan);
    if (!record) return { ok: false, status, diagnostics: [item] };
    record.status = status; record.diagnostics.push(item);
  } finally {
    progressRuntimeActive = false;
    if (progressService) {
      try { await progressService.close(); }
      catch (error) { if (record) { record.status = signal?.aborted ? 'cancelled' : 'failed'; record.diagnostics.push(diagnostic(error, plan)); } }
      finally { if (record?.progress) record.progress.receipts = progressService.receipts(); }
    }
    // An exception or cancellation may interrupt the process before its normal
    // reader finalization. Keep accepted samples and diagnostics.
    if (traceReader && record) {
      // A throwing observer can interrupt the reader while it is dispatching
      // an already accepted line. Preserve its evidence without replaying that
      // same pending line during cleanup. Normal/cancelled process returns
      // have already finalized the reader above.
      for (const item of traceReader.diagnostics) if (!record.diagnostics.some(existing => JSON.stringify(existing) === JSON.stringify(item))) record.diagnostics.push(item);
    }
    if (physicsReader) {
      try { physicsReader.finish(); }
      catch (error) {
        record.status = signal?.aborted ? 'cancelled' : 'failed';
        record.diagnostics.push(diagnostic(error, plan));
      }
    }
    if (record?.physics && ['failed', 'cancelled', 'timeout'].includes(record.status)) record.physics.phase = 'incomplete';
    if (record?.physicsControl && record.status !== 'succeeded') record.physicsControl.complete = false;
    if (sessionDirectory) await fs.rm(path.join(sessionDirectory, 'project'), { recursive: true, force: true });
  }
  if (runtimeReader) {
    // Keep accepted evidence after normal completion, cancellation or a thrown observer.
    record.events = runtimeReader.events;
    if (runtimeReader.retention) record.eventRetention = { ...runtimeReader.retention };
    if (runtimeReader.lifecycle) record.lifecycle = { ...runtimeReader.lifecycle };
    if (runtimeReader.pause || runtimeReader.executionClock || runtimeReader.executionFrames || runtimeReader.animationRequests || runtimeReader.audioRequests || runtimeReader.eventPositions) {
      // Preserve the last admitted scheduling evidence even when cancellation
      // interrupts the process before its terminal observation can arrive.
      try { runtimeReader.finish(); }
      catch (error) {
        // Finalization can be the first notification after an early failure,
        // or flush a trailing frame whose observer throws. Persistence must
        // still complete with the last admitted window and a failed status.
        record.status = signal?.aborted ? 'cancelled' : 'failed';
        record.diagnostics.push(diagnostic(error, plan));
      }
      if (runtimeReader.pause) record.pause = runtimeReader.pause;
      if (runtimeReader.executionClock) record.executionClock = runtimeReader.executionClock;
      if (runtimeReader.executionFrames) record.executionFrames = runtimeReader.executionFrames;
      if (runtimeReader.animationRequests) record.animationRequests = runtimeReader.animationRequests;
      if (runtimeReader.audioRequests) record.audioRequests = runtimeReader.audioRequests;
      if (runtimeReader.eventPositions) record.eventPositions = runtimeReader.eventPositions;
      // A final unterminated envelope may have admitted a business frame.
      record.events = runtimeReader.events;
      if (runtimeReader.retention) record.eventRetention = { ...runtimeReader.retention };
      if (runtimeReader.lifecycle) record.lifecycle = { ...runtimeReader.lifecycle };
    }
  }
  // The initial reader notification can fail before runtimeReader is assigned.
  if (record.pause && ['failed', 'cancelled', 'timeout'].includes(record.status)) record.pause = { ...record.pause, phase: 'incomplete' };
  if (record.executionClock && ['failed', 'cancelled', 'timeout'].includes(record.status)) record.executionClock = { ...record.executionClock, phase: 'incomplete' };
  if (record.executionFrames && ['failed', 'cancelled', 'timeout'].includes(record.status)) record.executionFrames = { ...record.executionFrames, phase: 'incomplete' };
  if (record.eventPositions && ['failed', 'cancelled', 'timeout'].includes(record.status)) record.eventPositions = { ...record.eventPositions, phase: 'incomplete' };
  if (record.audioRequests && ['failed', 'cancelled', 'timeout'].includes(record.status)) record.audioRequests = { ...record.audioRequests, phase: 'incomplete' };
  if (record.animationRequests && ['failed', 'cancelled', 'timeout'].includes(record.status)) record.animationRequests = { ...record.animationRequests, phase: 'incomplete' };
  if (observation) {
    try { captureRuntime(); }
    catch (error) {
      record.status = signal?.aborted ? 'cancelled' : 'failed';
      record.diagnostics.push(diagnostic(error, plan));
    }
  }
  if (runtimeCase && record.verification) {
    if (signal?.aborted && record.status === 'succeeded') {
      record.status = 'cancelled'; record.diagnostics.push(diagnostic(buildError('runtime_cancelled', 'Runtime cancelled.'), plan));
    }
    try { record.verification.evaluation = evaluateRuntimeCase(runtimeCasePlan, runtimeCase, record.control.samples, { complete: record.status === 'succeeded' }); }
    catch (error) {
      record.diagnostics.push(diagnostic(error, plan)); record.status = 'failed';
      record.verification.evaluation = evaluateRuntimeCase(runtimeCasePlan, runtimeCase, [], { complete: false });
    }
  }
  if (physicsControlProgram && record.physicsControl) {
    if (signal?.aborted && record.status === 'succeeded') {
      record.status = 'cancelled'; record.diagnostics.push(diagnostic(buildError('runtime_cancelled', 'Runtime cancelled.'), plan));
    }
    record.physicsControl.complete = record.status === 'succeeded' && physicsReplayObserved;
    if (record.status !== 'succeeded' && record.physics) record.physics.phase = 'incomplete';
  }
  if (physicsReplayCase && record.physicsVerification) {
    try {
      record.physicsVerification.evaluation = evaluateProjectPhysics2DReplayCase(plan, physicsReplayCase, record.physics,
        { complete: record.status === 'succeeded' && record.physicsControl.complete });
    } catch (error) {
      record.status = 'failed'; record.physicsControl.complete = false;
      if (record.physics) record.physics.phase = 'incomplete';
      record.diagnostics.push(diagnostic(error, plan));
      record.physicsVerification.evaluation = { status: 'incomplete', checks: [] };
    }
  }

  const diagnosticSources = scenePlans(plan).flatMap(scene => [...(scene.behaviors ? [scene.behaviors.manifest.objectId, ...scene.behaviors.sources.map(source => source.objectId)] : []), ...(scene.animation ? [scene.animation.manifest.objectId] : []), ...(scene.physics ? [scene.physics.manifest.objectId] : [])]);
  if (diagnosticSources.length) record.diagnostics = attachFrozenDiagnosticSources(record.diagnostics, frozenSourceDocuments, diagnosticSources);
  if (playtest) finalizePlaytest(record, signal);
  if (physicsReplayCase) await commitPhysicsCaseRecord(sessionDirectory, record, signal, plan);
  else await saveRecord(sessionDirectory, 'session.json', record);
  // Final record persistence is the case commit point. Cancellation during
  // that awaited write must not leave a passed disk record behind.
  if (playtest && signal?.aborted && record.status !== 'cancelled') {
    finalizePlaytest(record, signal);
    await saveRecord(sessionDirectory, 'session.json', record);
  }
  if (runtimeCase && signal?.aborted && record.status === 'succeeded') {
    record.status = 'cancelled'; record.diagnostics.push(diagnostic(buildError('runtime_cancelled', 'Runtime cancelled.'), plan));
    record.verification.evaluation = evaluateRuntimeCase(runtimeCasePlan, runtimeCase, record.control.samples, { complete: false });
    await saveRecord(sessionDirectory, 'session.json', record);
  }
  if (physicsControlProgram && !physicsReplayCase && signal?.aborted && record.status === 'succeeded') {
    record.status = 'cancelled'; record.diagnostics.push(diagnostic(buildError('runtime_cancelled', 'Runtime cancelled.'), plan));
    record.physicsControl.complete = false;
    if (record.physics) record.physics.phase = 'incomplete';
    if (record.physicsVerification) record.physicsVerification.evaluation = { status: 'incomplete', checks: [] };
    await saveRecord(sessionDirectory, 'session.json', record);
  }
  return { ok: record.status === 'succeeded' && (!record.verification || record.verification.evaluation.status === 'passed')
    && (!record.physicsVerification || record.physicsVerification.evaluation.status === 'passed'), status: record.status, sessionDirectory, record };
}
