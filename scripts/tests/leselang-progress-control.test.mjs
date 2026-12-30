import test from 'node:test';
import assert from 'node:assert/strict';
import { createOperationRegistry } from '../vendor/leselang/operations/index.js';
import { LESELANG_OPERATIONS, LESELANG_TASK_OPERATIONS } from '../../engine/leselang-control.mjs';
import { LESELANG_PROGRESS_SCOPE, LESELANG_PROGRESS_READ_CAPABILITY, LESELANG_PROGRESS_OPERATIONS,
  captureLeselangProgressCatalog, captureLeselangProgressRun, isLeselangProgressScope,
  describeLeselangProgressControl, leselangProgressSummary } from '../../engine/leselang-progress-control.mjs';
const identity = () => ({ gameId: '11111111-1111-4111-8111-111111111111', assemblyId: '22222222-2222-4222-8222-222222222222', slotId: 'default', contentVersion: 1 });
const request = () => ({ scope: 'game-progress', expectedIdentity: identity(), expectedRevision: null, source: 'fn main() = studio.progress.summary()', arguments: {} });

test('progress retains four reads and adds two transfer plans separate from World and task scopes', () => {
  assert.equal(LESELANG_PROGRESS_SCOPE, 'game-progress'); assert.equal(LESELANG_PROGRESS_READ_CAPABILITY, 'studio.progress.read');
  assert.equal(LESELANG_OPERATIONS.length, 32); assert.equal(LESELANG_TASK_OPERATIONS.length, 12);
  assert.equal(LESELANG_TASK_OPERATIONS.find(op => op.name === 'studio.task.progress')?.capability, 'studio.task.read');
  assert.ok(LESELANG_TASK_OPERATIONS.every(op => op.name.startsWith('studio.task.') && op.capability === 'studio.task.read'));
  assert.deepEqual(LESELANG_PROGRESS_OPERATIONS.map(op => [op.name, op.parameters, op.result, op.capability]), [
    ['studio.progress.summary', {}, 'string', 'studio.progress.read'],
    ['studio.progress.keys.page', { offset: 'integer' }, 'string_list', 'studio.progress.read'],
    ['studio.progress.value.read', { key: 'string' }, 'optional_string', 'studio.progress.read'],
    ['studio.progress.recovery.review', {}, 'string', 'studio.progress.read'],
    ['studio.progress.transfer.export_plan', {}, 'string', 'studio.progress.read'],
    ['studio.progress.transfer.import_plan', { transfer_revision: 'string' }, 'string', 'studio.progress.read'],
  ]);
  assert.deepEqual(JSON.parse(JSON.stringify(createOperationRegistry(LESELANG_PROGRESS_OPERATIONS.map(schema => ({ ...schema, handle() {} }))).describe())), LESELANG_PROGRESS_OPERATIONS);
  assert.ok(LESELANG_PROGRESS_OPERATIONS.every(op => Object.isFrozen(op) && Object.isFrozen(op.parameters)));
});

test('progress run captures a detached exact identity and exact nullable revision with bounded named strings', () => {
  const raw = request(); raw.arguments = { text: '日本語😀\r\n' }; const result = captureLeselangProgressRun(raw);
  raw.expectedIdentity.slotId = 'changed'; raw.arguments.text = 'changed'; assert.equal(result.expectedIdentity.slotId, 'default'); assert.equal(result.arguments.text, '日本語😀\r\n');
  assert.ok(Object.isFrozen(result.expectedIdentity)); assert.ok(Object.isFrozen(result.arguments));
  assert.equal(result.expectedRevision, null);
  assert.equal(captureLeselangProgressRun({ ...request(), expectedRevision: 'sha256:'+'a'.repeat(64) }).expectedRevision, 'sha256:'+'a'.repeat(64));
  for (const expectedStatus of ['busy', 'interrupted']) {
    assert.equal(captureLeselangProgressRun({ ...request(), expectedStatus }).expectedStatus, expectedStatus);
  }
  const wrong = [{ expectedStatus: 'ready' }, { expectedStatus: 'missing' }, { expectedStatus: undefined },
    { expectedStatus: 'busy', expectedRevision: 'sha256:'+'b'.repeat(64) }, { expectedRevision: undefined }, { expectedRevision: '*' }, { expectedRevision: 'missing' }, { expectedRevision: 'sha256:'+'A'.repeat(64) },
    { expectedWorldId: 'author' }, { expectedJobId: null }, { allowProposals: false }, { runtime: 'wasm' }, { dataRoot: '/tmp' },
    { source: '\ud800' }, { arguments: { key: 1 } }, { arguments: { bad: '中'.repeat(1400) } }, { scope: 'host-task' }];
  for (const patch of wrong) assert.throws(() => captureLeselangProgressRun({ ...request(), ...patch }), { errorCode: 'leselang_request_invalid' });
  for (const key of ['gameId', 'assemblyId', 'slotId', 'contentVersion']) {
    const bad = request(); delete bad.expectedIdentity[key]; assert.throws(() => captureLeselangProgressRun(bad), { errorCode: 'leselang_request_invalid' });
  }
  for (const patch of [{ slotId: '../slot' }, { contentVersion: '1' }, { contentVersion: 0 }, { gameId: 'world:test' }, { path: '/save' }]) {
    assert.throws(() => captureLeselangProgressRun({ ...request(), expectedIdentity: { ...identity(), ...patch } }), { errorCode: 'leselang_request_invalid' });
  }
});

test('progress catalog is explicit and rejects executable fields and inherited scope without executing getters', () => {
  assert.deepEqual(captureLeselangProgressCatalog({ scope: 'game-progress', identity: identity() }), { scope: 'game-progress', identity: identity() });
  for (const input of [{}, { scope: 'game-progress' }, { scope: 'game-progress', identity: identity(), expectedRevision: null }, { scope: 'game-progress', identity: identity(), root: '/tmp' }]) assert.throws(() => captureLeselangProgressCatalog(input));
  let called = 0;
  for (const key of ['scope', 'source', 'expectedIdentity', 'expectedRevision', 'arguments']) {
    const raw = request(); Object.defineProperty(raw, key, { enumerable: true, get() { called++; return 'unsafe'; } });
    if (key === 'scope') assert.equal(isLeselangProgressScope(raw), false);
    assert.throws(() => captureLeselangProgressRun(raw));
  }
  const nested = request(); Object.defineProperty(nested.expectedIdentity, 'gameId', { enumerable: true, get() { called++; return 'unsafe'; } });
  assert.throws(() => captureLeselangProgressRun(nested));
  assert.equal(isLeselangProgressScope(Object.create({ scope: 'game-progress' })), false); assert.equal(called, 0);
});

test('progress discovery advertises readiness without granting writes, continuation or World access', () => {
  const options = { runtimeAvailable: true, progressSnapshotAvailable: true, progressRecoveryAvailable: true, progressProfileAvailable: true, progressTransferAvailable: true, canReadProgress: true }, manifest = describeLeselangProgressControl(options);
  assert.equal(manifest.scope, 'game-progress'); assert.equal(manifest.snapshot, 'durable-game-progress'); assert.ok(manifest.operations.every(op => op.available && op.effect === 'read'));
  assert.deepEqual(manifest.proposals, { requestOptIn: false, maxPerRun: 0, programApply: false });
  for (const [key, reason] of [['runtimeAvailable', 'runtime_unavailable'], ['progressSnapshotAvailable', 'progress_snapshot_unavailable'], ['canReadProgress', 'progress_read_policy_denied']]) {
    for (const value of [false, 1, 'true']) assert.ok(describeLeselangProgressControl({ ...options, [key]: value }).operations.every(op => !op.available && op.unavailableReasons.includes(reason)));
  }
  const summary = leselangProgressSummary({ identity: identity(), status: 'ready', revision: 'sha256:'+'a'.repeat(64), generation: 1, entries: [{ key: 'secret', value: 'private' }], diagnostics: [] });
  assert.equal(summary.keyCount, 1); assert.equal(summary.entries, undefined); assert.doesNotMatch(JSON.stringify(summary), /secret|private/);
});
