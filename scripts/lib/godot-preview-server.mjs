import { previewCode } from '../../engine/godot-project-preview.mjs';
import { createGodotPreviewService } from './godot-preview-service.mjs';
import { createTaskOutputControl } from './leselang-output-control.mjs';
import { startWorkspaceServer, sourceGrants } from './source-server.mjs';

export async function startGodotPreviewServer({ project, executable, desktop = false, token, windowMs, readOnly = desktop && !executable } = {}) {
  const service = createGodotPreviewService({ project, executable, windowMs, readOnly });
  return startWorkspaceServer({
    service, lese: createTaskOutputControl(service, sourceGrants(readOnly)), errorCode: previewCode,
    desktop, token, base: '/api/godot/', frame: 'web/godot-preview/index.html',
    files: {
      'godot-preview/app.js': 'web/godot-preview/app.js', 'godot-preview/problems.js': 'web/godot-preview/problems.js',
      'engine/godot-project-preview.mjs': 'engine/godot-project-preview.mjs',
    },
    commands: {
      run: { status: 202, handle: service.run }, cancel: { status: 200, handle: service.cancel },
      output: { status: 200, handle: service.readOutput },
    },
  });
}
