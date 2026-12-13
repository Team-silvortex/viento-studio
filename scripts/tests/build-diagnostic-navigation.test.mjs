import test from 'node:test';
import assert from 'node:assert/strict';
import { captureDiagnosticIndices, validateDiagnosticIndices, filterDiagnosticRows,
  diagnosticSourceCounts, diagnosticSourceNavigation, diagnosticFileSteps, navigableDiagnosticIndices, diagnosticStep, diagnosticShortcut } from '../../engine/build-diagnostic-navigation.mjs';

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

test('exact saved paths intersect other filters and keep report indices even for repeated, similarly named files', () => {
  const sourcePath = row().sourcePath, input = job();
  input.diagnostics[2].sourcePath = 'other/星空 🎵.json';
  input.diagnostics[3].sourcePath = sourcePath + '.old';
  input.diagnostics.push(row());
  const request = { ...filters, sourcePath };
  assert.deepEqual(captureDiagnosticIndices(input, request), { ...result, sourcePath, indices: [0, 5, 6] });
  assert.deepEqual(captureDiagnosticIndices(input, { ...request, severity: 'error' }).indices, [0, 6]);
  for (const path of ['星空 🎵.json', 'DOC/星空 🎵.json', 'doc/*', 'unknown']) {
    assert.deepEqual(captureDiagnosticIndices(input, { ...filters, sourcePath: path }).indices, []);
  }
  input.diagnostics.pop();
  assert.deepEqual(captureDiagnosticIndices(input, { ...added, sourcePath }, changes).indices, [0]);
  assert.deepEqual(captureDiagnosticIndices(input, { ...added, change: 'remaining', sourcePath }, changes).indices, [5]);
  const scoped = filterDiagnosticRows(input.diagnostics.map((row, index) => ({ ...row, index })), { sourcePath });
  assert.deepEqual(scoped.map(r => r.index), [0, 4, 5], 'visible rows can lack a revision');
  assert.deepEqual(navigableDiagnosticIndices(input, scoped), [0, 5]);
});

test('source filter and receipt validate the same nonempty relative path as report rows', () => {
  for (const sourcePath of ['', null, [], false, undefined, '../file', 'docs/./item', '/absolute', 'D:/file', 'a\\b', 'a//b',
    'bad\nname', 'x'.repeat(4097)]) {
    assert.throws(() => captureDiagnosticIndices(job(), { ...filters, sourcePath }), { errorCode: 'build_diagnostic_indices_invalid' });
    assert.throws(() => validateDiagnosticIndices({ ...result, sourcePath }), { errorCode: 'build_diagnostic_indices_invalid' });
  }
  const sourcePath = 'x'.repeat(4096);
  const input = { ...job(), diagnostics: [{ ...row(), sourcePath }] };
  assert.deepEqual(captureDiagnosticIndices(input, { ...filters, sourcePath }).indices, [0]);
  assert.throws(() => validateDiagnosticIndices({ ...result, sourcePath, other: '' }));
  assert.throws(() => captureDiagnosticIndices(job(), { ...filters, sourcePath, other: '' }));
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
    { severity: 'hint' }, { source: 'external' }]) assert.throws(() => captureDiagnosticIndices(job(), { ...filters, ...patch }));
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

test('matching file steps use the full report order, skipping empty paths and repeated occurrences', () => {
  const a = 'one/星空.json', b = 'two/星空.json', c = 'three.json', d = 'other.json';
  const rows = [a, b, c, '', d, a, c].map((sourcePath, index) => ({ sourcePath, index,
    severity: [0, 1].includes(index) ? 'warning' : 'error', sourceRevision: index === 2 ? '' : revision }));
  const counts = diagnosticSourceCounts(rows);
  const matching = filterDiagnosticRows(rows, { severity: 'error' });
  const visit = path => diagnosticSourceNavigation(counts, matching, path);
  // The first matching A row comes after C and D, but the picker lists A first.
  assert.deepEqual(visit(''), { position: 0, total: 3, previous: d, next: a });
  assert.deepEqual(visit(a), { position: 1, total: 3, previous: d, next: c });
  assert.deepEqual(visit(b), { position: 0, total: 3, previous: a, next: c });
  assert.deepEqual(visit(c), { position: 2, total: 3, previous: a, next: d });
  assert.deepEqual(visit(d), { position: 3, total: 3, previous: c, next: a });
  assert.deepEqual(visit('old.json'), visit(''));
  assert.deepEqual([...counts.keys()], [a, b, c, d]);
  assert.deepEqual(navigableDiagnosticIndices(job(), matching), [4, 5, 6]);
});

test('a missing or unmatched selection can reach the sole match, even without a saved revision', () => {
  const rows = [{ sourcePath: '' }, { sourcePath: 'file', sourceRevision: '' }];
  const counts = diagnosticSourceCounts(rows);
  counts.set('fixed', 0);
  const visit = (path, subset = rows) => diagnosticSourceNavigation(counts, subset, path);
  assert.deepEqual(visit('fixed'), { position: 0, total: 1, previous: 'file', next: 'file' });
  assert.deepEqual(visit(''), visit('fixed'));
  assert.deepEqual(visit('file'), { position: 1, total: 1, previous: null, next: null });
  assert.deepEqual(visit('file', []), { position: 0, total: 0, previous: null, next: null });
  assert.deepEqual(visit('', rows.slice(0, 1)), visit('fixed', []));
  assert.deepEqual(navigableDiagnosticIndices(job(), rows), []);
});

test('file jumps use original file order and the first saved match, including from a later occurrence', () => {
  const a = 'first/星空.json', b = 'second/星空.json', c = 'last.json';
  const rows = [a, b, c, '', 'unsaved.json', a, b, a, c, b].map((sourcePath, index) => ({
    ...row(index === 0 ? 'warning' : 'error'), sourcePath, index, sourceRevision: [1, 4].includes(index) ? '' : revision }));
  const matches = filterDiagnosticRows(structuredClone(rows), { severity: 'error' });
  const visit = index => diagnosticFileSteps(job(), rows, matches, index);
  const first = { sourcePath: a, index: 5 }, second = { sourcePath: b, index: 6 }, last = { sourcePath: c, index: 2 };
  const fromA = visit(7);
  assert.deepEqual(fromA, { position: 1, total: 3, previous: last, next: second });
  assert.ok(Object.isFrozen(fromA) && Object.isFrozen(fromA.previous) && Object.isFrozen(fromA.next));
  assert.deepEqual(visit(9), { position: 2, total: 3, previous: first, next: last });
  assert.deepEqual(visit(8), { position: 3, total: 3, previous: second, next: first });
  // An excluded or unlocated row never borrows another row's eligibility.
  for (const index of [0, 1, 3, 4, -1, 10, null, '7']) assert.equal(visit(index), null);
});

test('file jumps require a completed task and two current saved files', () => {
  const rows = ['a', 'a', 'b', 'c'].map((sourcePath, index) => ({ ...row(), index, sourcePath }));
  const build = { kind: 'build', status: 'succeeded' };
  for (const task of [null, { ...build, status: 'running' }, { ...build, status: 'cancelled' }, { ...build, kind: 'run' }]) {
    assert.equal(diagnosticFileSteps(task, rows, rows, 0), null);
  }
  for (const subset of [[], rows.slice(0, 2), [rows[0], { ...rows[2], sourceRevision: '' }]]) {
    assert.equal(diagnosticFileSteps(build, rows, subset, 0), null);
  }
  const matches = structuredClone(rows);
  matches[2].sourceRevision = 'sha256:' + 'b'.repeat(64);
  const c = { sourcePath: 'c', index: 3 };
  assert.deepEqual(diagnosticFileSteps(build, rows, matches, 1), { position: 1, total: 2, previous: c, next: c });
  assert.equal(diagnosticFileSteps(build, rows, matches, 2), null);
  matches[1].sourcePath = 'old';
  assert.equal(diagnosticFileSteps(build, rows, matches, 1), null);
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
