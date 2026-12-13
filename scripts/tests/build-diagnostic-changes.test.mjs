import test from 'node:test';
import assert from 'node:assert/strict';
import { captureDiagnosticBaseline, compareBuildDiagnostics, diagnosticContinuation, diagnosticSourceSummary, diagnosticSourcesPage, validateDiagnosticChanges } from '../../engine/build-diagnostic-changes.mjs';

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

const saved = (path, extra) => row(path, { sourceRevision: hash(2), ...extra });

test('continuation keeps the repaired issue or walks the old order across a reordered report before considering additions', () => {
  const previous = captureDiagnosticBaseline(before()).rows;
  const current = [saved('/color'), saved('/new'), saved('/size', { severity: 'warning', sourceRange: { start: 45, end: 47 } })];
  const visit = (anchor, indices = [0, 1, 2]) => diagnosticContinuation(previous, current, anchor, indices);
  // Size follows speed in the old report, although color is now first.
  assert.deepEqual(visit(0), { index: 2, reason: 'remaining' });
  assert.deepEqual(visit(1), { index: 2, reason: 'unresolved' });
  assert.deepEqual(visit(2), { index: 0, reason: 'unresolved' });
  assert.deepEqual(visit(2, [1, 2]), { index: 2, reason: 'remaining' });
  assert.deepEqual(visit(0, [1]), { index: 1, reason: 'added' });
  assert.ok([visit(0), visit(1), visit(2, [1])].every(Object.isFrozen));
});

test('continuation pairs duplicates before filters and never promotes an unavailable or moved occurrence', () => {
  const previous = [row('/a'), row('/b'), row('/a')];
  const current = [saved('/a', { sourceRevision: '' }), saved('/a'), saved('/a'), saved('/b'),
    saved('/a', { sourcePath: 'other.json' })];
  const visit = (anchor, indices = [0, 1, 2, 3, 4]) => diagnosticContinuation(previous, current, anchor, indices);
  assert.deepEqual(visit(0), { index: 3, reason: 'remaining' });
  assert.deepEqual(visit(2), { index: 1, reason: 'unresolved' });
  assert.deepEqual(visit(0, [1, 2]), { index: 1, reason: 'remaining' });
  assert.deepEqual(visit(2, [2, 4]), { index: 2, reason: 'added' });
  assert.deepEqual(visit(2, [4]), { index: 4, reason: 'added' });
  assert.equal(visit(0, [0]), null);
  assert.deepEqual(diagnosticContinuation(previous, [saved('/a')], 2, [0]), { index: 0, reason: 'remaining' });
});

test('continuation returns no destination for invalid anchors, stale indices or no navigable rows', () => {
  const previous = [row('/a')], current = [saved('/a'), saved('/b')];
  for (const anchor of [null, undefined, -1, 1, 0.1, '0', NaN]) {
    assert.equal(diagnosticContinuation(previous, current, anchor, [0, 1]), null);
  }
  for (const indices of [null, [], [-1], [1, 0], [0, 0], [0, 2], ['0'], [0.5], new Array(1)]) {
    assert.equal(diagnosticContinuation(previous, current, 0, indices), null);
  }
  assert.equal(diagnosticContinuation([], current, 0, [0]), null);
  assert.equal(diagnosticContinuation([row('/a', { sourcePath: '' })], current, 0, [0]), null);
  assert.equal(diagnosticContinuation(previous, [saved('/b', { sourcePath: '' })], 0, [0]), null);
  assert.equal(diagnosticContinuation(previous, [], 0, []), null);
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

function sourcesFor(oldRows, newRows) {
  const previous = captureDiagnosticBaseline(plan('a', oldRows));
  const current = plan('b', newRows);
  return diagnosticSourceSummary(compareBuildDiagnostics(previous, current), previous.rows, captureDiagnosticBaseline(current).rows);
}

test('source totals pair occurrences once, include unlocated rows and retain resolved-only paths', () => {
  const file = (sourcePath, property = '/speed') => row(property, { sourcePath });
  const previous = [file('old/room'), file('a/room'), file('a/room'), file('A/room'), file(''), file('a/room', '/color')];
  const current = [file('A/room'), file('b/room'), file('a/room'), file('a/room', '/size'), file('b/room'), file('', '/title')];
  const summary = sourcesFor(previous, current);
  assert.deepEqual(summary.sources, [
    { sourcePath: 'A/room', resolved: 0, remaining: 1, added: 0 },
    { sourcePath: 'b/room', resolved: 0, remaining: 0, added: 2 },
    { sourcePath: 'a/room', resolved: 2, remaining: 1, added: 1 },
    { sourcePath: '', resolved: 1, remaining: 0, added: 1 },
    { sourcePath: 'old/room', resolved: 1, remaining: 0, added: 0 },
  ]);
  assert.ok([summary, summary.sources, ...summary.sources].every(Object.isFrozen));
  assert.deepEqual(sourcesFor(previous, []).sources.map(r => r.resolved), [1, 3, 1, 1]);
  assert.deepEqual(sourcesFor([], []).sources, []);
  assert.deepEqual(diagnosticSourcesPage(summary, 0), { ...summary, offset: 0, total: 5, nextOffset: null });
});

test('source pages fit UTF-8 boundaries, preserve every path and advance through two disjoint full plans', () => {
  const group = prefix => Array.from({ length: 256 }, (_, i) => row('/speed', { sourcePath: prefix + i }));
  const summary = sourcesFor(group('previous/'), group('current/'));
  const pageThrough = value => {
    const collected = [];
    let offset = 0;
    do {
      const page = diagnosticSourcesPage(value, offset);
      assert.equal(page.offset, offset);
      assert.equal(page.total, value.sources.length);
      assert.ok(page.sources.length > 0 && page.sources.length <= 16);
      assert.ok(Buffer.byteLength(JSON.stringify(page)) <= 4096);
      assert.ok([page, page.sources, ...page.sources].every(Object.isFrozen));
      collected.push(...page.sources);
      offset = page.nextOffset;
      if (offset !== null) assert.equal(offset, collected.length);
    } while (offset !== null);
    assert.deepEqual(collected, value.sources);
  };
  assert.equal(summary.sources.length, 512);
  pageThrough(summary);
  const long = sourcesFor([], group('雨'.repeat(410) + '/').slice(0, 25));
  assert.equal(diagnosticSourcesPage(long, 0).sources.length, 3);
  pageThrough(long);
  assert.deepEqual(diagnosticSourcesPage(long, long.sources.length).sources, []);
  const path = '日'.repeat(2000);
  assert.equal(diagnosticSourcesPage(sourcesFor([], [row('', { sourcePath: path })]), 0).sources[0].sourcePath, path);
});

test('invalid source rows outside the page, mixed identities and invalid offsets reject the entire read', () => {
  const value = sourcesFor([], Array.from({ length: 20 }, (_, i) => row('/speed', { sourcePath: 'scene/' + i })));
  const bad = { errorCode: 'build_diagnostic_changes_invalid' };
  assert.throws(() => diagnosticSourcesPage(null, 0), bad);
  assert.throws(() => diagnosticSourcesPage({ ...value, get sources() { assert.fail('read sources'); } }, 0), bad);
  for (const offset of [-1, 1.1, '0', 21, NaN]) {
    assert.throws(() => diagnosticSourcesPage(value, offset), { errorCode: 'build_diagnostic_offset_invalid' });
  }
  for (const patch of [{ remaining: 256 }, { sourcePath: '../other' }, { sourcePath: 'scene/1' },
    { added: 0 }, { added: -1 }, { detail: 'raw' }, { resolved: 0.1 }]) {
    const copy = structuredClone(value);
    Object.assign(copy.sources.at(-1), patch);
    assert.throws(() => diagnosticSourcesPage(copy, 0), bad);
  }
  assert.throws(() => diagnosticSourcesPage({ ...value, previousJobId: 'b' }, 0), bad);
  const copy = structuredClone(value);
  let reads = 0;
  Object.defineProperty(copy.sources.at(-1), 'sourcePath', { get() { reads++; } });
  assert.throws(() => diagnosticSourcesPage(copy, 0), bad);
  assert.equal(reads, 0);
});
