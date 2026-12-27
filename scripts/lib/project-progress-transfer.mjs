// The editor owns at most one pending import for a reviewed Studio slot.
// Never return the previous values, write proposal or player path to a view.
import { createHash, randomUUID } from 'node:crypto';
import { canonicalJson } from '../../engine/canonical-json.mjs';
import { gameProgressError, gameProgressIdentity } from '../../engine/game-progress.mjs';
import { parseGameProgressTransfer } from '../../engine/game-progress-transfer.mjs';
import { validatePreviewImport, validatePreviewImportReceipt } from '../../engine/project-progress-transfer.mjs';
import { createGameProgressStore } from '../adapters/node-game-progress.mjs';
import { createGameProgressTextTransfer } from '../adapters/node-game-progress-transfer.mjs';

const digest = value => createHash('sha256').update(value).digest('hex');
const stale = () => gameProgressError('game_progress_review_stale', 'Review the selected slot and file again.', 409);
const changed = () => gameProgressError('game_progress_conflict', 'The playtest slot changed after review.', 409);

// This is an internal service bound by the build host, never an HTTP factory.
export function createPreviewTransferSession({ review, dataRoot, isCurrent }) {
  const storage = { profile: review.profile, dataRoot };
  const store = createGameProgressStore(storage);
  const port = createGameProgressTextTransfer(storage);
  let incoming = null, disposed = false;
  const check = () => { if (disposed || !isCurrent()) throw stale(); };

  async function readSnapshot(signal) {
    check();
    const snapshot = await store.read({ signal });
    check();
    if (snapshot.status !== review.status || snapshot.revision !== review.revision) throw changed();
    return snapshot;
  }

  async function exportSlot(signal) {
    check();
    const { text, summary } = await port.exportSlot({ expectedRevision: review.revision, signal });
    check();
    return { text, summary };
  }

  async function inspect(request, signal) {
    check();
    incoming = null;
    const file = await parseGameProgressTransfer(request.text, { digest });
    const approval = await port.reviewImport({ text: file.text, signal });
    check();
    if (approval.plan.targetStatus !== review.status || approval.plan.targetRevision !== review.revision) throw changed();
    const decision = validatePreviewImport({ format: 'viento-project-progress-import', schemaVersion: 1,
      buildId: review.buildId, snapshotId: review.snapshotId, progressReviewId: review.reviewId,
      importReviewId: approval.nextRevision ? randomUUID() : null, plan: approval.plan, nextRevision: approval.nextRevision }, review, file);
    await readSnapshot(signal);
    check();
    incoming = Object.freeze({ file, approval, decision });
    return decision;
  }

  async function apply(request, signal) {
    check();
    const selected = incoming;
    incoming = null;
    if (!selected || !selected.decision.importReviewId || request.importReviewId !== selected.decision.importReviewId
      || request.text !== selected.file.text) throw stale();
    const result = await port.applyImport({ text: request.text, review: selected.approval, signal,
      ...(Object.hasOwn(request, 'replaceRevision') ? { replaceRevision: request.replaceRevision } : {}) });
    // After dispatch only the store decides the outcome. A lost display or
    // cancellation cannot turn a published revision into a retryable write.
    const saved = result.outcome === 'saved';
    return validatePreviewImportReceipt({ format: 'viento-project-progress-receipt', schemaVersion: 1,
      outcome: saved ? 'saved' : 'unknown', transferRevision: result.transferRevision,
      revision: saved ? result.snapshot.revision : null, generation: saved ? result.snapshot.generation : null }, selected.decision);
  }

  function observe() {
    check();
    const selected = incoming, identity = canonicalJson(gameProgressIdentity(review.profile));
    const current = () => !disposed && isCurrent() && incoming === selected;
    const verify = value => { if (!current() || canonicalJson(value) !== identity) throw stale(); };
    return Object.freeze({
      canReadProgress: current, progressProfile: review.profile,
      queryProgressSnapshot: async (value, { signal }) => {
        verify(value);
        const result = await readSnapshot(signal);
        verify(value);
        return result;
      },
      ...(selected ? { queryProgressTransfer: async value => { verify(value); return selected.file.transfer; } } : {}),
    });
  }

  return Object.freeze({ exportSlot, inspect, apply, observe, hasSelection: () => incoming !== null,
    dispose() { disposed = true; incoming = null; } });
}
