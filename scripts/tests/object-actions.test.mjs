import '../adapters/node-studio-core.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { sceneAuthoringHost, SCENE_AUTHOR_COMMANDS } from '../../engine/scene-authoring-availability.mjs';
import { captureObjectActions, createBuildReviewRequest } from '../../engine/object-actions.mjs';
import { queryWorldProjection, worldCommandDescriptors } from '../../engine/world-query.mjs';
import { createWorldQueryService, readWorldSnapshot } from '../adapters/node-world-projection.mjs';
import { createStudioWorldReadServices } from '../lib/studio-world-read-services.mjs';
import { createProjectBuildService } from '../lib/project-build-service.mjs';
import { documentShareSource } from '../lib/document-share-source.mjs';
import { behaviorFixture, fingerprint, sceneId, actorId } from './helpers/world-behavior-create-fixture.mjs';

const request = (objectId = sceneId) => ({ command: 'object.actions', objectId });
const read = (root, actionHost) => createStudioWorldReadServices(root, { actionHost }).queryWorld;
const missing = { enabled: true, execution: { backendId: 'org.viento.godot4', tool: undefined } };
const documents = ['document.html', 'document.markdown', 'workspace.archive'];
const targets = [...documents, 'build.plan', 'build.generate', 'build.run'];
const ids = result => result.actions.map(item => item.id);

test('discovery is a saved World read and accepts no tool, permission or execution arguments', async t => {
  const descriptor = worldCommandDescriptors().find(item => item.id === 'object.actions');
  assert.deepEqual(descriptor.effects, []);
  assert.deepEqual(descriptor.requiredCapabilities, ['world.read']);
  assert.deepEqual(descriptor.inputSchema.required, ['objectId']);
  const query = createWorldQueryService('', { readSnapshot: () => assert.fail('Invalid input opened a workspace') });
  for (const args of [{ objectId: undefined }, { objectId: '' }, { objectId: null }, { local: 'true' }, { tool: '/host/tool' },
    { action: 'run' }, { sourcePath: 'documents/test.md' }, { expectedRevision: 'old' }]) {
    await assert.rejects(query({ ...request(), ...args }), { errorCode: 'world_query_invalid' });
  }
  await assert.rejects(query({ command: 'object.actions' }), { errorCode: 'world_query_invalid' });
  const { root } = await behaviorFixture(t);
  const { projection } = await readWorldSnapshot(root);
  assert.throws(() => queryWorldProjection(projection, request()), { errorCode: 'object_actions_unavailable' });
  await assert.rejects(read(root, missing)(request('absent')), { errorCode: 'world_object_not_found' });
});

test('registered scenes and assemblies match fresh Build discovery', async t => {
  const { root, execute } = await behaviorFixture(t);
  const query = read(root, missing);
  const view = await query();
  const projectId = '00000000-0000-4000-8000-000000000080';
  await execute({ command: 'object.create', mode: 'apply', worldId: view.worldId, baseRevision: view.revision,
    objectId: projectId, documentType: 'scene', sourcePath: 'documents/projects/rehearsal.json',
    content: JSON.stringify({ format: 'viento-project-assembly', schemaVersion: 1, title: 'One scene',
      entrySceneId: sceneId, sceneIds: [sceneId] }), actorRef: { kind: 'tool', id: 'test' } });
  const before = await fingerprint(root);
  const scene = await query(request()), project = await query(request(projectId));
  assert.equal(scene.targetKind, 'scene2d');
  assert.equal(project.targetKind, 'project');
  assert.equal(project.revision, scene.revision);
  assert.deepEqual(ids(scene), targets);
  assert.deepEqual(project.actions, scene.actions);
  const actor = await query(request(actorId));
  assert.deepEqual(ids(actor), documents);
  assert.throws(() => createBuildReviewRequest(actor), { errorCode: 'build_review_unavailable' });
  if (scene.actions[3].status === 'available') {
    for (const target of [scene, project]) {
      const raw = structuredClone(target);
      const plan = createBuildReviewRequest(raw);
      raw.objectId = actorId;
      const { worldId, revision, objectId, sourceRevision } = target;
      assert.deepEqual(plan, { action: 'plan', targetId: objectId, selection: { worldId, revision, objectId, sourceRevision } });
      assert.ok(Object.isFrozen(plan) && Object.isFrozen(plan.selection));
      assert.throws(() => createBuildReviewRequest(target, { objectId: actorId }), { errorCode: 'object_actions_invalid' });
    }
  }
  assert.deepEqual(await fingerprint(root), before);
  const build = createProjectBuildService(root, { enabled: true, tool: path.join(root, 'missing'), cacheRoot: path.join(root, 'cache') });
  try {
    const state = await build.status({ refresh: true });
    if (state.supported) {
      assert.deepEqual(state.scenes.map(item => item.id).sort(), [projectId, sceneId].sort());
      assert.deepEqual(scene.actions.slice(3).map(row => row.reason), [null, 'tool-missing', 'tool-missing']);
    }
    assert.equal(state.job, null);
  } finally { await build.close(); }
});

test('fresh discovery never infers a build from type, nested examples, recipes or unregistered copies', async t => {
  const { root, scenePath } = await behaviorFixture(t);
  const file = path.join(root, scenePath), query = read(root, missing);
  await fs.copyFile(file, path.join(root, 'documents/copy.json'));
  const copy = (await query()).objects.find(item => item.documentRefs[0].sourcePath === 'documents/copy.json');
  assert.deepEqual(ids(await query(request(copy.id))), documents);
  const original = await query(request());
  for (const value of ['{"nested":{"format":"viento-scene2d"}}', '{"format":"viento-scene-composition"}', '{broken']) {
    await fs.writeFile(file, value);
    const result = await query(request());
    assert.deepEqual(ids(result), documents);
    assert.notEqual(result.sourceRevision, original.sourceRevision);
    await assert.rejects(query({ ...request(), expectedRevision: original.revision }), { errorCode: 'world_revision_conflict' });
  }
  await fs.unlink(file);
  await assert.rejects(query(request()), { errorCode: 'object_actions_unavailable' });
});

test('host restrictions are per output and cannot expose tool state to a non-local caller', async t => {
  const { root } = await behaviorFixture(t, 2);
  const noBuild = await read(root, { enabled: false })(request());
  assert.deepEqual(noBuild.actions.slice(0, 3).map(row => row.status), ['available', 'available', 'available']);
  for (const row of noBuild.actions.slice(3)) assert.equal(row.reason, 'build-unavailable');
  let reads = 0;
  const query = read(root, { get execution() { reads++; return missing.execution; } });
  const remote = await query(request(), { local: false });
  for (const row of remote.actions.slice(3)) assert.equal(row.reason, 'local-access-required');
  assert.deepEqual(ids(await query(request(actorId))), documents);
  for (const result of [remote, noBuild]) {
    assert.throws(() => createBuildReviewRequest(result), { errorCode: 'build_review_unavailable' });
  }
  assert.equal(reads, 0);
  const noExport = await read(root, { ...missing, exports: false })(request());
  assert.equal(noExport.revision, remote.revision);
  for (const row of noExport.actions.slice(0, 3)) assert.equal(row.reason, 'export-unavailable');
  assert.equal(documentShareSource('outside/file.md', 'documents'), 'outside');
  assert.equal(documentShareSource('documents/file.bin', 'documents'), 'unsupported');
  assert.equal(documentShareSource('documents/book.YML', 'documents'), 'supported');
});

test('scene editors require their own World command and inspection service, independently of Build', async t => {
  const { root } = await behaviorFixture(t);
  const authoring = sceneAuthoringHost();
  const host = read(root, { enabled: false, authoring });
  const initial = await host(request());
  assert.deepEqual(initial.authoring.map(row => row.command), SCENE_AUTHOR_COMMANDS);
  assert.ok(initial.authoring.every(row => row.reason === null));
  assert.deepEqual((await host(request(actorId))).authoring, []);
  const remote = await host(request(), { local: false });
  assert.deepEqual(remote.authoring.filter(row => row.reason).map(row => row.command), ['camera2d.create', 'hud2d.create']);
  authoring.sceneAudioCreation = 'true';
  delete authoring.sceneAnimationCreation;
  authoring.semanticCommands = authoring.semanticCommands.filter(command => command !== 'physics2d.create');
  const reduced = await host({ ...request(), expectedRevision: initial.revision });
  assert.deepEqual(reduced.authoring.filter(row => row.reason), [
    { command: 'audio.create', reason: 'service-unavailable' },
    { command: 'animation.create', reason: 'service-unavailable' },
    { command: 'physics2d.create', reason: 'command-unavailable' },
  ]);
  assert.deepEqual(reduced.actions, initial.actions);
  assert.deepEqual(captureObjectActions(structuredClone(reduced), initial), reduced);
});

test('a configured executable is only a candidate and changes independently of the saved revision',
  { skip: process.platform !== 'linux' }, async t => {
    const { root } = await behaviorFixture(t);
    const tool = path.join(root, 'cargo'), marker = path.join(root, 'ran');
    await fs.writeFile(tool, '#!/bin/sh\n: > "' + marker + '"\n', { mode: 0o700 });
    await fs.copyFile(tool, path.join(root, 'rustc'));
    for (const backendId of ['org.viento.godot4', 'org.viento.bevy', 'org.viento.bevy-rust']) {
      const query = read(root, { execution: { backendId, tool } });
      const result = await query(request());
      assert.equal(result.actions[3].status, 'available');
      for (const row of result.actions.slice(4)) {
        assert.equal(row.status, 'check-required');
        assert.equal(row.reason, 'tool-unverified');
      }
      assert.ok(!JSON.stringify(result).includes(root));
      await fs.chmod(tool, 0o600);
      const again = await query({ ...request(), expectedRevision: result.revision });
      assert.equal(again.actions[4].reason, 'tool-missing');
      await fs.chmod(tool, 0o700);
    }
    await assert.rejects(fs.access(marker), { code: 'ENOENT' });
  });

test('receipt capture checks all identities, exact data and ordering without running getters', async t => {
  const { root } = await behaviorFixture(t);
  const result = await read(root, missing)(request());
  assert.deepEqual(captureObjectActions(structuredClone(result), result), result);
  for (const key of ['worldId', 'revision', 'objectId', 'sourceRevision']) {
    assert.throws(() => captureObjectActions(result, { [key]: 'different' }), { errorCode: 'object_actions_invalid' });
  }
  let reads = 0;
  for (const change of [
    view => { view.authoring.push({ command: 'unexpected', reason: null }); },
    view => { view.authoring.reverse(); }, view => { view.authoring[2].reason = 'unknown'; },
    view => { view.authoring[2].handler = 'run'; }, view => { view.authoring[2].reason = 'local-access-required'; },
    view => { view.actions[5].status = 'available'; }, view => { view.actions[4].reason = null; },
    view => { view.actions.reverse(); }, view => { view.actions[1].output = 'other'; },
    view => { view.actions[1].tool = 'untrusted'; }, view => { view.actions.length = 25; },
    view => { view.targetKind = 'document'; }, view => { view.actions[0] = null; },
    view => { Object.defineProperty(view.actions[0], 'id', { get() { reads++; } }); },
    view => { view.toJSON = () => { reads++; }; },
  ]) {
    const data = structuredClone(result);
    change(data);
    assert.throws(() => captureObjectActions(data), { errorCode: 'object_actions_invalid' });
    assert.throws(() => createBuildReviewRequest(data), { errorCode: 'object_actions_invalid' });
  }
  assert.equal(reads, 0);
});
