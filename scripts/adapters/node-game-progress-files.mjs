// Private, bounded local files shared by the slot store and explicit player transfer.
import fs from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { GAME_PROGRESS_LIMITS } from '../../engine/game-progress.mjs';

export const fail = (code, message = 'The independent game-progress store cannot complete this operation.') => Object.assign(new Error(message), { errorCode: code });
export function record(input, required, optional = []) {
  if (!input || ![Object.prototype, null].includes(Object.getPrototypeOf(input))) throw fail('game_progress_request_invalid');
  const descriptors = Object.getOwnPropertyDescriptors(input), keys = Reflect.ownKeys(descriptors);
  if (required.some(key => !Object.hasOwn(descriptors, key)) || keys.some(key => typeof key !== 'string' || ![...required, ...optional].includes(key)
    || !descriptors[key].enumerable || !('value' in descriptors[key]))) throw fail('game_progress_request_invalid');
  return Object.fromEntries(keys.map(key => [key, descriptors[key].value]));
}
export const signalValue = value => { if (value !== undefined && !(value instanceof AbortSignal)) throw fail('game_progress_request_invalid'); return value; };
export const aborted = signal => { if (signal?.aborted) throw fail('game_progress_cancelled', 'The progress operation was cancelled before publication.'); };
export const stamp = stat => [stat.dev, stat.ino, stat.birthtimeNs, stat.ctimeNs, stat.mtimeNs, stat.size, stat.nlink].join(':');
export const physical = stat => ({ dev: stat.dev.toString(), ino: stat.ino.toString(), birth: stat.birthtimeNs.toString() });
export const same = (a, b) => a.dev === b.dev && a.ino === b.ino && a.birth === b.birth;
export async function syncDirectory(directory) {
  const handle = await fs.open(directory, constants.O_RDONLY | (constants.O_NOFOLLOW || 0));
  try { await handle.sync(); } finally { await handle.close(); }
}
export async function ancestors(directory, { create = false } = {}) {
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
export async function regularBytes(file, { missing = true, limit = GAME_PROGRESS_LIMITS.fileBytes } = {}) {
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
    return { bytes: bytes.subarray(0, offset), physical: physical(before), stamp: stamp(before) };
  } finally { await handle.close(); }
}
