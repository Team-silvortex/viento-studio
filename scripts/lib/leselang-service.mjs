// Independent scalar scopes control saved World, discover actions, inspect film and menu drafts,
// or observe a host task or one durable progress slot.
// Only the default World scope can prepare proposals; only apply() writes.
import { randomUUID, createHash } from 'node:crypto';
import { isLeselangProgressScope } from '../../engine/leselang-progress-control.mjs';
import { createLeselangFilmHandlers } from './leselang-film-service.mjs';
import { createLeselangProgressService } from './leselang-progress-service.mjs';
import { captureScenePhysics2DCreationContext, createScenePhysics2DCreationRequest, validateScenePhysics2DCreationResult } from '../../engine/scene-physics2d-creation-contract.mjs';
import { SCENE_PHYSICS2D_FEATURE_VERSIONS } from '../../engine/scene-physics2d-authoring.mjs';
import { parseJsonSource } from '../../engine/json-source.mjs';
import { isDeepStrictEqual } from 'node:util';
import { captureSceneAnimationClipDirectory, captureSceneBehaviorCreateAnimation, proposeSceneBehaviorCreateAnimation } from '../../engine/scene-behavior-create-animation.mjs';
import { captureSceneBehaviorCreateReferences } from '../../engine/scene-behavior-create-references.mjs';
import { proposeSceneBehaviorCreateMenuTarget, proposeSceneBehaviorCreateMenuAppend,
  proposeSceneBehaviorCreateMenuValues, proposeSceneBehaviorCreateMenuMove } from '../../engine/scene-behavior-create-menu.mjs';
import { proposeSceneBehaviorCreateMenuRecovery } from '../../engine/project-menu-recovery.mjs';
import { inspectSceneBehaviors } from '../../engine/scene-behaviors.mjs';
import { proposeSceneBehaviorCreateScalarSet, proposeSceneBehaviorCreateScalarRemove } from '../../engine/scene-behavior-create-scalar-parameters.mjs';
import { createOperationRegistry } from '../vendor/leselang/operations/index.js';
import { createNodeLeselangRuntime, captureLeselangRuntimeDescription } from './leselang-runtime.mjs';
import { diagnosticSourcesPage, validateDiagnosticChanges } from '../../engine/build-diagnostic-changes.mjs';
import { isDiagnosticSourcePath, validateDiagnosticIndices } from '../../engine/build-diagnostic-navigation.mjs';
import { BUILD_DIAGNOSTIC_LIMIT, validateBuildDiagnostic } from '../../engine/build-diagnostic.mjs';
import { captureProjectJobTask, validateProjectJobOutput } from '../../engine/project-job-output.mjs';
import { captureProjectCapabilities } from '../../engine/project-capabilities.mjs';
import { captureObjectActions, createBuildReviewRequest } from '../../engine/object-actions.mjs';
import { describeLeselangControl, describeLeselangActionControl, describeLeselangMenuControl, describeLeselangFilmControl, describeLeselangTaskControl } from '../../engine/leselang-control-manifest.mjs';
import { LESELANG_PROFILE, LESELANG_LIMITS, LESELANG_OPERATIONS, LESELANG_READ_CAPABILITY,
  leselangWorldReadOperations, LESELANG_MENU_SCOPE, LESELANG_FILM_SCOPE,
  LESELANG_TASK_SCOPE, LESELANG_TASK_OPERATIONS, LESELANG_TASK_READ_CAPABILITY, LESELANG_TASK_LIMITS, captureLeselangCatalog, captureLeselangRecord,
  LESELANG_PROPOSE_CAPABILITY, LESELANG_BEHAVIOR_PROPOSE_CAPABILITY, LESELANG_PHYSICS2D_PROPOSE_CAPABILITY, captureLeselangRun, captureLeselangApply, leselangError,
  leselangText, leselangObject, leselangPage, leselangWorldSummary, leselangObjectSummary, leselangJson, leselangCreationSummary } from '../../engine/leselang-control.mjs';

const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const freeze = value => { if (value && typeof value === 'object' && !Object.isFrozen(value)) {
  Object.values(value).forEach(freeze); Object.freeze(value); } return value; };
const copy = value => structuredClone(value);
const cancelled = () => leselangError('leselang_cancelled', 'Leselang execution was cancelled.', 409);
const conflict = () => leselangError('leselang_world_changed', 'Saved World changed; reload and run again.', 409);
const checkSignal = signal => { if (signal.aborted) throw cancelled(); };
const diagnostic = error => ({ code: typeof error?.errorCode === 'string' && error.errorCode ? error.errorCode : 'leselang_worker_failed',
  message: String(error?.message || 'The Leselang worker failed.').slice(0, 1024) });

// Only summarize a captured, native-validated directory. A saved declaration
// can retain its higher schema even when none of its bodies still use motion.
function physicsCreationSummary(catalog) {
  const { worldId, baseRevision, status, documentRoot, documentTypes, scene, manifest } = catalog;
  const base = { worldId, baseRevision, status, documentRoot, documentTypes, scene, targetCount: catalog.targets.length,
    manifest: manifest ? Object.fromEntries(['objectId', 'objectRevision', 'sourcePath', 'sourceRevision', 'documentType', 'parserProfile', 'bodyCount']
      .map(key => [key, manifest[key]])) : null };
  const summary = { ...base, featureVersions: SCENE_PHYSICS2D_FEATURE_VERSIONS };
  if (manifest) {
    if ('sha256:' + createHash('sha256').update(manifest.content).digest('hex') !== manifest.sourceRevision) throw conflict();
    const { schemaVersion, bodies } = parseJsonSource(manifest.content).value;
    const motionCounts = { characterMotion: 0, oneWay: 0, horizontal: 0, vertical: 0 };
    for (const body of bodies) {
      if (body.characterMotion) motionCounts.characterMotion++;
      if (body.oneWay) motionCounts.oneWay++;
      if (body.platformMotion) motionCounts[body.platformMotion.kind]++;
    }
    summary.manifest = { ...base.manifest, schemaVersion, motionCounts };
  }
  // Preserve the complete existing result for directories near the scalar cap.
  // Optional motion metadata travels together. A too-large base still fails.
  try { return leselangJson(summary); }
  catch (error) {
    if (error.errorCode !== 'leselang_scalar_limit') throw error;
    return leselangJson(base);
  }
}

export function createLeselangService({ queryWorld, executeWorldCommand, filmEpisode, inspectBehaviorCreation, inspectAnimationDirectory, inspectBehaviorReferences, inspectPhysics2DCreation, canPropose = () => true,
  queryTaskOutput, canReadTasks = () => false, queryProgressSnapshot, queryProgressRecovery, canReadProgress = () => false,
  runtime = createNodeLeselangRuntime(), now = Date.now, timeoutMs = 15000 } = {}) {
  if ([queryWorld, executeWorldCommand, canPropose, canReadTasks, now].some(value => typeof value !== 'function')
    || !runtime || typeof runtime.describe !== 'function' || typeof runtime.createHost !== 'function') {
    throw new TypeError('Leselang requires trusted saved-World host ports.');
  }
  if ([filmEpisode, inspectBehaviorCreation, inspectAnimationDirectory, inspectBehaviorReferences, inspectPhysics2DCreation, queryTaskOutput].some(value => value !== undefined && typeof value !== 'function')) {
    throw new TypeError('Leselang domain inspection ports must be trusted functions.');
  }
  const progress = createLeselangProgressService({ queryProgressSnapshot, queryProgressRecovery, canReadProgress, runtime, timeoutMs });
  const lifetime = new AbortController(), proposals = new Map();
  let active = null, disposed = false;
  const allowed = () => !disposed && canPropose() === true;
  const assertOpen = () => { if (disposed) throw leselangError('leselang_closed', 'The Leselang host is closed.', 409); };
  const closeHost = owner => { const host = owner?.host; if (host) { owner.host = null; host.close(); } };
  const prune = () => { const timestamp = now(); for (const [id, entry] of proposals) if (entry.expiresAt <= timestamp) proposals.delete(id); };
  async function snapshot() {
    const result = await queryWorld({ command: 'world.inspect' });
    if (!result || typeof result.worldId !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(result.revision)
      || !Array.isArray(result.objects)) throw leselangError('leselang_world_unavailable', 'Saved World is unavailable.', 422);
    return freeze(copy(result));
  }
  const sameWorld = (view, id, revision) => { if (view.worldId !== id || view.revision !== revision) throw conflict(); };
  const publicProposal = entry => {
    const { command, preview, id, expiresAt } = entry;
    if (['behavior.create', 'physics2d.create'].includes(command.command)) return { id, expiresAt, command: command.command,
      objectId: command.objectId, sceneObjectId: command.sceneObjectId, documentType: command.documentType,
      sourcePath: command.sourcePath, content: command.content, baseRevision: command.baseRevision,
      sceneObjectRevision: command.sceneObjectRevision, sceneSourceRevision: command.sceneSourceRevision, changes: copy(preview.changes) };
    return { id, expiresAt, command: 'property.set', objectId: command.objectId,
      propertyPath: command.propertyPath, sourcePath: preview.change.sourcePath, label: preview.change.label,
      beforeValue: preview.change.beforeValue, afterValue: preview.change.afterValue,
      baseRevision: command.baseRevision, objectRevision: command.objectRevision, sourceRevision: command.sourceRevision };
  };
  function proposalEntry(raw) {
    const { proposalId } = captureLeselangApply(raw);
    assertOpen(); const entry = proposals.get(proposalId);
    if (!entry) throw leselangError('leselang_proposal_missing', 'This proposal is unavailable or already consumed.', 404);
    if (entry.expiresAt <= now()) { proposals.delete(proposalId); throw leselangError('leselang_proposal_expired', 'This proposal expired; run again.', 409); }
    return entry;
  }
  const taskAllowed = () => {
    try { return !disposed && typeof queryTaskOutput === 'function' && canReadTasks() === true; } catch { return false; }
  };
  const taskIdentity = value => value === null ? null : Object.fromEntries(
    ['jobId', 'backendId', 'buildId', 'snapshotId', 'kind'].map(key => [key, value[key]]));
  const taskChanged = () => leselangError('leselang_task_changed', 'The host-owned task changed; read its current identity again.', 409);
  const sameTask = (value, origin) => { if (!isDeepStrictEqual(taskIdentity(value), taskIdentity(origin))) throw taskChanged(); };
  const assertTaskRead = signal => {
    checkSignal(signal); assertOpen();
    if (typeof queryTaskOutput !== 'function') throw leselangError('leselang_task_unavailable', 'This host does not expose owned task output.', 422);
    if (!taskAllowed()) throw leselangError('leselang_task_read_forbidden', 'Host task observation is not granted.', 403);
  };
  // Consumers own cancellation. Abandoning an inspection never closes or
  // cancels the execution job, even if a trusted read port settles later.
  async function taskQuery(request, signal) {
    assertTaskRead(signal);
    const reading = Promise.resolve().then(() => { assertTaskRead(signal); return queryTaskOutput(Object.freeze(request), { signal }); });
    reading.catch(() => {});
    let cancel;
    const interrupted = new Promise((_, reject) => { cancel = () => reject(cancelled()); signal.addEventListener('abort', cancel, { once: true }); });
    try { const value = await Promise.race([reading, interrupted]); assertTaskRead(signal); return value; }
    finally { signal.removeEventListener('abort', cancel); }
  }
  function taskHead(value) {
    if (value === null) return null;
    try {
      const data = captureLeselangRecord(value, ['jobId', 'backendId', 'buildId', 'snapshotId', 'kind', 'status', 'phase', 'retention']);
      const { jobId, ...fields } = data;
      return captureProjectJobTask({ id: jobId, ...fields });
    } catch { throw leselangError('leselang_task_invalid', 'The trusted task observation is invalid.', 422); }
  }
  const readTaskHead = async signal => taskHead(await taskQuery({ type: 'current' }, signal));
  async function taskCatalog(externalSignal) {
    const signal = AbortSignal.any([lifetime.signal, ...(externalSignal ? [externalSignal] : [])]);
    checkSignal(signal); assertOpen();
    const execution = captureLeselangRuntimeDescription(await runtime.describe({ signal }));
    checkSignal(signal); assertOpen();
    const canRead = taskAllowed(), currentTask = canRead ? await readTaskHead(signal) : null;
    const control = describeLeselangTaskControl({ runtimeAvailable: execution.available,
      taskOutputAvailable: typeof queryTaskOutput === 'function', canReadTasks: canRead });
    return { supported: true, scope: LESELANG_TASK_SCOPE, available: execution.available && canRead, runtime: execution,
      profile: LESELANG_PROFILE, protocolVersion: execution.protocolVersion ?? null, operations: copy(LESELANG_TASK_OPERATIONS),
      control, currentTask, canPropose: false, limits: { sourceBytes: LESELANG_LIMITS.sourceBytes,
        argumentBytes: LESELANG_LIMITS.argumentBytes, argumentTotalBytes: LESELANG_LIMITS.argumentTotalBytes,
        arguments: LESELANG_LIMITS.arguments, ...LESELANG_TASK_LIMITS } };
  }
  async function runTask(request, externalSignal) {
    assertOpen();
    if (active) throw leselangError('leselang_busy', 'Another Leselang request is active.', 409);
    const controller = new AbortController(), signal = AbortSignal.any([controller.signal, lifetime.signal,
      ...(externalSignal ? [externalSignal] : [])]);
    const owner = { controller, host: null }; active = owner;
    let calls = 0, callbackDiagnostic = null;
    try {
      assertTaskRead(signal);
      const origin = await readTaskHead(signal);
      if ((origin?.jobId ?? null) !== request.expectedJobId) throw taskChanged();
      const execution = captureLeselangRuntimeDescription(await runtime.describe({ signal }));
      checkSignal(signal);
      if (!execution.available) throw leselangError('leselang_worker_unavailable', 'The trusted Leselang execution runtime is unavailable.', 422);
      const observedHead = async currentSignal => { const value = await readTaskHead(currentSignal); sameTask(value, origin); return value; };
      const output = async (jobId, offset, withLogs, currentSignal) => {
        assertTaskRead(currentSignal);
        if (!origin || jobId !== origin.jobId) throw taskChanged();
        if (typeof offset !== 'bigint' || offset < 0n || offset > BigInt(Number.MAX_SAFE_INTEGER)) {
          throw leselangError('leselang_task_cursor_invalid', 'The task log cursor is invalid.', 400);
        }
        const query = { jobId, logAfter: Number(offset), eventAfter: 0,
          logLimit: withLogs ? LESELANG_TASK_LIMITS.logCodeUnits : 0, eventLimit: 0 };
        const raw = await taskQuery({ type: withLogs ? 'logs' : 'summary', jobId, logAfter: query.logAfter }, currentSignal);
        let value;
        try { value = validateProjectJobOutput(raw, query); }
        catch { throw leselangError('leselang_task_invalid', 'The trusted task output receipt is invalid.', 422); }
        sameTask(value, origin);
        return value;
      };
      const diagnosticComparison = type => async ({ job_id, previous_job_id, offset }, context) => {
        if (!origin || job_id !== origin.jobId) throw taskChanged();
        const unavailable = () => leselangError('leselang_task_diagnostic_changes_unavailable',
          'Choose consecutive completed plans for the same target.', 422);
        if (origin.kind !== 'plan' || !['succeeded', 'failed'].includes(origin.status)
          || !uuid(previous_job_id) || previous_job_id === job_id) throw unavailable();
        const bySource = type === 'diagnosticSources';
        const invalidOffset = () => leselangError('leselang_task_diagnostic_offset_invalid', 'Invalid diagnostic source offset.', 400);
        if (bySource && (typeof offset !== 'bigint' || offset < 0n || offset > BigInt(2 * BUILD_DIAGNOSTIC_LIMIT))) throw invalidOffset();
        let changes;
        try {
          const result = await taskQuery({ type, jobId: job_id, previousJobId: previous_job_id }, context.signal);
          changes = bySource ? diagnosticSourcesPage(result, Number(offset)) : validateDiagnosticChanges(result);
        } catch (error) {
          if (error?.errorCode === 'build_job_missing') throw taskChanged();
          if (error?.errorCode === 'build_diagnostic_changes_unavailable') throw unavailable();
          if (bySource && error?.errorCode === 'build_diagnostic_offset_invalid') throw invalidOffset();
          if (error?.errorCode?.startsWith('leselang_')) throw error;
          throw leselangError('leselang_task_invalid', 'The diagnostic comparison is invalid.', 422);
        }
        if (changes.jobId !== job_id || changes.previousJobId !== previous_job_id || changes.backendId !== origin.backendId) throw taskChanged();
        if (!uuid(changes.targetId)) throw leselangError('leselang_task_invalid', 'The comparison target is invalid.', 422);
        return leselangJson(changes);
      };
      const diagnosticIndices = bySource => async ({ job_id, previous_job_id, change, severity, source_path }, context) => {
        if (!origin || job_id !== origin.jobId) throw taskChanged();
        const unavailable = () => leselangError('leselang_task_diagnostic_indices_unavailable',
          'Choose a completed plan or build and its matching diagnostic filters.', 422);
        if (!['plan', 'build'].includes(origin.kind) || !['succeeded', 'failed'].includes(origin.status)) throw unavailable();
        if (bySource && !isDiagnosticSourcePath(source_path)
          || !['all', 'added', 'remaining'].includes(change) || !['all', 'error', 'warning', 'info'].includes(severity)
          || (change === 'all' ? previous_job_id !== '' : !uuid(previous_job_id) || previous_job_id === job_id)) {
          throw leselangError('leselang_task_diagnostic_filter_invalid', 'Invalid task diagnostic filters.', 400);
        }
        if (change !== 'all' && origin.kind !== 'plan') throw unavailable();
        const sourcePath = bySource ? source_path : undefined;
        let result;
        try {
          const raw = await taskQuery({ type: 'diagnosticIndices', jobId: job_id, previousJobId: previous_job_id, change, severity,
            ...(bySource ? { sourcePath } : {}) }, context.signal);
          result = validateDiagnosticIndices(raw);
        } catch (error) {
          if (error?.errorCode === 'build_job_missing') throw taskChanged();
          if (['build_diagnostic_changes_unavailable', 'build_diagnostic_indices_unavailable'].includes(error?.errorCode)) throw unavailable();
          if (error?.errorCode?.startsWith('leselang_')) throw error;
          throw leselangError('leselang_task_invalid', 'The diagnostic index list is invalid.', 422);
        }
        if (result.jobId !== job_id || result.previousJobId !== previous_job_id || result.backendId !== origin.backendId) throw taskChanged();
        if (!uuid(result.targetId) || result.change !== change || result.severity !== severity || result.sourcePath !== sourcePath) {
          throw leselangError('leselang_task_invalid', 'The diagnostic index list does not match the request.', 422);
        }
        return leselangJson(result);
      };
      const handlers = {
        'studio.task.current': async (_, context) => { const value = await observedHead(context.signal); return value === null ? null : leselangJson(value); },
        'studio.task.summary': async ({ job_id }, context) => {
          const value = await output(job_id, 0n, false, context.signal);
          const meta = stream => Object.fromEntries(['unit', 'limit', 'total', 'retained', 'dropped'].map(key => [key, stream[key]]));
          return leselangJson({ ...taskIdentity(value), status: value.status, phase: value.phase,
            retention: { logs: meta(value.logs), events: meta(value.events) } });
        },
        'studio.task.logs': async ({ job_id, offset }, context) => leselangJson(await output(job_id, offset, true, context.signal)),
        'studio.task.diagnostic': async ({ job_id, index }, context) => {
          if (!origin || job_id !== origin.jobId) throw taskChanged();
          if (typeof index !== 'bigint' || index < 0n || index >= BigInt(BUILD_DIAGNOSTIC_LIMIT)) {
            throw leselangError('leselang_task_diagnostic_index', 'Invalid diagnostic index.', 400);
          }
          let row;
          try {
            const raw = await taskQuery({ type: 'diagnostic', jobId: job_id, index: Number(index) }, context.signal);
            row = validateBuildDiagnostic(raw);
          } catch (error) {
            if (error?.errorCode === 'build_job_missing') throw taskChanged();
            if (error?.errorCode === 'build_diagnostic_unavailable') {
              throw leselangError('leselang_task_diagnostic_unavailable', 'Choose a diagnostic from a completed plan or build.', 422);
            }
            if (error?.errorCode?.startsWith('leselang_')) throw error;
            throw leselangError('leselang_task_invalid', 'The trusted task diagnostic is invalid.', 422);
          }
          if (row.jobId !== origin.jobId || row.backendId !== origin.backendId || row.kind !== origin.kind
            || origin.status !== 'running' && row.status !== origin.status) throw taskChanged();
          if (row.index !== Number(index) || !uuid(row.targetId)) {
            throw leselangError('leselang_task_invalid', 'The trusted diagnostic does not match the request.', 422);
          }
          return leselangJson(row);
        },
        'studio.task.diagnostic_changes': diagnosticComparison('diagnosticChanges'),
        'studio.task.diagnostic_indices': diagnosticIndices(false),
        'studio.task.source_diagnostic_indices': diagnosticIndices(true),
        'studio.task.diagnostic_sources': diagnosticComparison('diagnosticSources'),
      };
      const registry = createOperationRegistry(LESELANG_TASK_OPERATIONS.map(schema => ({ ...schema,
        async handle(args, context) {
          try { assertTaskRead(context.signal); const value = await handlers[schema.name](args, context); calls++; return value; }
          catch (error) { callbackDiagnostic = diagnostic(error); throw error; }
        } })));
      const plan = freeze({ summary: 'Read one host-owned Studio task', source: request.source, arguments: request.arguments, inputMode: 'named_strings' });
      const host = await runtime.createHost({ profile: LESELANG_PROFILE, registry, timeoutMs, signal,
        grants: () => !signal.aborted && taskAllowed() ? [LESELANG_TASK_READ_CAPABILITY] : [],
        observe: () => ({ scope: LESELANG_TASK_SCOPE, task: taskIdentity(origin), proposals: 0 }),
        verify: ({ report, before, after, signal: verificationSignal }) => !verificationSignal.aborted
          && report.profile === LESELANG_PROFILE && report.effects === calls && before.scope === LESELANG_TASK_SCOPE
          && after.scope === LESELANG_TASK_SCOPE && before.proposals === 0 && after.proposals === 0 && isDeepStrictEqual(before.task, after.task) });
      if (!host || !['execute', 'verify', 'close'].every(key => typeof host[key] === 'function')) {
        try { if (typeof host?.close === 'function') host.close(); } catch { /* Reject an invalid trusted carrier. */ }
        throw leselangError('leselang_runtime_invalid', 'The trusted Leselang execution host is invalid.', 422);
      }
      owner.host = host; checkSignal(signal);
      const result = await host.execute(plan, signal); checkSignal(signal);
      if (await host.verify(result, plan, signal) !== true) throw leselangError('leselang_verification_failed', 'Leselang application verification failed.', 422);
      checkSignal(signal); sameTask(await readTaskHead(signal), origin); assertTaskRead(signal);
      return { status: 'verified', scope: LESELANG_TASK_SCOPE, task: taskIdentity(origin), report: JSON.parse(result), proposals: [] };
    } catch (error) {
      if (signal.aborted || disposed) throw cancelled();
      if (error?.errorCode?.startsWith('leselang_')) throw error;
      throw leselangError('leselang_execution_failed', 'Leselang task observation did not complete and verify.', 422,
        { diagnostics: [callbackDiagnostic || diagnostic(error)] });
    } finally { closeHost(owner); if (active === owner) active = null; }
  }
  return Object.freeze({
    // Local CLI port only. The HTTP adapter exposes catalog/run/apply, and this
    // exports the exact verified command rather than rebuilding it from a view.
    proposalApplyRequest(raw) { return { ...copy(proposalEntry(raw).command), mode: 'apply' }; },
    async catalog(options, { signal } = {}) {
      if (isLeselangProgressScope(options)) { assertOpen(); return progress.catalog(options, { signal }); }
      const request = captureLeselangCatalog(options);
      if (request.scope === LESELANG_TASK_SCOPE) return taskCatalog(signal);
      assertOpen(); prune();
      if (signal) checkSignal(signal);
      const [description, view] = await Promise.all([runtime.describe({ signal }), snapshot()]);
      if (signal) checkSignal(signal);
      assertOpen();
      const execution = captureLeselangRuntimeDescription(description);
      const operations = leselangWorldReadOperations(request.scope);
      if (operations) {
        const menu = request.scope === LESELANG_MENU_SCOPE, film = request.scope === LESELANG_FILM_SCOPE;
        const { sourceBytes, argumentBytes, argumentTotalBytes, arguments: count, scalarBytes } = LESELANG_LIMITS;
        return { supported: true, scope: request.scope, available: execution.available, runtime: execution,
          profile: LESELANG_PROFILE, protocolVersion: execution.protocolVersion ?? null,
          operations: copy(operations),
          control: menu ? describeLeselangMenuControl({ runtimeAvailable: execution.available,
            behaviorCreationAvailable: typeof inspectBehaviorCreation === 'function',
            behaviorReferencesAvailable: typeof inspectBehaviorReferences === 'function' })
            : film ? describeLeselangFilmControl({ runtimeAvailable: execution.available, filmEpisodeAvailable: Boolean(filmEpisode) })
              : describeLeselangActionControl({ runtimeAvailable: execution.available }),
          world: { id: view.worldId, revision: view.revision }, canPropose: false,
          limits: { sourceBytes, argumentBytes, argumentTotalBytes, arguments: count, scalarBytes, ...(menu || film ? { page: LESELANG_LIMITS.page } : {}) } };
      }
      const canPropose = allowed();
      return { supported: true, available: execution.available, runtime: execution,
        profile: LESELANG_PROFILE, protocolVersion: execution.protocolVersion ?? null, operations: copy(LESELANG_OPERATIONS),
        control: describeLeselangControl({ runtimeAvailable: execution.available, canPropose,
          behaviorCreationAvailable: typeof inspectBehaviorCreation === 'function',
          physics2DCreationAvailable: typeof inspectPhysics2DCreation === 'function',
          behaviorReferencesAvailable: typeof inspectBehaviorReferences === 'function',
          animationDirectoryAvailable: typeof inspectAnimationDirectory === 'function' }),
        world: { id: view.worldId, revision: view.revision }, canPropose, limits: { ...LESELANG_LIMITS } };
    },
    async run(raw, { signal: externalSignal } = {}) {
      if (isLeselangProgressScope(raw)) {
        assertOpen();
        if (active) throw leselangError('leselang_busy', 'Another Leselang request is active.', 409);
        const controller = new AbortController(), owner = { controller, host: null }; active = owner;
        const signal = AbortSignal.any([controller.signal, lifetime.signal, ...(externalSignal ? [externalSignal] : [])]);
        try { return await progress.run(raw, { signal }); }
        finally { if (active === owner) active = null; }
      }
      const request = captureLeselangRun(raw);
      if (request.scope === LESELANG_TASK_SCOPE) return runTask(request, externalSignal);
      assertOpen(); prune();
      if (active) throw leselangError('leselang_busy', 'Another Leselang request is active.', 409);
      const controller = new AbortController(), signal = AbortSignal.any([controller.signal, lifetime.signal,
        ...(externalSignal ? [externalSignal] : [])]);
      const owner = { controller, host: null }; active = owner;
      let staged = null, calls = 0, callbackDiagnostic = null;
      try {
        checkSignal(signal);
        const view = await snapshot();
        checkSignal(signal); sameWorld(view, request.expectedWorldId, request.expectedRevision);
        const execution = captureLeselangRuntimeDescription(await runtime.describe({ signal }));
        checkSignal(signal);
        if (!execution.available) throw leselangError('leselang_worker_unavailable', 'The trusted Leselang execution runtime is unavailable.', 422);
        const scopedRead = leselangWorldReadOperations(request.scope);
        const grantProposal = () => !scopedRead && request.allowProposals && allowed();
        const creationReads = new Map(), animationReads = new Map(), referenceReads = new Map(), physicsCreationReads = new Map();
        // This run owns one captured requirement plan. It does not cache a
        // completed World read or replace the fresh final revision check.
        let capabilityRead;
        async function projectCapabilities() {
          if (!capabilityRead) capabilityRead = (async () => {
            const raw = await queryWorld({ command: 'project.capabilities', expectedRevision: view.revision });
            checkSignal(signal);
            try {
              if (typeof view.world?.projectId !== 'string' || !view.world.projectId) throw new TypeError('Missing project identity.');
              return captureProjectCapabilities(raw, { worldId: view.worldId, revision: view.revision,
                projectId: view.world.projectId });
            } catch { throw leselangError('leselang_project_capabilities_invalid', 'The trusted project capability receipt is invalid.', 422); }
          })();
          return capabilityRead;
        }
        const capabilityOrigin = value => ({ worldId: value.worldId, revision: value.revision, projectId: value.projectId,
          scope: value.scope, hostAvailabilityVerified: value.hostAvailabilityVerified, profileState: value.profileState });
        const capabilityIds = value => [...new Set([...value.plan.capabilities.map(row => row.capability),
          ...value.plan.requests.map(row => row.capability)])].sort();
        const domainScene = (raw, sceneId, revisionKey) => {
          sameWorld({ worldId: raw?.worldId, revision: raw?.[revisionKey] }, view.worldId, view.revision);
          const object = leselangObject(view, sceneId), ref = object.documentRefs[0];
          if (raw?.scene?.objectId !== sceneId || raw.scene.sourcePath !== ref?.sourcePath
            || raw.scene.sourceRevision !== ref?.sourceRevision
            || revisionKey === 'baseRevision' && raw.scene.objectRevision !== object.revision) throw conflict();
        };
        async function creation(sceneId) {
          leselangText(sceneId);
          if (typeof inspectBehaviorCreation !== 'function') throw leselangError('leselang_domain_unavailable', 'Behavior creation inspection is unavailable.', 422);
          if (!creationReads.has(sceneId)) creationReads.set(sceneId, (async () => {
            const raw = await inspectBehaviorCreation({ sceneObjectId: sceneId }); checkSignal(signal);
            domainScene(raw, sceneId, 'baseRevision');
            if (raw?.format !== 'viento-behavior-creation-context' || raw.schemaVersion !== 1
              || !Array.isArray(raw.scene.instances) || !Array.isArray(raw.sources) || !Array.isArray(raw.documentTypes)) {
              throw leselangError('leselang_domain_invalid', 'The behavior creation directory is invalid.', 422);
            }
            for (const source of raw.sources) {
              const object = leselangObject(view, source.objectId), ref = object.documentRefs[0];
              if (source.sourcePath !== ref?.sourcePath || source.sourceRevision !== ref?.sourceRevision) throw conflict();
            }
            return freeze(copy(raw));
          })());
          return creationReads.get(sceneId);
        }
        async function physicsCreation(sceneId) {
          leselangText(sceneId);
          if (typeof inspectPhysics2DCreation !== 'function') throw leselangError('leselang_domain_unavailable', 'Physics2D creation inspection is unavailable.', 422);
          if (!physicsCreationReads.has(sceneId)) physicsCreationReads.set(sceneId, (async () => {
            const raw = await inspectPhysics2DCreation({ sceneObjectId: sceneId }); checkSignal(signal);
            domainScene(raw, sceneId, 'baseRevision');
            let catalog;
            try { catalog = captureScenePhysics2DCreationContext(raw, sceneId); }
            catch { throw leselangError('leselang_domain_invalid', 'The Physics2D creation directory is invalid.', 422); }
            for (const entry of [...catalog.targets, ...(catalog.manifest ? [catalog.manifest] : [])]) {
              const object = leselangObject(view, entry.objectId), ref = object.documentRefs[0];
              if (entry.sourcePath !== ref?.sourcePath || entry.sourceRevision !== undefined && entry.sourceRevision !== ref.sourceRevision
                || entry.objectRevision !== undefined && entry.objectRevision !== object.revision) throw conflict();
            }
            return catalog;
          })());
          return physicsCreationReads.get(sceneId);
        }
        async function animation(sceneId) {
          leselangText(sceneId);
          if (typeof inspectAnimationDirectory !== 'function') throw leselangError('leselang_domain_unavailable', 'Animation directory inspection is unavailable.', 422);
          if (!animationReads.has(sceneId)) animationReads.set(sceneId, (async () => {
            const raw = await inspectAnimationDirectory({ sceneObjectId: sceneId }); checkSignal(signal);
            domainScene(raw, sceneId, 'revision');
            return { raw: freeze(copy(raw)), directory: captureSceneAnimationClipDirectory(raw, sceneId) };
          })());
          return (await animationReads.get(sceneId)).directory;
        }
        const creationOrigin = catalog => ({ worldId: catalog.worldId, baseRevision: catalog.baseRevision,
          scene: Object.fromEntries(['objectId', 'objectRevision', 'sourcePath', 'sourceRevision'].map(key => [key, catalog.scene[key]])) });
        async function references(sceneId, assemblyId = null) {
          leselangText(sceneId); if (assemblyId !== null) leselangText(assemblyId);
          if (typeof inspectBehaviorReferences !== 'function') throw leselangError('leselang_domain_unavailable', 'Behavior reference inspection is unavailable.', 422);
          const key = JSON.stringify([sceneId, assemblyId]);
          if (!referenceReads.has(key)) referenceReads.set(key, (async () => {
            // Both domains read the same saved state; the trusted backend may
            // coalesce their concurrent capture. Observe both rejections, retain
            // creation's error precedence, and keep cancellation consumer-local.
            const [created, inspected] = await Promise.allSettled([
              creation(sceneId),
              Promise.resolve().then(() => inspectBehaviorReferences({ sceneObjectId: sceneId, assemblyObjectId: assemblyId })),
            ]);
            checkSignal(signal);
            if (created.status === 'rejected') throw created.reason;
            if (inspected.status === 'rejected') throw inspected.reason;
            const origin = creationOrigin(created.value), raw = inspected.value;
            domainScene(raw, sceneId, 'revision');
            const catalog = captureSceneBehaviorCreateReferences(origin, raw);
            if (assemblyId !== null && catalog.selectedAssembly?.objectId !== assemblyId
              || assemblyId === null && catalog.selectedAssembly !== null) throw conflict();
            const entries = [...catalog.instances, ...catalog.assemblies,
              ...(catalog.selectedAssembly ? [catalog.selectedAssembly, ...catalog.selectedAssembly.members,
                ...(catalog.selectedAssembly.inputMap ? [catalog.selectedAssembly.inputMap] : [])] : [])];
            for (const entry of entries) {
              const object = view.objects.find(item => item.id === entry.objectId), ref = object?.documentRefs[0];
              if (entry.sourcePath !== ref?.sourcePath || entry.sourceRevision !== ref?.sourceRevision) throw conflict();
            }
            return { catalog, origin };
          })());
          return referenceReads.get(key);
        }
        const menuAssembly = directory => {
          const { members, inputMap, actions, ...assembly } = directory.selectedAssembly;
          return assembly;
        };
        const menuContent = value => {
          try { return leselangText(value.content, LESELANG_LIMITS.scalarBytes); }
          catch { throw leselangError('leselang_scalar_limit', 'The complete menu parameter fragment exceeds the 4096-byte operation budget.', 413); }
        };
        const scalarParametersContent = value => {
          try { return leselangText(value.content, LESELANG_LIMITS.scalarBytes); }
          catch { throw leselangError('leselang_scalar_limit', 'The complete parameter fragment exceeds the 4096-byte operation budget.', 413); }
        };
        const selected = (rows, key, id) => {
          const value = rows.find(item => item[key] === id);
          if (!value) throw leselangError('leselang_directory_entry_missing', 'The saved directory entry is unavailable.', 404);
          return value;
        };
        const prepareProposal = async (command, context, validatePreview) => {
          if (!grantProposal()) throw leselangError('leselang_proposal_forbidden', 'World proposals are not granted.', 403);
          if (staged) throw leselangError('leselang_proposal_limit', 'A program may prepare only one World proposal.', 422);
          const preview = await executeWorldCommand(copy(command)); checkSignal(context.signal);
          if (!grantProposal()) throw leselangError('leselang_proposal_forbidden', 'World proposals are no longer granted.', 403);
          const { mode, ...input } = command;
          if (preview?.status !== 'preview' || preview.baseRevision !== view.revision
            || preview.worldId !== view.worldId
            || command.command === 'property.set' && !preview.change
            || ['behavior.create', 'physics2d.create'].includes(command.command) && (!Array.isArray(preview.changes) || preview.changes.length !== 2
              || preview.changes[0].kind !== command.command || preview.changes[0].objectId !== command.objectId
              || preview.changes[0].afterText !== command.content || preview.changes[0].sourcePath !== command.sourcePath
              || preview.changes[1].kind !== 'relation.add' || preview.changes[1].objectId !== command.sceneObjectId
              || preview.changes[1].targetObjectId !== command.objectId
              || command.command === 'physics2d.create' && (preview.changes[1].relation?.kind !== 'references' || preview.changes[1].relation.slot !== 'physics2d'
                || preview.changes[1].relation.targetId !== command.objectId)
              || !isDeepStrictEqual(preview.proposal?.commands, [{ id: command.command, input }]))) {
            throw leselangError('leselang_preview_invalid', 'The World command preview was not accepted.', 422);
          }
          if (validatePreview) {
            try { validatePreview(preview); }
            catch { throw leselangError('leselang_preview_invalid', 'The complete World command preview was not accepted.', 422); }
          }
          return context.commit(() => {
            if (staged) throw leselangError('leselang_proposal_limit', 'A program may prepare only one World proposal.', 422);
            const id = randomUUID(); staged = freeze({ id, command, preview: copy(preview) }); return id;
          });
        };
        async function readObjectActions({ object_id }, context, select) {
          const object = leselangObject(view, object_id), sourceRevision = object.documentRefs?.[0]?.sourceRevision;
          if (typeof sourceRevision !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(sourceRevision)) {
            throw leselangError('leselang_source_unavailable', 'The saved object has no readable source identity.', 422);
          }
          const raw = await queryWorld({ command: 'object.actions', objectId: object.id, expectedRevision: view.revision });
          checkSignal(context.signal);
          let result;
          try {
            result = select(raw, { worldId: view.worldId, revision: view.revision, objectId: object.id, sourceRevision });
          } catch (error) {
            if (error?.errorCode === 'build_review_unavailable') {
              throw leselangError('leselang_build_review_unavailable', 'Select a saved scene or assembly with Build planning available.', 422);
            }
            throw leselangError('leselang_object_actions_invalid', 'The trusted object action receipt is invalid.', 422);
          }
          return leselangJson(result);
        }
        const handlers = {
          ...(request.scope === LESELANG_FILM_SCOPE ? createLeselangFilmHandlers({ filmEpisode, view, signal }) : {}),
          'studio.world.summary': () => leselangWorldSummary(view),
          'studio.project.capabilities.summary': async () => {
            const value = await projectCapabilities();
            return leselangJson({ ...capabilityOrigin(value), satisfied: value.plan.satisfied,
              moduleCount: value.plan.modules.length, registeredCapabilityCount: value.plan.capabilities.length,
              requestedCapabilityCount: value.plan.requests.length, availableDirectoryCount: capabilityIds(value).length,
              diagnosticCount: value.plan.diagnostics.length });
          },
          'studio.project.capabilities.page': async ({ offset }) => {
            const value = await projectCapabilities();
            // This directory has a narrower count bound than existing World
            // pages while retaining their unsigned offset and UTF-8 budget.
            return leselangPage(capabilityIds(value), offset).slice(0, 16);
          },
          'studio.project.capability.summary': async ({ capability }) => {
            leselangText(capability, 192, { nonempty: true });
            const value = await projectCapabilities(), provider = value.plan.capabilities.find(row => row.capability === capability),
              requests = value.plan.requests.filter(row => row.capability === capability);
            if (!provider && !requests.length) throw leselangError('leselang_capability_missing', 'The project capability directory entry is unavailable.', 404);
            return leselangJson({ ...capabilityOrigin(value), capability, registered: Boolean(provider),
              provider: provider ? { moduleId: provider.moduleId, apiVersion: provider.apiVersion, domain: provider.domain, active: provider.active } : null,
              requests, diagnostics: value.plan.diagnostics.filter(row => row.capability === capability) });
          },
          'studio.world.valid': () => !(view.diagnostics || []).some(item => item.severity === 'error'),
          'studio.objects.page': ({ search, type_ref, offset }) => {
            const needle = search.toLowerCase();
            return leselangPage(view.objects.filter(object => (!type_ref || object.typeRef === type_ref)
              && (!needle || [object.id, object.name, object.documentRefs[0]?.sourcePath || '']
                .some(value => value.toLowerCase().includes(needle)))).map(object => object.id), offset);
          },
          'studio.object.summary': ({ object_id }) => leselangObjectSummary(view, object_id),
          'studio.object.actions': (args, context) => readObjectActions(args, context, captureObjectActions),
          'studio.object.build_review': (args, context) => readObjectActions(args, context, createBuildReviewRequest),
          'studio.object.source_location': async ({ object_id, property_path }, context) => {
            const object = leselangObject(view, object_id), ref = object.documentRefs[0];
            leselangText(property_path);
            const pointer = value => typeof value === 'string' && (value === '' || value.startsWith('/')) && !/~(?:[^01]|$)/.test(value);
            if (property_path.length > 1024 || !pointer(property_path)) throw leselangError('leselang_request_invalid', 'Use a valid JSON Pointer for source location.');
            if (!ref || typeof ref.sourcePath !== 'string' || typeof ref.sourceRevision !== 'string') {
              throw leselangError('leselang_source_unavailable', 'The saved object has no readable source identity.', 422);
            }
            const raw = await queryWorld({ command: 'object.locate', objectId: object.id,
              propertyPath: property_path, expectedRevision: view.revision });
            checkSignal(context.signal);
            let data, location;
            try {
              data = captureLeselangRecord(raw, ['worldId', 'revision', 'objectId', 'objectRevision',
                'sourcePath', 'sourceRevision', 'propertyPath', 'location']);
              location = data.location === null ? null : captureLeselangRecord(data.location,
                ['start', 'end', 'encoding', 'propertyPath', 'exact']);
              if (location && (!Number.isSafeInteger(location.start) || location.start < 0
                || !Number.isSafeInteger(location.end) || location.end <= location.start
                || location.end > 131072 || location.encoding !== 'utf-16' || !pointer(location.propertyPath)
                || typeof location.exact !== 'boolean' || location.exact !== (location.propertyPath === property_path)
                || location.propertyPath !== property_path && !property_path.startsWith(location.propertyPath + '/'))) {
                throw new TypeError('Invalid source location.');
              }
            } catch { throw leselangError('leselang_source_location_invalid', 'The trusted source location receipt is invalid.', 422); }
            sameWorld(data, view.worldId, view.revision);
            if (data.objectId !== object.id || data.objectRevision !== object.revision
              || data.sourcePath !== ref.sourcePath || data.sourceRevision !== ref.sourceRevision
              || data.propertyPath !== property_path) throw conflict();
            return leselangJson({ ...data, location });
          },
          'studio.properties.page': ({ object_id, offset }) =>
            leselangPage(Object.keys(leselangObject(view, object_id).properties).map(key => `/properties/${key}`), offset),
          'studio.property.read': ({ object_id, property_path }) => {
            const object = leselangObject(view, object_id);
            if (!/^\/properties\/field-[0-9]{1,4}$/.test(property_path)) return null;
            const field = object.properties[property_path.slice('/properties/'.length)];
            return field ? leselangText(field.value) : null;
          },
          'studio.property.propose_set': async ({ object_id, property_path, value }, context) => {
            const object = leselangObject(view, object_id);
            return prepareProposal(freeze({ command: 'property.set', mode: 'preview', worldId: view.worldId, baseRevision: view.revision,
              objectId: object.id, objectRevision: object.revision, sourceRevision: object.documentRefs[0].sourceRevision,
              propertyPath: property_path, value, actorRef: { kind: 'tool', id: 'viento-leselang' } }), context);
          },
          'studio.animation.clips.page': async ({ scene_object_id, offset }) =>
            leselangPage((await animation(scene_object_id)).clips.map(item => item.clipId), offset),
          'studio.animation.clip.summary': async ({ scene_object_id, clip_id }) => {
            const directory = await animation(scene_object_id);
            return leselangJson({ ...selected(directory.clips, 'clipId', clip_id), scene: directory.scene, manifest: directory.manifest });
          },
          'studio.behavior.creation.summary': async ({ scene_object_id }) => leselangCreationSummary(await creation(scene_object_id)),
          'studio.behavior.creation.instances.page': async ({ scene_object_id, offset }) =>
            leselangPage((await creation(scene_object_id)).scene.instances.map(item => item.instanceId), offset),
          'studio.behavior.creation.instance.summary': async ({ scene_object_id, instance_id }) =>
            leselangJson(selected((await creation(scene_object_id)).scene.instances, 'instanceId', instance_id)),
          'studio.behavior.creation.sources.page': async ({ scene_object_id, offset }) =>
            leselangPage((await creation(scene_object_id)).sources.map(item => item.objectId), offset),
          'studio.behavior.creation.source.summary': async ({ scene_object_id, source_object_id }) =>
            leselangJson(selected((await creation(scene_object_id)).sources, 'objectId', source_object_id)),
          'studio.behavior.creation.animation.fill': async ({ scene_object_id, parameters, parameter, clip_id }) => {
            const context = await creation(scene_object_id); await animation(scene_object_id);
            const origin = { worldId: context.worldId, baseRevision: context.baseRevision,
              scene: Object.fromEntries(['objectId', 'objectRevision', 'sourcePath', 'sourceRevision'].map(key => [key, context.scene[key]])) };
            const raw = (await animationReads.get(scene_object_id)).raw;
            const catalog = captureSceneBehaviorCreateAnimation(origin, raw);
            const result = proposeSceneBehaviorCreateAnimation({ content: parameters, catalog, origin, parameter, clipId: clip_id });
            try { return leselangText(result.content, LESELANG_LIMITS.scalarBytes); }
            catch { throw leselangError('leselang_scalar_limit', 'The complete parameter fragment exceeds the 4096-byte operation budget.', 413); }
          },
          'studio.behavior.creation.menu.assemblies.page': async ({ scene_object_id, offset }) =>
            leselangPage((await references(scene_object_id)).catalog.assemblies.map(item => item.objectId), offset),
          'studio.behavior.creation.menu.assembly.summary': async ({ scene_object_id, assembly_object_id }) => {
            const { catalog, origin } = await references(scene_object_id, assembly_object_id);
            return leselangJson({ ...menuAssembly(catalog), worldId: catalog.worldId, baseRevision: catalog.revision,
              scene: origin.scene, memberCount: catalog.selectedAssembly.members.length });
          },
          'studio.behavior.creation.menu.members.page': async ({ scene_object_id, assembly_object_id, offset }) =>
            leselangPage((await references(scene_object_id, assembly_object_id)).catalog.selectedAssembly.members.map(item => item.objectId), offset),
          'studio.behavior.creation.menu.member.summary': async ({ scene_object_id, assembly_object_id, member_scene_id }) => {
            const { catalog, origin } = await references(scene_object_id, assembly_object_id);
            // Recovery is a separate paged directory and may exceed the scalar budget.
            const { recovery, ...member } = selected(catalog.selectedAssembly.members, 'objectId', member_scene_id);
            return leselangJson({ ...member,
              worldId: catalog.worldId, baseRevision: catalog.revision, scene: origin.scene, assembly: menuAssembly(catalog) });
          },
          'studio.behavior.creation.menu.recovery.page': async ({ scene_object_id, assembly_object_id, member_scene_id, offset }) => {
            const { catalog } = await references(scene_object_id, assembly_object_id);
            const { recovery = [] } = selected(catalog.selectedAssembly.members, 'objectId', member_scene_id);
            return leselangPage(recovery.map(actor => actor.instanceId), offset);
          },
          'studio.behavior.creation.menu.recovery.summary': async ({ scene_object_id, assembly_object_id, member_scene_id, instance_id }) => {
            const { catalog } = await references(scene_object_id, assembly_object_id);
            const { recovery = [] } = selected(catalog.selectedAssembly.members, 'objectId', member_scene_id);
            return leselangJson(selected(recovery, 'instanceId', instance_id));
          },
          'studio.behavior.creation.menu.move': async ({ scene_object_id, assembly_object_id, parameters, item_id, direction }) => {
            const { catalog, origin } = await references(scene_object_id, assembly_object_id);
            return menuContent(proposeSceneBehaviorCreateMenuMove({ content: parameters, catalog, origin, itemId: item_id, direction }));
          },
          'studio.behavior.creation.menu.recover': async ({ scene_object_id, assembly_object_id, parameters, item_id, instance_id, mode }) => {
            if (!['health', 'checkpoint', 'both'].includes(mode)) {
              throw leselangError('leselang_menu_option_invalid', 'Recovery mode must be health, checkpoint or both.', 422);
            }
            const { catalog, origin } = await references(scene_object_id, assembly_object_id);
            return menuContent(proposeSceneBehaviorCreateMenuRecovery({ content: parameters, catalog, origin, itemId: item_id,
              instanceId: instance_id, health: mode !== 'checkpoint', checkpoint: mode !== 'health' }));
          },
          'studio.behavior.creation.menu.set_target': async ({ scene_object_id, assembly_object_id, parameters, item_id, target_scene_id }) => {
            const { catalog, origin } = await references(scene_object_id, assembly_object_id);
            return menuContent(proposeSceneBehaviorCreateMenuTarget({ content: parameters, catalog, origin,
              itemId: item_id, targetSceneId: target_scene_id }));
          },
          'studio.behavior.creation.menu.append': async ({ scene_object_id, assembly_object_id, parameters, item_id, label, command, target_scene_id }) => {
            const { catalog, origin } = await references(scene_object_id, assembly_object_id);
            return menuContent(proposeSceneBehaviorCreateMenuAppend({ content: parameters, catalog, origin,
              id: item_id, label, command, targetSceneId: target_scene_id }));
          },
          'studio.behavior.creation.menu.set_values': async ({ scene_object_id, assembly_object_id, parameters, item_id, values_json }) => {
            const { catalog, origin } = await references(scene_object_id, assembly_object_id);
            return menuContent(proposeSceneBehaviorCreateMenuValues({ content: parameters, catalog, origin,
              itemId: item_id, valuesJson: values_json }));
          },
          'studio.behavior.creation.parameters.set': async ({ scene_object_id, parameters, parameter, value_type, value }) => {
            await creation(scene_object_id);
            return scalarParametersContent(proposeSceneBehaviorCreateScalarSet({ content: parameters, name: parameter, type: value_type, value }));
          },
          'studio.behavior.creation.parameters.remove': async ({ scene_object_id, parameters, parameter }) => {
            await creation(scene_object_id);
            return scalarParametersContent(proposeSceneBehaviorCreateScalarRemove({ content: parameters, name: parameter }));
          },
          'studio.physics2d.creation.summary': async ({ scene_object_id }) =>
            physicsCreationSummary(await physicsCreation(scene_object_id)),
          'studio.physics2d.creation.targets.page': async ({ scene_object_id, offset }) =>
            leselangPage((await physicsCreation(scene_object_id)).targets.map(target => JSON.stringify(target)), offset),
          'studio.physics2d.propose_create': async ({ scene_object_id, document_type, source_path, content }, context) => {
            if (!grantProposal()) throw leselangError('leselang_proposal_forbidden', 'World proposals are not granted.', 403);
            if (staged) throw leselangError('leselang_proposal_limit', 'A program may prepare only one World proposal.', 422);
            leselangText(content, LESELANG_LIMITS.scalarBytes, { nonempty: true });
            const catalog = await physicsCreation(scene_object_id);
            let command;
            try { command = createScenePhysics2DCreationRequest(catalog, { objectId: randomUUID(), documentType: document_type, sourcePath: source_path, content }); }
            catch { throw leselangError('leselang_physics2d_create_invalid', 'Check the saved scene and body IDs, declaration version and motion settings. Gravity requires a sliding character. One-way and moving platforms require static boxes.', 422); }
            const actorRef = { kind: 'tool', id: 'viento-leselang' }, requested = freeze({ ...command, actorRef });
            const sourceRevision = `sha256:${createHash('sha256').update(content).digest('hex')}`;
            return prepareProposal(requested, context, preview => validateScenePhysics2DCreationResult(
              preview, requested, catalog, sourceRevision, { actorRef }));
          },
          'studio.behavior.propose_create': async ({ scene_object_id, document_type, source_path, content }, context) => {
            if (!grantProposal()) throw leselangError('leselang_proposal_forbidden', 'World proposals are not granted.', 403);
            if (staged) throw leselangError('leselang_proposal_limit', 'A program may prepare only one World proposal.', 422);
            leselangText(content, LESELANG_LIMITS.scalarBytes, { nonempty: true });
            const catalog = await creation(scene_object_id), checked = inspectSceneBehaviors(content);
            if (!catalog.documentTypes.some(item => item.id === document_type) || !checked.ok || !checked.value
              || checked.value.sceneObjectId !== scene_object_id
              || checked.value.bindings.some(binding => !catalog.scene.instances.some(item => item.instanceId === binding.instanceId)
                || !catalog.sources.some(item => item.objectId === binding.implementation.sourceObjectId))) {
              throw leselangError('leselang_behavior_create_invalid', 'Behavior content must use this saved creation directory and explicit binding IDs.', 422);
            }
            return prepareProposal(freeze({ command: 'behavior.create', mode: 'preview', worldId: view.worldId, baseRevision: view.revision,
              actorRef: { kind: 'tool', id: 'viento-leselang' }, objectId: randomUUID(), documentType: document_type,
              sourcePath: source_path, content, sceneObjectId: scene_object_id,
              sceneObjectRevision: catalog.scene.objectRevision, sceneSourceRevision: catalog.scene.sourceRevision }), context);
          },
        };
        const operations = scopedRead ?? LESELANG_OPERATIONS;
        const registry = createOperationRegistry(operations.map(schema => ({ ...schema,
          async handle(args, context) {
            try { checkSignal(context.signal); const value = await handlers[schema.name](args, context); calls++; return value; }
            catch (error) { callbackDiagnostic = diagnostic(error); throw error; }
          } })));
        const plan = freeze({ summary: 'Run Studio saved-World control program', source: request.source,
          arguments: request.arguments, inputMode: 'named_strings' });
        const host = await runtime.createHost({ profile: LESELANG_PROFILE, registry, timeoutMs, signal,
          grants: () => signal.aborted || disposed ? [] : [LESELANG_READ_CAPABILITY,
            ...(grantProposal() ? [LESELANG_PROPOSE_CAPABILITY,
              ...(inspectBehaviorCreation ? [LESELANG_BEHAVIOR_PROPOSE_CAPABILITY] : []),
              ...(inspectPhysics2DCreation ? [LESELANG_PHYSICS2D_PROPOSE_CAPABILITY] : [])] : [])],
          observe: () => ({ worldId: view.worldId, revision: view.revision, proposals: staged ? 1 : 0 }),
          verify: ({ report, before, after, signal: verificationSignal }) => !verificationSignal.aborted
            && report.profile === LESELANG_PROFILE && report.effects === calls
            && before.worldId === after.worldId && before.revision === after.revision
            && before.proposals === 0 && after.proposals === (staged ? 1 : 0) });
        if (!host || !['execute', 'verify', 'close'].every(key => typeof host[key] === 'function')) {
          try { if (typeof host?.close === 'function') host.close(); } catch { /* Reject the malformed trusted adapter. */ }
          throw leselangError('leselang_runtime_invalid', 'The trusted Leselang execution host is invalid.', 422);
        }
        owner.host = host;
        checkSignal(signal);
        const result = await host.execute(plan, signal);
        checkSignal(signal);
        if (await host.verify(result, plan, signal) !== true) {
          throw leselangError('leselang_verification_failed', 'Leselang application verification failed.', 422);
        }
        checkSignal(signal);
        const latest = await snapshot();
        checkSignal(signal); sameWorld(latest, view.worldId, view.revision);
        if (staged && !grantProposal()) throw leselangError('leselang_proposal_forbidden', 'World proposals are no longer granted.', 403);
        const report = JSON.parse(result);
        let published = [];
        if (staged) {
          prune();
          if (proposals.size >= LESELANG_LIMITS.proposals) throw leselangError('leselang_proposal_capacity', 'Earlier proposals remain valid; apply one or wait for expiry.', 409);
          const entry = freeze({ ...staged, expiresAt: now() + LESELANG_LIMITS.proposalTtlMs });
          proposals.set(entry.id, entry); published = [publicProposal(entry)];
        }
        return { status: 'verified', ...(scopedRead ? { scope: request.scope } : {}),
          world: { id: view.worldId, revision: view.revision }, report, proposals: published };
      } catch (error) {
        if (signal.aborted || disposed) throw cancelled();
        if (error?.errorCode?.startsWith('leselang_')) throw error;
        const details = callbackDiagnostic || diagnostic(error);
        throw leselangError('leselang_execution_failed', 'Leselang did not complete and verify; no proposal was published.', 422, { diagnostics: [details] });
      } finally {
        closeHost(owner);
        if (active === owner) active = null;
      }
    },
    async apply(raw, { signal: externalSignal } = {}) {
      const { proposalId } = captureLeselangApply(raw);
      assertOpen();
      if (active) throw leselangError('leselang_busy', 'Another Leselang request is active.', 409);
      const entry = proposals.get(proposalId);
      if (!entry) throw leselangError('leselang_proposal_missing', 'This proposal is unavailable or already consumed.', 404);
      if (entry.expiresAt <= now()) { proposals.delete(proposalId); throw leselangError('leselang_proposal_expired', 'This proposal expired; run again.', 409); }
      if (!allowed()) throw leselangError('leselang_proposal_forbidden', 'World application is unavailable in the current editor state.', 403);
      const controller = new AbortController(), signal = AbortSignal.any([controller.signal, lifetime.signal,
        ...(externalSignal ? [externalSignal] : [])]);
      const owner = { controller, host: null }; active = owner;
      let dispatched = false;
      try {
        checkSignal(signal);
        const latest = await snapshot(); checkSignal(signal);
        sameWorld(latest, entry.command.worldId, entry.command.baseRevision);
        if (entry.expiresAt <= now()) { proposals.delete(proposalId); throw leselangError('leselang_proposal_expired', 'This proposal expired; run again.', 409); }
        if (!allowed()) throw leselangError('leselang_proposal_forbidden', 'World application is no longer available.', 403);
        // Consume before entering the ordinary World publisher. A lost reply or
        // later exception cannot safely authorize another dispatch of this ID.
        proposals.delete(proposalId); dispatched = true;
        const result = await executeWorldCommand({ ...copy(entry.command), mode: 'apply' });
        if (signal.aborted || !['applied', 'unchanged'].includes(result?.status)) throw new Error('The application result is not confirmed.');
        return { status: result.status, proposalId, result };
      } catch (error) {
        if (dispatched) throw leselangError('leselang_apply_unknown', 'Application may have completed; refresh the saved World before taking another action.', 409,
          { proposalId, outcome: 'unknown', diagnostics: [diagnostic(error)] });
        if (error?.errorCode === 'leselang_world_changed') proposals.delete(proposalId);
        if (signal.aborted || disposed) throw cancelled();
        throw error;
      } finally { if (active === owner) active = null; }
    },
    dispose() { if (disposed) return; disposed = true; lifetime.abort(); active?.controller.abort(); closeHost(active); progress.dispose(); proposals.clear(); },
  });
}
