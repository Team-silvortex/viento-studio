import { captureBuildDiagnostic } from './build-diagnostic.mjs';
import { matchesReviewedReport } from './build-review.mjs';
import { canonicalJson } from './canonical-json.mjs';
import { createProjectProblemsSnapshot } from './project-problems.mjs';

const detail = message => typeof message === 'string' ? message.slice(0, 8192) : '';

export function buildProblemsSnapshot(job, backendId, label) {
  if (job.backendId !== backendId) throw new Error('Problem task backend changed');
  return createProjectProblemsSnapshot({
    task: { id: job.id, kind: job.kind, status: job.status, backendId: job.backendId, sceneId: job.sceneId ?? '' },
    diagnostics: job.diagnostics.map(item => ({
      code: item.code, severity: item.severity ?? 'error', messageKey: label(item.code), detail: detail(item.message),
      sourcePath: item.sourcePath ?? '', propertyPath: item.propertyPath ?? '', sourceRevision: item.sourceRevision ?? '',
      ...(item.sourceRange == null ? {} : { sourceRange: item.sourceRange }),
    })),
  });
}

function targetFor(status, { targetId, targetKind }) {
  const target = status.scenes?.find(item => item.id === targetId);
  if (target && !target.frozenOnly && (target.kind ?? 'scene2d') === targetKind) return target;
}

// Capture the target of the task, even if the picker now shows another scene.
// The editor commits the initial open before a walk can be attached to it.
export function captureProblemOrigin(row, { status, valid, session }) {
  if (!row.sourceRevision || !valid) return null;
  try {
    const diagnostic = captureBuildDiagnostic(status.job, row.index);
    const target = targetFor(status, diagnostic);
    if (!target?.sourcePath || diagnostic.backendId !== status.backend.id || diagnostic.sourcePath !== row.sourcePath
      || diagnostic.sourceRevision !== row.sourceRevision || diagnostic.code !== row.code
      || diagnostic.propertyPath !== row.propertyPath || diagnostic.severity !== row.severity
      || canonicalJson(diagnostic.sourceRange) !== canonicalJson(row.sourceRange)) return null;
    return { session, backend: status.backend, diagnostic, title: target.title, targetPath: target.sourcePath };
  } catch { return null; }
}

// One source walk uses the current filtered order. Only a committed editor
// open may advance the cursor, move the file filter or hand off focus.
export function createBuildReportNavigation(captured, indices, {
  context, problems, canResume, readStatus, openReport, openSource, beginRepair, label,
}) {
  const { session, backend, ...origin } = captured;
  if (!indices?.includes(origin.diagnostic.index)) return origin;
  const { jobId, targetId, targetKind, selection } = origin.diagnostic;
  const report = { body: { targetId, selection }, kind: targetKind, path: origin.targetPath, jobId, backend };
  const signature = canonicalJson(backend);
  const pinned = Boolean(selection && context().baselineJobId === jobId);
  let sourceIndex = origin.diagnostic.index, pending = null;
  function current() {
    const now = context();
    return now.valid && now.inSource && now.session === session && now.status?.job?.id === jobId
      && now.backendIdentity === signature;
  }
  const activeNavigation = () => {
    const order = navigation.indices;
    return order.includes(sourceIndex) && (order.length > 1 || navigation.files) ? navigation : null;
  };

  // The same source cannot both move to a different file and reopen its old
  // report. Discard overlapping intents without cancelling the accepted read.
  async function exclusive(action) {
    if (pending) return false;
    pending = {};
    try { return await action(); } finally { pending = null; }
  }

  async function restore(index, { signal, isCurrent, focus, leave }) {
    const owns = () => !signal.aborted && current() && isCurrent() && canResume() && context().baselineJobId === jobId;
    if (index !== sourceIndex || !owns()) return false;
    const status = await readStatus({ signal, refresh: true });
    if (!owns() || !status?.supported || !matchesReviewedReport(report, context().status.job, status)) return false;
    return openReport({ ...report, title: origin.title, backendId: backend.id, isCurrent, leave,
      focus() {
        // The author may have changed filters before closing the report.
        if (current() && isCurrent()) focus(activeNavigation());
      } }, status, index);
  }
  const back = pinned ? (index, step) => exclusive(() => restore(index, step)) : null;
  const fileTarget = direction => direction === 1 ? navigation.files?.next : direction === -1 ? navigation.files?.previous : null;
  const navigation = Object.freeze({
    get indices() { return problems.navigationIndices(jobId); },
    get files() { return problems.fileSteps(jobId, sourceIndex); },
    current,
    move: (index, step) => exclusive(() => move(index, step)),
    moveFile(direction, step) {
      const destination = fileTarget(direction);
      return destination ? exclusive(() => move(destination.index, step, direction)) : false;
    },
  });

  async function move(index, { signal, isCurrent }, direction = 0) {
    const ticket = pending;
    const owns = () => pending === ticket && !signal.aborted && current() && isCurrent()
      && (direction ? fileTarget(direction)?.index === index : navigation.indices.includes(index));
    if (!owns()) return false;
    // F8 checks the selected row. A file step also verifies the whole report
    // and, for a pinned plan, refreshes saved inputs including sibling scenes.
    const refresh = Boolean(direction && pinned);
    const status = await readStatus({ signal, refresh });
    if (!owns() || !status?.supported || status.job?.id !== jobId || status.catalogDiagnostic
      || canonicalJson(status.backend) !== signature || targetFor(status, origin.diagnostic)?.sourcePath !== origin.targetPath) return false;
    const previous = context().status.job;
    if (refresh && !matchesReviewedReport(report, previous, status)) return false;
    if (direction && !pinned && canonicalJson(status.job.diagnostics) !== canonicalJson(previous.diagnostics)) return false;
    const diagnostic = captureBuildDiagnostic(status.job, index);
    if (!diagnostic.sourcePath || !diagnostic.sourceRevision
      || canonicalJson(diagnostic) !== canonicalJson(captureBuildDiagnostic(previous, index))) return false;
    const opened = await openSource(diagnostic.sourcePath, diagnostic, {
      isCurrent: current, stepCurrent: owns,
      diagnostic: { code: diagnostic.code, severity: diagnostic.severity, messageKey: label(diagnostic.code),
        detail: detail(status.job.diagnostics[index].message) },
    });
    // Selecting the new document retires the old editor's step guard.
    if (typeof opened?.focus !== 'function' || !current()) return false;
    sourceIndex = index;
    if (direction) problems.followFile(jobId, index);
    beginRepair({ ...origin, diagnostic, navigation: activeNavigation(), back });
    opened.focus();
    return true;
  }
  return { ...origin, back, navigation: activeNavigation() };
}
