// Application inputs for the bundled editor. The source distribution, Node
// dependencies, license and the library's own UI have separate owners.
import fs from 'node:fs/promises';
import path from 'node:path';

const roots = ['engine', 'scripts', 'web', 'schemas'];
const scriptDirectories = new Set(['adapters', 'backends', 'lib', 'ops', 'standardize-docs', 'vendor']);
const scriptEntries = new Set([
  // Rust starts these three services.
  'desktop-server.mjs', 'source-folder.mjs', 'godot-preview.mjs',
  // Dynamic entry points and subprocesses for browsing and rebuilding.
  'doc-site-server.mjs', 'browse-server.mjs', 'standardize-docs.mjs',
  'build-static-doc-site.mjs', 'build-static-hero-skills.mjs',
  // Retain the author-facing command line tools.
  'workspace.mjs', 'world.mjs', 'project-build.mjs', 'game-progress.mjs',
  'scene-compose.mjs', 'scene3d.mjs', 'film-render.mjs', 'film-delivery.mjs',
  'leselang.mjs', 'validate-standard-docs.mjs', 'validate-data-template-alignment.mjs',
]);

// Accept repository-relative POSIX paths, including directories passed by cp.
// Adding a maintenance script at the repository level never ships it by default.
export function isRuntimeInput(relative) {
  const parts = relative.split('/');
  if (parts.some(part => !part || part.startsWith('.') || part === 'node_modules')) return false;
  const [root, child, backend, build] = parts;
  if (!roots.includes(root)) return false;
  if (root === 'web') return child !== 'data';
  if (root !== 'scripts' || !child) return true;
  if (child === 'backends' && backend === 'bevy-rust' && build === 'target') return false;
  return scriptDirectories.has(child) || (parts.length === 2 && scriptEntries.has(child));
}

export async function copyRuntimeInputs(root, stage) {
  for (const directory of roots) {
    await fs.cp(path.join(root, directory), path.join(stage, directory), {
      recursive: true,
      filter: source => isRuntimeInput(path.relative(root, source).split(path.sep).join('/')),
    });
  }
}


// Check membership against today's checkout as well as the bytes that were
// prepared. A new source module missing from both copies must still be visible.
export async function runtimeInputFiles(root) {
  const files = [];
  async function visit(folder) {
    for (const item of await fs.readdir(path.join(root, folder), { withFileTypes: true })) {
      const name = folder + '/' + item.name;
      if (!isRuntimeInput(name)) continue;
      if (item.isDirectory()) await visit(name);
      else if (item.isFile()) files.push(name);
      else throw Error('Expected a regular desktop input at ' + name);
    }
  }
  for (const directory of roots) await visit(directory);
  return files.sort();
}
