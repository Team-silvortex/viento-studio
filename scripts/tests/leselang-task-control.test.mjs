import test from 'node:test';
import assert from 'node:assert/strict';
import { createOperationRegistry } from '../vendor/leselang/operations/index.js';
import { captureLeselangRun, captureLeselangCatalog, LESELANG_OPERATIONS, LESELANG_TASK_OPERATIONS,
  LESELANG_TASK_SCOPE, LESELANG_TASK_READ_CAPABILITY, LESELANG_TASK_LIMITS } from '../../engine/leselang-control.mjs';
import { describeLeselangControl, describeLeselangTaskControl, LESELANG_TASK_OPERATION_POLICIES } from '../../engine/leselang-control-manifest.mjs';
const id = '11111111-1111-4111-8111-111111111111';
const input = () => ({ scope: LESELANG_TASK_SCOPE, source: 'fn main() = studio.task.current()', arguments: {}, expectedJobId: id });

test('task scope exposes twelve read-only operations while default World declarations stay exact', () => {
  assert.equal(LESELANG_OPERATIONS.length, 32); assert.ok(LESELANG_OPERATIONS.every(op => !op.name.startsWith('studio.task.')));
  assert.deepEqual(LESELANG_TASK_OPERATIONS.map(op => [op.name, op.parameters, op.result, op.capability]), [
    ['studio.task.current', {}, 'optional_string', 'studio.task.read'],
    ['studio.task.summary', { job_id: 'string' }, 'string', 'studio.task.read'],
    ['studio.task.logs', { job_id: 'string', offset: 'integer' }, 'string', 'studio.task.read'],
    ['studio.task.diagnostic', { job_id: 'string', index: 'integer' }, 'string', 'studio.task.read'],
    ['studio.task.diagnostic_changes', { job_id: 'string', previous_job_id: 'string' }, 'string', 'studio.task.read'],
    ['studio.task.diagnostic_indices', { job_id: 'string', previous_job_id: 'string', change: 'string', severity: 'string' }, 'string', 'studio.task.read'],
    ['studio.task.source_diagnostic_indices', { job_id: 'string', previous_job_id: 'string', change: 'string', severity: 'string', source_path: 'string' }, 'string', 'studio.task.read'],
    ['studio.task.diagnostic_sources', { job_id: 'string', previous_job_id: 'string', offset: 'integer' }, 'string', 'studio.task.read'],
    ['studio.task.playtest', { job_id: 'string' }, 'string', 'studio.task.read'],
    ['studio.task.standalone', { job_id: 'string' }, 'string', 'studio.task.read'],
    ['studio.task.progress', { job_id: 'string' }, 'string', 'studio.task.read'],
    ['studio.task.scene_changes', { job_id: 'string', previous_job_id: 'string', offset: 'integer' }, 'string', 'studio.task.read'],
  ]);
  const registry = createOperationRegistry(LESELANG_TASK_OPERATIONS.map(op => ({ ...op, handle() {} })));
  assert.deepEqual(JSON.parse(JSON.stringify(registry.describe())), LESELANG_TASK_OPERATIONS);
  assert.ok(LESELANG_TASK_OPERATIONS.every(op => Object.isFrozen(op) && Object.isFrozen(op.parameters)));
  assert.equal(LESELANG_TASK_READ_CAPABILITY, 'studio.task.read'); assert.equal(LESELANG_TASK_LIMITS.logCodeUnits, 256);
});

test('task run capture detaches named strings and admits only an explicit task owner or null', () => {
  const raw = input(); raw.arguments = { job: id, source: '日本語😀\r\n' };
  const checked = captureLeselangRun(raw); raw.arguments.job = 'mutated';
  assert.equal(checked.arguments.job, id); assert.equal(checked.arguments.source, '日本語😀\r\n'); assert.ok(Object.isFrozen(checked)); assert.ok(Object.isFrozen(checked.arguments));
  assert.equal(captureLeselangRun({ ...input(), expectedJobId: null }).expectedJobId, null);
  for (const patch of [{ scope: 'saved-world' }, { scope: undefined }, { scope: 'task' }, { expectedJobId: 'not-a-job' },
    { expectedJobId: undefined }, { expectedWorldId: 'world' }, { expectedRevision: 'sha256:'+'a'.repeat(64) }, { allowProposals: false },
    { runtime: 'wasm' }, { executable: '/bin/sh' }, { command: 'run' }, { action: 'cancel' }, { apply: true }, { source: '\ud800' },
    { arguments: { job: null } }, { arguments: { offset: 0 } }, { arguments: { source: '中'.repeat(1400) } }]) {
    assert.throws(() => captureLeselangRun({ ...input(), ...patch }), { errorCode: 'leselang_request_invalid' });
  }
  const missing = input(); delete missing.expectedJobId; assert.throws(() => captureLeselangRun(missing));
});

test('task catalog scope and run accessors reject without evaluating executable input', () => {
  assert.deepEqual(captureLeselangCatalog(), {}); assert.deepEqual(captureLeselangCatalog({ scope: LESELANG_TASK_SCOPE }), { scope: LESELANG_TASK_SCOPE });
  for (const value of [{ scope: 'world' }, { scope: LESELANG_TASK_SCOPE, root: '/tmp' }, { expectedJobId: id }]) assert.throws(() => captureLeselangCatalog(value));
  let called = 0;
  for (const key of ['scope', 'expectedJobId', 'source', 'arguments']) {
    const raw = input(); Object.defineProperty(raw, key, { enumerable: true, get() { called++; return 'unsafe'; } }); assert.throws(() => captureLeselangRun(raw));
  }
  const catalog = {}; Object.defineProperty(catalog, 'scope', { enumerable: true, get() { called++; return LESELANG_TASK_SCOPE; } });
  assert.throws(() => captureLeselangCatalog(catalog)); assert.equal(called, 0);
});

test('task manifest requires runtime, host output port and independent strict-true read policy', () => {
  const ready = { runtimeAvailable: true, taskOutputAvailable: true, canReadTasks: true }, manifest = describeLeselangTaskControl(ready);
  assert.equal(manifest.scope, LESELANG_TASK_SCOPE); assert.equal(manifest.snapshot, 'current-host-task'); assert.equal(manifest.operations.length, 12);
  assert.ok(!describeLeselangTaskControl({ ...ready, previewOnly: true }).operations.some(op => op.name === 'studio.task.scene_changes'));
  assert.ok(manifest.operations.every(op => op.available && op.effect === 'read')); assert.deepEqual(manifest.proposals, { requestOptIn: false, maxPerRun: 0, programApply: false });
  assert.deepEqual(manifest.unmapped, ['raw-event-records', 'execution', 'job-cancellation', 'author-writes']);
  for (const [key, reason] of [['runtimeAvailable', 'runtime_unavailable'], ['taskOutputAvailable', 'task_output_unavailable'], ['canReadTasks', 'task_read_policy_denied']]) {
    for (const value of [false, 1, 'true']) assert.ok(describeLeselangTaskControl({ ...ready, [key]: value }).operations.every(op => !op.available && op.unavailableReasons.includes(reason)));
  }
  assert.ok(LESELANG_TASK_OPERATION_POLICIES.every(op => Object.isFrozen(op) && Object.isFrozen(op.requirements)));
  assert.equal(describeLeselangControl({ runtimeAvailable: true }).operations.length, 32); assert.equal(describeLeselangControl().snapshot, 'saved-world');
});
