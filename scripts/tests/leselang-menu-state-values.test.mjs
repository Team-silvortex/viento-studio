// The real Rust VM uses the same pure, source-preserving menu state-values
// domain as author controls. No new publication command or runtime is involved.
import '../adapters/node-studio-core.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { createWorldQueryService } from '../adapters/node-world-projection.mjs';
import { createLeselangService } from '../lib/leselang-service.mjs';
import { createNodeLeselangRuntime } from '../lib/leselang-runtime.mjs';
import { createNodeOperationHost } from '../vendor/leselang/node/index.js';
import { createSceneBehaviorCreationService } from '../lib/scene-behavior-creation-service.mjs';
import { createSceneBehaviorReferenceDirectoryService } from '../lib/scene-behavior-reference-directory-service.mjs';
import { behaviorFixture, fingerprint, sceneId } from './helpers/world-behavior-create-fixture.mjs';
import { captureSceneBehaviorCreateReferences } from '../../engine/scene-behavior-create-references.mjs';
import { proposeSceneBehaviorCreateMenuValues } from '../../engine/scene-behavior-create-menu.mjs';
import { LESELANG_OPERATIONS, LESELANG_TASK_OPERATIONS, LESELANG_MENU_OPERATIONS, captureLeselangRun } from '../../engine/leselang-control.mjs';
import { describeLeselangControl, describeLeselangMenuControl } from '../../engine/leselang-control-manifest.mjs';

const worker = process.env.VIENTO_LESELANG_TEST_WORKER;
const available = typeof worker === 'string' && path.isAbsolute(worker)
  && await fs.access(worker, fs.constants.X_OK).then(() => true, () => false);
const native = { skip: !available ? 'Set VIENTO_LESELANG_TEST_WORKER to exercise the actual Rust compiler and VM.' : false };
const name = 'studio.behavior.creation.menu.set_values';
const targetId = '00000000-0000-4000-8000-000000000071', assemblyId = '00000000-0000-4000-8000-000000000080';
const revision = `sha256:${'f'.repeat(64)}`;
const hash = value => createHash('sha256').update(value).digest('hex');
const gate = () => { let resolve; return { promise: new Promise(done => { resolve = done; }), resolve }; };
const diagnostic = code => error => error.errorCode === code || error.payload?.diagnostics?.some(item => item.code === code);
const fragment = () => '\uFEFF{\r\n "title":"Menu 😀", "display_mode":"scene", "probe":1e2,"zero":-0,\r\n "items_json" : '
  + JSON.stringify('[\r\n {"id":"retry","label":"再試行","command":"retry","targetSceneId":"' + targetId
    + '","values":{"n":1.0,"zero":-0,"text":"\\u754c"}},\r\n {"id":"restart","label":"Start over","command":"restart"},\r\n {"id":"finish","label":"Exit","command":"finish"}\r\n]')
  + ', "note":"\\u754c"\r\n}\r\n';
const decode = text => JSON.parse(text.replace(/^\uFEFF/, ''));
const items = text => JSON.parse(decode(text).items_json);
const program = 'fn main(scene_object_id: string, assembly_object_id: string, parameters: string, item_id: string, values_json: string) = '
  + name + '(scene_object_id: scene_object_id, assembly_object_id: assembly_object_id, parameters: parameters, item_id: item_id, values_json: values_json)';
async function fixture(t, options = {}) {
  const f = await behaviorFixture(t), query = createWorldQueryService(f.root);
  const scene = JSON.parse(await fs.readFile(path.join(f.root, f.scenePath), 'utf8'));
  async function create(objectId, sourcePath, value, command = 'object.create') {
    const view = await query({ command: 'world.inspect' });
    await f.execute({ command, mode: 'apply', worldId: view.worldId, baseRevision: view.revision,
      objectId, documentType: 'scene', sourcePath, content: JSON.stringify(value), actorRef: { kind: 'tool', id: 'menu-state-fixture' } });
  }
  await create(targetId, 'documents/scenes/menu-state-target.json', { ...scene, title: 'Play' }, 'scene.create');
  await create(assemblyId, 'documents/projects/menu-state.json', { format: 'viento-project-assembly', schemaVersion: 1,
    title: 'Menu state values', entrySceneId: sceneId, sceneIds: [sceneId, targetId] });
  const creation = createSceneBehaviorCreationService(f.root), references = createSceneBehaviorReferenceDirectoryService({ PROJECT_ROOT: f.root });
  const view = await query({ command: 'world.inspect' }), reads = { world: 0, creation: 0, references: 0 }, calls = [], grants = [];
  const service = createLeselangService({
    queryWorld: async payload => { reads.world++; const value = await query(payload); return options.query ? options.query(value, reads.world) : value; },
    executeWorldCommand: request => { calls.push(request); assert.fail('Pure menu values cannot dispatch an author command.'); },
    inspectBehaviorCreation: options.noCreation ? undefined : async payload => { reads.creation++; return creation.inspect(payload); },
    inspectBehaviorReferences: options.noReferences ? undefined : async payload => {
      reads.references++; const raw = await references.inspect(payload); return options.references ? options.references(structuredClone(raw)) : raw;
    },
    canPropose: () => false,
    runtime: createNodeLeselangRuntime({ resolveTool: async () => ({ available: true, executable: worker, protocolVersion: 4 }),
      createHost: host => createNodeOperationHost({ ...host, grants: () => {
        const list = options.grants === undefined ? host.grants() : options.grants; grants.push(list); return list;
      } }) }),
  });
  t.after(() => service.dispose());
  const request = (parameters = fragment(), item_id = 'retry', values_json = '{"health":3}') => ({ source: program,
    arguments: { scene_object_id: sceneId, assembly_object_id: assemblyId, parameters, item_id, values_json },
    expectedWorldId: view.worldId, expectedRevision: view.revision, allowProposals: false });
  const run = async (...args) => { const value = await service.run(request(...args));
    assert.equal(value.status, 'verified'); assert.deepEqual(value.proposals, []); return value.report.result.value; };
  const domain = async (parameters, itemId, valuesJson) => {
    const created = await creation.inspect({ sceneObjectId: sceneId });
    const origin = { worldId: created.worldId, baseRevision: created.baseRevision,
      scene: Object.fromEntries(['objectId', 'objectRevision', 'sourcePath', 'sourceRevision'].map(key => [key, created.scene[key]])) };
    const catalog = captureSceneBehaviorCreateReferences(origin, await references.inspect({ sceneObjectId: sceneId, assemblyObjectId: assemblyId }));
    return proposeSceneBehaviorCreateMenuValues({ content: parameters, catalog, origin, itemId, valuesJson }).content;
  };
  return { ...f, service, view, reads, calls, grants, request, run, domain };
}

test('one pure menu values operation appends without changing the 26 saved-World or three task signatures', () => {
  assert.equal(LESELANG_OPERATIONS.length, 32);
  assert.equal(hash(JSON.stringify(LESELANG_OPERATIONS.slice(0, 26))), '1d17ba56d8d91648db2ece4e0f9fef59c5b8b9d5e49694c8e081837281014486');
  assert.equal(hash(JSON.stringify(LESELANG_TASK_OPERATIONS.slice(0, 3))), 'f287f90fc8b14aa224630a2a8d99bdf22da4b2667da7cdc42a19b8ed42f3c0db');
  assert.deepEqual(LESELANG_OPERATIONS[26], { name,
    parameters: { scene_object_id: 'string', assembly_object_id: 'string', parameters: 'string', item_id: 'string', values_json: 'string' },
    result: 'string', capability: 'studio.world.read' });
  const ready = { runtimeAvailable: true, behaviorCreationAvailable: true, behaviorReferencesAvailable: true, canPropose: false };
  const manifest = describeLeselangControl(ready), op = manifest.operations.find(row => row.name === name);
  assert.deepEqual(op, { name, effect: 'pure', available: true, unavailableReasons: [] });
  assert.deepEqual(manifest.operations.filter(row => row.command).map(row => row.command), ['property.set', 'behavior.create', 'physics2d.create']);
});

test('real Rust VM edits retry and restart using the exact shared domain with World read only and no author writes', native, async t => {
  const f = await fixture(t), before = await fingerprint(f.root), parameters = fragment();
  const values = ' \r\n {"score":0,"health":3,"key_found":false,"label":"再試行 😀","tiny":1e-10} \r\n';
  const updated = await f.run(parameters, 'retry', values);
  assert.equal(updated, await f.domain(parameters, 'retry', values));
  assert.deepEqual(items(updated)[0].values, JSON.parse(values));
  assert.ok(updated.startsWith('\uFEFF{\r\n')); assert.ok(updated.includes('"probe":1e2,"zero":-0'));
  assert.ok(updated.endsWith(', "note":"\\u754c"\r\n}\r\n'));
  assert.ok(decode(updated).items_json.includes('{"id":"restart","label":"Start over","command":"restart"}'));
  const restarted = await f.run(updated, 'restart', '{"score":0,"health":5}');
  assert.equal(restarted, await f.domain(updated, 'restart', '{"score":0,"health":5}'));
  assert.deepEqual(items(restarted)[1].values, { score: 0, health: 5 });
  assert.deepEqual(items(restarted)[0], items(updated)[0]);
  assert.ok(f.grants.length > 0); assert.ok(f.grants.every(row => row.length === 1 && row[0] === 'studio.world.read'));
  assert.deepEqual(f.calls, []); assert.deepEqual(await fingerprint(f.root), before);
});

test('real Rust VM semantic no-ops retain all lexical author bytes and empty values reset no unspecified keys', native, async t => {
  const f = await fixture(t), before = await fingerprint(f.root), parameters = fragment();
  assert.equal(await f.run(parameters, 'retry', '{"text":"界","zero":0,"n":1e0}'), parameters);
  assert.equal(await f.run(parameters, 'restart', '{}'), parameters);
  const cleared = await f.run(parameters, 'retry', '{}');
  assert.deepEqual(items(cleared)[0].values, {}); assert.equal(items(cleared)[1].values, undefined);
  assert.deepEqual(items(cleared)[2], items(parameters)[2]);
  assert.deepEqual(f.calls, []); assert.deepEqual(await fingerprint(f.root), before);
});

test('real Rust VM coalesces menu reads only inside one run and still performs a fresh final World read', native, async t => {
  const f = await fixture(t), request = f.request();
  request.source = program.replace('= ' + name, '= bind(first: studio.behavior.creation.menu.assembly.summary(scene_object_id: scene_object_id, assembly_object_id: assembly_object_id), body: ' + name) + ')';
  const result = await f.service.run(request); assert.equal(result.status, 'verified'); assert.equal(result.report.effects, 2);
  assert.equal(f.reads.creation, 1); assert.equal(f.reads.references, 1); assert.equal(f.reads.world, 2);
  await f.run(); assert.equal(f.reads.creation, 2); assert.equal(f.reads.references, 2); assert.equal(f.reads.world, 4);
  assert.deepEqual(f.calls, []);
});

test('real Rust VM rejects malformed values, invalid siblings and unsupported items without publishing', native, async t => {
  const f = await fixture(t), before = await fingerprint(f.root), parameters = fragment();
  const invalid = ['null', '[]', 'true', '{"health":null}', '{"nested":{"health":3}}', '{"array":[1]}',
    '{"constructor":1}', '{"bad key":1}', '{"health":1e309}', '{"health":1000000001}',
    '{"label":"\\uD800"}', '{"label":"\\u0001"}', '{"health":1,"healt\\u0068":2}',
    '{"health":3} trailing', Object.fromEntries(Array.from({ length: 17 }, (_, i) => [`key${i}`, i]))];
  for (const raw of invalid) await assert.rejects(f.run(parameters, 'retry', typeof raw === 'string' ? raw : JSON.stringify(raw)), diagnostic('leselang_execution_failed'));
  for (const itemId of ['finish', 'missing']) await assert.rejects(f.run(parameters, itemId, '{"health":3}'), diagnostic('leselang_execution_failed'));
  const paused = JSON.stringify({ display_mode: 'paused', items_json: '[{"id":"resume","label":"Resume","command":"resume"}]' });
  await assert.rejects(f.run(paused, 'resume', '{}'), diagnostic('leselang_execution_failed'));
  const invalidSibling = parameters.replace('command\\":\\"finish', 'command\\":\\"unknown');
  assert.notEqual(invalidSibling, parameters);
  await assert.rejects(f.run(invalidSibling), diagnostic('leselang_execution_failed'));
  assert.deepEqual(f.calls, []); assert.deepEqual(await fingerprint(f.root), before);
});

test('real Rust VM rejects complete outer scalar overflow without truncating a valid values edit', native, async t => {
  const f = await fixture(t), before = await fingerprint(f.root);
  const base = JSON.stringify({ display_mode: 'scene', items_json: JSON.stringify([{ id: 'retry', label: 'Retry', command: 'retry', targetSceneId: targetId, values: {} }]), padding: '' });
  const parameters = base.replace('"padding":""', '"padding":"' + 'x'.repeat(4090 - Buffer.byteLength(base)) + '"');
  assert.equal(Buffer.byteLength(parameters), 4090);
  await assert.rejects(f.run(parameters, 'retry', '{"health":100}'), diagnostic('leselang_scalar_limit'));
  await assert.rejects(f.run(fragment(), 'retry', 'x'.repeat(4097)), diagnostic('leselang_request_invalid'));
  assert.deepEqual(f.calls, []); assert.deepEqual(await fingerprint(f.root), before);
});

test('real Rust VM requires the read grant and both saved domains independently of proposal permissions', native, async t => {
  const denied = await fixture(t, { grants: [] });
  await assert.rejects(denied.run(), diagnostic('leselang_execution_failed'));
  assert.equal(denied.reads.creation, 0); assert.equal(denied.reads.references, 0); assert.deepEqual(denied.calls, []);
  for (const [flag, reason] of [['noCreation', 'behavior_creation_unavailable'], ['noReferences', 'behavior_references_unavailable']]) {
    const f = await fixture(t, { [flag]: true }), catalog = await f.service.catalog();
    assert.deepEqual(catalog.control.operations.find(row => row.name === name).unavailableReasons, [reason]);
    await assert.rejects(f.run(), diagnostic('leselang_domain_unavailable')); assert.deepEqual(f.calls, []);
  }
});

test('real Rust VM rejects stale entry and post-callback World revisions rather than returning a stale edit', native, async t => {
  const f = await fixture(t), stale = f.request(); stale.expectedRevision = revision;
  await assert.rejects(f.service.run(stale), diagnostic('leselang_world_changed'));
  assert.equal(f.reads.creation, 0); assert.equal(f.reads.references, 0); assert.deepEqual(f.calls, []);
  const changed = await fixture(t, { query: (value, count) => count === 2 ? { ...value, revision } : value });
  await assert.rejects(changed.run(), diagnostic('leselang_world_changed'));
  assert.equal(changed.reads.creation, 1); assert.equal(changed.reads.references, 1); assert.deepEqual(changed.calls, []);
});

test('real Rust VM rejects forged saved-reference provenance and nested accessors without executing getters', native, async t => {
  const mutations = [r => { r.revision = revision; }, r => { r.scene.sourceRevision = revision; },
    r => { r.selectedAssembly.members[1].sourceRevision = revision; },
    r => { r.selectedAssembly.sourceRevision = r.assemblies[0].sourceRevision = revision; }];
  for (const mutate of mutations) {
    const f = await fixture(t, { references: raw => { mutate(raw); return raw; } }), before = await fingerprint(f.root);
    await assert.rejects(f.run(), diagnostic('leselang_world_changed'));
    assert.deepEqual(f.calls, []); assert.deepEqual(await fingerprint(f.root), before);
  }
  let invoked = 0;
  const f = await fixture(t, { references: raw => {
    Object.defineProperty(raw.selectedAssembly.members[1], 'sourceRevision', { enumerable: true, get() { invoked++; return revision; } }); return raw;
  } });
  await assert.rejects(f.run(), diagnostic('leselang_execution_failed'));
  assert.equal(invoked, 0); assert.deepEqual(f.calls, []);
});

test('real Rust VM cancellation retires a held reference read without returning parameters or writing', { ...native, timeout: 15000 }, async t => {
  const entered = gate(), release = gate(); t.after(() => release.resolve());
  const f = await fixture(t, { references: async raw => { entered.resolve(); await release.promise; return raw; } });
  const before = await fingerprint(f.root), controller = new AbortController();
  const run = f.service.run(f.request(), { signal: controller.signal }), rejection = assert.rejects(run, diagnostic('leselang_cancelled'));
  await entered.promise; controller.abort(); await rejection;
  const count = f.reads.world; release.resolve(); await delay(20);
  assert.equal(f.reads.world, count); assert.deepEqual(f.calls, []); assert.deepEqual(await fingerprint(f.root), before);
});

test('real Rust CLI exposes the new pure operation through existing ports without opting into proposals', native, async t => {
  const f = await fixture(t), request = f.request(fragment(), 'restart', '{"score":0,"health":3}');
  const file = path.join(f.root, 'menu-state-values.lese'); await fs.writeFile(file, request.source);
  const before = await fingerprint(f.root), args = [new URL('../leselang.mjs', import.meta.url).pathname, '--root', f.root, '--source', file];
  for (const [key, value] of Object.entries(request.arguments)) args.push('--arg', key + '=' + value);
  const result = await promisify(execFile)(process.execPath, args, { env: { ...process.env, VIENTO_LESELANG_WORKER: worker } });
  const run = JSON.parse(result.stdout); assert.equal(run.status, 'verified'); assert.deepEqual(run.proposals, []);
  assert.deepEqual(items(run.report.result.value)[1].values, { score: 0, health: 3 });
  assert.deepEqual(await fingerprint(f.root), before);
});

const scope = 'menu-edit';
const actor = { instanceId: '00000000-0000-4000-8000-000000000088', name: 'Hero',
  courseBindingId: '00000000-0000-4000-8000-000000000089', healthKey: 'player.hp', maxHealth: 7 };
const revive = 'course.' + actor.courseBindingId + '.revive';
const recovery = [actor, ...Array.from({ length: 30 }, (_, i) => ({
  instanceId: '00000000-0000-4000-8000-' + String(i + 100).padStart(12, '0'), name: 'Companion ' + i,
  courseBindingId: null, healthKey: 'hp' + i, maxHealth: 2,
}))];
function withRecovery(raw) {
  raw.selectedAssembly.members.find(row => row.objectId === targetId).recovery = recovery;
  return raw;
}
function menuRequest(view, operation, { offset, ...args }) {
  const inputs = { scene_object_id: sceneId, assembly_object_id: assemblyId, ...args };
  const signature = Object.keys(inputs).map(key => key + ': string').join(', ');
  const params = Object.keys(inputs).map(key => key + ': ' + key);
  if (offset !== undefined) params.push('offset: ' + offset);
  const source = 'fn main(' + signature + ') = studio.behavior.creation.menu.' + operation + '(' + params.join(', ') + ')';
  return { scope, source, arguments: inputs, expectedWorldId: view.worldId, expectedRevision: view.revision };
}
const recover = (parameters = fragment(), mode = 'both') => ({ parameters, item_id: 'retry', instance_id: actor.instanceId, mode });
const move = (parameters = fragment(), direction = 'down') => ({ parameters, item_id: 'retry', direction });

test('menu-edit keeps the 32-op World catalog stable, separates saved checkpoints from creation and admits no proposal opt-in', () => {
  assert.equal(LESELANG_OPERATIONS.length, 32);
  assert.equal(LESELANG_MENU_OPERATIONS.length, 9);
  const manifest = describeLeselangMenuControl();
  assert.deepEqual(manifest.operations.map(row => row.effect), ['read', 'read', 'pure', 'pure', 'pure', 'pure', 'pure', 'pure', 'read']);
  assert.deepEqual(manifest.operations.at(-1), { name: 'studio.behavior.checkpoint.plan', effect: 'read', available: false,
    unavailableReasons: ['runtime_unavailable', 'behavior_references_unavailable'] });
  assert.deepEqual(describeLeselangMenuControl({ runtimeAvailable: true, behaviorReferencesAvailable: true }).operations
    .map(row => row.available), [false, false, false, false, true, true, true, true, true]);
  for (const row of manifest.operations.slice(0, 4)) assert.deepEqual(row.unavailableReasons,
    ['runtime_unavailable', 'behavior_creation_unavailable', 'behavior_references_unavailable']);
  assert.deepEqual(manifest.proposals, { requestOptIn: false, maxPerRun: 0, programApply: false });
  const request = menuRequest({ worldId: 'test', revision }, 'move', move());
  assert.equal(captureLeselangRun(request).scope, scope);
  for (const allowProposals of [true, false]) assert.throws(() => captureLeselangRun({ ...request, allowProposals }), diagnostic('leselang_request_invalid'));
});

test('real Rust VM discovers a large recovery directory separately, merges selected fields and moves complete buttons', native, async t => {
  const f = await fixture(t, { references: withRecovery }), before = await fingerprint(f.root);
  const info = await f.service.catalog({ scope });
  assert.equal(info.scope, scope); assert.equal(info.canPropose, false);
  assert.deepEqual(info.operations, LESELANG_MENU_OPERATIONS);
  assert.ok(info.control.operations.every(row => row.available));
  const run = async (operation, args) => {
    const response = await f.service.run(menuRequest(f.view, operation, args));
    assert.equal(response.scope, scope); assert.equal(response.status, 'verified'); assert.deepEqual(response.proposals, []);
    return response.report.result.value;
  };
  const { scope: ignored, ...memberRequest } = menuRequest(f.view, 'member.summary', { member_scene_id: targetId });
  const summary = JSON.parse((await f.service.run(memberRequest)).report.result.value);
  assert.equal(summary.objectId, targetId); assert.equal(Object.hasOwn(summary, 'recovery'), false);
  assert.deepEqual(await run('recovery.page', { member_scene_id: sceneId, offset: 0 }), []);
  assert.deepEqual(await run('recovery.page', { member_scene_id: targetId, offset: 0 }), recovery.map(row => row.instanceId));
  assert.deepEqual(JSON.parse(await run('recovery.summary', { member_scene_id: targetId, instance_id: actor.instanceId })), actor);
  const expected = items(fragment())[0].values;
  const hp = await run('recover', recover(fragment(), 'health'));
  assert.deepEqual(items(hp)[0].values, { ...expected, 'player.hp': 7 });
  const all = await run('recover', recover(hp, 'checkpoint'));
  assert.deepEqual(items(all)[0].values, { ...expected, 'player.hp': 7, [revive]: true });
  assert.equal(await run('recover', recover(all)), all);
  const moved = await run('move', move(all));
  assert.deepEqual(items(moved), [items(all)[1], items(all)[0], items(all)[2]]);
  assert.equal(await run('move', move(moved, 'up')), all);
  assert.ok(f.grants.length && f.grants.every(row => row.length === 1 && row[0] === 'studio.world.read'));
  assert.deepEqual(f.calls, []); assert.deepEqual(await fingerprint(f.root), before);
});

test('real Rust VM rejects foreign actors, unavailable modes, overflow, invalid moves and stale or ungranted menu-edit runs', native, async t => {
  const f = await fixture(t, { references: withRecovery });
  for (const args of [{ ...recover(), item_id: 'restart' }, { ...recover(), instance_id: recovery[1].instanceId }, recover(fragment(), 'none')]) {
    await assert.rejects(f.service.run(menuRequest(f.view, 'recover', args)), diagnostic('leselang_execution_failed'));
  }
  const full = fragment() + ' '.repeat(4096 - Buffer.byteLength(fragment()));
  await assert.rejects(f.service.run(menuRequest(f.view, 'recover', recover(full))), diagnostic('leselang_scalar_limit'));
  await assert.rejects(f.service.run(menuRequest(f.view, 'move', move(fragment(), 'left'))), diagnostic('leselang_execution_failed'));
  await assert.rejects(f.service.run(menuRequest(f.view, 'member.summary', { member_scene_id: targetId })), diagnostic('leselang_execution_failed'));
  const denied = await fixture(t, { grants: [] });
  await assert.rejects(denied.service.run(menuRequest(denied.view, 'move', move())), diagnostic('leselang_execution_failed'));
  assert.equal(denied.reads.references, 0);
  const stale = await fixture(t, { query: (value, count) => count === 2 ? { ...value, revision } : value });
  await assert.rejects(stale.service.run(menuRequest(stale.view, 'move', move())), diagnostic('leselang_world_changed'));
  assert.deepEqual(f.calls, []); assert.deepEqual(denied.calls, []); assert.deepEqual(stale.calls, []);
});

test('real Rust CLI moves a button in menu-edit only at the expected saved revision', native, async t => {
  const f = await fixture(t), request = menuRequest(f.view, 'move', move());
  const file = path.join(f.root, 'menu-move.lese'); await fs.writeFile(file, request.source);
  const before = await fingerprint(f.root);
  const args = [new URL('../leselang.mjs', import.meta.url).pathname, '--root', f.root, '--scope', scope, '--source', file];
  for (const [key, value] of Object.entries(request.arguments)) args.push('--arg', key + '=' + value);
  const run = (...extra) => promisify(execFile)(process.execPath, [...args, ...extra], { env: { ...process.env, VIENTO_LESELANG_WORKER: worker } });
  const result = JSON.parse((await run('--expected-revision', f.view.revision)).stdout);
  assert.equal(result.scope, scope); assert.deepEqual(result.proposals, []);
  assert.deepEqual(items(result.report.result.value).map(row => row.id), ['restart', 'retry', 'finish']);
  await assert.rejects(run('--allow-proposals'), /read-only/);
  await assert.rejects(run('--expected-revision', revision), /leselang_world_changed|changed/i);
  assert.deepEqual(await fingerprint(f.root), before);
});

const playerId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
function checkpointDirectory(raw) {
  const owner = raw.instances.find(row => row.instanceId === playerId);
  raw.selectedAssembly.members.find(row => row.objectId === sceneId).recovery = [
    { ...actor, instanceId: playerId, name: owner.name },
  ];
  return raw;
}
function checkpointRequest(f, instance_id = playerId) {
  return { scope, expectedWorldId: f.view.worldId, expectedRevision: f.view.revision,
    source: 'fn main(scene: string, assembly: string, player: string) = studio.behavior.checkpoint.plan('
      + 'scene_object_id: scene, assembly_object_id: assembly, instance_id: player)',
    arguments: { scene: sceneId, assembly: assemblyId, player: instance_id } };
}
test('real Rust VM plans a saved checkpoint without first-creation access or a player grant', native, async t => {
  const f = await fixture(t, { noCreation: true, references: checkpointDirectory }), before = await fingerprint(f.root);
  const info = await f.service.catalog({ scope });
  assert.deepEqual(info.control.operations.map(row => row.available), [false, false, false, false, true, true, true, true, true]);
  const result = await f.service.run(checkpointRequest(f)), plan = JSON.parse(result.report.result.value);
  assert.equal(result.status, 'verified'); assert.deepEqual(result.proposals, []);
  assert.equal(plan.worldId, f.view.worldId); assert.equal(plan.revision, f.view.revision);
  assert.equal(plan.profile.gameId, f.view.world.projectId); assert.equal(plan.profile.assemblyId, assemblyId);
  assert.equal(plan.instanceId, playerId); assert.deepEqual(plan.parameters, { course_binding_id: actor.courseBindingId });
  assert.deepEqual(plan.profile.keys, ['checkpoint', 'deaths'].map(s => 'course.' + actor.courseBindingId + '.' + s));
  assert.deepEqual(plan.inputs.map(row => row.status), ['missing', 'missing']);
  assert.equal(plan.inputsReady, false); assert.equal(f.reads.creation, 0); assert.equal(f.reads.references, 1);
  assert.ok(f.grants.length && f.grants.every(row => row.length === 1 && row[0] === 'studio.world.read'));
  await assert.rejects(f.service.run(checkpointRequest(f, actor.instanceId)), diagnostic('leselang_directory_entry_missing'));
  assert.deepEqual(f.calls, []); assert.deepEqual(await fingerprint(f.root), before);
});

test('real Rust VM checkpoint plans reject unavailable references, denied grants and stale inputs or completion', native, async t => {
  for (const [options, code, count] of [
    [{ noReferences: true }, 'leselang_domain_unavailable', 0],
    [{ grants: [] }, 'leselang_execution_failed', 0],
    [{ references: raw => { raw.selectedAssembly.members[1].sourceRevision = revision; return checkpointDirectory(raw); } }, 'leselang_world_changed', 1],
    [{ query: (v, n) => n === 2 ? { ...v, revision } : v }, 'leselang_world_changed', 1],
  ]) {
    const f = await fixture(t, { references: checkpointDirectory, ...options });
    const before = await fingerprint(f.root);
    await assert.rejects(f.service.run(checkpointRequest(f)), diagnostic(code));
    assert.equal(f.reads.creation, 0); assert.equal(f.reads.references, count);
    assert.deepEqual(f.calls, []); assert.deepEqual(await fingerprint(f.root), before);
  }
});

test('cancelling a real VM checkpoint read discards a late profile and preserves the saved World', { ...native, timeout: 15000 }, async t => {
  const entered = gate(), release = gate(); t.after(() => release.resolve());
  const f = await fixture(t, { references: async raw => { entered.resolve(); await release.promise; return checkpointDirectory(raw); } });
  const before = await fingerprint(f.root), controller = new AbortController();
  const run = f.service.run(checkpointRequest(f), { signal: controller.signal });
  const cancelled = assert.rejects(run, diagnostic('leselang_cancelled'));
  await entered.promise; controller.abort(); await cancelled;
  const reads = f.reads.world; release.resolve(); await delay(20);
  assert.equal(f.reads.world, reads); assert.equal(f.reads.creation, 0); assert.deepEqual(f.calls, []);
  assert.deepEqual(await fingerprint(f.root), before);
});


const pausedParameters = () => '\uFEFF{\r\n "title":"休憩 😴", "display_mode":"paused", "probe":1e2,"zero":-0,\r\n "items_json" : '
  + JSON.stringify('[ { "id":"finish", "label":"Exit", "command":"finish" } ]').replaceAll('\\"', '\\u0022')
  + ', "note":"\\u754c"\r\n}\r\n';
const buttonRequest = (view, operation, input) => {
  const request = menuRequest(view, operation, input);
  return { ...request, source: request.source.replace('studio.behavior.creation.menu.', 'studio.behavior.menu.') };
};
const newResume = (parameters = pausedParameters()) => ({ parameters, item_id: 'resume', label: 'Resume game', command: 'resume' });

test('real VM edits paused buttons in a supplied fragment even after creation closes, with no save permission', native, async t => {
  const f = await fixture(t, { noCreation: true }), before = await fingerprint(f.root);
  const run = async (name, args) => {
    const r = await f.service.run(buttonRequest(f.view, name, args));
    assert.equal(r.status, 'verified');
    assert.equal(r.report.effects, 1);
    assert.deepEqual(r.proposals, []);
    return r.report.result.value;
  };
  const original = pausedParameters();
  const same = await run('set_label', { parameters: original, item_id: 'finish', label: 'Exit' });
  assert.equal(same, original);
  const labelled = await run('set_label', { parameters: original, item_id: 'finish', label: '结束 🎮' });
  assert.equal(items(labelled)[0].label, '结束 🎮');
  assert.ok(labelled.includes('\\u0022command\\u0022'));
  const withResume = await run('append_action', newResume(labelled));
  const moved = await run('move', { parameters: withResume, item_id: 'resume', direction: 'up' });
  assert.deepEqual(items(moved), [{ id: 'resume', label: 'Resume game', command: 'resume' },
    { id: 'finish', label: '结束 🎮', command: 'finish' }]);
  const removed = await run('remove', { parameters: moved, item_id: 'resume' });
  assert.equal(removed, labelled);
  assert.equal(await run('set_label', { parameters: fragment(), item_id: 'retry', label: '再試行' }), fragment());
  assert.equal(f.reads.creation, 0);
  assert.ok(f.grants.length && f.grants.every(grant => grant.length === 1 && grant[0] === 'studio.world.read'));
  assert.deepEqual(f.calls, []);
  assert.deepEqual(await fingerprint(f.root), before);
});

test('menu buttons reject stale membership, revoked reads, wrong scope and stale completion without touching the author', native, async t => {
  for (const [options, code, count] of [
    [{ noReferences: true }, 'leselang_domain_unavailable', 0],
    [{ grants: [] }, 'leselang_execution_failed', 0],
    [{ references: raw => { raw.selectedAssembly.members[1].sourceRevision = revision; return raw; } }, 'leselang_world_changed', 1],
    [{ query: (v, n) => n === 2 ? { ...v, revision } : v }, 'leselang_world_changed', 1],
  ]) {
    const f = await fixture(t, options), before = await fingerprint(f.root);
    const request = buttonRequest(f.view, 'append_action', newResume());
    await assert.rejects(f.service.run(request), diagnostic(code));
    assert.equal(f.reads.creation, 0); assert.equal(f.reads.references, count);
    assert.deepEqual(f.calls, []); assert.deepEqual(await fingerprint(f.root), before);
  }
  const f = await fixture(t), before = await fingerprint(f.root);
  const { scope: ignored, ...withoutScope } = buttonRequest(f.view, 'append_action', newResume());
  await assert.rejects(f.service.run(withoutScope), diagnostic('leselang_execution_failed'));
  await assert.rejects(f.service.run(buttonRequest(f.view, 'append_action', { ...newResume(), command: 'scene' })));
  await assert.rejects(f.service.run(buttonRequest(f.view, 'remove', { parameters: pausedParameters(), item_id: 'finish' })));
  assert.deepEqual(f.calls, []); assert.deepEqual(await fingerprint(f.root), before);
});

test('a late menu button result after cancellation cannot replace the author fragment', { ...native, timeout: 15000 }, async t => {
  const entered = gate(), release = gate(); t.after(() => release.resolve());
  const f = await fixture(t, { references: async raw => { entered.resolve(); await release.promise; return raw; } });
  const before = await fingerprint(f.root), controller = new AbortController();
  const run = f.service.run(buttonRequest(f.view, 'append_action', newResume()), { signal: controller.signal });
  const cancelled = assert.rejects(run, diagnostic('leselang_cancelled'));
  await entered.promise; controller.abort(); await cancelled;
  const reads = f.reads.world; release.resolve(); await delay(20);
  assert.equal(f.reads.world, reads); assert.equal(f.reads.creation, 0); assert.deepEqual(f.calls, []);
  assert.deepEqual(await fingerprint(f.root), before);
});

test('real menu-edit CLI produces a typed pause action without changing saved files or widening permissions', native, async t => {
  const f = await fixture(t);
  const request = buttonRequest(f.view, 'append_action', newResume());
  const file = path.join(f.root, 'pause-action.lese');
  await fs.writeFile(file, request.source);
  const before = await fingerprint(f.root);
  const run = (args, ...extra) => promisify(execFile)(process.execPath, [
    new URL('../leselang.mjs', import.meta.url).pathname, '--root', f.root, '--scope', scope, '--source', file,
    ...Object.entries(args).flatMap(([key, value]) => ['--arg', key + '=' + value]), ...extra,
  ], { env: { ...process.env, VIENTO_LESELANG_WORKER: worker } });
  const args = request.arguments;
  const result = JSON.parse((await run(args, '--expected-revision', f.view.revision)).stdout);
  assert.equal(result.scope, scope);
  assert.equal(result.report.effects, 1);
  assert.deepEqual(result.proposals, []);
  assert.deepEqual(items(result.report.result.value).map(button => button.command), ['finish', 'resume']);
  assert.ok(result.report.result.value.includes('\\u0022command\\u0022'));
  await assert.rejects(run(args, '--allow-proposals'), /read-only/);
  await assert.rejects(run(args, '--expected-revision', revision), /leselang_world_changed|changed/i);
  await assert.rejects(run({ ...args, label: '　' }, '--expected-revision', f.view.revision));
  await assert.rejects(run({ ...args, command: 'restart' }, '--expected-revision', f.view.revision));
  assert.deepEqual(await fingerprint(f.root), before);
});
