import fs from 'node:fs/promises';
import path from 'node:path';
import { resolveAssetRoot } from './workspace.mjs';

// A host-chosen temporary location and a CLI destination must both be outside
// the physical project and any separately bound asset store.
export async function filmOutputDirectory(root, candidate, invalid) {
  const directory = await fs.realpath(candidate);
  const store = resolveAssetRoot(root);
  for (const tree of [root, store]) {
    let physical;
    try { physical = await fs.realpath(tree); }
    catch (error) { if (tree === store && error.code === 'ENOENT') continue; throw error; }
    const relative = path.relative(physical, directory);
    if (!path.isAbsolute(relative) && relative !== '..' && !relative.startsWith('..' + path.sep)) throw invalid();
  }
  return directory;
}

// Keep the service's file alive only for the copy. Link on the destination
// device after the download succeeds, without replacing a concurrent file.
export async function publishFilmOutput(output, { prefix, fileName }, download, signal) {
  const stage = await fs.mkdtemp(path.join(path.dirname(output), prefix));
  const copy = path.join(stage, fileName);
  try {
    const report = await download(({ file }) => fs.copyFile(file, copy, fs.constants.COPYFILE_EXCL));
    signal?.throwIfAborted();
    await fs.link(copy, output);
    return report;
  } finally {
    await fs.rm(stage, { recursive: true, force: true });
  }
}
