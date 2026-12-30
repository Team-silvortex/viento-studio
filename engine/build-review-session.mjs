import { createBuildReviewRequest } from './object-actions.mjs';
import { captureBuildDiagnostic } from './build-diagnostic.mjs';
import { captureDiagnosticBaseline, compareDiagnosticBaselines } from './build-diagnostic-changes.mjs';
import { matchesBuildReview, matchesReviewedResult } from './build-review.mjs';
import { canonicalJson } from './canonical-json.mjs';

// A saved edit is a hint for the next comparison, never a build parameter.
// Bind it to the complete original row before retiring the previous report.
function repairIndex(job, previousJobId, repaired) {
  if (!repaired?.sourceRevision || repaired.jobId !== previousJobId || job?.id !== previousJobId) return;
  try {
    const row = captureBuildDiagnostic(job, repaired.index);
    if (canonicalJson(row) === canonicalJson(repaired)) return row.index;
  } catch { /* A stale hint cannot block an explicit review. */ }
}

// Own one review and the display baseline of the preceding plan. A host owns
// task transport, cancellation, the visible window and its pending requests.
export function createBuildReviewSession({ captureFilters }) {
  let active = null, baseline = null, changes = null, transfer = null, completion = null;
  // An intervening host review may have a different predecessor than the
  // author's source. Keep that requirement through report return and handoff.
  let sourcePair = null;

  // Only a forced catalog read carries a selection verdict. A later cached
  // poll cannot undo a rejection, even after closing the review. A new task
  // may legitimately produce the same snapshot.
  const retiredPlans = new Set();
  const isRetired = id => retiredPlans.has(id);
  function retirePlan(id) {
    if (id) retiredPlans.add(id);
  }
  function checkSelection(status) {
    const job = status?.job;
    if (status?.selectionCurrent === false && job?.kind === 'plan' && job.selection) retirePlan(job.id);
  }

  function start({ receipt, title, path, isCurrent, leave, focus, fromSource = false,
    backendId, previousJobId, repaired, onReviewed }, { blocked, status }) {
    if (blocked || active || backendId && status?.backend && backendId !== status.backend.id || !isCurrent()) return null;
    const body = createBuildReviewRequest(receipt);
    const filters = fromSource && previousJobId && previousJobId === baseline?.jobId ? captureFilters(previousJobId) : null;
    transfer = filters ? { filters, repairedIndex: repairIndex(status?.job, previousJobId, repaired), interacted: false } : null;
    completion = fromSource ? onReviewed : null;
    changes = null;
    const prior = status?.job;
    const sameSelection = prior?.kind === 'plan' && prior.sceneId === body.targetId && prior.selection
      && canonicalJson(prior.selection) === canonicalJson(body.selection);
    active = Object.freeze({ body, kind: receipt.targetKind, title, path, isCurrent, leave, focus, fromSource,
      backendId, previousJobId, priorTaskId: prior?.id, priorSelectionId: sameSelection ? prior.id : '', jobId: '' });
    return body;
  }

  // A verified report return reuses the existing filters and baseline.
  // It has no submission and no pending source completion.
  function resume(report) {
    if (active || isRetired(report.jobId) || !report.isCurrent() || report.jobId !== baseline?.jobId) return false;
    active = Object.freeze({ ...report, fromSource: true, resumedReport: true });
    return true;
  }

  function accept(status, visible, handoff) {
    checkSelection(status);
    if (!active) return;
    if (!visible || !active.isCurrent() || active.backendId && active.backendId !== status.backend?.id
      || !(handoff && !isRetired(active.jobId)
        ? matchesReviewedResult(active, handoff, status) : matchesBuildReview(active, status))
      || !active.jobId && (status.job.id === active.priorTaskId || status.job.id === active.previousJobId)) {
      throw Object.assign(new Error('Review target or task changed.'), { errorCode: 'build_review_replaced' });
    }
    if (!active.jobId) {
      active = Object.freeze({ ...active, jobId: status.job.id, backend: status.backend });
      sourcePair = active.fromSource && active.kind === 'project' && active.previousJobId
        ? { jobId: active.jobId, previousJobId: active.previousJobId } : null;
    }
  }

  function owns(job) {
    return Boolean(active?.jobId && active.jobId === job?.id && job.kind === 'plan'
      && job.sceneId === active.body.targetId && job.backendId === active.backend?.id && active.isCurrent());
  }

  function canContinue({ job, targetId, planJob, snapshotId }) {
    return owns(job) && !isRetired(job.id) && job.status === 'succeeded' && targetId === active.body.targetId
      && job.id === planJob && Boolean(snapshotId) && job.plan?.snapshotId === snapshotId;
  }

  function resetHistory() {
    baseline = changes = transfer = null;
  }

  function observe(job, backendId, invalidated) {
    if (sourcePair && job?.id !== sourcePair.jobId) sourcePair = null;
    if (job?.kind !== 'plan' || job.backendId !== backendId || invalidated) { resetHistory(); return; }
    if (job.status === 'running') { changes = null; return; }
    if (isRetired(job.id)) {
      resetHistory();
      complete(job.id);
      return;
    }
    if (job.id === baseline?.jobId) return;
    const previous = baseline;
    baseline = captureDiagnosticBaseline(job);
    const consecutive = previous && previous.jobId === job.previousPlanJobId
      && (!active?.fromSource || previous.jobId === active.previousJobId);
    const delta = consecutive && compareDiagnosticBaselines(previous, baseline);
    changes = delta ? { ...delta, previousRows: previous.rows }
      : active?.fromSource || consecutive ? { unavailable: true } : null;
    complete(job.id, baseline?.rows.length);
  }

  function complete(jobId, count) {
    // Cancelled, timed-out and incomplete plans have no comparable baseline.
    // Retire the callback before notifying so even a reentrant refresh is safe.
    if (completion && active?.jobId === jobId) {
      const notify = completion;
      completion = null;
      notify(jobId, count);
    }
  }

  function takeTransfer(job) {
    if (!transfer || job.status === 'running' || active?.jobId !== job.id) return null;
    const { filters, repairedIndex, interacted } = transfer;
    transfer = null;
    return { filters, repairedIndex, focusRepair: !interacted && active.isCurrent() };
  }

  function end() {
    active = transfer = completion = null;
  }

  return Object.freeze({
    start, resume, accept, owns, canContinue, observe, resetHistory, takeTransfer, end,
    retirePlan, isRetired, checkSelection,
    expectedScenePredecessor(jobId) { return sourcePair?.jobId === jobId ? sourcePair?.previousJobId : undefined; },
    interact() { if (transfer?.repairedIndex !== undefined) transfer.interacted = true; },
    get active() { return active; },
    get changes() { return changes; },
    get baselineJobId() { return baseline?.jobId; },
  });
}
