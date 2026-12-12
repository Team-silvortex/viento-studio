import test from 'node:test';
import assert from 'node:assert/strict';
import { captureDiagnosticIndices, validateDiagnosticIndices, filterDiagnosticRows,
  navigableDiagnosticIndices, diagnosticStep, diagnosticShortcut } from '../../engine/build-diagnostic-navigation.mjs';

const revision = 'sha256:' + 'a'.repeat(64);
const row = (severity = 'error') => ({ code: 'invalid', sourcePath: 'doc/星空 🎵.json', sourceRevision: revision,
  severity, propertyPath: '/actors/0/size' });
const job = () => ({ kind: 'plan', id: 'current', status: 'failed', backendId: 'backend', sceneId: 'scene',
  diagnostics: [row(), { code: 'unlocated' }, row('warning'), row(), { ...row(), sourceRevision: '' }, row('info')] });
const filters = { change: 'all', severity: 'all', previousJobId: '' };
const result = { jobId: 'current', targetId: 'scene', targetKind: 'scene2d', backendId: 'backend', ...filters, indices: [0, 2, 3, 5] };
const changes = { jobId: 'current', targetId: 'scene', targetKind: 'scene2d', backendId: 'backend',
  previousJobId: 'previous', previousCount: 4, currentCount: 6, added: [0, 1, 3], remaining: [2, 4, 5], resolved: [1] };
const added = { ...filters, previousJobId: 'previous', change: 'added' };

test('navigation keeps report order, repeated occurrences and source headers without exposing source bytes', () => {
  const input = job();
  for (const [value, key] of [[input, 'logs'], [input.diagnostics[0], 'message']]) {
    Object.defineProperty(value, key, { get() { assert.fail('unrelated field read'); } });
  }
  const captured = captureDiagnosticIndices(input, filters);
  assert.deepEqual(captured, result);
  input.diagnostics.length = 0;
  assert.deepEqual(captured.indices, [0, 2, 3, 5]);
  assert.ok(Object.isFrozen(captured) && Object.isFrozen(captured.indices));
  assert.deepEqual(captureDiagnosticIndices(input, filters).indices, []);
  const project = { ...job(), kind: 'build', targetKind: 'project', targetId: 'scene' };
  assert.deepEqual(captureDiagnosticIndices(project, filters), { ...result, targetKind: 'project' });
});

test('change and severity intersect with a localized subset without renumbering or admitting historical indices', () => {
  const input = job(), subset = input.diagnostics.map((row, index) => ({ ...row, index })).slice(1);
  const filtered = filterDiagnosticRows(subset, { ...added, changes });
  assert.deepEqual(filtered.map(r => r.index), [1, 3]);
  assert.deepEqual(navigableDiagnosticIndices(input, filtered), [3]);
  assert.deepEqual(captureDiagnosticIndices(input, added, changes).indices, [0, 3]);
  for (const [severity, indices] of [['error', []], ['warning', [2]], ['info', [5]], ['all', [2, 5]]]) {
    const request = { ...added, change: 'remaining', severity };
    assert.deepEqual(captureDiagnosticIndices(input, request, changes), { ...result, ...request, indices });
  }
  assert.deepEqual(filterDiagnosticRows(subset, { change: 'added' }), []);
  assert.deepEqual(navigableDiagnosticIndices({ ...input, status: 'cancelled' }, subset), []);
});

test('unsupported jobs, foreign comparisons and invalid filters cannot produce an order', () => {
  for (const patch of [{ kind: 'run' }, { status: 'timeout' }, { status: 'cancelled' }, { status: 'running' },
    { targetId: 'other' }, { diagnostics: Array(257).fill(row()) }]) {
    assert.throws(() => captureDiagnosticIndices({ ...job(), ...patch }, filters));
  }
  for (const patch of [{ jobId: 'wrong' }, { previousJobId: 'other' }, { targetId: 'member' },
    { targetKind: 'project' }, { backendId: 'other' }, { currentCount: 7 }, { added: [1, 1, 3] }]) {
    assert.throws(() => captureDiagnosticIndices(job(), added, { ...changes, ...patch }));
  }
  for (const patch of [{ previousJobId: 'previous' }, { change: 'remaining' }, { change: 'resolved' },
    { severity: 'hint' }, { sourcePath: 'external' }]) assert.throws(() => captureDiagnosticIndices(job(), { ...filters, ...patch }));
  assert.throws(() => captureDiagnosticIndices(job(), added));
  assert.throws(() => captureDiagnosticIndices({ ...job(), kind: 'build' }, added, changes));
});

test('a detached receipt is strictly increasing and fits the bounded VM result', () => {
  for (const indices of [[2, 2], [2, 0], [256], [-1], [1.2], [null], new Array(2)]) {
    assert.throws(() => validateDiagnosticIndices({ ...result, indices }), { errorCode: 'build_diagnostic_indices_invalid' });
  }
  let reads = 0;
  assert.throws(() => validateDiagnosticIndices({ ...result, get indices() { reads++; } }));
  assert.throws(() => validateDiagnosticIndices({ ...result, body: 'raw' }));
  assert.equal(reads, 0);
  const full = captureDiagnosticIndices({ ...job(), diagnostics: Array(256).fill(row()) }, filters);
  assert.equal(full.indices.length, 256);
  assert.ok(Buffer.byteLength(JSON.stringify(full)) < 4096);
});

test('stepping wraps in either direction and ignores stale cursors and unrelated shortcuts', () => {
  const order = [1, 3, 7];
  for (const [index, direction, expected] of [[null, 1, 1], [null, -1, 7], [1, -1, 7], [7, 1, 1],
    [3, 1, 7], [7, -1, 3], [2, 1, null], [1, 0, null]]) assert.equal(diagnosticStep(order, index, direction), expected);
  assert.equal(diagnosticStep([], null, 1), null);
  assert.equal(diagnosticShortcut({ key: 'F8', shiftKey: true }), -1);
  assert.equal(diagnosticShortcut({ key: 'F8' }), 1);
  for (const patch of [{ key: 'F7' }, { repeat: true }, { isComposing: true }, { keyCode: 229 }, { defaultPrevented: true },
    { ctrlKey: true }, { metaKey: true }, { altKey: true }]) assert.equal(diagnosticShortcut({ key: 'F8', ...patch }), 0);
});
