// Portable editor contracts. A review is specific to one build and one
// transfer. Files and directories remain the responsibility of the host.
import { canonicalJson } from './canonical-json.mjs';
import { GAME_PROGRESS_LIMITS, gameProgressError, gameProgressIdentity } from './game-progress.mjs';
import { GAME_PROGRESS_TRANSFER_BYTES, parseGameProgressTransfer } from './game-progress-transfer.mjs';
import { copyProjectRuntimeData, projectRuntimeExact as exact, projectRuntimeUuid as uuid,
  freezeProjectRuntimeData as freeze } from './project-runtime-contracts.mjs';

const fields = ['action', 'buildId', 'progressReviewId'];
const changeKeys = ['added', 'changed', 'removed', 'unchanged'];
const actions = ['progress-export', 'progress-import-review', 'progress-import-apply', 'progress-discard'];
const revision = value => typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value);
const equal = (a, b) => canonicalJson(a) === canonicalJson(b);
const fail = () => { throw gameProgressError('game_progress_transfer_invalid', 'Review a valid transfer for the selected preview slot.'); };
const copy = value => { try { return copyProjectRuntimeData(value); } catch { fail(); } };
export const isPreviewTransferAction = action => actions.includes(action);

export function capturePreviewTransferRequest(input) {
  const row = copy(input);
  if (!isPreviewTransferAction(row?.action) || !uuid(row.buildId) || !uuid(row.progressReviewId)) fail();
  const keys = [...fields];
  if (row.action === 'progress-import-apply' || row.action === 'progress-import-review') {
    keys.push('text');
    if (typeof row.text !== 'string' || !row.text.length || row.text.length > GAME_PROGRESS_TRANSFER_BYTES
      || new TextEncoder().encode(row.text).length > GAME_PROGRESS_TRANSFER_BYTES) fail();
  }
  if (row.action === 'progress-import-apply') {
    keys.push('importReviewId');
    if (!uuid(row.importReviewId)) fail();
    if (Object.hasOwn(row, 'replaceRevision')) {
      keys.push('replaceRevision');
      if (!revision(row.replaceRevision)) fail();
    }
  }
  if (!exact(row, keys)) fail();
  return freeze(row);
}

export async function verifyPreviewExport(input, review, { digest }) {
  const row = copy(input);
  if (!exact(row, ['text', 'summary']) || review.status !== 'ready') fail();
  const file = await parseGameProgressTransfer(row.text, { digest });
  if (!equal(file.summary, row.summary) || !equal(file.transfer.profile, review.profile)
    || file.summary.sourceRevision !== review.revision || file.summary.sourceGeneration !== review.generation
    || file.summary.keys.length !== review.keyCount) fail();
  return file;
}

// Validate the redacted differences against the selected file and both
// revision pins. No previous values or server write proposal go to the UI.
export function validatePreviewImport(input, review, file) {
  const row = copy(input);
  if (!exact(row, ['format','schemaVersion','buildId','snapshotId','progressReviewId','importReviewId','plan','nextRevision'])
    || row.format !== 'viento-project-progress-import' || row.schemaVersion !== 1
    || row.buildId !== review.buildId || row.snapshotId !== review.snapshotId
    || row.progressReviewId !== review.reviewId || !uuid(row.progressReviewId)
    || !equal(file.transfer.profile, review.profile)) fail();
  const { plan } = row;
  if (!exact(plan, ['format','schemaVersion','identity','sourceGeneration','sourceRevision','transferRevision','targetStatus',
    'targetRevision','targetGeneration','action','reason','changes']) || plan.format !== 'viento-game-progress-import-plan'
    || plan.schemaVersion !== 1 || !equal(plan.identity, gameProgressIdentity(review.profile))
    || plan.sourceGeneration !== file.summary.sourceGeneration || plan.sourceRevision !== file.summary.sourceRevision
    || plan.transferRevision !== file.summary.transferRevision || plan.targetStatus !== review.status
    || plan.targetRevision !== review.revision || plan.targetGeneration !== review.generation
    || !exact(plan.changes, changeKeys)) fail();
  const used = new Set();
  for (const key of changeKeys) {
    const list = plan.changes[key];
    if (!Array.isArray(list) || list.length > review.profile.keys.length) fail();
    for (const [index, field] of list.entries()) {
      if (used.has(field) || !review.profile.keys.includes(field) || index && list[index - 1] >= field
        || file.summary.keys.includes(field) === (key === 'removed')) fail();
      used.add(field);
    }
  }
  const { added, changed, removed, unchanged } = plan.changes;
  if (added.length + changed.length + unchanged.length !== file.summary.keys.length
    || changed.length + removed.length + unchanged.length !== (review.keyCount ?? 0)) fail();
  const action = review.status === 'missing' ? 'create' : !added.length && !removed.length && !changed.length ? 'unchanged'
    : review.generation === GAME_PROGRESS_LIMITS.generation ? 'blocked' : 'replace';
  const writes = action === 'create' || action === 'replace';
  if (plan.action !== action || plan.reason !== (action === 'blocked' ? 'generation_limit' : null)
    || (writes ? !uuid(row.importReviewId) || !revision(row.nextRevision) || row.nextRevision === review.revision
      : row.importReviewId !== null || row.nextRevision !== null)) fail();
  return freeze(row);
}

export function validatePreviewImportReceipt(input, decision) {
  const row = copy(input);
  if (!exact(row, ['format','schemaVersion','outcome','transferRevision','revision','generation'])
    || row.format !== 'viento-project-progress-receipt' || row.schemaVersion !== 1
    || !uuid(decision.importReviewId) || row.transferRevision !== decision.plan.transferRevision) fail();
  if (row.outcome === 'saved') {
    if (row.revision !== decision.nextRevision || row.generation !== (decision.plan.targetGeneration ?? 0) + 1) fail();
  } else if (row.outcome !== 'unknown' || row.revision !== null || row.generation !== null) fail();
  return freeze(row);
}
