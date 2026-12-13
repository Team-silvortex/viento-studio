import { BUILD_DIAGNOSTIC_LIMIT, captureBuildDiagnostic, readDiagnosticField as field } from './build-diagnostic.mjs';
import { validateDiagnosticChanges } from './build-diagnostic-changes.mjs';
import { captureSavedQueryData } from './saved-query-data.mjs';
import { createError } from './service-error.mjs';
import { isDiagnosticSourcePath } from './project-problems.mjs';

export { isDiagnosticSourcePath };

const invalid = () => createError(422, 'Invalid diagnostic navigation request.', {}, 'build_diagnostic_indices_invalid');
const unavailable = () => createError(422, 'Choose a completed plan or build and an available filter.', {}, 'build_diagnostic_indices_unavailable');
const identity = value => typeof value === 'string' && value.length > 0 && value.length <= 160 && !/[\u0000-\u001f\u007f]/.test(value);
const validFilter = (change, severity) => ['all', 'added', 'remaining'].includes(change)
  && ['all', 'error', 'warning', 'info'].includes(severity);
const complete = task => ['plan', 'build'].includes(task?.kind) && ['succeeded', 'failed'].includes(task.status);

// File counts describe the entire report, including approximate locations
// without a saved revision. Only stepping needs an exact saved identity.
export function diagnosticSourceCounts(rows) {
  const counts = new Map();
  for (const { sourcePath } of rows) {
    if (sourcePath) counts.set(sourcePath, (counts.get(sourcePath) ?? 0) + 1);
  }
  return counts;
}

// Keep the picker's report order even if a file's first matching issue
// comes later. A filtered-out selection is an anchor, never a destination.
export function diagnosticSourceNavigation(counts, matchingRows, sourcePath) {
  const matches = new Set(matchingRows.map(row => row.sourcePath));
  const order = [...counts.keys()].filter(path => path === sourcePath || matches.has(path));
  const anchor = order.includes(sourcePath) ? sourcePath : null;
  const selected = anchor !== null && matches.has(anchor);
  const position = selected ? order.indexOf(anchor) + 1 : 0;
  const total = order.length - (anchor !== null && !selected ? 1 : 0);
  const step = direction => {
    const path = diagnosticStep(order, anchor, direction);
    return path === anchor ? null : path;
  };
  return Object.freeze({ position, total, previous: step(-1), next: step(1) });
}

// Keyword matching can be localized by the view first. Keep the indices of
// the original report throughout, including repeated issues at one field.
export function filterDiagnosticRows(rows, { change = 'all', severity = 'all', sourcePath, changes } = {}) {
  if (!validFilter(change, severity) || sourcePath !== undefined && !isDiagnosticSourcePath(sourcePath)) throw invalid();
  const group = change === 'all' ? null : new Set(changes?.[change]);
  return rows.filter(row => (sourcePath === undefined || sourcePath === row.sourcePath)
    && (!group || group.has(row.index)) && (severity === 'all' || severity === row.severity));
}

const navigable = row => row.sourcePath && row.sourceRevision;

export function navigableDiagnosticIndices(task, rows) {
  return Object.freeze(complete(task) ? rows.filter(navigable).map(row => row.index) : []);
}

// File order comes from the whole report. A localized filter can return
// detached rows, so bind each match to its original index and saved source.
export function diagnosticFileSteps(task, rows, matchingRows, index) {
  if (!complete(task) || !Number.isSafeInteger(index) || index < 0) return null;
  const matches = new Map(matchingRows.map(row => [row.index, row]));
  const first = new Map();
  let current;
  for (const row of rows) {
    const match = matches.get(row.index);
    if (!navigable(row) || match?.sourcePath !== row.sourcePath || match.sourceRevision !== row.sourceRevision) continue;
    if (row.index === index) current = row.sourcePath;
    if (!first.has(row.sourcePath)) first.set(row.sourcePath, { index: row.index, sourcePath: row.sourcePath });
  }
  if (!current || first.size < 2) return null;
  const { position, total, previous, next } = diagnosticSourceNavigation(diagnosticSourceCounts(rows), [...first.values()], current);
  return Object.freeze({ position, total, previous: Object.freeze(first.get(previous)), next: Object.freeze(first.get(next)) });
}

export function diagnosticStep(indices, index, direction) {
  if (!indices.length || direction !== 1 && direction !== -1) return null;
  if (index == null) return direction > 0 ? indices[0] : indices.at(-1);
  const position = indices.indexOf(index);
  return position < 0 ? null : indices[(position + direction + indices.length) % indices.length];
}

export function diagnosticShortcut(key) {
  if (key.key !== 'F8' || key.defaultPrevented || key.repeat || key.isComposing || key.keyCode === 229
    || key.altKey || key.ctrlKey || key.metaKey) return 0;
  return key.shiftKey ? -1 : 1;
}

function checkFilter(value, jobId) {
  const { change, severity, previousJobId } = value;
  if (Object.hasOwn(value, 'sourcePath') && !isDiagnosticSourcePath(value.sourcePath)) throw invalid();
  if (!validFilter(change, severity) || (change === 'all' ? previousJobId !== ''
    : !identity(previousJobId) || previousJobId === jobId)) throw invalid();
}

// The host supplies the comparison for the two owned jobs. The caller can
// narrow by exact report path. The path is a filter on existing rows only,
// never a request to open a file or resolve a location outside the task.
export function captureDiagnosticIndices(job, filters, changes) {
  const query = captureSavedQueryData(filters, invalid);
  if (!query || typeof query !== 'object' || Array.isArray(query)
    || Object.keys(query).length !== (Object.hasOwn(query, 'sourcePath') ? 4 : 3)) throw invalid();
  if (!job) throw unavailable();
  const jobId = field(job, 'id'), backendId = field(job, 'backendId'), targetId = field(job, 'sceneId');
  const targetKind = field(job, 'targetKind', 'scene2d');
  checkFilter(query, jobId);
  const task = { kind: field(job, 'kind'), status: field(job, 'status') };
  if (!complete(task)) throw unavailable();
  const diagnostics = field(job, 'diagnostics');
  if (!Array.isArray(diagnostics) || diagnostics.length > BUILD_DIAGNOSTIC_LIMIT || field(job, 'targetId', targetId) !== targetId) throw invalid();
  if (query.change !== 'all') {
    if (task.kind !== 'plan' || !changes) throw unavailable();
    const comparison = validateDiagnosticChanges(changes);
    if (comparison.previousJobId !== query.previousJobId || comparison.jobId !== jobId
      || comparison.targetId !== targetId || comparison.targetKind !== targetKind || comparison.backendId !== backendId
      || comparison.currentCount !== diagnostics.length) throw unavailable();
    changes = comparison;
  }
  const rows = Array.from({ length: diagnostics.length }, (_, index) => captureBuildDiagnostic(job, index));
  const indices = navigableDiagnosticIndices(task, filterDiagnosticRows(rows, { ...query, changes }));
  return validateDiagnosticIndices({ jobId, backendId, targetId, targetKind, ...query, indices });
}

export function validateDiagnosticIndices(input) {
  const value = captureSavedQueryData(input, invalid);
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || Object.keys(value).length !== (Object.hasOwn(value, 'sourcePath') ? 9 : 8)) throw invalid();
  const { jobId, backendId, targetId, targetKind, indices } = value;
  checkFilter(value, jobId);
  if (![jobId, backendId, targetId].every(identity) || !['scene2d', 'project'].includes(targetKind)
    || !Array.isArray(indices) || indices.length > BUILD_DIAGNOSTIC_LIMIT || indices.some((index, i) =>
      !Number.isSafeInteger(index) || index < 0 || index >= BUILD_DIAGNOSTIC_LIMIT || i > 0 && index <= indices[i - 1])) throw invalid();
  Object.freeze(indices);
  return Object.freeze(value);
}
