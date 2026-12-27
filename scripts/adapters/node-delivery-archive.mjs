// Checked streaming access shared by generated-source and executable delivery.
// Each format supplies its own limits and inventory validation. Verification
// streams file contents and never executes anything in the archive.
import fs from 'node:fs/promises';
import { constants, open as openFile, close as closeFile, fstat as statFile } from 'node:fs';
import { createHash } from 'node:crypto';
import { addAbortSignal } from 'node:stream';
import { promisify } from 'node:util';
import yauzl from 'yauzl';
import { portablePath, assertPortableFileTree } from '../lib/workspace.mjs';

const signature = stat => [stat.dev, stat.ino, stat.size, stat.mtimeMs, stat.ctimeMs].join(':');
const openFd = promisify(openFile), closeFd = promisify(closeFile), statFd = promisify(statFile);
// ZIP CRC is independent of the provenance SHA-256: ordinary extractors must
// accept the same bytes. Keep the incremental implementation usable on Node 18.
const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});
function crc32(bytes, previous = 0) {
  let crc = previous ^ 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

export async function readDeliveryArchive(file, { signal, fail, maxEntries, maxBytes, entryLimit }, verify) {
  signal?.throwIfAborted();
  let zip, fd;
  try {
    fd = await openFd(file, constants.O_RDONLY | (constants.O_NOFOLLOW || 0) | (constants.O_NONBLOCK || 0));
    const before = await statFd(fd);
    if (!before.isFile() || before.size > maxBytes + 1024 * 1024) fail();
    zip = await new Promise((resolve, reject) => yauzl.fromFd(fd, { lazyEntries: true, autoClose: false,
      strictFileNames: true, validateEntrySizes: true }, (error, value) => error ? reject(error) : resolve(value)));
    let zipFailure; zip.on('error', error => { zipFailure = error; });
    const entries = new Map(); let total = 0;
    for await (const entry of zip.eachEntry()) {
      signal?.throwIfAborted();
      const mode = (entry.externalFileAttributes >>> 16) & 0o170000;
      if (entries.size >= maxEntries || !portablePath(entry.fileName) || entries.has(entry.fileName)
        || mode && mode !== 0o100000 || entry.externalFileAttributes & 0x10 || entry.isEncrypted() || ![0, 8].includes(entry.compressionMethod)
        || entry.uncompressedSize > entryLimit(entry.fileName)) fail();
      total += entry.uncompressedSize;
      if (total > maxBytes) fail();
      entries.set(entry.fileName, entry);
    }
    assertPortableFileTree(entries.keys());
    const consume = async (entry, expected, collect = false) => {
      if (!entry) fail();
      const local = await zip.readLocalFileHeaderPromise(entry, { minimal: false });
      if (!entry.fileNameRaw.equals(Buffer.from(entry.fileName, 'utf8')) || !local.fileName.equals(entry.fileNameRaw)
        || local.compressionMethod !== entry.compressionMethod || local.generalPurposeBitFlag !== entry.generalPurposeBitFlag
        || yauzl.getFileNameLowLevel(local.generalPurposeBitFlag, local.fileName, yauzl.parseExtraFields(local.extraField), true) !== entry.fileName) fail();
      if (!(entry.generalPurposeBitFlag & 8) && (local.crc32 !== entry.crc32
        || local.compressedSize !== entry.compressedSize || local.uncompressedSize !== entry.uncompressedSize)) fail();
      const stream = await zip.openReadStreamPromise(entry), digest = createHash('sha256'), chunks = []; let size = 0, crc = 0;
      if (signal) addAbortSignal(signal, stream);
      try {
        for await (const chunk of stream) {
          signal?.throwIfAborted(); size += chunk.length;
          if (size > entry.uncompressedSize) fail();
          digest.update(chunk); crc = crc32(chunk, crc); if (collect) chunks.push(chunk);
        }
        const sha256 = digest.digest('hex');
        if (size !== entry.uncompressedSize || crc !== entry.crc32 || expected && (size !== expected.size || sha256 !== expected.sha256)) fail();
        return { size, sha256, ...(collect ? { bytes: Buffer.concat(chunks) } : {}) };
      } finally { stream.destroy(); }
    };
    const { bytes } = await consume(entries.get('manifest.json'), null, true);
    let manifest; try { manifest = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); } catch { fail(); }
    const value = await verify({ manifest, bytes, entries, before, consume });
    if (zipFailure || signature(await statFd(fd)) !== signature(before) || signature(await fs.lstat(file)) !== signature(before)) fail();
    signal?.throwIfAborted();
    return value;
  } catch {
    signal?.throwIfAborted();
    fail();
  } finally {
    if (zip) await new Promise(resolve => { zip.reader.once('close', resolve); zip.reader.once('error', resolve); zip.close(); });
    else if (fd !== undefined) await closeFd(fd);
  }
}
