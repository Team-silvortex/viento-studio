import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createGameProgressStore } from '../adapters/node-game-progress.mjs';
import { createProjectProgressPreview } from '../lib/project-progress-preview.mjs';
import { previewProgressVM } from './helpers/preview-progress-vm.mjs';
import { gameProgressIdentity } from '../../engine/game-progress.mjs';
import { interruptPreviewSave } from './helpers/interrupt-preview-save.mjs';
import { createPreviewRecoverySession } from '../lib/project-progress-recovery.mjs';
import { validatePreviewReview } from '../../engine/project-progress-preview.mjs';
import { capturePreviewRecoveryRequest, previewRecoveryRequest,
  validatePreviewRecoveryReceipt } from '../../engine/project-progress-recovery.mjs';
import { leselangRecoverySummary } from '../../engine/leselang-progress-control.mjs';

const id = n => '56780000-1000-4000-8000-' + String(n).padStart(12, '0');
const profile = { format: 'viento-game-progress-profile', schemaVersion: 1, gameId: id(1), assemblyId: id(2),
  slotId: 'recovery', contentVersion: 1, keys: ['note','stage'] };
const first = [{ key: 'stage', value: 2 }];
const next = [{ key: 'note', value: 'hidden🌠' }, { key: 'stage', value: 3 }];
const revision = 'sha256:' + 'a'.repeat(64);
const request = { action: 'progress-review', buildId: id(3), expectedSnapshotId: revision, profile };
const linux = process.platform === 'linux' && await fs.access('/usr/bin/flock', fs.constants.X_OK).then(() => true, () => false);
const worker = process.env.VIENTO_LESELANG_TEST_WORKER;
const native = linux && worker && path.isAbsolute(worker) && await fs.access(worker, fs.constants.X_OK).then(() => true, () => false);
const recoveryTest = (label, fn) => test(label, { skip: !linux, timeout: 30000 }, fn);
const vmTest = (label, fn) => test(label, { skip: !native, timeout: 30000 }, fn);
const stale = { errorCode: 'game_progress_review_stale' };
const changed = { errorCode: 'game_progress_recovery_changed', statusCode: 409 };

async function fixture(t, phase = 'after-temp-sync') {
  // The interrupted writer accepts only a real, disposable /tmp path.
  // Other suites may use a larger TMPDIR for media and build artifacts.
  const scratch = await fs.realpath(os.tmpdir());
  const parent = scratch.startsWith('/tmp/') ? scratch : '/tmp';
  const base = await fs.mkdtemp(path.join(parent, 'studio-recovery-'));
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const storage = { dataRoot: path.join(base, 'preview'), profile };
  const store = createGameProgressStore(storage);
  const initial = await store.applySave({ proposal: await store.reviewSave({ expectedRevision: null, entries: first }) });
  const decision = phase ? await interruptPreviewSave(storage, next, phase) : null;
  const entry = { id: id(3), sceneId: profile.assemblyId, targetKind: 'project', progressGameId: profile.gameId, snapshotId: revision };
  const state = { selected: entry, idle: true, verify: async () => {} };
  const session = createProjectProgressPreview({ enabled: true, root: path.join(base, 'author'), cacheRoot: path.join(base, 'cache'),
    previewRoot: storage.dataRoot, descriptor: { id: 'org.viento.godot4', capabilities: ['project.progress-port'] },
    artifacts: { runnable: () => entry, isSelected: value => state.selected === value, verify: () => state.verify() },
    isIdle: () => state.idle });
  t.after(() => session.invalidate());
  const directory = path.join(storage.dataRoot, 'game-progress', profile.gameId, profile.assemblyId, profile.slotId);
  const bytes = async () => Promise.all((await fs.readdir(directory)).sort().map(async file => {
    const target = path.join(directory, file);
    return { file, inode: (await fs.stat(target)).ino, bytes: await fs.readFile(target) };
  }));
  const select = () => session.review(request);
  const apply = (value, patch) => session.recover({ ...previewRecoveryRequest(value), ...patch });
  return { storage, store, initial: initial.snapshot, entry, decision, state, session, select, apply, bytes };
}

for (const phase of ['after-temp-sync', 'after-publish']) {
  recoveryTest('editor recovery ' + phase + ' verifies the store-owned transaction and preserves its exact bytes', async t => {
    const f = await fixture(t, phase), before = await f.bytes();
    const candidate = before.find(row => phase === 'after-temp-sync' ? row.file.endsWith('.tmp') : row.file === 'progress.json');
    const selection = await f.select(), p = selection.recovery;
    assert.deepEqual(await f.bytes(), before);
    assert.equal(selection.status, 'busy');
    assert.equal(selection.reviewId, null);
    assert.equal(p.generation, 2);
    assert.equal(p.action, f.decision.action);
    assert.equal(p.evidence, f.decision.evidence);
    assert.equal(p.candidateRevision, 'sha256:' + createHash('sha256').update(candidate.bytes).digest('hex'));
    assert.doesNotMatch(JSON.stringify(selection), /hidden|entries|\.tmp|progress\.json|\/tmp\//);
    assert.ok(Object.isFrozen(p));
    const other = { buildId: selection.buildId, progressReviewId: p.recoveryReviewId };
    assert.throws(() => f.session.claim(other, f.entry), stale);
    assert.throws(() => f.session.observeTransfer(p.recoveryReviewId), stale);
    await assert.rejects(f.session.transfer({ ...other, action: 'progress-export' }), stale);
    const receipt = await f.apply(selection);
    assert.deepEqual(receipt, { format: 'viento-project-progress-recovery', schemaVersion: 1, outcome: 'recovered',
      action: p.action, revision: p.candidateRevision, generation: 2, commitId: f.decision.commitId });
    assert.deepEqual(await f.bytes(), [{ ...candidate, file: 'progress.json' }]);
    await assert.rejects(f.apply(selection), stale);
    assert.deepEqual((await f.store.read()).entries, next);
    const ready = await f.select();
    assert.equal(ready.status, 'ready');
    assert.equal(ready.revision, receipt.revision);
    assert.equal(Object.hasOwn(ready, 'recovery'), false);
    assert.equal(f.session.claim({ buildId: ready.buildId, progressReviewId: ready.reviewId }, f.entry).configuration.expectedRevision, receipt.revision);
  });
}

recoveryTest('recovery rejects malformed data, mismatched proofs, unconfirmed attempts and stale selection', async t => {
  const f = await fixture(t), selection = await f.select(), p = selection.recovery, before = await f.bytes();
  for (const status of ['missing', 'ready', 'corrupt', 'interrupted']) {
    assert.throws(() => validatePreviewReview({ ...selection, status }));
  }
  for (const extra of [{ action: 'discard' }, { commitId: 'bad' }, { generation: 0 }, { evidence: null }, { entries: [] }]) {
    assert.throws(() => validatePreviewReview({ ...selection, recovery: { ...p, ...extra } }));
  }
  const cmd = previewRecoveryRequest(selection);
  let observed = false;
  for (const extra of [{ dataRoot: '/tmp' }, { entries: [] }, { expectedRevision: null }, { expectedAction: '' },
    { get expectedEvidence() { observed = true; } }]) {
    const input = Object.defineProperties({ ...cmd }, Object.getOwnPropertyDescriptors(extra));
    assert.throws(() => capturePreviewRecoveryRequest(input));
  }
  assert.equal(observed, false);
  await assert.rejects(f.apply(selection, { buildId: id(9) }), stale);
  for (const patch of [{ expectedEvidence: revision }, { expectedAction: 'acknowledge' }, { expectedRevision: revision }]) {
    const current = await f.select();
    await assert.rejects(f.apply(current, patch), changed);
    await assert.rejects(f.apply(current), stale);
  }
  const replaced = await f.select(), discarded = await f.select();
  await assert.rejects(f.apply(replaced), stale);
  assert.deepEqual(await f.session.recover({ action: 'progress-recovery-discard', buildId: discarded.buildId,
    recoveryReviewId: discarded.recovery.recoveryReviewId }), { discarded: true });
  await assert.rejects(f.apply(discarded), stale);
  assert.deepEqual(await f.bytes(), before);
  const nextSelection = await f.select();
  f.state.selected = { ...f.entry };
  await assert.rejects(f.apply(nextSelection), stale);
  assert.deepEqual(await f.bytes(), before);
});

recoveryTest('a live writer exposes no actions even with a pending candidate', async t => {
  const f = await fixture(t, false), gate = Promise.withResolvers(), arrived = Promise.withResolvers();
  const writer = createGameProgressStore({ ...f.storage, fault: async phase => {
    if (phase === 'after-temp-sync') { arrived.resolve(); await gate.promise; }
  } });
  const saving = writer.applySave({ proposal: await writer.reviewSave({ expectedRevision: f.initial.revision, entries: next }) });
  try {
    await arrived.promise;
    const before = await f.bytes(), selection = await f.select();
    assert.equal(selection.status, 'busy');
    assert.equal(selection.reviewId, null);
    assert.equal(Object.hasOwn(selection, 'recovery'), false);
    assert.deepEqual(await f.bytes(), before);
  } finally { gate.resolve(); assert.equal((await saving).outcome, 'saved'); }
  assert.equal((await f.select()).status, 'ready');
});

recoveryTest('a second writer, an active operation or cancellation cannot spend another recovery approval', async t => {
  const f = await fixture(t), selection = await f.select(), before = await f.bytes();
  const gate = Promise.withResolvers();
  f.state.verify = () => gate.promise;
  const restoring = f.apply(selection);
  const busy = { errorCode: 'build_busy' };
  await assert.rejects(f.apply(selection), busy);
  await assert.rejects(f.select(), busy);
  await assert.rejects(f.session.recover({ action: 'progress-recovery-discard', buildId: selection.buildId,
    recoveryReviewId: selection.recovery.recoveryReviewId }), busy);
  f.session.invalidate();
  assert.equal(f.session.busy(), true);
  gate.resolve();
  await assert.rejects(restoring, stale);
  assert.equal(f.session.busy(), false);
  assert.deepEqual(await f.bytes(), before);
  const old = await f.select();
  await f.store.applyRecovery({ review: await f.store.reviewRecovery() });
  const committed = await f.bytes();
  await assert.rejects(f.apply(old), { statusCode: 409 });
  assert.deepEqual(await f.bytes(), committed);
});

recoveryTest('a lost response after publication yields unknown, then only acknowledgement is possible', async t => {
  const f = await fixture(t);
  const damaged = createGameProgressStore({ ...f.storage, fault: async phase => {
    if (phase === 'after-recovery-publish') throw Error('lost');
  } });
  const decision = await damaged.reviewRecovery();
  const task = createPreviewRecoverySession({ store: damaged, profile, decision, canObserve: () => true });
  const selection = validatePreviewReview({ ...await f.select(), recovery: task.proposal });
  const cmd = previewRecoveryRequest(selection);
  const result = await task.apply(cmd, selection);
  assert.equal(result.outcome, 'unknown');
  assert.equal(result.generation, null);
  assert.equal(result.revision, null);
  assert.throws(() => validatePreviewRecoveryReceipt({ ...result, revision: f.decision.revision }, selection));
  await assert.rejects(task.apply(cmd, selection), changed);
  const fresh = await f.select();
  assert.equal(fresh.recovery.action, 'acknowledge');
  assert.equal(fresh.recovery.candidateRevision, selection.recovery.candidateRevision);
  const final = await f.apply(fresh);
  assert.equal(final.revision, f.decision.revision);
  assert.equal(final.generation, 2);
});

const scope = 'preview-recovery';
const query = row => ({ scope, expectedReviewId: row.recovery.recoveryReviewId, expectedEvidence: row.recovery.evidence,
  expectedIdentity: gameProgressIdentity(profile), expectedRevision: null, expectedStatus: 'busy',
  source: 'fn main() = studio.progress.recovery.review()', arguments: {} });

vmTest('native recovery observation only grants one read for an exact active interrupted slot', async t => {
  const f = await fixture(t), selected = await f.select(), before = await f.bytes();
  const missing = previewProgressVM(t);
  assert.equal((await missing.service.catalog({ scope })).available, false);
  await assert.rejects(missing.service.run(query(selected)), { errorCode: 'leselang_progress_unavailable' });
  const { service, grants } = previewProgressVM(t, { recovery: f.session.observeRecovery, transfer: f.session.observeTransfer });
  const catalog = await service.catalog({ scope });
  assert.equal(catalog.available, true);
  assert.deepEqual(catalog.operations.map(row => [row.name, row.capability, row.parameters]),
    [['studio.progress.recovery.review', 'studio.progress.preview.recovery.read', {}]]);
  assert.equal(catalog.canPropose, false);
  assert.doesNotMatch(JSON.stringify(catalog), /hidden|evidence|commitId|expectedReviewId/);
  await assert.rejects(service.catalog({ scope, expectedReviewId: id(4) }), { errorCode: 'leselang_request_invalid' });
  const result = await service.run(query(selected));
  assert.equal(result.scope, scope);
  assert.equal(result.status, 'verified');
  assert.deepEqual(result.proposals, []);
  assert.equal(result.report.effects, 1);
  assert.deepEqual(JSON.parse(result.report.result.value), leselangRecoverySummary(f.decision));
  assert.doesNotMatch(JSON.stringify(result), /hidden|entries|\/tmp\/|\.json|recoveryReviewId/);
  assert.deepEqual(grants, [['studio.progress.preview.recovery.read']]);
  assert.deepEqual(await f.bytes(), before);
  await f.apply(selected);
  await assert.rejects(service.run(query(selected)), { errorCode: 'leselang_progress_changed' });
});

vmTest('recovery scope rejects wrong authority, stale evidence, raw values, transfer and apply commands', async t => {
  const f = await fixture(t, 'after-publish'), selected = await f.select(), before = await f.bytes();
  const { service } = previewProgressVM(t, { recovery: f.session.observeRecovery });
  const denied = previewProgressVM(t, { recovery: (...args) => ({ ...f.session.observeRecovery(...args), canReadProgress: () => false }) });
  await assert.rejects(denied.service.run(query(selected)), { errorCode: 'leselang_progress_read_forbidden' });
  for (const patch of [{ expectedReviewId: id(7) }, { expectedEvidence: revision }]) {
    await assert.rejects(service.run({ ...query(selected), ...patch }), { errorCode: 'leselang_progress_changed' });
  }
  for (const patch of [{ expectedRevision: revision }, { expectedEvidence: null }, { expectedStatus: 'missing' },
    { dataRoot: '/tmp' }, { allowProposals: true }, { action: 'publish' }]) {
    await assert.rejects(service.run({ ...query(selected), ...patch }), { errorCode: 'leselang_request_invalid' });
  }
  for (const source of ['fn main() = studio.progress.value.read(key: "note")', 'fn main() = studio.progress.recovery.apply()',
    'fn main() = studio.progress.transfer.export_plan()', 'fn main() = studio.task.current()']) {
    await assert.rejects(service.run({ ...query(selected), source }), { errorCode: 'leselang_execution_failed' });
  }
  const result = await service.run(query(selected));
  assert.equal(JSON.parse(result.report.result.value).action, 'acknowledge');
  assert.deepEqual(await f.bytes(), before);
});

vmTest('native recovery reads lose approval when a new review replaces them during verification', async t => {
  const f = await fixture(t), selected = await f.select(), before = await f.bytes();
  const { service } = previewProgressVM(t, { recovery: f.session.observeRecovery, afterVerify: () => f.select() });
  await assert.rejects(service.run(query(selected)), { errorCode: 'leselang_progress_read_forbidden' });
  await assert.rejects(f.apply(selected), stale);
  assert.deepEqual(await f.bytes(), before);
});

vmTest('aborting a delayed recovery query drains the reader and never publishes the save', async t => {
  const f = await fixture(t), selected = await f.select(), before = await f.bytes();
  const gate = Promise.withResolvers(), started = Promise.withResolvers(), stop = new AbortController();
  const { service } = previewProgressVM(t, { recovery: (...args) => {
    const ports = f.session.observeRecovery(...args);
    return { ...ports, queryProgressRecovery: async (...read) => {
      started.resolve(); await gate.promise; return ports.queryProgressRecovery(...read);
    } };
  } });
  const pending = service.run(query(selected), { signal: stop.signal });
  await started.promise;
  stop.abort();
  try { await assert.rejects(pending, { errorCode: 'leselang_cancelled' }); }
  finally { gate.resolve(); }
  assert.deepEqual(await f.bytes(), before);
  assert.equal((await service.run(query(selected))).status, 'verified');
  assert.equal((await f.apply(selected)).outcome, 'recovered');
});
