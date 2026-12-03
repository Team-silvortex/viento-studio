import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHash, randomUUID } from 'node:crypto';
import { createWorldSnapshotReader } from '../lib/world-snapshot-reader.mjs';
import { readWorldSnapshot } from '../adapters/node-world-projection.mjs';
import { queryWorldProjection } from '../../engine/world-query.mjs';
import { write } from './helpers.mjs';

const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
const snapshot = generation => ({ source: { documents: [{ sourcePath: 'documents/source.md', content: '# Exact\r\n', record: { extension: { values: [generation, -0] } } }] }, projection: { world: { revision: 'read-' + generation }, objects: [] } });
const invalid = run => assert.throws(run, error => error instanceof TypeError && error.errorCode === 'world_snapshot_reader_invalid');
const rejects = promise => assert.rejects(promise, { errorCode: 'world_snapshot_reader_invalid' });
function canonicalResolutionBarrier(t, count) {
  const original = fs.realpath, reached = deferred(); let resolutions = 0;
  t.mock.method(fs, 'realpath', async function(...args) {
    const result = await original.apply(fs, args);
    // Deliver the barrier after this root-resolution continuation, so the
    // caller's read can join the active capture before a test releases it.
    if (++resolutions === count) queueMicrotask(() => reached.resolve());
    return result;
  });
  return reached.promise;
}
async function temporary(t) { const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-world-reader-')); t.after(() => fs.rm(root, { recursive: true, force: true })); return root; }
async function author(t, version = 3) {
  const root = await temporary(t), fixture = JSON.parse(await fs.readFile(new URL(`fixtures/predecessor/v${version}.json`, import.meta.url), 'utf8'));
  for (const [file, content] of Object.entries(fixture.files)) await write(root, file, content);
  return { root, fixture };
}
async function tree(root) {
  const entries = [];
  for (const row of await fs.readdir(root, { recursive: true, withFileTypes: true })) if (row.isFile()) {
    const file = path.join(row.parentPath || row.path, row.name); entries.push([path.relative(root, file), createHash('sha256').update(await fs.readFile(file)).digest('hex')]);
  }
  return Object.fromEntries(entries.sort(([a], [b]) => a.localeCompare(b)));
}

test('equivalent concurrent readers share one capture and one detached immutable observation', async t => {
  const root = await temporary(t), canonical = await fs.realpath(root), gate = deferred(), entered = deferred(), raw = snapshot(1), joined = canonicalResolutionBarrier(t, 2); let captures = 0;
  const read = createWorldSnapshotReader(root, { capture: async capturedRoot => { captures++; assert.equal(capturedRoot, canonical); entered.resolve(); return gate.promise; } });
  const first = read(root); await entered.promise; const second = read(path.join(root, '.'));
  await joined; gate.resolve(raw);
  const [a, b] = await Promise.all([first, second]); assert.equal(captures, 1); assert.equal(a, b); assert.notEqual(a, raw); assert.deepEqual(a, raw);
  assert.ok(Object.isFrozen(read)); assert.ok(Object.isFrozen(a.source.documents[0].record.extension.values));
});
test('settled captures are evicted before consumers can start another read', async t => {
  const root = await temporary(t); let captures = 0;
  const read = createWorldSnapshotReader(root, { capture: () => snapshot(++captures) });
  const first = await read(), second = await read(root); assert.equal(captures, 2); assert.notEqual(first, second); assert.equal(second.projection.world.revision, 'read-2');
  const third = await read().then(() => read()); assert.equal(captures, 4); assert.equal(third.projection.world.revision, 'read-4');
});
test('a shared rejection retains its error and evicts the failed capture for retry', async t => {
  const root = await temporary(t), gate = deferred(), entered = deferred(), joined = canonicalResolutionBarrier(t, 2), failure = Object.assign(new Error('source changed'), { errorCode: 'world_read_conflict' }); let captures = 0;
  const read = createWorldSnapshotReader(root, { capture: () => { captures++; if (captures === 1) { entered.resolve(); return gate.promise; } return snapshot(captures); } });
  const first = read(); await entered.promise; const second = read(); await joined;
  const results = Promise.allSettled([first, second]); gate.reject(failure); const settled = await results;
  assert.equal(captures, 1); assert.ok(settled.every(row => row.status === 'rejected' && row.reason === failure));
  assert.equal((await read()).projection.world.revision, 'read-2');
});
test('synchronous capture exceptions are evicted without changing their error class', async t => {
  const root = await temporary(t), failure = new Error('capture unavailable'); let captures = 0;
  const read = createWorldSnapshotReader(root, { capture: () => { if (++captures === 1) throw failure; return snapshot(captures); } });
  await assert.rejects(read(), error => error === failure); assert.equal((await read()).projection.world.revision, 'read-2');
});
test('host factories, fixed roots and trusted capture policies never share a global cache', async t => {
  const root = await temporary(t), other = await temporary(t), gate = deferred(); let callsA = 0, callsB = 0;
  const policyA = async () => { callsA++; return gate.promise; }, policyB = async () => { callsB++; return gate.promise; };
  const readers = [createWorldSnapshotReader(root, { capture: policyA }), createWorldSnapshotReader(root, { capture: policyA }),
    createWorldSnapshotReader(root, { capture: policyB }), createWorldSnapshotReader(other, { capture: policyA })];
  const pending = readers.map(read => read()); await new Promise(resolve => setImmediate(resolve)); await new Promise(resolve => setImmediate(resolve)); gate.resolve(snapshot(1));
  const values = await Promise.all(pending); assert.equal(callsA, 3); assert.equal(callsB, 1); assert.equal(new Set(values).size, 4);
  await rejects(readers[0](other));
});
test('mutating any shared nested data is denied and capture-owned data remains independently mutable', async t => {
  const root = await temporary(t), raw = snapshot(1), read = createWorldSnapshotReader(root, { capture: () => raw }), value = await read();
  assert.throws(() => { value.source.documents[0].content = 'changed'; }, TypeError);
  assert.throws(() => value.source.documents[0].record.extension.values.push(2), TypeError);
  assert.throws(() => Object.setPrototypeOf(value.projection.world, {}), TypeError);
  assert.equal(Object.isFrozen(raw.source.documents), false); raw.source.documents[0].content = 'capture-only'; raw.source.documents[0].record.extension.values.push(3);
  assert.equal(value.source.documents[0].content, '# Exact\r\n'); assert.deepEqual(value.source.documents[0].record.extension.values, [1, -0]);
  const descriptor = Object.getOwnPropertyDescriptor(value.source.documents[0], 'content'); assert.equal(descriptor.writable, false); assert.equal(descriptor.configurable, false);
});
test('plain null-prototype data and property spelling survive detachment without prototype setters', async t => {
  const root = await temporary(t), raw = snapshot(1), extra = Object.create(null); Object.defineProperty(extra, '__proto__', { value: { keep: true }, enumerable: true });
  Object.defineProperty(raw, 'hidden', { value: extra, enumerable: false }); raw.source.value = undefined;
  const value = await createWorldSnapshotReader(root, { capture: () => raw })();
  assert.equal(Object.getPrototypeOf(value.hidden), null); assert.equal(value.hidden.__proto__.keep, true); assert.ok(Object.isFrozen(value.hidden.__proto__));
  assert.equal(Object.getOwnPropertyDescriptor(value, 'hidden').enumerable, false); assert.ok(Object.hasOwn(value.source, 'value'));
});
test('accessors and mutable host handles are rejected without executing getters or serializers', async t => {
  const root = await temporary(t); let calls = 0;
  for (const extra of [new Map([['key', 1]]), new Set([1]), new Date(), Buffer.from('bytes'), () => { calls++; }, Symbol('handle')]) {
    await assert.rejects(createWorldSnapshotReader(root, { capture: () => ({ ...snapshot(1), extra }) })(), { errorCode: 'world_snapshot_data_invalid' });
  }
  const raw = snapshot(1); Object.defineProperty(raw.source, 'getter', { enumerable: true, get() { calls++; return {}; } });
  await assert.rejects(createWorldSnapshotReader(root, { capture: () => raw })(), { errorCode: 'world_snapshot_data_invalid' });
  await assert.rejects(createWorldSnapshotReader(root, { capture: () => ({ ...snapshot(1), toJSON() { calls++; return {}; } }) })(), { errorCode: 'world_snapshot_data_invalid' });
  assert.equal(calls, 0);
});
test('strict factory and read inputs cannot alter root, policy or cancellation through request options', async t => {
  const root = await temporary(t); let calls = 0;
  for (const badRoot of ['', null, {}, new String(root), root + '\0']) invalid(() => createWorldSnapshotReader(badRoot));
  for (const options of [null, [], 1, { extra: true }, { capture: 1 }, Object.assign(Object.create({ inherited: true }), { capture: () => snapshot(1) })]) invalid(() => createWorldSnapshotReader(root, options));
  const options = {}; Object.defineProperty(options, 'capture', { enumerable: true, get() { calls++; return () => snapshot(1); } }); invalid(() => createWorldSnapshotReader(root, options));
  const read = createWorldSnapshotReader(root, { capture: () => { calls++; return snapshot(1); } });
  for (const argument of [null, {}, new String(root), root + '\0']) await rejects(read(argument));
  await rejects(read(root, { signal: new AbortController().signal })); assert.equal(calls, 0);
});
test('one cancelled consumer does not cancel a shared capture or acquire its late result', async t => {
  const root = await temporary(t), gate = deferred(), entered = deferred(), joined = canonicalResolutionBarrier(t, 2), controller = new AbortController(); let captures = 0, applied = 0;
  const read = createWorldSnapshotReader(root, { capture: () => { captures++; entered.resolve(); return gate.promise; } });
  const first = read().then(value => { if (!controller.signal.aborted) applied++; return value; }); await entered.promise;
  const second = read(); await joined; controller.abort(); gate.resolve(snapshot(1));
  const [a, b] = await Promise.all([first, second]); assert.equal(captures, 1); assert.equal(a, b); assert.equal(applied, 0); assert.equal(b.projection.world.revision, 'read-1');
});
for (const version of [1, 2, 3]) test(`real v${version} World reads preserve direct results, bytes and diagnostic provenance`, async t => {
  const { root } = await author(t, version), before = await tree(root), direct = await readWorldSnapshot(root), read = createWorldSnapshotReader(root);
  const values = await Promise.all([read(root), read(root)]); assert.deepEqual(values[0], direct); assert.equal(values[0], values[1]);
  assert.ok(Object.isFrozen(values[0].source.documents[0].descriptor)); assert.deepEqual(await tree(root), before);
});
test('later reads detect same-size external edits with restored timestamps rather than reuse a completed revision', async t => {
  const { root, fixture } = await author(t), read = createWorldSnapshotReader(root), first = await read(), file = path.join(root, fixture.sourcePath), stat = await fs.stat(file), old = await fs.readFile(file, 'utf8');
  const next = old.replace('100', '101'); assert.notEqual(next, old); assert.equal(Buffer.byteLength(next), Buffer.byteLength(old));
  await fs.writeFile(file, next); await fs.utimes(file, stat.atime, stat.mtime); const afterManualEdit = await tree(root), second = await read();
  assert.notEqual(second.projection.world.revision, first.projection.world.revision);
  assert.throws(() => queryWorldProjection(second.projection, { command: 'world.inspect', expectedRevision: first.projection.world.revision }), { errorCode: 'world_revision_conflict' });
  assert.equal(first.source.documents.find(row => row.sourcePath === fixture.sourcePath).content, old); assert.deepEqual(await tree(root), afterManualEdit);
});
test('resource availability is refreshed even when saved World revision remains identical', async t => {
  const { root } = await author(t), read = createWorldSnapshotReader(root), first = await read(); await fs.rm(path.join(root, 'assets/reference.svg'));
  const second = await read(); assert.equal(second.projection.world.revision, first.projection.world.revision);
  assert.equal(first.projection.resources[0].availability, 'present-unverified'); assert.equal(second.projection.resources[0].availability, 'missing');
});
test('concurrent captures keep the original same-size content recheck and recover after conflict', async t => {
  const { root, fixture } = await author(t), file = path.join(root, fixture.sourcePath), stat = await fs.stat(file), original = fs.readFile; let sourceReads = 0, captures = 0;
  const mocked = t.mock.method(fs, 'readFile', async function(target, ...args) { const value = await original.call(fs, target, ...args); if (String(target) === file && ++sourceReads === 1) { await fs.writeFile(file, String(value).replace('100', '101')); await fs.utimes(file, stat.atime, stat.mtime); } return value; });
  const read = createWorldSnapshotReader(root, { capture: capturedRoot => { captures++; return readWorldSnapshot(capturedRoot); } });
  const results = await Promise.allSettled([read(), read()]); mocked.mock.restore();
  assert.equal(captures, 1); assert.ok(sourceReads >= 2); assert.ok(results.every(row => row.status === 'rejected' && row.reason.errorCode === 'world_read_conflict'));
  assert.equal((await read()).source.documents.find(row => row.sourcePath === fixture.sourcePath).content.includes('101'), true); assert.equal(captures, 2);
});
test('pending transaction fences block readers and do not leave a rejected observation cached', async t => {
  const { root } = await author(t), active = path.join(root, '.viento/world-transactions/active'), read = createWorldSnapshotReader(root); await fs.mkdir(active, { recursive: true });
  const results = await Promise.allSettled([read(), read()]); assert.ok(results.every(row => row.status === 'rejected' && row.reason.errorCode === 'world_recovery_required'));
  await fs.rm(active, { recursive: true }); const value = await read(); assert.ok(value.projection.world.revision.startsWith('sha256:'));
});
test('a transaction fence completed during capture is still rejected before publication', async t => {
  const { root, fixture } = await author(t), file = path.join(root, fixture.sourcePath), original = fs.readFile; let changed = false;
  const receipt = { format: 'viento-transaction-receipt', schemaVersion: 1, transactionId: randomUUID(), state: 'committed', worldId: 'world:test', proposalId: 'proposal:' + 'a'.repeat(64), baseRevision: 'sha256:' + 'b'.repeat(64), revision: 'sha256:' + 'c'.repeat(64) };
  const mocked = t.mock.method(fs, 'readFile', async function(target, ...args) { const value = await original.call(fs, target, ...args); if (String(target) === file && !changed) { changed = true; await write(root, '.viento/world-transactions/head.json', JSON.stringify(receipt)); } return value; });
  const read = createWorldSnapshotReader(root); await assert.rejects(read(), { errorCode: 'world_read_conflict' }); mocked.mock.restore();
  assert.equal(changed, true); assert.ok((await read()).projection.world.revision.startsWith('sha256:'));
});
test('a bound host symlink is re-resolved for each capture and cannot return the old root after retargeting', async t => {
  if (process.platform === 'win32') { t.skip('directory symlink setup requires local permission'); return; }
  const container = await temporary(t), a = path.join(container, 'a'), b = path.join(container, 'b'), link = path.join(container, 'host'); await fs.mkdir(a); await fs.mkdir(b); await fs.symlink(a, link, 'dir');
  const gate = deferred(), entered = deferred(), seen = [], read = createWorldSnapshotReader(link, { capture: target => { seen.push(target); if (target === a) { entered.resolve(); return gate.promise; } return snapshot(2); } });
  const first = read(link); await entered.promise; await fs.unlink(link); await fs.symlink(b, link, 'dir'); const second = await read();
  assert.equal(second.projection.world.revision, 'read-2'); const rejected = assert.rejects(first, { errorCode: 'world_read_conflict' }); gate.resolve(snapshot(1)); await rejected;
  assert.deepEqual(seen, [a, b]); assert.equal((await read()).projection.world.revision, 'read-2'); assert.deepEqual(seen, [a, b, b]);
});
test('unavailable roots do not start a capture or prevent recovery when the host path returns', async t => {
  const parent = await temporary(t), root = path.join(parent, 'author'); let captures = 0;
  const read = createWorldSnapshotReader(root, { capture: () => { captures++; return snapshot(captures); } }); await assert.rejects(read(), { errorCode: 'world_unavailable' }); assert.equal(captures, 0);
  await fs.mkdir(root); assert.equal((await read()).projection.world.revision, 'read-1');
});
