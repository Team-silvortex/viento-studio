import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createGameProgressStore } from '../adapters/node-game-progress.mjs';
import { bindGameProgressTransfer, createGameProgressTransferHost } from '../adapters/node-game-progress-transfer.mjs';
import { runGameProgressCommand } from '../game-progress.mjs';

const profile = { format: 'viento-game-progress-profile', schemaVersion: 1, gameId: '01234567-0123-4567-89ab-000000000001',
  assemblyId: '01234567-0123-4567-89ab-000000000002', slotId: 'main', contentVersion: 1, keys: ['flag', 'hp', 'text'] };
const entries = [{ key: 'flag', value: false }, { key: 'hp', value: 0 }, { key: 'text', value: '冒険🪁\r\n' }];
const prior = [{ key: 'hp', value: 4 }];
const errorCode = code => err => err.errorCode === 'game_progress_' + code;
const hash = text => 'sha256:' + createHash('sha256').update(text).digest('hex');
const exists = file => fs.stat(file).then(() => true, error => { if (error.code === 'ENOENT') return false; throw error; });
async function save(store, values) {
  const current = await store.read();
  const proposal = await store.reviewSave({ expectedRevision: current.revision, entries: values });
  const receipt = await store.applySave({ proposal });
  assert.equal(receipt.outcome, 'saved');
  return receipt.snapshot;
}
async function setup(t, { exported = true } = {}) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-player-transfer-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const location = part => path.join(root, part);
  const from = { profile, dataRoot: location('player A') }, to = { profile, dataRoot: location('玩家 B') };
  const a = createGameProgressStore(from), b = createGameProgressStore(to);
  await save(a, prior);
  const saved = await save(a, entries), file = location('进度 1.viento-progress.json');
  const exportOptions = { expectedRevision: saved.revision, output: file };
  const sender = createGameProgressTransferHost(from), receiver = createGameProgressTransferHost(to);
  const snapshot = exported ? await sender.exportSlot(exportOptions) : null;
  const namespace = obj => path.join(obj.dataRoot, 'game-progress', profile.gameId, profile.assemblyId, profile.slotId);
  return { a, b, root, location, sender, receiver, saved, file, snapshot, exportOptions, from, to, origin: namespace(from), target: namespace(to) };
}

test('export and portable review create no target tree and never share source generation, authority or paths', async t => {
  const f = await setup(t), raw = await fs.readFile(f.file);
  assert.equal(f.snapshot.outcome, 'exported');
  assert.equal(f.snapshot.summary.transferRevision, hash(raw));
  assert.equal(f.snapshot.summary.sourceGeneration, 2);
  assert.equal(f.snapshot.summary.bytes, raw.length);
  assert.deepEqual(await bindGameProgressTransfer({ file: f.file, dataRoot: f.to.dataRoot })(), JSON.parse(raw));
  if (process.platform !== 'win32') assert.equal((await fs.stat(f.file)).mode & 0o777, 0o600);
  const review = await f.receiver.reviewImport({ file: f.file });
  assert.equal(review.plan.action, 'create'); assert.deepEqual(review.previous, []); assert.deepEqual(review.incoming, entries);
  assert.equal(JSON.stringify(review).includes(f.root), false);
  assert.ok(Object.isFrozen(review.incoming[0]));
  assert.equal(await exists(f.to.dataRoot), false);
  const result = await f.receiver.applyImport({ file: f.file, review: structuredClone(review) });
  assert.equal(result.outcome, 'saved');
  assert.equal(result.commitId, review.commitId); assert.equal(result.snapshot.revision, review.nextRevision);
  assert.deepEqual(result.snapshot.entries, entries); assert.equal(result.snapshot.generation, 1);
  assert.deepEqual(await f.b.read(), result.snapshot); assert.deepEqual(await f.a.read(), f.saved);
  assert.deepEqual(await fs.readFile(f.file), raw);
  await assert.rejects(f.receiver.applyImport({ file: f.file, review }), errorCode('transfer_changed'));
  const again = await f.receiver.reviewImport({ file: f.file });
  assert.equal(again.plan.action, 'unchanged'); assert.equal(again.nextRevision, null);
  const before = await fs.stat(path.join(f.target, 'progress.json'), { bigint: true });
  const noop = await f.receiver.applyImport({ file: f.file, review: again });
  assert.equal(noop.outcome, 'unchanged'); assert.deepEqual(noop.snapshot, result.snapshot);
  assert.equal((await fs.stat(path.join(f.target, 'progress.json'), { bigint: true })).ctimeNs, before.ctimeNs);
});

test('replacement requires the exact target digest and commits a full replacement against local history', async t => {
  const f = await setup(t);
  const source = await save(f.a, prior);
  const file = f.location('updated.json');
  await f.sender.exportSlot({ expectedRevision: source.revision, output: file });
  const target = await save(f.b, entries);
  const review = await f.receiver.reviewImport({ file });
  assert.equal(review.plan.action, 'replace');
  assert.deepEqual(review.previous, entries);
  assert.deepEqual(review.plan.changes.removed, ['flag', 'text']);
  assert.deepEqual(review.plan.changes.changed, ['hp']);
  for (const opt of [{}, { replaceRevision: 'yes' }, { replaceRevision: f.saved.revision }, { replaceRevision: review.nextRevision }]) {
    await assert.rejects(f.receiver.applyImport({ file, review, ...opt }), errorCode('replace_required'));
    assert.deepEqual(await f.b.read(), target);
  }
  const result = await f.receiver.applyImport({ file, review, replaceRevision: target.revision });
  assert.equal(result.outcome, 'saved'); assert.equal(result.snapshot.generation, 2);
  assert.deepEqual(result.snapshot.entries, prior);
  assert.equal(result.snapshot.revision, review.nextRevision);
  assert.deepEqual(await f.a.read(), source);
});

test('stale source export, competing destination, ambiguous paths and unsafe parents preserve the winning data', async t => {
  const f = await setup(t, { exported: false });
  await assert.rejects(f.sender.exportSlot({ ...f.exportOptions, expectedRevision: hash('old') }), errorCode('conflict'));
  const unchanged = Buffer.from('保留');
  const alias = f.location('alias');
  await fs.symlink(f.root, alias, 'dir');
  for (const output of ['relative.json', f.file + '/..', path.join(alias, 'dest.json'), path.join(f.origin, 'out.json'),
    path.join(f.from.dataRoot, 'game-progress'), f.location('absent/out.json')]) {
    await assert.rejects(f.sender.exportSlot({ ...f.exportOptions, output }));
  }
  assert.equal(await exists(f.location('dest.json')), false);
  const other = createGameProgressTransferHost({ ...f.from, fault: async phase => {
    if (phase === 'after-export-stage') await fs.writeFile(f.file, unchanged, { flag: 'wx' });
  } });
  await assert.rejects(other.exportSlot(f.exportOptions), errorCode('output_exists'));
  await assert.rejects(f.sender.exportSlot(f.exportOptions), errorCode('output_exists'));
  assert.deepEqual(await fs.readFile(f.file), unchanged);
  assert.deepEqual(await f.a.read(), f.saved);
  assert.ok(!(await fs.readdir(f.root)).some(name => name.includes('.tmp')));
});

test('source movement during export is detected and no slot is created for a missing export', async t => {
  const f = await setup(t, { exported: false });
  await assert.rejects(f.receiver.exportSlot(f.exportOptions), errorCode('transfer_unavailable'));
  assert.equal(await exists(f.to.dataRoot), false);
  const other = createGameProgressTransferHost({ ...f.from, fault: async phase => {
    if (phase === 'after-export-stage') await save(f.a, prior);
  } });
  await assert.rejects(other.exportSlot(f.exportOptions), errorCode('conflict'));
  assert.equal(await exists(f.file), false);
  assert.deepEqual((await f.a.read()).entries, prior);
});

for (const phase of ['after-export-stage', 'after-export-publish']) test('cancellation at ' + phase + ' reports the right side of file publication', async t => {
  const f = await setup(t, { exported: false }), controller = new AbortController();
  const host = createGameProgressTransferHost({ ...f.from, fault: point => { if (point === phase) controller.abort(); } });
  const operation = host.exportSlot({ ...f.exportOptions, signal: controller.signal });
  if (phase === 'after-export-stage') {
    await assert.rejects(operation, errorCode('cancelled')); assert.equal(await exists(f.file), false);
  } else {
    const result = await operation;
    assert.equal(result.outcome, 'unknown'); assert.equal(hash(await fs.readFile(f.file)), result.summary.transferRevision);
    assert.equal(result.errorCode, 'game_progress_export_unknown');
  }
  assert.deepEqual(await f.a.read(), f.saved);
  assert.ok(!(await fs.readdir(f.root)).some(name => name.includes('.tmp')));
});

test('review cannot move between empty roots, follow a changed input or authorize a different destination revision', async t => {
  const f = await setup(t), { file } = f;
  const review = await f.receiver.reviewImport({ file });
  const elsewhere = createGameProgressTransferHost({ profile, dataRoot: f.location('elsewhere') });
  await assert.rejects(elsewhere.applyImport({ file, review }), errorCode('transfer_changed'));
  assert.equal(await exists(f.location('elsewhere')), false);
  for (const patch of [{ nextRevision: hash('other') }, { previous: entries }, { incoming: prior }, { commitId: profile.gameId },
    { plan: { ...review.plan, action: 'replace' } }, { extra: true }]) {
    await assert.rejects(f.receiver.applyImport({ file, review: { ...review, ...patch } }), errorCode('transfer_changed'));
  }
  await assert.rejects(f.receiver.applyImport({ file, review, replaceRevision: 'anything' }), errorCode('transfer_invalid'));
  assert.equal(await exists(f.to.dataRoot), false);
  const alternate = f.location('second.json');
  const second = await save(f.a, prior);
  await f.sender.exportSlot({ output: alternate, expectedRevision: second.revision });
  await assert.rejects(f.receiver.applyImport({ file: alternate, review }), errorCode('transfer_changed'));
  const winner = await save(f.b, prior);
  await assert.rejects(f.receiver.applyImport({ file, review, replaceRevision: winner.revision }), errorCode('transfer_changed'));
  assert.deepEqual(await f.b.read(), winner);
});

test('an external editor replacing the input during import invalidates the exact staged write', async t => {
  const f = await setup(t), { file } = f;
  const winner = await save(f.b, prior);
  const review = await f.receiver.reviewImport({ file });
  const host = createGameProgressTransferHost({ ...f.to, fault: async point => {
    if (point === 'before-publish') {
      const replacement = f.location('external');
      await fs.copyFile(file, replacement);
      await fs.rename(replacement, file);
    }
  } });
  await assert.rejects(host.applyImport({ file, review, replaceRevision: winner.revision }), errorCode('transfer_changed'));
  assert.deepEqual(await f.b.read(), winner);
  assert.deepEqual(await fs.readdir(f.target), ['progress.json']);
  assert.deepEqual(await f.a.read(), f.saved);
});

test('damaged inputs and blocked destination evidence cannot be adopted, overwritten or repaired by import', async t => {
  const f = await setup(t), { file } = f;
  const readable = name => f.receiver.reviewImport({ file: f.location(name) });
  await fs.writeFile(f.location('bad.json'), Buffer.from([0x80, 0x81]));
  await fs.writeFile(f.location('huge.json'), ' '.repeat(100000));
  await fs.symlink(file, f.location('linked.json'));
  await fs.symlink(f.root, f.location('alias'), 'dir');
  for (const name of ['bad.json', 'huge.json', 'linked.json', 'missing.json', 'alias/' + path.basename(file)]) await assert.rejects(readable(name));
  await fs.link(file, f.location('hard.json'));
  await assert.rejects(readable('hard.json'));
  await fs.unlink(f.location('hard.json'));
  assert.equal(await exists(f.to.dataRoot), false);
  await fs.mkdir(f.target, { recursive: true });
  const lock = path.join(f.target, '.progress.lock'), bad = path.join(f.target, 'progress.json');
  await fs.writeFile(bad, 'preserve');
  for (const status of ['corrupt', 'busy']) {
    if (status === 'busy') await fs.writeFile(lock, 'owner');
    const review = await f.receiver.reviewImport({ file });
    assert.equal(review.plan.action, 'blocked'); assert.equal(review.plan.reason, status);
    await assert.rejects(f.receiver.applyImport({ file, review }), errorCode('blocked'));
    assert.equal(await fs.readFile(bad, 'utf8'), 'preserve');
  }
  assert.equal(await fs.readFile(lock, 'utf8'), 'owner');
});

test('competing consumers of a serialized review publish at most one local generation', async t => {
  const f = await setup(t), { file } = f, review = await f.receiver.reviewImport({ file });
  const results = await Promise.allSettled([f.receiver, createGameProgressTransferHost(f.to)].map(host => host.applyImport({ file, review })));
  assert.equal(results.filter(row => row.value?.outcome === 'saved').length, 1);
  assert.equal(results.filter(row => ['game_progress_conflict', 'game_progress_transfer_changed', 'game_progress_blocked'].includes(row.reason?.errorCode)).length, 1);
  const settled = await f.b.read();
  assert.equal(settled.generation, 1); assert.equal(settled.revision, review.nextRevision);
  assert.deepEqual(await fs.readdir(f.target), ['progress.json']);
});

for (const phase of ['before-publish', 'after-publish', 'before-receipt']) test('import cancellation at ' + phase + ' preserves the publication boundary', async t => {
  const f = await setup(t), { file } = f, controller = new AbortController();
  const receiver = createGameProgressTransferHost({ ...f.to, fault: point => { if (point === phase) controller.abort(); } });
  const review = await receiver.reviewImport({ file });
  const operation = receiver.applyImport({ file, review, signal: controller.signal });
  if (phase === 'before-publish') {
    await assert.rejects(operation, errorCode('cancelled'));
    assert.equal((await f.b.read()).status, 'missing');
  } else {
    const receipt = await operation;
    assert.equal(receipt.outcome, 'unknown'); assert.equal(receipt.errorCode, 'game_progress_apply_unknown');
    assert.equal(receipt.transferRevision, review.plan.transferRevision);
    assert.equal((await f.b.read()).revision, review.nextRevision);
    await assert.rejects(f.receiver.applyImport({ file, review }), errorCode('transfer_changed'));
  }
  assert.deepEqual(await f.a.read(), f.saved);
});

test('CLI separates inspection, creation, review and explicit replacement and rejects mixed authority', async t => {
  const f = await setup(t, { exported: false });
  const owner = f.location('profile.json'), review = f.location('review.json');
  await fs.writeFile(owner, JSON.stringify(profile));
  const cli = (command, root, ...args) => runGameProgressCommand(['--command', command, '--profile', owner, '--data-root', root, ...args]);
  const out = ['--output', f.file, '--expected-revision', f.saved.revision];
  const input = ['--transfer', f.file];
  for (const [command, args] of [['export', []], ['export', out.slice(0, 2)], ['export', [...out, ...out]], ['export', [...out, ...input]],
    ['review-import', []], ['review-import', [...input, '--replace-revision', f.saved.revision]], ['apply-import', input],
    ['apply', [...input, '--review', review]], ['inspect', input], ['constructor', []]]) {
    await assert.rejects(cli(command, f.from.dataRoot, ...args), errorCode('cli_invalid'));
  }
  const exported = await cli('export', f.from.dataRoot, ...out);
  assert.equal(exported.ok, true);
  assert.equal(exported.summary.transferRevision, hash(await fs.readFile(f.file)));
  const old = await save(f.b, prior);
  const first = await cli('review-import', f.to.dataRoot, ...input);
  assert.equal(first.review.plan.action, 'replace');
  await fs.writeFile(review, JSON.stringify(first));
  const apply = (...extra) => cli('apply-import', f.to.dataRoot, ...input, '--review', review, ...extra);
  await assert.rejects(apply(), errorCode('replace_required'));
  const saved = await apply('--replace-revision', old.revision);
  assert.equal(saved.ok, true); assert.deepEqual(saved.snapshot.entries, entries);
  await assert.rejects(apply('--replace-revision', old.revision), errorCode('transfer_changed'));
  const second = await cli('review-import', f.to.dataRoot, ...input);
  assert.equal(second.review.plan.action, 'unchanged');
  await fs.writeFile(review, JSON.stringify(second));
  assert.equal((await apply()).outcome, 'unchanged');
  await fs.writeFile(review, '{"ok":true,"ok":false}');
  await assert.rejects(apply(), errorCode('cli_invalid'));
});
