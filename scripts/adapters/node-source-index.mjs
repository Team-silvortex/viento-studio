import fs from 'node:fs/promises';
import { constants } from 'node:fs';
import { requireSettled } from './node-source-journal.mjs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { SOURCE_LIMITS as limits, sourceError } from '../../engine/source-limits.mjs';

const changed = () => sourceError('workspace_source_changed', 409);
const invalid = () => sourceError('workspace_source_invalid');
const compare = (a, b) => a.path < b.path ? -1 : a.path === b.path ? 0 : 1;
const digest = data => createHash('sha256').update(data).digest('hex');

export function sourceRoot(selected) {
  if (typeof selected !== 'string' || !path.isAbsolute(selected) || selected.includes('\0')) throw invalid();
  const root = path.resolve(selected);
  if (root === path.parse(root).root) throw invalid();
  return root;
}

function decode(data) {
  try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(data); }
  catch { throw sourceError('workspace_source_encoding'); }
}

async function checkRoot(root) {
  const stat = await fs.lstat(root);
  if (!stat.isDirectory() || stat.isSymbolicLink() || await fs.realpath(root) !== root) throw invalid();
}

// Read through an open regular file, never a link or a pipe. Keep only one
// chunk and any requested text in memory, even for large media.
async function readFile(root, relative, { signal, output, remaining = limits.bytes, text = false, header = 0, expected } = {}) {
  signal?.throwIfAborted();
  const file = path.join(root, relative);
  if (await fs.realpath(file) !== file) throw invalid();
  const input = await fs.open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await input.stat();
    if (!stat.isFile() || await fs.realpath('/proc/self/fd/' + input.fd) !== file) throw invalid();
    if (expected && stat.size !== expected.bytes) throw changed();
    if (stat.size > Math.min(remaining, limits.fileBytes) || text && stat.size > limits.sourceBytes) {
      throw sourceError('workspace_project_limit');
    }
    const hash = createHash('sha256'), sampleSize = text ? stat.size : Math.min(header, stat.size);
    const sample = Buffer.alloc(sampleSize), buffer = Buffer.allocUnsafe(Math.min(256 * 1024, stat.size + 1));
    const dest = output ? await fs.open(path.join(output, relative), 'wx', 0o600) : null;
    try {
      let position = 0;
      for (;;) {
        signal?.throwIfAborted();
        const { bytesRead } = await input.read(buffer, 0, buffer.length, null);
        if (!bytesRead) break;
        if (position + bytesRead > stat.size) throw changed();
        const chunk = buffer.subarray(0, bytesRead);
        hash.update(chunk);
        if (position < sampleSize) chunk.copy(sample, position);
        if (dest) await dest.writeFile(chunk);
        position += bytesRead;
      }
      if (position !== stat.size) throw changed();
    } finally { await dest?.close(); }
    const sha256 = hash.digest('hex');
    if (expected && sha256 !== expected.sha256) throw changed();
    return { bytes: stat.size, sha256, sample };
  } finally { await input.close(); }
}

async function scan(root, policy, { signal, output, expected, replacement, replacements }) {
  const changes = replacements ?? (replacement ? [replacement] : []);
  const overlay = new Map(changes.map(edit => [edit.path, edit]));
  if (overlay.size !== changes.length || changes.length && (output || !expected)) throw invalid();
  await checkRoot(root);
  await requireSettled(root, policy);
  const files = [], directories = [], metadata = policy.metadata(root);
  let bytes = 0, entries = 0;
  async function walk(prefix, depth) {
    if (depth > limits.depth) throw sourceError('workspace_project_limit');
    const directory = path.resolve(root, prefix);
    if (await fs.realpath(directory) !== directory) throw invalid();
    if (policy.includeDirectory && !await policy.includeDirectory(directory, prefix)) return;
    const items = await fs.opendir(directory);
    for await (const item of items) {
      signal?.throwIfAborted();
      if (++entries > limits.entries) throw sourceError('workspace_project_limit');
      const relative = prefix + item.name;
      if (policy.skip(item.name, item.isDirectory(), relative)) continue;
      if (/[\0-\x1f\\\x7f\ufffd]/.test(relative) || Buffer.byteLength(relative) > limits.pathBytes) throw invalid();
      if (item.isDirectory()) {
        directories.push(relative);
        if (output) await fs.mkdir(path.join(output, relative), { mode: 0o700 });
        await walk(relative + '/', depth + 1);
        continue;
      }
      if (!item.isFile()) throw invalid();
      if (files.length >= limits.files) throw sourceError('workspace_project_limit');
      const { text = false, header = 0 } = metadata.sample?.(relative) ?? {};
      const { bytes: size, sha256, sample } = await readFile(root, relative, {
        signal, output, remaining: limits.bytes - bytes, text, header,
      });
      // The adapter sees proposed metadata while the old rows still identify
      // the snapshot that must authorize this set of changes.
      if (text || header) {
        const data = overlay.get(relative)?.bytes ?? sample;
        metadata.observe(relative, text ? decode(data) : data.subarray(0, header).toString('utf8'));
      }
      bytes += size;
      files.push({ path: relative, bytes: size, sha256, kind: policy.kind(relative), readable: policy.readable(relative, size) });
    }
  }
  await walk('', 0);
  await requireSettled(root, policy);
  signal?.throwIfAborted();
  files.sort(compare);
  directories.sort();
  const revision = () => 'sha256:' + digest(JSON.stringify([
    directories, files.map(f => [f.path, f.bytes, f.sha256]),
  ]));
  let snapshotId = revision();
  if (expected && snapshotId !== expected) throw changed();
  if (changes.length) {
    const byPath = new Map(files.map(file => [file.path, file]));
    for (const edit of changes) {
      const target = byPath.get(edit.path);
      if (!target?.readable || target.sha256 !== edit.expected) throw changed();
      bytes += edit.bytes.length - target.bytes;
      if (edit.bytes.length > limits.sourceBytes) throw sourceError('workspace_project_limit');
      target.bytes = edit.bytes.length;
      target.sha256 = digest(edit.bytes);
    }
    if (bytes > limits.bytes) throw sourceError('workspace_project_limit');
    snapshotId = revision();
  }
  return { ...metadata.describe(files), snapshotId, files, bytes };
}

export async function inspectSourceIndex(root, policy, options = {}) {
  try { return await scan(root, policy, options); }
  catch (error) {
    options.signal?.throwIfAborted();
    if (error.errorCode) throw error;
    if (['ENOSPC', 'EDQUOT', 'EROFS'].includes(error.code)) throw sourceError('workspace_temporary_unavailable');
    throw options.expected ? changed() : invalid();
  }
}

// The host resolves a reviewed index. No public operation takes a local path.
export async function readIndexedSource(root, file, signal) {
  if (!file?.readable) throw sourceError('workspace_source_unavailable', 404);
  try {
    const { sample } = await readFile(root, file.path, { signal, text: true, expected: file });
    return decode(sample);
  } catch (error) {
    signal?.throwIfAborted();
    throw error.errorCode === 'workspace_source_encoding' ? error : changed();
  }
}
