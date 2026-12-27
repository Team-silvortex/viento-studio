import test from 'node:test';
import assert from 'node:assert/strict';
import { editorHostInputs } from './helpers/editor-host-inputs.mjs';
import { dependencies } from './helpers/module-boundaries.mjs';

test('HTTP receipts include every registered route and response helper once without starting a workspace', async () => {
  const root = 'scripts/lib/doc-server-routes.mjs';
  const selected = Object.freeze(['web/index.html', root, root]);
  const files = editorHostInputs(selected);
  assert.deepEqual(files.slice(0, 2), ['web/index.html', root]);
  assert.equal(files.length, new Set(files).size);
  for (const name of ['scene-inspection-http', 'scene-editor-http', 'project-build-http', 'world-http-routes',
    'leselang-http-routes', 'film-http-routes', 'http-route-table', 'http-json', 'http-response', 'http-files']) {
    assert.ok(files.includes('scripts/lib/' + name + '.mjs'), name);
  }
  for (const file of files.filter(f => f.startsWith('scripts/lib/'))) {
    for (const next of await dependencies(file)) if (next.startsWith('scripts/lib/')) assert.ok(files.includes(next), next);
  }
  assert.equal(files.includes('scripts/lib/doc-api-service.mjs'), false);
  assert.equal(files.includes('scripts/lib/paths.mjs'), false);
  assert.deepEqual(editorHostInputs(files), files);
});

test('workspace and file receipts follow their own moved implementations without broadening unrelated paths', () => {
  const host = editorHostInputs(['scripts/lib/doc-api-service.mjs']);
  for (const entry of ['editor-inspection-host', 'studio-world-read-services', 'world-snapshot-reader']) {
    assert.ok(host.includes('scripts/lib/' + entry + '.mjs'), entry);
  }
  assert.ok(host.includes('scripts/adapters/node-world-projection.mjs'));
  const file = editorHostInputs(['scripts/lib/doc-server.mjs']);
  for (const name of ['http-json', 'http-files', 'http-response']) assert.ok(file.includes('scripts/lib/' + name + '.mjs'));
  assert.equal(file.includes('scripts/lib/film-http-routes.mjs'), false);
  assert.deepEqual(editorHostInputs(['web/index.html']), ['web/index.html']);
});
