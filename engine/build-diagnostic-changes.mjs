import { BUILD_DIAGNOSTIC_LIMIT, captureBuildDiagnostic, readDiagnosticField as field } from './build-diagnostic.mjs';
import { captureSavedQueryData } from './saved-query-data.mjs';
import { isSavedTargetIdentity } from './saved-target.mjs';
import { createError } from './service-error.mjs';

const invalid = () => createError(422, 'Invalid diagnostic comparison.', {}, 'build_diagnostic_changes_invalid');
const id = value => typeof value === 'string' && value.length > 0 && value.length <= 160 && !/[\u0000-\u001f\u007f]/.test(value);
const count = value => Number.isSafeInteger(value) && value >= 0 && value <= BUILD_DIAGNOSTIC_LIMIT;
const interrupted = new Set(['build_failed', 'build_cancelled', 'build_input_changed', 'build_selection_conflict',
  'build_snapshot_conflict', 'build_snapshot_changed', 'build_catalog_unavailable', 'world_read_conflict']);

// Keep only one plan's display fields. A generated build and a new plan check
// different things, so a clean plan cannot clear a generation error.
export function captureDiagnosticBaseline(job) {
  try {
    if (!job || field(job, 'kind') !== 'plan' || field(job, 'diagnosticsIncomplete', false) !== false) return null;
    const status = field(job, 'status'), diagnostics = field(job, 'diagnostics');
    if (!['succeeded', 'failed'].includes(status) || !Array.isArray(diagnostics) || !count(diagnostics.length)
      || (status === 'succeeded') !== Boolean(field(job, 'plan')) || status === 'failed' && !diagnostics.length) return null;
    const jobId = field(job, 'id'), backendId = field(job, 'backendId'), targetId = field(job, 'sceneId');
    const targetKind = field(job, 'targetKind', 'scene2d'), selection = field(job, 'selection');
    const pinned = selection === undefined ? null : captureSavedQueryData(selection, invalid);
    if (!id(jobId) || !id(backendId) || !id(targetId) || !['project', 'scene2d'].includes(targetKind)
      || field(job, 'targetId', targetId) !== targetId
      || selection !== undefined && (!isSavedTargetIdentity(pinned) || pinned.objectId !== targetId)) return null;
    const rows = [];
    for (let index = 0; index < diagnostics.length; index++) {
      const { code, sourcePath, propertyPath, severity } = captureBuildDiagnostic(job, index);
      if (interrupted.has(code) || field(field(diagnostics, index), 'omittedCount', 0) !== 0) return null;
      rows.push(Object.freeze({ code, sourcePath, propertyPath, severity }));
    }
    return Object.freeze({ jobId, backendId, targetId, targetKind, worldId: pinned?.worldId ?? '', rows: Object.freeze(rows) });
  } catch { return null; }
}

// Pair repeated diagnostics in report order, one occurrence at a time. Line
// offsets, source revisions, translated text and severity can change on Save.
const key = row => JSON.stringify([row.code, row.sourcePath, row.propertyPath]);

export function compareDiagnosticBaselines(previous, current) {
  if (!previous || !current || previous.jobId === current.jobId || previous.backendId !== current.backendId
    || previous.targetId !== current.targetId || previous.targetKind !== current.targetKind
    || previous.worldId && current.worldId && previous.worldId !== current.worldId) return null;

  const slots = new Map();
  previous.rows.forEach((row, index) => {
    const name = key(row);
    if (!slots.has(name)) slots.set(name, { indices: [], next: 0 });
    slots.get(name).indices.push(index);
  });
  const matched = new Set(), remaining = [], added = [];
  current.rows.forEach((row, index) => {
    const slot = slots.get(key(row));
    if (slot && slot.next < slot.indices.length) {
      matched.add(slot.indices[slot.next++]);
      remaining.push(index);
    } else added.push(index);
  });
  const resolved = previous.rows.flatMap((_, index) => matched.has(index) ? [] : [index]);
  return Object.freeze({ previousJobId: previous.jobId, jobId: current.jobId, backendId: current.backendId,
    targetId: current.targetId, targetKind: current.targetKind, previousCount: previous.rows.length,
    currentCount: current.rows.length, resolved: Object.freeze(resolved), remaining: Object.freeze(remaining), added: Object.freeze(added) });
}

export function compareBuildDiagnostics(previous, job) {
  return compareDiagnosticBaselines(previous, captureDiagnosticBaseline(job));
}

// The task read carries indices only. Resolved indices address the previous
// report. Only remaining and added indices can open current source locations.
export function validateDiagnosticChanges(input) {
  const value = captureSavedQueryData(input, invalid);
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 10) throw invalid();
  const { previousJobId, jobId, backendId, targetId, targetKind, previousCount, currentCount, resolved, remaining, added } = value;
  const ordered = (items, size) => Array.isArray(items) && items.length <= size && items.every((n, i) =>
    Number.isSafeInteger(n) && n >= 0 && n < size && (i === 0 || n > items[i - 1]));
  if (![previousJobId, jobId, backendId, targetId].every(id) || previousJobId === jobId
    || !['scene2d', 'project'].includes(targetKind) || !count(previousCount) || !count(currentCount)
    || !ordered(resolved, previousCount) || !ordered(remaining, currentCount) || !ordered(added, currentCount)
    || resolved.length + remaining.length !== previousCount || remaining.length + added.length !== currentCount
    || new Set([...remaining, ...added]).size !== currentCount) throw invalid();
  Object.freeze(resolved); Object.freeze(remaining); Object.freeze(added);
  return Object.freeze(value);
}
