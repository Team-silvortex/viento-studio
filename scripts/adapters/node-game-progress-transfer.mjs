// Caller-selected files live outside the slot tree. Review is data only.
// Rebuild every write from the receiving store and check its last observation.
import fs from 'node:fs/promises';
import path from 'node:path';
import { linkSync, lstatSync, realpathSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { appStoragePaths } from '../lib/app-storage.mjs';
import { canonicalJson } from '../../engine/canonical-json.mjs';
import { copyProjectRuntimeData, freezeProjectRuntimeData as freeze, projectRuntimeUuid } from '../../engine/project-runtime-contracts.mjs';
import { validateGameProgressProfile } from '../../engine/game-progress.mjs';
import { GAME_PROGRESS_TRANSFER_BYTES, createGameProgressTransfer, parseGameProgressTransfer,
  planGameProgressImport } from '../../engine/game-progress-transfer.mjs';
import { createGameProgressStore } from './node-game-progress.mjs';
import { record, signalValue, aborted, fail, same, physical, stamp, regularBytes, ancestors, syncDirectory } from './node-game-progress-files.mjs';

const digest = value => createHash('sha256').update(value).digest('hex');
const changed = () => fail('game_progress_transfer_changed', 'The transfer or destination changed. Review both again.');
const invalid = () => fail('game_progress_transfer_invalid', 'Choose a valid transfer and matching review outside the slot store.');
const conflict = () => fail('game_progress_conflict', 'The saved progress revision changed. Inspect the slot again.');
function detachedFile(file, dataRoot) {
  const namespace = path.join(dataRoot, 'game-progress');
  if (typeof file !== 'string' || !path.isAbsolute(file) || path.resolve(file) !== file || file === namespace
    || file.startsWith(namespace + path.sep) || file.includes('\0') || path.dirname(file) === file) throw invalid();
  return file;
}
function matches(file, observed) {
  try {
    const stat = lstatSync(file, { bigint: true });
    return stat.isFile() && stamp(stat) === observed && realpathSync.native(file) === file;
  } catch { return false; }
}

async function openTransfer(file, dataRoot, signal) {
  aborted(signal);
  try {
    if (!await ancestors(path.dirname(detachedFile(file, dataRoot)))) throw invalid();
    const stored = await regularBytes(file, { missing: false, limit: GAME_PROGRESS_TRANSFER_BYTES });
    const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(stored.bytes);
    const { transfer } = await parseGameProgressTransfer(text, { digest });
    const sourceGuard = () => matches(file, stored.stamp);
    aborted(signal);
    if (!sourceGuard()) throw changed();
    return { transfer, sourceGuard };
  } catch (error) {
    aborted(signal);
    if (error.errorCode) throw error;
    throw invalid();
  }
}

// The read-only control host receives a detached DTO, never a path or handle.
export function bindGameProgressTransfer({ file, dataRoot = appStoragePaths().dataRoot }) {
  detachedFile(file, dataRoot);
  return async ({ signal } = {}) => (await openTransfer(file, dataRoot, signalValue(signal))).transfer;
}

async function publish({ output, file, store, signal, fault }) {
  const directory = path.dirname(output), temporary = path.join(directory, '.viento-progress-' + randomUUID() + '.tmp');
  const bytes = Buffer.from(file.text);
  let owned, linked = false, failure;
  try {
    aborted(signal);
    const parent = await ancestors(directory);
    if (!parent) throw fail('game_progress_output_missing', 'Choose an existing folder for the new transfer.');
    const handle = await fs.open(temporary, 'wx', 0o600);
    try {
      owned = physical(await handle.stat({ bigint: true }));
      await handle.writeFile(bytes);
      await handle.sync();
    } finally { await handle.close(); }
    await fault('after-export-stage');
    aborted(signal);
    const staged = await regularBytes(temporary, { limit: GAME_PROGRESS_TRANSFER_BYTES });
    if (!staged || !same(staged.physical, owned) || !staged.bytes.equals(bytes)) throw changed();
    const current = await store.read({ signal });
    if (current.status !== 'ready' || current.revision !== file.summary.sourceRevision) throw conflict();
    if (!same(parent, await ancestors(directory)) || !matches(temporary, staged.stamp)) throw changed();
    // Publishing a new file must lose to an existing or competing destination.
    aborted(signal);
    linkSync(temporary, output);
    linked = true;
    await fault('after-export-publish');
  } catch (error) { failure = error; }
  finally {
    if (owned) {
      try {
        if (realpathSync.native(temporary) !== temporary || !same(physical(lstatSync(temporary, { bigint: true })), owned)) throw changed();
        await fs.unlink(temporary);
      } catch (error) { failure ||= error; }
    }
  }
  if (!linked) {
    if (failure?.errorCode) throw failure;
    if (failure?.code === 'EEXIST') throw fail('game_progress_output_exists', 'Choose a new transfer filename. Existing files are preserved.');
    throw fail('game_progress_export_failed', 'The transfer could not be published.');
  }
  try {
    await syncDirectory(directory);
    const found = await regularBytes(output, { limit: GAME_PROGRESS_TRANSFER_BYTES });
    if (failure || !found || !same(found.physical, owned) || !found.bytes.equals(bytes) || signal?.aborted) throw changed();
    return freeze({ outcome: 'exported', summary: file.summary });
  } catch {
    return freeze({ outcome: 'unknown', errorCode: 'game_progress_export_unknown', summary: file.summary,
      diagnostics: [{ code: 'game_progress_export_unknown', message: 'The transfer may exist. Verify its digest before retrying.' }] });
  }
}

// The editor provides bounded, immutable UTF-8 text. Only the CLI has a
// filesystem source and publication port. Both use the same import decision,
// destination check and commit path, including recovery after publication.
export function createGameProgressTransferHost(options) {
  return createTransferHost(options, false);
}

export function createGameProgressTextTransfer(options) {
  return createTransferHost(options, true);
}

function createTransferHost(options, fromText) {
  const sourceField = fromText ? 'text' : 'file';
  const input = record(options, ['profile'], ['dataRoot', 'fault']);
  const profile = validateGameProgressProfile(input.profile), dataRoot = input.dataRoot ?? appStoragePaths().dataRoot;
  const fault = input.fault ?? (() => {});
  const store = createGameProgressStore({ profile, dataRoot, fault });
  // Even two currently empty slots under different roots need distinct reviews.
  const destination = 'sha256:' + digest(canonicalJson({ dataRoot, profile }));
  async function exportSlot(options) {
    const { output, expectedRevision, signal } = record(options, fromText ? ['expectedRevision'] : ['output', 'expectedRevision'], ['signal']);
    signalValue(signal);
    if (!fromText) detachedFile(output, dataRoot);
    const snapshot = await store.read({ signal });
    if (snapshot.status === 'ready' && snapshot.revision !== expectedRevision) throw conflict();
    const file = await createGameProgressTransfer({ profile, snapshot }, { digest });
    if (fromText) {
      const current = await store.read({ signal });
      if (current.status !== 'ready' || current.revision !== expectedRevision) throw conflict();
      aborted(signal);
      return file;
    }
    return publish({ output, file, store, signal, fault });
  }
  async function prepare(file, signal, commitId) {
    aborted(signal);
    const { transfer, sourceGuard } = fromText ? await parseGameProgressTransfer(file, { digest })
      : await openTransfer(file, dataRoot, signal);
    const snapshot = await store.read({ signal });
    const plan = await planGameProgressImport({ profile, snapshot, transfer }, { digest });
    const write = ['create', 'replace'].includes(plan.action);
    if (write && commitId !== undefined && !projectRuntimeUuid(commitId)) throw changed();
    const proposal = write ? await store.reviewSave({ expectedRevision: snapshot.revision, entries: transfer.entries, commitId, signal }) : null;
    const review = freeze({ format: 'viento-game-progress-import-review', schemaVersion: 1, destination, plan,
      previous: snapshot.entries, incoming: transfer.entries, commitId: proposal?.next.record.commitId ?? null,
      nextRevision: proposal?.next.revision ?? null });
    aborted(signal);
    if (sourceGuard && !sourceGuard()) throw changed();
    return { review, proposal, sourceGuard, snapshot };
  }
  async function reviewImport(options) {
    const request = record(options, [sourceField], ['signal']);
    return (await prepare(request[sourceField], signalValue(request.signal))).review;
  }
  async function applyImport(options) {
    const request = record(options, [sourceField, 'review'], ['replaceRevision', 'signal']);
    const signal = signalValue(request.signal);
    let reviewed;
    try { reviewed = copyProjectRuntimeData(request.review); } catch { throw invalid(); }
    if (reviewed?.destination !== destination || !Object.hasOwn(reviewed, 'commitId')) throw changed();
    const { review, proposal, sourceGuard, snapshot } = await prepare(request[sourceField], signal, reviewed.commitId);
    if (canonicalJson(review) !== canonicalJson(reviewed)) throw changed();
    const { action, targetRevision, transferRevision } = review.plan;
    if (action === 'blocked') throw fail('game_progress_blocked', 'Resolve the protected destination before importing.');
    if (action === 'replace' && request.replaceRevision !== targetRevision) {
      throw fail('game_progress_replace_required', 'Confirm replacement with the exact reviewed target revision.');
    }
    if (action !== 'replace' && Object.hasOwn(request, 'replaceRevision')) throw invalid();
    if (action === 'unchanged') return freeze({ outcome: 'unchanged', transferRevision, snapshot });
    const result = await store.applySave({ proposal, signal, ...(sourceGuard ? { sourceGuard } : {}) });
    return freeze({ ...result, transferRevision });
  }
  return Object.freeze({ exportSlot, reviewImport, applyImport });
}
