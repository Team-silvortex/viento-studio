// Run independently of the capture process. A retained build must restore
// using only the published files and the installed declaration validators.
import assert from 'node:assert/strict';
import { getStudioCoreMetadata } from '../../../engine/studio-core.mjs';
import { readFrozenProjectBuild } from '../../adapters/node-frozen-project.mjs';

const [directory, expected] = process.argv.slice(2);
assert.equal(getStudioCoreMetadata().ready, false);
await assert.rejects(readFrozenProjectBuild(directory, { backendId: 'other' }), { errorCode: 'runtime_backend_changed' });
assert.equal(getStudioCoreMetadata().ready, false);
const restored = await readFrozenProjectBuild(directory);
assert.equal(restored.build.snapshotId, expected);
assert.deepEqual(restored.plan, restored.snapshot.plan);
