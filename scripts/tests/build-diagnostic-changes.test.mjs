import test from 'node:test';
import assert from 'node:assert/strict';
import { captureDiagnosticBaseline, compareBuildDiagnostics, validateDiagnosticChanges } from '../../engine/build-diagnostic-changes.mjs';

const hash = number => 'sha256:' + String(number).repeat(64);
const row = (propertyPath, extra = {}) => ({ sourcePath: 'scenes/雨 🎡.json', code: 'bad_value', propertyPath, ...extra });
const plan = (id, diagnostics, extra = {}) => ({
  id, backendId: 'godot', kind: 'plan', sceneId: 'demo', diagnostics,
  status: diagnostics.length ? 'failed' : 'succeeded', plan: diagnostics.length ? null : { snapshotId: hash(1) }, ...extra,
});
const pinned = (worldId, revision) => ({ worldId, objectId: 'demo', revision, sourceRevision: revision });
const before = () => plan('a', [row('/speed'), row('/size'), row('/color')]);
const after = () => plan('b', [row('/color'), row('/label'), row('/size')]);
const delta = () => compareBuildDiagnostics(captureDiagnosticBaseline(before()), after());

test('the previous report is detached, immutable and independent of source offsets, translations and severity', () => {
  const job = before();
  job.selection = pinned('world', hash(1));
  job.diagnostics[2].sourceRevision = hash(1);
  job.diagnostics[2].sourceRange = { start: 7, end: 9, exact: true, encoding: 'utf-16', propertyPath: '/color' };
  for (const [value, key] of [[job, 'logs'], [job.diagnostics[2], 'message']]) {
    Object.defineProperty(value, key, { enumerable: true, get() { assert.fail('read unrelated data'); } });
  }
  const previous = captureDiagnosticBaseline(job);
  job.diagnostics[2].propertyPath = '/different';
  assert.ok([previous, previous.rows, ...previous.rows].every(Object.isFrozen));
  assert.deepEqual(previous.rows[2], { code: 'bad_value', propertyPath: '/color', sourcePath: 'scenes/雨 🎡.json', severity: 'error' });
  const current = after();
  current.selection = pinned('world', hash(2));
  current.diagnostics[0] = row('/color', { sourceRevision: hash(2), severity: 'warning', message: '色',
    sourceRange: { start: 66, end: 70, exact: true, encoding: 'utf-16', propertyPath: '/color' } });
  const changes = compareBuildDiagnostics(previous, current);
  assert.deepEqual(changes, { previousJobId: 'a', jobId: 'b', backendId: 'godot', targetId: 'demo', targetKind: 'scene2d',
    previousCount: 3, currentCount: 3, resolved: [0], remaining: [0, 2], added: [1] });
  assert.ok([changes, changes.remaining, changes.resolved, changes.added].every(Object.isFrozen));
  assert.deepEqual(validateDiagnosticChanges(structuredClone(changes)), changes);
});

test('duplicate keys pair once in input order and paths and codes are distinct even with separators', () => {
  const previous = captureDiagnosticBaseline(plan('old', [row('/a'), row('/b'), row('/a'), row('/a'), row('/c'),
    row('/d', { code: 'a|b', sourcePath: 'c' }), row('/same')]));
  const current = plan('new', [row('/b'), row('/a'), row('/b'), row('/a'), row('/c', { sourcePath: 'other' }),
    row('/d', { code: 'a', sourcePath: 'b|c' }), row('/same', { code: 'new_code' })]);
  const { resolved, remaining, added } = compareBuildDiagnostics(previous, current);
  assert.deepEqual(resolved, [3, 4, 5, 6]);
  assert.deepEqual(remaining, [0, 1, 3]);
  assert.deepEqual(added, [2, 4, 5, 6]);
});

test('a clean report is a real baseline and 256 distinct replacements fit one VM string', () => {
  const empty = captureDiagnosticBaseline(plan('passed', []));
  assert.deepEqual(compareBuildDiagnostics(empty, before()).added, [0, 1, 2]);
  assert.deepEqual(compareBuildDiagnostics(captureDiagnosticBaseline(before()), plan('clean', [])).resolved, [0, 1, 2]);
  assert.deepEqual(compareBuildDiagnostics(empty, plan('still-clean', [])).remaining, []);
  const full = name => plan(name, Array.from({ length: 256 }, (_, i) => row('/' + name + '/' + i)));
  const result = compareBuildDiagnostics(captureDiagnosticBaseline(full('old')), full('new'));
  assert.equal(result.resolved.length, 256); assert.equal(result.added.length, 256);
  assert.ok(Buffer.byteLength(JSON.stringify(result)) <= 4096);
  assert.deepEqual(validateDiagnosticChanges(result), result);
});

test('incomplete, interrupted, invalid and unrelated checks never clear a prior report', () => {
  const previous = captureDiagnosticBaseline({ ...before(), selection: pinned('world', hash(1)) });
  for (const changes of [
    { kind: 'run' }, { kind: 'build' }, { status: 'running' }, { status: 'cancelled' }, { status: 'timeout' },
    { diagnosticsIncomplete: true }, { diagnostics: [row('/a', { omittedCount: 1 })] }, { diagnostics: [] },
    { diagnostics: [row('/a', { code: 'build_selection_conflict' })] }, { diagnostics: [row('bad')] },
    { diagnostics: new Array(1) }, { diagnostics: Array(257).fill(row('/a')) }, { status: 'succeeded' },
    { targetId: 'another' }, { selection: pinned('world', 'invalid') }, { selection: null },
  ]) {
    const job = { ...after(), ...changes };
    assert.equal(captureDiagnosticBaseline(job), null);
    assert.equal(compareBuildDiagnostics(previous, job), null);
  }
  for (const changes of [{ id: 'a' }, { backendId: 'other' }, { sceneId: 'other' }, { targetKind: 'project' },
    { selection: pinned('another-world', hash(2)) }]) {
    assert.equal(compareBuildDiagnostics(previous, { ...after(), ...changes }), null);
  }
  assert.equal(compareBuildDiagnostics(null, after()), null);
  let reads = 0;
  const job = after();
  Object.defineProperty(job.diagnostics[1], 'sourcePath', { get() { reads++; } });
  assert.equal(captureDiagnosticBaseline(job), null); assert.equal(reads, 0);
});

test('serialized comparison indices must partition both reports and cannot carry extra data', () => {
  const valid = delta();
  for (const patch of [{ backendId: '' }, { targetId: '\n' }, { targetKind: 'runtime' }, { previousJobId: 'b' },
    { previousCount: 4 }, { currentCount: -1 }, { added: [2] }, { remaining: [2, 0] }, { remaining: [0, 0] },
    { resolved: [-1] }, { resolved: [3] }, { added: [1.1] }, { logs: 'raw' }, { added: new Array(1) }]) {
    assert.throws(() => validateDiagnosticChanges({ ...valid, ...patch }), { errorCode: 'build_diagnostic_changes_invalid' });
  }
  const malformed = { ...valid, get added() { assert.fail('getter called'); } };
  assert.throws(() => validateDiagnosticChanges(malformed), { errorCode: 'build_diagnostic_changes_invalid' });
});
