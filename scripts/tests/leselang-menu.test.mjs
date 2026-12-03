// Real compiler/VM coverage for the first-creation menu directory and pure edits.
import '../adapters/node-studio-core.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createWorldQueryService } from '../adapters/node-world-projection.mjs';
import { createLeselangService } from '../lib/leselang-service.mjs';
import { createNodeLeselangRuntime } from '../lib/leselang-runtime.mjs';
import { createSceneBehaviorCreationService } from '../lib/scene-behavior-creation-service.mjs';
import { createSceneBehaviorReferenceDirectoryService } from '../lib/scene-behavior-reference-directory-service.mjs';
import { behaviorFixture, fingerprint, sceneId } from './helpers/world-behavior-create-fixture.mjs';
import { captureSceneBehaviorCreateReferences } from '../../engine/scene-behavior-create-references.mjs';
import { proposeSceneBehaviorCreateMenuTarget, proposeSceneBehaviorCreateMenuAppend } from '../../engine/scene-behavior-create-menu.mjs';
import { LESELANG_OPERATIONS } from '../../engine/leselang-control.mjs';

const worker = process.env.VIENTO_LESELANG_TEST_WORKER;
const available = typeof worker === 'string' && path.isAbsolute(worker)
  && await fs.access(worker, fs.constants.X_OK).then(() => true, () => false);
const native = { skip: !available ? 'Set VIENTO_LESELANG_TEST_WORKER to exercise the actual Rust compiler and VM.' : false };
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const targetA = id(71), targetB = id(72), assemblyId = id(80), inputId = id(81);
const names = Object.freeze({ assemblies: 'studio.behavior.creation.menu.assemblies.page', assembly: 'studio.behavior.creation.menu.assembly.summary',
  members: 'studio.behavior.creation.menu.members.page', member: 'studio.behavior.creation.menu.member.summary',
  target: 'studio.behavior.creation.menu.set_target', append: 'studio.behavior.creation.menu.append' });
const fragment = () => '\uFEFF{\r\n "title":"Menu 😀", "display_mode":"scene", "probe":1e2,"zero":-0,\r\n "items_json" : '
  + JSON.stringify('[\r\n {"id":"go","label":"開始","command":"retry","targetSceneId":"' + targetA + '","values":{"n":1.0}}\r\n]')
  + ', "note":"\\u754c"\r\n}\r\n';
const source = (operation, parameters) => {
  const schema = LESELANG_OPERATIONS.find(row => row.name === operation);
  return 'fn main(' + Object.keys(parameters).map(key => key + ': ' + schema.parameters[key]).join(', ') + ') = '
    + operation + '(' + Object.keys(parameters).map(key => key + ': ' + key).join(', ') + ')';
};

async function fixture(t, options = {}) {
  const f = await behaviorFixture(t), query = createWorldQueryService(f.root);
  const scene = JSON.parse(await fs.readFile(path.join(f.root, f.scenePath), 'utf8'));
  async function create(objectId, file, value, command = 'object.create') {
    const view = await query({ command: 'world.inspect' });
    await f.execute({ command, mode: 'apply', worldId: view.worldId, baseRevision: view.revision,
      objectId, documentType: 'scene', sourcePath: file, content: JSON.stringify(value), actorRef: { kind: 'tool', id: 'menu-fixture' } });
  }
  for (const [target, number] of [[targetA, 1], [targetB, 2]]) await create(target, `documents/scenes/menu-${number}/twin.json`, { ...scene, title: 'Twin / 同名' }, 'scene.create');
  await create(inputId, 'documents/input/menu.json', { format: 'viento-input-map', schemaVersion: 1, actions: [{ name: 'start', keys: ['Enter'] }] });
  await create(assemblyId, 'documents/projects/menu.json', { format: 'viento-project-assembly', schemaVersion: 2,
    title: 'Collection / 收集', entrySceneId: sceneId, sceneIds: [sceneId, targetA, targetB], inputMapId: inputId });
  const creation = createSceneBehaviorCreationService(f.root), references = createSceneBehaviorReferenceDirectoryService({ PROJECT_ROOT: f.root });
  const view = await query({ command: 'world.inspect' }), reads = { creation: 0, references: 0 }, calls = [];
  const service = createLeselangService({
    queryWorld: payload => options.query ? options.query(payload, query) : query(payload),
    executeWorldCommand: request => { calls.push(request); assert.fail('Menu reads and pure edits cannot dispatch a World proposal.'); },
    inspectBehaviorCreation: async payload => { reads.creation++; return creation.inspect(payload); },
    inspectBehaviorReferences: options.noReferences ? undefined : async payload => {
      reads.references++; const raw = await references.inspect(payload);
      return options.references ? options.references(structuredClone(raw), payload) : raw;
    },
    canPropose: () => false,
    runtime: createNodeLeselangRuntime({ resolveTool: async () => ({ available: true, executable: worker, protocolVersion: 4 }) }),
  });
  t.after(() => service.dispose());
  const request = (operation, parameters) => {
    const inputs = Object.fromEntries(Object.entries(parameters).filter(([key]) => !['offset'].includes(key)));
    let program = source(operation, parameters);
    if (Object.hasOwn(parameters, 'offset')) program = program.replace('offset: integer, ', '').replace(', offset: integer', '').replace('offset: offset', 'offset: ' + parameters.offset);
    return { source: program, arguments: inputs, expectedWorldId: view.worldId, expectedRevision: view.revision, allowProposals: false };
  };
  const run = async (operation, parameters) => {
    const result = await service.run(request(operation, parameters));
    assert.equal(result.status, 'verified'); assert.deepEqual(result.proposals, []); return result.report.result.value;
  };
  const selected = { scene_object_id: sceneId, assembly_object_id: assemblyId };
  return { ...f, service, view, query, reads, calls, request, run, selected, creation, references };
}

const diagnostic = code => error => error.errorCode === 'leselang_execution_failed' && error.payload.diagnostics[0].code === code;

test('menu operations declare four bounded reads and two pure calls with no new proposal grant', () => {
  assert.equal(LESELANG_OPERATIONS.length, 22);
  for (const name of Object.values(names)) assert.equal(LESELANG_OPERATIONS.find(row => row.name === name).capability, 'studio.world.read');
});

test('native menu directory names distinguish identical member labels and summaries omit the complete assembly lists', native, async t => {
  const f = await fixture(t), before = await fingerprint(f.root), scene = { scene_object_id: sceneId };
  assert.deepEqual(await f.run(names.assemblies, { ...scene, offset: '0' }), [assemblyId]);
  assert.deepEqual(await f.run(names.assemblies, { ...scene, offset: '18446744073709551615' }), []);
  const assembly = JSON.parse(await f.run(names.assembly, f.selected));
  assert.equal(assembly.objectId, assemblyId); assert.equal(assembly.name, 'Collection / 收集'); assert.equal(assembly.memberCount, 3);
  assert.equal(assembly.baseRevision, f.view.revision); assert.equal(assembly.scene.objectId, sceneId);
  assert.equal(assembly.members, undefined); assert.equal(assembly.actions, undefined); assert.equal(assembly.inputMap, undefined);
  assert.deepEqual(await f.run(names.members, { ...f.selected, offset: '0' }), [sceneId, targetA, targetB]);
  const members = [];
  for (const member_scene_id of [targetA, targetB]) members.push(JSON.parse(await f.run(names.member, { ...f.selected, member_scene_id })));
  assert.equal(members[0].name, members[1].name); assert.equal(members[0].name, 'twin');
  assert.notEqual(members[0].objectId, members[1].objectId); assert.notEqual(members[0].sourcePath, members[1].sourcePath);
  assert.equal(members[1].assembly.objectId, assemblyId); assert.equal(members[1].assembly.members, undefined);
  await assert.rejects(f.run(names.member, { ...f.selected, member_scene_id: id(999) }), diagnostic('leselang_directory_entry_missing'));
  assert.deepEqual(f.calls, []); assert.deepEqual(await fingerprint(f.root), before);
});

test('native menu target and append return the shared exact parameter fragment with no proposals, opt-in or author writes', native, async t => {
  const f = await fixture(t), before = await fingerprint(f.root), parameters = fragment();
  const creation = await f.creation.inspect({ sceneObjectId: sceneId });
  const origin = { worldId: creation.worldId, baseRevision: creation.baseRevision,
    scene: Object.fromEntries(['objectId', 'objectRevision', 'sourcePath', 'sourceRevision'].map(key => [key, creation.scene[key]])) };
  const catalog = captureSceneBehaviorCreateReferences(origin, await f.references.inspect({ sceneObjectId: sceneId, assemblyObjectId: assemblyId }));
  const expected = proposeSceneBehaviorCreateMenuTarget({ content: parameters, catalog, origin, itemId: 'go', targetSceneId: targetB });
  const result = await f.run(names.target, { ...f.selected, parameters, item_id: 'go', target_scene_id: targetB });
  assert.equal(result, expected.content); assert.ok(result.startsWith('\uFEFF{\r\n')); assert.ok(result.includes('"probe":1e2,"zero":-0'));
  assert.ok(JSON.parse(result.replace(/^\uFEFF/, '')).items_json.includes('"n":1.0'));
  assert.equal(await f.run(names.target, { ...f.selected, parameters, item_id: 'go', target_scene_id: targetA }), parameters);
  const addition = { ...f.selected, parameters: result, item_id: 'retry', label: '再試行 😀', command: 'retry', target_scene_id: targetA };
  const appended = await f.run(names.append, addition);
  assert.equal(appended, proposeSceneBehaviorCreateMenuAppend({ content: result, catalog, origin, id: 'retry', label: addition.label, command: 'retry', targetSceneId: targetA }).content);
  assert.deepEqual(JSON.parse(JSON.parse(appended.replace(/^\uFEFF/, '')).items_json).map(row => row.id), ['go', 'retry']);
  assert.deepEqual(f.calls, []); assert.deepEqual(await fingerprint(f.root), before);
});

test('native menu references are cached once per scene/assembly inside one saved-world run', native, async t => {
  const f = await fixture(t), request = f.request(names.members, { ...f.selected, offset: '0' });
  request.source = 'fn main(scene_object_id: string, assembly_object_id: string) = bind(first: '
    + 'studio.behavior.creation.menu.assembly.summary(scene_object_id: scene_object_id, assembly_object_id: assembly_object_id), body: '
    + 'studio.behavior.creation.menu.members.page(scene_object_id: scene_object_id, assembly_object_id: assembly_object_id, offset: 0))';
  const result = await f.service.run(request);
  assert.equal(result.report.effects, 2); assert.equal(f.reads.creation, 1); assert.equal(f.reads.references, 1);
  assert.deepEqual(result.proposals, []); assert.deepEqual(f.calls, []);
});

test('native menu directory refuses stale world, scene, member, assembly and input provenance and rejects final-world changes', native, async t => {
  const changes = [r => { r.revision = 'sha256:' + 'f'.repeat(64); },
    r => { r.scene.sourceRevision = 'sha256:' + 'f'.repeat(64); },
    r => { r.selectedAssembly.members[1].sourceRevision = 'sha256:' + 'f'.repeat(64); },
    r => { r.selectedAssembly.sourceRevision = r.assemblies[0].sourceRevision = 'sha256:' + 'f'.repeat(64); },
    r => { r.selectedAssembly.inputMap.sourceRevision = 'sha256:' + 'f'.repeat(64); }];
  for (const mutate of changes) {
    const f = await fixture(t, { references: raw => { mutate(raw); return raw; } }), before = await fingerprint(f.root);
    await assert.rejects(f.run(names.members, { ...f.selected, offset: '0' }), diagnostic('leselang_world_changed'));
    assert.deepEqual(f.calls, []); assert.deepEqual(await fingerprint(f.root), before);
  }
  let reads = 0;
  const final = await fixture(t, { query: async (payload, query) => {
    const result = await query(payload); return ++reads === 2 ? { ...result, revision: 'sha256:' + 'f'.repeat(64) } : result;
  } });
  await assert.rejects(final.run(names.members, { ...final.selected, offset: '0' }), error => error.errorCode === 'leselang_world_changed');
  assert.deepEqual(final.calls, []);
});

test('native menu readiness requires reference and creation ports independently of animation and proposal permissions', native, async t => {
  const f = await fixture(t, { noReferences: true }), catalog = await f.service.catalog();
  for (const name of Object.values(names)) assert.deepEqual(catalog.control.operations.find(row => row.name === name).unavailableReasons, ['behavior_references_unavailable']);
  await assert.rejects(f.run(names.members, { ...f.selected, offset: '0' }), diagnostic('leselang_domain_unavailable'));
  assert.equal(f.reads.references, 0); assert.deepEqual(f.calls, []);
  const ready = await fixture(t), readyCatalog = await ready.service.catalog();
  for (const name of Object.values(names)) assert.equal(readyCatalog.control.operations.find(row => row.name === name).available, true);
  assert.equal(readyCatalog.canPropose, false);
  assert.equal(readyCatalog.control.operations.find(row => row.name === 'studio.behavior.creation.animation.fill').available, false);
});

test('native menu cancellation during saved directory inspection publishes no result and writes no author data', native, async t => {
  let entered, release;
  const started = new Promise(resolve => { entered = resolve; }), pending = new Promise(resolve => { release = resolve; });
  const f = await fixture(t, { references: async raw => { entered(); await pending; return raw; } });
  const before = await fingerprint(f.root), controller = new AbortController();
  const run = f.service.run(f.request(names.members, { ...f.selected, offset: '0' }), { signal: controller.signal });
  await started; controller.abort(); release();
  await assert.rejects(run, error => error.errorCode === 'leselang_cancelled');
  assert.deepEqual(f.calls, []); assert.deepEqual(await fingerprint(f.root), before);
});

test('native menu pure operations reject self/foreign targets, paused mode and complete-output overflow', native, async t => {
  const f = await fixture(t), before = await fingerprint(f.root), parameters = fragment();
  for (const target_scene_id of [sceneId, id(999)]) await assert.rejects(f.run(names.target, {
    ...f.selected, parameters, item_id: 'go', target_scene_id }), error => error.errorCode === 'leselang_execution_failed');
  const paused = JSON.stringify({ display_mode: 'paused', items_json: '[{"id":"resume","label":"Resume","command":"resume"}]' });
  await assert.rejects(f.run(names.append, { ...f.selected, parameters: paused, item_id: 'next', label: 'Next', command: 'scene', target_scene_id: targetB }), error => error.errorCode === 'leselang_execution_failed');
  const base = JSON.stringify({ display_mode: 'scene', items_json: '[{"id":"finish","label":"Exit","command":"finish"}]', padding: '' });
  const large = base.replace('"padding":""', '"padding":"' + 'x'.repeat(4090 - Buffer.byteLength(base)) + '"');
  assert.equal(Buffer.byteLength(large), 4090);
  await assert.rejects(f.run(names.append, { ...f.selected, parameters: large, item_id: 'next', label: 'Next', command: 'scene', target_scene_id: targetB }), diagnostic('leselang_scalar_limit'));
  assert.deepEqual(f.calls, []); assert.deepEqual(await fingerprint(f.root), before);
});

test('native CLI injects the saved references port and performs a pure menu edit with no proposal opt-in', native, async t => {
  const f = await fixture(t), parameters = { ...f.selected, parameters: fragment(), item_id: 'go', target_scene_id: targetB };
  const file = path.join(f.root, 'menu.lese'); await fs.writeFile(file, source(names.target, parameters));
  const before = await fingerprint(f.root), args = [new URL('../leselang.mjs', import.meta.url).pathname, '--root', f.root, '--source', file];
  for (const [key, value] of Object.entries(parameters)) args.push('--arg', key + '=' + value);
  const result = await promisify(execFile)(process.execPath, args, { env: { ...process.env, VIENTO_LESELANG_WORKER: worker } });
  const run = JSON.parse(result.stdout); assert.equal(run.status, 'verified'); assert.deepEqual(run.proposals, []);
  assert.equal(JSON.parse(JSON.parse(run.report.result.value.replace(/^\uFEFF/, '')).items_json)[0].targetSceneId, targetB);
  assert.deepEqual(await fingerprint(f.root), before);
});
