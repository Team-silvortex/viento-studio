import fs from 'node:fs/promises';
import { constants } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { SOURCE_LIMITS, sourceError } from '../../engine/source-limits.mjs';
import { WORKSPACE_LIMITS } from '../../engine/source-contract.mjs';
import { checkFile, descriptor, digest, inode, lock, openDirectory, stamp } from './node-source-io.mjs';

export const pending = () => sourceError('workspace_recovery_required', 409);
const blocked = () => sourceError('workspace_recovery_conflict', 409);
const missing = () => sourceError('workspace_edit_expired', 409);
const stat = name => fs.lstat(name, { bigint: true });
const noFollow = constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK;
const version = entry => stamp(entry).split(':').slice(0, -1).join(':'); // a rename changes ctime
const maxJournalBytes = 256 * 1024;

// The index of pending saves is host-owned. Never interpret a manifest
// supplied by a project. File bodies stay in same-directory staging files.
function location(root, policy) {
  const home = process.env.XDG_STATE_HOME;
  const base = home && path.isAbsolute(home) ? home : path.join(os.homedir(), '.local/state');
  const folder = path.resolve(base, 'io.viento.studio', policy.journal);
  return { folder, name: path.join(folder, digest(root) + '.json') };
}
export async function requireSettled(root, policy) {
  const { name } = location(root, policy);
  try { await fs.lstat(name); }
  catch (error) {
    if (error.code === 'ENOENT') return;
    throw blocked();
  }
  throw pending();
}

async function openState(root, policy, create) {
  const { folder, name } = location(root, policy);
  if (folder === root || folder.startsWith(root + path.sep)) throw blocked();
  if (create) await fs.mkdir(folder, { recursive: true, mode: 0o700 });
  const directory = await openDirectory(folder);
  try {
    const state = await directory.stat();
    if (state.uid !== process.getuid() || state.mode & 0o077) throw blocked();
    return { directory, name: path.join(descriptor(directory), path.basename(name)) };
  } catch (error) { await directory.close(); throw error; }
}

export function journalEntry(row) {
  return { path: row.info.path, before: row.info.from, after: row.info.to,
    staged: row.staged.name, next: version(row.staged.ready),
    backup: row.backup.name, previous: version(row.backup.ready) };
}

export async function beginJournal(root, policy, owner, rows, edit) {
  const { directory, name } = await openState(root, policy, true);
  const temp = name + '.' + randomUUID();
  let written = false, published = false;
  try {
    const record = { version: 1, owner: inode(await owner.stat({ bigint: true })), edit, files: rows.map(journalEntry) };
    const bytes = Buffer.from(JSON.stringify(record));
    if (bytes.length > maxJournalBytes) throw blocked();
    const handle = await fs.open(temp, 'wx', 0o600);
    written = true;
    try {
      await handle.writeFile(bytes);
      await handle.sync();
    } finally { await handle.close(); }
    // Use an exclusive publish. A competing owner must never lose a record.
    await fs.link(temp, name);
    published = true;
    await fs.unlink(temp);
    written = false;
    await directory.sync();
    return { directory, name, record };
  } catch (error) {
    if (written) await fs.unlink(temp).catch(() => {});
    await directory.close().catch(() => {});
    if (published) throw Object.assign(pending(), { ownsJournal: true });
    if (error.code === 'EEXIST') throw pending();
    throw error;
  }
}

// Once the journal is removed there is no longer any rollback intent.
export async function settleJournal({ directory, name }) {
  await fs.unlink(name);
  try { await directory.sync(); return null; }
  catch { return 'workspace_edit_durability'; }
}

async function verifyFile(name, expectedVersion, sha256) {
  const handle = await fs.open(name, noFollow);
  try {
    const entry = await handle.stat({ bigint: true });
    checkFile(entry);
    if (entry.size > BigInt(SOURCE_LIMITS.sourceBytes) || version(entry) !== expectedVersion
      || digest(await handle.readFile()) !== sha256 || stamp(await stat(name)) !== stamp(entry)) throw blocked();
  } finally { await handle.close(); }
}

async function inspectRow(directory, row) {
  const base = descriptor(directory);
  const destination = path.join(base, path.basename(row.path)), backup = path.join(base, row.backup);
  const current = version(await stat(destination));
  if (current === row.next) {
    await verifyFile(destination, row.next, row.after);
    await verifyFile(backup, row.previous, row.before);
    return { destination, backup, restore: true };
  }
  // A manual repair may have recreated the file. An owned regular file
  // containing exactly the original bytes needs no write, regardless of its
  // inode. A changed version is never replaced by recovery.
  await verifyFile(destination, current, row.before);
  return { destination, backup, restore: false };
}

export async function verifyPublished(root, directory, row) {
  if (await fs.realpath(descriptor(directory)) !== path.dirname(path.join(root, row.path))
    || !(await inspectRow(directory, row)).restore) throw blocked();
}

export async function rollbackRow(root, directory, row) {
  const parent = path.dirname(path.join(root, row.path));
  if (await fs.realpath(descriptor(directory)) !== parent) throw blocked();
  const { destination, backup, restore } = await inspectRow(directory, row);
  if (restore) await fs.rename(backup, destination);
  await directory.sync();
}

function validRow(row, policy) {
  return typeof row?.path === 'string' && row.path.split('/').every(part => part && !part.startsWith('.'))
    && !/[\x00-\x1f\\]/.test(row.path) && policy.readable(row.path, 0)
    && [row.staged, row.backup].every(name => /^\.viento-[a-f0-9-]{36}\.tmp$/.test(name))
    && [row.before, row.after].every(hash => /^[a-f0-9]{64}$/.test(hash));
}

async function readJournal(state, owner, policy) {
  const handle = await fs.open(state.name, noFollow);
  try {
    const meta = await handle.stat();
    if (!meta.isFile() || meta.size > maxJournalBytes || meta.uid !== process.getuid() || meta.mode & 0o077) throw blocked();
    const bytes = await handle.readFile(), record = JSON.parse(bytes);
    if (record.version !== 1 || record.owner !== inode(await owner.stat({ bigint: true }))
      || !Array.isArray(record.files) || record.files.length < 2 || record.files.length > WORKSPACE_LIMITS.files
      || !record.files.every(row => validRow(row, policy)) || new Set(record.files.map(row => row.path)).size !== record.files.length) throw blocked();
    return { files: record.files, digest: 'sha256:' + digest(bytes) };
  } finally { await handle.close(); }
}

// Recovery is an explicit, separately reviewed action. Preflight the entire
// set, then restore in reverse. A second interruption is safe to inspect again.
export async function recoverBatch(root, policy, signal, expected = null) {
  const owner = await openDirectory(root), pinned = [];
  let state;
  try {
    await lock(owner);
    state = await openState(root, policy, false);
    const record = await readJournal(state, owner, policy);
    if (expected !== null && record.digest !== expected) throw missing();
    const files = [];
    for (const row of record.files) {
      signal.throwIfAborted();
      try {
        const directory = await openDirectory(path.dirname(path.join(root, row.path)));
        pinned.push({ directory, row });
        const { restore } = await inspectRow(directory, row);
        files.push({ path: row.path, restore });
      } catch {
        if (expected !== null) throw blocked();
        files.push({ path: row.path, blocked: true, originalHash: row.before,
          backup: path.posix.join(path.posix.dirname(row.path), row.backup) });
      }
    }
    if (expected === null) return { digest: record.digest, files };
    signal.throwIfAborted();
    for (const { directory, row } of pinned.reverse()) await rollbackRow(root, directory, row);
    let warning = await settleJournal(state);
    for (const { directory, row } of pinned) {
      for (const [file, revision] of [[row.staged, row.next], [row.backup, row.previous]]) {
        const target = path.join(descriptor(directory), file);
        try {
          if (version(await stat(target)) === revision) await fs.unlink(target);
        } catch (error) { if (error.code !== 'ENOENT') warning = 'workspace_edit_cleanup'; }
      }
    }
    return { recovered: true, warning };
  } catch (error) {
    signal.throwIfAborted();
    if (error.errorCode === 'workspace_edit_busy' || error.errorCode === 'workspace_edit_expired') throw error;
    if (error.code === 'ENOENT' && !pinned.length) throw missing();
    throw blocked();
  } finally {
    for (const { directory } of pinned) await directory.close().catch(() => {});
    await state?.directory.close().catch(() => {});
    await owner.close().catch(() => {});
  }
}
