// A busy slot cannot be played or transferred. Only a verified transaction
// can yield an explicit recovery proposal, bound to the selected assembly.
import { canonicalJson } from './canonical-json.mjs';
import { GAME_PROGRESS_LIMITS, gameProgressError, gameProgressIdentity, validateGameProgressSnapshot } from './game-progress.mjs';
import { copyProjectRuntimeData, projectRuntimeExact as exact, projectRuntimeUuid as uuid,
  freezeProjectRuntimeData as freeze } from './project-runtime-contracts.mjs';

const invalid = () => { throw gameProgressError('game_progress_recovery_invalid', 'Inspect this interrupted save again.'); };
const copy = value => { try { return copyProjectRuntimeData(value); } catch { invalid(); } };
const digest = value => typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value);
const proposalFields = ['recoveryReviewId', 'action', 'evidence', 'commitId', 'generation', 'candidateRevision'];

export function capturePreviewRecovery(input) {
  const row = copy(input);
  if (!exact(row, proposalFields) || !uuid(row.recoveryReviewId) || !['publish','acknowledge'].includes(row.action)
    || !digest(row.evidence) || !digest(row.candidateRevision) || !uuid(row.commitId)
    || !Number.isSafeInteger(row.generation) || row.generation < 1 || row.generation > GAME_PROGRESS_LIMITS.generation) invalid();
  return freeze(row);
}

export function previewRecoveryProposal(review, profile, recoveryReviewId) {
  const { snapshot, recoverable, action, evidence, commitId, generation, revision } = copy(review);
  const state = validateGameProgressSnapshot(snapshot);
  if (recoverable !== true || state.status !== 'busy' || state.revision !== null
    || canonicalJson(state.identity) !== canonicalJson(gameProgressIdentity(profile))) invalid();
  return capturePreviewRecovery({ recoveryReviewId, action, evidence, commitId, generation, candidateRevision: revision });
}

export const isPreviewRecoveryAction = action => action === 'progress-recovery-apply' || action === 'progress-recovery-discard';

export function capturePreviewRecoveryRequest(input) {
  const row = copy(input);
  if (row?.action === 'progress-recovery-discard' && exact(row, ['action','buildId','recoveryReviewId'])
    && uuid(row.buildId) && uuid(row.recoveryReviewId)) return freeze(row);
  if (!exact(row, ['action', 'buildId', 'recoveryReviewId', 'expectedAction', 'expectedEvidence', 'expectedRevision'])
    || row.action !== 'progress-recovery-apply' || !uuid(row.buildId) || !uuid(row.recoveryReviewId)
    || !['publish','acknowledge'].includes(row.expectedAction) || !digest(row.expectedEvidence) || !digest(row.expectedRevision)) invalid();
  return freeze(row);
}

export function previewRecoveryRequest(selection) {
  const p = capturePreviewRecovery(selection.recovery);
  if (selection.status !== 'busy' || selection.reviewId !== null) invalid();
  return capturePreviewRecoveryRequest({ action: 'progress-recovery-apply', buildId: selection.buildId,
    recoveryReviewId: p.recoveryReviewId, expectedAction: p.action, expectedEvidence: p.evidence, expectedRevision: p.candidateRevision });
}

export function validatePreviewRecoveryReceipt(input, selection) {
  const row = copy(input), p = capturePreviewRecovery(selection.recovery);
  if (!exact(row, ['format','schemaVersion','outcome','action','commitId','revision','generation'])
    || row.format !== 'viento-project-progress-recovery' || row.schemaVersion !== 1
    || row.action !== p.action || row.commitId !== p.commitId) invalid();
  if (row.outcome === 'recovered') {
    if (row.revision !== p.candidateRevision || row.generation !== p.generation) invalid();
  } else if (row.outcome !== 'unknown' || row.revision !== null || row.generation !== null) invalid();
  return freeze(row);
}
