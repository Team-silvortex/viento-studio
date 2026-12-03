import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';
import { createHash } from 'node:crypto';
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
