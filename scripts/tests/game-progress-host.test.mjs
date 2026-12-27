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
  assert.equal(catalog.available, false); assert.equal(catalog.progress, null); assert.equal(catalog.operations.length, 6);
  assert.ok(catalog.control.operations[3].unavailableReasons.includes('progress_recovery_unavailable'));
  assert.ok(catalog.control.operations.every(op => op.unavailableReasons.includes('progress_read_policy_denied')));
});

test('explicit document-host profile binds exactly one independent store and reads do not create player data', async t => {
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-progress-host-')); t.after(() => fs.rm(temporary, { recursive: true, force: true }));
  const dataRoot = path.join(temporary, 'player-data');
  const service = createDocumentService({ projectBuildEnabled: false, gameProgress: { profile, dataRoot } }); t.after(() => service.leselangControl.dispose());
  const identity = gameProgressIdentity(profile);
  const catalog = await service.leselangControl.catalog({ scope: 'game-progress', identity });
  assert.equal(catalog.control.operations[3].name, 'studio.progress.recovery.review');
  assert.ok(!catalog.control.operations[3].unavailableReasons.includes('progress_recovery_unavailable'));
  assert.ok(catalog.control.operations[4].unavailableReasons.includes('progress_not_ready'));
  assert.ok(catalog.control.operations[5].unavailableReasons.includes('progress_transfer_unavailable'));
  assert.equal(catalog.progress.status, 'missing'); assert.deepEqual(catalog.progress.identity, identity); assert.equal(catalog.progress.entries, undefined);
  await assert.rejects(fs.access(dataRoot), { code: 'ENOENT' });
  await assert.rejects(service.leselangControl.catalog({ scope: 'game-progress', identity: { ...identity, slotId: 'ungranted' } }), { errorCode: 'leselang_progress_forbidden' });
  await assert.rejects(fs.access(dataRoot), { code: 'ENOENT' });
});

test('an explicit document-host transfer grants only a matching plan to the real VM, disabling the file never affects ordinary reads',
  { skip: !process.env.VIENTO_LESELANG_TEST_WORKER && 'Set VIENTO_LESELANG_TEST_WORKER to exercise the real Rust worker.' }, async t => {
    const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-progress-document-host-'));
    const worker = process.env.VIENTO_LESELANG_WORKER;
    const dataRoot = path.join(temp, 'empty'), owner = path.join(temp, 'source');
    const transfer = path.join(temp, 'incoming.json'), gameProgress = { profile, dataRoot };
    const { createGameProgressStore } = await import('../adapters/node-game-progress.mjs');
    const { createGameProgressTransferHost } = await import('../adapters/node-game-progress-transfer.mjs');
    const store = createGameProgressStore({ dataRoot: owner, profile });
    const proposal = await store.reviewSave({ expectedRevision: null, entries: [{ key: 'best_score', value: 200 }] });
    await store.applySave({ proposal });
    const receipt = await createGameProgressTransferHost({ profile, dataRoot: owner }).exportSlot({ output: transfer, expectedRevision: proposal.next.revision });
    const allowed = createDocumentService({ projectBuildEnabled: false, gameProgress, gameProgressTransfer: transfer });
    const noFile = createDocumentService({ projectBuildEnabled: false, gameProgress });
    t.after(async () => {
      if (worker === undefined) delete process.env.VIENTO_LESELANG_WORKER;
      else process.env.VIENTO_LESELANG_WORKER = worker;
      allowed.leselangControl.dispose(); noFile.leselangControl.dispose();
      await fs.rm(temp, { recursive: true, force: true });
    });
    process.env.VIENTO_LESELANG_WORKER = process.env.VIENTO_LESELANG_TEST_WORKER;
    const scope = 'game-progress', identity = gameProgressIdentity(profile);
    const request = { scope, source: 'fn main(rev: string) = studio.progress.transfer.import_plan(transfer_revision: rev)',
      arguments: { rev: receipt.summary.transferRevision }, expectedIdentity: identity, expectedRevision: null };
    const catalog = await allowed.leselangControl.catalog({ scope, identity });
    assert.equal(catalog.control.operations.at(-1).available, true);
    assert.doesNotMatch(JSON.stringify(catalog), /incoming\.json|best_score/);
    const reply = await allowed.leselangControl.run(request);
    assert.equal(reply.status, 'verified'); assert.equal(reply.report.effects, 1);
    const plan = JSON.parse(reply.report.result.value);
    assert.equal(plan.action, 'create'); assert.deepEqual(plan.changes.added, ['best_score']);
    assert.doesNotMatch(reply.report.result.value, /200[},]|incoming\.json/);
    await assert.rejects(noFile.leselangControl.run(request), { errorCode: 'leselang_execution_failed' });
    const other = { ...identity, slotId: 'other' };
    await assert.rejects(allowed.leselangControl.run({ ...request, expectedIdentity: other }), { errorCode: 'leselang_progress_forbidden' });
    await fs.rename(transfer, transfer + '.moved');
    await assert.rejects(allowed.leselangControl.run(request), { errorCode: 'leselang_execution_failed' });
    const read = await allowed.leselangControl.run({ ...request, source: 'fn main() = studio.progress.summary()', arguments: {} });
    assert.equal(JSON.parse(read.report.result.value).status, 'missing');
    await assert.rejects(fs.access(dataRoot), { code: 'ENOENT' });
  });
