import fs from 'node:fs/promises';
import { sourceError } from '../../engine/source-limits.mjs';
import { checkSourceText, changeRegion } from '../../engine/source-text.mjs';
import { captureDrafts } from '../../engine/source-contract.mjs';
import { inspectSourceIndex, readIndexedSource } from './node-source-index.mjs';
import {
  conflict, digest, identity, openDirectory, lock, pinTarget, stageFile, checkPinned, releaseTarget, editError,
} from './node-source-io.mjs';
import { beginJournal, pending, recoverBatch, requireSettled, rollbackRow, settleJournal, verifyPublished } from './node-source-journal.mjs';

// The session only sees these capabilities. Paths, journal names and write
// authority stay with the local store, never in request payloads.
export function createLocalSourceStore(root, policy) {
  const inspect = options => inspectSourceIndex(root, policy, options);
  return Object.freeze({
    writable: process.platform === 'linux',
    inspect,
    read: (file, signal) => readIndexedSource(root, file, signal),
    settled: () => requireSettled(root, policy),
    review: (project, edits, signal, single) => planBatch(root, inspect, policy, project, edits, signal, single),
    publish: (plan, signal) => publish(root, inspect, policy, plan, signal),
    recover: (signal, digest) => recoverBatch(root, policy, signal, digest),
  });
}

// Forecast the entire overlay, including adapter-defined metadata.
async function planBatch(root, inspect, policy, project, edits, signal, single = false) {
  const changes = captureDrafts(project, edits);
  const rows = [], replacements = [];
  for (const [index, content] of changes) {
    signal?.throwIfAborted();
    const file = project.files[index];
    const before = checkSourceText(await readIndexedSource(root, file, signal));
    if (before === content) throw sourceError('workspace_edit_unchanged', 409);
    const original = await identity(root, file);
    const bytes = Buffer.from(content);
    const { line, removed, added } = changeRegion(before, content);
    const info = Object.freeze({ path: file.path, index, from: file.sha256, to: digest(bytes),
      oldBytes: file.bytes, bytes: bytes.length, line, removed, added });
    rows.push({ info, before, original, bytes });
    replacements.push({ path: info.path, bytes, expected: info.from });
  }
  const next = await inspect({ signal, expected: project.snapshotId, replacements });
  for (const { info, original } of rows) {
    const target = next.files[info.index];
    if (target.path !== info.path || target.sha256 !== info.to || await identity(root, target) !== original) throw conflict();
  }
  const info = { snapshotId: project.snapshotId, nextSnapshotId: next.snapshotId, name: next.name,
    ...policy.reviewInfo?.(next),
    ...single ? rows[0].info : { files: rows.map(row => row.info) } };
  const digestId = 'sha256:' + digest(JSON.stringify([root, rows.map(row => row.original), info]));
  return { info: { ...info, digest: digestId }, rows, next };
}

// All windows share the same directory lock. The single-file commit point
// is rename. Multiple renames are recoverable, never presented as OS-atomic.
async function publish(root, inspect, policy, plan, signal) {
  const rows = [], batch = plan.rows.length > 1;
  let owner, journal, warning = null, keep = false, committed = false, published = 0;
  try {
    signal.throwIfAborted();
    owner = await openDirectory(root);
    await lock(owner);
    for (const edit of plan.rows) {
      signal.throwIfAborted();
      const row = await pinTarget(root, edit);
      rows.push(row);
      await stageFile(row, 'staged', row.bytes);
      if (batch) {
        await stageFile(row, 'backup', Buffer.from(row.before));
        await row.directory.sync();
      }
    }
    await inspect({ expected: plan.info.snapshotId, signal });
    for (const row of rows) await checkPinned(root, owner, row);
    signal.throwIfAborted();
    if (batch) journal = await beginJournal(root, policy, owner, rows, plan.info.digest);
    for (const row of rows) {
      if (batch) await checkPinned(root, owner, row);
      signal.throwIfAborted();
      await fs.rename(row.staged.target, row.destination);
      published++;
      if (batch) await row.directory.sync();
    }
    if (batch) {
      for (const [i, row] of rows.entries()) await verifyPublished(root, row.directory, journal.record.files[i]);
      signal.throwIfAborted();
      warning = await settleJournal(journal);
    } else try { await rows[0].directory.sync(); } catch { warning = 'workspace_edit_durability'; }
    committed = true;
  } catch (error) {
    if (journal) {
      try {
        // Do not honour cancellation halfway through a rollback. A changed
        // destination is left alone and the trusted recovery record remains.
        for (let i = published - 1; i >= 0; i--) await rollbackRow(root, rows[i].directory, journal.record.files[i]);
        await settleJournal(journal);
      } catch { keep = true; throw pending(); }
    } else if (batch && error.errorCode === 'workspace_recovery_required' && published === 0 && error.ownsJournal) {
      keep = true;
    }
    signal.throwIfAborted();
    throw editError(error);
  } finally {
    await journal?.directory.close().catch(() => {});
    for (const row of rows) warning = await releaseTarget(row, keep) || warning;
    await owner?.close().catch(() => {});
    if (!committed && warning) throw sourceError(warning, 500);
  }
  return { warning };
}
