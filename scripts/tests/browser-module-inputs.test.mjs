import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { transactionHash } from '../lib/world-transaction-state.mjs';
import { browserSourceHashes } from './helpers/browser-module-inputs.mjs';
import { buildWorkflowInputs } from './helpers/build-workflow-inputs.mjs';
import { buildPanelFiles } from './helpers/build-panel-sources.mjs';
import { buildSnapshotFiles } from './helpers/build-snapshot-sources.mjs';

test('browser receipts follow extracted modules and still include selected non-module inputs once', async () => {
  const fixture = 'web/index.html';
  let reads = 0;
  const editor = await browserSourceHashes('editor', [fixture, fixture, 'web/modules/app-runtime.js'], data => {
    reads++;
    return transactionHash(data);
  });
  assert.equal(reads, Object.keys(editor).length);
  assert.deepEqual(Object.keys(editor), Object.keys(editor).sort());
  for (const file of [fixture, 'web/modules/app-scene-source-tools.js', 'web/modules/app-editor-source-tools.js',
    'web/modules/app-source-diagnostic.js', 'engine/editor-mode.mjs', 'engine/editor-control-context.mjs',
    'web/modules/app-request-labels.js', 'web/modules/app-scene-inspection.js', 'engine/scene-animation-usage.mjs']) {
    assert.equal(editor[file], transactionHash(await readFile(new URL('../../' + file, import.meta.url))), file);
  }
  for (const file of ['scripts/lib/doc-server-routes.mjs', 'scripts/lib/http-response.mjs',
    'scripts/lib/scene-inspection-http.mjs', 'scripts/lib/editor-inspection-host.mjs',
    'scripts/lib/studio-world-read-services.mjs', 'scripts/tests/helpers/editor-host-inputs.mjs']) {
    assert.equal(editor[file], transactionHash(await readFile(new URL('../../' + file, import.meta.url))), file);
  }
  assert.equal(Object.hasOwn(editor, 'scripts/lib/project-build-service.mjs'), false);
});

test('control and build receipts pin services as well as their visible panels', async () => {
  const control = await browserSourceHashes('control', [], transactionHash);
  for (const key of ['scripts/lib/leselang-service.mjs', 'engine/leselang-operations.mjs', 'engine/leselang-scopes.mjs']) {
    assert.ok(control[key], key);
  }
  const build = await buildWorkflowInputs(['web/index.html']);
  for (const [file, hash] of Object.entries(control)) assert.equal(build[file], hash, file);
  for (const key of [...buildPanelFiles, ...buildSnapshotFiles, 'engine/project-build-request.mjs', 'engine/project-build-reads.mjs',
    'engine/project-build-run.mjs', 'scripts/lib/project-build-documents.mjs', 'web/index.html']) {
    assert.ok(build[key], key);
  }
  assert.ok(Object.keys(build).every(name => !name.startsWith('node:')));
  await assert.rejects(browserSourceHashes('typo', [], transactionHash), /Unknown browser workflow/);
});
