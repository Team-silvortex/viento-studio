import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { LESELANG_OPERATIONS, LESELANG_ACTION_OPERATIONS, LESELANG_ACTION_SCOPE,
  captureLeselangCatalog, captureLeselangRun } from '../../engine/leselang-control.mjs';
import { describeLeselangActionControl } from '../../engine/leselang-control-manifest.mjs';
import { createBuildReviewRequest, createObjectActions } from '../../engine/object-actions.mjs';
import { captureSceneFieldReceipt } from '../../engine/scene-field-receipt.mjs';
import { captureProjectionUsesReceipt } from '../../engine/projection-uses-receipt.mjs';
import { getProjectionTemplates } from '../../engine/object-projection-template.mjs';
import { createLeselangService } from '../lib/leselang-service.mjs';
import { createNodeLeselangRuntime } from '../lib/leselang-runtime.mjs';
import { createNodeOperationHost } from '../vendor/leselang/node/index.js';

const worker = process.env.VIENTO_LESELANG_TEST_WORKER;
const native = { skip: !worker || !path.isAbsolute(worker) ? 'Requires VIENTO_LESELANG_TEST_WORKER for the native Rust VM.' : false };
const scope = 'object-actions', objectId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const worldId = 'world:' + 'a'.repeat(64), revision = 'sha256:' + 'b'.repeat(64), sourceRevision = 'sha256:' + 'c'.repeat(64);
const source = 'fn main(object: string) = studio.object.actions(object_id: object)';
const input = { scope, source, arguments: { object: objectId }, expectedWorldId: worldId, expectedRevision: revision };
const review = { ...input, source: 'fn main(object: string) = studio.object.build_review(object_id: object)' };
const receipt = (targetKind = 'scene2d', build = 'missing') =>
  createObjectActions({ worldId, revision, objectId, sourceRevision, targetKind }, { share: true, archive: true, build });
const diagnostic = code => error => error.errorCode === code || error.payload?.diagnostics?.some(item => item.code === code);

const definitionId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const instanceIds = Array.from({ length: 128 }, (_, i) => 'eeeeeeee-eeee-4eee-8eee-' + String(i).padStart(12, '0'));
const scenePin = { worldId, revision, objectId, sourceRevision };
const sceneRef = { sourcePath: 'documents/scenes/demo.json', sourceRevision };
const projectionRef = { sourcePath: 'documents/cast/小鹿.json', sourceRevision: 'sha256:' + 'd'.repeat(64) };
const page = (offset = 0) => ({ ...input, source:
  `fn main(object: string) = studio.scene.instances.page(scene_object_id: object, offset: ${offset})` });
const usesPage = (offset = 0) => ({ ...input, arguments: { object: definitionId }, source:
  `fn main(object: string) = studio.scene.projection_uses.page(projection_object_id: object, offset: ${offset})` });
function usageReceipt(ids = instanceIds) {
  return { worldId, revision, objectId: definitionId, sourceRevision: projectionRef.sourceRevision, unresolved: 0, limited: false,
    instances: ids.map((instanceId, i) => ({ sceneId: objectId, sceneRevision: sourceRevision, actorIndex: i, instanceId,
      keys: i % 2 ? [] : ['h', 'input', 'pace', 'portrait', 'tint', 'w'] })) };
}
const actorField = (key = 'position', instance = instanceIds[0]) => ({ ...input, arguments: { object: objectId, instance, key },
  source: 'fn main(object: string, instance: string, key: string) = studio.scene.actor_field(scene_object_id: object, instance_id: instance, field: key)' });
function previewField(action = 'set', key = 'speed', value = '82') {
  const set = action === 'set';
  return { ...input, arguments: { object: objectId, instance: instanceIds[0], key, ...(set && { value }) },
    source: `fn main(object: string, instance: string, key: string${set ? ', value: string' : ''}) =
      studio.scene.preview_${action}(scene_object_id: object, instance_id: instance, field: key${set ? ', value: value' : ''})` };
}
function previewReceipt(action = 'set') {
  const shared = { origin: 'projection', value: 82 }, local = { origin: 'override', value: 82 };
  return { ...scenePin, instanceId: instanceIds[0], definitionId, field: 'speed', action, propertyPath: '/actors/0/speed',
    before: action === 'set' ? shared : local, after: action === 'set' ? local : shared,
    afterSourceRevision: 'sha256:' + 'e'.repeat(64), changed: true };
}
function fieldReceipt(field = 'position', value = [-2, 42], origin = 'scene', propertyPath = '/actors/0/' + field) {
  const projected = origin === 'projection';
  return { ...scenePin, instanceId: instanceIds[0], definitionId, field, value, origin, location: {
    objectId: projected ? definitionId : objectId, ...(projected ? projectionRef : sceneRef), propertyPath,
    sourceRange: { start: 23, end: 31, encoding: 'utf-16', propertyPath: origin === 'unset' ? '/actors/0' : propertyPath,
      exact: origin !== 'unset' && !(projected && field === 'size') } } };
}
function sceneView() {
  const snapshot = getProjectionTemplates().find(row => row.runtime);
  const aliases = { width: 'w', height: 'h', color: 'tint', controls: 'input', speed: 'pace', image: 'portrait' };
  Object.assign(snapshot.runtime, aliases);
  for (const field of snapshot.fields) field.id = aliases[field.id] || field.id;
  const configuration = Object.fromEntries(snapshot.fields.map(field => [field.id, field.default]));
  Object.assign(configuration, { w: 80, h: 60, tint: '#423a20', input: 'none', pace: 82, portrait: '' });
  const authoredProjection = { template: { snapshot }, configuration };
  return { worldId, revision, objects: [{ id: objectId, documentRefs: [{ ...sceneRef }], provenance: { identity: 'registered' } },
    { id: definitionId, documentRefs: [{ ...projectionRef }], provenance: { identity: 'registered', authoredProjection } }],
  relations: [{ sourceObjectId: objectId, targetObjectId: definitionId }] };
}

function fixture(t, { lookup = () => receipt(), inspect = view => view, grants, queryWorld } = {}) {
  const reads = [], granted = [], writes = [];
  const view = sceneView();
  const service = createLeselangService({
    queryWorld: query => {
      reads.push(query);
      if (queryWorld) return queryWorld(query);
      return query.command === 'world.inspect' ? inspect(view) : lookup(view);
    },
    canPropose: () => assert.fail('Discovery should never consult proposal policy.'),
    executeWorldCommand: command => writes.push(command),
    runtime: createNodeLeselangRuntime({ resolveTool: async () => ({ available: true, executable: worker, protocolVersion: 4 }),
      createHost: options => createNodeOperationHost({ ...options, grants: () => {
        const capabilities = options.grants(); granted.push(capabilities); return grants ?? capabilities;
      } }) }),
  });
  t.after(() => { service.dispose(); assert.deepEqual(writes, []); });
  return { service, reads, granted, view };
}

test('object-actions keeps the full World registry unchanged and only admits a pinned, read-only request', () => {
  assert.equal(createHash('sha256').update(JSON.stringify(LESELANG_OPERATIONS)).digest('hex'),
    '185428928c227cb706e2bb42ec762b8fb5ad51da827af6ef60ee17b4d7dcaba5');
  assert.equal(LESELANG_ACTION_SCOPE, scope);
  const names = ['studio.object.actions', 'studio.object.build_review', 'studio.scene.instances.page', 'studio.scene.actor_field',
    'studio.scene.preview_set', 'studio.scene.preview_inherit', 'studio.scene.projection_uses.page'];
  const target = { scene_object_id: 'string', instance_id: 'string', field: 'string' };
  const parameters = [{ object_id: 'string' }, { object_id: 'string' }, { scene_object_id: 'string', offset: 'integer' },
    target, { ...target, value: 'string' }, target, { projection_object_id: 'string', offset: 'integer' }];
  assert.deepEqual(LESELANG_ACTION_OPERATIONS, names.map((name, i) => ({
    name, parameters: parameters[i], result: name.endsWith('.page') ? 'string_list' : 'string', capability: 'studio.world.read' })));
  assert.deepEqual(captureLeselangCatalog({ scope }), { scope });
  assert.deepEqual(describeLeselangActionControl().operations, names.map(name => ({
    name, effect: 'read', available: false, unavailableReasons: ['runtime_unavailable'] })));
  const checked = captureLeselangRun(input);
  assert.equal(checked.scope, scope); assert.ok(Object.isFrozen(checked.arguments));
  for (const patch of [{ expectedJobId: null }, { expectedRevision: 'latest' }, { expectedWorldId: '' },
    { allowProposals: false }, { allowProposals: true }, { command: 'build.run' }, { tool: '/tmp/tool' }, { scope: 'host-task' }]) {
    assert.throws(() => captureLeselangRun({ ...input, ...patch }), { errorCode: 'leselang_request_invalid' });
  }
  let invoked = false;
  const raw = { ...input, get scope() { invoked = true; return scope; } };
  assert.throws(() => captureLeselangRun(raw)); assert.equal(invoked, false);
});

test('object-actions catalog and real Rust VM expose only the selected receipt with no proposals', native, async t => {
  for (const value of [receipt('document'), receipt(), receipt('project', 'unchecked')]) {
    const { service, reads, granted } = fixture(t, { lookup: () => value });
    const catalog = await service.catalog({ scope });
    assert.equal(catalog.scope, scope); assert.equal(catalog.canPropose, false);
    assert.equal(catalog.limits.page, 64); assert.equal(catalog.limits.scalarBytes, 4096);
    assert.deepEqual(catalog.operations, LESELANG_ACTION_OPERATIONS);
    assert.deepEqual(catalog.control, describeLeselangActionControl({ runtimeAvailable: true }));
    assert.deepEqual(catalog.world, { id: worldId, revision });
    const result = await service.run(input);
    assert.equal(result.status, 'verified'); assert.equal(result.scope, scope);
    assert.equal(result.report.effects, 1); assert.deepEqual(result.proposals, []);
    assert.deepEqual(JSON.parse(result.report.result.value), value);
    assert.deepEqual(reads, [{ command: 'world.inspect' }, { command: 'world.inspect' },
      { command: 'object.actions', objectId, expectedRevision: revision }, { command: 'world.inspect' }]);
    assert.ok(granted.length); for (const capabilities of granted) assert.deepEqual(capabilities, ['studio.world.read']);
  }
});

test('only action discovery with a worker probes field support and a failed probe leaves other reads available', async t => {
  let available = false, probes = 0;
  const queryWorld = () => sceneView();
  queryWorld.sceneFieldsAvailable = async () => { probes++; throw new Error('private host detail'); };
  queryWorld.sceneFieldEditAvailable = () => { probes++; return true; };
  const service = createLeselangService({ queryWorld, executeWorldCommand: assert.fail,
    runtime: { describe: () => ({ id: 'test.worker', profile: 'lese.operations', available }), createHost: assert.fail } });
  t.after(() => service.dispose());
  const offline = await service.catalog({ scope });
  assert.equal(offline.available, false);
  assert.deepEqual(offline.control, describeLeselangActionControl());
  available = true;
  await service.catalog({});
  assert.equal(probes, 0);
  const partial = await service.catalog({ scope });
  assert.equal(probes, 2);
  assert.equal(partial.available, true);
  assert.deepEqual(partial.control.operations.map(op => op.unavailableReasons),
    [[], [], ...Array(5).fill(['scene_field_unavailable'])]);
  assert.ok(!JSON.stringify(partial).includes('private host detail'));
  queryWorld.sceneFieldsAvailable = async () => true;
  for (const probe of [() => false, async () => { throw new Error('private host detail'); }]) {
    queryWorld.sceneFieldEditAvailable = probe;
    const fieldsOnly = await service.catalog({ scope });
    assert.deepEqual(fieldsOnly.control.operations.map(op => op.unavailableReasons),
      [[], [], [], [], ['scene_field_edit_unavailable'], ['scene_field_edit_unavailable'], []]);
    assert.ok(!JSON.stringify(fieldsOnly).includes('private host detail'));
  }
  const controller = new AbortController();
  queryWorld.sceneFieldEditAvailable = () => { controller.abort(); return true; };
  await assert.rejects(service.catalog({ scope }, { signal: controller.signal }), { errorCode: 'leselang_cancelled' });
  queryWorld.sceneFieldsAvailable = async () => { service.dispose(); return true; };
  await assert.rejects(service.catalog({ scope }), { errorCode: 'leselang_closed' });
});

test('native build review returns the inspector plan request without starting a job or proposing a write', native, async t => {
  for (const value of [receipt('scene2d', 'missing'), receipt('project', 'unchecked')]) {
    const { service, reads, granted } = fixture(t, { lookup: () => value });
    const result = await service.run(review);
    assert.equal(result.status, 'verified'); assert.equal(result.scope, scope);
    assert.equal(result.report.effects, 1); assert.deepEqual(result.proposals, []);
    const request = JSON.parse(result.report.result.value);
    assert.deepEqual(request, { action: 'plan', targetId: objectId, selection: { worldId, revision, objectId, sourceRevision } });
    assert.deepEqual(request, createBuildReviewRequest(value));
    assert.deepEqual(reads, [{ command: 'world.inspect' }, { command: 'object.actions', objectId, expectedRevision: revision },
      { command: 'world.inspect' }]);
    assert.ok(granted.length); for (const capabilities of granted) assert.deepEqual(capabilities, ['studio.world.read']);
  }
});

test('native review rejects non-targets, blocked planning, altered identities, stale revisions and absent read grants', native, async t => {
  for (const value of [receipt('document'), receipt('scene2d', 'disabled'), receipt('project', 'local-only')]) {
    const { service } = fixture(t, { lookup: () => value });
    await assert.rejects(service.run(review), diagnostic('leselang_build_review_unavailable'));
  }
  const altered = fixture(t, { lookup: () => ({ ...receipt(), sourceRevision: revision }) });
  await assert.rejects(altered.service.run(review), diagnostic('leselang_object_actions_invalid'));
  const stale = fixture(t, { lookup(view) { view.revision = sourceRevision; return receipt(); } });
  await assert.rejects(stale.service.run({ ...review, expectedRevision: sourceRevision }), diagnostic('leselang_world_changed'));
  await assert.rejects(stale.service.run(review), diagnostic('leselang_world_changed'));
  const denied = fixture(t, { grants: [] });
  await assert.rejects(denied.service.run(review), diagnostic('leselang_execution_failed'));
  assert.deepEqual(denied.reads, [{ command: 'world.inspect' }]);
});

test('real Rust VM rejects unavailable sources, other scopes and missing grants before discovery', native, async t => {
  const denied = fixture(t, { grants: [] });
  await assert.rejects(denied.service.run(input), diagnostic('leselang_execution_failed'));
  const f = fixture(t);
  await assert.rejects(f.service.run({ ...input, source: 'fn main() = studio.world.valid()', arguments: {} }),
    diagnostic('leselang_execution_failed'));
  await assert.rejects(f.service.run({ ...input, arguments: { object: 'missing' } }), diagnostic('leselang_object_missing'));
  f.view.objects[0].documentRefs[0].sourceRevision = null;
  await assert.rejects(f.service.run(input), diagnostic('leselang_source_unavailable'));
  assert.ok([...denied.reads, ...f.reads].every(row => row.command === 'world.inspect'));
});

test('real Rust VM refuses mismatched identities and invalid action rows without exposing host details', native, async t => {
  let invoked = false;
  for (const mutate of [
    value => { value.worldId = 'world:other'; }, value => { value.revision = sourceRevision; },
    value => { value.objectId = 'other'; }, value => { value.sourceRevision = revision; },
    value => { value.authoring.reverse(); }, value => { value.authoring[0].command = 'build.run'; },
    value => { value.authoring[0].reason = 'unknown'; }, value => { value.authoring[0].run = true; },
    value => { value.actions.at(-1).status = 'available'; }, value => { value.tool = '/private/host'; },
    value => Object.defineProperty(value.actions[0], 'id', { get() { invoked = true; return 'document.html'; } }),
  ]) {
    const raw = structuredClone(receipt()); mutate(raw);
    const { service } = fixture(t, { lookup: () => raw });
    await assert.rejects(service.run(input), diagnostic('leselang_object_actions_invalid'));
  }
  assert.equal(invoked, false);
});

test('saved World identity is checked before execution and after the real Rust VM returns', native, async t => {
  const f = fixture(t, { lookup(view) { view.revision = sourceRevision; return receipt(); } });
  await assert.rejects(f.service.run({ ...input, expectedRevision: sourceRevision }), diagnostic('leselang_world_changed'));
  assert.deepEqual(f.reads, [{ command: 'world.inspect' }]);
  await assert.rejects(f.service.run(input), diagnostic('leselang_world_changed'));
  assert.equal(f.reads.at(-1).command, 'world.inspect');
});

test('saved instance pages validate the whole directory and scene fields reject conflicting or executable data', () => {
  const view = sceneView();
  const directory = ids => captureSceneFieldReceipt({ ...scenePin, instanceIds: ids }, view, view.objects[0], { command: 'scene.instances' });
  const position = raw => captureSceneFieldReceipt(raw, view, view.objects[0],
    { command: 'scene.actor_field', field: 'position', instanceId: instanceIds[0] });
  assert.deepEqual(directory([definitionId]).instanceIds, [definitionId]);
  let invoked = false;
  const withGetter = [...instanceIds];
  Object.defineProperty(withGetter, 127, { get() { invoked = true; return instanceIds[127]; } });
  for (const ids of [[], [...instanceIds, definitionId], [...instanceIds.slice(1), instanceIds[1]],
    [...instanceIds.slice(1), 'invalid'], withGetter]) {
    assert.throws(() => directory(ids), diagnostic('leselang_scene_field_invalid'));
  }
  for (const mutate of [
    row => { row.extra = true; }, row => { row.instanceId = instanceIds[1]; }, row => { row.definitionId = instanceIds[1]; },
    row => { row.field = 'size'; }, row => { row.value = [0, '10']; }, row => { row.origin = 'override'; },
    row => { row.location.propertyPath = '/actors/128/position'; }, row => { row.location.sourceRange.exact = false; },
    row => { row.location.sourceRange.encoding = 'utf-8'; }, row => { row.location.sourceRange.end = 23; },
    row => { row.location.sourceRange.propertyPath = '/actors/0/size'; }, row => { row.location.toJSON = () => (invoked = true); },
    row => Object.defineProperty(row, 'value', { get() { invoked = true; return [1, 2]; } }),
  ]) {
    const value = fieldReceipt(); mutate(value);
    assert.throws(() => position(value), diagnostic('leselang_scene_field_invalid'));
  }
  assert.equal(invoked, false);
  const imageId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const image = origin => captureSceneFieldReceipt(fieldReceipt('imageResourceId', imageId, origin), view, view.objects[0],
    { command: 'scene.actor_field', field: 'imageResourceId', instanceId: instanceIds[0] });
  view.resources = [{ id: imageId, descriptor: { kind: 'image' } }];
  assert.throws(() => image('scene'), diagnostic('leselang_scene_field_invalid'));
  view.resourceBindings = [{ objectId, resourceId: imageId }];
  assert.equal(image('override').value, imageId);
  delete view.objects[1].provenance.authoredProjection.template.snapshot.runtime.image;
  assert.throws(() => image('override'), diagnostic('leselang_scene_field_invalid'));
  assert.equal(image('scene').value, imageId);
  view.relations = [];
  assert.throws(() => position(fieldReceipt()), diagnostic('leselang_scene_field_invalid'));
});

test('projection usage binds the complete directory to registered scenes and the actual mapped keys', () => {
  const view = sceneView(), directory = usageReceipt(), capture = raw => captureProjectionUsesReceipt(raw, view, definitionId);
  const occurrence = { ...directory.instances[0], instanceId: definitionId };
  directory.instances[0] = occurrence;
  for (const sceneId of ['1', '2', '3'].map(digit => digit + objectId.slice(1))) {
    view.objects.push({ ...view.objects[0], id: sceneId, documentRefs: [{ ...sceneRef, sourcePath: sceneId + '.json' }] });
    view.relations.push({ sourceObjectId: sceneId, targetObjectId: definitionId });
    // Separate v1 scenes can both use the definition as their occurrence ID.
    directory.instances.push(...directory.instances.slice(0, 128).map(row => ({ ...row, sceneId })));
  }
  assert.equal(directory.instances.length, 512);
  const result = capture(directory);
  assert.deepEqual(result, directory); assert.notEqual(result.instances[0].keys, occurrence.keys);
  let invoked = false;
  for (const mutate of [
    row => { row.unresolved = -1; }, row => { row.unresolved = 0.5; }, row => { row.unresolved = 1025; },
    row => { row.limited = 1; }, row => { row.sourcePath = 'unexpected'; },
    row => { row.instances.push(occurrence); }, row => { row.instances[0].instanceId = 'invalid'; },
    row => { row.instances.at(-1).instanceId = definitionId; }, row => { row.instances.at(-1).sceneId = instanceIds[1]; },
    row => { row.instances.at(-1).keys = ['pace', 'pace']; }, row => { row.instances[0].keys = ['w', 'input']; },
    row => { row.instances[0].keys = ['speed']; }, row => { row.instances[0].keys = ['role']; },
    row => { row.instances[0].content = '{}'; },
    row => { row.instances[0].actorIndex = -1; }, row => { row.instances[1].actorIndex = 0; },
    row => { row.instances.at(-1).actorIndex = 128; },
    row => Object.defineProperty(row.instances[0].keys, '0', { get() { invoked = true; return 'h'; } }),
  ]) {
    const bad = structuredClone(directory); mutate(bad);
    assert.throws(() => capture(bad), { errorCode: 'scene_field_unavailable' });
  }
  assert.equal(invoked, false);
  for (const mutate of [
    current => { current.relations = []; }, current => { current.objects[0].provenance.identity = 'path-derived'; },
    current => { current.objects[1].provenance.authoredProjection.template.snapshot.runtime.speed = 'other'; },
    current => { delete current.objects[1].provenance.authoredProjection.template.snapshot.runtime; },
  ]) {
    const current = sceneView(); mutate(current);
    assert.throws(() => captureProjectionUsesReceipt(usageReceipt(), current, definitionId), { errorCode: 'scene_field_unavailable' });
  }
});

test('native projection pages count the header once, then follow the actual UTF-8 byte-limited page size', native, async t => {
  const directory = usageReceipt(), f = fixture(t, { lookup: () => directory });
  const rows = [];
  for (;;) {
    const result = await f.service.run(usesPage(rows.length));
    assert.equal(result.status, 'verified'); assert.deepEqual(result.proposals, []); assert.equal(result.report.effects, 1);
    assert.deepEqual(f.reads.slice(-3), [{ command: 'world.inspect' },
      { command: 'scene.projection_uses', objectId: definitionId, expectedRevision: revision }, { command: 'world.inspect' }]);
    const page = result.report.result.value;
    assert.ok(page.length < 64 && Buffer.byteLength(page.join('')) <= 4096);
    if (!page.length) break;
    rows.push(...page.map(text => JSON.parse(text)));
    assert.ok(rows.length <= directory.instances.length + 1);
  }
  assert.deepEqual(rows, [{ total: 128, unresolved: 0, limited: false, propertyPaths: {} }, ...directory.instances]);
  Object.assign(directory, { instances: [], unresolved: 1024, limited: true });
  assert.deepEqual((await f.service.run(usesPage())).report.result.value,
    [JSON.stringify({ total: 0, unresolved: 1024, limited: true, propertyPaths: {} })]);
  assert.deepEqual((await f.service.run(usesPage(1))).report.result.value, []);
  assert.ok(f.granted.length); for (const grants of f.granted) assert.deepEqual(grants, ['studio.world.read']);
});

test('native projection pages reject stale Worlds, forged off-page records and changed scene sources', native, async t => {
  for (const patch of [{ worldId: 'another' }, { revision: sourceRevision }, { objectId }, { sourceRevision }]) {
    const f = fixture(t, { lookup: () => ({ ...usageReceipt(), ...patch }) });
    await assert.rejects(f.service.run(usesPage()), diagnostic('leselang_world_changed'));
  }
  const directory = usageReceipt(), f = fixture(t, { lookup: () => directory });
  directory.instances.at(-1).sceneRevision = revision;
  await assert.rejects(f.service.run(usesPage()), diagnostic('leselang_world_changed'));
  directory.instances.at(-1).sceneRevision = sourceRevision;
  directory.instances.at(-1).keys = ['not-in-mapping'];
  await assert.rejects(f.service.run(usesPage()), diagnostic('leselang_scene_field_invalid'));
  const changed = fixture(t, { lookup(view) { view.revision = sourceRevision; return usageReceipt(); } });
  await assert.rejects(changed.service.run(usesPage()), diagnostic('leselang_world_changed'));
});

async function projectionFixture(t) {
  const { createWorldQueryService } = await import('../adapters/node-world-projection.mjs');
  const { createWorldProjection } = await import('../../engine/world-projection.mjs');
  const { observed, ids } = JSON.parse(await fs.readFile(new URL('./fixtures/scene-model/legacy-plan-v1.json', import.meta.url)));
  const { source } = observed;
  source.workspace.version = 3;
  source.definition = { documentTypes: [] };
  const digest = bytes => createHash('sha256').update(bytes).digest('hex');
  const queryWorld = createWorldQueryService('', { readSnapshot: () => observed });
  const { service, granted } = fixture(t, { queryWorld });
  async function refresh() {
    observed.projection = await createWorldProjection(source, { digest });
    return queryWorld();
  }
  return { source, ids, digest, queryWorld, service, granted, refresh };
}

test('native projection usage matches the saved World for inherited and fully local v1 occurrences', native, async t => {
  const { canonicalJson } = await import('../../engine/world-projection.mjs');
  const { source, ids, digest, queryWorld, service, refresh } = await projectionFixture(t);
  // A custom key and a repeated label must still identify the same runtime slot.
  const alternate = source.documents.find(item => item.record.id === ids.second);
  const value = JSON.parse(alternate.content.replace(/^\uFEFF/, '')), { snapshot } = value.template;
  const pace = snapshot.fields.find(item => item.id === 'speed');
  pace.id = snapshot.runtime.speed = 'pace_2';
  pace.label = snapshot.fields.find(item => item.id === 'width').label;
  value.configuration.pace_2 = value.configuration.speed; delete value.configuration.speed;
  value.template.digest = 'sha256:' + digest(canonicalJson(snapshot));
  alternate.content = JSON.stringify(value); alternate.sourceRevision = 'sha256:' + digest(alternate.content);
  const before = structuredClone(source), view = await refresh();
  for (const [id, keys] of [[ids.first, ['color', 'controls', 'height', 'image', 'speed', 'width']], [ids.second, []]]) {
    const result = await service.run({ ...usesPage(), arguments: { object: id },
      expectedWorldId: view.worldId, expectedRevision: view.revision });
    const directory = await queryWorld({ command: 'scene.projection_uses', objectId: id, expectedRevision: view.revision });
    const [header, ...instances] = result.report.result.value.map(text => JSON.parse(text));
    const { propertyPaths } = header, speed = id === ids.first ? 'speed' : 'pace_2';
    assert.deepEqual(header, { total: 1, unresolved: 0, limited: false, propertyPaths });
    assert.deepEqual(Object.keys(propertyPaths).sort(), ['width', 'height', 'color', speed, 'controls'].sort());
    for (const [config, path] of Object.entries(propertyPaths)) {
      assert.match(path, /^\/properties\/field-\d{1,4}$/);
      const object = view.objects.find(item => item.id === id);
      assert.equal(object.properties[path.split('/').pop()].configurationId, config);
    }
    assert.deepEqual(instances, directory.instances);
    assert.ok(!Object.hasOwn(directory, 'propertyPaths'));
    const scalar = await service.run({ expectedWorldId: view.worldId, expectedRevision: view.revision,
      source: 'fn main(object: string, key: string) = studio.property.read(object_id: object, property_path: key)',
      arguments: { object: id, key: propertyPaths[speed] } });
    assert.equal(scalar.status, 'verified'); assert.deepEqual(scalar.proposals, []);
    assert.equal(scalar.report.result.value, id === ids.first ? '1.6e2' : '0');
    assert.deepEqual(directory.instances[0].keys, keys);
    assert.equal(directory.instances[0].instanceId, id);
    assert.equal(result.status, 'verified'); assert.deepEqual(result.proposals, []);
  }
  assert.deepEqual(source, before);
});

test('native projection review resumes after the author pins one equal speed and then saves a shared change', native, async t => {
  const { source, ids, digest, service, granted, refresh } = await projectionFixture(t);
  const scene = source.documents.find(row => row.record.id === ids.scene);
  const projection = source.documents.find(row => row.record.id === ids.first);
  const twins = instanceIds.slice(0, 2), declaration = JSON.parse(scene.content.replace(/^\uFEFF/, ''));
  declaration.schemaVersion = 2;
  declaration.actors = twins.map((instanceId, i) => ({ ...declaration.actors[0], instanceId, position: [100 + i * 100, 200] }));
  const sceneText = () => '\uFEFF' + JSON.stringify(declaration, null, 2).replaceAll('\n', '\r\n') + '\r\n';
  // Only these simulated author saves replace a document in the in-memory fixture.
  function save(document, content) {
    document.content = content;
    document.sourceRevision = 'sha256:' + digest(content);
  }
  save(scene, sceneText());
  const usage = { ...usesPage(), arguments: { object: ids.first } };
  async function run(view, program) {
    const result = await service.run({ ...program, expectedWorldId: view.worldId, expectedRevision: view.revision });
    assert.equal(result.status, 'verified'); assert.deepEqual(result.proposals, []);
    return result.report.result.value;
  }
  async function follows(view) {
    const [head, ...rows] = (await run(view, usage)).map(text => JSON.parse(text));
    assert.equal(head.unresolved, 0); assert.equal(head.limited, false); assert.equal(head.total, 2);
    assert.deepEqual(rows.map(row => [row.sceneId, row.sceneRevision, row.instanceId]),
      twins.map(id => [ids.scene, scene.sourceRevision, id]));
    return rows.filter(row => row.keys.includes('speed')).map(row => row.instanceId);
  }
  async function speed(view, instance, origin, value) {
    const field = JSON.parse(await run(view, actorField('speed', instance)));
    assert.equal(field.objectId, ids.scene); assert.equal(field.instanceId, instance);
    assert.equal(field.definitionId, ids.first); assert.equal(field.sourceRevision, scene.sourceRevision);
    assert.equal(field.origin, origin); assert.equal(field.value, value);
    assert.equal(field.location.sourceRevision, origin === 'projection' ? projection.sourceRevision : scene.sourceRevision);
    assert.equal(field.location.propertyPath, origin === 'projection' ? '/configuration/speed' : '/actors/1/speed');
    return field.value;
  }
  const initial = await refresh();
  assert.deepEqual(await follows(initial), twins);
  await speed(initial, twins[0], 'projection', 160);
  const saved = await speed(initial, twins[1], 'projection', 160);
  const pin = previewField('set', 'speed', String(saved));
  pin.arguments.instance = twins[1];
  const preview = JSON.parse(await run(initial, pin));
  assert.deepEqual(preview.before, { origin: 'projection', value: saved });
  assert.deepEqual(preview.after, { origin: 'override', value: saved });
  assert.equal(preview.changed, true); assert.equal(preview.propertyPath, '/actors/1/speed');
  declaration.actors[1].speed = saved;
  assert.deepEqual(await follows(initial), twins);
  save(scene, sceneText());
  assert.equal(scene.sourceRevision, preview.afterSourceRevision);
  const resumed = await refresh();
  await assert.rejects(run(initial, usage), diagnostic('leselang_world_changed'));
  await assert.rejects(run(initial, pin), diagnostic('leselang_world_changed'));
  assert.deepEqual(await follows(resumed), [twins[0]]);
  await speed(resumed, twins[0], 'projection', saved);
  await speed(resumed, twins[1], 'override', saved);
  save(projection, projection.content.replace('1.6e2', '320'));
  const final = await refresh();
  await assert.rejects(run(resumed, usage), diagnostic('leselang_world_changed'));
  await speed(final, twins[0], 'projection', 320);
  await speed(final, twins[1], 'override', saved);
  assert.equal(scene.sourceRevision, preview.afterSourceRevision);
  assert.ok(granted.length); for (const grants of granted) assert.deepEqual(grants, ['studio.world.read']);
});

test('native Rust VM pages saved scene instances in scene order with one pinned read per page', native, async t => {
  const f = fixture(t, { lookup: () => ({ ...scenePin, instanceIds }) });
  for (const offset of [0, 64, 128, '18446744073709551615']) {
    const result = await f.service.run(page(offset));
    assert.equal(result.status, 'verified'); assert.deepEqual(result.proposals, []); assert.equal(result.report.effects, 1);
    assert.deepEqual(result.report.result.value, instanceIds.slice(Number(offset), Number(offset) + 64));
    assert.deepEqual(f.reads.slice(-3), [{ command: 'world.inspect' },
      { command: 'scene.instances', objectId, expectedRevision: revision }, { command: 'world.inspect' }]);
  }
  assert.ok(f.granted.length); for (const granted of f.granted) assert.deepEqual(granted, ['studio.world.read']);
});

test('native Rust VM preserves effective scene values, projection axes and distinct null image sources', native, async t => {
  let row;
  const f = fixture(t, { lookup: () => row });
  for (row of [fieldReceipt(), fieldReceipt('size', [80, 60], 'projection', '/configuration'),
    fieldReceipt('size/0', 80, 'projection', '/configuration/w'), fieldReceipt('size/1', 60, 'projection', '/configuration/h'),
    fieldReceipt('color', '#fff8cc80', 'override'), fieldReceipt('speed', 0, 'override'), fieldReceipt('controls', 'none'),
    fieldReceipt('imageResourceId', null, 'projection', '/configuration/portrait'),
    fieldReceipt('imageResourceId', null, 'cleared'), fieldReceipt('imageResourceId', null, 'unset')]) {
    const result = await f.service.run(actorField(row.field));
    assert.equal(result.status, 'verified'); assert.deepEqual(result.proposals, []); assert.equal(result.report.effects, 1);
    assert.deepEqual(JSON.parse(result.report.result.value), row);
    assert.deepEqual(f.reads.slice(-3), [{ command: 'world.inspect' }, { command: 'scene.actor_field',
      objectId, instanceId: row.instanceId, field: row.field, expectedRevision: revision }, { command: 'world.inspect' }]);
  }
  assert.ok(f.granted.length); for (const granted of f.granted) assert.deepEqual(granted, ['studio.world.read']);
});

test('native field previews bind one saved occurrence and distinguish an equal override from inheritance', native, async t => {
  let row;
  const f = fixture(t, { lookup: () => row });
  for (const [action, field, before, after, raw = String(after)] of [
    ['set', 'speed', 82, 82], ['inherit', 'speed', 82, 82],
    ['set', 'speed', 82, 125, '1.25e2'],
    ['set', 'color', '#423a20', '#11223380'], ['set', 'controls', 'none', 'arrows'],
  ]) {
    row = previewReceipt(action);
    row.field = field; row.propertyPath = '/actors/0/' + field;
    row.before.value = before; row.after.value = after;
    const result = await f.service.run(previewField(action, field, raw));
    assert.equal(result.status, 'verified'); assert.deepEqual(result.proposals, []); assert.equal(result.report.effects, 1);
    assert.deepEqual(JSON.parse(result.report.result.value), row);
    assert.deepEqual(f.reads.slice(-3), [{ command: 'world.inspect' }, { command: 'scene.actor_field_preview',
      objectId, instanceId: instanceIds[0], field, action, ...(action === 'set' && { value: raw }),
      expectedRevision: revision }, { command: 'world.inspect' }]);
  }
  for (const action of ['set', 'inherit']) {
    row = previewReceipt(action);
    row.before = { ...row.after }; row.afterSourceRevision = sourceRevision; row.changed = false;
    const result = await f.service.run(previewField(action));
    assert.deepEqual(JSON.parse(result.report.result.value), row); assert.deepEqual(result.proposals, []);
  }
  assert.ok(f.granted.length); for (const granted of f.granted) assert.deepEqual(granted, ['studio.world.read']);
  const stale = fixture(t, { lookup(view) { view.revision = sourceRevision; return previewReceipt(); } });
  await assert.rejects(stale.service.run(previewField()), diagnostic('leselang_world_changed'));
  assert.equal(stale.reads.at(-1).command, 'world.inspect');
});

test('native field previews reject forged, mismatched or executable receipts', native, async t => {
  let row, invoked = false;
  const f = fixture(t, { lookup: () => row });
  for (const change of [
    r => { r.instanceId = instanceIds[1]; }, r => { r.definitionId = instanceIds[2]; },
    r => { r.action = 'inherit'; }, r => { r.propertyPath = '/configuration/pace'; },
    r => { r.after.value = 500; }, r => { r.before.value = 500; },
    r => { r.changed = false; }, r => { r.afterSourceRevision = sourceRevision; },
    r => { r.afterText = 'private host detail'; },
    r => Object.defineProperty(r.after, 'value', { get() { invoked = true; return 82; } }),
  ]) {
    row = previewReceipt(); change(row);
    await assert.rejects(f.service.run(previewField()), diagnostic('leselang_scene_field_invalid'));
  }
  assert.equal(invoked, false);
  row = previewReceipt('inherit'); row.after.value = 500;
  await assert.rejects(f.service.run(previewField('inherit')), diagnostic('leselang_scene_field_invalid'));
  row = { ...previewReceipt(), sourceRevision: revision };
  await assert.rejects(f.service.run(previewField()), diagnostic('leselang_world_changed'));
});

test('native scene reads reject stale identities, mismatched sources, malformed pages and over-budget fields', native, async t => {
  let row;
  const f = fixture(t, { lookup: () => row });
  for (const patch of [{ worldId: 'world:other' }, { revision: sourceRevision }, { objectId: definitionId },
    { sourceRevision: revision }]) {
    row = { ...scenePin, instanceIds, ...patch };
    await assert.rejects(f.service.run(page()), diagnostic('leselang_world_changed'));
  }
  row = { ...scenePin, instanceIds: [...instanceIds.slice(1), instanceIds[1]] };
  await assert.rejects(f.service.run(page()), diagnostic('leselang_scene_field_invalid'));
  for (const patch of [{ objectId }, { sourceRevision }, { sourcePath: sceneRef.sourcePath }]) {
    row = fieldReceipt('speed', 82, 'projection', '/configuration/pace'); Object.assign(row.location, patch);
    await assert.rejects(f.service.run(actorField('speed')), diagnostic('leselang_world_changed'));
  }
  for (row of [fieldReceipt('speed', 81, 'projection', '/configuration/pace'),
    fieldReceipt('size/0', 80, 'projection', '/configuration/h'), fieldReceipt('size', [80, 80], 'projection', '/configuration'),
    fieldReceipt('imageResourceId', null, 'scene'), { ...fieldReceipt(), instanceId: instanceIds[1] }]) {
    await assert.rejects(f.service.run(actorField(row.field)), diagnostic('leselang_scene_field_invalid'));
  }
  row = fieldReceipt();
  row.location.sourcePath = f.view.objects[0].documentRefs[0].sourcePath = '文'.repeat(1500) + '.json';
  await assert.rejects(f.service.run(actorField()), diagnostic('leselang_scalar_limit'));
  const changed = fixture(t, { lookup(view) { view.revision = sourceRevision; return fieldReceipt(); } });
  await assert.rejects(changed.service.run(actorField()), diagnostic('leselang_world_changed'));
  assert.equal(changed.reads.at(-1).command, 'world.inspect');
});

test('a World capture conflict blocks discovery, admission and delivery of a native field read', native, async t => {
  for (const stage of ['catalog', 'admission', 'delivery']) {
    let inspections = 0;
    const f = fixture(t, { lookup: () => fieldReceipt(), inspect(view) {
      if (++inspections === (stage === 'delivery' ? 2 : 1)) throw Object.assign(new Error('interrupted capture'), { errorCode: 'world_read_conflict' });
      return view;
    } });
    await assert.rejects(stage === 'catalog' ? f.service.catalog({ scope }) : f.service.run(actorField()),
      { errorCode: 'leselang_world_changed' });
    assert.deepEqual(f.reads.map(row => row.command), stage === 'delivery'
      ? ['world.inspect', 'scene.actor_field', 'world.inspect'] : ['world.inspect']);
  }
});

test('native scene reads require valid fields and grants and report bounded World diagnostics', native, async t => {
  const denied = fixture(t, { grants: [] });
  for (const request of [page(), actorField(), previewField(), previewField('inherit'), usesPage()]) {
    await assert.rejects(denied.service.run(request), diagnostic('leselang_execution_failed'));
  }
  const invalid = fixture(t);
  for (const request of [actorField('raw'), actorField('position', 'invalid'), previewField('set', 'position'),
    previewField('inherit', 'size/0'), previewField('set', 'imageResourceId'), previewField('set', 'speed', '1'.repeat(65))]) {
    await assert.rejects(invalid.service.run(request), diagnostic('leselang_request_invalid'));
  }
  assert.ok([...denied.reads, ...invalid.reads].every(row => row.command === 'world.inspect'));
  for (const [errorCode, code] of [['world_revision_conflict', 'leselang_world_changed'], ['world_read_conflict', 'leselang_world_changed'],
    ['world_query_invalid', 'leselang_request_invalid'],
    ['scene_field_edit_conflict', 'leselang_world_changed'],
    ['scene_field_edit_invalid', 'leselang_scene_field_edit_invalid'],
    ['scene_field_edit_content_limit', 'leselang_scene_field_edit_content_limit'],
    ['scene_field_edit_unavailable', 'leselang_scene_field_edit_unavailable'],
    ['scene_instance_missing', 'leselang_scene_instance_missing'], ['studio_core_unavailable', 'leselang_scene_field_unavailable'],
    ['scene_field_unavailable', 'leselang_scene_field_unavailable']]) {
    const f = fixture(t, { lookup() { throw Object.assign(new Error('private host detail'), { errorCode }); } });
    for (const request of errorCode.startsWith('scene_field_edit_') ? [previewField()] : [actorField(), previewField()]) {
      await assert.rejects(f.service.run(request), error => diagnostic(code)(error) && !JSON.stringify(error).includes('private host detail'));
    }
  }
});

for (const [request, label, command, value] of [
  [input, 'action read', 'object.actions', receipt()], [review, 'review', 'object.actions', receipt()],
  [page(), 'scene directory', 'scene.instances', { ...scenePin, instanceIds }],
  [actorField(), 'scene field on host exit', 'scene.actor_field', fieldReceipt()],
  [previewField(), 'instance override preview', 'scene.actor_field_preview', previewReceipt()],
  [previewField('inherit'), 'inheritance preview', 'scene.actor_field_preview', previewReceipt('inherit')],
  [usesPage(), 'projection usage page', 'scene.projection_uses', usageReceipt()],
]) test('cancelling a pending Rust VM ' + label
  + ' discards its late receipt', { ...native, timeout: 15000 }, async t => {
  const gate = () => { let resolve; return { promise: new Promise(done => { resolve = done; }), resolve }; };
  const entered = gate(), release = gate(), controller = new AbortController();
  const f = fixture(t, { lookup() { entered.resolve(); return release.promise; } });
  t.after(() => release.resolve(value));
  const rejected = assert.rejects(f.service.run(request, { signal: controller.signal }), diagnostic('leselang_cancelled'));
  await entered.promise;
  if (command === 'scene.actor_field') f.service.dispose(); else controller.abort();
  await rejected; release.resolve(value);
  if (command === 'scene.actor_field') await assert.rejects(f.service.run(request), diagnostic('leselang_closed'));
  assert.deepEqual(f.reads.map(row => row.command), ['world.inspect', command]);
});

test('native Lese CLI returns exactly the ordinary saved scene directory and rejects stale or write options', native, async t => {
  const { createWorldQueryService } = await import('../adapters/node-world-projection.mjs');
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-objects-lese-')), root = path.join(base, 'workspace');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  await fs.cp(new URL('../../examples/scene2d/', import.meta.url), root, { recursive: true });
  const scenePath = path.join(root, 'documents/scenes/demo.json'), before = await fs.readFile(scenePath);
  const program = path.join(base, 'read.lese'); await fs.writeFile(program, source);
  const runCLI = async (options, ...args) => {
    const { stdout } = await promisify(execFile)(process.execPath, [...options, fileURLToPath(new URL('../leselang.mjs', import.meta.url)),
      '--scope', scope, '--root', root, ...args], { env: { ...process.env, VIENTO_LESELANG_WORKER: worker } });
    return JSON.parse(stdout);
  };
  const run = (...args) => runCLI([], ...args);
  const query = createWorldQueryService(root);
  const expected = await query({ command: 'object.actions', objectId });
  assert.equal(expected.authoring.length, 7);
  assert.ok(expected.authoring.every(row => row.reason === null));
  assert.equal(expected.targetKind, 'scene2d');
  const catalog = await run('--catalog');
  assert.deepEqual(catalog.operations, LESELANG_ACTION_OPERATIONS); assert.equal(catalog.world.revision, expected.revision);
  assert.ok(catalog.control.operations.every(op => op.available));
  const args = ['--source', program, '--arg', 'object=' + objectId];
  // Load the previous protocol-1 core in a separate CLI process. Never
  // replace the active editor's core or the module used by other tests.
  const preload = path.join(base, 'previous.mjs');
  const core = new URL('../../engine/studio-core.mjs', import.meta.url);
  const previous = new URL('../../docs/test-results/scene3d-distribution-authoring/previous-studio-core.wasm', import.meta.url);
  await fs.writeFile(preload, `import { readFile } from 'node:fs/promises';
    import { initializeStudioCore } from ${JSON.stringify(core.href)};
    const result = await initializeStudioCore(() => readFile(new URL(${JSON.stringify(previous.href)})));
    if (!result.ready) throw new Error('Previous core could not be loaded.');`);
  const legacy = (...args) => runCLI(['--import', preload], ...args);
  const old = await legacy('--catalog');
  assert.deepEqual(old.control.operations.map(op => op.available), [true, true, false, false, false, false, false]);
  assert.deepEqual(old.control.operations.map(op => op.unavailableReasons),
    [[], [], ...Array(5).fill(['scene_field_unavailable'])]);
  assert.equal((await legacy(...args)).status, 'verified');
  await fs.writeFile(program, page().source);
  await assert.rejects(legacy(...args), error => JSON.parse(error.stderr).diagnostics?.some(
    item => item.code === 'leselang_scene_field_unavailable'));
  await fs.writeFile(program, source);
  const result = await run(...args, '--expected-revision', expected.revision);
  assert.equal(result.status, 'verified'); assert.deepEqual(JSON.parse(result.report.result.value), expected);
  assert.deepEqual(result.proposals, []);
  await assert.rejects(run(...args, '--expected-revision', revision), error => JSON.parse(error.stderr).errorCode === 'leselang_world_changed');
  await assert.rejects(run(...args, '--allow-proposals'), error => JSON.parse(error.stderr).error.includes('read-only'));
  await fs.writeFile(program, review.source);
  if (expected.actions.some(row => row.id === 'build.plan' && row.status === 'available')) {
    const plan = await run(...args, '--expected-revision', expected.revision);
    assert.equal(plan.status, 'verified');
    assert.deepEqual(JSON.parse(plan.report.result.value), createBuildReviewRequest(expected));
    assert.deepEqual(plan.proposals, []);
  } else {
    await assert.rejects(run(...args), error => JSON.parse(error.stderr).diagnostics?.some(
      item => item.code === 'leselang_build_review_unavailable'));
  }
  // v1 uses the actor definition ID as its occurrence ID.
  await fs.writeFile(program, previewField().source);
  const preview = await run(...args, '--expected-revision', expected.revision, '--arg', 'instance=' + definitionId,
    '--arg', 'key=speed', '--arg', 'value=125');
  assert.equal(preview.status, 'verified');
  assert.deepEqual(preview.proposals, []);
  assert.deepEqual(JSON.parse(preview.report.result.value), await query({ command: 'scene.actor_field_preview', objectId,
    instanceId: definitionId, field: 'speed', action: 'set', value: '125', expectedRevision: expected.revision }));
  await fs.writeFile(program, previewField('inherit').source);
  await assert.rejects(run(...args, '--expected-revision', expected.revision, '--arg', 'instance=' + definitionId,
    '--arg', 'key=speed'), error => JSON.parse(error.stderr).diagnostics?.some(
    item => item.code === 'leselang_scene_field_edit_invalid'));
  assert.deepEqual(await fs.readFile(scenePath), before);
});
