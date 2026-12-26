import fs from 'node:fs/promises';
import path from 'node:path';
import { sourceError } from '../../engine/source-limits.mjs';
import { folderFileKind, readableFolderFile } from '../../engine/source-folder.mjs';
import { sourceRoot } from './node-source-index.mjs';
import { createLocalSourceStore } from './node-source-store.mjs';

const ignored = new Set(['build', 'dist', 'exports', 'node_modules', 'target', '__pycache__']);

// Opening an existing managed project via a different button must not
// silently bypass its own review rules. Nested projects are independent.
async function includeDirectory(directory, prefix) {
  for (const marker of ['workspace.json', '.viento', 'project.godot']) {
    try { await fs.lstat(path.join(directory, marker)); }
    catch (error) { if (error.code === 'ENOENT') continue; throw error; }
    if (prefix) return false;
    throw sourceError('workspace_managed_project');
  }
  return true;
}
const policy = Object.freeze({
  journal: 'source-edits', includeDirectory,
  skip: (name, directory) => name.startsWith('.') || (directory ? ignored.has(name) : !folderFileKind(name)),
  kind: folderFileKind, readable: readableFolderFile,
  metadata(root) {
    const name = path.basename(root).replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 160);
    return { describe: files => ({ name, readable: files.filter(file => file.readable).length }) };
  },
});

export const folderSourceStore = directory => createLocalSourceStore(sourceRoot(directory), policy);
