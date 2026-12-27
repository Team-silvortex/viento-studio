// Keep the live save result independent of game completion or cancellation.
// Only slot metadata and terminal receipt counts are exposed on host-task.
import { GAME_PROGRESS_RUNTIME_MAX_REQUESTS } from './game-progress-runtime.mjs';
import { GAME_PROGRESS_LIMITS, gameProgressIdentity, validateGameProgressIdentity } from './game-progress.mjs';
import { copyProjectRuntimeData, freezeProjectRuntimeData as freeze,
  projectRuntimeUuid as uuid, projectRuntimeExact as exact } from './project-runtime-contracts.mjs';

const metadata = ['identity', 'initialRevision', 'initialGeneration', 'opened', 'saved', 'rejected', 'unknown', 'lastSavedRevision'];
const invalid = () => { throw new TypeError('Invalid hosted progress observation.'); };
const revision = value => typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value);
const count = value => Number.isSafeInteger(value) && value >= 0 && value <= GAME_PROGRESS_RUNTIME_MAX_REQUESTS;

export function createPreviewProgressState(review) {
  return { identity: gameProgressIdentity(review.profile), initialRevision: review.revision, initialGeneration: review.generation,
    opened: false, saved: 0, rejected: 0, unknown: 0, lastSavedRevision: null };
}
export function observePreviewProgress(state, receipts) {
  let saved = 0, rejected = 0, unknown = 0, lastSavedRevision = null;
  const seen = new Set();
  for (const receipt of receipts) {
    if (!count(receipt.requestId) || !receipt.requestId || seen.has(receipt.requestId)) invalid();
    seen.add(receipt.requestId);
    if (receipt.status === 'saved' && revision(receipt.revision)) {
      saved++; lastSavedRevision = receipt.revision;
    } else if (receipt.status === 'rejected') rejected++;
    else if (receipt.status === 'unknown') unknown++;
    else invalid();
  }
  return { ...state, opened: true, saved, rejected, unknown, lastSavedRevision };
}
export function validatePreviewProgressTask(value) {
  const row = copyProjectRuntimeData(value);
  if (!exact(row, ['jobId','buildId','backendId','snapshotId','kind','status', ...metadata])
    || !uuid(row.jobId) || !uuid(row.buildId) || row.backendId !== 'org.viento.godot4' || !revision(row.snapshotId)
    || row.kind !== 'run' || !['running','succeeded','failed','cancelled','timeout'].includes(row.status)) invalid();
  row.identity = validateGameProgressIdentity(row.identity);
  if (row.initialRevision === null ? row.initialGeneration !== null : !revision(row.initialRevision)
    || !Number.isInteger(row.initialGeneration) || row.initialGeneration < 1 || row.initialGeneration > GAME_PROGRESS_LIMITS.generation) invalid();
  if (typeof row.opened !== 'boolean' || !count(row.saved) || !count(row.rejected) || !count(row.unknown) || row.unknown > 1
    || !count(row.saved + row.rejected + row.unknown) || (row.initialGeneration ?? 0) + row.saved > GAME_PROGRESS_LIMITS.generation
    || !row.opened && (row.saved || row.rejected || row.unknown || row.status === 'succeeded')
    || (row.saved ? !revision(row.lastSavedRevision) || row.lastSavedRevision === row.initialRevision : row.lastSavedRevision !== null)) invalid();
  return freeze(row);
}
export function capturePreviewProgressTask(job) {
  if (job?.kind !== 'run' || job.mode !== 'progress' || !job.progressPreview) return null;
  const { id: jobId, buildId, backendId, snapshotId, kind, status } = job;
  if (job.progressPreview.identity.assemblyId !== job.targetId) invalid();
  return validatePreviewProgressTask({ jobId, buildId, backendId, snapshotId, kind, status, ...job.progressPreview });
}
