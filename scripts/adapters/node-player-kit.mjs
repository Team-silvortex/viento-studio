import fs from 'node:fs/promises';
import { constants } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { PLAYER_EXPORTER, PLAYER_KIT, PLAYER_TARGET } from '../../engine/standalone-player.mjs';

export const playerError = (code, message, statusCode = 422) => Object.assign(new Error(message), { errorCode: code, statusCode });
// Some Node builds expose EDQUOT as "Unknown system error -122" while
// retaining the numeric errno. Compare the platform's errno, never a path,
// localized message or hard-coded number.
export function playerStorageFailure(error) {
  if (error?.errorCode) return error;
  const matches = name => error?.code === name || (Number.isInteger(os.constants.errno[name])
    && error?.errno === -os.constants.errno[name]);
  if (matches('EDQUOT')) return playerError('player_storage_quota', 'The storage quota for this account is exhausted.', 507);
  if (matches('ENOSPC')) return playerError('player_storage_full', 'There is insufficient space to export the game.', 507);
  return error;
}

const changed = () => playerError('player_file_changed', 'A distribution input is missing or changed.', 409);
const signature = stat => [stat.dev,stat.ino,stat.ctimeMs,stat.mtimeMs,stat.size].join(':');

// Capture host configuration once. No editor, workspace or Lese argument can
// designate an exporter, a template, a font, a preset or an output directory.
export function playerKitPaths(env = process.env) {
  const base = path.join(env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache'), 'io.viento.studio', 'toolchains');
  const editor = env.VIENTO_PLAYER_GODOT_BIN || path.join(base, 'godot', '4.7.2-stable', PLAYER_TARGET, PLAYER_EXPORTER.path);
  const kit = env.VIENTO_PLAYER_KIT || path.join(base, 'players', 'godot-4.7.2-v1', PLAYER_TARGET);
  if (![editor, kit].every(p => path.isAbsolute(p) && p === path.resolve(p))) throw playerError('player_kit_invalid', 'Use absolute host toolchain paths.');
  return Object.freeze({ editor, kit });
}

// Copy against the open descriptor and a byte pin. A pathname replacement
// cannot substitute a different tool between a digest check and execution.
export async function inspectPlayerFile(file, { signal, limit, expected, copy, executable = false } = {}) {
  signal?.throwIfAborted();
  const reader = await fs.open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  let writer;
  try {
    const stat = await reader.stat();
    if (!stat.isFile() || stat.size < 1 || stat.size > limit || expected && expected.size !== stat.size) throw changed();
    if (copy) writer = await fs.open(copy, 'wx', executable ? 0o700 : 0o600);
    const hash = createHash('sha256'), buffer = Buffer.allocUnsafe(256 * 1024);
    let size = 0;
    while (size < stat.size) {
      signal?.throwIfAborted();
      const { bytesRead } = await reader.read(buffer, 0, Math.min(buffer.length, stat.size - size), null);
      if (!bytesRead) throw changed();
      const bytes = buffer.subarray(0, bytesRead);
      size += bytesRead; hash.update(bytes);
      if (writer) await writer.writeFile(bytes);
    }
    const sha256 = hash.digest('hex');
    if (expected && sha256 !== expected.sha256 || signature(stat) !== signature(await reader.stat())
      || signature(stat) !== signature(await fs.lstat(file))) throw changed();
    signal?.throwIfAborted();
    return { stat, size, sha256 };
  } finally {
    try { await writer?.close(); } finally { await reader.close(); }
  }
}

export async function stagePlayerKit({ paths, destination, editorCopy, sources, signal }) {
  if (process.platform !== 'linux' || process.arch !== 'x64') throw playerError('player_unsupported', 'A Linux x86_64 host is required.');
  const pins = [PLAYER_EXPORTER, ...PLAYER_KIT];
  for (const pin of pins) {
    const editor = pin === PLAYER_EXPORTER;
    const file = editor ? paths.editor : sources?.get(pin.path) || path.join(paths.kit, pin.path);
    const copy = editor ? editorCopy : destination && path.join(destination, pin.path);
    if (copy) await fs.mkdir(path.dirname(copy), { recursive: true, mode: 0o700 });
    try {
      await inspectPlayerFile(file, { signal, expected: pin, limit: pin.size, copy, executable: editor || pin === PLAYER_KIT[0] });
    } catch (error) {
      signal?.throwIfAborted();
      const storage = playerStorageFailure(error);
      if (storage !== error) throw storage;
      if (error.code === 'ENOENT') throw playerError('player_kit_missing', 'Prepare the pinned Linux player kit. Missing ' + pin.path + '.');
      throw playerError('player_kit_invalid', 'Linux player kit validation failed for ' + pin.path + '.');
    }
  }
}
