import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createDocumentService } from '../lib/doc-api-service.mjs';
import { gameProgressIdentity } from '../../engine/game-progress.mjs';
const profile = { format: 'viento-game-progress-profile', schemaVersion: 1,
  gameId: '10000000-0000-4000-8000-000000000001', assemblyId: '10000000-0000-4000-8000-000000000002',
  slotId: 'main', contentVersion: 1, keys: ['best_score'] };

test('ordinary document host grants no durable-progress observation by default', async t => {
  const service = createDocumentService({ projectBuildEnabled: false }); t.after(() => service.leselangControl.dispose());
  const catalog = await service.leselangControl.catalog({ scope: 'game-progress', identity: gameProgressIdentity(profile) });
  assert.equal(catalog.available, false); assert.equal(catalog.progress, null); assert.equal(catalog.operations.length, 4);
  assert.ok(catalog.control.operations.at(-1).unavailableReasons.includes('progress_recovery_unavailable'));
  assert.ok(catalog.control.operations.every(op => op.unavailableReasons.includes('progress_read_policy_denied')));
});

test('explicit document-host profile binds exactly one independent store and reads do not create player data', async t => {
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-progress-host-')); t.after(() => fs.rm(temporary, { recursive: true, force: true }));
  const dataRoot = path.join(temporary, 'player-data');
  const service = createDocumentService({ projectBuildEnabled: false, gameProgress: { profile, dataRoot } }); t.after(() => service.leselangControl.dispose());
  const identity = gameProgressIdentity(profile);
  const catalog = await service.leselangControl.catalog({ scope: 'game-progress', identity });
  assert.equal(catalog.control.operations.at(-1).name, 'studio.progress.recovery.review');
  assert.ok(!catalog.control.operations.at(-1).unavailableReasons.includes('progress_recovery_unavailable'));
  assert.equal(catalog.progress.status, 'missing'); assert.deepEqual(catalog.progress.identity, identity); assert.equal(catalog.progress.entries, undefined);
  await assert.rejects(fs.access(dataRoot), { code: 'ENOENT' });
  await assert.rejects(service.leselangControl.catalog({ scope: 'game-progress', identity: { ...identity, slotId: 'ungranted' } }), { errorCode: 'leselang_progress_forbidden' });
  await assert.rejects(fs.access(dataRoot), { code: 'ENOENT' });
});
