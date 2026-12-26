#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { asPreviewError, previewCode } from '../engine/godot-project-preview.mjs';
import { createGodotPreviewService } from './lib/godot-preview-service.mjs';
import { startGodotPreviewServer } from './lib/godot-preview-server.mjs';
import { workspaceCommand, workspaceUsage, runWorkspaceCli } from './lib/source-cli.mjs';

const usage = 'Usage: npm run godot:preview -- --project /path/to/project.godot [--godot /path/to/Godot]'
  + workspaceUsage.replace('open|inspect|', 'open|inspect|run|')
  + '\nRun requires the reviewed snapshot. Only run trusted projects.';

const profile = {
  root: 'project', usage, options: { godot: { type: 'string' } },
  resolve: values => ({ executable: values.godot ? path.resolve(values.godot) : process.env.VIENTO_GODOT_BIN }),
  open: startGodotPreviewServer, create: createGodotPreviewService,
  async launch(host, base, summary, signal) {
    const { job: { jobId } } = host.run(base);
    const stop = () => host.cancel({ jobId });
    signal?.addEventListener('abort', stop, { once: true });
    try {
      const result = await host.wait(jobId);
      const { logs } = host.readOutput({ jobId, logAfter: 0, eventAfter: 0 });
      return { ...summary, job: result.job, logs };
    } finally { signal?.removeEventListener('abort', stop); }
  },
};

export async function previewCommand(argv, options) {
  try { return await workspaceCommand(profile, argv, options); }
  catch (error) { throw asPreviewError(error); }
}

if (import.meta.main ?? (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))) {
  runWorkspaceCli(previewCommand, options => startGodotPreviewServer({ ...options,
    project: process.env.VIENTO_GODOT_PROJECT, executable: process.env.VIENTO_GODOT_BIN })).catch(error => {
    console.error(JSON.stringify({ errorCode: previewCode(error.errorCode) || 'godot_request_invalid', usage }));
    process.exitCode = 1;
  });
}
