import { capturePlayerTask } from './standalone-player.mjs';
import { capturePreviewProgressTask } from './project-progress-task.mjs';
import { capturePlaytestTask } from './project-playtest-task.mjs';
import { captureDiagnosticBaseline, compareDiagnosticBaselines, diagnosticSourceSummary } from './build-diagnostic-changes.mjs';
import { reviewedSceneChanges } from './build-scene-changes.mjs';
import { captureBuildDiagnostic } from './build-diagnostic.mjs';
import { captureDiagnosticIndices } from './build-diagnostic-navigation.mjs';
import { captureProjectJobTask, captureProjectJobOutput, captureProjectJobOutputRequest } from './project-job-output.mjs';
import { createError } from './service-error.mjs';
import { projectRuntimeUuid as uuid } from './project-runtime-contracts.mjs';

const fail = (code, message, status = 400) => createError(status, message, {}, code);
const clone = value => JSON.parse(JSON.stringify(value));

export function captureBuildStatusJob(job, raw) {
  if (raw || job === null) return clone(job);
  // A poll for a reference must not materialize either output stream.
  const summary = Object.fromEntries(Object.keys(job).filter(key => key !== 'logs' && key !== 'events').map(key => [key, job[key]]));
  return clone({ ...summary, output: { format: 'viento-project-job-output-reference', schemaVersion: 1 } });
}

// One synchronous owner observation per operation, even when a diagnostic
// query needs both plan generations. No catalog access or dispatch ports.
export function createProjectBuildReads(observe) {
  function current() {
    const state = observe();
    if (state.closed) throw fail('build_service_closed', 'Build service is closing.', 503);
    return state;
  }
  function owned(jobId) {
    const state = current();
    if (!uuid(jobId) || jobId !== state.job?.id) throw fail('build_job_missing', 'Build task is not available.', 404);
    return state;
  }
  function comparison({ job, previousPlan }, previousJobId) {
    const current = previousPlan?.jobId === previousJobId && captureDiagnosticBaseline(job);
    const changes = current && compareDiagnosticBaselines(previousPlan, current);
    if (!changes) throw fail('build_diagnostic_changes_unavailable', 'Choose consecutive completed plans for the same target.', 422);
    return { current, changes, previousPlan };
  }
  function readOutput(request) {
    const { job } = current();
    let input;
    try { input = captureProjectJobOutputRequest(request); }
    catch { throw fail('build_request_invalid', 'Invalid build output request.'); }
    if (input.jobId !== job?.id) throw fail('build_job_missing', 'Build task is not available.', 404);
    return captureProjectJobOutput(job, input);
  }

  function readDiagnosticSources(jobId, previousJobId) {
    const { current, changes, previousPlan } = comparison(owned(jobId), previousJobId);
    return diagnosticSourceSummary(changes, previousPlan.rows, current.rows);
  }
  function readSceneChanges(jobId, previousJobId) {
    const { job, previousPlan } = owned(jobId);
    const changes = previousPlan && previousPlan.jobId === previousJobId && job.previousPlanJobId === previousJobId
      && previousPlan.targetId === job.sceneId && previousPlan.backendId === job.backendId && previousPlan.targetKind === 'project'
      && reviewedSceneChanges(job);
    if (!changes) {
      throw fail('build_scene_changes_unavailable', 'Choose consecutive successful reviews of the same assembly.', 422);
    }
    return changes;
  }
  function readDiagnosticIndices(jobId, filters) {
    const state = owned(jobId);
    // Choose the comparison without invoking accessors before the engine
    // validates the complete filter record.
    const change = Object.getOwnPropertyDescriptor(filters ?? {}, 'change')?.value;
    const changes = change === 'added' || change === 'remaining'
      ? comparison(state, Object.getOwnPropertyDescriptor(filters, 'previousJobId')?.value).changes : undefined;
    return captureDiagnosticIndices(state.job, filters, changes);
  }
  return Object.freeze({
    currentTask: () => captureProjectJobTask(current().job),
    readOutput,
    readPlayer: jobId => capturePlayerTask(owned(jobId).job),
    readPlaytest: jobId => capturePlaytestTask(owned(jobId).job),
    readProgress: jobId => capturePreviewProgressTask(owned(jobId).job),
    readDiagnostic: (jobId, index) => captureBuildDiagnostic(owned(jobId).job, index),
    readDiagnosticChanges: (jobId, previousJobId) => comparison(owned(jobId), previousJobId).changes,
    readDiagnosticSources,
    readSceneChanges,
    readDiagnosticIndices,
  });
}
