import { nodeLanguages } from '../adapters/node-languages.mjs';
import { folderSourceStore } from '../adapters/node-source-folder.mjs';
import { createSourceWorkspace } from './source-workspace.mjs';

// No launch port, job owner or runtime capability for a plain folder.
export function createSourceFolderService({ folder, readOnly = false }) {
  const { consumeReview, ...commands } = createSourceWorkspace({ store: folderSourceStore(folder), readOnly, languages: nodeLanguages() });
  return Object.freeze(commands);
}
