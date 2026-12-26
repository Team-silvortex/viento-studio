import fs from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createHash, randomUUID } from 'node:crypto';
import { sourceError } from '../../engine/source-limits.mjs';
export const conflict = () => sourceError('workspace_source_changed', 409);
export const denied = () => sourceError('workspace_edit_forbidden', 403);
export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
export const descriptor = handle => '/proc/self/fd/' + handle.fd;
export const stamp = stat => [stat.dev, stat.ino, stat.size, stat.mode, stat.uid, stat.gid, stat.mtimeNs, stat.ctimeNs].join(':');

export function checkFile(stat) {
  const mode = Number(stat.mode);
  if (!stat.isFile() || stat.nlink !== 1n || Number(stat.uid) !== process.getuid()
    || (mode & 0o7000) !== 0 || (mode & 0o200) === 0) throw denied();
}

export async function identity(root, file) {
  const name = path.join(root, file.path);
  const stat = await fs.lstat(name, { bigint: true }).catch(() => null);
  if (!stat || await fs.realpath(name).catch(() => null) !== name) throw conflict();
  checkFile(stat);
  return stamp(stat);
}

export async function openDirectory(directory) {
  const handle = await fs.open(directory, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
  if (await fs.realpath(descriptor(handle)).catch(() => null) === directory) return handle;
  await handle.close();
  throw conflict();
}

// The child takes a kernel lock on the inherited open file description.
// The parent retains that description until the rename and directory flush
// have settled. No lock files, project conversions or stale-PID cleanup.
export async function lock(root) {
  let result;
  try {
    const child = spawn('/usr/bin/flock', ['--nonblock', '3'], {
      cwd: '/', env: {}, stdio: ['ignore', 'ignore', 'ignore', root.fd],
    });
    [result] = await once(child, 'close');
  } catch { throw sourceError('workspace_lock_unavailable'); }
  if (result === 1) throw sourceError('workspace_edit_busy', 409);
  if (result !== 0) throw sourceError('workspace_lock_unavailable');
}

export const inode = stat => [stat.dev, stat.ino].join(':');

// Each original and temporary file stays pinned until the entire save has
// settled. Reopening a path for the final rename would lose that identity.
export async function pinTarget(root, row) {
  const parent = path.dirname(path.join(root, row.info.path));
  const directory = await openDirectory(parent);
  const destination = path.join(descriptor(directory), path.basename(row.info.path));
  let input;
  try {
    input = await fs.open(destination, constants.O_RDWR | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const stat = await input.stat({ bigint: true });
    checkFile(stat);
    if (stamp(stat) !== row.original || await fs.realpath(descriptor(input)) !== path.join(root, row.info.path)) throw conflict();
    return { ...row, directory, destination, input, parent, stat };
  } catch (error) {
    await input?.close().catch(() => {});
    await directory.close();
    throw error;
  }
}

export async function stageFile(row, key, bytes) {
  const name = '.viento-' + randomUUID() + '.tmp';
  const target = path.join(descriptor(row.directory), name);
  const file = await fs.open(target, 'wx+', 0o600);
  const temp = row[key] = { name, target, file };
  await file.writeFile(bytes);
  const mode = Number(row.stat.mode) & 0o777, gid = Number(row.stat.gid);
  if ((await file.stat()).gid !== gid) await file.chown(process.getuid(), gid);
  await file.chmod(mode);
  await file.sync();
  const ready = await file.stat({ bigint: true }), check = Buffer.alloc(bytes.length);
  if (ready.size !== BigInt(bytes.length) || ready.nlink !== 1n || Number(ready.uid) !== process.getuid()
    || Number(ready.gid) !== gid || (Number(ready.mode) & 0o7777) !== mode
    || (await file.read(check, 0, check.length, 0)).bytesRead !== check.length || !check.equals(bytes)) throw conflict();
  temp.ready = ready;
}

async function unchanged(file, target, expected) {
  if (stamp(await file.stat({ bigint: true })) !== expected
    || stamp(await fs.lstat(target, { bigint: true })) !== expected) throw conflict();
}

export async function checkPinned(root, owner, row) {
  if (await fs.realpath(descriptor(owner)) !== root || await fs.realpath(descriptor(row.directory)) !== row.parent) throw conflict();
  await unchanged(row.input, row.destination, row.original);
  for (const temp of [row.staged, row.backup]) if (temp) await unchanged(temp.file, temp.target, stamp(temp.ready));
}

export async function releaseTarget(row, keep) {
  let warning;
  for (const temp of [row.staged, row.backup]) {
    if (!temp) continue;
    if (!keep) {
      try {
        const own = await temp.file.stat({ bigint: true }), entry = await fs.lstat(temp.target, { bigint: true });
        if (inode(entry) === inode(own)) await fs.unlink(temp.target);
      } catch (error) { if (error.code !== 'ENOENT') warning = 'workspace_edit_cleanup'; }
    }
    await temp.file.close().catch(() => {});
  }
  for (const handle of [row.input, row.directory]) await handle.close().catch(() => {});
  return warning;
}

export function editError(error) {
  if (error.errorCode) return error;
  if (['ENOENT', 'ENOTDIR', 'ELOOP', 'ESTALE'].includes(error.code)) return conflict();
  if (['EACCES', 'EPERM', 'EROFS'].includes(error.code)) return denied();
  return sourceError('workspace_edit_failed', 500);
}
