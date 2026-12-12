import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';
import { createHash } from 'node:crypto';
import { createWorldQueryService } from '../adapters/node-world-projection.mjs';
import { projectAssemblyAuthor } from './helpers/project-assembly-backend-fixture.mjs';
import { createProjectBuildService } from '../lib/project-build-service.mjs';
import { createLeselangService } from '../lib/leselang-service.mjs';
import { createNodeLeselangRuntime } from '../lib/leselang-runtime.mjs';
const worker = process.env.VIENTO_LESELANG_TEST_WORKER;
const available = typeof worker === 'string' && path.isAbsolute(worker) && await fs.access(worker, fs.constants.X_OK).then(() => true, () => false);
const native = { skip: !available || process.platform !== 'linux' ? 'Requires Linux and VIENTO_LESELANG_TEST_WORKER for the actual Rust VM.' : false };
async function hashes(root) {
  const result = {};
  for (const entry of await fs.readdir(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue; const name = path.join(entry.parentPath || entry.path, entry.name);
    result[path.relative(root, name)] = createHash('sha256').update(await fs.readFile(name)).digest('hex');
  }
  return result;
}

test('real Rust VM and the ordinary reader inspect the exact same owned Node task even with author root offline', native, async t => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-lese-owned-task-'));
  const root = path.join(base, 'author'), offline = root+'-offline';
  await fs.cp(new URL('../../examples/scene2d/', import.meta.url), root, { recursive: true });
  const before = await hashes(root), build = createProjectBuildService(root, { enabled: true, godot: '', cacheRoot: path.join(base, 'cache') });
  let control;
  t.after(async () => { control?.dispose(); await build.close(); await fs.rm(base, { recursive: true, force: true }); });
  const sceneId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'; await build.command({ action: 'plan', sceneId });
  let head;
  for (let count = 0; count < 1000; count++) { head = build.currentTask(); if (head?.status !== 'running') break; await delay(5); }
  assert.equal(head.status, 'succeeded'); assert.equal(head.buildId, null); assert.equal(head.snapshotId, null);
  let worldReads = 0, writes = 0; const queries = [];
  control = createLeselangService({ queryWorld: () => { worldReads++; assert.fail('Owned task reader must not use World'); },
    executeWorldCommand: () => { writes++; assert.fail('Task scope owns no author write'); },
    canReadTasks: () => true,
    queryTaskOutput: request => { queries.push(request); return request.type === 'current' ? build.currentTask() : build.readOutput({ jobId: request.jobId,
      logAfter: request.logAfter, eventAfter: 0, logLimit: request.type === 'logs' ? 256 : 0, eventLimit: 0 }); },
    runtime: createNodeLeselangRuntime({ resolveTool: async () => ({ available: true, executable: worker, protocolVersion: 4 }) }),
  });
  const catalog = await control.catalog({ scope: 'host-task' }); assert.equal(catalog.currentTask.jobId, head.jobId);
  const request = { scope: 'host-task', source: 'fn main(job: string) = studio.task.logs(job_id: job, offset: 0)', arguments: { job: head.jobId }, expectedJobId: head.jobId };
  const ordinary = build.readOutput({ jobId: head.jobId, logAfter: 0, eventAfter: 0, logLimit: 256, eventLimit: 0 });
  await fs.rename(root, offline);
  let result;
  try { result = await control.run(request); } finally { await fs.rename(offline, root); }
  assert.equal(result.status, 'verified'); assert.deepEqual(JSON.parse(result.report.result.value), JSON.parse(JSON.stringify(ordinary)));
  assert.deepEqual(result.proposals, []); assert.equal(result.task.jobId, head.jobId); assert.equal(worldReads, 0); assert.equal(writes, 0);
  assert.deepEqual(await hashes(root), before); assert.ok(queries.some(query => query.type === 'logs'));
  await assert.rejects(control.run({ ...request, expectedJobId: '11111111-1111-4111-8111-111111111111' }), { errorCode: 'leselang_task_changed' });
  assert.equal(build.currentTask().jobId, head.jobId); assert.equal(build.currentTask().status, 'succeeded');
});

test('native diagnostic and a fresh review preserve an assembly when a non-entry member is repaired', native, async t => {
  const { temporary, author, assemblyId, entrySceneId } = await projectAssemblyAuthor(t, { entry: 'audio' });
  const member = 'documents/scenes/demo.json', file = path.join(author, member);
  const original = await fs.readFile(file, 'utf8'), before = await hashes(author);
  const broken = original.replace('"speed": 0', '"speed": -5');
  assert.notEqual(broken, original); await fs.writeFile(file, broken);
  const queryWorld = createWorldQueryService(author, { actionHost: { enabled: true } });
  const build = createProjectBuildService(author, { enabled: true, tool: '', cacheRoot: path.join(temporary, 'cache') });
  const service = createLeselangService({ queryWorld, canReadTasks: () => true,
    executeWorldCommand: () => assert.fail('The VM only reads task and World state.'),
    queryTaskOutput({ type, jobId, index, previousJobId, change, severity }) {
      if (type === 'current') return build.currentTask();
      if (type === 'diagnosticChanges') return build.readDiagnosticChanges(jobId, previousJobId);
      if (type === 'diagnosticIndices') return build.readDiagnosticIndices(jobId, { previousJobId, change, severity });
      assert.equal(type, 'diagnostic'); return build.readDiagnostic(jobId, index);
    },
    runtime: createNodeLeselangRuntime({ resolveTool: async () => ({ available: true, executable: worker, protocolVersion: 4 }) }),
  });
  t.after(async () => { service.dispose(); await build.close(); });
  async function review(targetId) {
    const { worldId, revision } = await queryWorld({ command: 'world.inspect' });
    const result = await service.run({ scope: 'object-actions', expectedWorldId: worldId, expectedRevision: revision,
      source: 'fn main(id: string) = studio.object.build_review(object_id: id)', arguments: { id: targetId } });
    assert.deepEqual(result.proposals, []);
    return JSON.parse(result.report.result.value);
  }
  async function plan(command) {
    await build.command(command);
    for (let i = 0; i < 1000 && build.currentTask().status === 'running'; i++) await delay(5);
    return (await build.status()).job;
  }
  async function indices(job, previousJobId, change, severity) {
    const request = { scope: 'host-task', expectedJobId: job.id,
      source: 'fn main(job: string, previous: string, group: string, level: string) = studio.task.diagnostic_indices(job_id: job, previous_job_id: previous, change: group, severity: level)',
      arguments: { job: job.id, previous: previousJobId, group: change, level: severity } };
    const result = await service.run(request);
    assert.equal(result.status, 'verified'); assert.equal(result.report.effects, 1); assert.deepEqual(result.proposals, []);
    const receipt = JSON.parse(result.report.result.value);
    assert.deepEqual(receipt, build.readDiagnosticIndices(job.id, { previousJobId, change, severity }));
    assert.equal(receipt.targetId, assemblyId); assert.equal(receipt.targetKind, 'project');
    assert.equal(build.currentTask().jobId, job.id);
    return receipt.indices;
  }
  const first = await review(assemblyId);
  assert.equal(build.currentTask(), null);
  const failed = await plan(first);
  assert.equal(failed.status, 'failed');
  const index = failed.diagnostics.findIndex(row => row.sourcePath === member && row.propertyPath === '/actors/0/speed');
  assert.notEqual(index, -1, JSON.stringify(failed.diagnostics));
  assert.deepEqual(await indices(failed, '', 'all', 'error'), [index]);
  assert.deepEqual(await indices(failed, '', 'all', 'warning'), []);
  const query = { scope: 'host-task', expectedJobId: failed.id, arguments: { job: failed.id },
    source: 'fn main(job: string) = studio.task.diagnostic(job_id: job, index: ' + index + ')' };
  const read = await service.run(query); assert.deepEqual(read.proposals, []);
  const row = JSON.parse(read.report.result.value);
  assert.deepEqual(row, build.readDiagnostic(failed.id, index));
  assert.equal(row.targetId, assemblyId); assert.equal(row.targetKind, 'project');
  assert.deepEqual(row.selection, first.selection);
  assert.equal(row.sourceRevision, 'sha256:' + createHash('sha256').update(broken).digest('hex'));
  assert.equal(row.sourceRange.exact, true);
  assert.equal(broken.slice(row.sourceRange.start, row.sourceRange.end), '-5');
  // Only the fixture writes. Neither Lese operation submits a plan.
  await fs.writeFile(file, original);
  await assert.rejects(build.command(first), { errorCode: 'build_selection_conflict' });
  const next = await review(row.targetId);
  assert.notEqual(next.selection.revision, first.selection.revision);
  assert.equal(next.selection.sourceRevision, first.selection.sourceRevision);
  assert.equal(build.currentTask().jobId, failed.id);
  const checked = await plan(next);
  assert.equal(checked.status, 'succeeded', JSON.stringify(checked.diagnostics));
  assert.equal(checked.targetId, assemblyId); assert.equal(checked.plan.entrySceneId, entrySceneId);
  await assert.rejects(service.run(query), { errorCode: 'leselang_task_changed' });
  assert.throws(() => build.readDiagnostic(failed.id, index), { errorCode: 'build_job_missing' });
  assert.equal(checked.previousPlanJobId, failed.id);
  const compare = { scope: 'host-task', expectedJobId: checked.id, arguments: { job: checked.id, previous: failed.id },
    source: 'fn main(job: string, previous: string) = studio.task.diagnostic_changes(job_id: job, previous_job_id: previous)' };
  const result = await service.run(compare);
  assert.equal(result.status, 'verified'); assert.equal(result.report.effects, 1); assert.deepEqual(result.proposals, []);
  const changes = JSON.parse(result.report.result.value);
  assert.deepEqual(changes, build.readDiagnosticChanges(checked.id, failed.id));
  assert.deepEqual(changes, { jobId: checked.id, previousJobId: failed.id, backendId: checked.backendId,
    targetId: assemblyId, targetKind: 'project', previousCount: 1, currentCount: 0, resolved: [index], remaining: [], added: [] });
  assert.deepEqual(await indices(checked, failed.id, 'remaining', 'all'), []);
  assert.deepEqual((await build.status()).job, checked);
  const again = await plan(next);
  assert.equal(again.previousPlanJobId, checked.id);
  await assert.rejects(service.run(compare), { errorCode: 'leselang_task_changed' });
  await assert.rejects(service.run({ ...compare, expectedJobId: again.id, arguments: { job: again.id, previous: failed.id } }),
    error => error.payload?.diagnostics?.some(row => row.code === 'leselang_task_diagnostic_changes_unavailable'));
  assert.deepEqual(build.readDiagnosticChanges(again.id, checked.id).resolved, []);
  // Reintroduce the same source problem and verify both groups across
  // consecutive plan requests. Reads never start jobs or alter the member.
  await fs.writeFile(file, broken);
  const reintroduced = await plan(await review(assemblyId));
  assert.deepEqual(await indices(reintroduced, again.id, 'added', 'error'), [index]);
  assert.deepEqual(await indices(reintroduced, again.id, 'remaining', 'all'), []);
  const repeated = await plan(await review(assemblyId));
  assert.deepEqual(await indices(repeated, reintroduced.id, 'added', 'all'), []);
  assert.deepEqual(await indices(repeated, reintroduced.id, 'remaining', 'error'), [index]);
  await assert.rejects(indices(repeated, again.id, 'remaining', 'all'),
    error => error.payload?.diagnostics?.some(row => row.code === 'leselang_task_diagnostic_indices_unavailable'));
  assert.equal(await fs.readFile(file, 'utf8'), broken);
  await fs.writeFile(file, original);
  assert.deepEqual(await hashes(author), before);
});
