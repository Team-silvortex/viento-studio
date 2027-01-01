import { createProjectTaskReader } from '../lib/project-task-reader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';
import { createHash } from 'node:crypto';
import { captureDiagnosticBaseline, diagnosticContinuation } from '../../engine/build-diagnostic-changes.mjs';
import { diagnosticFileSteps } from '../../engine/build-diagnostic-navigation.mjs';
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
  const queryTask = createProjectTaskReader(build);
  control = createLeselangService({ queryWorld: () => { worldReads++; assert.fail('Owned task reader must not use World'); },
    executeWorldCommand: () => { writes++; assert.fail('Task scope owns no author write'); },
    canReadTasks: () => true,
    queryTaskOutput: request => { queries.push(request); return queryTask(request); },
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

async function assemblyReview(t) {
  const fixture = await projectAssemblyAuthor(t, { entry: 'audio' });
  const { temporary, author } = fixture;
  const queryWorld = createWorldQueryService(author, { actionHost: { enabled: true } });
  const build = createProjectBuildService(author, { enabled: true, tool: '', cacheRoot: path.join(temporary, 'cache') });
  const service = createLeselangService({ queryWorld, canReadTasks: () => true,
    executeWorldCommand: () => assert.fail('The VM only reads task and World state.'),
    queryTaskOutput: createProjectTaskReader(build),
    runtime: createNodeLeselangRuntime({ resolveTool: async () => ({ available: true, executable: worker, protocolVersion: 4 }) }),
  });
  t.after(async () => { service.dispose(); await build.close(); });
  async function review(targetId, pinned) {
    const { worldId, revision } = pinned ?? await queryWorld({ command: 'world.inspect' });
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
  return { ...fixture, build, service, review, plan };
}

const sceneRequest = (job, previousJobId, offset = 0) => ({
  scope: 'host-task', expectedJobId: job.id, arguments: { job: job.id, previous: previousJobId },
  source: 'fn main(job: string, previous: string) = studio.task.scene_changes(job_id: job, previous_job_id: previous, offset: ' + offset + ')',
});
const noSceneComparison = error => error.payload?.diagnostics?.some(row => row.code === 'leselang_task_scene_changes_unavailable');

test('native scene changes distinguish a registered member move from a concurrent shared actor edit', native, async t => {
  const { author, assemblyId, sceneIds, build, service, review, plan } = await assemblyReview(t);
  const [member, sibling] = sceneIds;
  const registry = path.join(author, 'metadata', 'documents', member + '.json');
  const registration = JSON.parse(await fs.readFile(registry, 'utf8'));
  assert.equal(registration.id, member);
  const original = await fs.readFile(path.join(author, registration.sourcePath));
  const pinned = await review(assemblyId), first = await plan(pinned);
  assert.equal(first.status, 'succeeded');
  async function move(name) {
    const destination = 'documents/scenes/' + name;
    await fs.rename(path.join(author, registration.sourcePath), path.join(author, destination));
    registration.sourcePath = destination;
    await fs.writeFile(registry, JSON.stringify(registration, null, 2) + '\n');
  }
  async function read(job, previous) {
    assert.equal(job.status, 'succeeded');
    const result = await service.run(sceneRequest(job, previous.id));
    assert.equal(result.status, 'verified');
    assert.equal(result.report.effects, 1);
    assert.deepEqual(result.proposals, []);
    const page = JSON.parse(result.report.result.value);
    assert.deepEqual(page, { ...build.readSceneChanges(job.id, previous.id), offset: 0, total: 2, nextOffset: null });
    assert.equal(page.assemblyChanged, false);
    assert.equal(page.assemblyMoved, false);
    assert.doesNotMatch(result.report.result.value, /documents\/|旅人|\.json/);
    return page.scenes.map(row => [row.sceneId, row.change, row.changedInputs]);
  }
  await move('旅人.json');
  const moved = await hashes(author);
  await assert.rejects(review(assemblyId, pinned.selection), { errorCode: 'leselang_world_changed' });
  const second = await plan(await review(assemblyId));
  const moveOnly = await read(second, first);
  assert.deepEqual(await hashes(author), moved);

  await move('旅人归来.json');
  await fs.appendFile(path.join(author, 'documents/characters/traveler.md'), '\n旅人带着一盏灯。\n');
  const edited = await hashes(author);
  const third = await plan(await review(assemblyId));
  await assert.rejects(service.run(sceneRequest(second, first.id)), { errorCode: 'leselang_task_changed' });
  await assert.rejects(service.run(sceneRequest(third, first.id)), noSceneComparison);
  const withSharedEdit = await read(third, second);
  assert.deepEqual(await fs.readFile(path.join(author, registration.sourcePath)), original);
  assert.deepEqual(await hashes(author), edited);
  assert.deepEqual(moveOnly, [[member, 'inputs', ['scenePath']], [sibling, 'unchanged', []]]);
  assert.deepEqual(withSharedEdit, [[member, 'inputs', ['scenePath', 'actors']], [sibling, 'inputs', ['actors']]]);
});

test('native scene changes distinguish a handwritten position from shared inputs across clean assembly reviews', native, async t => {
  const { author, assemblyId, entrySceneId, sceneIds, build, service, review, plan } = await assemblyReview(t);
  const member = 'documents/scenes/demo.json', source = path.join(author, member);
  const shared = 'documents/characters/traveler.md', before = await hashes(author);
  const first = await review(assemblyId), baseline = await plan(first);
  assert.equal(baseline.status, 'succeeded'); assert.equal(baseline.plan.sceneChanges, undefined);
  assert.equal(baseline.plan.entrySceneId, sceneIds[1]);

  async function compare(job, previous, changes, offset = 0, assemblyMoved = false) {
    assert.equal(job.status, 'succeeded'); assert.deepEqual(job.diagnostics, []);
    assert.equal(job.previousPlanJobId, previous.id);
    const result = await service.run(sceneRequest(job, previous.id, offset));
    assert.equal(result.status, 'verified'); assert.equal(result.report.effects, 1); assert.deepEqual(result.proposals, []);
    const receipt = build.readSceneChanges(job.id, previous.id);
    assert.deepEqual(receipt, job.plan.sceneChanges);
    assert.deepEqual(receipt, { jobId: job.id, previousJobId: previous.id, backendId: job.backendId,
      targetId: assemblyId, targetKind: 'project', entrySceneId, previousEntrySceneId: entrySceneId, previousEntryTitle: 'Second scene with shared actors and audio',
      assemblyChanged: false, assemblyMoved, orderChanged: false, inputMapChange: 'unchanged', scenes: sceneIds.map((sceneId, index) => ({
        sceneId, title: ['Independent GDScript Behaviors', 'Second scene with shared actors and audio'][index],
        change: changes[index], previousIndex: index,
        changedInputs: changes[index] === 'unchanged' ? [] : ['actors'],
      })) });
    assert.deepEqual(JSON.parse(result.report.result.value), { ...receipt, offset, total: 2,
      nextOffset: null, scenes: receipt.scenes.slice(offset) });
    assert.equal(build.currentTask().jobId, job.id);
  }

  // Only the fixture edits these files. A read cannot revive the earlier World selection.
  const original = await fs.readFile(source, 'utf8'), moved = original.replace('200,', '216,');
  const expected = JSON.parse(original);
  assert.equal(expected.actors[0].position[0], 200);
  expected.actors[0].position[0] = 216;
  assert.deepEqual(JSON.parse(moved), expected); await fs.writeFile(source, moved);
  const edited = await hashes(author);
  assert.deepEqual(Object.keys(before).filter(name => edited[name] !== before[name]), [member]);
  await assert.rejects(build.command(first), { errorCode: 'build_selection_conflict' });
  const fresh = await review(assemblyId);
  assert.notEqual(fresh.selection.revision, first.selection.revision);
  assert.equal(fresh.selection.sourceRevision, first.selection.sourceRevision);
  const local = await plan(fresh);
  const offline = author + '-offline';
  await fs.rename(author, offline);
  try { await compare(local, baseline, ['source', 'unchanged']); }
  finally { await fs.rename(offline, author); }
  assert.deepEqual(await hashes(author), edited);

  await fs.appendFile(path.join(author, shared), '\n旅人带着一盏灯。\n');
  const revised = await hashes(author), latest = await plan(await review(assemblyId));
  assert.deepEqual(Object.keys(edited).filter(name => revised[name] !== edited[name]), [shared]);
  await compare(latest, local, ['inputs', 'inputs']);
  await compare(latest, local, ['inputs', 'inputs'], 1);
  await assert.rejects(service.run(sceneRequest(local, baseline.id)), { errorCode: 'leselang_task_changed' });
  await assert.rejects(service.run(sceneRequest(latest, baseline.id)), noSceneComparison);
  assert.deepEqual((await build.status()).job, latest);
  assert.deepEqual(await hashes(author), revised);

  const registry = path.join(author, 'metadata', 'documents', assemblyId + '.json');
  const registration = JSON.parse(await fs.readFile(registry, 'utf8'));
  const renamed = 'documents/projects/harbor.json';
  await fs.rename(path.join(author, registration.sourcePath), path.join(author, renamed));
  registration.sourcePath = renamed;
  await fs.writeFile(registry, JSON.stringify(registration, null, 2) + '\n');
  const relocated = await hashes(author);
  const next = await plan(await review(assemblyId));
  await compare(next, latest, ['unchanged', 'unchanged'], 0, true);
  assert.deepEqual(await hashes(author), relocated);
});

test('native diagnostic and a fresh review preserve an assembly when a non-entry member is repaired', native, async t => {
  const { author, assemblyId, entrySceneId, build, service, review, plan } = await assemblyReview(t);
  const member = 'documents/scenes/demo.json', file = path.join(author, member);
  const original = await fs.readFile(file, 'utf8'), before = await hashes(author);
  const broken = original.replace('"speed": 0', '"speed": -5');
  assert.notEqual(broken, original); await fs.writeFile(file, broken);
  async function sources(job, previousJobId, offset = 0) {
    const result = await service.run({ scope: 'host-task', expectedJobId: job.id,
      source: 'fn main(job: string, previous: string) = studio.task.diagnostic_sources(job_id: job, previous_job_id: previous, offset: ' + offset + ')',
      arguments: { job: job.id, previous: previousJobId } });
    assert.equal(result.status, 'verified'); assert.equal(result.report.effects, 1); assert.deepEqual(result.proposals, []);
    const receipt = JSON.parse(result.report.result.value), summary = build.readDiagnosticSources(job.id, previousJobId);
    assert.deepEqual(receipt, { ...summary, sources: summary.sources.slice(offset), offset, total: summary.sources.length, nextOffset: null });
    assert.equal(receipt.targetId, assemblyId); assert.equal(receipt.targetKind, 'project');
    assert.equal(build.currentTask().jobId, job.id);
    return receipt.sources;
  }
  async function indices(job, previousJobId, change, severity, sourcePath) {
    const request = { scope: 'host-task', expectedJobId: job.id,
      source: sourcePath === undefined
        ? 'fn main(job: string, previous: string, group: string, level: string) = studio.task.diagnostic_indices(job_id: job, previous_job_id: previous, change: group, severity: level)'
        : 'fn main(job: string, previous: string, group: string, level: string, path: string) = studio.task.source_diagnostic_indices(job_id: job, previous_job_id: previous, change: group, severity: level, source_path: path)',
      arguments: { job: job.id, previous: previousJobId, group: change, level: severity } };
    if (sourcePath !== undefined) request.arguments.path = sourcePath;
    const result = await service.run(request);
    assert.equal(result.status, 'verified'); assert.equal(result.report.effects, 1); assert.deepEqual(result.proposals, []);
    const receipt = JSON.parse(result.report.result.value);
    const filters = { previousJobId, change, severity };
    if (sourcePath !== undefined) filters.sourcePath = sourcePath;
    assert.deepEqual(receipt, build.readDiagnosticIndices(job.id, filters));
    assert.equal(receipt.sourcePath, sourcePath);
    assert.equal(receipt.targetId, assemblyId); assert.equal(receipt.targetKind, 'project');
    assert.equal(build.currentTask().jobId, job.id);
    return receipt.indices;
  }
  // Preserve first appearance in the comparison, even when lexical order
  // differs. Only saved locations can contribute to the task's index lists.
  async function navigableSources(job, table, change, severity) {
    const previousJobId = change === 'all' ? '' : job.previousPlanJobId, files = [];
    for (const { sourcePath } of table) {
      if (!sourcePath) continue;
      const rows = await indices(job, previousJobId, change, severity, sourcePath);
      if (rows.length) files.push([sourcePath, rows]);
    }
    const order = await indices(job, previousJobId, change, severity);
    assert.deepEqual(files.flatMap(([, rows]) => rows).sort((a, b) => a - b), order);
    // Cross-check the engine's destinations against the VM's file counts
    // and per-file indices, using the global VM result for the filter.
    const rows = job.diagnostics.map((row, index) => ({ ...row, index }));
    const matches = order.map(index => rows[index]);
    const targets = files.map(([sourcePath, indices]) => ({ sourcePath, index: indices[0] }));
    for (const { index } of rows) {
      const steps = diagnosticFileSteps(job, rows, matches, index);
      const slot = files.findIndex(([, indices]) => indices.includes(index));
      if (slot < 0 || targets.length < 2) assert.equal(steps, null);
      else assert.deepEqual(steps, { position: slot + 1, total: targets.length,
        previous: targets.at(slot - 1), next: targets[(slot + 1) % targets.length] });
    }
    return files;
  }
  async function diagnostic(job, index) {
    const result = await service.run({ scope: 'host-task', expectedJobId: job.id, arguments: { job: job.id },
      source: 'fn main(job: string) = studio.task.diagnostic(job_id: job, index: ' + index + ')' });
    assert.equal(result.status, 'verified'); assert.equal(result.report.effects, 1); assert.deepEqual(result.proposals, []);
    const row = JSON.parse(result.report.result.value);
    assert.deepEqual(row, build.readDiagnostic(job.id, index));
    assert.equal(row.targetId, assemblyId); assert.equal(row.targetKind, 'project');
    assert.equal(row.jobId, job.id); assert.equal(row.index, index);
    return row;
  }
  // The caller retained the original baseline. All new rows and eligible
  // indices come through the VM's existing read-only task operations.
  async function continuation(previous, current) {
    assert.equal(current.previousPlanJobId, previous.id);
    const baseline = captureDiagnosticBaseline(previous), rows = [];
    for (let i = 0; i < current.diagnostics.length; i++) rows.push(await diagnostic(current, i));
    return async (index, change = 'all', path) => {
      const candidates = await indices(current, change === 'all' ? '' : previous.id, change, 'all', path);
      return diagnosticContinuation(baseline.rows, rows, index, candidates);
    };
  }
  async function locateGroups(job, table, texts) {
    const locations = [];
    for (const file of table) {
      if (!file.sourcePath) continue;
      for (const change of ['remaining', 'added']) {
        if (!file[change]) continue;
        const matches = await indices(job, job.previousPlanJobId, change, 'all', file.sourcePath);
        assert.equal(matches.length, file[change]);
        for (const index of matches) {
          const row = await diagnostic(job, index), text = texts[file.sourcePath];
          assert.equal(row.sourcePath, file.sourcePath);
          assert.equal(row.sourceRevision, 'sha256:' + createHash('sha256').update(text).digest('hex'));
          assert.equal(row.sourceRange.exact, true);
          locations.push([change, index, row.sourcePath, row.propertyPath, text.slice(row.sourceRange.start, row.sourceRange.end)]);
        }
      }
    }
    return locations;
  }
  const first = await review(assemblyId);
  assert.equal(build.currentTask(), null);
  const failed = await plan(first);
  assert.equal(failed.status, 'failed');
  const index = failed.diagnostics.findIndex(row => row.sourcePath === member && row.propertyPath === '/actors/0/speed');
  assert.notEqual(index, -1, JSON.stringify(failed.diagnostics));
  assert.deepEqual(await indices(failed, '', 'all', 'error'), [index]);
  assert.deepEqual(await indices(failed, '', 'all', 'warning'), []);
  const row = await diagnostic(failed, index);
  assert.deepEqual(row.selection, first.selection);
  assert.equal(row.sourceRevision, 'sha256:' + createHash('sha256').update(broken).digest('hex'));
  assert.equal(row.sourceRange.exact, true);
  assert.equal(broken.slice(row.sourceRange.start, row.sourceRange.end), '-5');
  await t.test('returning to a report needs both the current task and its original World revision', async () => {
    const inspected = await hashes(author);
    const verify = () => build.status({ refresh: true, raw: false });
    assert.equal((await verify()).selectionCurrent, true);
    assert.equal((await build.status()).selectionCurrent, undefined);
    const task = build.currentTask();
    assert.deepEqual(await review(row.targetId, row.selection), first);
    const current = await service.run({ scope: 'host-task', expectedJobId: row.jobId,
      source: 'fn main() = studio.task.current()', arguments: {} });
    assert.deepEqual(current.proposals, []);
    assert.deepEqual(JSON.parse(current.report.result.value), task);
    assert.deepEqual(await indices(failed, '', 'all', 'error'), [row.index]);
    assert.deepEqual((await build.status()).job, failed);
    assert.deepEqual(await hashes(author), inspected);

    // An edit in another member changes neither the selected row nor the
    // assembly document. Reusing its old World receipt must still fail.
    const sibling = path.join(author, 'documents/scenes/audio.json');
    const previous = await fs.readFile(sibling, 'utf8');
    await fs.writeFile(sibling, previous + '\n');
    try {
      const changed = await hashes(author);
      const stale = await verify();
      assert.equal(stale.job.id, row.jobId);
      assert.equal(stale.selectionCurrent, false);
      await assert.rejects(review(row.targetId, row.selection), { errorCode: 'leselang_world_changed' });
      const fresh = await review(row.targetId);
      assert.notEqual(fresh.selection.revision, row.selection.revision);
      assert.equal(fresh.selection.sourceRevision, row.selection.sourceRevision);
      assert.deepEqual(await diagnostic(failed, index), row);
      assert.deepEqual(await indices(failed, '', 'all', 'error'), [row.index]);
      assert.deepEqual((await build.status()).job, failed);
      assert.deepEqual(await hashes(author), changed);
    } finally { await fs.writeFile(sibling, previous); }
    assert.deepEqual(await hashes(author), inspected);
  });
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
  await assert.rejects(diagnostic(failed, index), { errorCode: 'leselang_task_changed' });
  assert.throws(() => build.readDiagnostic(failed.id, index), { errorCode: 'build_job_missing' });
  assert.equal(checked.previousPlanJobId, failed.id);
  await assert.rejects(service.run(sceneRequest(checked, failed.id)), noSceneComparison);
  const compare = { scope: 'host-task', expectedJobId: checked.id, arguments: { job: checked.id, previous: failed.id },
    source: 'fn main(job: string, previous: string) = studio.task.diagnostic_changes(job_id: job, previous_job_id: previous)' };
  const result = await service.run(compare);
  assert.equal(result.status, 'verified'); assert.equal(result.report.effects, 1); assert.deepEqual(result.proposals, []);
  const changes = JSON.parse(result.report.result.value);
  assert.deepEqual(changes, build.readDiagnosticChanges(checked.id, failed.id));
  assert.deepEqual(changes, { jobId: checked.id, previousJobId: failed.id, backendId: checked.backendId,
    targetId: assemblyId, targetKind: 'project', previousCount: 1, currentCount: 0, resolved: [index], remaining: [], added: [] });
  assert.deepEqual(await sources(checked, failed.id), [{ sourcePath: member, resolved: 1, remaining: 0, added: 0 }]);
  const afterFix = await continuation(failed, checked);
  assert.equal(await afterFix(index), null);
  assert.deepEqual(await indices(checked, failed.id, 'remaining', 'all'), []);
  assert.deepEqual((await build.status()).job, checked);
  const again = await plan(next);
  assert.equal(again.previousPlanJobId, checked.id);
  await assert.rejects(service.run(compare), { errorCode: 'leselang_task_changed' });
  await assert.rejects(service.run({ ...compare, expectedJobId: again.id, arguments: { job: again.id, previous: failed.id } }),
    error => error.payload?.diagnostics?.some(row => row.code === 'leselang_task_diagnostic_changes_unavailable'));
  assert.deepEqual(build.readDiagnosticChanges(again.id, checked.id).resolved, []);
  assert.deepEqual(await sources(again, checked.id), []);
  await assert.rejects(sources(again, failed.id),
    error => error.payload?.diagnostics?.some(row => row.code === 'leselang_task_diagnostic_changes_unavailable'));
  // Reintroduce the same source problem and verify both groups across
  // consecutive plan requests. Reads never start jobs or alter the member.
  await fs.writeFile(file, broken);
  const added = ['added', 'error'], remaining = ['remaining', 'error'];
  const reintroduced = await plan(await review(assemblyId));
  assert.deepEqual(await indices(reintroduced, again.id, ...added), [index]);
  assert.deepEqual(await indices(reintroduced, again.id, ...remaining), []);

  // Keep the filters across reviews. Only the adjacent task IDs change.
  // A new color issue takes the old speed index, then disappears again.
  const twoIssues = broken.replace('"color": "#ffffff"', '"color": "invalid"');
  await fs.writeFile(file, twoIssues);
  const shifted = await plan(await review(assemblyId));
  assert.deepEqual(shifted.diagnostics.map(row => row.propertyPath), ['/actors/0/color', '/actors/0/speed']);
  const afterShift = await continuation(reintroduced, shifted);
  assert.deepEqual(await afterShift(index), { index: 1, reason: 'unresolved' });
  assert.deepEqual(await afterShift(index, 'added', member), { index: 0, reason: 'added' });
  const shiftedTable = await sources(shifted, reintroduced.id);
  assert.deepEqual(await navigableSources(shifted, shiftedTable, 'all', 'error'), [[member, [0, 1]]]);
  assert.deepEqual(await locateGroups(shifted, shiftedTable, { [member]: twoIssues }), [
    ['remaining', 1, member, '/actors/0/speed', '-5'],
    ['added', 0, member, '/actors/0/color', '"invalid"'],
  ]);
  assert.deepEqual(await indices(shifted, reintroduced.id, ...added), [0]);
  assert.deepEqual(await indices(shifted, reintroduced.id, ...remaining), [1]);
  assert.deepEqual(await indices(shifted, reintroduced.id, 'remaining', 'warning'), []);
  assert.equal(await fs.readFile(file, 'utf8'), twoIssues);

  await fs.writeFile(file, broken);
  const repeated = await plan(await review(assemblyId));
  await assert.rejects(afterShift(index), { errorCode: 'leselang_task_changed' });
  const afterColorFix = await continuation(shifted, repeated);
  assert.deepEqual(await afterColorFix(0), { index: 0, reason: 'remaining' });
  assert.deepEqual(await afterColorFix(1), { index: 0, reason: 'unresolved' });
  assert.deepEqual(await sources(repeated, shifted.id), [{ sourcePath: member, resolved: 1, remaining: 1, added: 0 }]);
  assert.deepEqual(await indices(repeated, shifted.id, ...added), []);
  assert.deepEqual(await indices(repeated, shifted.id, 'added', 'all'), []);
  assert.deepEqual(await indices(repeated, shifted.id, ...remaining), [index]);
  await assert.rejects(indices(shifted, reintroduced.id, ...remaining), { errorCode: 'leselang_task_changed' });
  await assert.rejects(indices(repeated, reintroduced.id, ...remaining),
    error => error.payload?.diagnostics?.some(row => row.code === 'leselang_task_diagnostic_indices_unavailable'));
  assert.deepEqual((await build.status()).job, repeated);
  assert.equal(await fs.readFile(file, 'utf8'), broken);
  await t.test('source counts lead to exact locations in offline assembly members and expire on the next plan', async () => {
    const sibling = 'documents/scenes/audio.json', siblingFile = path.join(author, sibling);
    const previous = await fs.readFile(siblingFile, 'utf8'), offline = author + '-offline';
    const texts = { [member]: broken, [sibling]: previous.replace('"speed": 0', '"speed": -12') };
    await fs.writeFile(siblingFile, texts[sibling]);
    const paired = await plan(await review(assemblyId));
    assert.deepEqual(paired.diagnostics.map(row => [row.sourcePath, row.propertyPath]),
      [[member, '/actors/0/speed'], [sibling, '/actors/0/speed']]);
    const inspected = await hashes(author);
    await fs.rename(author, offline);
    try {
      const table = await sources(paired, repeated.id);
      assert.deepEqual(table, [
        { sourcePath: member, resolved: 0, remaining: 1, added: 0 },
        { sourcePath: sibling, resolved: 0, remaining: 0, added: 1 },
      ]);
      assert.deepEqual(await locateGroups(paired, table, texts), [
        ['remaining', 0, member, '/actors/0/speed', '-5'],
        ['added', 1, sibling, '/actors/0/speed', '-12'],
      ]);
      assert.deepEqual(await navigableSources(paired, table, 'all', 'all'), [[member, [0]], [sibling, [1]]]);
      assert.deepEqual(await navigableSources(paired, table, ...remaining), [[member, [0]]]);
      assert.deepEqual(await navigableSources(paired, table, ...added), [[sibling, [1]]]);
      assert.deepEqual(await navigableSources(paired, table, 'added', 'warning'), []);
      assert.deepEqual(await indices(paired, '', 'all', 'all', 'documents/scenes/Audio.json'), []);
    } finally { await fs.rename(offline, author); }
    assert.deepEqual((await build.status()).job, paired);
    assert.deepEqual(await hashes(author), inspected);

    // Fix the first file. The current sibling must precede the resolved-only
    // file even though it used to be listed second.
    await fs.writeFile(file, original);
    const repaired = await plan(await review(assemblyId)), repairedHashes = await hashes(author);
    const resolved = { sourcePath: member, resolved: 1, remaining: 0, added: 0 };
    await assert.rejects(sources(paired, repeated.id), { errorCode: 'leselang_task_changed' });
    await assert.rejects(indices(paired, repeated.id, 'added', 'all', sibling), { errorCode: 'leselang_task_changed' });
    await assert.rejects(diagnostic(paired, 0), { errorCode: 'leselang_task_changed' });
    const afterMemberFix = await continuation(paired, repaired);
    assert.deepEqual(await afterMemberFix(0), { index: 0, reason: 'remaining' });
    assert.deepEqual(await afterMemberFix(1), { index: 0, reason: 'unresolved' });
    assert.equal(await afterMemberFix(0, 'all', member), null);
    const table = await sources(repaired, paired.id);
    assert.deepEqual(table, [
      { sourcePath: sibling, resolved: 0, remaining: 1, added: 0 }, resolved,
    ]);
    assert.deepEqual(await locateGroups(repaired, table, { [sibling]: texts[sibling] }),
      [['remaining', 0, sibling, '/actors/0/speed', '-12']]);
    assert.deepEqual(await sources(repaired, paired.id, 1), [resolved]);
    assert.deepEqual(await navigableSources(repaired, table, 'all', 'all'), [[sibling, [0]]]);
    assert.deepEqual(await navigableSources(repaired, table, ...remaining), [[sibling, [0]]]);
    assert.deepEqual(await navigableSources(repaired, table, ...added), []);
    assert.deepEqual(await hashes(author), repairedHashes);
    await fs.writeFile(siblingFile, previous);
  });
  await fs.writeFile(file, original);
  assert.deepEqual(await hashes(author), before);
});
