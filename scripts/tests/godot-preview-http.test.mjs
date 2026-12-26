import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { startGodotPreviewServer } from '../lib/godot-preview-server.mjs';
import { createGodotPreviewService } from '../lib/godot-preview-service.mjs';
import { createTaskOutputControl } from '../lib/leselang-output-control.mjs';
import { createNodeLeselangRuntime } from '../lib/leselang-runtime.mjs';
import { previewTaskResult } from '../../engine/leselang-preview-result.mjs';
import { nativeProject, simulatedEditor, calls, output, review, linux } from './helpers/native-godot-project.mjs';

async function session(t, executable) {
  const fixture = await nativeProject(t);
  const app = await startGodotPreviewServer({ project: fixture.project, executable: await executable?.(fixture) });
  t.after(() => app.close());
  const login = await fetch(app.url, { redirect: 'manual' });
  assert.equal(login.status, 302);
  assert.equal(login.headers.get('location'), '/');
  const origin = new URL(app.url).origin;
  const cookie = login.headers.get('set-cookie').split(';')[0];
  assert.match(cookie, new RegExp('^viento-preview-' + app.port + '='));
  const get = (name, headers = {}) => fetch(origin + name, { headers: { cookie, ...headers } });
  const post = (name, body, headers = {}) => fetch(origin + name, { method: 'POST',
    headers: { cookie, origin, 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  return { fixture, app, origin, cookie, get, post };
}

test('native preview serves only its Studio viewer and admitted operations for the selected project', linux, async t => {
  const { get, post, origin, fixture, cookie } = await session(t);
  const second = await session(t);
  assert.equal((await fetch(origin + '/api/godot/project')).status, 401);
  assert.equal((await second.get('/', { cookie })).status, 401);
  assert.equal((await get('/', { origin: second.origin })).status, 403);
  const page = await get('/');
  assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.match(await page.text(), /id="confirmRun"/);
  for (const file of ['godot-preview/app.js', 'source-workspace/view.js', 'source-workspace/preview.css', 'engine/godot-project-preview.mjs', 'i18n/settings.js']) {
    assert.equal((await get('/' + file)).status, 200);
  }
  for (const file of ['project.godot', 'scripts/start.gd', 'api/project-build', 'api/documents', '__desktop/preferences']) {
    assert.equal((await get('/' + file)).status, 404);
  }
  for (const api of ['__desktop/library', 'api/leselang/apply', 'api/godot/save']) {
    assert.equal((await post('/' + api, {})).status, 404);
  }
  const view = await (await get('/api/godot/project')).json();
  assert.equal(view.toolConfigured, false);
  assert.equal(JSON.stringify(view).includes(fixture.folder), false);
  assert.equal((await post('/api/godot/run', review(view))).status, 422);
  assert.equal((await post('/api/godot/review', { project: 'different' })).status, 400);
  assert.equal((await post('/api/godot/review', {}, { origin: second.origin })).status, 403);
  assert.equal((await post('/api/godot/review', {}, { 'content-type': 'text/plain' })).status, 415);
  const select = { snapshotId: view.snapshotId, index: 1 };
  assert.equal((await post('/api/godot/source', { ...select, path: 'project.godot' })).status, 400);
  assert.equal((await post('/api/godot/source', { ...select, index: '1' })).status, 404);
  const result = await (await post('/api/godot/source', select)).json();
  assert.equal(result.content, await fs.readFile(fixture.project, 'utf8'));
  await fixture.write('project.godot', result.content + '\n');
  assert.equal((await post('/api/godot/source', select)).status, 409);
  const next = await (await post('/api/godot/review', {})).json();
  assert.notEqual(next.snapshotId, view.snapshotId);
  assert.equal((await post('/api/godot/run', review(view))).status, 409);
});

test('HTTP host owns one process and waits for cleanup on cancellation and shutdown', linux, async t => {
  const { fixture, app, post, get } = await session(t, f => simulatedEditor(f, 'wait'));
  const original = await fixture.fingerprint();
  const view = await (await get('/api/godot/project')).json();
  const status = async () => (await get('/api/godot/status')).json();
  async function waitFor(test) {
    for (let n = 0; n < 200; n++) {
      const { job } = await status();
      if (test(job)) return job;
      await delay(25);
    }
    assert.fail('Timed out awaiting native preview status.');
  }
  const outcomes = await Promise.all([post('/api/godot/run', review(view)), post('/api/godot/run', review(view))]);
  assert.deepEqual(outcomes.map(item => item.status).sort(), [202, 409]);
  const observed = await waitFor(job => job.retention.logs.total);
  assert.equal(observed.phase, 'window');
  const { jobId } = observed;
  const result = await (await post('/api/godot/output', output(jobId))).json();
  assert.match(result.logs.text, /VIENTO_EVENT opaque/);
  assert.deepEqual(result.events.items, []);
  assert.equal((await post('/api/godot/review', {})).status, 409);
  assert.equal((await post('/api/godot/cancel', { jobId: 'wrong' })).status, 404);
  assert.equal((await post('/api/godot/cancel', { jobId })).status, 200);
  await waitFor(job => job.status === 'cancelled');
  assert.equal((await post('/api/godot/run', review(view))).status, 409);
  assert.equal((await post('/api/godot/run', review(await status()))).status, 202);
  const next = await waitFor(job => job.jobId !== jobId && job.retention.logs.total);
  assert.equal((await post('/api/godot/cancel', { jobId })).status, 404);
  assert.equal(next.phase, 'window');
  await app.close();
  const history = await calls(fixture);
  assert.equal(history.length, 6);
  for (const dir of new Set(history.map(entry => entry.home))) await assert.rejects(fs.stat(dir), { code: 'ENOENT' });
  assert.equal(await fixture.fingerprint(), original);
});

test('preview task pages preserve the source link and stay within the VM byte limit', async () => {
  const task = { jobId: 'job', snapshotId: 'session', kind: 'godot-preview', status: 'failed', phase: 'completed' };
  const problem = { message: '雨'.repeat(2048), sourcePath: '景'.repeat(330) + '.gd', line: 4 };
  const page = { task, errorCode: 'godot_import_errors', version: '4.7', count: 1, index: 0, problem };
  const read = value => previewTaskResult(0n, () => value, input => input);
  const text = await read(page);
  assert.ok(Buffer.byteLength(text) <= 4096);
  const result = JSON.parse(text);
  assert.equal(result.problem.sourcePath, problem.sourcePath);
  assert.equal(result.truncated, true);
  assert.equal(result.next, null);
  assert.equal(problem.message.length, 2048);
  for (const invalid of [{ index: 1 }, { count: 0 }, { version: 123 }, { problem: false },
    { problem: { ...problem, sourcePath: '../source' } }, { problem: { ...problem, get line() { assert.fail('unexpected getter'); } } }]) {
    await assert.rejects(read({ ...page, ...invalid }), { errorCode: 'leselang_task_invalid' });
  }
});

const worker = process.env.VIENTO_LESELANG_TEST_WORKER;
const native = { skip: linux.skip || (!worker || !path.isAbsolute(worker)) && 'Requires VIENTO_LESELANG_TEST_WORKER' };
const program = (id, call) => ({ scope: 'host-task', expectedJobId: id, arguments: { job: id },
  source: 'fn main(job: string) = studio.task.' + call });
test('real Rust VM reads the pinned native task, diagnostic and logs without command or author capabilities', native, async t => {
  const f = await nativeProject(t);
  const fingerprint = await f.fingerprint();
  const host = createGodotPreviewService({ project: f.project, executable: await simulatedEditor(f, 'parse') });
  t.after(() => host.close());
  let allowed = true;
  const runtime = createNodeLeselangRuntime({ resolveTool: async () => ({ available: true, executable: worker, protocolVersion: 4 }) });
  const control = createTaskOutputControl(host, { runtime, canReadTasks: () => allowed });
  t.after(() => control.close());
  const view = await host.inspect();
  const jobId = host.run(review(view)).job.jobId;
  await host.wait(jobId);
  const catalog = await control.catalog();
  const names = ['studio.task.current', 'studio.task.summary', 'studio.task.logs', 'studio.task.preview_result'];
  assert.deepEqual(catalog.operations.map(item => item.name), names);
  assert.deepEqual(catalog.control.operations.map(item => item.name), names);
  assert.ok(catalog.operations.every(item => item.capability === 'studio.task.read'));
  const run = async call => {
    const answer = await control.run(program(jobId, call));
    assert.equal(answer.status, 'verified');
    assert.deepEqual(answer.proposals, []);
    return JSON.parse(answer.report.result.value);
  };
  const result = await run('preview_result(job_id: job, index: 0)');
  assert.equal(result.errorCode, 'godot_import_errors');
  assert.equal(result.snapshotId, view.snapshotId);
  assert.equal(result.problem.sourcePath, 'scripts/start.gd');
  assert.equal(result.problem.line, 3);
  assert.equal((await run('summary(job_id: job)')).status, 'failed');
  assert.match((await run('logs(job_id: job, offset: 0)')).logs.text, /bad syntax/);
  await assert.rejects(run('diagnostic(job_id: job, index: 0)'));
  await assert.rejects(run('cancel(job_id: job)'));
  allowed = false;
  await assert.rejects(run('summary(job_id: job)'), { errorCode: 'leselang_task_read_forbidden' });
  assert.equal((await control.catalog()).currentTask, null);
  allowed = true;
  const next = host.run(review(host.status())).job;
  host.cancel({ jobId: next.jobId });
  await host.wait(next.jobId);
  await assert.rejects(run('summary(job_id: job)'), { errorCode: 'leselang_task_changed' });
  const stopped = await control.run(program(next.jobId, 'preview_result(job_id: job, index: 0)'));
  const outcome = JSON.parse(stopped.report.result.value);
  assert.equal(outcome.status, 'cancelled');
  assert.equal(outcome.problem, null);
  assert.equal(await f.fingerprint(), fingerprint);
});

test('a cancelled Lese observation drains independently and cannot cancel the game', linux, async t => {
  const f = await nativeProject(t);
  const task = Promise.withResolvers(), entered = Promise.withResolvers(), inspection = Promise.withResolvers();
  const host = createGodotPreviewService({ project: f.project, executable: '/trusted', execute: () => task.promise });
  const job = host.run(review(await host.inspect())).job;
  const control = createTaskOutputControl({ ...host, currentTask() { entered.resolve(); return inspection.promise; } });
  t.after(async () => { task.resolve(); inspection.resolve(null); await control.close(); await host.close(); });
  const source = program(job.jobId, 'summary(job_id: job)');
  const abort = new AbortController();
  const reading = control.run(source, { signal: abort.signal });
  await entered.promise;
  await assert.rejects(control.run(source), { errorCode: 'leselang_busy' });
  abort.abort();
  await assert.rejects(reading, { errorCode: 'leselang_cancelled' });
  assert.equal(host.status().job.status, 'running');
  const second = control.run(source);
  const done = assert.rejects(second, { errorCode: 'leselang_cancelled' });
  await control.close();
  await done;
  await assert.rejects(control.run(source), { errorCode: 'leselang_closed' });
  assert.equal(host.status().job.status, 'running');
});
