// Artifact I/O is shared by build capture, execution and delivery. These
// operations never open a workspace or initialize the Studio core.
import fs from 'node:fs/promises';
import { constants } from 'node:fs';
import { createHash } from 'node:crypto';

export const buildHash = bytes => createHash('sha256').update(bytes).digest('hex');
export const buildError = (code, message, details = {}) => Object.assign(new Error(message), { errorCode: code, ...details });

// Read a bounded regular file without following a final symlink or blocking on
// a FIFO. Resource contents are retained in memory until the snapshot is frozen.
export async function readBuildFile(file, limit, signal) {
  signal?.throwIfAborted();
  const handle = await fs.open(file, constants.O_RDONLY | (constants.O_NOFOLLOW || 0) | (constants.O_NONBLOCK || 0));
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > limit) throw buildError('build_input_limit', 'Build input is not a bounded regular file.');
    const buffer = Buffer.alloc(stat.size + 1);
    let offset = 0;
    while (offset < buffer.length) {
      signal?.throwIfAborted();
      const { bytesRead } = await handle.read(buffer, offset, buffer.length - offset, null);
      if (!bytesRead) break;
      offset += bytesRead;
    }
    const after = await handle.stat();
    if (offset !== stat.size || after.ctimeMs !== stat.ctimeMs || after.mtimeMs !== stat.mtimeMs) throw buildError('build_input_changed', 'Input changed during snapshot capture.');
    return buffer.subarray(0, offset);
  } finally { await handle.close(); }
}
