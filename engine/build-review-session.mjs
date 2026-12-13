import { createBuildReviewRequest } from './object-actions.mjs';
import { captureBuildDiagnostic } from './build-diagnostic.mjs';
import { captureDiagnosticBaseline, compareDiagnosticBaselines } from './build-diagnostic-changes.mjs';
import { matchesBuildReview } from './build-review.mjs';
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

  function start({ receipt, title, path, isCurrent, leave, focus, fromSource = false,
    backendId, previousJobId, repaired, onReviewed }, { blocked, status }) {
    if (blocked || active || backendId && status?.backend && backendId !== status.backend.id || !isCurrent()) return null;
    const body = createBuildReviewRequest(receipt);
    const filters = fromSource && previousJobId && previousJobId === baseline?.jobId ? captureFilters(previousJobId) : null;
    transfer = filters ? { filters, repairedIndex: repairIndex(status?.job, previousJobId, repaired), interacted: false } : null;
    completion = fromSource ? onReviewed : null;
    changes = null;
    active = Object.freeze({ body, kind: receipt.targetKind, title, path, isCurrent, leave, focus, fromSource, backendId, previousJobId, jobId: '' });
    return body;
  }

  // A verified report return reuses the existing filters and baseline.
  // It has no submission and no pending source completion.
  function resume(report) {
    if (active || !report.isCurrent() || report.jobId !== baseline?.jobId) return false;
    active = Object.freeze({ ...report, fromSource: true, resumedReport: true });
    return true;
  }

  function accept(status, visible) {
    if (!active) return;
    if (!visible || !active.isCurrent() || active.backendId && active.backendId !== status.backend?.id
      || !matchesBuildReview(active, status)) {
      throw Object.assign(new Error('Review target or task changed.'), { errorCode: 'build_review_replaced' });
    }
    if (!active.jobId) active = Object.freeze({ ...active, jobId: status.job.id, backend: status.backend });
  }

  function owns(job) {
    return Boolean(active?.jobId && active.jobId === job?.id && job.kind === 'plan'
      && job.sceneId === active.body.targetId && job.backendId === active.backend?.id && active.isCurrent());
  }

  function canContinue({ job, targetId, planJob, snapshotId }) {
    return owns(job) && job.status === 'succeeded' && targetId === active.body.targetId
      && job.id === planJob && Boolean(snapshotId) && job.plan?.snapshotId === snapshotId;
  }

  function resetHistory() {
    baseline = changes = transfer = null;
  }

  function observe(job, backendId, invalidated) {
    if (job?.kind !== 'plan' || job.backendId !== backendId || invalidated) { resetHistory(); return; }
    if (job.status === 'running') { changes = null; return; }
    if (job.id === baseline?.jobId) return;
    const previous = baseline;
    baseline = captureDiagnosticBaseline(job);
    const consecutive = previous && previous.jobId === job.previousPlanJobId
      && (!active?.fromSource || previous.jobId === active.previousJobId);
    const delta = consecutive && compareDiagnosticBaselines(previous, baseline);
    changes = delta ? { ...delta, previousRows: previous.rows }
      : active?.fromSource || consecutive ? { unavailable: true } : null;
    // Cancelled, timed-out and incomplete plans have no comparable baseline.
    // Retire the callback before notifying so even a reentrant refresh is safe.
    if (completion && active?.jobId === job.id) {
      const notify = completion;
      completion = null;
      notify(job.id, baseline?.rows.length);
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
    interact() { if (transfer?.repairedIndex !== undefined) transfer.interacted = true; },
    get active() { return active; },
    get changes() { return changes; },
    get baselineJobId() { return baseline?.jobId; },
  });
}
