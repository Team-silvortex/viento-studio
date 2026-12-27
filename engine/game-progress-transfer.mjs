// One portable copy of a committed slot. The receiving store owns the next
// generation, journal, commit ID and filesystem. Never import those from a peer.
import { canonicalJson } from './canonical-json.mjs';
import { parseJsonSource } from './json-source.mjs';
import { copyProjectRuntimeData, freezeProjectRuntimeData as freeze, projectRuntimeExact as exact } from './project-runtime-contracts.mjs';
import { GAME_PROGRESS_LIMITS, gameProgressError, gameProgressIdentity, gameProgressSnapshot, digestGameProgressText,
  validateGameProgressProfile, validateGameProgressSnapshot } from './game-progress.mjs';

const format = 'viento-game-progress-transfer';
const encoder = new TextEncoder();
// Space for the full sorted key allowlist in addition to a maximum-size save.
export const GAME_PROGRESS_TRANSFER_BYTES = GAME_PROGRESS_LIMITS.fileBytes + 8192;

export function progressTransferFileName({ identity, transferRevision }) {
  return 'viento-' + identity.slotId + '-' + transferRevision.slice(7, 19) + '.viento-progress.json';
}
const invalid = () => gameProgressError('game_progress_transfer_invalid', 'Expected one complete, unchanged progress transfer.');
const copy = input => { try { return copyProjectRuntimeData(input); } catch { throw invalid(); } };
const equal = (a, b) => canonicalJson(a) === canonicalJson(b);
function sourceFor(input, selected) {
  const profile = validateGameProgressProfile(input), snapshot = validateGameProgressSnapshot(selected);
  if (!equal(gameProgressIdentity(profile), snapshot.identity) || snapshot.entries.some(row => !profile.keys.includes(row.key))) throw invalid();
  return { profile, snapshot };
}

export async function createGameProgressTransfer(input, { digest } = {}) {
  const request = copy(input);
  if (!exact(request, ['profile', 'snapshot'])) throw invalid();
  const { profile, snapshot } = sourceFor(request.profile, request.snapshot);
  if (snapshot.status !== 'ready') throw gameProgressError('game_progress_transfer_unavailable', 'Only a ready slot can be exported.', 409);
  const payload = { format, schemaVersion: 1, profile, sourceGeneration: snapshot.generation,
    sourceRevision: snapshot.revision, entries: snapshot.entries };
  const transfer = { ...payload, checksum: await digestGameProgressText(canonicalJson(payload), digest) };
  const text = canonicalJson(transfer) + '\n', bytes = encoder.encode(text).length;
  if (bytes > GAME_PROGRESS_TRANSFER_BYTES) throw invalid();
  const revision = await digestGameProgressText(text, digest);
  const summary = { format: 'viento-game-progress-export-summary', schemaVersion: 1, identity: snapshot.identity,
    sourceGeneration: snapshot.generation, sourceRevision: snapshot.revision, transferRevision: revision, bytes,
    keys: snapshot.entries.map(entry => entry.key) };
  return freeze({ transfer, text, summary });
}

async function captureTransfer(input, digest) {
  const file = copy(input);
  if (!exact(file, ['format', 'schemaVersion', 'profile', 'sourceGeneration', 'sourceRevision', 'entries', 'checksum'])
    || file.format !== format || file.schemaVersion !== 1) throw invalid();
  let snapshot;
  try {
    snapshot = gameProgressSnapshot(file.profile, 'ready', { revision: file.sourceRevision,
      generation: file.sourceGeneration, entries: file.entries });
  } catch { throw invalid(); }
  const result = await createGameProgressTransfer({ profile: file.profile, snapshot }, { digest });
  if (!equal(result.transfer, file)) throw invalid();
  return result;
}

export async function parseGameProgressTransfer(text, { digest } = {}) {
  if (typeof text !== 'string' || text.length > GAME_PROGRESS_TRANSFER_BYTES || encoder.encode(text).length > GAME_PROGRESS_TRANSFER_BYTES) throw invalid();
  const parsed = parseJsonSource(text);
  if (!parsed.ok) throw invalid();
  const result = await captureTransfer(parsed.value, digest);
  // Every review and recipient refers to the exact same file revision.
  if (result.text !== text) throw invalid();
  return result;
}

// A summary for CLI, native carriers and Lese. Player values stay on the host.
export async function planGameProgressImport(input, { digest } = {}) {
  const request = copy(input);
  if (!exact(request, ['profile', 'snapshot', 'transfer'])) throw invalid();
  const { profile, snapshot } = sourceFor(request.profile, request.snapshot);
  const { transfer, summary } = await captureTransfer(request.transfer, digest);
  if (['gameId', 'assemblyId', 'slotId'].some(key => profile[key] !== transfer.profile[key])) {
    throw gameProgressError('game_progress_transfer_foreign', 'Choose the original game, assembly and slot.', 409);
  }
  if (!equal(profile, transfer.profile)) {
    throw gameProgressError('game_progress_transfer_incompatible', 'Check the content version and complete selected key list.', 409);
  }
  const changes = { added: [], changed: [], removed: [], unchanged: [] };
  let action = 'blocked', reason = snapshot.status;
  if (['missing', 'ready'].includes(snapshot.status)) {
    const from = new Map(snapshot.entries.map(({ key, value }) => [key, value]));
    const to = new Map(transfer.entries.map(({ key, value }) => [key, value]));
    for (const key of profile.keys) {
      if (!to.has(key)) { if (from.has(key)) changes.removed.push(key); }
      else if (!from.has(key)) changes.added.push(key);
      else changes[to.get(key) === from.get(key) ? 'unchanged' : 'changed'].push(key);
    }
    if (snapshot.status === 'missing') action = 'create';
    else if (!changes.added.length && !changes.changed.length && !changes.removed.length) action = 'unchanged';
    else if (snapshot.generation === GAME_PROGRESS_LIMITS.generation) reason = 'generation_limit';
    else action = 'replace';
  }
  return freeze({ format: 'viento-game-progress-import-plan', schemaVersion: 1, identity: snapshot.identity,
    sourceGeneration: transfer.sourceGeneration, sourceRevision: transfer.sourceRevision,
    transferRevision: summary.transferRevision, targetStatus: snapshot.status, targetRevision: snapshot.revision,
    targetGeneration: snapshot.generation, action, reason: action === 'blocked' ? reason : null, changes });
}
