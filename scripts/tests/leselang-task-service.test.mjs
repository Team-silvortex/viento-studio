import { capturePlayerTask, PLAYER_KIT, PLAYER_FORMAT, PLAYER_PROFILE, PLAYER_TARGET } from '../../engine/standalone-player.mjs';
import { capturePreviewProgressTask } from '../../engine/project-progress-task.mjs';
import { capturePlaytestTask } from '../../engine/project-playtest-task.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { createNodeOperationHost } from '../vendor/leselang/node/index.js';
import { createLeselangService } from '../lib/leselang-service.mjs';
import { createNodeLeselangRuntime } from '../lib/leselang-runtime.mjs';
import { captureBuildDiagnostic } from '../../engine/build-diagnostic.mjs';
import { captureProjectJobTask, captureProjectJobOutput } from '../../engine/project-job-output.mjs';
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, revision = 'sha256:'+'a'.repeat(64);
const worker = process.env.VIENTO_LESELANG_TEST_WORKER;
const available = typeof worker === 'string' && path.isAbsolute(worker) && await fs.access(worker, fs.constants.X_OK).then(() => true, () => false);
const native = { skip: !available ? 'Set VIENTO_LESELANG_TEST_WORKER to run the actual Rust compiler and VM.' : false };
const errorCode = code => error => error.errorCode === code;
const diagnostic = code => error => error.errorCode === 'leselang_execution_failed' && error.payload?.diagnostics?.some(d => d.code === code);
const fingerprint = bytes => createHash('sha256').update(bytes).digest('hex');
function deferred() { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }
function job(text = 'Exact 日本語😀\r\nlog\0line\n') {
  return { id: id(1), backendId: 'org.viento.godot4', buildId: id(2), snapshotId: revision, kind: 'run', status: 'running', phase: 'running',
    logs: text, events: [], retention: { logs: { unit: 'utf16-code-units', limit: 32768, total: text.length, retained: text.length, dropped: 0 },
      events: { unit: 'records', limit: 128, total: 0, retained: 0, dropped: 0 } } };
}
async function fixture(t, options = {}) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-lese-task-read-')); t.after(() => fs.rm(root, { recursive: true, force: true }));
  const author = path.join(root, 'author.json'), original = '\uFEFF{\r\n "title":"原文 日本語 😀", "number":1e2\r\n}\r\n'; await fs.writeFile(author, original);
  const before = fingerprint(await fs.readFile(author)), calls = [], commands = [], worldReads = [], dispatches = [], hosts = [], grants = [];
  let current = Object.hasOwn(options, 'job') ? options.job : job(), permitted = Object.hasOwn(options, 'permitted') ? options.permitted : true;
  const controls = { get job() { return current; }, setJob: value => { current = value; }, setPermitted: value => { permitted = value; }, calls };
  const rawQuery = request => request.type === 'current' ? captureProjectJobTask(current)
    : request.type === 'standalone' ? capturePlayerTask(current)
    : request.type === 'progress' ? capturePreviewProgressTask(current)
    : request.type === 'playtest' ? capturePlaytestTask(current)
    : request.type === 'diagnostic' ? captureBuildDiagnostic(current, request.index) : captureProjectJobOutput(current,
    { jobId: request.jobId, logAfter: request.logAfter ?? 0, eventAfter: 0, logLimit: request.type === 'logs' ? 256 : 0, eventLimit: 0 });
  const queryTaskOutput = async (request, { signal } = {}) => {
    calls.push({ ...request, signal });
    const value = options.query ? await options.query(request, controls, rawQuery, signal) : rawQuery(request);
    return options.receipt ? options.receipt(value, request, controls) : value;
  };
  const runtime = options.runtime || createNodeLeselangRuntime({ resolveTool: async () => options.unavailable
    ? { available: false, protocolVersion: 4, reason: 'not_installed' }
    : { available: true, executable: worker, protocolVersion: 4 },
  createHost(settings) {
    options.beforeHost?.(controls, settings);
    const registry = { describe: () => settings.registry.describe(), dispatch(...args) { dispatches.push(args[0]); return settings.registry.dispatch(...args); } };
    grants.push(settings.grants()); const host = createNodeOperationHost({ ...settings, registry }); hosts.push(host);
    return { execute: (...args) => host.execute(...args), async verify(...args) { const verified = await host.verify(...args); await options.afterVerify?.(controls); return options.invalidVerification ? false : verified; }, close: () => host.close() };
  } });
  const service = createLeselangService({ queryWorld: async request => { worldReads.push(request); if (!options.allowWorld) assert.fail('Task scope must never capture World'); return { worldId: 'world:test', revision, objects: [] }; },
    executeWorldCommand: async command => { commands.push(command); assert.fail('Task scope has no author command'); },
    ...(options.missingPort ? {} : { queryTaskOutput }), canReadTasks: () => permitted, runtime, timeoutMs: 3000 }); t.after(() => service.dispose());
  const input = (source = 'fn main() = studio.task.current()', extra = {}) => ({ scope: 'host-task', source, arguments: {}, expectedJobId: current?.id ?? null, ...extra });
  const unchanged = async () => { assert.equal(fingerprint(await fs.readFile(author)), before); assert.deepEqual(commands, []); };
  return { service, controls, calls, commands, dispatches, worldReads, hosts, grants, input, unchanged, query: rawQuery, author, original };
}
const withJob = (operation, offset = '0') => `fn main(job: string) = studio.task.${operation}(job_id: job${operation === 'logs' ? `, offset: ${offset}` : ''})`;

test('task discovery needs no World capture, worker launch or author publication', async t => {
  const f = await fixture(t, { runtime: { describe: async () => ({ id: 'native-worker', profile: 'lese.operations', available: true, protocolVersion: 4 }), createHost() { assert.fail('Catalog cannot start VM'); } } });
  const result = await f.service.catalog({ scope: 'host-task' }); assert.equal(result.scope, 'host-task'); assert.equal(result.available, true);
  assert.equal(result.currentTask.jobId, id(1)); assert.equal(result.operations.length, 12); assert.equal(result.world, undefined); assert.equal(result.canPropose, false);
  assert.ok(result.control.operations.every(op => op.available)); assert.deepEqual(f.worldReads, []); await f.unchanged();
});

test('hosts without the shared task port advertise unavailable rather than a fabricated empty job', async t => {
  const runtime = { describe: async () => ({ id: 'native-worker', profile: 'lese.operations', available: true, protocolVersion: 4 }), createHost() { assert.fail('Missing task port cannot start VM'); } };
  const f = await fixture(t, { missingPort: true, runtime }), result = await f.service.catalog({ scope: 'host-task' });
  assert.equal(result.available, false); assert.equal(result.currentTask, null);
  assert.ok(result.control.operations.every(op => op.unavailableReasons.includes('task_output_unavailable')));
  await assert.rejects(f.service.run(f.input()), errorCode('leselang_task_unavailable')); assert.deepEqual(f.calls, []); assert.deepEqual(f.worldReads, []); await f.unchanged();
});

test('strict task-read policy denies discovery reads and run admission independently of World grants', async t => {
  for (const permitted of [false, 'true', 1]) {
    const f = await fixture(t, { permitted, runtime: { describe: async () => ({ id: 'native-worker', profile: 'lese.operations', available: true, protocolVersion: 4 }), createHost() { assert.fail('Denied policy cannot create a VM'); } } });
    const result = await f.service.catalog({ scope: 'host-task' }); assert.equal(result.available, false); assert.equal(result.currentTask, null);
    assert.ok(result.control.operations.every(op => op.unavailableReasons.includes('task_read_policy_denied')));
    await assert.rejects(f.service.run(f.input()), errorCode('leselang_task_read_forbidden')); assert.deepEqual(f.calls, []); await f.unchanged();
  }
});

test('native Rust VM: current summary logs read one exact host task and preserve complete author bytes', native, async t => {
  const f = await fixture(t);
  const current = await f.service.run(f.input()); assert.equal(current.status, 'verified'); assert.equal(current.scope, 'host-task'); assert.equal(current.world, undefined);
  assert.equal(current.task.jobId, id(1)); assert.equal(JSON.parse(current.report.result.value).retention.logs.total, f.controls.job.logs.length);
  for (const op of ['summary', 'logs']) {
    const result = await f.service.run(f.input(withJob(op), { arguments: { job: id(1) } }));
    assert.equal(result.report.effects, 1); assert.deepEqual(result.proposals, []); const value = JSON.parse(result.report.result.value);
    assert.equal(value.jobId, id(1)); if (op === 'logs') assert.equal(value.logs.text, f.controls.job.logs);
    else assert.equal(value.status, 'running');
  }
  assert.ok(f.grants.every(value => value.length === 1 && value[0] === 'studio.task.read'));
  assert.deepEqual(f.worldReads, []); await f.unchanged(); assert.equal(await fs.readFile(f.author, 'utf8'), f.original);
});

function player(complete = false) {
  const base = job(''), digest = fingerprint('fixture');
  const source = { buildId: base.buildId, snapshotId: base.snapshotId, manifestSha256: digest,
    backendId: base.backendId, assemblyId: id(7), sourceRevision: revision, entrySceneId: id(8),
    generatorSha256: digest, buildToolSha256: digest };
  const files = [...PLAYER_KIT, ...['game.pck','README.txt'].map(path => ({ path, size: 512, sha256: digest }))];
  const manifest = { format: PLAYER_FORMAT, schemaVersion: 1, profile: PLAYER_PROFILE, source, files };
  return { ...base, kind: 'standalone', phase: complete ? 'ready' : 'package', status: complete ? 'succeeded' : 'running',
    directory: '/tmp/private', downloadId: id(9), player: { target: PLAYER_TARGET, source, errorCode: null,
      result: complete ? { manifest, manifestSha256: digest, archiveSha256: fingerprint('ZIP'), bytes: 44123456 } : null } };
}
const inspectPlayer = f => f.input(withJob('standalone'), { arguments: { job: id(1) } });

test('native standalone task reads expose verified provenance but never grant a download, delivery or publication', native, async t => {
  const f = await fixture(t, { job: player() });
  for (const current of [player(), player(true),
    ...['player_storage_full', 'player_storage_quota'].map(errorCode => ({ ...player(), status: 'failed', phase: 'failed',
      player: { ...player().player, errorCode } })),
    { ...player(), status: 'cancelled', phase: 'cancelled',
    player: { ...player().player, errorCode: 'player_cancelled' } }]) {
    f.controls.setJob(current);
    const value = (await f.service.run(inspectPlayer(f))).report.result.value;
    assert.deepEqual(JSON.parse(value), capturePlayerTask(current));
    assert.ok(Buffer.byteLength(value) < 4096);
    assert.ok(!value.includes('/tmp/') && !value.includes(id(9)));
  }
  f.controls.setJob(job());
  await assert.rejects(f.service.run(inspectPlayer(f)), diagnostic('leselang_task_player_unavailable'));
  f.controls.setPermitted(false);
  await assert.rejects(f.service.run(inspectPlayer(f)), errorCode('leselang_task_read_forbidden'));
  const changed = await fixture(t, { job: player(), afterVerify: controls => controls.setJob({ ...player(), buildId: id(6) }) });
  await assert.rejects(changed.service.run(inspectPlayer(changed)), errorCode('leselang_task_changed'));
  const malformed = await fixture(t, { job: player(true), receipt(value, request) {
    if (request.type === 'standalone') value.result.manifest.files[0].sha256 = '0'.repeat(64);
    return value;
  } });
  await assert.rejects(malformed.service.run(inspectPlayer(malformed)), diagnostic('leselang_task_invalid'));
  for (const owner of [f, changed, malformed]) await owner.unchanged();
});

test('a cancelled native delivery observation leaves the package owner running', native, async t => {
  const entered = deferred(), pending = deferred(), controller = new AbortController();
  const f = await fixture(t, { job: player(), query: async (request, controls, read) => {
    if (request.type === 'standalone') { entered.resolve(); return pending.promise; }
    return read(request);
  } });
  const result = f.service.run(inspectPlayer(f), { signal: controller.signal });
  await entered.promise;
  controller.abort();
  await assert.rejects(result, errorCode('leselang_cancelled'));
  pending.resolve(capturePlayerTask(f.controls.job));
  assert.equal(f.controls.job.status, 'running');
  assert.equal((await f.service.run(f.input())).status, 'verified');
  await f.unchanged();
});

const playtest = () => ({
  ...job(), mode: 'playtest', targetKind: 'project', targetId: id(3), sceneId: id(3),
  playtest: { sessionId: id(4), assemblyId: id(3), phase: 'playing', retention: { total: 130, retained: 16 },
    pending: { deliveries: 1, completions: 0, audio: 1, animation: 0 },
    latest: { sessionId: id(4), assemblyId: id(3), sceneId: id(5), wallMs: 130001, gameMs: 115006,
      peaks: { event: 4, completion: 2, audio: 1, animation: 3, targets: 1 },
      totals: { sceneVisits: 70, eventPublishes: 370 }, lastEvent: { label: 'actor.hurt', payload: 'not shared' },
      lastState: { label: 'health', value: 'not shared' },
      counts: { stateRevision: 1700, handled: 370, skipped: 10, audioApplied: 11, animationApplied: 10 } } },
});
const inspectPlaytest = f => f.input(withJob('playtest'), { arguments: { job: id(1) } });

test('native playtest observation follows the frozen run and returns only counters, labels and identities', native, async t => {
  const f = await fixture(t, { job: playtest() });
  const current = await f.service.run(inspectPlaytest(f));
  assert.equal(current.status, 'verified');
  assert.deepEqual(JSON.parse(current.report.result.value), {
    jobId: id(1), backendId: 'org.viento.godot4', buildId: id(2), snapshotId: revision, kind: 'run',
    status: 'running', assemblyId: id(3), sessionId: id(4), sceneId: id(5), phase: 'playing',
    lastEvent: 'actor.hurt', lastState: 'health', wallMs: 130001, gameMs: 115006, events: 370,
    visits: 70, stateChanges: 1700, pending: 2, samples: 130, retained: 16, handled: 370,
    skipped: 10, audioApplied: 11, animationApplied: 10, queuePeak: 4, targetPeak: 1, rejected: '',
  });
  assert.ok(Buffer.byteLength(current.report.result.value) <= 4096);
  assert.deepEqual(f.grants, [['studio.task.read']]);
  assert.deepEqual(f.worldReads, []);
  assert.deepEqual(current.proposals, []);
  assert.deepEqual(f.calls.map(call => call.type), ['current', 'playtest', 'current']);
  const cancelled = playtest();
  cancelled.status = 'cancelled'; cancelled.playtest.phase = 'incomplete';
  f.controls.setJob(cancelled);
  const final = JSON.parse((await f.service.run(inspectPlaytest(f))).report.result.value);
  assert.equal(final.status, 'cancelled');
  assert.equal(final.phase, 'incomplete');
  await f.unchanged();
});

test('native playtest reads reject other modes, denied grants, malformed output and changed jobs', native, async t => {
  const f = await fixture(t);
  await assert.rejects(f.service.run(inspectPlaytest(f)), diagnostic('leselang_task_playtest_unavailable'));
  f.controls.setPermitted(false);
  await assert.rejects(f.service.run(inspectPlaytest(f)), errorCode('leselang_task_read_forbidden'));
  const bad = await fixture(t, { job: playtest(), receipt: (value, request) => request.type === 'playtest'
    ? { ...value, stateValue: 'private' } : value });
  await assert.rejects(bad.service.run(inspectPlaytest(bad)), diagnostic('leselang_task_invalid'));
  const changed = await fixture(t, { job: playtest(), afterVerify: controls => controls.setJob({ ...playtest(), snapshotId: 'sha256:' + 'b'.repeat(64) }) });
  await assert.rejects(changed.service.run(inspectPlaytest(changed)), errorCode('leselang_task_changed'));
  for (const owner of [f, bad, changed]) await owner.unchanged();
});

test('cancelling a native playtest observation cannot interrupt the engine or publish the late reply', native, async t => {
  const entered = deferred(), pending = deferred(), controller = new AbortController();
  const f = await fixture(t, { job: playtest(), query: async (request, controls, read) => {
    if (request.type === 'playtest') { entered.resolve(); return pending.promise; }
    return read(request);
  } });
  const result = f.service.run(inspectPlaytest(f), { signal: controller.signal });
  await entered.promise;
  controller.abort();
  await assert.rejects(result, errorCode('leselang_cancelled'));
  pending.resolve(capturePlaytestTask(f.controls.job));
  assert.equal(f.controls.job.status, 'running');
  assert.equal((await f.service.run(f.input())).status, 'verified');
  await f.unchanged();
});

test('native task log frames preserve gaps, UTF-16 cursors and 4KiB complete JSON bounds', native, async t => {
  const value = job('x'.repeat(100)); value.retention.logs.total = 500; value.retention.logs.dropped = 400;
  const f = await fixture(t, { job: value }), result = await f.service.run(f.input(withJob('logs'), { arguments: { job: id(1) } }));
  const frame = JSON.parse(result.report.result.value); assert.equal(frame.logs.gap, 400); assert.equal(frame.logs.after, 0); assert.equal(frame.logs.from, 400); assert.equal(frame.logs.next, 500);
  assert.equal(frame.logs.text, 'x'.repeat(100)); assert.ok(Buffer.byteLength(result.report.result.value) <= 4096); await f.unchanged();
  f.controls.setJob(job('\0'.repeat(600)));
  const control = await f.service.run(f.input(withJob('logs'), { arguments: { job: id(1) } })), escaped = JSON.parse(control.report.result.value);
  assert.equal(escaped.logs.text, '\0'.repeat(256)); assert.equal(escaped.logs.next, 256); assert.ok(Buffer.byteLength(control.report.result.value) <= 4096);
});

test('native logs never round a u64 cursor or split a surrogate pair at page edges', native, async t => {
  const f = await fixture(t, { job: job('x'.repeat(255)+'😀Z') });
  const first = JSON.parse((await f.service.run(f.input(withJob('logs'), { arguments: { job: id(1) } }))).report.result.value);
  assert.equal(first.logs.next, 255); assert.equal(first.logs.text, 'x'.repeat(255));
  const second = JSON.parse((await f.service.run(f.input(withJob('logs', '255'), { arguments: { job: id(1) } }))).report.result.value);
  assert.equal(second.logs.text, '😀Z'); assert.equal(second.logs.next, 258);
  const calls = f.calls.length;
  await assert.rejects(f.service.run(f.input(withJob('logs', '18446744073709551615'), { arguments: { job: id(1) } })), diagnostic('leselang_task_cursor_invalid'));
  assert.equal(f.calls.length, calls+1, 'Only entry head read occurs; oversized cursor never reaches output port'); await f.unchanged();
});

test('native no-job read returns none and a new owner before verification invalidates it', native, async t => {
  const f = await fixture(t, { job: null }), result = await f.service.run(f.input()); assert.equal(result.task, null); assert.equal(result.report.result.type, 'optional_string'); assert.equal(result.report.result.value, null); await f.unchanged();
  const changed = await fixture(t, { job: null, afterVerify: controls => controls.setJob(job()) });
  await assert.rejects(changed.service.run(changed.input()), errorCode('leselang_task_changed')); await changed.unchanged();
});

test('native wrong or replaced job IDs never read another output owner', native, async t => {
  const f = await fixture(t);
  await assert.rejects(f.service.run(f.input(withJob('summary'), { arguments: { job: id(99) } })), diagnostic('leselang_task_changed'));
  assert.deepEqual(f.calls.map(call => call.type), ['current']);
  await assert.rejects(f.service.run(f.input(undefined, { expectedJobId: id(99) })), errorCode('leselang_task_changed')); await f.unchanged();
});

test('native final verification binds job backend build snapshot and kind while allowing live state advancement', native, async t => {
  for (const patch of [{ id: id(99) }, { backendId: 'org.viento.bevy' }, { buildId: id(99) }, { snapshotId: 'sha256:'+'b'.repeat(64) }, { kind: 'suite' }]) {
    const f = await fixture(t, { afterVerify: controls => Object.assign(controls.job, patch) });
    await assert.rejects(f.service.run(f.input()), errorCode('leselang_task_changed')); await f.unchanged();
  }
  const advanced = await fixture(t, { afterVerify: controls => { controls.job.status = 'succeeded'; controls.job.phase = 'completed'; controls.job.logs += 'done'; controls.job.retention.logs.total += 4; controls.job.retention.logs.retained += 4; } });
  const result = await advanced.service.run(advanced.input()); assert.equal(result.status, 'verified'); assert.equal(advanced.controls.job.status, 'succeeded'); await advanced.unchanged();
});

test('native task scope cannot execute World or proposal operations and World scope cannot gain task authority', native, async t => {
  for (const source of ['fn main() = studio.world.valid()', 'fn main() = studio.property.propose_set(object_id: "x", property_path: "/a", value: "x")']) {
    const f = await fixture(t); await assert.rejects(f.service.run(f.input(source)), errorCode('leselang_execution_failed'));
    assert.deepEqual(f.dispatches, []); assert.deepEqual(f.worldReads, []); await f.unchanged();
  }
  const f = await fixture(t, { allowWorld: true });
  await assert.rejects(f.service.run({ source: 'fn main() = studio.task.current()', arguments: {}, expectedWorldId: 'world:test', expectedRevision: revision }), errorCode('leselang_execution_failed'));
  assert.deepEqual(f.dispatches, []); assert.deepEqual(f.calls, []); await f.unchanged();
});

test('native Rust compiler refuses a lost task grant before any operation callback', native, async t => {
  const f = await fixture(t, { beforeHost: controls => controls.setPermitted(false) });
  await assert.rejects(f.service.run(f.input()), errorCode('leselang_execution_failed'));
  assert.deepEqual(f.grants, [[]]); assert.deepEqual(f.dispatches, []); assert.deepEqual(f.calls.map(call => call.type), ['current']); await f.unchanged();
});

test('native pending task reads cancel only their VM consumer and do not cancel the execution job', native, async t => {
  const entered = deferred(), pending = deferred(), controller = new AbortController();
  const f = await fixture(t, { query: async (request, controls, read) => { if (request.type === 'logs') { entered.resolve(); return pending.promise; } return read(request); } });
  const run = f.service.run(f.input(withJob('logs'), { arguments: { job: id(1) } }), { signal: controller.signal });
  await entered.promise; await assert.rejects(f.service.run(f.input()), errorCode('leselang_busy'));
  controller.abort(); await assert.rejects(run, errorCode('leselang_cancelled')); assert.equal(f.controls.job.status, 'running'); assert.deepEqual(f.commands, []);
  const ordinary = f.query({ type: 'logs', jobId: id(1), logAfter: 0 }); assert.equal(ordinary.logs.text, f.controls.job.logs);
  pending.resolve(ordinary); const next = await f.service.run(f.input()); assert.equal(next.status, 'verified'); await f.unchanged();
});

test('native disposal and policy revocation during a read publish no late result', native, async t => {
  const entered = deferred(), pending = deferred();
  const f = await fixture(t, { query: async (request, controls, read) => { if (request.type === 'logs') { entered.resolve(); return pending.promise; } return read(request); } });
  const run = f.service.run(f.input(withJob('logs'), { arguments: { job: id(1) } })); await entered.promise; f.service.dispose();
  await assert.rejects(run, errorCode('leselang_cancelled')); pending.resolve(f.query({ type: 'logs', jobId: id(1) })); assert.equal(f.controls.job.status, 'running'); await f.unchanged();
  const revoked = await fixture(t, { receipt: (value, request, controls) => { if (request.type === 'logs') controls.setPermitted(false); return value; } });
  await assert.rejects(revoked.service.run(revoked.input(withJob('logs'), { arguments: { job: id(1) } })), diagnostic('leselang_task_read_forbidden')); await revoked.unchanged();
});

test('native malformed receipts and failed application verification do not publish a task report', native, async t => {
  let getters = 0;
  const f = await fixture(t, { receipt: (value, request) => { if (request.type === 'logs') { const result = structuredClone(value); Object.defineProperty(result.logs, 'text', { enumerable: true, get() { getters++; return 'forged'; } }); return result; } return value; } });
  await assert.rejects(f.service.run(f.input(withJob('logs'), { arguments: { job: id(1) } })), diagnostic('leselang_task_invalid')); assert.equal(getters, 0); await f.unchanged();
  const invalid = await fixture(t, { invalidVerification: true }); await assert.rejects(invalid.service.run(invalid.input()), errorCode('leselang_verification_failed')); await invalid.unchanged();
});

test('native task summaries omit full plans raw event records and game/runtime state', native, async t => {
  const value = job(); value.events = [{ kind: 'large', privatePayload: 'x'.repeat(10000) }]; value.retention.events.total = value.retention.events.retained = 1;
  value.plan = { content: 'private plan must not cross' }; value.runtime = { privateState: 'hidden runtime state' };
  const f = await fixture(t, { job: value });
  for (const op of ['summary','logs']) {
    const result = await f.service.run(f.input(withJob(op), { arguments: { job: id(1) } }));
    assert.doesNotMatch(result.report.result.value, /privatePayload|private plan|hidden runtime/); assert.ok(Buffer.byteLength(result.report.result.value) <= 4096);
    if (op === 'logs') assert.deepEqual(JSON.parse(result.report.result.value).events.items, []);
  }
  await f.unchanged();
});

test('native plan observations keep absent admitted build IDs stable when a result plan appears', native, async t => {
  const value = job(); value.kind = 'plan'; delete value.buildId; delete value.snapshotId;
  const f = await fixture(t, { job: value, afterVerify: controls => { controls.job.status = 'succeeded'; controls.job.phase = 'completed'; controls.job.plan = { snapshotId: revision }; } });
  const result = await f.service.run(f.input()); assert.equal(result.task.buildId, null); assert.equal(result.task.snapshotId, null); await f.unchanged();
});

test('native terminal job output may drain without granting job-cancellation authority', native, async t => {
  const value = job('cancelled output\n'); value.status = 'cancelled'; value.phase = 'completed';
  const f = await fixture(t, { job: value, afterVerify: controls => { controls.job.logs += 'drained\n'; controls.job.retention.logs.total += 8; controls.job.retention.logs.retained += 8; } });
  const result = await f.service.run(f.input(withJob('logs'), { arguments: { job: id(1) } }));
  assert.equal(JSON.parse(result.report.result.value).logs.text, 'cancelled output\n'); assert.equal(f.controls.job.status, 'cancelled');
  assert.equal(f.controls.job.logs, 'cancelled output\ndrained\n'); await f.unchanged();
});

function planWithProblem() {
  const targetId = id(3);
  return { ...job(), kind: 'plan', status: 'failed', phase: 'completed', buildId: null, snapshotId: null,
    sceneId: targetId, targetId, targetKind: 'project',
    selection: { objectId: targetId, worldId: 'world:test', revision, sourceRevision: 'sha256:' + 'b'.repeat(64) },
    diagnostics: [{ code: 'invalid_scene', severity: 'error', message: 'private log string', sourcePath: 'documents/scenes/例.json',
      sourceRevision: revision, propertyPath: '/actors/0/speed', sourceRange: {
        encoding: 'utf-16', start: 10, end: 12, exact: true, propertyPath: '/actors/0/speed' } }] };
}

const diagnosticRequest = (f, index = '0', jobId = id(1)) => f.input(
  'fn main(job: string) = studio.task.diagnostic(job_id: job, index: ' + index + ')', { arguments: { job: jobId } });

test('native task diagnostic retains the assembly target and separate member location without raw output', native, async t => {
  const f = await fixture(t, { job: planWithProblem() });
  const result = await f.service.run(diagnosticRequest(f));
  assert.equal(result.status, 'verified'); assert.equal(result.report.effects, 1);
  assert.deepEqual(result.proposals, []); assert.deepEqual(f.grants, [['studio.task.read']]);
  assert.deepEqual(f.calls.map(row => row.type), ['current', 'diagnostic', 'current']);
  assert.deepEqual(JSON.parse(result.report.result.value), captureBuildDiagnostic(f.controls.job, 0));
  assert.doesNotMatch(result.report.result.value, /private log string|events|logs/);
  assert.deepEqual(f.worldReads, []); await f.unchanged();
});

test('native task diagnostic rejects invalid indexes, missing rows and changed identities before publication', native, async t => {
  const f = await fixture(t, { job: planWithProblem() });
  await assert.rejects(f.service.run(diagnosticRequest(f, '256')), diagnostic('leselang_task_diagnostic_index'));
  await assert.rejects(f.service.run(diagnosticRequest(f, '0', id(2))), diagnostic('leselang_task_changed'));
  assert.deepEqual(f.calls.map(row => row.type), ['current', 'current']);
  await assert.rejects(f.service.run(diagnosticRequest(f, '1')), diagnostic('leselang_task_diagnostic_unavailable'));
  for (const [patch, code] of [[{ jobId: id(99) }, 'leselang_task_changed'], [{ backendId: 'other' }, 'leselang_task_changed'],
    [{ index: 1, count: 2 }, 'leselang_task_invalid'], [{ detail: 'unexpected' }, 'leselang_task_invalid'],
    [{ sourcePath: '文'.repeat(1550) }, 'leselang_scalar_limit']]) {
    const g = await fixture(t, { job: planWithProblem(), receipt: (value, request) => request.type === 'diagnostic' ? { ...value, ...patch } : value });
    await assert.rejects(g.service.run(diagnosticRequest(g)), diagnostic(code));
  }
  const replacement = await fixture(t, { job: planWithProblem(), afterVerify: controls => controls.setJob(job()) });
  await assert.rejects(replacement.service.run(diagnosticRequest(replacement)), errorCode('leselang_task_changed'));
  await f.unchanged(); await replacement.unchanged();
});

test('a cancelled or denied native diagnostic read never cancels a task or issues an author command', native, async t => {
  const entered = deferred(), pending = deferred(), controller = new AbortController();
  const f = await fixture(t, { job: planWithProblem(), query: (request, _, read) => {
    if (request.type !== 'diagnostic') return read(request);
    entered.resolve(); return pending.promise;
  } });
  const running = f.service.run(diagnosticRequest(f), { signal: controller.signal });
  await entered.promise; controller.abort(); await assert.rejects(running, errorCode('leselang_cancelled'));
  pending.resolve(captureBuildDiagnostic(f.controls.job, 0));
  f.controls.setPermitted(false);
  await assert.rejects(f.service.run(diagnosticRequest(f)), errorCode('leselang_task_read_forbidden'));
  assert.deepEqual(f.calls.map(row => row.type), ['current', 'diagnostic']);
  assert.deepEqual(f.controls.job, planWithProblem()); await f.unchanged();
});

const changesRequest = (f, previous = id(8), jobId = id(1)) => f.input(
  'fn main(job: string, previous: string) = studio.task.diagnostic_changes(job_id: job, previous_job_id: previous)',
  { arguments: { job: jobId, previous } });
const difference = () => ({ jobId: id(1), previousJobId: id(8), backendId: 'org.viento.godot4', targetId: id(3),
  targetKind: 'project', previousCount: 2, currentCount: 1, resolved: [1], remaining: [0], added: [] });
const changesFixture = (t, options = {}) => fixture(t, { job: planWithProblem(),
  query: (request, controls, read) => request.type === 'diagnosticChanges' ? difference() : read(request), ...options });

test('native task comparison checks both plan identities and validates a complete bounded partition', native, async t => {
  const f = await changesFixture(t);
  const result = await f.service.run(changesRequest(f));
  assert.deepEqual(JSON.parse(result.report.result.value), difference());
  assert.deepEqual(f.calls.map(row => row.type), ['current', 'diagnosticChanges', 'current']);
  assert.equal(f.calls[1].jobId, id(1)); assert.equal(f.calls[1].previousJobId, id(8));
  assert.deepEqual(f.grants, [['studio.task.read']]); assert.deepEqual(result.proposals, []);
  assert.deepEqual(f.worldReads, []); await f.unchanged();
  const indices = Array.from({ length: 256 }, (_, index) => index);
  const largest = await changesFixture(t, { receipt: (row, request) => request.type === 'diagnosticChanges'
    ? { ...row, previousCount: 256, currentCount: 256, resolved: indices, remaining: [], added: [...indices] } : row });
  const full = (await largest.service.run(changesRequest(largest))).report.result.value;
  assert.ok(Buffer.byteLength(full) <= 4096);
  assert.deepEqual(JSON.parse(full).added, indices); assert.deepEqual(JSON.parse(full).resolved, indices);
  await largest.unchanged();
});

test('native diagnostic changes reject stale jobs, mismatched or partial receipts and ineligible tasks', native, async t => {
  const f = await changesFixture(t);
  for (const previous of [id(1), 'bad']) {
    await assert.rejects(f.service.run(changesRequest(f, previous)), diagnostic('leselang_task_diagnostic_changes_unavailable'));
  }
  await assert.rejects(f.service.run(changesRequest(f, id(8), id(9))), diagnostic('leselang_task_changed'));
  for (const patch of [{ kind: 'build' }, { status: 'running' }, { status: 'cancelled' }, { status: 'timeout' }]) {
    f.controls.setJob({ ...planWithProblem(), ...patch });
    await assert.rejects(f.service.run(changesRequest(f)), diagnostic('leselang_task_diagnostic_changes_unavailable'));
  }
  assert.ok(f.calls.every(row => row.type === 'current')); await f.unchanged();
  for (const [patch, code] of [[{ previousJobId: id(4) }, 'leselang_task_changed'], [{ jobId: id(9) }, 'leselang_task_changed'],
    [{ backendId: 'wrong' }, 'leselang_task_changed'], [{ targetId: 'not-a-uuid' }, 'leselang_task_invalid'],
    [{ added: [0] }, 'leselang_task_invalid'], [{ resolved: [] }, 'leselang_task_invalid'], [{ logs: 'extra' }, 'leselang_task_invalid']]) {
    const g = await changesFixture(t, { receipt: (row, request) => request.type === 'diagnosticChanges' ? { ...row, ...patch } : row });
    await assert.rejects(g.service.run(changesRequest(g)), diagnostic(code)); await g.unchanged();
  }
  const replaced = await changesFixture(t, { afterVerify: controls => controls.setJob({ ...planWithProblem(), id: id(5) }) });
  await assert.rejects(replaced.service.run(changesRequest(replaced)), errorCode('leselang_task_changed'));
  await replaced.unchanged();
});

const sourcesRequest = (f, offset = 0, previous = id(8), jobId = id(1)) => f.input(
  'fn main(job: string, previous: string) = studio.task.diagnostic_sources(job_id: job, previous_job_id: previous, offset: ' + offset + ')',
  { arguments: { job: jobId, previous } });
const sourceCounts = (sourcePath, resolved = 0, remaining = 0, added = 1) => ({ sourcePath, resolved, remaining, added });
const sourcesReceipt = (sources = [sourceCounts('documents/scenes/demo.json', 1, 1, 0)]) => ({
  jobId: id(1), previousJobId: id(8), backendId: 'org.viento.godot4', targetId: id(3), targetKind: 'project', sources });
const sourcesFixture = (t, { sources, ...options } = {}) => fixture(t, { job: planWithProblem(),
  query: (request, _, read) => request.type === 'diagnosticSources' ? sourcesReceipt(sources) : read(request), ...options });

test('native source summaries page over one owned comparison including unlocated and resolved-only rows', native, async t => {
  const sources = [sourceCounts('', 1, 1, 0), ...Array.from({ length: 32 }, (_, i) => sourceCounts('documents/scenes/' + i + '.json')),
    sourceCounts('documents/scenes/old.json', 2, 0, 0)];
  const f = await sourcesFixture(t, { sources });
  for (const [offset, nextOffset] of [[0, 16], [16, 32], [32, null], [34, null]]) {
    const result = await f.service.run(sourcesRequest(f, offset));
    assert.equal(result.status, 'verified'); assert.equal(result.report.effects, 1); assert.deepEqual(result.proposals, []);
    assert.ok(Buffer.byteLength(result.report.result.value) <= 4096);
    assert.deepEqual(JSON.parse(result.report.result.value), { ...sourcesReceipt(sources.slice(offset, offset + 16)),
      offset, total: sources.length, nextOffset });
    const { signal, ...query } = f.calls.at(-2);
    assert.ok(signal instanceof AbortSignal);
    assert.deepEqual(query, { type: 'diagnosticSources', jobId: id(1), previousJobId: id(8) });
  }
  assert.deepEqual(f.grants, Array.from({ length: 4 }, () => ['studio.task.read']));
  assert.deepEqual(f.worldReads, []); await f.unchanged();
});

test('native source summaries preserve full UTF-8 paths when the byte budget shortens a page', native, async t => {
  const sources = [sourceCounts('春'.repeat(700)), sourceCounts('空'.repeat(700))];
  const f = await sourcesFixture(t, { sources });
  for (const offset of [0, 1]) {
    const result = await f.service.run(sourcesRequest(f, offset));
    assert.ok(Buffer.byteLength(result.report.result.value) <= 4096);
    assert.deepEqual(JSON.parse(result.report.result.value), { ...sourcesReceipt([sources[offset]]),
      offset, total: 2, nextOffset: offset === 0 ? 1 : null });
  }
  const oversized = await sourcesFixture(t, { sources: [sourceCounts('文'.repeat(1400))] });
  await assert.rejects(oversized.service.run(sourcesRequest(oversized)), diagnostic('leselang_scalar_limit'));
  await f.unchanged(); await oversized.unchanged();
});

test('native source summaries reject invalid offsets, stale identities and malformed receipts', native, async t => {
  const f = await sourcesFixture(t);
  for (const offset of [513, '18446744073709551615']) {
    await assert.rejects(f.service.run(sourcesRequest(f, offset)), diagnostic('leselang_task_diagnostic_offset_invalid'));
  }
  await assert.rejects(f.service.run(sourcesRequest(f, 0, id(1))), diagnostic('leselang_task_diagnostic_changes_unavailable'));
  await assert.rejects(f.service.run(sourcesRequest(f, 0, id(8), id(9))), diagnostic('leselang_task_changed'));
  assert.ok(f.calls.every(row => row.type === 'current'));
  await assert.rejects(f.service.run(sourcesRequest(f, 2)), diagnostic('leselang_task_diagnostic_offset_invalid'));
  assert.equal(f.calls.filter(row => row.type === 'diagnosticSources').length, 1);
  await f.unchanged();
  for (const [patch, code] of [[{ previousJobId: id(4) }, 'leselang_task_changed'], [{ jobId: id(9) }, 'leselang_task_changed'],
    [{ backendId: 'wrong' }, 'leselang_task_changed'], [{ targetId: 'not-a-uuid' }, 'leselang_task_invalid'],
    [{ sources: [sourceCounts('bad', -1)] }, 'leselang_task_invalid'], [{ offset: 0 }, 'leselang_task_invalid']]) {
    const g = await sourcesFixture(t, { receipt: (row, request) => request.type === 'diagnosticSources' ? { ...row, ...patch } : row });
    await assert.rejects(g.service.run(sourcesRequest(g)), diagnostic(code)); await g.unchanged();
  }
  const changed = await sourcesFixture(t, { afterVerify: controls => controls.setJob({ ...planWithProblem(), id: id(5) }) });
  await assert.rejects(changed.service.run(sourcesRequest(changed)), errorCode('leselang_task_changed'));
  await changed.unchanged();
});

const scenesRequest = (f, offset = 0, previous = id(8), jobId = id(1)) => f.input(
  'fn main(job: string, previous: string) = studio.task.scene_changes(job_id: job, previous_job_id: previous, offset: ' + offset + ')',
  { arguments: { job: jobId, previous } });
const scenesReceipt = () => ({
  jobId: id(1), previousJobId: id(8), backendId: 'org.viento.godot4', targetId: id(3), targetKind: 'project',
  assemblyChanged: false, assemblyMoved: false, previousEntrySceneId: id(4), previousEntryTitle: '港口', entrySceneId: id(4), orderChanged: false, inputMapChange: 'unchanged',
  scenes: [{ sceneId: id(4), title: '港口', previousIndex: 0, change: 'unchanged', changedInputs: [] },
    { sceneId: id(5), title: '灯台 🌊', previousIndex: 1, change: 'source', changedInputs: ['scene'] }],
});
const scenesFixture = (t, options = {}) => fixture(t, {
  job: { ...planWithProblem(), status: 'succeeded', diagnostics: [], previousPlanJobId: id(8) },
  query: (request, _, read) => request.type === 'sceneChanges' ? scenesReceipt() : read(request), ...options,
});

test('native scene comparison reads complete UTF-8 titles across bounded pages without opening World', native, async t => {
  const scenes = Array.from({ length: 64 }, (_, i) => ({
    sceneId: id(100 + i), title: i < 16 ? 'Scene ' + i : '海'.repeat(158) + '🌊',
    change: i < 32 ? 'added' : 'removed', previousIndex: i < 32 ? null : i - 32, changedInputs: [],
  }));
  const receipt = { ...scenesReceipt(), assemblyChanged: true, previousEntrySceneId: id(132), previousEntryTitle: scenes[32].title, entrySceneId: id(100), scenes };
  const f = await scenesFixture(t, { receipt: (row, request) => request.type === 'sceneChanges' ? receipt : row });
  let offset = 0;
  do {
    const result = await f.service.run(scenesRequest(f, offset)), page = JSON.parse(result.report.result.value);
    assert.equal(result.status, 'verified'); assert.equal(result.report.effects, 1); assert.deepEqual(result.proposals, []);
    assert.ok(Buffer.byteLength(result.report.result.value) <= 4096);
    assert.ok(page.scenes.length <= 16 && page.scenes.length > 0);
    const end = offset + page.scenes.length;
    if (offset === 0) assert.equal(end, 16);
    if (offset === 16) assert.ok(end < 32);
    assert.deepEqual(page, { ...receipt, offset, total: 64, nextOffset: end === 64 ? null : end, scenes: scenes.slice(offset, end) });
    const { signal, ...query } = f.calls.at(-2);
    assert.ok(signal instanceof AbortSignal);
    assert.deepEqual(query, { type: 'sceneChanges', jobId: id(1), previousJobId: id(8) });
    offset = page.nextOffset;
  } while (offset !== null);
  const empty = await f.service.run(scenesRequest(f, 64));
  assert.deepEqual(JSON.parse(empty.report.result.value), { ...receipt, offset: 64, total: 64, nextOffset: null, scenes: [] });
  assert.ok(f.grants.every(grants => grants.length === 1 && grants[0] === 'studio.task.read'));
  assert.deepEqual(f.worldReads, []); await f.unchanged();
});

test('native scene comparison refuses unsuccessful plans, stale jobs and offsets outside the comparison', native, async t => {
  const f = await scenesFixture(t), original = f.controls.job;
  for (const offset of [65, '18446744073709551615']) {
    await assert.rejects(f.service.run(scenesRequest(f, offset)), diagnostic('leselang_task_scene_offset_invalid'));
  }
  for (const previous of ['bad', id(1)]) {
    await assert.rejects(f.service.run(scenesRequest(f, 0, previous)), diagnostic('leselang_task_scene_changes_unavailable'));
  }
  await assert.rejects(f.service.run(scenesRequest(f, 0, id(8), id(9))), diagnostic('leselang_task_changed'));
  for (const patch of [{ kind: 'build' }, { status: 'running' }, { status: 'failed' }, { status: 'cancelled' }, { status: 'timeout' }]) {
    f.controls.setJob({ ...original, ...patch });
    await assert.rejects(f.service.run(scenesRequest(f)), diagnostic('leselang_task_scene_changes_unavailable'));
  }
  assert.ok(f.calls.every(row => row.type === 'current'));
  f.controls.setJob(original);
  await assert.rejects(f.service.run(scenesRequest(f, 3)), diagnostic('leselang_task_scene_offset_invalid'));
  assert.equal(f.calls.filter(row => row.type === 'sceneChanges').length, 1);
  await f.unchanged();
});

test('native scene comparison checks both tasks, backend and unseen rows before returning a page', native, async t => {
  const receipt = scenesReceipt();
  let getters = 0;
  const rows = Array.from({ length: 17 }, (_, i) => ({ sceneId: id(4 + i), title: 'Quay', change: 'inputs', previousIndex: i, changedInputs: ['actors'] }));
  Object.defineProperty(rows[16], 'title', { enumerable: true, get() { getters++; return 'unexpected'; } });
  for (const [patch, code] of [[{ previousJobId: id(6) }, 'leselang_task_changed'], [{ jobId: id(9) }, 'leselang_task_changed'],
    [{ backendId: 'wrong' }, 'leselang_task_changed'], [{ targetId: 'bad' }, 'leselang_task_invalid'],
    [{ targetKind: 'scene2d' }, 'leselang_task_invalid'], [{ offset: 0 }, 'leselang_task_invalid'],
    [{ scenes: [receipt.scenes[0], receipt.scenes[0]] }, 'leselang_task_invalid'], [{ scenes: rows }, 'leselang_task_invalid']]) {
    const f = await scenesFixture(t, { receipt: (row, request) => request.type === 'sceneChanges' ? { ...row, ...patch } : row });
    await assert.rejects(f.service.run(scenesRequest(f)), diagnostic(code)); await f.unchanged();
  }
  assert.equal(getters, 0);
  for (const [errorCode, code] of [['build_job_missing', 'leselang_task_changed'], ['build_scene_changes_invalid', 'leselang_task_invalid']]) {
    const unavailable = await scenesFixture(t, { query(request, _, read) {
      if (request.type === 'sceneChanges') throw Object.assign(new Error('Unusable comparison'), { errorCode });
      return read(request);
    } });
    await assert.rejects(unavailable.service.run(scenesRequest(unavailable)), diagnostic(code));
    await unavailable.unchanged();
  }
  for (const update of [{ id: id(9) }, { status: 'cancelled' }]) {
    const changed = await scenesFixture(t, { afterVerify: controls => controls.setJob({ ...controls.job, ...update }) });
    await assert.rejects(changed.service.run(scenesRequest(changed)), errorCode('leselang_task_changed'));
    await changed.unchanged();
  }
});

for (const [type, setup, requestFor, receipt] of [['diagnosticChanges', changesFixture, changesRequest, difference],
  ['diagnosticSources', sourcesFixture, sourcesRequest, sourcesReceipt], ['sceneChanges', scenesFixture, scenesRequest, scenesReceipt]]) {
  test('native ' + type + ' discards cancelled or denied reads without changing either plan', native, async t => {
    const entered = deferred(), pending = deferred(), controller = new AbortController();
    const f = await setup(t, { query: (request, _, read) => {
      if (request.type !== type) return read(request);
      entered.resolve(); return pending.promise;
    } });
    const before = structuredClone(f.controls.job);
    const running = f.service.run(requestFor(f), { signal: controller.signal });
    await entered.promise; controller.abort(); await assert.rejects(running, errorCode('leselang_cancelled'));
    pending.resolve(receipt());
    f.controls.setPermitted(false);
    await assert.rejects(f.service.run(requestFor(f)), errorCode('leselang_task_read_forbidden'));
    assert.deepEqual(f.calls.map(row => row.type), ['current', type]);
    assert.deepEqual(f.controls.job, before); await f.unchanged();
    const revoked = await setup(t, { receipt(row, request, controls) {
      if (request.type === type) controls.setPermitted(false);
      return row;
    } });
    await assert.rejects(revoked.service.run(requestFor(revoked)), diagnostic('leselang_task_read_forbidden'));
    await revoked.unchanged();
  });
}

const indicesRequest = (f, overrides = {}) => f.input(
  overrides.path === undefined
    ? 'fn main(job: string, previous: string, group: string, level: string) = studio.task.diagnostic_indices(job_id: job, previous_job_id: previous, change: group, severity: level)'
    : 'fn main(job: string, previous: string, group: string, level: string, path: string) = studio.task.source_diagnostic_indices(job_id: job, previous_job_id: previous, change: group, severity: level, source_path: path)',
  { arguments: { job: id(1), previous: id(8), group: 'remaining', level: 'error', ...overrides } });
const indexReceipt = request => ({ jobId: request.jobId, previousJobId: request.previousJobId,
  backendId: 'org.viento.godot4', targetId: id(3), targetKind: 'project',
  change: request.change, severity: request.severity, indices: [0],
  ...(request.sourcePath === undefined ? {} : { sourcePath: request.sourcePath }) });
const indicesFixture = (t, options = {}) => fixture(t, { job: planWithProblem(),
  query: (request, _, read) => request.type === 'diagnosticIndices' ? indexReceipt(request) : read(request), ...options });

test('native diagnostic navigator binds the requested group and severity to the current task without exposing source', native, async t => {
  const f = await indicesFixture(t);
  const result = await f.service.run(indicesRequest(f));
  assert.deepEqual(f.calls.map(row => row.type), ['current', 'diagnosticIndices', 'current']);
  const expected = { type: 'diagnosticIndices', jobId: id(1), previousJobId: id(8), change: 'remaining', severity: 'error' };
  const { signal, ...query } = f.calls[1];
  assert.ok(signal instanceof AbortSignal); assert.deepEqual(query, expected);
  assert.deepEqual(JSON.parse(result.report.result.value), indexReceipt(expected));
  assert.deepEqual(result.proposals, []); assert.deepEqual(f.grants, [['studio.task.read']]);
  assert.deepEqual(f.worldReads, []); await f.unchanged();
  const indices = Array.from({ length: 256 }, (_, i) => i);
  const largest = await indicesFixture(t, { job: { ...planWithProblem(), kind: 'build', selection: undefined },
    receipt: (row, request) => request.type === 'diagnosticIndices' ? { ...row, indices } : row });
  const full = await largest.service.run(indicesRequest(largest, { previous: '', group: 'all', level: 'all' }));
  assert.ok(Buffer.byteLength(full.report.result.value) <= 4096);
  assert.deepEqual(JSON.parse(full.report.result.value).indices, indices);
  await largest.unchanged();
});

test('native source navigation returns exact paths and whole lists within the VM byte budget', native, async t => {
  const sourcePath = 'documents/scenes/春 の 海🌊.json';
  const indices = Array.from({ length: 256 }, (_, i) => i);
  const f = await indicesFixture(t, { receipt: (row, request) => request.type === 'diagnosticIndices' ? { ...row, indices } : row });
  const result = await f.service.run(indicesRequest(f, { path: sourcePath }));
  const { signal, ...query } = f.calls[1];
  assert.ok(signal instanceof AbortSignal);
  assert.deepEqual(query, { type: 'diagnosticIndices', jobId: id(1), previousJobId: id(8), change: 'remaining', severity: 'error', sourcePath });
  assert.deepEqual(JSON.parse(result.report.result.value), { ...indexReceipt(query), indices });
  assert.ok(Buffer.byteLength(result.report.result.value) <= 4096);
  assert.deepEqual(result.proposals, []); assert.deepEqual(f.grants, [['studio.task.read']]);
  await assert.rejects(f.service.run(indicesRequest(f, { path: '文'.repeat(1070) })), diagnostic('leselang_scalar_limit'));
  assert.deepEqual(f.worldReads, []); await f.unchanged();
});

test('native source navigation rejects empty or malformed paths before reading and rejects missing or mismatched response paths', native, async t => {
  const f = await indicesFixture(t);
  for (const path of ['', '/root/file', '../other', 'doc/./item', 'doc//item', 'C:/root/file', 'doc\\item', 'doc\nitem']) {
    await assert.rejects(f.service.run(indicesRequest(f, { path })), diagnostic('leselang_task_diagnostic_filter_invalid'));
  }
  assert.ok(f.calls.every(row => row.type === 'current')); await f.unchanged();
  for (const sourcePath of [undefined, 'documents/scenes/Demo.json']) {
    const changed = await indicesFixture(t, { receipt(row, request) {
      if (request.type !== 'diagnosticIndices') return row;
      const { sourcePath: ignored, ...other } = row;
      return sourcePath === undefined ? other : { ...other, sourcePath };
    } });
    await assert.rejects(changed.service.run(indicesRequest(changed, { path: 'documents/scenes/demo.json' })), diagnostic('leselang_task_invalid'));
    await changed.unchanged();
  }
});

test('native diagnostic navigation rejects unsupported filters and tasks before reading the diagnostic list', native, async t => {
  const f = await indicesFixture(t);
  for (const patch of [{ previous: '' }, { previous: 'bad' }, { previous: id(1) }, { group: 'all' },
    { group: 'resolved' }, { group: 'other' }, { level: 'fatal' }]) {
    await assert.rejects(f.service.run(indicesRequest(f, patch)), diagnostic('leselang_task_diagnostic_filter_invalid'));
  }
  await assert.rejects(f.service.run(indicesRequest(f, { job: id(7) })), diagnostic('leselang_task_changed'));
  for (const patch of [{ kind: 'run' }, { kind: 'build' }, { status: 'running' }, { status: 'cancelled' }, { status: 'timeout' }]) {
    f.controls.setJob({ ...planWithProblem(), ...patch });
    await assert.rejects(f.service.run(indicesRequest(f)), diagnostic('leselang_task_diagnostic_indices_unavailable'));
  }
  assert.ok(f.calls.every(row => row.type === 'current')); await f.unchanged();
});

test('native diagnostic navigation rejects stale tasks, changed filters and malformed index lists', native, async t => {
  for (const [patch, code] of [[{ previousJobId: id(6) }, 'leselang_task_changed'], [{ jobId: id(7) }, 'leselang_task_changed'],
    [{ backendId: 'other' }, 'leselang_task_changed'], [{ change: 'added' }, 'leselang_task_invalid'],
    [{ severity: 'warning' }, 'leselang_task_invalid'], [{ indices: [0, 0] }, 'leselang_task_invalid'],
    [{ indices: [256] }, 'leselang_task_invalid'], [{ sourcePath: 'private' }, 'leselang_task_invalid']]) {
    const f = await indicesFixture(t, { receipt: (row, request) => request.type === 'diagnosticIndices' ? { ...row, ...patch } : row });
    await assert.rejects(f.service.run(indicesRequest(f)), diagnostic(code)); await f.unchanged();
  }
  const replaced = await indicesFixture(t, { afterVerify: controls => controls.setJob({ ...planWithProblem(), id: id(6) }) });
  await assert.rejects(replaced.service.run(indicesRequest(replaced)), errorCode('leselang_task_changed'));
  await replaced.unchanged();
});

for (const filters of [{}, { path: 'documents/scenes/demo.json' }]) {
  test('cancelled or denied navigation preserves the task and author source ' + (filters.path ? 'with a path' : 'without a path'), native, async t => {
    const entered = deferred(), pending = deferred(), controller = new AbortController();
    const f = await indicesFixture(t, { query: (request, _, read) => {
      if (request.type !== 'diagnosticIndices') return read(request);
      entered.resolve(); return pending.promise;
    } });
    const running = f.service.run(indicesRequest(f, filters), { signal: controller.signal });
    await entered.promise; controller.abort(); await assert.rejects(running, errorCode('leselang_cancelled'));
    pending.resolve(indexReceipt(f.calls[1]));
    f.controls.setPermitted(false);
    await assert.rejects(f.service.run(indicesRequest(f, filters)), errorCode('leselang_task_read_forbidden'));
    assert.deepEqual(f.calls.map(row => row.type), ['current', 'diagnosticIndices']);
    assert.deepEqual(f.controls.job, planWithProblem()); await f.unchanged();
    const revoked = await indicesFixture(t, { receipt(row, request, controls) {
      if (request.type === 'diagnosticIndices') controls.setPermitted(false);
      return row;
    } });
    await assert.rejects(revoked.service.run(indicesRequest(revoked, filters)), diagnostic('leselang_task_read_forbidden'));
    await revoked.unchanged();
  });
}

const progressJob = () => ({ ...job(), mode: 'progress', targetKind: 'project', targetId: id(3),
  progressPreview: {
    identity: { gameId: id(4), assemblyId: id(3), slotId: 'review-1', contentVersion: 2 },
    initialRevision: null, initialGeneration: null, opened: true, saved: 1, rejected: 2, unknown: 0,
    lastSavedRevision: 'sha256:' + 'd'.repeat(64),
  } });
const inspectProgress = f => f.input(withJob('progress'), { arguments: { job: id(1) } });

test('native hosted progress observation keeps save results across cancellation without exposing player data', native, async t => {
  const f = await fixture(t, { job: progressJob() });
  for (const status of ['running', 'cancelled']) {
    const current = { ...progressJob(), status };
    f.controls.setJob(current);
    const result = await f.service.run(inspectProgress(f));
    assert.equal(result.status, 'verified');
    assert.deepEqual(JSON.parse(result.report.result.value), { jobId: id(1), buildId: id(2), backendId: 'org.viento.godot4',
      snapshotId: revision, kind: 'run', status, ...current.progressPreview });
    assert.deepEqual(result.proposals, []);
    assert.ok(Buffer.byteLength(result.report.result.value) <= 4096);
  }
  assert.deepEqual(f.grants, [['studio.task.read'], ['studio.task.read']]);
  assert.deepEqual(f.worldReads, []);
  assert.deepEqual(f.calls.map(row => row.type), ['current','progress','current','current','progress','current']);
  await f.unchanged();
});

test('native hosted progress rejects other modes, denied access, injected player data and stale replies', native, async t => {
  const f = await fixture(t);
  await assert.rejects(f.service.run(inspectProgress(f)), diagnostic('leselang_task_progress_unavailable'));
  f.controls.setPermitted(false);
  await assert.rejects(f.service.run(inspectProgress(f)), errorCode('leselang_task_read_forbidden'));
  const raw = await fixture(t, { job: progressJob(), receipt: (value, request) => request.type === 'progress'
    ? { ...value, entries: [{ key: 'coins', value: 17 }] } : value });
  await assert.rejects(raw.service.run(inspectProgress(raw)), diagnostic('leselang_task_invalid'));
  const stale = await fixture(t, { job: progressJob(), afterVerify: controls => controls.setJob({ ...progressJob(), buildId: id(8) }) });
  await assert.rejects(stale.service.run(inspectProgress(stale)), errorCode('leselang_task_changed'));
  for (const owner of [f, raw, stale]) await owner.unchanged();
});

test('native hosted progress cancellation abandons the observer and drains late data without cancelling a run', native, async t => {
  const entered = deferred(), late = deferred(), controller = new AbortController();
  const f = await fixture(t, { job: progressJob(), query: async (request, controls, read) => {
    if (request.type === 'progress') { entered.resolve(); return late.promise; }
    return read(request);
  } });
  const pending = f.service.run(inspectProgress(f), { signal: controller.signal });
  await entered.promise;
  controller.abort();
  await assert.rejects(pending, errorCode('leselang_cancelled'));
  late.resolve(capturePreviewProgressTask(f.controls.job));
  assert.equal(f.controls.job.status, 'running');
  assert.equal((await f.service.run(f.input())).status, 'verified');
  await f.unchanged();
});
