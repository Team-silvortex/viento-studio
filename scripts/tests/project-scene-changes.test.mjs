import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { createProjectBuildService } from '../lib/project-build-service.mjs';
import { createWorldQueryService } from '../adapters/node-world-projection.mjs';
import { savedTargetIdentity } from '../../engine/saved-target.mjs';
import { projectAssemblyAuthor } from './helpers/project-assembly-backend-fixture.mjs';

const linux = { skip: process.platform !== 'linux' };
const missing = { errorCode: 'build_scene_changes_unavailable' };
const currentPlan = job => job.plan?.sceneChanges;
const kinds = job => currentPlan(job)?.scenes.map(row => row.change);
const inputMap = { format: 'viento-input-map', schemaVersion: 1, actions: [{ name: 'mapped_left', keys: ['KeyA'] }] };

async function fixture(t) {
  const f = await projectAssemblyAuthor(t, { entry: 'audio', inputMap });
  const service = createProjectBuildService(f.author, { godot: '', cacheRoot: path.join(f.temporary, 'cache') });
  t.after(() => service.close());
  const file = name => path.join(f.author, 'documents', name);
  async function settled() {
    for (let i = 0; i < 3000; i++) {
      const { job } = await service.status({ raw: false });
      if (job.status !== 'running') return job;
      await delay(10);
    }
    assert.fail('Review did not finish');
  }
  async function review(targetId = f.assemblyId) {
    const result = await createWorldQueryService(f.author)({ command: 'object.actions', objectId: targetId });
    return { action: 'plan', targetId, selection: savedTargetIdentity(result) };
  }
  async function run(request) {
    await service.command(request ?? { action: 'plan', targetId: f.assemblyId });
    const job = await settled();
    assert.equal(job.status, 'succeeded', JSON.stringify(job.diagnostics));
    return job;
  }
  async function relocate(id, name) {
    const registry = path.join(f.author, 'metadata', 'documents', id + '.json');
    const registration = JSON.parse(await fs.readFile(registry, 'utf8'));
    assert.equal(registration.id, id);
    await fs.rename(path.join(f.author, registration.sourcePath), file(name));
    registration.sourcePath = 'documents/' + name;
    await fs.writeFile(registry, JSON.stringify(registration, null, 2) + '\n');
  }
  return { ...f, service, review, settled, run, file, relocate };
}

test('renaming the registered assembly file preserves its saved content and identifies the move only', linux, async t => {
  const { assemblyId, service, file, review, run, relocate } = await fixture(t);
  const first = await run(await review());
  const renamed = 'projects/relocated.json';
  await relocate(assemblyId, renamed);
  const moved = await run(await review());
  assert.equal(first.selection.sourceRevision, moved.selection.sourceRevision);
  assert.deepEqual(kinds(moved), ['unchanged', 'unchanged']);
  const change = service.readSceneChanges(moved.id, first.id);
  assert.equal(change.assemblyChanged, false);
  assert.equal(change.assemblyMoved, true);
  await fs.appendFile(file(renamed), '\n');
  const edited = await run(await review());
  assert.deepEqual(kinds(edited), ['unchanged', 'unchanged']);
  assert.equal(currentPlan(edited).assemblyChanged, true);
  assert.equal(currentPlan(edited).assemblyMoved, false);
});

const moveActor = text => text.replace('200,', '216,');
for (const [edit, revise, change, changedInputs] of [
  ['with identical bytes', text => text, 'inputs', ['scenePath']],
  ['with only a line ending change', text => text.replaceAll('\n', '\r\n'), 'source', ['scenePath']],
  ['with an actor edit', moveActor, 'source', ['scenePath', 'actors']],
  ['with scene and actor edits', text => moveActor(text).replace('#0d1829', '#102030'), 'source', ['scenePath', 'scene', 'actors']],
]) {
  test('moving a registered member ' + edit + ' keeps path and resolved inputs distinct', linux, async t => {
    const { sceneIds, service, file, review, run, relocate } = await fixture(t);
    const selection = await review(), member = await review(sceneIds[0]);
    const first = await run(selection);
    const original = await fs.readFile(file('scenes/demo.json'), 'utf8'), expected = revise(original);
    const moved = 'scenes/旅人.json';
    await relocate(sceneIds[0], moved);
    if (change === 'source') {
      assert.notEqual(expected, original);
      await fs.writeFile(file(moved), expected);
    }
    if (changedInputs.length === 1) assert.deepEqual(JSON.parse(expected), JSON.parse(original));
    await assert.rejects(service.command(member), { errorCode: 'build_selection_conflict' });
    await assert.rejects(service.command(selection), { errorCode: 'build_selection_conflict' });
    assert.equal((await service.status()).job.id, first.id);
    const fresh = await review(sceneIds[0]);
    assert.equal(fresh.selection.sourceRevision === member.selection.sourceRevision, change === 'inputs');
    const next = await run(await review());
    assert.equal(next.selection.sourceRevision, first.selection.sourceRevision);
    assert.notEqual(next.plan.snapshotId, first.plan.snapshotId);
    const changes = service.readSceneChanges(next.id, first.id);
    assert.equal(changes.assemblyMoved, false);
    assert.equal(changes.assemblyChanged, false);
    assert.equal(changes.orderChanged, false);
    assert.deepEqual(changes.scenes.map(row => [row.sceneId, row.change, row.changedInputs]), [
      [sceneIds[0], change, changedInputs], [sceneIds[1], 'unchanged', []],
    ]);
    assert.deepEqual(await fs.readFile(file(moved)), Buffer.from(expected));
    assert.doesNotMatch(JSON.stringify(changes), /旅人|documents\/scenes/);
  });
}

test('successful reviews follow the affected scene, shared character, unrelated document and input map independently', linux, async t => {
  const { author, assemblyId, sceneIds, service, file, review, run } = await fixture(t);
  const first = await run(await review());
  assert.equal(currentPlan(first), undefined);
  await fs.appendFile(file('scenes/demo.json'), '\n');
  const second = await run(await review());
  assert.deepEqual(kinds(second), ['source', 'unchanged']);
  assert.deepEqual(currentPlan(second).scenes[0].changedInputs, []);
  assert.equal(currentPlan(second).assemblyChanged, false);
  assert.equal(second.selection.sourceRevision, first.selection.sourceRevision);
  assert.notEqual(second.selection.revision, first.selection.revision);
  assert.equal(service.readDiagnosticChanges(second.id, first.id).currentCount, 0);
  assert.deepEqual(service.readSceneChanges(second.id, first.id), currentPlan(second));
  // Mutating a client view cannot change the host's baseline.
  currentPlan(second).scenes[1].title = 'not a real edit';
  assert.notEqual(service.readSceneChanges(second.id, first.id).scenes[1].title, 'not a real edit');
  await fs.appendFile(file('scripts/checkpoint.txt'), '\n# comment\n');
  const third = await run();
  assert.deepEqual(kinds(third), ['inputs', 'unchanged']);
  assert.deepEqual(currentPlan(third).scenes[0].changedInputs, ['behaviors']);
  assert.throws(() => service.readSceneChanges(second.id, first.id), { errorCode: 'build_job_missing' });
  assert.throws(() => service.readSceneChanges(third.id, first.id), missing);
  await fs.appendFile(file('characters/traveler.md'), '\nA shared character detail.\n');
  const fourth = await run();
  assert.deepEqual(kinds(fourth), ['inputs', 'inputs']);
  assert.deepEqual(currentPlan(fourth).scenes.map(row => row.changedInputs), [['actors'], ['actors']]);
  const extra = '01234567-1234-4234-8234-123456789abc';
  await fs.writeFile(file('characters/unrelated.md'), '# Someone outside this assembly\n');
  await fs.writeFile(path.join(author, 'metadata', 'documents', extra + '.json'), JSON.stringify({
    format: 'viento-document', version: 1, id: extra, sourcePath: 'documents/characters/unrelated.md',
    documentType: 'character', parserProfile: 'structured', relations: [], assetBindings: [],
  }));
  const fifth = await run();
  assert.notEqual(fifth.plan.snapshotId, fourth.plan.snapshotId);
  assert.deepEqual(kinds(fifth), ['unchanged', 'unchanged']);
  assert.equal(currentPlan(fifth).assemblyChanged, false);
  await fs.writeFile(file('projects/controls.json'), JSON.stringify({ ...inputMap, actions: [{ name: 'mapped_left', keys: ['KeyB'] }] }));
  const sixth = await run();
  assert.equal(currentPlan(sixth).inputMapChange, 'changed');
  assert.deepEqual(kinds(sixth), ['unchanged', 'unchanged']);
  const assembly = JSON.parse(await fs.readFile(file('projects/demo.json')));
  await fs.writeFile(file('projects/demo.json'), JSON.stringify({ ...assembly, sceneIds: [...sceneIds].reverse(), entrySceneId: sceneIds[0] }));
  const seventh = await run();
  const changes = service.readSceneChanges(seventh.id, sixth.id);
  assert.ok(changes.assemblyChanged && changes.orderChanged);
  assert.equal(changes.entrySceneId, sceneIds[0]); assert.equal(changes.previousEntrySceneId, sceneIds[1]);
  assert.deepEqual(kinds(seventh), ['unchanged', 'unchanged']);
  await fs.writeFile(file('projects/demo.json'), JSON.stringify({ ...assembly, sceneIds: [sceneIds[1]] }));
  const eighth = await run();
  assert.equal(currentPlan(eighth).orderChanged, false);
  assert.deepEqual(kinds(eighth), ['unchanged', 'removed']);
  await fs.writeFile(file('projects/demo.json'), JSON.stringify(assembly));
  const ninth = await run();
  assert.deepEqual(kinds(ninth), ['added', 'unchanged']);
  assert.equal(currentPlan(ninth).targetId, assemblyId);
  assert.deepEqual((await service.status()).projects, []);
  assert.doesNotMatch(JSON.stringify(ninth.plan), /private script|comment|characters|documents|sourceRevision|sha256.*sha256/);
});

test('changing targets, rejected selections, failed plans, cancellation and close have distinct review boundaries', linux, async t => {
  const { service, review, run, file, settled, sceneIds } = await fixture(t);
  const old = await review();
  const first = await run(old);
  const member = file('scenes/demo.json');
  const original = await fs.readFile(member);
  await fs.appendFile(member, '\n');
  await assert.rejects(service.command(old), { errorCode: 'build_selection_conflict' });
  assert.equal((await service.status()).job.id, first.id);
  const current = await run(await review());
  assert.equal(currentPlan(current).previousJobId, first.id);
  const single = await run(await review(sceneIds[0]));
  assert.equal(currentPlan(single), undefined);
  assert.equal(currentPlan(await run()), undefined);
  await fs.writeFile(member, '{');
  await service.command({ action: 'plan', targetId: current.sceneId });
  const failed = await settled();
  assert.equal(failed.status, 'failed'); assert.equal(currentPlan(failed), undefined);
  assert.throws(() => service.readSceneChanges(failed.id, first.id), missing);
  await fs.writeFile(member, original);
  const repaired = await run();
  assert.equal(currentPlan(repaired), undefined);
  assert.equal(repaired.previousPlanJobId, failed.id);
  assert.ok(service.readDiagnosticChanges(repaired.id, failed.id).resolved.length);
  const running = await service.command(await review());
  assert.equal(running.job.status, 'running');
  assert.throws(() => service.readSceneChanges(running.job.id, repaired.id), missing);
  await service.command({ action: 'cancel', jobId: running.job.id });
  const cancelled = await settled();
  assert.equal(cancelled.status, 'cancelled'); assert.equal(cancelled.plan, null);
  assert.throws(() => service.readSceneChanges(cancelled.id, repaired.id), missing);
  const after = await run(); assert.equal(currentPlan(after), undefined);
  const last = await run(); assert.deepEqual(kinds(last), ['unchanged', 'unchanged']);
  await service.close();
  assert.throws(() => service.readSceneChanges(last.id, after.id), { errorCode: 'build_service_closed' });
});

test('a member that changes while its assembly is being captured leaves no comparison for the next review', linux, async t => {
  const { service, review, run, file, settled, author } = await fixture(t);
  const request = await review(), first = await run(request);
  const open = fs.open;
  let changed = false;
  t.mock.method(fs, 'open', async (name, ...args) => {
    if (!changed && name === path.join(author, 'assets/tone.wav')) {
      changed = true;
      await fs.appendFile(file('scenes/audio.json'), '\n');
    }
    return open(name, ...args);
  });
  await service.command(request);
  const conflict = await settled();
  assert.ok(changed && conflict.diagnosticsIncomplete);
  assert.equal(conflict.status, 'failed');
  assert.equal(currentPlan(conflict), undefined);
  assert.throws(() => service.readSceneChanges(conflict.id, first.id), missing);
  const next = await run(await review());
  assert.equal(currentPlan(next), undefined);
  assert.equal(next.previousPlanJobId, undefined);
});
