import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createConnection } from 'node:net';
import { once } from 'node:events';
import { createDesktopSession } from '../lib/desktop-session.mjs';
import { createDesktopProgressExport } from '../lib/desktop-progress-export.mjs';
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createGameProgressStore } from '../adapters/node-game-progress.mjs';
import { createGameProgressTransferHost, createGameProgressTextTransfer } from '../adapters/node-game-progress-transfer.mjs';
import { createProjectProgressPreview } from '../lib/project-progress-preview.mjs';
import { previewProgressVM } from './helpers/preview-progress-vm.mjs';
import { gameProgressIdentity } from '../../engine/game-progress.mjs';
import { GAME_PROGRESS_TRANSFER_BYTES, parseGameProgressTransfer } from '../../engine/game-progress-transfer.mjs';
import { capturePreviewTransferRequest, validatePreviewImport, validatePreviewImportReceipt,
  verifyPreviewExport } from '../../engine/project-progress-transfer.mjs';

const id = n => '20000000-0000-4000-8000-' + String(n).padStart(12, '0');
const profile = { format: 'viento-game-progress-profile', schemaVersion: 1, gameId: id(1), assemblyId: id(2),
  slotId: 'studio', contentVersion: 1, keys: ['bonus', 'level', 'note', 'score'] };
const entries = [{ key: 'bonus', value: false }, { key: 'note', value: '星空🌠\r\n' }, { key: 'score', value: 0 }];
const older = [{ key: 'level', value: 1 }, { key: 'note', value: 'secret' }, { key: 'score', value: 0 }];
const digest = text => createHash('sha256').update(text).digest('hex');
const revision = 'sha256:' + 'a'.repeat(64);
const request = { action: 'progress-review', buildId: id(3), expectedSnapshotId: revision, profile };
const action = (selection, action, extra) => ({ action, buildId: selection.buildId, progressReviewId: selection.reviewId, ...extra });
const code = name => ({ errorCode: 'game_progress_' + name });
const worker = process.env.VIENTO_LESELANG_TEST_WORKER;
const native = { skip: !(worker && path.isAbsolute(worker) && await fs.access(worker, fs.constants.X_OK).then(() => true, () => false))
  && 'Set VIENTO_LESELANG_TEST_WORKER for the Rust VM.' };

async function save(store, entries) {
  const proposal = await store.reviewSave({ expectedRevision: (await store.read()).revision, entries });
  const result = await store.applySave({ proposal });
  assert.equal(result.outcome, 'saved');
  return result.snapshot;
}

async function fixture(t) {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'studio-transfer-'));
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const location = leaf => path.join(base, leaf);
  const storage = { dataRoot: location('preview'), profile }, store = createGameProgressStore(storage);
  const sender = { dataRoot: location('sender'), profile };
  const source = await save(createGameProgressStore(sender), entries);
  const file = await createGameProgressTextTransfer(sender).exportSlot({ expectedRevision: source.revision });
  const entry = { id: id(3), sceneId: profile.assemblyId, targetKind: 'project', progressGameId: profile.gameId, snapshotId: revision };
  const state = { selected: entry, idle: true, verify: async () => {} };
  const session = createProjectProgressPreview({ enabled: true, root: location('author'), cacheRoot: location('cache'),
    previewRoot: storage.dataRoot, descriptor: { id: 'org.viento.godot4', capabilities: ['project.progress-port'] },
    artifacts: { runnable: () => entry, isSelected: value => state.selected === value, verify: () => state.verify() },
    isIdle: () => state.idle });
  t.after(() => session.invalidate());
  const select = () => session.review(request);
  const perform = (review, name, extra) => session.transfer(action(review, name, extra));
  const inspect = (review, text = file.text) => perform(review, 'progress-import-review', { text });
  const apply = (review, decision, extra) => perform(review, 'progress-import-apply',
    { importReviewId: decision.importReviewId, text: file.text, ...extra });
  return { storage, store, source, sender, entry, file, location, session, state, select, inspect, perform, apply };
}

test('the browser and file hosts share exact bytes and introduce no implicit file authority', async t => {
  const f = await fixture(t);
  const output = f.location('slot.json');
  await createGameProgressTransferHost(f.sender).exportSlot({ output, expectedRevision: f.source.revision });
  assert.equal(await fs.readFile(output, 'utf8'), f.file.text);
  const textHost = createGameProgressTextTransfer(f.storage);
  await assert.rejects(textHost.reviewImport({ file: output }));
  await assert.rejects(textHost.exportSlot({ output, expectedRevision: null }));
  const review = await f.select(), input = action(review, 'progress-import-review', { text: f.file.text });
  assert.deepEqual(capturePreviewTransferRequest(input), input);
  for (const extra of [{ text: 'a'.repeat(GAME_PROGRESS_TRANSFER_BYTES + 1) }, { text: '雪'.repeat(30000) }, { dataRoot: '/' },
    { file: output }, { revision }, { profile }, { importReviewId: id(7) }, { progressReviewId: false }]) {
    assert.throws(() => capturePreviewTransferRequest({ ...input, ...extra }));
  }
  let called = false;
  assert.throws(() => capturePreviewTransferRequest({ ...input, get text() { called = true; } }));
  assert.equal(called, false);
  await assert.rejects(f.perform(review, 'progress-export'), code('transfer_unavailable'));
  await assert.rejects(fs.stat(f.storage.dataRoot), { code: 'ENOENT' });
});

test('review on a missing slot is read-only, creation is single-use and export verifies its generation', async t => {
  const f = await fixture(t);
  const review = await f.select(), row = await f.inspect(review);
  assert.deepEqual(validatePreviewImport(row, review, f.file), row);
  assert.doesNotMatch(JSON.stringify(row), /星空|secret|previous|incoming|commitId|dataRoot/);
  assert.equal(row.plan.action, 'create');
  assert.deepEqual(row.plan.changes.added, ['bonus','note','score']);
  await assert.rejects(fs.stat(f.storage.dataRoot), { code: 'ENOENT' });
  assert.throws(() => f.session.claim(action(review, 'run'), f.entry), code('review_stale'));
  const receipt = await f.apply(review, row);
  assert.deepEqual(validatePreviewImportReceipt(receipt, row), receipt);
  assert.equal(receipt.outcome, 'saved');
  assert.equal(receipt.generation, 1);
  assert.equal(receipt.revision, row.nextRevision);
  assert.notEqual(receipt.revision, f.source.revision);
  assert.deepEqual((await f.store.read()).entries, entries);
  await assert.rejects(f.apply(review, row), code('review_stale'));
  const current = await f.select(), output = await f.perform(current, 'progress-export');
  const checked = await verifyPreviewExport(output, current, { digest });
  assert.deepEqual(checked.transfer.entries, entries);
  assert.deepEqual(await parseGameProgressTransfer(output.text, { digest }), checked);
  await assert.rejects(verifyPreviewExport({ ...output, text: f.file.text }, current, { digest }));
  const repeated = await f.inspect(current);
  assert.equal(repeated.plan.action, 'unchanged');
  assert.equal(repeated.importReviewId, null);
  assert.equal(repeated.nextRevision, null);
  assert.equal((await f.store.read()).generation, 1);
  await f.perform(current, 'progress-discard');
  await assert.rejects(f.inspect(current), code('review_stale'));
});

test('replacement names field differences and requires the local revision again, even with an exact file', async t => {
  const f = await fixture(t), previous = await save(f.store, older);
  for (const extra of [{}, { replaceRevision: f.source.revision }]) {
    const review = await f.select(), decision = await f.inspect(review);
    assert.equal(decision.plan.action, 'replace');
    assert.deepEqual(decision.plan.changes, { added: ['bonus'], changed: ['note'], removed: ['level'], unchanged: ['score'] });
    assert.doesNotMatch(JSON.stringify(decision), /secret|星空/);
    await assert.rejects(f.apply(review, decision, extra), { ...code('replace_required'), statusCode: 409 });
    assert.deepEqual(await f.store.read(), previous);
  }
  const review = await f.select(), decision = await f.inspect(review);
  const receipt = await f.apply(review, decision, { replaceRevision: previous.revision });
  assert.equal(receipt.generation, 2);
  assert.deepEqual((await f.store.read()).entries, entries);
  assert.equal((await f.store.read()).revision, decision.nextRevision);
});

test('file replacement, new review, changed destination or different assembly invalidate the approval', async t => {
  const f = await fixture(t);
  let review = await f.select(), decision = await f.inspect(review);
  await assert.rejects(f.apply(review, decision, { text: f.file.text + ' ' }), code('review_stale'));
  assert.equal((await f.store.read()).status, 'missing');
  review = await f.select(); decision = await f.inspect(review);
  await f.inspect(review);
  await assert.rejects(f.apply(review, decision), code('review_stale'));
  review = await f.select(); decision = await f.inspect(review);
  const other = await save(f.store, older);
  await assert.rejects(f.apply(review, decision), { ...code('transfer_changed'), statusCode: 409 });
  assert.deepEqual(await f.store.read(), other);
  review = await f.select();
  const changed = await save(f.store, entries);
  await assert.rejects(f.inspect(review), code('conflict'));
  review = await f.select();
  f.state.selected = { ...f.entry };
  await assert.rejects(f.perform(review, 'progress-export'), code('review_stale'));
  assert.deepEqual(await f.store.read(), changed);
});

test('discard cancels pending file review, releases its selection and holds the operation until reads drain', async t => {
  const f = await fixture(t), selection = await f.select(), gate = Promise.withResolvers();
  f.state.verify = () => gate.promise;
  const inflight = f.inspect(selection);
  assert.deepEqual(await f.perform(selection, 'progress-discard'), { discarded: true });
  assert.throws(() => f.session.observeTransfer(selection.reviewId), code('review_stale'));
  await assert.rejects(f.select(), { errorCode: 'build_busy' });
  gate.resolve();
  await assert.rejects(inflight, code('review_stale'));
  assert.equal(f.session.busy(), false);
  assert.equal((await f.store.read()).status, 'missing');
  const fresh = await f.select();
  await assert.rejects(f.perform(selection, 'progress-discard'), code('review_stale'));
  assert.equal((await f.inspect(fresh)).plan.action, 'create');
});

test('a pending apply excludes duplicate dispatches and cancellation during verification writes no slot', async t => {
  const f = await fixture(t), selection = await f.select(), decision = await f.inspect(selection);
  const gate = Promise.withResolvers();
  f.state.verify = () => gate.promise;
  const result = f.apply(selection, decision);
  assert.equal(f.session.busy(), true);
  await assert.rejects(f.apply(selection, decision), { errorCode: 'build_busy' });
  await assert.rejects(f.perform(selection, 'progress-discard'), { errorCode: 'build_busy' });
  await assert.rejects(f.select(), { errorCode: 'build_busy' });
  f.session.invalidate(); gate.resolve();
  await assert.rejects(result, code('review_stale'));
  assert.equal(f.session.busy(), false);
  assert.equal((await f.store.read()).status, 'missing');
});

test('an interrupted confirmation is unknown after publication and the saved bytes remain independently inspectable', async t => {
  const f = await fixture(t);
  const store = createGameProgressTextTransfer({ ...f.storage, fault(point) {
    if (point === 'before-receipt') throw Error('late failure');
  } });
  const text = f.file.text, review = await store.reviewImport({ text });
  const result = await store.applyImport({ text, review });
  assert.equal(result.outcome, 'unknown');
  assert.equal((await f.store.read()).revision, review.nextRevision);
});

test('the view rejects mismatched plans and unknown outcomes cannot carry a fabricated commit', async t => {
  const f = await fixture(t);
  await save(f.store, older);
  const review = await f.select(), row = await f.inspect(review);
  for (const patch of [{ action: 'create' }, { targetGeneration: 2 }, { targetRevision: revision }, { sourceGeneration: 7 },
    { transferRevision: revision }, { previous: older }, { changes: { ...row.plan.changes, added: ['score'] } },
    { changes: { ...row.plan.changes, removed: [] } }, { changes: { ...row.plan.changes, extra: [] } }]) {
    assert.throws(() => validatePreviewImport({ ...row, plan: { ...row.plan, ...patch } }, review, f.file));
  }
  const unknown = { format: 'viento-project-progress-receipt', schemaVersion: 1, outcome: 'unknown',
    transferRevision: row.plan.transferRevision, revision: null, generation: null };
  assert.deepEqual(validatePreviewImportReceipt(unknown, row), unknown);
  for (const extra of [{ revision }, { generation: 1 }, { outcome: 'saved' }, { transferRevision: revision }, { text: f.file.text }]) {
    assert.throws(() => validatePreviewImportReceipt({ ...unknown, ...extra }, row));
  }
});

const scope = 'preview-transfer';
const exportQuery = selection => ({ scope, expectedReviewId: selection.reviewId, expectedRevision: selection.revision,
  expectedIdentity: gameProgressIdentity(profile), source: 'fn main() = studio.progress.transfer.export_plan()', arguments: {} });
const importQuery = (selection, file) => ({ ...exportQuery(selection),
  source: 'fn main(r: string) = studio.progress.transfer.import_plan(transfer_revision: r)',
  arguments: { r: file.summary.transferRevision } });
const vmResult = async (service, query) => {
  const result = await service.run(query);
  assert.equal(result.scope, scope);
  assert.equal(result.status, 'verified');
  assert.deepEqual(result.proposals, []);
  assert.equal(result.report.effects, 1);
  assert.doesNotMatch(JSON.stringify(result), /星空|secret|reviewId|commitId|\.json|\/tmp\//);
  return JSON.parse(result.report.result.value);
};

test('native transfer discovery is independent of ordinary game data and only grants two plan reads', native, async t => {
  const f = await fixture(t);
  const absent = previewProgressVM(t);
  assert.equal((await absent.service.catalog({ scope })).available, false);
  const selection = await f.select();
  await assert.rejects(absent.service.run(exportQuery(selection)), { errorCode: 'leselang_progress_unavailable' });
  const { service, grants } = previewProgressVM(t, { transfer: f.session.observeTransfer });
  const catalog = await service.catalog({ scope });
  assert.equal(catalog.available, true);
  assert.equal(catalog.canPropose, false);
  assert.deepEqual(catalog.operations.map(row => [row.name, row.capability, row.parameters]), [
    ['studio.progress.transfer.export_plan', 'studio.progress.preview.read', {}],
    ['studio.progress.transfer.import_plan', 'studio.progress.preview.read', { transfer_revision: 'string' }],
  ]);
  assert.equal((await service.catalog({ scope: 'game-progress', identity: gameProgressIdentity(profile) })).available, false);
  await assert.rejects(service.catalog({ scope, expectedReviewId: selection.reviewId }), { errorCode: 'leselang_request_invalid' });
  const create = await f.inspect(selection);
  assert.deepEqual(await vmResult(service, importQuery(selection, f.file)), create.plan);
  const receipt = await f.apply(selection, create);
  assert.equal(receipt.outcome, 'saved');
  await assert.rejects(service.run(importQuery(selection, f.file)), { errorCode: 'leselang_progress_changed' });
  const ready = await f.select();
  const file = await f.perform(ready, 'progress-export');
  assert.deepEqual(await vmResult(service, exportQuery(ready)), file.summary);
  const unchanged = await f.inspect(ready);
  assert.deepEqual(await vmResult(service, importQuery(ready, f.file)), unchanged.plan);
  assert.deepEqual(grants, Array.from({ length: 3 }, () => ['studio.progress.preview.read']));
  assert.equal((await f.store.read()).revision, receipt.revision);
});

test('the native preview registry cannot read a player value, substitute another identity, export a stale slot or publish', native, async t => {
  const f = await fixture(t);
  const initial = await save(f.store, older), selected = await f.select(), before = await f.inspect(selected);
  const { service } = previewProgressVM(t, { transfer: f.session.observeTransfer });
  assert.deepEqual(await vmResult(service, importQuery(selected, f.file)), before.plan);
  for (const source of ['fn main() = studio.progress.value.read(key: "note")', 'fn main() = studio.progress.summary()',
    'fn main() = studio.progress.transfer.apply()', 'fn main() = studio.task.current()']) {
    await assert.rejects(service.run({ ...exportQuery(selected), source }), { errorCode: 'leselang_execution_failed' });
  }
  await assert.rejects(service.run({ ...exportQuery(selected), expectedRevision: revision }), { errorCode: 'leselang_progress_changed' });
  await assert.rejects(service.run({ ...exportQuery(selected), expectedIdentity: { ...gameProgressIdentity(profile), slotId: 'other' } }),
    { errorCode: 'leselang_progress_unavailable' });
  for (const extra of [{ expectedReviewId: 'bad' }, { allowProposals: true }, { dataRoot: '/' }, { text: f.file.text }]) {
    await assert.rejects(service.run({ ...exportQuery(selected), ...extra }), { errorCode: 'leselang_request_invalid' });
  }
  await assert.rejects(service.run({ ...importQuery(selected, f.file), arguments: { r: revision } }), { errorCode: 'leselang_execution_failed' });
  assert.deepEqual(await f.store.read(), initial);
  await f.perform(selected, 'progress-discard');
  await assert.rejects(service.run(exportQuery(selected)), { errorCode: 'leselang_progress_changed' });
});

test('a native import plan loses its authority if another file is reviewed while verification is pending', native, async t => {
  const f = await fixture(t), selection = await f.select();
  await f.inspect(selection);
  const { service } = previewProgressVM(t, { transfer: f.session.observeTransfer, afterVerify: () => f.inspect(selection) });
  await assert.rejects(service.run(importQuery(selection, f.file)), { errorCode: 'leselang_progress_read_forbidden' });
  assert.equal((await f.store.read()).status, 'missing');
});

test('cancelling a native transfer query abandons a late file read without consuming the editor approval', native, async t => {
  const f = await fixture(t), selected = await f.select(), decision = await f.inspect(selected);
  const gate = Promise.withResolvers(), started = Promise.withResolvers(), stop = new AbortController();
  const { service } = previewProgressVM(t, { transfer: id => {
    const ports = f.session.observeTransfer(id);
    return { ...ports, queryProgressTransfer: async (...args) => { started.resolve(); await gate.promise; return ports.queryProgressTransfer(...args); } };
  } });
  const pending = service.run(importQuery(selected, f.file), { signal: stop.signal });
  await started.promise;
  stop.abort();
  await assert.rejects(pending, { errorCode: 'leselang_cancelled' });
  gate.resolve();
  assert.equal((await f.store.read()).status, 'missing');
  assert.deepEqual(await vmResult(service, importQuery(selected, f.file)), decision.plan);
  assert.equal((await f.apply(selected, decision)).outcome, 'saved');
});

const localPort = { skip: process.platform !== 'linux' && 'Linux playtest transport' };
const nativePort = { skip: localPort.skip || native.skip };
async function desktopSlot(t, options = {}) {
  const f = await fixture(t);
  const before = await save(f.store, entries);
  const selected = await f.select();
  const file = await f.perform(selected, 'progress-export');
  const directory = f.location('ipc');
  await fs.mkdir(directory, { mode: 0o700 });
  const input = { requestId: randomUUID(), buildId: selected.buildId, progressReviewId: selected.reviewId,
    transferRevision: file.summary.transferRevision };
  const writes = [];
  const bridge = createDesktopProgressExport({ directory, command: request => f.session.transfer(request), ...options });
  t.after(() => bridge.close());
  const dispatch = (body = input, alive) => bridge.dispatch(body, value => writes.push(value), alive);
  const read = async (sent = input.requestId) => {
    const peer = createConnection(path.join(directory, input.requestId.slice(0, 12)));
    await once(peer, 'connect');
    peer.write(sent.slice(0, 5)); peer.write(sent.slice(5));
    const chunks = [];
    for await (const chunk of peer) chunks.push(chunk);
    return Buffer.concat(chunks);
  };
  return { f, before, selected, file, input, writes, directory, bridge, dispatch, read };
}

test('native Lese export plan, authenticated desktop handoff and reviewed slot agree byte for byte', nativePort, async t => {
  const { f, before, selected, file, input, writes, directory, bridge, read } = await desktopSlot(t);
  const { service, grants } = previewProgressVM(t, { transfer: f.session.observeTransfer });
  const plan = await vmResult(service, exportQuery(selected));
  assert.deepEqual(plan, file.summary);
  assert.ok(grants);
  const token = 'd'.repeat(32);
  const route = createDesktopSession(token, { progressExport: bridge });
  const server = createServer((req, res) => { void route(req, res, req.url); });
  t.after(() => { server.closeAllConnections(); server.close(); });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const headers = { 'Content-Type': 'application/json', Cookie: 'viento-session=' + token, Origin: base };
  const post = (body, extra) => fetch(base + '/__desktop/progress-export', {
    method: 'POST', headers: { ...headers, ...extra }, body: JSON.stringify(body),
  });
  t.mock.method(console, 'log', line => { if (line.startsWith('VIENTO_EVENT ')) writes.push(JSON.parse(line.slice(13))); });
  assert.equal((await post(input, { Cookie: '' })).status, 401);
  assert.equal((await post(input, { Origin: 'http://other.invalid' })).status, 403);
  assert.equal((await post({ ...input, fileName: 'other' })).status, 400);
  assert.equal((await post({ ...input, text: 'other' })).status, 400);
  assert.equal(writes.length, 0);
  assert.equal((await post(input)).status, 204);
  assert.deepEqual(writes, [{ type: 'progress-export', requestId: input.requestId, transferRevision: plan.transferRevision,
    fileName: 'viento-studio-' + plan.transferRevision.slice(7, 19) + '.viento-progress.json' }]);
  const [entry] = await fs.readdir(directory);
  assert.equal((await fs.lstat(path.join(directory, entry))).isSocket(), true);
  const bytes = await read();
  assert.equal('sha256:' + digest(bytes), plan.transferRevision);
  assert.equal(bytes.length, plan.bytes);
  assert.equal(bytes.toString(), file.text);
  assert.deepEqual(await fs.readdir(directory), []);
  assert.equal((await post(input)).status, 409);
  assert.equal(writes.length, 1);
  assert.deepEqual(await f.store.read(), before);
  assert.deepEqual(await vmResult(service, exportQuery(selected)), plan);
});

test('changed slot or digest, concurrent request, invalid reader and expiry never release another copy', localPort, async t => {
  const { f, directory, input, dispatch, read, writes } = await desktopSlot(t, { timeout: 250 });
  await assert.rejects(dispatch({ ...input, requestId: randomUUID(), transferRevision: revision }), { statusCode: 409 });
  await assert.rejects(dispatch({ ...input, requestId: randomUUID() }, () => false), { statusCode: 409 });
  assert.deepEqual(writes, []);
  const first = dispatch();
  await assert.rejects(dispatch({ ...input, requestId: randomUUID() }), { statusCode: 409 });
  await first;
  assert.equal((await read(randomUUID())).length, 0);
  assert.deepEqual(await fs.readdir(directory), []);
  await new Promise(resolve => setImmediate(resolve));
  await dispatch({ ...input, requestId: randomUUID() });
  await new Promise(resolve => setTimeout(resolve, 320));
  assert.deepEqual(await fs.readdir(directory), []);
  await save(f.store, older);
  await assert.rejects(dispatch({ ...input, requestId: randomUUID() }));
  assert.equal(writes.length, 2);
});

test('private progress port refuses late and unowned publication and drains its socket on shutdown', localPort, async t => {
  const { directory, input, dispatch, bridge, writes } = await desktopSlot(t);
  await fs.chmod(directory, 0o755);
  await assert.rejects(dispatch({ ...input, requestId: randomUUID() }), { statusCode: 503 });
  await fs.chmod(directory, 0o700);
  await dispatch();
  assert.equal((await fs.readdir(directory)).length, 1);
  bridge.close(); bridge.close();
  await assert.rejects(dispatch({ ...input, requestId: randomUUID() }));
  assert.deepEqual(await fs.readdir(directory), []);
  assert.equal(writes.length, 1);
});


test('closing while the reviewed slot is being read suppresses the late result', localPort, async t => {
  let resume, mark;
  const gate = new Promise(resolve => { resume = resolve; });
  const started = new Promise(resolve => { mark = resolve; });
  const { bridge, dispatch, file, writes, directory } = await desktopSlot(t, {
    command: async () => { mark(); return gate; },
  });
  const pending = dispatch();
  await started;
  bridge.close();
  resume(file);
  await assert.rejects(pending, { statusCode: 409 });
  assert.deepEqual(writes, []);
  assert.deepEqual(await fs.readdir(directory), []);
});
