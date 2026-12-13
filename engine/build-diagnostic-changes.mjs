import { BUILD_DIAGNOSTIC_LIMIT, captureBuildDiagnostic, readDiagnosticField as field } from './build-diagnostic.mjs';
import { isDiagnosticSourcePath } from './project-problems.mjs';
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

function pairDiagnosticRows(previousRows, currentRows) {
  const slots = new Map();
  previousRows.forEach((row, index) => {
    const name = key(row);
    if (!slots.has(name)) slots.set(name, { indices: [], next: 0 });
    slots.get(name).indices.push(index);
  });
  const matched = new Map(), added = [];
  currentRows.forEach((row, index) => {
    const slot = slots.get(key(row));
    if (slot && slot.next < slot.indices.length) {
      matched.set(slot.indices[slot.next++], index);
    } else added.push(index);
  });
  return { matched, added };
}

function ordered(items, size) {
  if (!Array.isArray(items) || items.length > size) return false;
  for (let i = 0; i < items.length; i++) {
    const n = items[i];
    if (!Number.isSafeInteger(n) || n < 0 || n >= size || (i > 0 && n <= items[i - 1])) return false;
  }
  return true;
}

// Pair both complete reports before applying navigation filters. Even a
// hidden or unlocated duplicate consumes its occurrence in the old report.
export function diagnosticContinuation(previousRows, currentRows, previousIndex, indices) {
  if (!Array.isArray(previousRows) || !Array.isArray(currentRows) || !count(previousRows.length) || !count(currentRows.length)
    || !count(previousIndex) || previousIndex >= previousRows.length || !previousRows[previousIndex]?.sourcePath
    || !ordered(indices, currentRows.length)) return null;
  const available = new Set(indices.filter(i => currentRows[i]?.sourcePath && currentRows[i].sourceRevision));
  if (!available.size) return null;

  const { matched, added } = pairDiagnosticRows(previousRows, currentRows);
  for (let step = 0; step < previousRows.length; step++) {
    const index = matched.get((previousIndex + step) % previousRows.length);
    if (available.has(index)) return Object.freeze({ index, reason: step === 0 ? 'unresolved' : 'remaining' });
  }
  const index = added.find(i => available.has(i));
  return index === undefined ? null : Object.freeze({ index, reason: 'added' });
}

export function compareDiagnosticBaselines(previous, current) {
  if (!previous || !current || previous.jobId === current.jobId || previous.backendId !== current.backendId
    || previous.targetId !== current.targetId || previous.targetKind !== current.targetKind
    || previous.worldId && current.worldId && previous.worldId !== current.worldId) return null;

  const { matched, added } = pairDiagnosticRows(previous.rows, current.rows);
  // Pairs are inserted in current report order, keyed by previous index.
  const remaining = [...matched.values()];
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
  if (![previousJobId, jobId, backendId, targetId].every(id) || previousJobId === jobId
    || !['scene2d', 'project'].includes(targetKind) || !count(previousCount) || !count(currentCount)
    || !ordered(resolved, previousCount) || !ordered(remaining, currentCount) || !ordered(added, currentCount)
    || resolved.length + remaining.length !== previousCount || remaining.length + added.length !== currentCount
    || new Set([...remaining, ...added]).size !== currentCount) throw invalid();
  Object.freeze(resolved); Object.freeze(remaining); Object.freeze(added);
  return Object.freeze(value);
}

// Use the already paired occurrences. A resolved index addresses only the
// previous rows. Keep current paths in report order, then resolved-only paths.
export function diagnosticSourceSummary(changes, previousRows, currentRows) {
  const { jobId, previousJobId, backendId, targetId, targetKind } = changes;
  const files = new Map(), added = new Set(changes.added);
  function group({ sourcePath }) {
    if (!files.has(sourcePath)) files.set(sourcePath, { sourcePath, resolved: 0, remaining: 0, added: 0 });
    return files.get(sourcePath);
  }
  currentRows.forEach((row, index) => {
    group(row)[added.has(index) ? 'added' : 'remaining']++;
  });
  for (const index of changes.resolved) group(previousRows[index]).resolved++;
  return Object.freeze({ jobId, previousJobId, backendId, targetId, targetKind,
    sources: Object.freeze([...files.values()].map(Object.freeze)) });
}

// A comparison may contain two disjoint sets of 256 paths. Validate the
// entire receipt before exposing even the first page. Capture rows separately
// so long paths cannot exhaust the budget for a single saved-state object.
export function diagnosticSourcesPage(input, offset) {
  function read(value, key) {
    try { return field(value, key); } catch { throw invalid(); }
  }
  const jobId = read(input, 'jobId'), previousJobId = read(input, 'previousJobId');
  const backendId = read(input, 'backendId'), targetId = read(input, 'targetId'), targetKind = read(input, 'targetKind');
  const rows = read(input, 'sources');
  if (Array.isArray(input) || Reflect.ownKeys(input).length !== 6 || ![jobId, previousJobId, backendId, targetId].every(id)
    || jobId === previousJobId || !['scene2d', 'project'].includes(targetKind) || !Array.isArray(rows)
    || rows.length > 2 * BUILD_DIAGNOSTIC_LIMIT || Reflect.ownKeys(rows).length !== rows.length + 1) throw invalid();
  const total = rows.length;
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > total) {
    throw createError(400, 'Invalid diagnostic source offset.', {}, 'build_diagnostic_offset_invalid');
  }
  const paths = new Set(), page = [];
  let previous = 0, current = 0, historical = false;
  for (let i = 0; i < total; i++) {
    const row = captureSavedQueryData(read(rows, i), invalid);
    if (!row || typeof row !== 'object' || Array.isArray(row) || Object.keys(row).length !== 4) throw invalid();
    const { sourcePath, resolved, remaining, added } = row;
    if ((sourcePath !== '' && !isDiagnosticSourcePath(sourcePath)) || paths.has(sourcePath)
      || ![resolved, remaining, added].every(count) || resolved + remaining + added === 0) throw invalid();
    if (remaining + added === 0) historical = true;
    else if (historical) throw invalid();
    previous += resolved + remaining;
    current += remaining + added;
    if (!count(previous) || !count(current)) throw invalid();
    paths.add(sourcePath);
    if (i >= offset && page.length < 16) page.push(Object.freeze(row));
  }
  const encoder = new TextEncoder();
  for (;;) {
    const end = offset + page.length;
    const result = { jobId, previousJobId, backendId, targetId, targetKind, offset, total,
      nextOffset: end < total ? end : null, sources: page };
    // Never truncate a path. A single oversized row reaches the existing
    // scalar guard, which reports an explicit size error instead of stalling.
    if (page.length <= 1 || encoder.encode(JSON.stringify(result)).length <= 4096) {
      Object.freeze(page);
      return Object.freeze(result);
    }
    page.pop();
  }
}
