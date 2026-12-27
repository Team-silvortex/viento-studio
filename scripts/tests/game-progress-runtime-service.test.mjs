import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { request as httpRequest } from 'node:http';
import { connect } from 'node:net';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { startGameProgressRuntimeService } from '../lib/game-progress-runtime-service.mjs';
import { createGameProgressStore } from '../adapters/node-game-progress.mjs';
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const profile = () => ({ format: 'viento-game-progress-profile', schemaVersion: 1, gameId: id(1), assemblyId: id(2), slotId: 'main', contentVersion: 1,
  keys: ['empty', 'flag', 'score', 'text'] });
const anchor = () => ({ visitIndex: 1, sceneId: id(3), bindingId: id(4), instanceId: id(5), objectId: id(6), stateRevision: 4 });
const entries = () => [{ key: 'empty', value: '' }, { key: 'flag', value: false }, { key: 'score', value: 0 }, { key: 'text', value: '旅人 日本語 😀' }];
const load = { protocol: 1, operation: 'load' };
const inspect = { protocol: 1, operation: 'inspect' };
const save = (requestId = 1, expectedRevision = null, extra = {}) => ({ protocol: 1, operation: 'save', requestId, expectedRevision, anchor: anchor(), ...extra });
function deferred() { let resolve; const promise = new Promise(yes => { resolve = yes; }); return { promise, resolve }; }
async function until(condition) { for (let index = 0; index < 100; index++) { if (condition()) return; await delay(10); } assert.fail('Expected bounded asynchronous completion.'); }
async function fixture(t, options = {}) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-progress-runtime-')); t.after(() => fs.rm(root, { recursive: true, force: true }));
  const dataRoot = path.join(root, 'player-data'), selected = options.profile || profile(), calls = [];
  const capture = async (at, { signal }) => { calls.push({ anchor: at, signal }); return options.capture ? options.capture(at, signal) : entries(); };
  const service = await startGameProgressRuntimeService({ profile: selected, dataRoot,
    ...(options.onReceipts ? { onReceipts: options.onReceipts } : {}),
    ...(Object.hasOwn(options, 'expectedRevision') ? { expectedRevision: options.expectedRevision } : {}),
    ...(options.signal ? { signal: options.signal } : {}), ...(options.noCapture ? {} : { captureSelectedState: capture }) });
  t.after(() => service.close());
  const endpoint = service.environment.VIENTO_GAME_PROGRESS_ENDPOINT, token = service.environment.VIENTO_GAME_PROGRESS_TOKEN;
  const directory = path.join(dataRoot, 'game-progress', selected.gameId, selected.assemblyId, selected.slotId), target = path.join(directory, 'progress.json');
  async function send(body, { headers = {}, method = 'POST', suffix = '', raw } = {}) {
    const response = await fetch(endpoint + suffix, { method, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', ...headers },
      ...(method !== 'GET' ? { body: raw ?? JSON.stringify(body) } : {}) });
    return { status: response.status, cache: response.headers.get('cache-control'), body: await response.json() };
  }
  return { root, dataRoot, profile: selected, directory, target, calls, service, endpoint, token, send,
    store: createGameProgressStore({ profile: selected, dataRoot }) };
}

test('startup and authenticated missing inspection create no player data and capture no runtime state', async t => {
  const f = await fixture(t), response = await f.send(inspect);
  assert.equal(response.status, 200); assert.equal(response.cache, 'no-store'); assert.equal(response.body.protocol, 1); assert.equal(response.body.ok, true); assert.equal(response.body.snapshot.status, 'missing');
  assert.deepEqual(f.service.snapshot, response.body.snapshot); assert.ok(Object.isFrozen(f.service.snapshot)); assert.ok(Object.isFrozen(f.service.snapshot.identity));
  assert.match(f.token, /^[a-f0-9]{64}$/); assert.match(f.endpoint, /^http:\/\/127\.0\.0\.1:[0-9]+\/progress$/);
  assert.deepEqual(f.calls, []); assert.deepEqual(f.service.receipts(), []); await assert.rejects(fs.access(f.dataRoot), { code: 'ENOENT' });
  assert.doesNotMatch(JSON.stringify(response.body), new RegExp(f.token)); assert.doesNotMatch(JSON.stringify(response.body), /player-data|\/tmp\//);
});

test('only load reports the captured profile keys even for absent entries and cannot grant a write', async t => {
  const original = profile(), f = await fixture(t, { profile: original, noCapture: true });
  original.keys.splice(0, original.keys.length, 'other');
  const missing = await f.send(load);
  assert.deepEqual(missing.body, { protocol: 1, ok: true, snapshot: f.service.snapshot, keys: profile().keys });
  assert.equal(missing.body.snapshot.status, 'missing');
  assert.equal(missing.body.snapshot.identity.contentVersion, 1);
  assert.deepEqual((await f.send(inspect)).body, { protocol: 1, ok: true, snapshot: f.service.snapshot });
  assert.equal((await f.send({ ...load, keys: ['score'] })).status, 400);
  assert.equal((await f.send(save())).body.receipt.errorCode, 'game_progress_runtime_save_forbidden');
  await assert.rejects(fs.access(f.dataRoot), { code: 'ENOENT' });
});

test('arguments and profile are captured strictly before async startup without executing getters', async t => {
  let calls = 0;
  for (const key of ['profile', 'signal', 'captureSelectedState']) {
    const options = { profile: profile() }; Object.defineProperty(options, key, { enumerable: true, get() { calls++; return undefined; } });
    await assert.rejects(startGameProgressRuntimeService(options));
  }
  await assert.rejects(startGameProgressRuntimeService({ profile: profile(), path: '/tmp/unauthorized' }));
  await assert.rejects(startGameProgressRuntimeService({ profile: profile(), captureSelectedState: true }));
  assert.equal(calls, 0);
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-progress-runtime-capture-')); t.after(() => fs.rm(root, { recursive: true, force: true }));
  const raw = profile(), started = startGameProgressRuntimeService({ profile: raw, dataRoot: path.join(root, 'data') }); raw.slotId = 'changed'; raw.keys[0] = 'other';
  const service = await started; t.after(() => service.close()); assert.equal(service.snapshot.identity.slotId, 'main');
});

test('host token, loopback host, origin, exact endpoint and JSON content type are required before dispatch', async t => {
  const f = await fixture(t);
  for (const [options, status] of [
    [{ headers: { authorization: 'Bearer '+'0'.repeat(64) } }, 401], [{ headers: { authorization: '' } }, 401],
    [{ headers: { origin: 'http://elsewhere.invalid' } }, 403], [{ headers: { origin: '' } }, 403],
    [{ suffix: '?scope=other' }, 404], [{ suffix: '/' }, 404], [{ method: 'GET' }, 404],
    [{ headers: { 'content-type': 'text/plain' } }, 415],
  ]) {
    const result = await f.send(save(), options); assert.equal(result.status, status, JSON.stringify(options)); assert.equal(result.body.ok, false); assert.doesNotMatch(JSON.stringify(result.body), new RegExp(f.token));
  }
  for (const [headers, status] of [[{ host: 'localhost' }, 403], [{ authorization: [`Bearer ${f.token}`, `Bearer ${f.token}`] }, 401]]) {
    const result = await new Promise((resolve, reject) => {
      const client = httpRequest(f.endpoint, { method: 'POST', headers: { authorization: `Bearer ${f.token}`, 'content-type': 'application/json', ...headers } }, response => {
        let text = ''; response.setEncoding('utf8'); response.on('data', part => { text += part; }); response.on('end', () => resolve({ status: response.statusCode, body: JSON.parse(text) }));
      }); client.on('error', reject); client.end(JSON.stringify(save()));
    });
    assert.equal(result.status, status); assert.equal(result.body.ok, false);
  }
  assert.deepEqual(f.calls, []); assert.deepEqual(f.service.receipts(), []); await assert.rejects(fs.access(f.dataRoot), { code: 'ENOENT' });
  const response = await f.send(save()); assert.equal(response.body.receipt.status, 'saved'); assert.equal(f.calls.length, 1);
});

test('body shape, duplicate fields, malformed UTF-8 and 64 KiB budget never consume a save ID or select state', async t => {
  const f = await fixture(t);
  for (const value of [{ ...inspect, entries: [] }, { ...inspect, profile: profile() }, { ...save(), entries: entries() }, { ...save(), keys: ['score'] }, { ...save(), runtime: 'another' },
    { ...save(), requestId: 0 }, { ...save(), requestId: 65 }, { ...save(), requestId: '1' }, { ...save(), expectedRevision: '*' }, { ...save(), expectedRevision: undefined },
    { ...save(), anchor: { ...anchor(), stateRevision: 1025 } }, { ...save(), anchor: { ...anchor(), visitIndex: 0 } }, { ...save(), anchor: { ...anchor(), objectId: 'other' } },
    { ...save(), anchor: { ...anchor(), sourcePath: '/private' } }, { ...save(), protocol: 2 }]) {
    assert.equal((await f.send(value)).status, 400);
  }
  for (const raw of ['{"protocol":1,"protocol":1,"operation":"inspect"}', '{"protocol":1,"operation":"save","requestId":1,"expectedRevision":null,"anchor":'+JSON.stringify(anchor())+',"requestId":1}',
    '{"protocol":1,"operation":"inspect"} trailing', Buffer.from([255])]) {
    assert.equal((await f.send(null, { raw })).status, 400);
  }
  assert.equal((await f.send(null, { raw: ' '.repeat(65537) })).status, 413);
  assert.deepEqual(f.calls, []); assert.deepEqual(f.service.receipts(), []); await assert.rejects(fs.access(f.dataRoot), { code: 'ENOENT' });
  assert.equal((await f.send(save())).body.receipt.status, 'saved');
});

test('a host without a selected-state capture port denies all bounded save IDs without publishing', async t => {
  const f = await fixture(t, { noCapture: true });
  for (let requestId = 1; requestId <= 64; requestId++) {
    const result = await f.send(save(requestId)); assert.equal(result.body.ok, false); assert.equal(result.body.receipt.errorCode, 'game_progress_runtime_save_forbidden');
  }
  assert.equal(f.service.receipts().length, 64); assert.equal((await f.send(save(65))).status, 400);
  assert.equal((await f.send(save(1))).body.receipt.errorCode, 'game_progress_runtime_request_replayed'); assert.equal(f.service.receipts().length, 64);
  assert.equal((await f.send(inspect)).body.snapshot.status, 'missing'); await assert.rejects(fs.access(f.dataRoot), { code: 'ENOENT' });
});

test('only trusted selected state is saved with typed scalars, exact head progression and immutable receipts', async t => {
  const f = await fixture(t), saved = await f.send(save());
  assert.equal(saved.body.ok, true); assert.equal(saved.body.receipt.requestId, 1); assert.equal(saved.body.receipt.status, 'saved');
  const snapshot = await f.store.read(); assert.equal(snapshot.revision, saved.body.receipt.revision); assert.equal(snapshot.generation, 1); assert.deepEqual(snapshot.entries, entries());
  assert.equal(f.calls.length, 1); assert.deepEqual(f.calls[0].anchor, anchor()); assert.ok(Object.isFrozen(f.calls[0].anchor)); assert.ok(f.calls[0].signal instanceof AbortSignal);
  const next = await f.send(save(2, snapshot.revision)); assert.equal(next.body.receipt.status, 'saved'); assert.notEqual(next.body.receipt.revision, snapshot.revision);
  assert.equal((await f.store.read()).generation, 2); assert.equal((await fs.stat(f.target)).mode & 0o777, 0o600);
  const receipts = f.service.receipts(); assert.ok(Object.isFrozen(receipts)); assert.ok(Object.isFrozen(receipts[0])); assert.equal(receipts.length, 2);
  assert.doesNotMatch(JSON.stringify(receipts), /player-data|\/tmp\/|token|entries|旅人/);
  assert.equal(f.service.snapshot.status, 'missing'); // Startup identity is not silently rewritten.
});

test('capture output outside the profile or with invalid scalar values is refused without a disk publication', async t => {
  for (const selected of [[{ key: 'ungranted', value: 1 }], [{ key: 'score', value: {} }], [{ key: 'score', value: 0 }, { key: 'score', value: 1 }]]) {
    const f = await fixture(t, { capture: () => selected }); const result = await f.send(save());
    assert.equal(result.body.ok, false); assert.equal(result.body.receipt.status, 'rejected'); assert.equal(f.calls.length, 1);
    assert.equal((await f.store.read()).status, 'missing'); await assert.rejects(fs.access(f.dataRoot), { code: 'ENOENT' });
    assert.equal((await f.send(save())).body.receipt.errorCode, 'game_progress_runtime_request_replayed');
  }
});

test('concurrent and repeated request IDs cannot reselect or redispatch and consumed IDs never reappear', async t => {
  const entered = deferred(), selected = deferred(); const f = await fixture(t, { capture: () => { entered.resolve(); return selected.promise; } });
  const running = f.send(save()); await entered.promise;
  assert.equal((await f.send(save())).body.receipt.errorCode, 'game_progress_runtime_request_replayed');
  assert.equal((await f.send(save(2))).body.receipt.errorCode, 'game_progress_runtime_busy');
  selected.resolve(entries()); assert.equal((await running).body.receipt.status, 'saved'); assert.equal(f.calls.length, 1);
  assert.equal((await f.send(save(2))).body.receipt.errorCode, 'game_progress_runtime_request_replayed');
  assert.deepEqual(f.service.receipts().map(row => [row.requestId, row.status]), [[1, 'saved'], [2, 'rejected']]);
  assert.equal((await f.store.read()).generation, 1);
});

test('external save changes remain a CAS conflict even after inspection and do not silently refresh the session head', async t => {
  const f = await fixture(t), plan = await f.store.reviewSave({ expectedRevision: null, entries: entries() }); const other = await f.store.applySave({ proposal: plan });
  assert.equal((await f.send(inspect)).body.snapshot.revision, other.snapshot.revision);
  assert.deepEqual((await f.send(load)).body.snapshot, f.service.snapshot);
  assert.equal((await f.send({ ...load, requestId: 1 })).status, 400);
  const stale = await f.send(save(1)); assert.equal(stale.body.receipt.errorCode, 'game_progress_conflict');
  const refreshed = await f.send(save(2, other.snapshot.revision)); assert.equal(refreshed.body.receipt.errorCode, 'game_progress_conflict');
  assert.equal(f.calls.length, 1); assert.equal((await f.store.read()).generation, 1);
});

test('owner cancellation abandons a late capture and close waits for terminal receipts without writing', async t => {
  const controller = new AbortController(), entered = deferred(), selected = deferred();
  const f = await fixture(t, { signal: controller.signal, capture: () => { entered.resolve(); return selected.promise; } });
  const running = f.send(save()).catch(() => null); await entered.promise; controller.abort();
  await f.service.close(); await running;
  assert.deepEqual(f.service.receipts(), [{ requestId: 1, status: 'rejected', errorCode: 'game_progress_cancelled' }]);
  selected.resolve(entries()); await delay(10); await assert.rejects(fs.access(f.dataRoot), { code: 'ENOENT' });
  assert.equal(f.service.close(), f.service.close());
});

test('HTTP disconnect after capture admission does not cancel the run-owned save', async t => {
  const entered = deferred(), selected = deferred(); const f = await fixture(t, { capture: () => { entered.resolve(); return selected.promise; } });
  const client = httpRequest(f.endpoint, { method: 'POST', headers: { authorization: `Bearer ${f.token}`, 'content-type': 'application/json' } });
  client.on('error', () => {}); client.end(JSON.stringify(save())); await entered.promise; client.destroy(); selected.resolve(entries());
  await until(() => f.service.receipts().length === 1); assert.equal(f.service.receipts()[0].status, 'saved'); assert.equal((await f.store.read()).status, 'ready');
});

test('post-publication I/O failure is unknown, poisons further saves, and inspection does not redispatch', async t => {
  const f = await fixture(t), originalOpen = fs.open; let injected = false;
  t.mock.method(fs, 'open', function(file, ...args) {
    if (!injected && file === f.directory && existsSync(f.target)) { injected = true; return Promise.reject(Object.assign(new Error('private directory sync failed'), { code: 'EIO' })); }
    return originalOpen.call(this, file, ...args);
  });
  const result = await f.send(save()); assert.equal(injected, true); assert.deepEqual(result.body, { protocol: 1, ok: false, receipt: { requestId: 1, status: 'unknown', errorCode: 'game_progress_apply_unknown' } });
  const current = await f.store.read(); assert.equal(current.status, 'ready'); assert.deepEqual(current.entries, entries());
  assert.equal((await f.send(inspect)).body.snapshot.revision, current.revision);
  assert.equal((await f.send(save(2, current.revision))).body.receipt.errorCode, 'game_progress_runtime_outcome_unknown');
  assert.equal((await f.send(save(1))).body.receipt.errorCode, 'game_progress_runtime_request_replayed'); assert.equal(f.calls.length, 1); assert.equal((await f.store.read()).generation, 1);
});

test('owner cancellation after the actual rename retains an unknown receipt and the published checkpoint', async t => {
  const controller = new AbortController(), f = await fixture(t, { signal: controller.signal }), originalOpen = fs.open; let injected = false;
  t.mock.method(fs, 'open', function(file, ...args) {
    if (!injected && file === f.directory && existsSync(f.target)) { injected = true; controller.abort(); }
    return originalOpen.call(this, file, ...args);
  });
  const result = f.send(save()).catch(() => null); await until(() => injected); await f.service.close(); await result;
  assert.deepEqual(f.service.receipts(), [{ requestId: 1, status: 'unknown', errorCode: 'game_progress_apply_unknown' }]); assert.equal((await f.store.read()).status, 'ready');
});

test('close retires incomplete sockets and settles without receiving a full request body', async t => {
  const f = await fixture(t), url = new URL(f.endpoint), socket = connect(Number(url.port), '127.0.0.1'); socket.on('error', () => {}); await once(socket, 'connect');
  socket.write(`POST /progress HTTP/1.1\r\nHost: 127.0.0.1:${url.port}\r\nAuthorization: Bearer ${f.token}\r\nContent-Type: application/json\r\nContent-Length: 200\r\n\r\n{`);
  await delay(10); await f.service.close(); assert.deepEqual(f.service.receipts(), []); await assert.rejects(fs.access(f.dataRoot), { code: 'ENOENT' });
});

test('corrupt, foreign, incompatible and busy initial slots cannot become a running progress capability', async t => {
  for (const status of ['corrupt', 'foreign', 'incompatible', 'busy', 'interrupted']) {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-progress-runtime-blocked-')); t.after(() => fs.rm(root, { recursive: true, force: true }));
    const p = profile(), dataRoot = path.join(root, 'data'), directory = path.join(dataRoot, 'game-progress', p.gameId, p.assemblyId, p.slotId); await fs.mkdir(directory, { recursive: true });
    const target = path.join(directory, 'progress.json');
    if (status === 'corrupt') await fs.writeFile(target, 'opaque invalid bytes');
    else if (status === 'busy') await fs.writeFile(path.join(directory, '.progress.lock'), 'Unknown lock owner');
    else if (status === 'interrupted') await fs.writeFile(path.join(directory, '.progress-'+id(8)+'.tmp'), 'Unknown pending bytes');
    else {
      const store = createGameProgressStore({ profile: p, dataRoot }), proposal = await store.reviewSave({ expectedRevision: null, entries: entries() }); await store.applySave({ proposal });
      if (status === 'foreign') {
        // A foreign valid record is staged under this profile's path by an external actor.
        const foreign = { ...p, gameId: id(9) }, other = createGameProgressStore({ profile: foreign, dataRoot });
        const plan = await other.reviewSave({ expectedRevision: null, entries: entries() }); await other.applySave({ proposal: plan });
        await fs.copyFile(path.join(dataRoot, 'game-progress', foreign.gameId, foreign.assemblyId, foreign.slotId, 'progress.json'), target);
      } else p.contentVersion = 2;
    }
    const before = await fs.readdir(directory), bytes = await Promise.all(before.map(name => fs.readFile(path.join(directory, name))));
    await assert.rejects(startGameProgressRuntimeService({ profile: p, dataRoot }), { errorCode: 'game_progress_runtime_start_blocked' });
    assert.deepEqual(await fs.readdir(directory), before); assert.deepEqual(await Promise.all(before.map(name => fs.readFile(path.join(directory, name)))), bytes);
  }
});


test('an already cancelled owner cannot start a server or create a progress directory', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-progress-runtime-cancelled-')); t.after(() => fs.rm(root, { recursive: true, force: true }));
  const dataRoot = path.join(root, 'data'), controller = new AbortController(); controller.abort();
  await assert.rejects(startGameProgressRuntimeService({ profile: profile(), dataRoot, signal: controller.signal }), { errorCode: 'game_progress_cancelled' });
  await assert.rejects(fs.access(dataRoot), { code: 'ENOENT' });
});

test('a maximum legal 64 KiB save remains an exact inspect response within the 4 KiB envelope margin', async t => {
  const selected = [{ key: 'a', value: '\0'.repeat(4096) }, { key: 'b', value: '\0'.repeat(4096) }, { key: 'c', value: '\0'.repeat(2658)+'x'.repeat(5) }];
  const f = await fixture(t, { profile: { ...profile(), keys: ['a','b','c'] } });
  // A different portable writer can store values outside the runtime subset.
  const proposal = await f.store.reviewSave({ expectedRevision: null, entries: selected });
  const saved = await f.store.applySave({ proposal });
  assert.equal(saved.outcome, 'saved'); assert.equal((await fs.stat(f.target)).size, 65536);
  const response = await fetch(f.endpoint, { method: 'POST', headers: { authorization: `Bearer ${f.token}`, 'content-type': 'application/json' }, body: JSON.stringify(inspect) });
  assert.equal(response.status, 200); const text = await response.text(), bytes = Buffer.byteLength(text);
  assert.ok(bytes > 65536, 'The wire envelope is larger than its legal saved file.'); assert.ok(bytes <= 69632, 'The declared client margin admits the complete bounded envelope.');
  const result = JSON.parse(text); assert.equal(result.snapshot.status, 'ready'); assert.deepEqual(result.snapshot.entries, selected); assert.equal(result.snapshot.revision, saved.snapshot.revision);
});

test('load pins the original, lossless scalar snapshot even after another writer changes the slot', async t => {
  const selected = entries();
  selected[2].value = Number.MIN_VALUE;
  const f = await fixture(t, { capture: () => selected });
  const first = await f.send(save());
  await f.service.close();
  const service = await startGameProgressRuntimeService({ profile: f.profile, dataRoot: f.dataRoot });
  t.after(() => service.close());
  const proposal = await f.store.reviewSave({ expectedRevision: first.body.receipt.revision, entries: entries() });
  await f.store.applySave({ proposal });
  const response = await fetch(service.environment.VIENTO_GAME_PROGRESS_ENDPOINT, {
    method: 'POST', headers: { authorization: 'Bearer ' + service.environment.VIENTO_GAME_PROGRESS_TOKEN, 'content-type': 'application/json' },
    body: JSON.stringify(load),
  });
  const { snapshot, keys } = await response.json();
  assert.deepEqual(keys, f.profile.keys);
  assert.equal(Object.hasOwn(snapshot, 'keys'), false);
  assert.equal(snapshot.revision, first.body.receipt.revision);
  assert.equal(Buffer.from(snapshot.entries[2].numberBytes).readDoubleLE(), Number.MIN_VALUE);
  assert.deepEqual(snapshot.entries.filter(item => item.key !== 'score'), selected.filter(item => item.key !== 'score'));
  assert.equal((await f.store.read()).generation, 2);
});

test('unrepresentable runtime text refuses startup without altering portable progress', async t => {
  for (const text of ['one\0two', 'one\vtwo']) {
    const f = await fixture(t);
    const proposal = await f.store.reviewSave({ expectedRevision: null, entries: [{ key: 'text', value: text }] });
    const result = await f.store.applySave({ proposal });
    await assert.rejects(startGameProgressRuntimeService({ profile: f.profile, dataRoot: f.dataRoot }), { errorCode: 'game_progress_runtime_text_unsupported' });
    assert.deepEqual(await f.store.read(), result.snapshot);
  }
});

test('a checkpoint with unsupported text cannot replace a loadable record', async t => {
  let text = 'tab\tand new\nline';
  const f = await fixture(t, { capture: () => [{ key: 'text', value: text }] });
  const saved = await f.send(save());
  assert.equal(saved.body.receipt.status, 'saved');
  const before = await f.store.read();
  text = 'invalid\u0001data';
  const next = await f.send(save(2, before.revision));
  assert.equal(next.body.receipt.errorCode, 'game_progress_runtime_text_unsupported');
  assert.deepEqual(await f.store.read(), before);
  await f.service.close();
  const reopened = await startGameProgressRuntimeService({ profile: f.profile, dataRoot: f.dataRoot });
  t.after(() => reopened.close());
  assert.deepEqual(reopened.snapshot, before);
});

test('a pinned preview refuses stale missing and stale ready slots before opening a runtime', async t => {
  const f = await fixture(t, { expectedRevision: null });
  const first = (await f.send(save(1))).body.receipt;
  assert.equal(first.status, 'saved');
  const start = expectedRevision => startGameProgressRuntimeService({ profile: f.profile, dataRoot: f.dataRoot, expectedRevision });
  await assert.rejects(start(null), { errorCode: 'game_progress_conflict' });
  const matching = await start(first.revision);
  assert.equal(matching.snapshot.revision, first.revision);
  await matching.close();
  assert.equal((await f.send(save(2, first.revision))).body.receipt.status, 'saved');
  await assert.rejects(start(first.revision), { errorCode: 'game_progress_conflict' });
  await assert.rejects(start('abc'), { errorCode: 'game_progress_runtime_request_invalid' });
  await assert.rejects(start(undefined), { errorCode: 'game_progress_runtime_request_invalid' });
  assert.equal((await f.store.read()).generation, 2);
});

test('live receipt notifications are detached in commit order and a failing observer cannot reject an accepted save', async t => {
  const notices = [];
  const f = await fixture(t, { expectedRevision: null, onReceipts: rows => {
    notices.push(rows);
    if (notices.length === 1) throw Error('observer closed');
    return Promise.reject(Error('observer cancelled'));
  } });
  const first = (await f.send(save(8))).body.receipt;
  const second = (await f.send(save(2, first.revision))).body.receipt;
  assert.equal((await f.send(save(1))).body.receipt.status, 'rejected');
  assert.equal((await f.send(save(8))).body.receipt.status, 'rejected');
  await f.service.close();
  assert.equal(first.status, 'saved');
  assert.equal(second.status, 'saved');
  assert.equal((await f.store.read()).revision, second.revision);
  assert.ok(Object.isFrozen(notices[0]) && Object.isFrozen(notices[0][0]));
  assert.deepEqual(notices.map(result => result.map(row => row.requestId)), [[8], [8, 2], [8, 2, 1]]);
  assert.deepEqual(f.service.receipts().map(row => row.requestId), [1, 2, 8]);
});
