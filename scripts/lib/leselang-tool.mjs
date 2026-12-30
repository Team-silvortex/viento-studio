import fs from 'node:fs/promises';
import { constants } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { APP_ID } from './app-storage.mjs';

// Pin the matching SDK and registered host release separately from the worker protocol.
export { LESELANG_VERSION } from '../../engine/leselang-version.mjs';
export const LESELANG_SOURCE_REVISION = '18e6d83c0eacebb96969839f1cd5e781ce6d22a5';
export const LESELANG_PROTOCOL_VERSION = 4;
export const LESELANG_WORKER_NAME = `leselang-agent-worker${process.platform === 'win32' ? '.exe' : ''}`;

// Match the platform cache directory used by Tauri's app_cache_dir. Configuration
// and workspace selectors remain owned by app-storage.mjs.
export function leselangCacheRoot({ platform = process.platform, env = process.env, home = os.homedir() } = {}) {
  const paths = platform === 'win32' ? path.win32 : path.posix;
  const absolute = (value, fallback) => typeof value === 'string' && paths.isAbsolute(value) ? value : fallback;
  const base = platform === 'win32'
    ? absolute(env.LOCALAPPDATA, paths.join(home, 'AppData', 'Local'))
    : platform === 'darwin' ? paths.join(home, 'Library', 'Caches')
      : absolute(env.XDG_CACHE_HOME, paths.join(home, '.cache'));
  return paths.join(base, APP_ID);
}

export function leselangInstallRoot({ cacheRoot = leselangCacheRoot() } = {}) {
  if (typeof cacheRoot !== 'string' || !path.isAbsolute(cacheRoot)) throw new Error('LeseLang cache root must be an absolute path');
  return path.join(cacheRoot, 'toolchains', 'leselang', LESELANG_SOURCE_REVISION);
}

// Presence discovery never starts a process, downloads a tool or writes a cache.
// An explicit executable is trusted local configuration; its revision is unknown.
export async function getLeselangTool({ executable = process.env.VIENTO_LESELANG_WORKER, cacheRoot } = {}) {
  const protocolVersion = LESELANG_PROTOCOL_VERSION;
  let selected;
  try {
    if (executable !== undefined) {
      if (typeof executable !== 'string' || !path.isAbsolute(executable)) return { available: false, protocolVersion, reason: 'invalid_executable' };
      selected = executable;
    } else {
      selected = path.join(leselangInstallRoot({ cacheRoot }), LESELANG_WORKER_NAME);
    }
    const stat = await fs.stat(selected);
    if (!stat.isFile()) return { available: false, protocolVersion, reason: 'not_executable' };
    await fs.access(selected, constants.X_OK);
    return { available: true, executable: selected, protocolVersion,
      ...(executable === undefined ? { sourceRevision: LESELANG_SOURCE_REVISION } : {}) };
  } catch (error) {
    return { available: false, protocolVersion,
      reason: error.code === 'ENOENT' || error.code === 'ENOTDIR' ? 'not_installed'
        : error.code === 'EACCES' || error.code === 'EPERM' ? 'not_executable' : 'tool_unavailable' };
  }
}
