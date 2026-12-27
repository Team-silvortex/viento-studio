// Review one frozen assembly and one host-owned playtest slot at a time.
// This is deliberately separate from author files and regular player data.
import { createPreviewRecoverySession } from './project-progress-recovery.mjs';
import { capturePreviewRecoveryRequest } from '../../engine/project-progress-recovery.mjs';
import { createPreviewTransferSession } from './project-progress-transfer.mjs';
import { capturePreviewTransferRequest } from '../../engine/project-progress-transfer.mjs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { appStoragePaths } from './app-storage.mjs';
import { resolveAssetRoot } from './workspace.mjs';
import { assertProgressLocation } from '../adapters/node-project-build.mjs';
import { createGameProgressStore } from '../adapters/node-game-progress.mjs';
import { GAME_PROGRESS_RUNTIME_CAPABILITY } from '../../engine/game-progress-runtime.mjs';
import { gameProgressError } from '../../engine/game-progress.mjs';
import { capturePreviewReviewRequest, createPreviewReview, validatePreviewReview, canOpenPreviewSlot } from '../../engine/project-progress-preview.mjs';

const stale = () => gameProgressError('game_progress_review_stale', 'Review the selected assembly and playtest slot again.', 409);
const unavailable = () => gameProgressError('game_progress_preview_unavailable', 'Hosted progress previews are unavailable.', 403);

// Local storage errors also serve the CLI, where there is no HTTP status.
// Preserve known pre-commit refusals for the editor. Never forward a path,
// raw storage exception or an unverified claim of success to a browser.
function previewError(error) {
  const code = error?.errorCode;
  if (error?.statusCode || typeof code !== 'string' || !/^game_progress_[a-z0-9_]{1,80}$/.test(code)) throw error;
  if (code === 'game_progress_runtime_location') {
    throw gameProgressError(code, 'Choose isolated playtest storage outside author and build directories.', 403);
  }
  if (['game_progress_conflict', 'game_progress_transfer_changed', 'game_progress_replace_required',
    'game_progress_busy', 'game_progress_blocked', 'game_progress_storage_changed',
    'game_progress_recovery_changed', 'game_progress_recovery_unavailable'].includes(code)) {
    throw gameProgressError(code, 'Review the selected playtest slot and file again.', 409);
  }
  if (['game_progress_transfer_invalid', 'game_progress_request_invalid', 'game_progress_file_limit'].includes(code)) {
    throw gameProgressError(code, 'Choose a valid playtest save and matching profile.', 422);
  }
  throw gameProgressError(code, 'The playtest save could not be verified.', 503);
}

export function createProjectProgressPreview({ enabled, root, cacheRoot, descriptor, artifacts, isIdle,
  previewRoot = path.join(appStoragePaths().dataRoot, 'preview-data') }) {
  const available = enabled === true && process.platform === 'linux' && descriptor.id === 'org.viento.godot4'
    && descriptor.capabilities.includes(GAME_PROGRESS_RUNTIME_CAPABILITY);
  let pending = null, reading = null, operation = null, expiry = null;
  const busy = () => gameProgressError('build_busy', 'Wait for the current task to finish.', 409);
  const current = grant => Boolean(grant && grant === pending && isIdle() && artifacts.isSelected(grant.entry));
  const location = storage => assertProgressLocation(storage, [root, resolveAssetRoot(root), cacheRoot,
    path.join(appStoragePaths().dataRoot, 'game-progress')]);

  function retire() {
    clearTimeout(expiry); expiry = null;
    pending?.transfer?.dispose();
    pending = null;
  }

  function hold(grant) {
    pending = grant;
    // Limit the time selected, private import data can remain in memory.
    // A dispatched operation owns its slot until its own finally block.
    clearTimeout(expiry);
    expiry = setTimeout(() => { if (pending === grant && !operation) retire(); }, 5 * 60 * 1000);
    expiry.unref();
  }

  function invalidate() {
    retire();
    operation?.controller.abort();
    const previous = reading;
    reading = null;
    previous?.abort();
  }

  async function review(value) {
    if (!available) throw unavailable();
    const request = capturePreviewReviewRequest(value);
    if (!isIdle() || operation) throw busy();
    invalidate();
    const entry = artifacts.runnable(request.buildId);
    if (!artifacts.isSelected(entry) || entry.targetKind !== 'project' || entry.snapshotId !== request.expectedSnapshotId) throw stale();
    const profile = request.profile;
    if (profile.gameId !== entry.progressGameId || profile.assemblyId !== entry.sceneId) {
      throw gameProgressError('game_progress_runtime_identity', 'Choose a profile for this game and assembly.');
    }
    const owner = new AbortController();
    reading = owner;
    const check = () => {
      if (owner !== reading || !isIdle() || !artifacts.isSelected(entry)) throw stale();
    };
    try {
      await artifacts.verify(entry);
      check();
      const storage = { profile, dataRoot: previewRoot };
      await location(storage);
      check();
      const store = createGameProgressStore(storage);
      const snapshot = await store.read({ signal: owner.signal });
      check();
      const result = createPreviewReview(request, snapshot, randomUUID());
      if (result.status === 'busy') {
        // A blocked read alone confers no rights. Only the existing store
        // can prove that this is an abandoned, recoverable transaction.
        const decision = await store.reviewRecovery({ signal: owner.signal });
        check();
        if (decision.snapshot.status !== result.status) throw stale();
        if (decision.recoverable) {
          const recovery = createPreviewRecoverySession({ store, profile, decision,
            canObserve: () => current(grant) && !operation });
          const review = validatePreviewReview({ ...result, recovery: recovery.proposal });
          const grant = Object.freeze({ entry, review, recovery, configuration: Object.freeze(storage) });
          hold(grant);
          return review;
        }
      }
      if (canOpenPreviewSlot(result.status)) {
        const grant = Object.freeze({ entry, review: result,
          transfer: createPreviewTransferSession({ review: result, dataRoot: previewRoot, isCurrent: () => current(grant) }),
          configuration: Object.freeze({ ...storage, expectedRevision: result.revision }) });
        hold(grant);
      }
      return result;
    } finally { if (reading === owner) reading = null; }
  }

  function claim(request, entry) {
    if (!available) throw unavailable();
    const grant = pending;
    if (!grant?.transfer || grant.review.reviewId !== request.progressReviewId || grant.entry !== entry
      || !artifacts.isSelected(entry) || !isIdle() || request.buildId !== entry.id) throw stale();
    if (operation) throw busy();
    if (grant.transfer.hasSelection()) throw stale();
    retire();
    return { entry, review: grant.review, configuration: grant.configuration };
  }

  function observeTransfer(reviewId) {
    if (!available || operation || !current(pending) || !pending.transfer || pending.review.reviewId !== reviewId) throw stale();
    return pending.transfer.observe();
  }

  function observeRecovery(reviewId, evidence) {
    if (!available || operation || !current(pending) || !pending.recovery
      || pending.recovery.proposal.recoveryReviewId !== reviewId) throw stale();
    return pending.recovery.observe(evidence);
  }

  async function recover(value) {
    if (!available) throw unavailable();
    const request = capturePreviewRecoveryRequest(value);
    const grant = pending;
    if (!grant?.recovery || grant.recovery.proposal.recoveryReviewId !== request.recoveryReviewId
      || grant.entry.id !== request.buildId) throw stale();
    if (request.action === 'progress-recovery-discard') {
      if (operation) throw busy();
      retire();
      return { discarded: true };
    }
    return execute(grant, request, signal => grant.recovery.apply(request, grant.review, signal));
  }

  async function transfer(value) {
    if (!available) throw unavailable();
    const request = capturePreviewTransferRequest(value);
    const grant = pending;
    if (!grant?.transfer || grant.review.reviewId !== request.progressReviewId || grant.entry.id !== request.buildId) throw stale();
    if (request.action === 'progress-discard') {
      // A closing view can revoke an in-flight read. Once an apply was
      // dispatched, discarding the view must not imply the write stopped.
      if (operation?.action === 'progress-import-apply') throw busy();
      retire();
      operation?.controller.abort();
      return { discarded: true };
    }
    if (request.action === 'progress-import-apply') {
      return execute(grant, request, signal => grant.transfer.apply(request, signal));
    }
    return execute(grant, request, signal => request.action === 'progress-import-review'
      ? grant.transfer.inspect(request, signal) : grant.transfer.exportSlot(signal), { keep: true });
  }

  // Publishing commands consume their approval even on a lost receipt.
  // Read commands can renew a still-current selection after they finish.
  async function execute(grant, request, invoke, { keep = false } = {}) {
    if (operation || !isIdle()) throw busy();
    if (!current(grant)) throw stale();
    const owner = { action: request.action, controller: new AbortController() };
    const { signal } = owner.controller;
    operation = owner;
    let retain = false;
    try {
      await artifacts.verify(grant.entry);
      if (!current(grant)) throw stale();
      await location(grant.configuration);
      if (!current(grant)) throw stale();
      const result = await invoke(signal);
      if (!keep) return result;
      if (!current(grant)) throw stale();
      retain = true;
      return result;
    } finally {
      if (operation === owner) operation = null;
      if (pending === grant) {
        if (retain) hold(grant);
        else retire();
      }
    }
  }

  return Object.freeze({ available, review: value => review(value).catch(previewError), claim,
    transfer: value => transfer(value).catch(previewError), observeTransfer,
    recover: value => recover(value).catch(previewError), observeRecovery, busy: () => Boolean(operation), invalidate });
}
