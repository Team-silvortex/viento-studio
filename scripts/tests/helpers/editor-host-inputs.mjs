// Preserve the source trail when a host entry delegates to smaller modules.
// Only parse repository code. Never import the server or open a workspace.
import { dependencies } from './module-boundaries.mjs';

const router = 'scripts/lib/doc-server-routes.mjs';
const service = 'scripts/lib/doc-api-service.mjs';
const facade = 'scripts/lib/doc-server.mjs';
const helpers = [
  'scripts/tests/helpers/editor-host-inputs.mjs',
  'scripts/tests/helpers/module-boundaries.mjs',
  'scripts/tests/helpers/source-references.mjs',
];

// Follow every HTTP registration and response helper. Keep domain
// dependencies explicit in each workflow instead of pinning the whole app.
const routes = new Set([router]);
for (const file of routes) {
  for (const dependency of await dependencies(file)) {
    if (dependency.startsWith('scripts/lib/')) routes.add(dependency);
  }
}
const inspection = [
  'scripts/lib/editor-inspection-host.mjs', 'scripts/lib/studio-world-read-services.mjs',
  'scripts/lib/world-snapshot-reader.mjs', 'scripts/adapters/node-world-snapshot.mjs',
  'scripts/adapters/node-world-projection.mjs',
];

export function editorHostInputs(selected) {
  const files = new Set(selected);
  if (files.has(router) || files.has(service) || files.has(facade)) {
    for (const file of helpers) files.add(file);
  }
  if (files.has(router)) for (const file of routes) files.add(file);
  if (files.has(service)) for (const file of inspection) files.add(file);
  if (files.has(facade)) {
    for (const file of ['http-files', 'http-response', 'http-json']) files.add('scripts/lib/' + file + '.mjs');
  }
  return [...files];
}
