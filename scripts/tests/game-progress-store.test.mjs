import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createGameProgressStore } from '../adapters/node-game-progress.mjs';
import { createGameProgressRecord } from '../../engine/game-progress.mjs';
const id = n => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
const profile = () => ({ format: 'viento-game-progress-profile', schemaVersion: 1, gameId: id(1), assemblyId: id(2), slotId: 'main', contentVersion: 1, keys: ['best_score', 'flag', 'label'] });
const digest = text => createHash('sha256').update(text).digest('hex');
const entries = value => [{ key: 'best_score', value }];
const code = expected => error => error.errorCode === expected;
async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-progress-store-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const dataRoot = path.join(root, 'independent-data'), p = profile();
  const directory = path.join(dataRoot, 'game-progress', p.gameId, p.assemblyId, p.slotId);
  return { root, dataRoot, profile: p, directory, target: path.join(directory, 'progress.json'), store: createGameProgressStore({ dataRoot, profile: p }) };
}
async function save(store, value, commitId) {
  const snapshot = await store.read(), proposal = await store.reviewSave({ expectedRevision: snapshot.revision, entries: entries(value), ...(commitId ? { commitId } : {}) });
  return store.applySave({ proposal });
}

test('missing inspection and review create no storage; request getters never execute', async t => {
  const f = await fixture(t), p = f.profile;
  assert.equal((await f.store.read()).status, 'missing');
  const proposal = await f.store.reviewSave({ expectedRevision: null, entries: entries(0) });
  assert.equal(proposal.next.record.generation, 1);
  await assert.rejects(fs.access(f.dataRoot), { code: 'ENOENT' });
  let calls = 0; const options = { profile: p }; Object.defineProperty(options, 'dataRoot', { enumerable: true, get() { calls++; return f.dataRoot; } });
  assert.throws(() => createGameProgressStore(options), code('game_progress_request_invalid'));
  const request = { expectedRevision: null }; Object.defineProperty(request, 'entries', { enumerable: true, get() { calls++; return []; } });
  await assert.rejects(f.store.reviewSave(request), code('game_progress_request_invalid'));
  assert.equal(calls, 0);
});

test('save survives a new store, preserves scalar values, and uses private file permissions', async t => {
  const f = await fixture(t), values = [{ key: 'best_score', value: 0 }, { key: 'flag', value: false }, { key: 'label', value: '旅人🌿' }];
  const proposal = await f.store.reviewSave({ expectedRevision: null, entries: values }); values[0].value = 999;
  const receipt = await f.store.applySave({ proposal });
  assert.equal(receipt.outcome, 'saved'); assert.equal(receipt.snapshot.generation, 1);
  const relaunched = createGameProgressStore({ profile: f.profile, dataRoot: f.dataRoot }), snapshot = await relaunched.read();
  assert.deepEqual(snapshot.entries, [{ key: 'best_score', value: 0 }, { key: 'flag', value: false }, { key: 'label', value: '旅人🌿' }]);
  assert.equal(snapshot.revision, `sha256:${digest(await fs.readFile(f.target))}`);
  assert.deepEqual(await fs.readdir(f.directory), ['progress.json']);
  assert.equal((await fs.stat(f.target)).mode & 0o777, 0o600);
  assert.equal((await fs.stat(f.directory)).mode & 0o777, 0o700);
  assert.equal('path' in snapshot, false); assert.equal('text' in snapshot, false);
});

test('full-entry replacement, exact CAS and one-use local proposal authority remain distinct', async t => {
  const f = await fixture(t), other = createGameProgressStore({ profile: f.profile, dataRoot: f.dataRoot });
  const a = await f.store.reviewSave({ expectedRevision: null, entries: entries(1) });
  const stale = await other.reviewSave({ expectedRevision: null, entries: entries(2) });
  await assert.rejects(other.applySave({ proposal: a }), code('game_progress_proposal_invalid'));
  await assert.rejects(f.store.applySave({ proposal: JSON.parse(JSON.stringify(a)) }), code('game_progress_proposal_invalid'));
  await f.store.applySave({ proposal: a });
  await assert.rejects(f.store.applySave({ proposal: a }), code('game_progress_proposal_invalid'));
  await assert.rejects(other.applySave({ proposal: stale }), code('game_progress_conflict'));
  await assert.rejects(other.applySave({ proposal: stale }), code('game_progress_proposal_invalid'));
  const previous = await f.store.read(), replacement = await f.store.reviewSave({ expectedRevision: previous.revision, entries: [] });
  const result = await f.store.applySave({ proposal: replacement });
  assert.equal(result.snapshot.generation, 2); assert.deepEqual(result.snapshot.entries, []);
  assert.notEqual(result.snapshot.revision, previous.revision);
});

test('BOM bytes participate in revision; external addition invalidates an old CAS', async t => {
  const f = await fixture(t); await save(f.store, 1);
  const before = await f.store.read(), proposal = await f.store.reviewSave({ expectedRevision: before.revision, entries: entries(2) });
  const bytes = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), await fs.readFile(f.target)]); await fs.writeFile(f.target, bytes);
  const after = await f.store.read(); assert.equal(after.status, 'ready'); assert.deepEqual(after.entries, before.entries);
  assert.equal(after.revision, `sha256:${digest(bytes)}`); assert.notEqual(after.revision, before.revision);
  await assert.rejects(f.store.applySave({ proposal }), code('game_progress_conflict'));
  assert.deepEqual(await fs.readFile(f.target), bytes);
});

for (const status of ['corrupt', 'foreign', 'incompatible', 'invalid-utf8', 'oversized']) test(`${status} bytes remain opaque and cannot be overwritten`, async t => {
  const f = await fixture(t); await fs.mkdir(f.directory, { recursive: true }); let bytes;
  if (status === 'foreign' || status === 'incompatible') {
    const p = { ...f.profile, ...(status === 'foreign' ? { gameId: id(9) } : { contentVersion: 2 }) };
    bytes = Buffer.from((await createGameProgressRecord({ profile: p, commitId: id(3), generation: 1, entries: entries(7) }, { digest })).text);
  } else bytes = status === 'corrupt' ? Buffer.from('{broken') : status === 'oversized' ? Buffer.alloc(65537, 32) : Buffer.from([0xc3, 0x28]);
  await fs.writeFile(f.target, bytes);
  const snapshot = await f.store.read(); assert.equal(snapshot.status, ['foreign', 'incompatible'].includes(status) ? status : 'corrupt');
  assert.deepEqual(snapshot.entries, []); assert.equal(snapshot.generation, null);
  assert.equal(snapshot.revision, status === 'oversized' ? null : `sha256:${digest(bytes)}`);
  await assert.rejects(f.store.reviewSave({ expectedRevision: snapshot.revision, entries: [] }), code('game_progress_blocked'));
  assert.deepEqual(await fs.readFile(f.target), bytes);
});

for (const phase of ['after-lock', 'after-temp-sync', 'before-publish']) test(`failure at ${phase} preserves last good bytes and removes only owned working files`, async t => {
  const f = await fixture(t); await save(f.store, 1); const old = await fs.readFile(f.target);
  const store = createGameProgressStore({ profile: f.profile, dataRoot: f.dataRoot, fault(at) { if (at === phase) throw new Error('injected pre-publication failure'); } });
  const proposal = await store.reviewSave({ expectedRevision: (await store.read()).revision, entries: entries(2) });
  await assert.rejects(store.applySave({ proposal }), code('game_progress_storage_unavailable'));
  assert.deepEqual(await fs.readFile(f.target), old); assert.deepEqual(await fs.readdir(f.directory), ['progress.json']);
  await assert.rejects(store.applySave({ proposal }), code('game_progress_proposal_invalid'));
  assert.equal((await save(f.store, 3)).snapshot.generation, 2);
});

for (const phase of ['after-publish', 'after-directory-sync', 'before-receipt']) test(`failure at ${phase} returns unknown; reread discovers commit without replay`, async t => {
  const f = await fixture(t); await save(f.store, 1);
  const store = createGameProgressStore({ profile: f.profile, dataRoot: f.dataRoot, fault(at) { if (at === phase) throw new Error('injected post-publication failure'); } });
  const proposal = await store.reviewSave({ expectedRevision: (await store.read()).revision, entries: entries(2) });
  const receipt = await store.applySave({ proposal }); assert.equal(receipt.outcome, 'unknown'); assert.equal(receipt.errorCode, 'game_progress_apply_unknown');
  assert.equal(receipt.commitId, proposal.next.record.commitId); assert.equal('snapshot' in receipt, false);
  const latest = await f.store.read(); assert.equal(latest.status, 'ready'); assert.equal(latest.generation, 2); assert.deepEqual(latest.entries, entries(2));
  await assert.rejects(store.applySave({ proposal }), code('game_progress_proposal_invalid'));
});

for (const scheduled of [false, true]) test(`${scheduled ? 'scheduled' : 'immediate'} cancellation before publication cannot commit`, async t => {
  const f = await fixture(t); await save(f.store, 1); const old = await fs.readFile(f.target), controller = new AbortController();
  const store = createGameProgressStore({ profile: f.profile, dataRoot: f.dataRoot, fault(phase) {
    if (phase === 'before-publish') { if (scheduled) setImmediate(() => controller.abort()); else controller.abort(); }
  } });
  const proposal = await store.reviewSave({ expectedRevision: (await store.read()).revision, entries: entries(2) });
  await assert.rejects(store.applySave({ proposal, signal: controller.signal }), code('game_progress_cancelled'));
  assert.deepEqual(await fs.readFile(f.target), old); assert.deepEqual(await fs.readdir(f.directory), ['progress.json']);
});

test('already cancelled read and apply do not create storage; cancellation after publication returns unknown', async t => {
  const f = await fixture(t), controller = new AbortController(); controller.abort();
  await assert.rejects(f.store.read({ signal: controller.signal }), code('game_progress_cancelled'));
  const proposal = await f.store.reviewSave({ expectedRevision: null, entries: [] });
  await assert.rejects(f.store.applySave({ proposal, signal: controller.signal }), code('game_progress_cancelled'));
  await assert.rejects(fs.access(f.dataRoot), { code: 'ENOENT' });
  const later = new AbortController(), store = createGameProgressStore({ profile: f.profile, dataRoot: f.dataRoot, fault(phase) { if (phase === 'after-publish') later.abort(); } });
  const p = await store.reviewSave({ expectedRevision: null, entries: entries(5) });
  assert.equal((await store.applySave({ proposal: p, signal: later.signal })).outcome, 'unknown');
  assert.equal((await f.store.read()).generation, 1);
});

test('scheduled cancellation during receipt cleanup returns unknown and the confirmed commit can only be reread', async t => {
  const f = await fixture(t), controller = new AbortController();
  const store = createGameProgressStore({ profile: f.profile, dataRoot: f.dataRoot, fault(phase) {
    if (phase === 'before-receipt') setImmediate(() => controller.abort());
  } });
  const proposal = await store.reviewSave({ expectedRevision: null, entries: entries(8) });
  const result = await store.applySave({ proposal, signal: controller.signal });
  assert.equal(controller.signal.aborted, true); assert.equal(result.outcome, 'unknown');
  assert.equal(result.commitId, proposal.next.record.commitId); assert.equal('snapshot' in result, false);
  assert.equal((await f.store.read()).revision, proposal.next.revision); assert.deepEqual((await f.store.read()).entries, entries(8));
  await assert.rejects(store.applySave({ proposal }), code('game_progress_proposal_invalid'));
  assert.deepEqual(await fs.readdir(f.directory), ['progress.json']);
});

const workerSource = `
const {createGameProgressStore}=await import(process.argv[1]);
const store=createGameProgressStore({dataRoot:process.argv[2],profile:JSON.parse(process.argv[3])});
const proposal=await store.reviewSave({expectedRevision:null,entries:[{key:'best_score',value:Number(process.argv[4])}]});
process.stdout.write('REVIEWED\\n'); await new Promise(resolve=>process.stdin.once('data',resolve));
try {const result=await store.applySave({proposal});process.stdout.write(JSON.stringify({outcome:result.outcome})+'\\n');}
catch(error){process.stdout.write(JSON.stringify({errorCode:error.errorCode})+'\\n');}
process.stdin.destroy();`;
function worker(t, args, source = workerSource) {
  const child = spawn(process.execPath, ['--input-type=module', '-e', source, ...args], { stdio: ['pipe', 'pipe', 'pipe'] });
  t.after(() => { if (child.exitCode === null && !child.killed) child.kill('SIGKILL'); });
  let stdout = '', stderr = '', readyResolve, readyReject;
  const ready = new Promise((resolve, reject) => { readyResolve = resolve; readyReject = reject; });
  child.stdout.on('data', data => { stdout += data; if (stdout.includes('REVIEWED\n')) readyResolve(); }); child.stderr.on('data', data => { stderr += data; });
  const done = new Promise((resolve, reject) => { child.once('error', error => { readyReject(error); reject(error); }); child.once('close', (exitCode, signal) => { if (!stdout.includes('REVIEWED\n')) readyReject(new Error(stderr || 'worker did not review')); resolve({ exitCode, signal, stdout, stderr }); }); });
  return { child, ready, done };
}

test('separate Node processes racing one missing revision yield one commit and one conflict', { timeout: 20000 }, async t => {
  const f = await fixture(t), url = new URL('../adapters/node-game-progress.mjs', import.meta.url).href;
  const a = worker(t, [url, f.dataRoot, JSON.stringify(f.profile), '11']), b = worker(t, [url, f.dataRoot, JSON.stringify(f.profile), '22']);
  await Promise.all([a.ready, b.ready]); a.child.stdin.end('go'); b.child.stdin.end('go');
  const results = await Promise.all([a.done, b.done]);
  for (const result of results) assert.equal(result.exitCode, 0, result.stderr);
  const outcomes = results.map(result => JSON.parse(result.stdout.trim().split('\n').at(-1)));
  assert.equal(outcomes.filter(x => x.outcome === 'saved').length, 1); assert.equal(outcomes.filter(x => x.errorCode === 'game_progress_conflict').length, 1);
  const snapshot = await f.store.read(); assert.equal(snapshot.generation, 1); assert.ok([11, 22].includes(snapshot.entries[0].value));
  assert.deepEqual(await fs.readdir(f.directory), ['progress.json']);
});

test('SIGKILL after temp sync preserves old bytes and leaves an unknown lock busy without recovery', { timeout: 20000 }, async t => {
  const f = await fixture(t); await save(f.store, 1); const old = await fs.readFile(f.target);
  const source = `const {createGameProgressStore}=await import(process.argv[1]); const store=createGameProgressStore({dataRoot:process.argv[2],profile:JSON.parse(process.argv[3]),fault(phase){if(phase==='after-temp-sync')process.kill(process.pid,'SIGKILL');}}); const current=await store.read(); const proposal=await store.reviewSave({expectedRevision:current.revision,entries:[{key:'best_score',value:99}]});process.stdout.write('REVIEWED\\n');await store.applySave({proposal});`;
  const w = worker(t, [new URL('../adapters/node-game-progress.mjs', import.meta.url).href, f.dataRoot, JSON.stringify(f.profile)], source);
  await w.ready; const result = await w.done; assert.equal(result.signal, 'SIGKILL');
  assert.deepEqual(await fs.readFile(f.target), old); assert.equal((await f.store.read()).status, 'busy');
  const names = await fs.readdir(f.directory); assert.ok(names.includes('.progress.lock')); assert.ok(names.some(name => name.endsWith('.tmp')));
  const recovery = await f.store.reviewRecovery(); assert.equal(recovery.recoverable, false); assert.equal(recovery.snapshot.status, 'busy');
  await assert.rejects(f.store.applyRecovery(), code('game_progress_recovery_unavailable'));
  assert.deepEqual(await fs.readdir(f.directory), names); assert.deepEqual(await fs.readFile(f.target), old);
});
