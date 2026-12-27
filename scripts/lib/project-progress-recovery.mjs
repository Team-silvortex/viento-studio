// Bind recovery to a verified store-owned review. The view can echo the
// proposed action and pins, but cannot choose files or provide a candidate.
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { gameProgressError, gameProgressIdentity } from '../../engine/game-progress.mjs';
import { previewRecoveryProposal, validatePreviewRecoveryReceipt } from '../../engine/project-progress-recovery.mjs';

const changed = () => gameProgressError('game_progress_recovery_changed', 'Inspect the interrupted playtest save again.', 409);

export function createPreviewRecoverySession({ store, profile, decision, canObserve }) {
  const proposal = previewRecoveryProposal(decision, profile, randomUUID());
  const identity = gameProgressIdentity(profile);
  let consumed = false;
  const available = () => !consumed && canObserve();
  const verify = value => { if (!available() || !isDeepStrictEqual(value, identity)) throw changed(); };

  function observe(expectedEvidence) {
    if (!available() || expectedEvidence !== proposal.evidence) throw changed();
    return Object.freeze({
      canReadProgress: available,
      queryProgressSnapshot: async (value, { signal }) => {
        verify(value);
        const snapshot = await store.read({ signal });
        verify(value);
        if (!isDeepStrictEqual(snapshot, decision.snapshot)) throw changed();
        return snapshot;
      },
      queryProgressRecovery: async (value, { signal }) => {
        verify(value);
        const current = await store.reviewRecovery({ signal });
        verify(value);
        if (!isDeepStrictEqual(current, decision)) throw changed();
        return current;
      },
    });
  }

  async function apply(request, selection, signal) {
    if (consumed) throw changed();
    consumed = true;
    if (request.recoveryReviewId !== proposal.recoveryReviewId || request.expectedEvidence !== proposal.evidence
      || request.expectedAction !== proposal.action || request.expectedRevision !== proposal.candidateRevision) throw changed();
    const result = await store.applyRecovery({ review: decision, signal });
    const done = result.outcome === 'recovered';
    return validatePreviewRecoveryReceipt({ format: 'viento-project-progress-recovery', schemaVersion: 1,
      outcome: done ? 'recovered' : 'unknown', action: proposal.action, commitId: result.commitId,
      revision: done ? result.snapshot.revision : null, generation: done ? result.snapshot.generation : null }, selection);
  }
  return Object.freeze({ proposal, observe, apply });
}
