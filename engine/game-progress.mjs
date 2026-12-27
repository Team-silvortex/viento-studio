// Portable durable progress data. Session visits, ledgers, author World,
// filesystem paths and runtime callbacks deliberately do not enter this model.
import { canonicalJson } from './canonical-json.mjs';
import { parseJsonSource } from './json-source.mjs';
import { copyProjectRuntimeData, freezeProjectRuntimeData, projectRuntimeExact as exact, projectRuntimeUuid as uuid } from './project-runtime-contracts.mjs';
import { projectSharedStateKey, projectSharedStateScalar } from './project-shared-state.mjs';

export const GAME_PROGRESS_LIMITS = Object.freeze({ fileBytes: 65536, keys: 32, bytes: 16384, generation: 1000000000 });
const encoder = new TextEncoder();
const statuses = ['missing', 'ready', 'corrupt', 'foreign', 'incompatible', 'interrupted', 'busy'];
const revisionValid = value => typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value);
const generationValid = value => Number.isSafeInteger(value) && value >= 1 && value <= GAME_PROGRESS_LIMITS.generation;
const slotValid = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,31}$/.test(value);
const versionValid = value => Number.isSafeInteger(value) && value >= 1 && value <= 1000000000;
export { slotValid as gameProgressSlotValid, versionValid as gameProgressVersionValid };
export const gameProgressError = (code, message, statusCode = 422) => Object.assign(new TypeError(message), { errorCode: code, statusCode });
const invalid = () => gameProgressError('game_progress_invalid', 'Expected bounded, unambiguous game-progress data.');
const copy = value => { try { return copyProjectRuntimeData(value); } catch { throw invalid(); } };
const freeze = freezeProjectRuntimeData;

export function validateGameProgressIdentity(input) {
  const identity = copy(input);
  if (!exact(identity, ['gameId', 'assemblyId', 'slotId', 'contentVersion']) || !uuid(identity.gameId) || !uuid(identity.assemblyId)
    || !slotValid(identity.slotId) || !versionValid(identity.contentVersion)) throw invalid();
  return freeze(identity);
}
export function gameProgressIdentity(input) {
  const profile = validateGameProgressProfile(input);
  return freeze(Object.fromEntries(['gameId', 'assemblyId', 'slotId', 'contentVersion'].map(key => [key, profile[key]])));
}
export function validateGameProgressProfile(input) {
  const profile = copy(input);
  if (!exact(profile, ['format', 'schemaVersion', 'gameId', 'assemblyId', 'slotId', 'contentVersion', 'keys'])
    || profile.format !== 'viento-game-progress-profile' || profile.schemaVersion !== 1) throw invalid();
  validateGameProgressIdentity(Object.fromEntries(['gameId', 'assemblyId', 'slotId', 'contentVersion'].map(key => [key, profile[key]])));
  if (!Array.isArray(profile.keys) || profile.keys.length < 1 || profile.keys.length > GAME_PROGRESS_LIMITS.keys
    || profile.keys.some((key, index) => !projectSharedStateKey(key) || index > 0 && profile.keys[index - 1] >= key)) throw invalid();
  return freeze(profile);
}
function entriesValid(input, keys = null) {
  const entries = copy(input); let bytes = 0;
  if (!Array.isArray(entries) || entries.length > GAME_PROGRESS_LIMITS.keys) throw invalid();
  for (const [index, entry] of entries.entries()) {
    if (!exact(entry, ['key', 'value']) || !projectSharedStateKey(entry.key)
      || index > 0 && entries[index - 1].key >= entry.key || keys && !keys.includes(entry.key)) throw invalid();
    let scalar; try { scalar = projectSharedStateScalar(entry.value); } catch { throw invalid(); }
    entry.value = scalar.value; bytes += entry.key.length + scalar.bytes;
  }
  if (bytes > GAME_PROGRESS_LIMITS.bytes) throw invalid();
  return entries;
}
export async function digestGameProgressText(text, digest) {
  if (typeof digest !== 'function') throw gameProgressError('game_progress_digest_invalid', 'A trusted SHA-256 digest port is required.');
  const result = await digest(text), revision = typeof result === 'string' && /^[a-f0-9]{64}$/.test(result) ? `sha256:${result}` : result;
  if (!revisionValid(revision)) throw gameProgressError('game_progress_digest_invalid', 'The trusted digest port returned an invalid fingerprint.');
  return revision;
}
function payloadOf(record) {
  return Object.fromEntries(['format', 'schemaVersion', 'identity', 'commitId', 'generation', 'entries'].map(key => [key, record[key]]));
}
export async function createGameProgressRecord(input, { digest } = {}) {
  const request = copy(input);
  if (!exact(request, ['profile', 'commitId', 'generation', 'entries'])) throw invalid();
  const { commitId, generation, entries: values } = request, profile = validateGameProgressProfile(request.profile);
  if (!uuid(commitId) || !generationValid(generation)) throw invalid();
  const payload = { format: 'viento-game-progress', schemaVersion: 1, identity: gameProgressIdentity(profile), commitId, generation,
    entries: entriesValid(values, profile.keys) };
  const record = { ...payload, checksum: await digestGameProgressText(canonicalJson(payload), digest) };
  const text = canonicalJson(record) + '\n';
  if (encoder.encode(text).length > GAME_PROGRESS_LIMITS.fileBytes) throw invalid();
  return freeze({ text, record, revision: await digestGameProgressText(text, digest) });
}
const messages = Object.freeze({ missing: 'No saved progress exists for this slot.', corrupt: 'Saved progress is malformed or its checksum does not match.',
  foreign: 'Saved progress belongs to another game, assembly or slot.', incompatible: 'Saved progress uses an unsupported schema, content version or key selection.',
  interrupted: 'An interrupted progress operation requires explicit inspection.', busy: 'Another or unconfirmed progress owner holds this slot.' });
export function gameProgressSnapshot(input, status, { revision = null, generation = null, entries = [] } = {}) {
  return validateGameProgressSnapshot({ format: 'viento-game-progress-snapshot', schemaVersion: 1, identity: gameProgressIdentity(input),
    status, revision, generation, entries, diagnostics: status === 'ready' ? [] : [{ code: `game_progress_${status}`, message: messages[status] }] });
}
export function validateGameProgressSnapshot(input) {
  const snapshot = copy(input);
  if (!exact(snapshot, ['format', 'schemaVersion', 'identity', 'status', 'revision', 'generation', 'entries', 'diagnostics'])
    || snapshot.format !== 'viento-game-progress-snapshot' || snapshot.schemaVersion !== 1 || !statuses.includes(snapshot.status)) throw invalid();
  snapshot.identity = validateGameProgressIdentity(snapshot.identity);
  if (snapshot.revision !== null && !revisionValid(snapshot.revision) || snapshot.generation !== null && !generationValid(snapshot.generation)) throw invalid();
  snapshot.entries = entriesValid(snapshot.entries);
  if (!Array.isArray(snapshot.diagnostics) || snapshot.diagnostics.length > 4 || snapshot.diagnostics.some(item => !exact(item, ['code', 'message'])
    || typeof item.code !== 'string' || !/^game_progress_[a-z_]+$/.test(item.code) || typeof item.message !== 'string' || !item.message || item.message.length > 256)) throw invalid();
  if (snapshot.status === 'ready') {
    if (snapshot.revision === null || snapshot.generation === null || snapshot.diagnostics.length) throw invalid();
  } else if (snapshot.entries.length || snapshot.generation !== null || snapshot.diagnostics.length < 1
    || snapshot.status === 'missing' && snapshot.revision !== null) throw invalid();
  return freeze(snapshot);
}
export async function inspectGameProgress(input, { digest } = {}) {
  const request = copy(input);
  if (!exact(request, ['profile', 'text'])) throw invalid();
  const { text } = request, profile = validateGameProgressProfile(request.profile);
  if (text === null) return gameProgressSnapshot(profile, 'missing');
  if (typeof text !== 'string') throw invalid();
  const revision = await digestGameProgressText(text, digest), failed = status => gameProgressSnapshot(profile, status, { revision });
  if (encoder.encode(text).length > GAME_PROGRESS_LIMITS.fileBytes) return failed('corrupt');
  const parsed = parseJsonSource(text);
  if (!parsed.ok) return failed('corrupt');
  try {
    const record = copy(parsed.value);
    if (record?.format === 'viento-game-progress' && Number.isSafeInteger(record.schemaVersion) && record.schemaVersion > 1) return failed('incompatible');
    if (!exact(record, ['format', 'schemaVersion', 'identity', 'commitId', 'generation', 'entries', 'checksum'])
      || record.format !== 'viento-game-progress' || record.schemaVersion !== 1 || !uuid(record.commitId)
      || !generationValid(record.generation) || !revisionValid(record.checksum)) return failed('corrupt');
    const identity = validateGameProgressIdentity(record.identity), expected = gameProgressIdentity(profile);
    // Validate integrity before attribution; tampered identity is corruption,
    // never a valid foreign save or compatibility decision.
    const entries = entriesValid(record.entries);
    if (record.checksum !== await digestGameProgressText(canonicalJson(payloadOf({ ...record, entries })), digest)) return failed('corrupt');
    if (['gameId', 'assemblyId', 'slotId'].some(key => identity[key] !== expected[key])) return failed('foreign');
    if (identity.contentVersion !== expected.contentVersion || entries.some(entry => !profile.keys.includes(entry.key))) return failed('incompatible');
    return gameProgressSnapshot(profile, 'ready', { revision, generation: record.generation, entries });
  } catch (error) {
    // Host digest failures are operation failures, not fabricated bad-file
    // outcomes; injected digests must provide valid fingerprints.
    if (!error?.errorCode || error.errorCode !== 'game_progress_invalid') throw error;
    return failed('corrupt');
  }
}
export async function proposeGameProgressSave(input, { digest } = {}) {
  const request = copy(input);
  if (!exact(request, ['profile', 'snapshot', 'entries', 'commitId'])) throw invalid();
  const { entries, commitId } = request, profile = validateGameProgressProfile(request.profile), snapshot = validateGameProgressSnapshot(request.snapshot);
  if (canonicalJson(gameProgressIdentity(profile)) !== canonicalJson(snapshot.identity)) throw invalid();
  if (!['missing', 'ready'].includes(snapshot.status)) throw gameProgressError('game_progress_blocked', 'Inspect the existing progress problem before saving.', 409);
  const next = await createGameProgressRecord({ profile, commitId, generation: (snapshot.generation || 0) + 1, entries }, { digest });
  return freeze({ format: 'viento-game-progress-save', schemaVersion: 1, profile, expectedRevision: snapshot.revision, next });
}
export async function validateGameProgressSaveProposal(input, { digest } = {}) {
  const proposal = copy(input);
  if (!exact(proposal, ['format', 'schemaVersion', 'profile', 'expectedRevision', 'next']) || proposal.format !== 'viento-game-progress-save'
    || proposal.schemaVersion !== 1 || proposal.expectedRevision !== null && !revisionValid(proposal.expectedRevision)
    || !exact(proposal.next, ['text', 'record', 'revision'])) throw invalid();
  const profile = validateGameProgressProfile(proposal.profile), record = proposal.next.record;
  const expected = await createGameProgressRecord({ profile, commitId: record?.commitId, generation: record?.generation, entries: record?.entries }, { digest });
  if (canonicalJson(expected) !== canonicalJson(proposal.next) || proposal.expectedRevision === null && record.generation !== 1
    || proposal.expectedRevision !== null && record.generation < 2) throw invalid();
  return freeze(proposal);
}
