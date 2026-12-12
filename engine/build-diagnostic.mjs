import { createProjectProblemsSnapshot } from './project-problems.mjs';
import { captureSavedQueryData } from './saved-query-data.mjs';
import { isSavedTargetIdentity, savedTargetIdentity } from './saved-target.mjs';
import { createError } from './service-error.mjs';

export const BUILD_DIAGNOSTIC_LIMIT = 256;
const invalid = () => createError(422, 'Invalid build diagnostic.', {}, 'build_diagnostic_invalid');
const unavailable = () => createError(422, 'Choose a diagnostic from a completed plan or build.', {}, 'build_diagnostic_unavailable');
const ordinal = value => Number.isSafeInteger(value) && value >= 0 && value < BUILD_DIAGNOSTIC_LIMIT;

// Select only the fields used by source navigation. An internal job can
// contain unrelated logs, event records, engine results and message text.
function field(value, name, fallback) {
  if (!value || typeof value !== 'object') throw invalid();
  const entry = Object.getOwnPropertyDescriptor(value, name);
  if (!entry) return fallback;
  if (!entry.enumerable || !Object.hasOwn(entry, 'value')) throw invalid();
  return entry.value;
}

export { field as readDiagnosticField };

function receipt({ jobId, backendId, kind, status, targetKind, targetId, selection, index, count,
  code, severity, sourcePath, propertyPath, sourceRevision, sourceRange }) {
  if (!ordinal(index) || !Number.isSafeInteger(count) || count <= index || count > BUILD_DIAGNOSTIC_LIMIT
    || !['plan', 'build'].includes(kind) || status === 'running' || !targetId || !['project', 'scene2d'].includes(targetKind)
    || selection !== undefined && (kind !== 'plan' || !isSavedTargetIdentity(selection) || selection.objectId !== targetId)) throw invalid();
  // Use the same path, saved revision and UTF-16 range checks as the Problems
  // view. Keep approximate ranges approximate and missing locations empty.
  let row;
  try {
    [row] = createProjectProblemsSnapshot({
      task: { id: jobId, backendId, kind, status, sceneId: targetId },
      diagnostics: [{ code, severity, messageKey: code, detail: '', sourcePath, propertyPath, sourceRevision,
        ...(sourceRange === undefined ? {} : { sourceRange }) }],
    }).rows;
  } catch { throw invalid(); }
  return Object.freeze({ jobId, backendId, kind, status, targetKind, targetId,
    ...(selection === undefined ? {} : { selection: savedTargetIdentity(selection) }), index, count,
    code, severity, sourcePath, propertyPath, sourceRevision, ...(row.sourceRange ? { sourceRange: row.sourceRange } : {}) });
}

export function captureBuildDiagnostic(job, index) {
  if (!ordinal(index)) throw invalid();
  if (!job) throw unavailable();
  const kind = field(job, 'kind'), status = field(job, 'status');
  if (!['plan', 'build'].includes(kind) || status === 'running') throw unavailable();
  const rows = field(job, 'diagnostics'), targetId = field(job, 'sceneId');
  if (!Array.isArray(rows) || rows.length > BUILD_DIAGNOSTIC_LIMIT || field(job, 'targetId', targetId) !== targetId) throw invalid();
  if (index >= rows.length) throw unavailable();
  const row = field(rows, index), selection = field(job, 'selection');
  return receipt({ jobId: field(job, 'id'), backendId: field(job, 'backendId'), kind, status, targetId,
    targetKind: field(job, 'targetKind', 'scene2d'), index, count: rows.length,
    selection: selection === undefined ? undefined : captureSavedQueryData(selection, invalid),
    code: field(row, 'code'), severity: field(row, 'severity') ?? 'error', sourcePath: field(row, 'sourcePath') ?? '',
    propertyPath: field(row, 'propertyPath') ?? '', sourceRevision: field(row, 'sourceRevision') ?? '',
    sourceRange: field(row, 'sourceRange') ?? undefined });
}

// Revalidate and detach a serialized response at the consumer boundary.
export function validateBuildDiagnostic(input) {
  const value = captureSavedQueryData(input, invalid);
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid();
  const result = receipt(value);
  if (Object.keys(value).some(key => !Object.hasOwn(result, key))) throw invalid();
  return result;
}
