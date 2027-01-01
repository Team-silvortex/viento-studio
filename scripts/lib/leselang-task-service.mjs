// This scope has one read port. Session admission and VM disposal belong
// to the shared control service. Task cancellation remains with the build host.
import { validatePlayerTask } from '../../engine/standalone-player.mjs';
import { validatePreviewProgressTask } from '../../engine/project-progress-task.mjs';
import { validatePlaytestTask } from '../../engine/project-playtest-task.mjs';
import { isDeepStrictEqual } from 'node:util';
import { createOperationRegistry } from '../vendor/leselang/operations/index.js';
import { diagnosticSourcesPage, validateDiagnosticChanges } from '../../engine/build-diagnostic-changes.mjs';
import { SCENE_CHANGE_LIMIT, sceneChangesPage } from '../../engine/build-scene-changes.mjs';
import { isDiagnosticSourcePath, validateDiagnosticIndices } from '../../engine/build-diagnostic-navigation.mjs';
import { BUILD_DIAGNOSTIC_LIMIT, validateBuildDiagnostic } from '../../engine/build-diagnostic.mjs';
import { captureProjectJobTask, validateProjectJobOutput } from '../../engine/project-job-output.mjs';
import { captureLeselangRuntimeDescription } from './leselang-runtime.mjs';
import { describeLeselangTaskControl } from '../../engine/leselang-control-manifest.mjs';
import {
  LESELANG_PROFILE, LESELANG_LIMITS, LESELANG_TASK_SCOPE, LESELANG_TASK_OPERATIONS, LESELANG_PREVIEW_TASK_OPERATIONS,
  LESELANG_TASK_READ_CAPABILITY, LESELANG_TASK_LIMITS, captureLeselangRecord, leselangError, leselangJson,
} from '../../engine/leselang-control.mjs';
import { previewTaskResult } from '../../engine/leselang-preview-result.mjs';
import { freeze, copy, checkSignal, cancelled, diagnostic } from './leselang-execution.mjs';

const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);

export function createLeselangTaskService({ queryTaskOutput, canReadTasks, runtime, timeoutMs, previewOnly = false }) {
  const operations = previewOnly ? LESELANG_PREVIEW_TASK_OPERATIONS : LESELANG_TASK_OPERATIONS;
  const taskAllowed = () => {
    try { return typeof queryTaskOutput === 'function' && canReadTasks() === true; } catch { return false; }
  };
  const taskIdentity = value => value === null ? null : Object.fromEntries(
    ['jobId', 'backendId', 'buildId', 'snapshotId', 'kind'].map(key => [key, value[key]]));
  const taskChanged = () => leselangError('leselang_task_changed', 'The host-owned task changed; read its current identity again.', 409);
  const sameTask = (value, origin) => {
    if (!isDeepStrictEqual(taskIdentity(value), taskIdentity(origin))) throw taskChanged();
    // A running plan can finish while observed. A completed review cannot change outcome under the same ID.
    if (origin?.kind === 'plan' && origin.status !== 'running' && value.status !== origin.status) throw taskChanged();
  };
  const assertTaskRead = signal => {
    checkSignal(signal);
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
  async function catalog(signal) {
    checkSignal(signal);
    const execution = captureLeselangRuntimeDescription(await runtime.describe({ signal }));
    checkSignal(signal);
    const canRead = taskAllowed(), currentTask = canRead ? await readTaskHead(signal) : null;
    const control = describeLeselangTaskControl({ runtimeAvailable: execution.available,
      taskOutputAvailable: typeof queryTaskOutput === 'function', canReadTasks: canRead, previewOnly });
    return { supported: true, scope: LESELANG_TASK_SCOPE, available: execution.available && canRead, runtime: execution,
      profile: LESELANG_PROFILE, protocolVersion: execution.protocolVersion ?? null, operations: copy(operations),
      control, currentTask, canPropose: false, limits: { sourceBytes: LESELANG_LIMITS.sourceBytes,
        argumentBytes: LESELANG_LIMITS.argumentBytes, argumentTotalBytes: LESELANG_LIMITS.argumentTotalBytes,
        arguments: LESELANG_LIMITS.arguments, ...LESELANG_TASK_LIMITS } };
  }
  async function run(request, { signal, adopt }) {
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
      const planComparison = (type, validate, limit) => async ({ job_id, previous_job_id, offset }, context) => {
        if (!origin || job_id !== origin.jobId) throw taskChanged();
        // Failed plans can still supply diagnostics, but never resolved scene inputs.
        const scenes = type === 'sceneChanges';
        const unavailable = () => scenes
          ? leselangError('leselang_task_scene_changes_unavailable', 'Choose consecutive successful plans for the same assembly.', 422)
          : leselangError('leselang_task_diagnostic_changes_unavailable', 'Choose consecutive completed plans for the same target.', 422);
        const completed = origin.status === 'succeeded' || !scenes && origin.status === 'failed';
        if (origin.kind !== 'plan' || !completed || !uuid(previous_job_id) || previous_job_id === job_id) throw unavailable();
        const invalidOffset = () => scenes
          ? leselangError('leselang_task_scene_offset_invalid', 'Invalid scene comparison offset.', 400)
          : leselangError('leselang_task_diagnostic_offset_invalid', 'Invalid diagnostic source offset.', 400);
        if (limit !== undefined && (typeof offset !== 'bigint' || offset < 0n || offset > BigInt(limit))) throw invalidOffset();
        let changes;
        try {
          if (scenes) await import('../adapters/node-studio-core.mjs');
          const result = await taskQuery({ type, jobId: job_id, previousJobId: previous_job_id }, context.signal);
          changes = limit === undefined ? validate(result) : validate(result, Number(offset));
        } catch (error) {
          if (error?.errorCode === 'build_job_missing') throw taskChanged();
          if (error?.errorCode === (scenes ? 'build_scene_changes_unavailable' : 'build_diagnostic_changes_unavailable')) throw unavailable();
          if (limit !== undefined && error?.errorCode === (scenes ? 'build_scene_offset_invalid' : 'build_diagnostic_offset_invalid')) throw invalidOffset();
          if (error?.errorCode?.startsWith('leselang_')) throw error;
          throw leselangError('leselang_task_invalid', scenes ? 'The scene comparison is invalid.' : 'The diagnostic comparison is invalid.', 422);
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
        'studio.task.standalone': async ({ job_id }, context) => {
          if (!origin || job_id !== origin.jobId) throw taskChanged();
          try {
            const result = await taskQuery({ type: 'standalone', jobId: job_id }, context.signal);
            if (result === null) throw leselangError('leselang_task_player_unavailable', 'Choose the current standalone delivery.', 422);
            const value = validatePlayerTask(result);
            sameTask(value, origin);
            if (origin.status !== 'running' && (origin.status !== value.status || origin.phase !== value.phase)) throw taskChanged();
            return leselangJson(value);
          } catch (error) {
            if (error?.errorCode === 'build_job_missing') throw taskChanged();
            if (error?.errorCode?.startsWith('leselang_')) throw error;
            throw leselangError('leselang_task_invalid', 'The standalone delivery observation is invalid.', 422);
          }
        },
        'studio.task.progress': async ({ job_id }, context) => {
          if (!origin || job_id !== origin.jobId) throw taskChanged();
          try {
            const result = await taskQuery({ type: 'progress', jobId: job_id }, context.signal);
            if (result === null) throw leselangError('leselang_task_progress_unavailable', 'Choose the current hosted progress preview.', 422);
            const value = validatePreviewProgressTask(result);
            sameTask(value, origin);
            if (origin.status !== 'running' && origin.status !== value.status) throw taskChanged();
            return leselangJson(value);
          } catch (error) {
            if (error?.errorCode === 'build_job_missing') throw taskChanged();
            if (error?.errorCode?.startsWith('leselang_')) throw error;
            throw leselangError('leselang_task_invalid', 'The progress observation is invalid.', 422);
          }
        },
        'studio.task.playtest': async ({ job_id }, context) => {
          if (!origin || job_id !== origin.jobId) throw taskChanged();
          let value;
          try {
            const result = await taskQuery({ type: 'playtest', jobId: job_id }, context.signal);
            if (result === null) throw leselangError('leselang_task_playtest_unavailable', 'Choose the current extended playtest.', 422);
            value = validatePlaytestTask(result);
          } catch (error) {
            if (error?.errorCode === 'build_job_missing') throw taskChanged();
            if (error?.errorCode?.startsWith('leselang_')) throw error;
            throw leselangError('leselang_task_invalid', 'The playtest observation is invalid.', 422);
          }
          sameTask(value, origin);
          return leselangJson(value);
        },
        'studio.task.logs': async ({ job_id, offset }, context) => leselangJson(await output(job_id, offset, true, context.signal)),
        'studio.task.preview_result': async ({ job_id, index }, context) => {
          if (!origin || job_id !== origin.jobId) throw taskChanged();
          return previewTaskResult(index, async offset => {
            let value;
            try { value = await taskQuery({ type: 'previewResult', jobId: job_id, index: offset }, context.signal); }
            catch (error) { if (error?.errorCode === 'godot_job_missing') throw taskChanged(); throw error; }
            return value;
          }, task => { const head = taskHead(task); sameTask(head, origin); return head; });
        },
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
        'studio.task.diagnostic_changes': planComparison('diagnosticChanges', validateDiagnosticChanges),
        'studio.task.diagnostic_indices': diagnosticIndices(false),
        'studio.task.source_diagnostic_indices': diagnosticIndices(true),
        'studio.task.diagnostic_sources': planComparison('diagnosticSources', diagnosticSourcesPage, 2 * BUILD_DIAGNOSTIC_LIMIT),
        'studio.task.scene_changes': planComparison('sceneChanges', sceneChangesPage, SCENE_CHANGE_LIMIT),
      };
      const registry = createOperationRegistry(operations.map(schema => ({ ...schema,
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
      adopt(host); checkSignal(signal);
      const result = await host.execute(plan, signal); checkSignal(signal);
      if (await host.verify(result, plan, signal) !== true) throw leselangError('leselang_verification_failed', 'Leselang application verification failed.', 422);
      checkSignal(signal); sameTask(await readTaskHead(signal), origin); assertTaskRead(signal);
      return { status: 'verified', scope: LESELANG_TASK_SCOPE, task: taskIdentity(origin), report: JSON.parse(result), proposals: [] };
    } catch (error) {
      if (signal.aborted) throw cancelled();
      if (error?.errorCode?.startsWith('leselang_')) throw error;
      throw leselangError('leselang_execution_failed', 'Leselang task observation did not complete and verify.', 422,
        { diagnostics: [callbackDiagnostic || diagnostic(error)] });
    }
  }

  return { catalog, run };
}
