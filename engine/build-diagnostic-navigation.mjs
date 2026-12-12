import { BUILD_DIAGNOSTIC_LIMIT, captureBuildDiagnostic, readDiagnosticField as field } from './build-diagnostic.mjs';
import { validateDiagnosticChanges } from './build-diagnostic-changes.mjs';
import { captureSavedQueryData } from './saved-query-data.mjs';
import { createError } from './service-error.mjs';

const invalid = () => createError(422, 'Invalid diagnostic navigation request.', {}, 'build_diagnostic_indices_invalid');
const unavailable = () => createError(422, 'Choose a completed plan or build and an available filter.', {}, 'build_diagnostic_indices_unavailable');
const identity = value => typeof value === 'string' && value.length > 0 && value.length <= 160 && !/[\u0000-\u001f\u007f]/.test(value);
const validFilter = (change, severity) => ['all', 'added', 'remaining'].includes(change)
  && ['all', 'error', 'warning', 'info'].includes(severity);
const complete = task => ['plan', 'build'].includes(task?.kind) && ['succeeded', 'failed'].includes(task.status);

// Keyword matching can be localized by the view first. Keep the indices of
// the original report throughout, including repeated issues at one field.
export function filterDiagnosticRows(rows, { change = 'all', severity = 'all', changes } = {}) {
  if (!validFilter(change, severity)) throw invalid();
  const group = change === 'all' ? null : new Set(changes?.[change]);
  return rows.filter(row => (!group || group.has(row.index)) && (severity === 'all' || severity === row.severity));
}

export function navigableDiagnosticIndices(task, rows) {
  return Object.freeze(complete(task) ? rows.filter(row => row.sourcePath && row.sourceRevision).map(row => row.index) : []);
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

function checkFilter({ change, severity, previousJobId }, jobId) {
  if (!validFilter(change, severity) || (change === 'all' ? previousJobId !== ''
    : !identity(previousJobId) || previousJobId === jobId)) throw invalid();
}

// The host supplies the comparison for the two owned jobs. The caller can
// select a group, never an arbitrary set of indices or source locations.
export function captureDiagnosticIndices(job, filters, changes) {
  const query = captureSavedQueryData(filters, invalid);
  if (!query || typeof query !== 'object' || Array.isArray(query) || Object.keys(query).length !== 3) throw invalid();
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
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 8) throw invalid();
  const { jobId, backendId, targetId, targetKind, indices } = value;
  checkFilter(value, jobId);
  if (![jobId, backendId, targetId].every(identity) || !['scene2d', 'project'].includes(targetKind)
    || !Array.isArray(indices) || indices.length > BUILD_DIAGNOSTIC_LIMIT || indices.some((index, i) =>
      !Number.isSafeInteger(index) || index < 0 || index >= BUILD_DIAGNOSTIC_LIMIT || i > 0 && index <= indices[i - 1])) throw invalid();
  Object.freeze(indices);
  return Object.freeze(value);
}
