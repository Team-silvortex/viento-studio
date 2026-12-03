import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { createNodeOperationHost } from '../vendor/leselang/node/index.js';
import { createLeselangService } from '../lib/leselang-service.mjs';
import { createNodeLeselangRuntime } from '../lib/leselang-runtime.mjs';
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
  const rawQuery = request => request.type === 'current' ? captureProjectJobTask(current) : captureProjectJobOutput(current,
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
  assert.equal(result.currentTask.jobId, id(1)); assert.equal(result.operations.length, 3); assert.equal(result.world, undefined); assert.equal(result.canPropose, false);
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
