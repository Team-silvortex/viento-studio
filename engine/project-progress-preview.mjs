// A profile is ordinary data. A reviewed snapshot is a one-run selection on
// the host. Neither this contract nor the browser can choose a storage path.
import { capturePreviewRecovery } from './project-progress-recovery.mjs';
import { canonicalJson } from './canonical-json.mjs';
import { parseJsonSource } from './json-source.mjs';
import { copyProjectRuntimeData, freezeProjectRuntimeData as freeze,
  projectRuntimeUuid as uuid, projectRuntimeExact as exact } from './project-runtime-contracts.mjs';
import { GAME_PROGRESS_LIMITS, gameProgressError, gameProgressIdentity,
  validateGameProgressProfile, validateGameProgressSnapshot } from './game-progress.mjs';

export const PREVIEW_PROGRESS_PROFILE_BYTES = GAME_PROGRESS_LIMITS.fileBytes;
const identity = value => typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value);
const fail = () => { throw gameProgressError('game_progress_preview_invalid', 'Use a valid progress profile and a matching reviewed assembly.'); };
const copy = input => { try { return copyProjectRuntimeData(input); } catch { fail(); } };
const fields = ['format','schemaVersion','buildId','snapshotId','profile','status','generation','revision','keyCount','reviewId'];
const statuses = ['ready','missing','busy','interrupted','foreign','corrupt','incompatible'];
export const canOpenPreviewSlot = status => status === 'ready' || status === 'missing';

export function parsePreviewProfile(text) {
  if (typeof text !== 'string' || text.length > PREVIEW_PROGRESS_PROFILE_BYTES ||
    new TextEncoder().encode(text).length > PREVIEW_PROGRESS_PROFILE_BYTES) fail();
  const parsed = parseJsonSource(text);
  if (!parsed.ok) fail();
  return validateGameProgressProfile(parsed.value);
}

export function capturePreviewReviewRequest(value) {
  const row = copy(value);
  if (!exact(row, ['action','buildId','expectedSnapshotId','profile']) || row.action !== 'progress-review'
    || !uuid(row.buildId) || !identity(row.expectedSnapshotId)) fail();
  return freeze({ ...row, profile: validateGameProgressProfile(row.profile) });
}

export function capturePreviewProgressRun(value) {
  const row = copy(value);
  if (!exact(row, ['action','buildId','mode','progressReviewId']) || row.action !== 'run' || row.mode !== 'progress'
    || !uuid(row.buildId) || !uuid(row.progressReviewId)) fail();
  return freeze(row);
}

export function validatePreviewReview(value) {
  const row = copy(value);
  const recovery = row && Object.hasOwn(row, 'recovery');
  if (!exact(row, recovery ? [...fields, 'recovery'] : fields) || row.format !== 'viento-project-progress-review' || row.schemaVersion !== 1
    || !uuid(row.buildId) || !identity(row.snapshotId) || !statuses.includes(row.status)) fail();
  row.profile = validateGameProgressProfile(row.profile);
  if (canOpenPreviewSlot(row.status) ? !uuid(row.reviewId) : row.reviewId !== null) fail();
  if (recovery) {
    if (row.status !== 'busy') fail();
    row.recovery = capturePreviewRecovery(row.recovery);
  }
  if (row.status === 'ready') {
    if (!Number.isSafeInteger(row.generation) || row.generation < 1 || row.generation > GAME_PROGRESS_LIMITS.generation
      || !identity(row.revision) || !Number.isInteger(row.keyCount) || row.keyCount < 0 || row.keyCount > row.profile.keys.length) fail();
  } else if (row.generation !== null || row.keyCount !== null || row.revision !== null) fail();
  return freeze(row);
}

export function createPreviewReview(request, state, reviewId) {
  const { buildId, expectedSnapshotId, profile } = capturePreviewReviewRequest(request);
  const snapshot = validateGameProgressSnapshot(state);
  if (canonicalJson(gameProgressIdentity(profile)) !== canonicalJson(snapshot.identity)
    || snapshot.entries.some(row => !profile.keys.includes(row.key))) fail();
  const ready = snapshot.status === 'ready';
  return validatePreviewReview({ format: 'viento-project-progress-review', schemaVersion: 1, buildId,
    snapshotId: expectedSnapshotId, profile, status: snapshot.status, generation: snapshot.generation,
    revision: ready ? snapshot.revision : null, keyCount: ready ? snapshot.entries.length : null,
    reviewId: canOpenPreviewSlot(snapshot.status) ? reviewId : null });
}
