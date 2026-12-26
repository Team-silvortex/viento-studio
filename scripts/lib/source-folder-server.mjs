import { createSourceControl } from './leselang-source-control.mjs';
import { createSourceFolderService } from './source-folder-service.mjs';
import { startWorkspaceServer, sourceGrants } from './source-server.mjs';

export async function startSourceFolderServer({ folder, desktop = false, token, readOnly = false } = {}) {
  const service = createSourceFolderService({ folder, readOnly });
  return startWorkspaceServer({
    service, lese: createSourceControl(service, sourceGrants(readOnly)),
    desktop, token, base: '/api/workspace/', frame: 'web/source-workspace/index.html',
    files: { 'source-workspace/folder.js': 'web/source-workspace/folder.js' },
  });
}
