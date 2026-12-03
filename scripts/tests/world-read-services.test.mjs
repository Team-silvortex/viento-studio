// Shared host reads preserve ordinary domain results and fresh Lese boundaries.
import '../adapters/node-studio-core.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createStudioWorldReadServices } from '../lib/studio-world-read-services.mjs';
import { readWorldSnapshot, createWorldQueryService } from '../adapters/node-world-projection.mjs';
import { createSceneBehaviorCreationService } from '../lib/scene-behavior-creation-service.mjs';
import { createSceneBehaviorReferenceDirectoryService } from '../lib/scene-behavior-reference-directory-service.mjs';
import { createLeselangService } from '../lib/leselang-service.mjs';
import { createNodeLeselangRuntime } from '../lib/leselang-runtime.mjs';
import { behaviorFixture, fingerprint, sceneId } from './helpers/world-behavior-create-fixture.mjs';

const worker = process.env.VIENTO_LESELANG_TEST_WORKER;
const nativeAvailable = typeof worker === 'string' && path.isAbsolute(worker)
  && await fs.access(worker, fs.constants.X_OK).then(() => true, () => false);
const native = { skip: !nativeAvailable ? 'Set VIENTO_LESELANG_TEST_WORKER to exercise the actual Rust compiler and VM.' : false };
const targetId = '00000000-0000-4000-8000-000000000071', assemblyId = '00000000-0000-4000-8000-000000000080';
const sceneRequest = { sceneObjectId: sceneId }, referenceRequest = { sceneObjectId: sceneId, assemblyObjectId: assemblyId };
const program = 'fn main(scene: string, assembly: string) = studio.behavior.creation.menu.members.page(scene_object_id: scene, assembly_object_id: assembly, offset: 0)';
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };

async function fixture(t) {
  const f = await behaviorFixture(t), query = createWorldQueryService(f.root);
  const scene = JSON.parse(await fs.readFile(path.join(f.root, f.scenePath), 'utf8'));
  async function create(command, objectId, sourcePath, content) {
    const view = await query({ command: 'world.inspect' });
    return f.execute({ command, mode: 'apply', worldId: view.worldId, baseRevision: view.revision,
      objectId, documentType: 'scene', sourcePath, content: JSON.stringify(content), actorRef: { kind: 'tool', id: 'shared-read-fixture' } });
  }
  await create('scene.create', targetId, 'documents/scenes/shared-target.json', { ...scene, title: 'Shared read target / 共享目标' });
  await create('object.create', assemblyId, 'documents/projects/shared.json', { format: 'viento-project-assembly', schemaVersion: 1,
    title: 'Shared World read / 共享读取', entrySceneId: sceneId, sceneIds: [sceneId, targetId] });
  const view = await query({ command: 'world.inspect' });
  const request = () => ({ source: program, arguments: { scene: sceneId, assembly: assemblyId }, allowProposals: false,
    expectedWorldId: view.worldId, expectedRevision: view.revision });
  return { ...f, view, request };
}

function lese(t, group, ports = {}) {
  const commands = [], reads = { creation: 0, references: 0 };
  const service = createLeselangService({ queryWorld: group.queryWorld,
    inspectBehaviorCreation: payload => { reads.creation++; return group.behaviorCreation.inspect(payload); },
    inspectBehaviorReferences: payload => { reads.references++; return group.behaviorReferences.inspect(payload); },
    executeWorldCommand: command => { commands.push(command); assert.fail('Shared read integration cannot publish author commands.'); },
    runtime: createNodeLeselangRuntime({ resolveTool: async () => ({ available: true, executable: worker, protocolVersion: 4 }) }),
    ...ports,
  });
  t.after(() => service.dispose()); return { service, commands, reads };
}

test('one host coalesces real concurrent World, first-create and reference reads with unchanged ordinary results and source bytes', async t => {
  const f = await fixture(t), before = await fingerprint(f.root); let captures = 0;
  const group = createStudioWorldReadServices(f.root, { capture: root => { captures++; return readWorldSnapshot(root); } });
  assert.ok(Object.isFrozen(group));
  const [world, context, directory] = await Promise.all([group.queryWorld({ command: 'world.inspect' }),
    group.behaviorCreation.inspect(sceneRequest), group.behaviorReferences.inspect(referenceRequest)]);
  assert.equal(captures, 1, 'all three public domain ports share one unfinished physical snapshot');
  assert.deepEqual(world, await createWorldQueryService(f.root)({ command: 'world.inspect' }));
  assert.deepEqual(context, await createSceneBehaviorCreationService(f.root).inspect(sceneRequest));
  assert.deepEqual(directory, await createSceneBehaviorReferenceDirectoryService({ PROJECT_ROOT: f.root }).inspect(referenceRequest));
  assert.equal(world.revision, context.baseRevision); assert.equal(world.revision, directory.revision);
  assert.equal(context.scene.sourceRevision, directory.scene.sourceRevision);
  assert.deepEqual(directory.selectedAssembly.members.map(row => row.objectId), [sceneId, targetId]);
  assert.deepEqual(await fingerprint(f.root), before);
});

test('a completed shared read is never retained and later equal-length external source edits are observed', async t => {
  const f = await fixture(t); let captures = 0;
  const group = createStudioWorldReadServices(f.root, { capture: root => { captures++; return readWorldSnapshot(root); } });
  const first = await group.queryWorld({ command: 'world.inspect' }); assert.equal(captures, 1);
  const file = path.join(f.root, f.scriptPath), bytes = await fs.readFile(file), stat = await fs.stat(file), edited = Buffer.from(bytes);
  edited[0] = bytes[0] === 35 ? 33 : 35; await fs.writeFile(file, edited); await fs.utimes(file, stat.atime, stat.mtime);
  const next = await group.behaviorReferences.inspect(referenceRequest);
  assert.equal(captures, 2); assert.notEqual(next.revision, first.revision);
  const third = await group.queryWorld({ command: 'world.inspect' });
  assert.equal(captures, 3); assert.equal(third.revision, next.revision);
  assert.deepEqual(await fs.readFile(file), edited);
});

test('native menu operation captures entry, one paired context/directory snapshot and a fresh final World, matching four unshared reads', native, async t => {
  const f = await fixture(t), before = await fingerprint(f.root); let sharedCaptures = 0, separateCaptures = 0;
  const shared = createStudioWorldReadServices(f.root, { capture: root => { sharedCaptures++; return readWorldSnapshot(root); } });
  const sharedLese = lese(t, shared), sharedRun = await sharedLese.service.run(f.request());
  assert.equal(sharedRun.status, 'verified'); assert.deepEqual(sharedRun.report.result.value, [sceneId, targetId]);
  assert.deepEqual(sharedRun.proposals, []); assert.equal(sharedCaptures, 3);
  const readSnapshot = root => { separateCaptures++; return readWorldSnapshot(root); };
  const separate = { queryWorld: createWorldQueryService(f.root, { readSnapshot }),
    behaviorCreation: createSceneBehaviorCreationService(f.root, { readSnapshot }),
    behaviorReferences: createSceneBehaviorReferenceDirectoryService({ PROJECT_ROOT: f.root, readSnapshot }) };
  const separateLese = lese(t, separate), separateRun = await separateLese.service.run(f.request());
  assert.equal(separateCaptures, 4); assert.deepEqual(separateRun.report.result.value, sharedRun.report.result.value);
  assert.deepEqual(separateRun.proposals, []); assert.deepEqual(sharedLese.commands, []); assert.deepEqual(separateLese.commands, []);
  assert.deepEqual(await fingerprint(f.root), before);
});

for (const mode of ['cancel', 'dispose']) test(`native ${mode} during a shared domain capture leaves ordinary concurrent callers independent and publishes no result`, native, async t => {
  const f = await fixture(t), before = await fingerprint(f.root), entered = deferred(), release = deferred(); let captures = 0;
  const group = createStudioWorldReadServices(f.root, { capture: async root => {
    if (++captures === 2) { entered.resolve(); await release.promise; }
    return readWorldSnapshot(root);
  } });
  const { service, commands } = lese(t, group), controller = new AbortController();
  const outcome = service.run(f.request(), { signal: controller.signal }).then(value => ({ value }), error => ({ error }));
  await entered.promise;
  const ordinary = Promise.all([group.queryWorld({ command: 'world.inspect' }), group.behaviorReferences.inspect(referenceRequest)]);
  if (mode === 'cancel') controller.abort(); else service.dispose();
  release.resolve();
  const [world, directory] = await ordinary, cancelled = await outcome;
  assert.equal(cancelled.error?.errorCode, 'leselang_cancelled'); assert.equal(cancelled.value, undefined);
  assert.equal(world.worldId, f.view.worldId); assert.equal(directory.revision, world.revision); assert.equal(captures, 2);
  assert.deepEqual(commands, []); assert.deepEqual(await fingerprint(f.root), before);
});

test('native paired failures retain ordinary creation-error precedence after both inspection ports start', native, async t => {
  const f = await fixture(t), file = path.join(f.root, f.scenePath), value = JSON.parse(await fs.readFile(file, 'utf8'));
  value.actors = []; await fs.writeFile(file, JSON.stringify(value));
  const expected = await createSceneBehaviorCreationService(f.root).inspect(sceneRequest).catch(error => error);
  assert.equal(expected.errorCode, 'world_behavior_invalid');
  const view = await createWorldQueryService(f.root)({ command: 'world.inspect' }); let captures = 0;
  const group = createStudioWorldReadServices(f.root, { capture: root => { captures++; return readWorldSnapshot(root); } });
  const { service, commands, reads } = lese(t, group), request = { ...f.request(), expectedWorldId: view.worldId, expectedRevision: view.revision };
  const before = await fingerprint(f.root);
  await assert.rejects(service.run(request), error => error.errorCode === 'leselang_execution_failed'
    && error.payload.diagnostics[0].code === expected.errorCode);
  assert.deepEqual(reads, { creation: 1, references: 1 }); assert.equal(captures, 2);
  assert.deepEqual(commands, []); assert.deepEqual(await fingerprint(f.root), before);
});

test('native final verification reads again and rejects an external edit after the shared directory capture', native, async t => {
  const f = await fixture(t), file = path.join(f.root, f.scriptPath), beforeText = await fs.readFile(file, 'utf8'); let captures = 0;
  const group = createStudioWorldReadServices(f.root, { capture: async root => {
    const number = ++captures, observed = await readWorldSnapshot(root);
    if (number === 2) await fs.appendFile(file, '\n');
    return observed;
  } });
  const { service, commands } = lese(t, group);
  await assert.rejects(service.run(f.request()), error => error.errorCode === 'leselang_world_changed');
  assert.equal(captures, 3); assert.deepEqual(commands, []); assert.equal(await fs.readFile(file, 'utf8'), beforeText + '\n');
});

test('CLI composes the shared trusted reader group and native output preserves ordinary saved membership without proposals', native, async t => {
  const source = await fs.readFile(new URL('../leselang.mjs', import.meta.url), 'utf8');
  assert.match(source, /import\s*\{[^}]*createStudioWorldReadServices[^}]*\}\s*from\s*['"]\.\/lib\/studio-world-read-services\.mjs['"]/);
  assert.match(source, /createStudioWorldReadServices\(\s*root\s*\)/);
  const f = await fixture(t), file = path.join(f.root, 'shared-read.lese'); await fs.writeFile(file, program);
  const before = await fingerprint(f.root), expected = await createSceneBehaviorReferenceDirectoryService({ PROJECT_ROOT: f.root }).inspect(referenceRequest);
  const result = await promisify(execFile)(process.execPath, [new URL('../leselang.mjs', import.meta.url).pathname,
    '--root', f.root, '--source', file, '--arg', 'scene=' + sceneId, '--arg', 'assembly=' + assemblyId],
  { env: { ...process.env, VIENTO_LESELANG_WORKER: worker } });
  const run = JSON.parse(result.stdout); assert.equal(run.status, 'verified'); assert.deepEqual(run.proposals, []);
  assert.deepEqual(run.report.result.value, expected.selectedAssembly.members.map(row => row.objectId));
  assert.deepEqual(await fingerprint(f.root), before);
});
