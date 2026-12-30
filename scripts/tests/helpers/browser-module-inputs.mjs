import { readFile } from 'node:fs/promises';
import { dependencies } from './module-boundaries.mjs';
import { editorHostInputs } from './editor-host-inputs.mjs';
import { buildPanelFiles } from './build-panel-sources.mjs';
import { buildSnapshotFiles } from './build-snapshot-sources.mjs';

// Pin each workflow's composition roots and their direct imports, including
// extracted adapters whose names no longer match the original file prefix.
// Callers still name additional assets, fixtures and deeper domain inputs.
const editor = [
  'web/modules/app-native-text.js', 'web/modules/app-editor-history.js',
  'web/modules/app-runtime.js', 'web/modules/app-scene-source-tools.js', 'web/modules/app-editor-source-tools.js',
  'web/modules/app-scene-inspection.js', 'web/modules/app-doc-service.js',
];
const control = [...editor, 'web/modules/app-leselang-control.js', 'engine/leselang-control.mjs', 'scripts/lib/leselang-service.mjs'];
const build = [...control, ...buildPanelFiles, ...buildSnapshotFiles, 'scripts/lib/project-build-service.mjs'];
const workflows = { editor, control, build };

export async function browserSourceHashes(workflow, selected, hash) {
  if (!Object.hasOwn(workflows, workflow)) throw Error('Unknown browser workflow: ' + workflow);
  const files = new Set(editorHostInputs([
    'scripts/lib/doc-api-service.mjs', 'scripts/lib/doc-server-routes.mjs',
    ...selected, 'scripts/tests/helpers/browser-module-inputs.mjs', 'scripts/tests/helpers/build-panel-sources.mjs',
    'scripts/tests/helpers/module-boundaries.mjs', 'scripts/tests/helpers/source-references.mjs',
  ]));
  for (const entry of workflows[workflow]) {
    files.add(entry);
    for (const file of await dependencies(entry)) {
      if (/^(engine|web|scripts)\//.test(file)) files.add(file);
    }
  }
  const digest = async file => [file, hash(await readFile(new URL('../../../' + file, import.meta.url)))];
  return Object.fromEntries(await Promise.all([...files].sort().map(digest)));
}
