import fs from 'node:fs/promises';

export const buildPanelFiles = Object.freeze([
  'app-project-build', 'project-build-labels', 'app-project-progress', 'app-project-playtest',
  'app-project-scene-changes',
  'app-project-run-inputs', 'app-project-control', 'app-project-runtime-case', 'app-project-physics-replay',
].map(name => 'web/modules/' + name + '.js'));

// Keep the complete original translation surface under the same assertions
// when a view moves out of the build dialog.
export async function buildPanelSources() {
  const read = file => fs.readFile(new URL('../../../' + file, import.meta.url), 'utf8');
  return (await Promise.all(buildPanelFiles.map(read))).join('\n');
}
