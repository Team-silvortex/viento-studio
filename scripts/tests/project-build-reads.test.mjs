import assert from 'node:assert/strict';
import test from 'node:test';
import { captureBuildStatusJob, createProjectBuildReads } from '../../engine/project-build-reads.mjs';
import { captureDiagnosticBaseline } from '../../engine/build-diagnostic-changes.mjs';
import { createProjectTaskReader } from '../lib/project-task-reader.mjs';

const first = '11111111-1111-4111-8111-111111111111';
const second = '22222222-2222-4222-8222-222222222222';
const target = '33333333-3333-4333-8333-333333333333';
const plan = id => ({
  id, backendId: 'org.viento.godot4', sceneId: target, kind: 'plan', status: 'succeeded', phase: 'completed',
  plan: { sceneId: target }, diagnostics: [], logs: 'ok', events: [],
  retention: {
    logs: { unit: 'utf16-code-units', limit: 32768, total: 2, retained: 2, dropped: 0 },
    events: { unit: 'records', limit: 128, total: 0, retained: 0, dropped: 0 },
  },
});

test('status clones the requested view and never reads output streams in reference mode', () => {
  assert.equal(captureBuildStatusJob(null, false), null);
  const job = plan(first), full = captureBuildStatusJob(job, true);
  full.plan.sceneId = second;
  assert.equal(job.plan.sceneId, target);
  assert.equal(full.logs, 'ok');
  for (const name of ['logs', 'events']) Object.defineProperty(job, name, {
    enumerable: true, get() { assert.fail('Unexpected raw output read'); },
  });
  const summary = captureBuildStatusJob(job, false);
  assert.deepEqual(summary.output, { format: 'viento-project-job-output-reference', schemaVersion: 1 });
  assert.equal(Object.hasOwn(summary, 'events'), false);
  assert.equal(Object.hasOwn(summary, 'logs'), false);
  assert.notEqual(summary.plan, job.plan);
});

test('a reader follows the live owner, refuses stale handles and closes every read route', () => {
  let current = { job: null, closed: false };
  const port = createProjectBuildReads(() => current);
  const query = createProjectTaskReader(port);
  assert.equal(query({ type: 'current' }), null);
  assert.equal(Object.hasOwn(port, 'command'), false);
  assert.equal(Object.hasOwn(port, 'close'), false);
  current = { job: plan(first) };
  assert.equal(query({ type: 'current' }).jobId, first);
  assert.throws(() => query({ type: 'output', jobId: first }), TypeError);
  assert.equal(query({ type: 'logs', jobId: first }).logs.text, 'ok');
  assert.throws(() => port.readOutput({}), { errorCode: 'build_request_invalid' });
  current = { job: plan(second) };
  assert.equal(port.currentTask().jobId, second);
  for (const key of Object.keys(port)) {
    const args = key === 'readOutput' ? [{ jobId: first, logAfter: 0, eventAfter: 0 }] : [first];
    if (key !== 'currentTask') assert.throws(() => port[key](...args), { errorCode: 'build_job_missing' });
    current.closed = true;
    assert.throws(() => port[key](...args), { errorCode: 'build_service_closed' });
    current.closed = false;
  }
});

test('a diagnostic comparison captures one current job and one prior plan per request', () => {
  const previousPlan = captureDiagnosticBaseline(plan(first)), job = plan(second);
  let calls = 0;
  const reader = createProjectBuildReads(() => { calls++; return { job, previousPlan }; });
  assert.deepEqual(reader.readDiagnosticIndices(second, { previousJobId: first, change: 'added', severity: 'all' }).indices, []);
  assert.equal(calls, 1);
  reader.readDiagnosticSources(second, first);
  assert.equal(calls, 2);
  assert.throws(() => reader.readDiagnosticChanges(second, target), { errorCode: 'build_diagnostic_changes_unavailable' });
  job.sceneId = first;
  assert.throws(() => reader.readDiagnosticSources(second, first), { errorCode: 'build_diagnostic_changes_unavailable' });
  let accessed = false;
  assert.throws(() => reader.readDiagnosticIndices(second, {
    get change() { accessed = true; return 'added'; }, previousJobId: first, severity: 'all',
  }));
  assert.equal(accessed, false);
});
