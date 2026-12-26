#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSourceFolderService } from './lib/source-folder-service.mjs';
import { startSourceFolderServer } from './lib/source-folder-server.mjs';
import { workspaceCommand, workspaceUsage, runWorkspaceCli } from './lib/source-cli.mjs';

const usage = 'Usage: npm run source:open -- --folder /path/to/sources' + workspaceUsage;
const profile = { root: 'folder', usage, open: startSourceFolderServer, create: createSourceFolderService };
export const sourceCommand = (argv, options) => workspaceCommand(profile, argv, options);

if (import.meta.main ?? (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))) {
  runWorkspaceCli(sourceCommand, options => startSourceFolderServer({ ...options, folder: process.env.VIENTO_SOURCE_FOLDER }))
    .catch(error => {
      console.error(JSON.stringify({ errorCode: error.errorCode || 'workspace_request_invalid', usage }));
      process.exitCode = 1;
    });
}
