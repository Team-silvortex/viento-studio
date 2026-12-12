import test from 'node:test';
import assert from 'node:assert/strict';
import { captureBuildDiagnostic, validateBuildDiagnostic } from '../../engine/build-diagnostic.mjs';

const hash = 'sha256:' + 'b'.repeat(64);
const task = () => ({
  id: 'plan-1', backendId: 'org.viento.godot4', kind: 'plan', sceneId: 'assembly', status: 'failed',
  targetKind: 'project', targetId: 'assembly', selection: {
    worldId: 'project', objectId: 'assembly', revision: hash, sourceRevision: hash,
  }, diagnostics: [
    { code: 'build_input_changed', sourcePath: 'documents/scenes/member.json', sourceRevision: hash,
      propertyPath: '/viewport/0', sourceRange: { encoding: 'utf-16', exact: true, start: 10, end: 11, propertyPath: '/viewport/0' } },
    { code: 'warning', severity: 'warning' },
  ],
});
const invalid = { errorCode: 'build_diagnostic_invalid' };
const unavailable = { errorCode: 'build_diagnostic_unavailable' };

test('one immutable diagnostic keeps the target distinct from the failing source', () => {
  const job = task();
  const item = captureBuildDiagnostic(job, 0);
  assert.deepEqual(item, { jobId: job.id, backendId: job.backendId, kind: job.kind, status: job.status,
    targetId: job.sceneId, targetKind: 'project', selection: job.selection, index: 0, count: 2,
    severity: 'error', ...job.diagnostics[0] });
  job.diagnostics[0].sourceRange.end++; job.selection.worldId = 'new';
  assert.equal(item.selection.worldId, 'project'); assert.equal(item.sourceRange.end, 11);
  assert.ok([item, item.selection, item.sourceRange].every(Object.isFrozen));
  assert.deepEqual(validateBuildDiagnostic(structuredClone(item)), item);
  const unlocated = captureBuildDiagnostic(job, 1);
  assert.equal(unlocated.severity, 'warning'); assert.equal(unlocated.sourcePath, '');
  assert.equal(unlocated.sourceRevision, ''); assert.equal(Object.hasOwn(unlocated, 'sourceRange'), false);
});

test('ordinary unpinned plans and builds retain source metadata without inventing a selection', () => {
  for (const kind of ['plan', 'build']) {
    const job = { id: 'task', sceneId: 'scene', backendId: 'backend', status: 'succeeded', kind,
      diagnostics: task().diagnostics };
    job.diagnostics[0].sourceRange.exact = false;
    const result = captureBuildDiagnostic(job, 0);
    assert.equal(result.targetKind, 'scene2d'); assert.equal(result.targetId, 'scene');
    assert.equal(result.sourceRange.exact, false); assert.equal(Object.hasOwn(result, 'selection'), false);
  }
});

test('invalid task, source, range and pin inputs fail without evaluating accessors', () => {
  const job = task(), row = captureBuildDiagnostic(job, 0);
  for (const index of [-1, 256, 1.5, '0']) assert.throws(() => captureBuildDiagnostic(job, index), invalid);
  assert.throws(() => captureBuildDiagnostic(job, 2), unavailable);
  for (const patch of [{ status: 'running' }, { kind: 'run' }, { kind: 'suite' }]) {
    assert.throws(() => captureBuildDiagnostic({ ...job, ...patch }, 0), unavailable);
  }
  for (const patch of [{ count: 257 }, { count: 0 }, { kind: 'build' }, { targetId: 'member' },
    { targetKind: 'document' }, { sourcePath: '../docs' }, { sourceRevision: '' }, { extra: 'log' },
    { sourceRange: { ...row.sourceRange, end: 9 } }, { selection: { ...row.selection, tool: 'external' } }]) {
    assert.throws(() => validateBuildDiagnostic({ ...row, ...patch }), invalid);
  }
  let getters = 0;
  const getter = { enumerable: true, get() { getters++; return 'bad'; } };
  for (const [object, key] of [[job, 'selection'], [job.diagnostics[0], 'sourcePath'], [job.diagnostics[0].sourceRange, 'end']]) {
    const previous = Object.getOwnPropertyDescriptor(object, key);
    Object.defineProperty(object, key, getter);
    assert.throws(() => captureBuildDiagnostic(job, 0), invalid);
    Object.defineProperty(object, key, previous);
  }
  Object.defineProperty(job, 'logs', getter); Object.defineProperty(job.diagnostics[0], 'message', getter);
  assert.deepEqual(captureBuildDiagnostic(job, 0), row); assert.equal(getters, 0);
});
