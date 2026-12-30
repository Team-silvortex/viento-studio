// The assembly/input-map return is GUI memory coordination. These tests keep
// its saved-data boundary on the existing real Rust VM read/pure contract.
import '../adapters/node-studio-core.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createDocumentStore } from '../../engine/document-store.mjs';
import { inspectProjectInputMap } from '../../engine/project-input-map.mjs';
import { LESELANG_OPERATIONS, LESELANG_TASK_OPERATIONS } from '../../engine/leselang-control.mjs';
import { describeLeselangControl } from '../../engine/leselang-control-manifest.mjs';
import { createNodeDocumentStorage } from '../adapters/node-document-storage.mjs';
import { createWorldQueryService } from '../adapters/node-world-projection.mjs';
import { createNodeOperationHost } from '../vendor/leselang/node/index.js';
import { createLeselangService } from '../lib/leselang-service.mjs';
import { createNodeLeselangRuntime } from '../lib/leselang-runtime.mjs';
import { createSceneBehaviorCreationService } from '../lib/scene-behavior-creation-service.mjs';
import { createSceneBehaviorReferenceDirectoryService } from '../lib/scene-behavior-reference-directory-service.mjs';
import { createProjectAssemblyDocumentService } from '../lib/project-assembly-documents.mjs';
import { resolveContainedPath } from '../lib/contained-path.mjs';
import { readRegistry } from '../lib/workspace.mjs';
import { behaviorFixture, fingerprint, sceneId } from './helpers/world-behavior-create-fixture.mjs';

const worker = process.env.VIENTO_LESELANG_TEST_WORKER;
const available = typeof worker === 'string' && path.isAbsolute(worker)
  && await fs.access(worker, fs.constants.X_OK).then(() => true, () => false);
const native = { skip: !available ? 'Set VIENTO_LESELANG_TEST_WORKER to exercise the actual Rust compiler and VM.' : false };
const hash = value => createHash('sha256').update(value).digest('hex');
const version = text => 'sha256:' + hash(text);
const diagnostic = code => error => error.errorCode === code || error.payload?.diagnostics?.some(item => item.code === code);
const mapText = (key = 'Space') => '\uFEFF{\r\n  "format":"viento-input-map", "schemaVersion":1,\r\n  "act\\u0069ons" : [{"name":"jump","keys":["' + key + '"]}]\r\n}\r\n';
const gate = () => { let resolve; return { promise: new Promise(done => { resolve = done; }), resolve }; };

async function fixture(t, options = {}) {
  const f = await behaviorFixture(t), query = createWorldQueryService(f.root), writes = [], commands = [], grants = [];
  const store = createDocumentStore({ editablePrefixes: [f.documents + '/'], onWrite: sourcePath => writes.push(sourcePath),
    storage: createNodeDocumentStorage({ root: f.root, async resolvePath(relativePath, { allowCreate }) {
      const absolutePath = await resolveContainedPath(f.root, path.join(f.root, relativePath), { allowMissing: allowCreate });
      const exists = await fs.stat(absolutePath).then(() => true, error => { if (error.code === 'ENOENT') return false; throw error; });
      return { relativePath, absolutePath, exists };
    } }) });
  async function saveMap(sourcePath, content, expectedVersion) {
    inspectProjectInputMap(content); // The same domain used before ordinary GUI draft application.
    const result = await store.writeDoc({ path: sourcePath, content, ...(expectedVersion
      ? { expectedVersion } : { create: true, documentType: 'scene' }) });
    const record = (await readRegistry(f.root)).documents.find(row => row.sourcePath === sourcePath);
    assert.ok(record); assert.equal(result.version, version(content));
    return { ...result, id: record.id, content };
  }
  const old = await saveMap(f.documents + '/input/original.json', mapText('KeyW'));
  const assemblies = createProjectAssemblyDocumentService(f.root), catalog = await assemblies.list();
  const assembly = await assemblies.save({ worldId: catalog.worldId, baseRevision: catalog.baseRevision,
    sourcePath: f.documents + '/projects/input-return.json', documentType: 'scene',
    content: JSON.stringify({ format: 'viento-project-assembly', schemaVersion: 2, title: 'Input return · 入力 · 输入',
      entrySceneId: sceneId, sceneIds: [sceneId], inputMapId: old.id }, null, 2) + '\n' });
  const beforeSave = await query({ command: 'world.inspect' });
  const saved = await saveMap(f.documents + '/input/新規-controls.json', mapText());
  const current = await query({ command: 'world.inspect' });
  const creation = createSceneBehaviorCreationService(f.root), references = createSceneBehaviorReferenceDirectoryService({ PROJECT_ROOT: f.root });
  const service = createLeselangService({ queryWorld: async request => {
    const value = await query(request); return options.query ? options.query(request, value) : value;
  }, executeWorldCommand: command => { commands.push(command); assert.fail('Return/read/pure operations cannot publish author commands.'); },
  inspectBehaviorCreation: request => creation.inspect(request), inspectBehaviorReferences: request => references.inspect(request),
  canPropose: () => false,
  runtime: createNodeLeselangRuntime({ resolveTool: async () => ({ available: true, executable: worker, protocolVersion: 4 }),
    createHost: config => createNodeOperationHost({ ...config, grants: () => {
      const list = options.grants === undefined ? config.grants() : options.grants; grants.push(list); return list;
    } }) }) });
  t.after(() => service.dispose());
  const input = (source, arguments_ = {}, view = current) => ({ source, arguments: arguments_,
    expectedWorldId: view.worldId, expectedRevision: view.revision, allowProposals: false });
  const run = async (source, arguments_, view) => {
    const result = await service.run(input(source, arguments_, view));
    assert.equal(result.status, 'verified'); assert.deepEqual(result.proposals, []); return result.report.result.value;
  };
  return { ...f, store, saveMap, assemblies, assembly, old, saved, query, service, current, beforeSave, writes, commands, grants, input, run };
}

const locate = 'fn main(object: string) = studio.object.source_location(object_id: object, property_path: "/actions")';
const summary = 'fn main(object: string) = studio.object.summary(object_id: object)';

test('assembly/input-map GUI continuation retains the preceding 27 saved-World and three task signatures, grants and two publishers', () => {
  assert.equal(LESELANG_OPERATIONS.length, 32); assert.equal(LESELANG_TASK_OPERATIONS.length, 12);
  assert.equal(LESELANG_TASK_OPERATIONS.find(op => op.name === 'studio.task.progress')?.capability, 'studio.task.read');
  assert.ok(LESELANG_TASK_OPERATIONS.every(op => op.name.startsWith('studio.task.') && op.capability === 'studio.task.read'));
  assert.equal(hash(JSON.stringify(LESELANG_OPERATIONS.slice(0, 27))), '6e4435e1ad509406fa301b88b2e5ab473ddb03eb75971582c535df8c72fd3ffc');
  assert.equal(hash(JSON.stringify(LESELANG_TASK_OPERATIONS.slice(0, 3))), 'f287f90fc8b14aa224630a2a8d99bdf22da4b2667da7cdc42a19b8ed42f3c0db');
  const control = describeLeselangControl({ runtimeAvailable: true, canPropose: true,
    behaviorCreationAvailable: true, behaviorReferencesAvailable: true, animationDirectoryAvailable: true });
  assert.deepEqual(control.operations.filter(row => row.command).map(row => row.command), ['property.set', 'behavior.create', 'physics2d.create']);
  assert.equal(control.operations.filter(row => row.effect === 'read').length, 23);
  assert.equal(control.operations.filter(row => row.effect === 'pure').length, 6);
  assert.ok(LESELANG_OPERATIONS.every(row => !/return|navigate|suspend|resume|input_map\.propose|assembly\.propose/.test(row.name)));
});

test('real Rust VM finds the ordinarily saved new map and reads its registered UUID, source hash and exact actions range', native, async t => {
  const f = await fixture(t), before = await fingerprint(f.root);
  assert.notEqual(f.beforeSave.revision, f.current.revision);
  const ids = await f.run('fn main() = studio.objects.page(search: "新規-controls", type_ref: "", offset: 0)');
  assert.deepEqual(ids, [f.saved.id]);
  const object = f.current.objects.find(row => row.id === f.saved.id), observed = JSON.parse(await f.run(summary, { object: f.saved.id }));
  assert.equal(observed.id, f.saved.id); assert.equal(observed.sourcePath, f.saved.path);
  assert.equal(observed.sourceRevision, f.saved.version); assert.equal(observed.revision, object.revision);
  const location = JSON.parse(await f.run(locate, { object: f.saved.id }));
  assert.equal(location.worldId, f.current.worldId); assert.equal(location.revision, f.current.revision);
  assert.equal(location.objectId, f.saved.id); assert.equal(location.objectRevision, object.revision);
  assert.equal(location.sourcePath, f.saved.path); assert.equal(location.sourceRevision, version(f.saved.content));
  assert.deepEqual({ ...location.location, start: 0, end: 0 }, { start: 0, end: 0, encoding: 'utf-16', propertyPath: '/actions', exact: true });
  const token = f.saved.content.slice(location.location.start, location.location.end);
  assert.equal(token, '[{"name":"jump","keys":["Space"]}]');
  assert.deepEqual(JSON.parse(token), inspectProjectInputMap(f.saved.content).actions);
  assert.ok(f.grants.length); assert.ok(f.grants.every(row => row.length === 1 && row[0] === 'studio.world.read'));
  assert.deepEqual(f.commands, []); assert.deepEqual(await fingerprint(f.root), before);
});

test('ordinary map Save does not alter the saved assembly or its old map selection before explicit assembly review/save', native, async t => {
  const f = await fixture(t), before = await fingerprint(f.root), retained = await f.assemblies.load(f.assembly.id);
  assert.equal(retained.content, f.assembly.content); assert.equal(JSON.parse(retained.content).inputMapId, f.old.id);
  const listed = await f.assemblies.list(); assert.ok(listed.inputMaps.some(row => row.id === f.saved.id && row.version === f.saved.version));
  const vm = JSON.parse(await f.run(summary, { object: f.assembly.id }));
  assert.equal(vm.sourceRevision, f.assembly.version); assert.equal(vm.id, f.assembly.id);
  assert.deepEqual(await fingerprint(f.root), before); assert.deepEqual(f.commands, []);
});

test('real Rust VM rejects the pre-Save World and detects an external map edit even with the original timestamp restored', native, async t => {
  const f = await fixture(t), before = await fingerprint(f.root);
  await assert.rejects(f.run(locate, { object: f.saved.id }, f.beforeSave), diagnostic('leselang_world_changed'));
  assert.deepEqual(await fingerprint(f.root), before);
  const file = path.join(f.root, f.saved.path), stats = await fs.stat(file), changed = f.saved.content.replace('Space', 'Enter');
  assert.equal(Buffer.byteLength(changed), Buffer.byteLength(f.saved.content));
  await fs.writeFile(file, changed); await fs.utimes(file, stats.atime, stats.mtime);
  const external = await fingerprint(f.root);
  await assert.rejects(f.run(locate, { object: f.saved.id }), diagnostic('leselang_world_changed'));
  const fresh = await f.query({ command: 'world.inspect' });
  const read = JSON.parse(await f.run(locate, { object: f.saved.id }, fresh));
  assert.equal(read.sourceRevision, version(changed)); assert.notEqual(read.sourceRevision, f.saved.version);
  assert.equal(changed.slice(read.location.start, read.location.end), '[{"name":"jump","keys":["Enter"]}]');
  assert.deepEqual(await fingerprint(f.root), external); assert.deepEqual(f.commands, []);
});

test('real Rust VM read-grant denial and canceled lookup expose no late result or author write', native, async t => {
  const denied = await fixture(t, { grants: [] }), beforeDenied = await fingerprint(denied.root);
  await assert.rejects(denied.run(locate, { object: denied.saved.id }), diagnostic('leselang_execution_failed'));
  assert.deepEqual(denied.commands, []); assert.deepEqual(await fingerprint(denied.root), beforeDenied);
  const entered = gate(), release = gate(); let hold = true;
  const f = await fixture(t, { query: async (request, value) => {
    if (request.command === 'object.locate' && hold) { entered.resolve(); await release.promise; } return value;
  } });
  t.after(() => release.resolve()); const before = await fingerprint(f.root), abort = new AbortController();
  const running = f.service.run(f.input(locate, { object: f.saved.id }), { signal: abort.signal });
  await entered.promise; abort.abort(); release.resolve();
  await assert.rejects(running, diagnostic('leselang_cancelled')); hold = false;
  const retry = JSON.parse(await f.run(locate, { object: f.saved.id })); assert.equal(retry.sourceRevision, f.saved.version);
  assert.deepEqual(f.commands, []); assert.deepEqual(await fingerprint(f.root), before);
});

test('real Rust VM menu state-value pure fill still agrees after a new map Save without changing map or assembly bytes', native, async t => {
  const f = await fixture(t), before = await fingerprint(f.root);
  const parameters = JSON.stringify({ title: 'Menu · 再開', display_mode: 'scene',
    items_json: '[{"id":"restart","label":"Restart","command":"restart","values":{}}]' });
  const program = 'fn main(scene: string, assembly: string, parameters: string) = studio.behavior.creation.menu.set_values(scene_object_id: scene, assembly_object_id: assembly, parameters: parameters, item_id: "restart", values_json: "{\\\"health\\\":3,\\\"ready\\\":false}")';
  const result = await f.run(program, { scene: sceneId, assembly: f.assembly.id, parameters });
  assert.deepEqual(JSON.parse(JSON.parse(result).items_json)[0].values, { health: 3, ready: false });
  assert.deepEqual(f.commands, []); assert.deepEqual(await fingerprint(f.root), before);
});
