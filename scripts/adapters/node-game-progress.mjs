// Host-owned durable progress. Never an author writer, build cache or runtime
// ledger. The portable contract has no paths; only this adapter selects them.
import fs from 'node:fs/promises';
import { constants, renameSync } from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { appStoragePaths } from '../lib/app-storage.mjs';
import { canonicalJson } from '../../engine/canonical-json.mjs';
import { copyProjectRuntimeData } from '../../engine/project-runtime-contracts.mjs';
import { validateGameProgressProfile, gameProgressIdentity, gameProgressSnapshot, inspectGameProgress,
  proposeGameProgressSave, validateGameProgressSaveProposal, GAME_PROGRESS_LIMITS } from '../../engine/game-progress.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');
const fail = (code, message = 'The independent game-progress store cannot complete this operation.') => Object.assign(new Error(message), { errorCode: code });
function record(input, required, optional = []) {
  if (!input || ![Object.prototype, null].includes(Object.getPrototypeOf(input))) throw fail('game_progress_request_invalid');
  const descriptors = Object.getOwnPropertyDescriptors(input), keys = Reflect.ownKeys(descriptors);
  if (required.some(key => !Object.hasOwn(descriptors, key)) || keys.some(key => typeof key !== 'string' || ![...required, ...optional].includes(key)
    || !descriptors[key].enumerable || !('value' in descriptors[key]))) throw fail('game_progress_request_invalid');
  return Object.fromEntries(keys.map(key => [key, descriptors[key].value]));
}
const signalValue = value => { if (value !== undefined && !(value instanceof AbortSignal)) throw fail('game_progress_request_invalid'); return value; };
const aborted = signal => { if (signal?.aborted) throw fail('game_progress_cancelled', 'The progress operation was cancelled before publication.'); };
const physical = stat => ({ dev: stat.dev.toString(), ino: stat.ino.toString() });
const same = (a, b) => a.dev === b.dev && a.ino === b.ino;
const tempName = name => /^\.progress-[a-f0-9-]{36}\.tmp$/.test(name);
async function syncDirectory(directory) {
  const handle = await fs.open(directory, constants.O_RDONLY | (constants.O_NOFOLLOW || 0));
  try { await handle.sync(); } finally { await handle.close(); }
}
async function ancestors(directory, { create = false } = {}) {
  const absolute = path.resolve(directory), prefix = path.parse(absolute).root;
  let current = prefix;
  for (const part of absolute.slice(prefix.length).split(path.sep).filter(Boolean)) {
    const parent = current; current = path.join(current, part); let stat;
    try { stat = await fs.lstat(current, { bigint: true }); }
    catch (cause) {
      if (cause.code !== 'ENOENT') throw cause;
      if (!create) return null;
      try { await fs.mkdir(current, { mode: 0o700 }); await syncDirectory(parent); }
      catch (error) { if (error.code !== 'EEXIST') throw error; }
      stat = await fs.lstat(current, { bigint: true });
    }
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw fail('game_progress_storage_changed');
  }
  if (await fs.realpath(absolute) !== absolute) throw fail('game_progress_storage_changed');
  return physical(await fs.lstat(absolute, { bigint: true }));
}
async function regularBytes(file, { missing = true, limit = GAME_PROGRESS_LIMITS.fileBytes } = {}) {
  let handle;
  try { handle = await fs.open(file, constants.O_RDONLY | (constants.O_NOFOLLOW || 0) | (constants.O_NONBLOCK || 0)); }
  catch (error) { if (missing && error.code === 'ENOENT') return null; throw error; }
  try {
    const before = await handle.stat({ bigint: true });
    if (!before.isFile() || before.nlink !== 1n) throw fail('game_progress_storage_changed');
    if (before.size > BigInt(limit)) throw fail('game_progress_file_limit');
    const bytes = Buffer.alloc(Number(before.size) + 1); let offset = 0;
    while (offset < bytes.length) { const part = await handle.read(bytes, offset, bytes.length - offset, null); if (!part.bytesRead) break; offset += part.bytesRead; }
    const after = await handle.stat({ bigint: true });
    if (offset !== Number(before.size) || !same(physical(before), physical(after)) || before.mtimeNs !== after.mtimeNs || before.ctimeNs !== after.ctimeNs || after.nlink !== 1n) throw fail('game_progress_storage_changed');
    return { bytes: bytes.subarray(0, offset), physical: physical(before) };
  } finally { await handle.close(); }
}

export function createGameProgressStore(options) {
  const input = record(options, ['profile'], ['dataRoot', 'digest', 'fault']);
  const profile = validateGameProgressProfile(input.profile), identity = gameProgressIdentity(profile);
  const dataRoot = input.dataRoot ?? appStoragePaths().dataRoot, digest = input.digest ?? sha, fault = input.fault ?? (() => {});
  if (typeof dataRoot !== 'string' || !path.isAbsolute(dataRoot) || path.resolve(dataRoot) !== dataRoot || typeof digest !== 'function' || typeof fault !== 'function') throw fail('game_progress_request_invalid');
  const namespace = path.join(dataRoot, 'game-progress', identity.gameId, identity.assemblyId, identity.slotId);
  const target = path.join(namespace, 'progress.json'), lock = path.join(namespace, '.progress.lock'), proposals = new WeakMap();
  let namespaceIdentity = null;
  async function assertNamespace(create = false) {
    const found = await ancestors(namespace, { create });
    if (namespaceIdentity && (!found || !same(found, namespaceIdentity))) throw fail('game_progress_storage_changed');
    if (found && !namespaceIdentity) namespaceIdentity = found;
    return found;
  }
  async function lockIdentity() {
    let stat;
    try { stat = await fs.lstat(lock, { bigint: true }); } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
    if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1n) throw fail('game_progress_storage_changed');
    return physical(stat);
  }
  async function hasPending() {
    const directory = await fs.opendir(namespace); let count = 0;
    for await (const entry of directory) {
      if (++count > 32 || tempName(entry.name)) return true;
    }
    return false;
  }
  async function inspectOwned({ signal, ownedLock = null, allowPending = false } = {}) {
    aborted(signal);
    if (!await assertNamespace()) return gameProgressSnapshot(profile, 'missing');
    const currentLock = await lockIdentity();
    if (currentLock && (!ownedLock || !same(currentLock, ownedLock.identity))) return gameProgressSnapshot(profile, 'busy');
    if (ownedLock && (!currentLock || !same(currentLock, ownedLock.identity))) throw fail('game_progress_storage_changed');
    if (!allowPending && await hasPending()) return gameProgressSnapshot(profile, 'interrupted');
    let found;
    try { found = await regularBytes(target); } catch (error) { if (error.errorCode !== 'game_progress_file_limit') throw error; return gameProgressSnapshot(profile, 'corrupt'); }
    await assertNamespace(); aborted(signal);
    const laterLock = await lockIdentity();
    if (ownedLock ? !laterLock || !same(laterLock, ownedLock.identity) : laterLock) {
      if (!ownedLock) return gameProgressSnapshot(profile, 'busy');
      throw fail('game_progress_storage_changed');
    }
    if (!found) return gameProgressSnapshot(profile, 'missing');
    let text;
    try { text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(found.bytes); }
    catch { return gameProgressSnapshot(profile, 'corrupt', { revision: 'sha256:' + sha(found.bytes) }); }
    const result = await inspectGameProgress({ profile, text }, { digest }); aborted(signal); await assertNamespace();
    return result;
  }
  async function read(options = {}) {
    const request = record(options, [], ['signal']);
    try { return await inspectOwned({ signal: signalValue(request.signal) }); }
    catch (error) { if (error.errorCode) throw error; throw fail('game_progress_storage_unavailable'); }
  }
  async function acquire(signal) {
    aborted(signal); await assertNamespace(true); const deadline = Date.now() + 2000;
    for (;;) {
      aborted(signal); await assertNamespace(); let handle;
      try { handle = await fs.open(lock, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | (constants.O_NOFOLLOW || 0), 0o600); }
      catch (error) {
        if (error.code !== 'EEXIST') throw error;
        await lockIdentity(); if (Date.now() >= deadline) throw fail('game_progress_busy', 'Another or unconfirmed progress owner holds this slot.');
        await delay(20); continue;
      }
      const owned = { handle, identity: physical(await handle.stat({ bigint: true })) };
      try { await handle.writeFile(JSON.stringify({ format: 'viento-game-progress-lock', schemaVersion: 1, owner: randomUUID() }) + '\n'); await handle.sync(); await syncDirectory(namespace); await assertNamespace(); return owned; }
      catch (error) { try { await release(owned); } catch { /* Never remove a replaced owner. */ } throw error; }
    }
  }
  async function release(owned) {
    try { await assertNamespace(); const found = await lockIdentity(); if (!found || !same(found, owned.identity)) throw fail('game_progress_storage_changed'); await fs.unlink(lock); await syncDirectory(namespace); }
    finally { await owned.handle.close(); }
  }
  async function reviewSave(options) {
    const input = record(options, ['expectedRevision', 'entries'], ['commitId', 'signal']);
    const request = copyProjectRuntimeData({ expectedRevision: input.expectedRevision, entries: input.entries, commitId: input.commitId ?? randomUUID() });
    if (request.expectedRevision !== null && (typeof request.expectedRevision !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(request.expectedRevision))) throw fail('game_progress_request_invalid');
    const signal = signalValue(input.signal), snapshot = await read({ signal });
    if (snapshot.revision !== request.expectedRevision) throw fail('game_progress_conflict', 'The saved progress revision changed; reread and review again.');
    const proposal = await proposeGameProgressSave({ profile, snapshot, entries: request.entries, commitId: request.commitId }, { digest });
    aborted(signal); proposals.set(proposal, { snapshot, consumed: false }); return proposal;
  }
  async function applySave(options) {
    const input = record(options, ['proposal'], ['signal']), signal = signalValue(input.signal), receipt = proposals.get(input.proposal);
    if (!receipt || receipt.consumed) throw fail('game_progress_proposal_invalid', 'Use a fresh proposal reviewed by this store; dispatched proposals are never replayed.');
    receipt.consumed = true; const proposal = await validateGameProgressSaveProposal(input.proposal, { digest });
    if (canonicalJson(proposal.profile) !== canonicalJson(profile)) throw fail('game_progress_proposal_invalid');
    let owned, temporary, temporaryIdentity, published = false, result, failure;
    const hook = async phase => { await fault(phase); };
    try {
      aborted(signal); owned = await acquire(signal); await hook('after-lock'); aborted(signal);
      const current = await inspectOwned({ signal, ownedLock: owned });
      if (!['missing', 'ready'].includes(current.status)) throw fail('game_progress_blocked');
      if (current.revision !== proposal.expectedRevision || proposal.next.record.generation !== (current.generation || 0) + 1) throw fail('game_progress_conflict', 'The saved progress revision changed; reread and review again.');
      const previous = await regularBytes(target);
      temporary = path.join(namespace, `.progress-${randomUUID()}.tmp`);
      const handle = await fs.open(temporary, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | (constants.O_NOFOLLOW || 0), 0o600);
      try { temporaryIdentity = physical(await handle.stat({ bigint: true })); await handle.writeFile(proposal.next.text, 'utf8'); await handle.sync(); }
      finally { await handle.close(); }
      await hook('after-temp-sync'); aborted(signal); await assertNamespace();
      const latest = await regularBytes(target), staged = await regularBytes(temporary);
      if (Boolean(previous) !== Boolean(latest) || previous && (!previous.bytes.equals(latest.bytes) || !same(previous.physical, latest.physical))
        || !staged || !same(staged.physical, temporaryIdentity) || !staged.bytes.equals(Buffer.from(proposal.next.text))) throw fail('game_progress_conflict');
      const currentLock = await lockIdentity(); if (!currentLock || !same(currentLock, owned.identity)) throw fail('game_progress_storage_changed');
      await hook('before-publish'); aborted(signal); await assertNamespace();
      // Recheck after the final await/injected fault. Trusted peers hold the
      // same slot lock; arbitrary external writers are rejected when observed.
      const finalPrevious = await regularBytes(target), finalStaged = await regularBytes(temporary);
      if (Boolean(previous) !== Boolean(finalPrevious) || previous && (!previous.bytes.equals(finalPrevious.bytes) || !same(previous.physical, finalPrevious.physical))
        || !finalStaged || !same(finalStaged.physical, temporaryIdentity) || !finalStaged.bytes.equals(Buffer.from(proposal.next.text))) throw fail('game_progress_conflict');
      if (!same(await lockIdentity() || {}, owned.identity)) throw fail('game_progress_storage_changed');
      // No await may separate the final cancellation check from publication.
      // renameSync is this host's commit linearization point: abort callbacks
      // cannot run between this check and the rename.
      aborted(signal); renameSync(temporary, target); temporary = null; published = true;
      await hook('after-publish'); await syncDirectory(namespace); await hook('after-directory-sync');
      const stored = await regularBytes(target); await assertNamespace();
      if (!stored || !same(stored.physical, temporaryIdentity) || !stored.bytes.equals(Buffer.from(proposal.next.text))) throw fail('game_progress_storage_changed');
      const snapshot = await inspectGameProgress({ profile, text: proposal.next.text }, { digest });
      await hook('before-receipt');
      if (signal?.aborted) throw fail('game_progress_apply_unknown');
      result = Object.freeze({ status: 'saved', outcome: 'saved', snapshot, commitId: proposal.next.record.commitId });
    } catch (error) { failure = error; }
    finally {
      if (temporary && temporaryIdentity) {
        try { await assertNamespace(); const found = await regularBytes(temporary); if (!found || !same(found.physical, temporaryIdentity)) throw fail('game_progress_storage_changed'); await fs.unlink(temporary); }
        catch (error) { failure ||= error; }
      }
      if (owned) { try { await release(owned); } catch (error) { failure ||= error; } }
    }
    if (published && signal?.aborted) failure ||= fail('game_progress_apply_unknown');
    if (failure) {
      if (published) return Object.freeze({ status: 'unknown', outcome: 'unknown', errorCode: 'game_progress_apply_unknown', diagnostics: [{ code: 'game_progress_apply_unknown', message: 'Publication may have completed. Reread and verify this slot; do not replay the proposal.' }], commitId: proposal.next.record.commitId });
      if (failure.errorCode) throw failure;
      throw fail('game_progress_storage_unavailable');
    }
    return result;
  }
  async function reviewRecovery(options = {}) {
    const snapshot = await read(options);
    return Object.freeze({ format: 'viento-game-progress-recovery-review', schemaVersion: 1, snapshot, recoverable: false,
      reason: ['busy', 'interrupted'].includes(snapshot.status) ? 'Unconfirmed locks or pending files have no provable ownership; automatic recovery is unavailable.' : 'No independently recoverable pending operation is recorded.' });
  }
  async function applyRecovery() { throw fail('game_progress_recovery_unavailable', 'No safe automatic recovery is available; unknown locks and pending files are preserved.'); }
  return Object.freeze({ read, reviewSave, applySave, reviewRecovery, applyRecovery });
}
