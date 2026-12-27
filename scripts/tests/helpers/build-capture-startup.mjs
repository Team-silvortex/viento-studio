// Exercise real ESM initialization in a fresh process without a test harness
// that may already have loaded the Studio core.
import assert from 'node:assert/strict';
import { getStudioCoreMetadata } from '../../../engine/studio-core.mjs';
import { createExecutionBackendRegistry, DEFAULT_EXECUTION_BACKEND } from '../../adapters/node-execution-backends.mjs';
import { captureBuildSnapshot, captureSceneDraftPreview, captureScenePreviewSnapshot } from '../../adapters/node-build-snapshot.mjs';
import { readWorldSnapshot } from '../../adapters/node-world-snapshot.mjs';

const root = process.argv[2], sceneId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
assert.equal(getStudioCoreMetadata().ready, false);
const registry = createExecutionBackendRegistry();
assert.equal(registry.resolve(DEFAULT_EXECUTION_BACKEND).descriptor.id, DEFAULT_EXECUTION_BACKEND);
const { projection } = await readWorldSnapshot(root);
assert.ok(projection.objects.some(object => object.id === sceneId));
await assert.rejects(captureBuildSnapshot(root, sceneId, { selection: {} }), { errorCode: 'build_request_invalid' });
await assert.rejects(captureSceneDraftPreview(root, sceneId, {}), { errorCode: 'scene_preview_request_invalid' });
assert.equal(getStudioCoreMetadata().ready, false);

const [saved, preview] = await Promise.all([
  captureBuildSnapshot(root, sceneId),
  captureScenePreviewSnapshot(root, sceneId),
]);
assert.equal(getStudioCoreMetadata().ready, true);
assert.match(saved.snapshotId, /^sha256:[0-9a-f]{64}$/);
assert.match(preview.snapshotId, /^sha256:[0-9a-f]{64}$/);
assert.equal((await captureBuildSnapshot(root, sceneId)).snapshotId, saved.snapshotId);
assert.deepEqual((await readWorldSnapshot(root)).projection, projection);
