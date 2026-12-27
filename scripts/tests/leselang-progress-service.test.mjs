import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { createNodeOperationHost } from '../vendor/leselang/node/index.js';
import { createLeselangProgressService } from '../lib/leselang-progress-service.mjs';
import { createLeselangService } from '../lib/leselang-service.mjs';
import { createNodeLeselangRuntime } from '../lib/leselang-runtime.mjs';
import { gameProgressSnapshot } from '../../engine/game-progress.mjs';
import { createGameProgressTransfer, planGameProgressImport } from '../../engine/game-progress-transfer.mjs';
import { createGameProgressStore } from '../adapters/node-game-progress.mjs';
import { runLeselang } from '../leselang.mjs';
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, revision = 'sha256:'+'a'.repeat(64);
const identity = () => ({ gameId: id(1), assemblyId: id(2), slotId: 'default', contentVersion: 1 });
const snapshot = () => ({ format: 'viento-game-progress-snapshot', schemaVersion: 1, identity: identity(), status: 'ready', revision, generation: 1,
  entries: [{ key: 'empty', value: '' }, { key: 'false', value: false }, { key: 'text', value: '日本語 😀\r\n' }, { key: 'zero', value: 0 }], diagnostics: [] });
const input = (source = 'fn main() = studio.progress.summary()', extra = {}) => ({ scope: 'game-progress', expectedIdentity: identity(), expectedRevision: revision, source, arguments: {}, ...extra });
const catalog = () => ({ scope: 'game-progress', identity: identity() });
const errorCode = code => error => error.errorCode === code;
const callbackError = code => error => error.errorCode === code || error.errorCode === 'leselang_execution_failed' && error.payload?.diagnostics?.some(d => d.code === code);
const worker = process.env.VIENTO_LESELANG_TEST_WORKER;
const available = typeof worker === 'string' && path.isAbsolute(worker) && await fs.access(worker, fs.constants.X_OK).then(() => true, () => false);
const native = { skip: !available ? 'Set VIENTO_LESELANG_TEST_WORKER to run the actual Rust compiler and VM.' : false };
const describe = () => ({ id: 'native-worker', profile: 'lese.operations', available: true, protocolVersion: 4 });
function deferred() { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }
function fakeRuntime(options = {}) {
  return { describe: async () => describe(), async createHost(settings) {
    options.settings?.(settings); const before = settings.observe(); let report;
    return { async execute(_, signal) {
      const value = await settings.registry.dispatch(options.operation || 'studio.progress.summary', options.args || {}, { signal, allows: capability => settings.grants().includes(capability) });
      report = { profile: 'lese.operations', effects: 1, result: { type: 'string', value } }; return JSON.stringify(report);
    }, async verify() { await options.afterVerify?.(); return options.invalidVerification ? false : settings.verify({ report, before, after: settings.observe(), signal: settings.signal }); }, close() { options.closed?.(); } };
  } };
}
function fixture(t, options = {}) {
  let current = options.snapshot || snapshot(), permitted = Object.hasOwn(options, 'permitted') ? options.permitted : true;
  const reads = [], commands = [], worldReads = [], dispatches = [], grants = [];
  const controls = { get snapshot() { return current; }, set snapshot(value) { current = value; }, set permitted(value) { permitted = value; } };
  const queryProgressSnapshot = async (selected, { signal } = {}) => { reads.push({ identity: selected, signal }); return options.query ? options.query(selected, signal, controls, reads.length) : current; };
  const runtime = options.runtime || createNodeLeselangRuntime({ resolveTool: async () => ({ available: true, executable: worker, protocolVersion: 4 }), createHost(settings) {
    const registry = { describe: () => settings.registry.describe(), dispatch(...args) { dispatches.push(args[0]); return settings.registry.dispatch(...args); } };
    grants.push(settings.grants()); const host = createNodeOperationHost({ ...settings, registry });
    return { execute: (...args) => host.execute(...args), async verify(...args) { const result = await host.verify(...args); await options.afterVerify?.(controls); return result; }, close: () => host.close() };
  } });
  const service = createLeselangService({ queryProgressRecovery: options.recovery, progressProfile: options.profile,
    queryProgressTransfer: options.transfer, queryWorld: async request => { worldReads.push(request); assert.fail('Progress must not read author World'); }, executeWorldCommand: async request => { commands.push(request); assert.fail('Progress must not publish author commands'); },
    ...(options.missingPort ? {} : { queryProgressSnapshot }), ...(options.defaultPolicy ? {} : { canReadProgress: () => permitted }), runtime, timeoutMs: 3000 });
  t.after(() => service.dispose()); return { service, controls, reads, commands, worldReads, dispatches, grants };
}

test('progress discovery needs no World capture, worker launch or value exposure', async t => {
  const f = fixture(t, { runtime: { describe: async () => describe(), createHost() { assert.fail('Catalog cannot start a VM'); } } });
  const result = await f.service.catalog(catalog()); assert.equal(result.available, true); assert.equal(result.scope, 'game-progress'); assert.equal(result.progress.keyCount, 4);
  assert.equal(result.progress.entries, undefined); assert.doesNotMatch(JSON.stringify(result), /日本語|"empty"|"false"/); assert.equal(result.world, undefined); assert.equal(result.canPropose, false);
  assert.equal(f.reads.length, 1); assert.ok(f.reads[0].signal instanceof AbortSignal); assert.deepEqual(f.worldReads, []); assert.deepEqual(f.commands, []);
});

test('missing host port and default or non-true independent grants never read progress', async t => {
  for (const options of [{ missingPort: true }, { defaultPolicy: true }, { permitted: false }, { permitted: 1 }, { permitted: 'true' }]) {
    const f = fixture(t, { ...options, runtime: fakeRuntime() }), result = await f.service.catalog(catalog());
    assert.equal(result.available, false); assert.equal(result.progress, null); assert.equal(f.reads.length, 0);
    await assert.rejects(f.service.run(input()), errorCode(options.missingPort ? 'leselang_progress_unavailable' : 'leselang_progress_read_forbidden'));
    assert.deepEqual(f.worldReads, []);
  }
});

test('entry matches all four identity fields and an exact revision before VM creation', async t => {
  const f = fixture(t, { runtime: { describe: async () => describe(), createHost() { assert.fail('Changed identity cannot start VM'); } } });
  for (const [key, value] of [['gameId', id(3)], ['assemblyId', id(3)], ['slotId', 'other'], ['contentVersion', 2]]) {
    await assert.rejects(f.service.run(input(undefined, { expectedIdentity: { ...identity(), [key]: value } })), errorCode('leselang_progress_changed'));
  }
  for (const expectedRevision of [null, 'sha256:'+'b'.repeat(64)]) await assert.rejects(f.service.run(input(undefined, { expectedRevision })), errorCode('leselang_progress_changed'));
  const missing = { ...snapshot(), status: 'missing', revision: null, generation: null, entries: [], diagnostics: [{ code: 'game_progress_missing', message: 'Missing.' }] };
  f.controls.snapshot = { ...missing, status: 'busy', diagnostics: [{ code: 'game_progress_busy', message: 'Busy.' }] };
  await assert.rejects(f.service.run(input(undefined, { expectedRevision: null })), errorCode('leselang_progress_changed'));
});

test('host snapshots reject raw bytes paths duplicate keys and accessors without execution', async t => {
  const f = fixture(t, { runtime: fakeRuntime() }); let accessed = 0;
  for (const value of [{ ...snapshot(), path: '/private/progress.json' }, { ...snapshot(), bytes: [] }, { ...snapshot(), entries: [{ key: 'a', value: 0 }, { key: 'a', value: 1 }] }, { ...snapshot(), status: 'unknown' }]) {
    f.controls.snapshot = value; await assert.rejects(f.service.catalog(catalog()), errorCode('leselang_progress_invalid'));
  }
  const value = snapshot(); Object.defineProperty(value, 'entries', { enumerable: true, get() { accessed++; return []; } }); f.controls.snapshot = value;
  await assert.rejects(f.service.run(input()), errorCode('leselang_progress_invalid')); assert.equal(accessed, 0);
});

test('callbacks and final receipt reject status or value drift even with the same revision', async t => {
  for (const moment of ['callback', 'final']) {
    const original = snapshot(); let reads = 0;
    const runtime = fakeRuntime({ afterVerify: moment === 'final' ? () => { original.entries[0].value = 'changed'; } : undefined });
    const f = fixture(t, { runtime, query: () => { if (++reads === 2 && moment === 'callback') original.entries[0].value = 'changed'; return original; } });
    await assert.rejects(f.service.run(input()), errorCode('leselang_progress_changed'));
  }
});

test('scope final verification and live progress policy remain authoritative', async t => {
  const invalid = fixture(t, { runtime: fakeRuntime({ invalidVerification: true }) }); await assert.rejects(invalid.service.run(input()), errorCode('leselang_verification_failed'));
  let f; f = fixture(t, { runtime: fakeRuntime({ afterVerify: () => { f.controls.permitted = false; } }) });
  await assert.rejects(f.service.run(input()), errorCode('leselang_progress_read_forbidden'));
});

test('standalone and shared host serialize scope runs without reading author World or tasks', async t => {
  const pending = deferred(), entered = deferred(); let first = true;
  const f = fixture(t, { runtime: fakeRuntime(), query: async () => { if (first) { first = false; entered.resolve(); await pending.promise; } return snapshot(); } });
  const running = f.service.run(input()); await entered.promise;
  await assert.rejects(f.service.run(input()), errorCode('leselang_busy'));
  await assert.rejects(f.service.run({ scope: 'host-task', source: 'fn main() = studio.task.current()', arguments: {}, expectedJobId: null }), errorCode('leselang_busy'));
  await assert.rejects(f.service.run({ source: 'fn main() = studio.world.valid()', arguments: {}, expectedWorldId: 'world:test', expectedRevision: revision }), errorCode('leselang_busy'));
  pending.resolve(); assert.equal((await running).status, 'verified'); assert.deepEqual(f.worldReads, []);
});

test('consumer cancellation abandons a pending read and releases admission without cancelling a store task', async t => {
  const pending = deferred(), entered = deferred(); let first = true;
  const f = fixture(t, { runtime: fakeRuntime(), query: async () => { if (first) { first = false; entered.resolve(); return pending.promise; } return snapshot(); } });
  const controller = new AbortController(), running = f.service.run(input(), { signal: controller.signal }); await entered.promise; controller.abort();
  await assert.rejects(running, errorCode('leselang_cancelled')); assert.equal((await f.service.run(input())).status, 'verified');
  pending.resolve(snapshot()); assert.deepEqual(f.commands, []); assert.deepEqual(f.worldReads, []);
});

test('disposal during pending host creation closes the late host exactly once without execution', async t => {
  const pending = deferred(), entered = deferred(); let closes = 0, executes = 0;
  const f = fixture(t, { runtime: { describe: async () => describe(), async createHost() { entered.resolve(); await pending.promise; return { execute() { executes++; }, verify() {}, close() { closes++; } }; } } });
  const running = f.service.run(input()); await entered.promise; f.service.dispose(); pending.resolve();
  await assert.rejects(running, errorCode('leselang_cancelled')); assert.equal(executes, 0); assert.equal(closes, 1);
});

test('host failures expose controlled progress errors without local paths or raw bytes', async t => {
  const f = fixture(t, { runtime: fakeRuntime(), query: () => { throw new Error('/private/slot.json contains secret bytes'); } });
  await assert.rejects(f.service.run(input()), error => error.errorCode === 'leselang_progress_unavailable' && !/private|secret/.test(JSON.stringify(error)));
});

test('native Rust VM reads summary keys and complete typed false zero empty and Unicode values', native, async t => {
  const f = fixture(t); const summary = await f.service.run(input()); assert.equal(summary.status, 'verified'); assert.equal(summary.scope, 'game-progress'); assert.equal(summary.report.effects, 1);
  assert.equal(JSON.parse(summary.report.result.value).keyCount, 4); assert.deepEqual(summary.proposals, []); assert.equal(summary.world, undefined);
  const keys = await f.service.run(input('fn main() = studio.progress.keys.page(offset: 0)')); assert.deepEqual(keys.report.result.value, ['empty', 'false', 'text', 'zero']);
  const page = await f.service.run(input('fn main() = studio.progress.keys.page(offset: 18446744073709551615)')); assert.deepEqual(page.report.result.value, []);
  for (const entry of snapshot().entries) {
    const result = await f.service.run(input('fn main(key: string) = studio.progress.value.read(key: key)', { arguments: { key: entry.key } }));
    assert.deepEqual(JSON.parse(result.report.result.value), { key: entry.key, type: typeof entry.value, value: entry.value });
  }
  const absent = await f.service.run(input('fn main() = studio.progress.value.read(key: "absent")')); assert.equal(absent.report.result.value, null);
  assert.ok(f.grants.every(grant => grant.length === 1 && grant[0] === 'studio.progress.read')); assert.deepEqual(f.commands, []); assert.deepEqual(f.worldReads, []);
});

test('native nonready summary diagnoses but keys and values never become empty save data', native, async t => {
  for (const status of ['missing', 'corrupt', 'foreign', 'incompatible', 'interrupted', 'busy']) {
    const rev = status === 'missing' ? null : revision;
    const f = fixture(t, { snapshot: { ...snapshot(), status, revision: rev, generation: null, entries: [], diagnostics: [{ code: `game_progress_${status}`, message: `Inspect ${status}.` }] } });
    const summary = await f.service.run(input(undefined, { expectedRevision: rev })); assert.equal(JSON.parse(summary.report.result.value).status, status);
    for (const source of ['fn main() = studio.progress.keys.page(offset: 0)', 'fn main() = studio.progress.value.read(key: "score")']) {
      await assert.rejects(f.service.run(input(source, { expectedRevision: rev })), callbackError('leselang_progress_unreadable'));
    }
  }
});

test('native operation admission rejects World and host task reads including cold branches before callbacks', native, async t => {
  for (const source of ['fn main() = studio.world.valid()', 'fn main() = studio.task.current()', 'fn main() = if false then studio.world.summary() else studio.progress.summary()']) {
    const f = fixture(t); await assert.rejects(f.service.run(input(source)), errorCode('leselang_execution_failed')); assert.equal(f.dispatches.length, 0); assert.deepEqual(f.worldReads, []);
  }
});

test('native complete scalar JSON overflow fails without truncating a stored value', native, async t => {
  for (const value of ['x'.repeat(4096), '"'.repeat(3000), '\n'.repeat(3000)]) {
    const state = snapshot(); state.entries = [{ key: 'large', value }]; const f = fixture(t, { snapshot: state });
    await assert.rejects(f.service.run(input('fn main() = studio.progress.value.read(key: "large")')), callbackError('leselang_scalar_limit'));
    assert.equal(f.controls.snapshot.entries[0].value, value);
  }
});

test('explicit local progress CLI catalog uses a whitelist profile and no World root', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-lese-progress-cli-')); t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const profilePath = path.join(directory, 'profile.json'), dataRoot = path.join(directory, 'data');
  const profile = { format: 'viento-game-progress-profile', schemaVersion: 1, ...identity(), keys: ['score'] };
  await fs.writeFile(profilePath, JSON.stringify(profile));
  const args = ['--scope', 'game-progress', '--progress-profile', profilePath, '--data-root', dataRoot];
  const result = await runLeselang([...args, '--catalog']); assert.equal(result.scope, 'game-progress'); assert.equal(result.progress.status, 'missing'); assert.equal(result.world, undefined);
  await assert.rejects(fs.stat(dataRoot), { code: 'ENOENT' });
  for (const extra of [['--progress-transfer', 'local.json'], ['--progress-profile', profilePath], ['--data-root', dataRoot],
    ['--progress-transfer', profilePath, '--progress-transfer', profilePath], ['--scope', 'game-progress'],
    ['--root', directory], ['--expected-revision', '*'], ['--allow-proposals']]) await assert.rejects(runLeselang([...args, '--catalog', ...extra]));
  await fs.writeFile(profilePath, JSON.stringify(profile).replace('"keys":["score"]', '"keys":["score"],"keys":["all"]'));
  await assert.rejects(runLeselang([...args, '--catalog']), /unambiguous JSON/);
});

test('native local progress CLI pins a reviewed saved slot and preserves author profile and program bytes', native, async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-lese-progress-cli-native-')); t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const profilePath = path.join(directory, 'profile.json'), programPath = path.join(directory, 'read.lese'), dataRoot = path.join(directory, 'data');
  const profile = { format: 'viento-game-progress-profile', schemaVersion: 1, ...identity(), keys: ['score'] };
  const original = '\uFEFF'+JSON.stringify(profile, null, 2)+'\r\n', source = 'fn main() = studio.progress.value.read(key: "score")\r\n';
  await fs.writeFile(profilePath, original); await fs.writeFile(programPath, source);
  const store = createGameProgressStore({ dataRoot, profile });
  const review = await store.reviewSave({ expectedRevision: null, entries: [{ key: 'score', value: 0 }], commitId: id(3) });
  const applied = await store.applySave({ proposal: review }); assert.equal(applied.status, 'saved');
  const before = await store.read(), old = process.env.VIENTO_LESELANG_WORKER; process.env.VIENTO_LESELANG_WORKER = worker;
  try {
    const args = ['--scope', 'game-progress', '--progress-profile', profilePath, '--data-root', dataRoot, '--source', programPath];
    const result = await runLeselang(args); assert.equal(result.status, 'verified'); assert.deepEqual(JSON.parse(result.report.result.value), { key: 'score', type: 'number', value: 0 });
    await assert.rejects(runLeselang([...args, '--expected-revision', 'missing']), errorCode('leselang_progress_changed'));
    assert.deepEqual(await store.read(), before); assert.equal(await fs.readFile(profilePath, 'utf8'), original); assert.equal(await fs.readFile(programPath, 'utf8'), source);
  } finally { if (old === undefined) delete process.env.VIENTO_LESELANG_WORKER; else process.env.VIENTO_LESELANG_WORKER = old; }
});


test('known nonready discovery leaves diagnostic summary available and marks keys and values unavailable', async t => {
  const f = fixture(t, { runtime: fakeRuntime(), snapshot: { ...snapshot(), status: 'busy', revision: null, generation: null, entries: [], diagnostics: [{ code: 'game_progress_busy', message: 'Inspect owner.' }] } });
  const result = await f.service.catalog(catalog()); assert.equal(result.available, true);
  assert.equal(result.control.operations[0].available, true);
  assert.ok(result.control.operations.slice(1, 3).every(op => !op.available && op.unavailableReasons.includes('progress_not_ready')));
  assert.deepEqual(result.control.operations[3].unavailableReasons, ['progress_recovery_unavailable']);
  assert.equal(result.progress.keyCount, null);
});

test('a read-only carrier close error does not hide a verified result or wedge future admission', async t => {
  let closes = 0; const f = fixture(t, { runtime: fakeRuntime({ closed() { closes++; throw new Error('carrier already retired'); } }) });
  assert.equal((await f.service.run(input())).status, 'verified'); assert.equal((await f.service.run(input())).status, 'verified'); assert.equal(closes, 2);
});

test('native VM callback cancellation and grant loss abandon only reads and publish no late result', native, async t => {
  for (const action of ['cancel', 'revoke']) {
    const entered = deferred(), pending = deferred();
    const f = fixture(t, { query: async (_, signal, controls, count) => { if (count === 2) { entered.resolve(signal); return pending.promise; } return snapshot(); } });
    const controller = new AbortController(), running = f.service.run(input(), { signal: controller.signal }); await entered.promise;
    if (action === 'cancel') controller.abort(); else f.controls.permitted = false;
    pending.resolve(snapshot());
    await assert.rejects(running, action === 'cancel' ? errorCode('leselang_cancelled') : callbackError('leselang_progress_read_forbidden'));
    assert.deepEqual(f.worldReads, []); assert.deepEqual(f.commands, []);
  }
});

const recoveryOp = 'studio.progress.recovery.review';
const blocked = (status = 'busy') => ({ ...snapshot(), status, revision: null, generation: null, entries: [],
  diagnostics: [{ code: 'game_progress_' + status, message: 'Inspect the slot.' }] });
const recoveryInput = (status = 'busy') => input('fn main() = studio.progress.recovery.review()', { expectedRevision: null, expectedStatus: status });
const review = (patch = {}) => ({ format: 'viento-game-progress-recovery-review', schemaVersion: 1, snapshot: blocked(),
  reason: 'Private host explanation.', recoverable: true, action: 'publish', commitId: id(9), generation: 2,
  evidence: 'sha256:'+'b'.repeat(64), revision, ...patch });

test('recovery review requires an explicit blocked status, trusted port and live grant', async t => {
  const runtime = fakeRuntime({ operation: recoveryOp });
  const noPort = fixture(t, { runtime, snapshot: blocked() });
  await assert.rejects(noPort.service.run(recoveryInput()), callbackError('leselang_progress_recovery_unavailable'));
  let reads = 0;
  const f = fixture(t, { runtime, snapshot: blocked(), recovery: () => { reads++; return review(); } });
  const result = await f.service.catalog(catalog());
  assert.equal(result.control.operations.find(row => row.name === recoveryOp).available, true);
  assert.equal(reads, 0);
  await assert.rejects(f.service.run(input(undefined, { expectedRevision: null })), errorCode('leselang_progress_changed'));
  await assert.rejects(f.service.run(recoveryInput('interrupted')), errorCode('leselang_progress_changed'));
  f.controls.permitted = false;
  await assert.rejects(f.service.run(recoveryInput()), errorCode('leselang_progress_read_forbidden'));
  assert.equal(reads, 0);
});

test('recovery rejects malformed and unbound host reviews without forwarding local details', async t => {
  const raw = review(); let accesses = 0;
  Object.defineProperty(raw, 'action', { enumerable: true, get() { accesses++; return 'publish'; } });
  for (const malformed of [raw, review({ path: '/private' }), review({ snapshot: snapshot() }), review({ recoverable: false }),
    review({ action: 'discard' }), review({ evidence: null }), review({ generation: 0 }), review({ commitId: 'invalid' })]) {
    const f = fixture(t, { snapshot: blocked(), recovery: () => malformed, runtime: fakeRuntime({ operation: recoveryOp }) });
    await assert.rejects(f.service.run(recoveryInput()), errorCode('leselang_progress_invalid'));
  }
  assert.equal(accesses, 0);
  const wrong = fixture(t, { snapshot: blocked(), recovery: () => review({ snapshot: { ...blocked(), identity: { ...identity(), slotId: 'other' } } }) });
  await assert.rejects(wrong.service.run(recoveryInput()), errorCode('leselang_progress_changed'));
});

test('native recovery review returns only pinned metadata and never exposes a candidate as loaded', native, async t => {
  for (const action of ['publish', 'acknowledge', null]) {
    const state = action ? blocked() : blocked('interrupted');
    const data = action ? review({ action }) : review({ snapshot: state, recoverable: false, action, commitId: null, generation: null, evidence: null, revision: null });
    let reads = 0;
    const f = fixture(t, { snapshot: state, recovery: (selected, { signal }) => {
      reads++; assert.deepEqual(selected, identity()); assert.ok(signal instanceof AbortSignal); return data;
    } });
    const result = await f.service.run(recoveryInput(state.status));
    assert.equal(reads, 3); assert.equal(result.report.effects, 1); assert.deepEqual(result.proposals, []);
    assert.deepEqual(JSON.parse(result.report.result.value), { format: 'viento-game-progress-recovery-summary', schemaVersion: 1,
      identity: identity(), status: state.status, revision: null, recoverable: Boolean(action), action,
      commitId: data.commitId, generation: data.generation, evidence: data.evidence, candidateRevision: data.revision });
    assert.deepEqual(f.dispatches, [recoveryOp]); assert.deepEqual(f.commands, []); assert.deepEqual(f.grants, [['studio.progress.read']]);
    await assert.rejects(f.service.run({ ...recoveryInput(state.status), source: 'fn main() = studio.progress.value.read(key: "score")' }),
      callbackError('leselang_progress_unreadable'));
  }
});

test('native recovery review rejects a different interrupted publication between admission, callback and final result', native, async t => {
  for (const at of [2, 3]) {
    let reads = 0; const current = review();
    const f = fixture(t, { snapshot: blocked(), recovery: () => {
      if (++reads === at) current.evidence = 'sha256:'+'c'.repeat(64);
      return current;
    } });
    await assert.rejects(f.service.run(recoveryInput()), callbackError('leselang_progress_changed'));
    assert.equal(reads, at);
  }
});

test('consumer cancellation, disposal and grant loss cannot publish a late recovery read', async t => {
  for (const action of ['cancel', 'dispose', 'revoke']) {
    const pending = deferred(), entered = deferred(); let reads = 0;
    const f = fixture(t, { snapshot: blocked(), runtime: fakeRuntime({ operation: recoveryOp }), recovery: (_, { signal }) => {
      if (++reads === 2) { entered.resolve(signal); return pending.promise; }
      return review();
    } });
    const controller = new AbortController();
    const running = f.service.run(recoveryInput(), { signal: controller.signal });
    const signal = await entered.promise;
    if (action === 'cancel') controller.abort();
    else if (action === 'dispose') f.service.dispose();
    else { f.controls.permitted = false; pending.resolve(review()); }
    await assert.rejects(running, action === 'revoke' ? callbackError('leselang_progress_read_forbidden') : errorCode('leselang_cancelled'));
    if (action !== 'revoke') { assert.ok(signal.aborted); pending.resolve(review()); }
    assert.equal(reads, 2);
  }
});

test('native progress CLI keeps an unknown writer and distinguishes a blocked slot from missing', native, async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-progress-recovery-cli-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const profile = { format: 'viento-game-progress-profile', schemaVersion: 1, ...identity(), keys: ['score'] };
  const profilePath = path.join(directory, 'profile.json'), source = path.join(directory, 'review.lese');
  const slot = path.join(directory, 'game-progress', profile.gameId, profile.assemblyId, profile.slotId);
  await fs.writeFile(profilePath, JSON.stringify(profile));
  await fs.writeFile(source, recoveryInput().source);
  const args = ['--scope', 'game-progress', '--progress-profile', profilePath, '--data-root', directory, '--source', source];
  const previous = process.env.VIENTO_LESELANG_WORKER;
  process.env.VIENTO_LESELANG_WORKER = worker;
  try {
    const missing = JSON.parse((await runLeselang(args)).report.result.value);
    assert.equal(missing.status, 'missing'); assert.equal(missing.recoverable, false);
    await assert.rejects(fs.access(slot), { code: 'ENOENT' });
    await fs.mkdir(slot, { recursive: true });
    const lock = path.join(slot, '.progress.lock');
    await fs.writeFile(lock, 'Undetermined writer');
    await assert.rejects(runLeselang([...args, '--expected-revision', 'missing']), errorCode('leselang_progress_changed'));
    const result = await runLeselang(args);
    assert.equal(result.status, 'verified');
    assert.deepEqual(JSON.parse(result.report.result.value), { ...missing, status: 'busy' });
    assert.deepEqual(await fs.readdir(slot), ['.progress.lock']);
    assert.equal(await fs.readFile(lock, 'utf8'), 'Undetermined writer');
  } finally {
    if (previous === undefined) delete process.env.VIENTO_LESELANG_WORKER;
    else process.env.VIENTO_LESELANG_WORKER = previous;
  }
});

const transferProfile = { format: 'viento-game-progress-profile', schemaVersion: 1, ...identity(), keys: ['empty', 'false', 'text', 'zero'] };
const transferDigest = text => createHash('sha256').update(text).digest('hex');
const transferFile = (saved = snapshot()) => createGameProgressTransfer({ profile: transferProfile, snapshot: saved }, { digest: transferDigest });
const exportInput = () => input('fn main() = studio.progress.transfer.export_plan()');
const importInput = (digest, expectedRevision = null) => input('fn main(r: string) = studio.progress.transfer.import_plan(transfer_revision: r)',
  { expectedRevision, arguments: { r: digest } });

test('the transfer catalog requires a profile and an explicit file, without reading either file or values for discovery', async t => {
  const noGrant = fixture(t, { runtime: fakeRuntime() });
  const hidden = (await noGrant.service.catalog(catalog())).control.operations;
  assert.deepEqual(hidden[4].unavailableReasons, ['progress_profile_unavailable']);
  assert.deepEqual(hidden[5].unavailableReasons, ['progress_profile_unavailable', 'progress_transfer_unavailable']);
  const empty = gameProgressSnapshot(transferProfile, 'missing');
  const f = fixture(t, { runtime: fakeRuntime(), snapshot: empty, profile: transferProfile, transfer: () => assert.fail('no discovery read') });
  const withGrant = (await f.service.catalog(catalog())).control.operations;
  assert.deepEqual(withGrant[4].unavailableReasons, ['progress_not_ready']);
  assert.deepEqual(withGrant[5].unavailableReasons, []); assert.equal(withGrant[5].available, true);
});

test('actual VM computes the exact exported revision and a transfer plan over the granted missing, identical or differing target', native, async t => {
  const { transfer, summary } = await transferFile();
  const exp = fixture(t, { profile: transferProfile });
  const receipt = await exp.service.run(exportInput());
  assert.deepEqual(JSON.parse(receipt.report.result.value), summary);
  assert.equal(receipt.report.effects, 1); assert.deepEqual(receipt.proposals, []);
  assert.deepEqual(exp.grants, [['studio.progress.read']]);
  assert.doesNotMatch(JSON.stringify(receipt), /日本語|dataRoot|path\.json|commitId/);
  for (const [action, target] of [['create', gameProgressSnapshot(transferProfile, 'missing')], ['unchanged', snapshot()],
    ['replace', { ...snapshot(), revision: 'sha256:' + 'c'.repeat(64), entries: [{ key: 'text', value: 'local private' }] }]]) {
    let reads = 0;
    const f = fixture(t, { profile: transferProfile, snapshot: target, transfer: async (expected, { signal }) => {
      reads++; assert.deepEqual(expected, identity()); assert.ok(signal instanceof AbortSignal); return transfer;
    } });
    const result = await f.service.run(importInput(summary.transferRevision, target.revision));
    const plan = JSON.parse(result.report.result.value);
    assert.equal(plan.action, action); assert.equal(reads, 2);
    assert.deepEqual(plan, await planGameProgressImport({ profile: transferProfile, transfer, snapshot: target }, { digest: transferDigest }));
    assert.doesNotMatch(JSON.stringify(result), /日本語|local private|commitId|dataRoot/);
    assert.deepEqual(result.proposals, []); assert.equal(result.report.effects, 1);
    assert.deepEqual(f.commands, []); assert.deepEqual(f.worldReads, []); assert.deepEqual(f.grants, [['studio.progress.read']]);
  }
});

test('actual VM cannot name an input path, bypass a denied read, change a digest or read unbound transfer bytes', native, async t => {
  const { transfer, summary } = await transferFile(), request = importInput(summary.transferRevision, revision);
  let reads = 0;
  const options = { profile: transferProfile, transfer: () => { reads++; return transfer; } };
  const denied = fixture(t, { ...options, permitted: false });
  await assert.rejects(denied.service.run(request), errorCode('leselang_progress_read_forbidden'));
  await assert.rejects(denied.service.run(exportInput()), errorCode('leselang_progress_read_forbidden'));
  assert.equal(denied.reads.length, 0);
  const missing = fixture(t, { profile: transferProfile });
  await assert.rejects(missing.service.run(request), callbackError('leselang_progress_transfer_unavailable'));
  const f = fixture(t, options);
  await assert.rejects(f.service.run({ ...request, transfer: '/tmp/private-transfer' }), errorCode('leselang_request_invalid'));
  await assert.rejects(f.service.run(importInput('/tmp/private-transfer', revision)), callbackError('leselang_progress_invalid'));
  assert.equal(reads, 0);
  await assert.rejects(f.service.run(importInput(revision, revision)), callbackError('leselang_progress_changed'));
  assert.equal(reads, 1);
  const malformed = fixture(t, { ...options, transfer: () => ({ ...transfer, entries: [] }) });
  await assert.rejects(malformed.service.run(request), callbackError('leselang_progress_invalid'));
  const bad = fixture(t, { ...options, transfer: () => { throw new Error('/private/do-not-leak'); } });
  await assert.rejects(bad.service.run(request), err => callbackError('leselang_progress_unavailable')(err) && !JSON.stringify(err).includes('/private/'));
});

test('actual VM rechecks both endpoints and the read grant after verification before returning a transfer plan', native, async t => {
  const { transfer, summary } = await transferFile(), newer = await transferFile({ ...snapshot(), generation: 2 });
  for (const edit of ['slot', 'file', 'grant']) {
    let current = transfer;
    const f = fixture(t, { profile: transferProfile, transfer: () => current, afterVerify(controls) {
      if (edit === 'slot') controls.snapshot = { ...snapshot(), revision: 'sha256:' + 'd'.repeat(64) };
      if (edit === 'file') current = newer.transfer;
      if (edit === 'grant') controls.permitted = false;
    } });
    await assert.rejects(f.service.run(importInput(summary.transferRevision, revision)),
      errorCode(edit === 'grant' ? 'leselang_progress_read_forbidden' : 'leselang_progress_changed'));
    assert.deepEqual(f.commands, []);
  }
});

test('cancelling the actual VM while a file read is delayed drops the late transfer and admits a fresh observation', native, async t => {
  const { transfer, summary } = await transferFile(), late = deferred(), entered = deferred();
  let count = 0;
  const f = fixture(t, { profile: transferProfile, transfer: async () => {
    count++;
    if (count !== 1) return transfer;
    entered.resolve(); return late.promise;
  } });
  const controller = new AbortController(), request = importInput(summary.transferRevision, revision);
  const running = f.service.run(request, { signal: controller.signal });
  const stopped = assert.rejects(running, errorCode('leselang_cancelled'));
  await entered.promise; controller.abort(); await stopped;
  const next = await f.service.run(request);
  late.resolve({ ...transfer, entries: [] });
  assert.equal(JSON.parse(next.report.result.value).action, 'unchanged');
  assert.equal(count, 3); assert.deepEqual(f.commands, []);
});

test('a slow final transfer read cannot hide a destination change that occurs while its file is open', native, async t => {
  const { transfer, summary } = await transferFile();
  let count = 0;
  const f = fixture(t, { profile: transferProfile, transfer: () => {
    if (++count === 2) f.controls.snapshot = { ...snapshot(), revision: 'sha256:' + 'e'.repeat(64) };
    return transfer;
  } });
  await assert.rejects(f.service.run(importInput(summary.transferRevision, revision)), errorCode('leselang_progress_changed'));
  assert.equal(count, 2);
});
