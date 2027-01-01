import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { locateJsonSource, parseJsonSource } from '../../engine/json-source.mjs';
import { createWorldCommandService } from '../adapters/node-world-commands.mjs';
import { createWorldQueryService, readWorldSnapshot } from '../adapters/node-world-projection.mjs';
import { contentRevision } from '../lib/content-revision.mjs';
import { createLeselangService } from '../lib/leselang-service.mjs';
import { createNodeLeselangRuntime } from '../lib/leselang-runtime.mjs';
import { getLeselangTool } from '../lib/leselang-tool.mjs';
import { serve, request } from './helpers.mjs';
import { previewEnvironment } from './helpers/scene-preview-environment.mjs';

const load = async file => JSON.parse(await fs.readFile(new URL(file, import.meta.url), 'utf8'));
const seed = await load('./fixtures/predecessor/v3.json');
const golden = await load('./fixtures/scene-model/legacy-plan-v1.json');
const { scene: objectId, second: definitionId } = golden.ids;
const inherited = '11111111-1111-4111-8111-111111111111', local = '22222222-2222-4222-8222-222222222222';
const scenePath = 'documents/scenes/twins.json', projectionPath = 'documents/projections/traveler.json';
const serialize = scene => '\uFEFF' + JSON.stringify(scene, null, 2).replaceAll('\n', '\r\n') + '\r\n';
const worker = process.env.VIENTO_LESELANG_TEST_WORKER;

test('scene queries reject non-scalar fields, undeclared keys and missing identities before reading files', async () => {
  const query = createWorldQueryService('', { readSnapshot: () => assert.fail('unexpected snapshot') });
  const base = { command: 'scene.actor_field', objectId, instanceId: inherited };
  for (const args of [base, { ...base, field: '/size/1' }, { ...base, field: ['size'] },
    { ...base, field: 'size/2' }, { ...base, field: 'position', instanceId: '0' },
    { ...base, field: 'speed', sourcePath: scenePath }, { ...base, command: 'scene.instances' },
    { command: 'scene.instances', objectId: scenePath }, { command: 'scene.instances' }]) {
    await assert.rejects(query(args), { errorCode: 'world_query_invalid' });
  }
  const edit = { ...base, command: 'scene.actor_field_preview', field: 'speed', action: 'set' };
  const rev = { expectedRevision: 'sha256:' + 'b'.repeat(64) };
  for (const args of [{ ...edit, value: '12' }, { ...edit, ...rev }, { ...edit, ...rev, value: 12 },
    { ...edit, ...rev, action: 'inherit', value: '' }, { ...edit, ...rev, action: 'apply', value: '12' },
    { ...edit, ...rev, field: 'size', value: '12' }, { ...edit, ...rev, field: 'position', action: 'inherit' },
    { ...edit, ...rev, value: '2', content: 'a draft' }]) {
    await assert.rejects(query(args), { errorCode: 'world_query_invalid' });
  }
});
const native = { skip: !worker || !path.isAbsolute(worker) ? 'Requires VIENTO_LESELANG_TEST_WORKER for the Rust VM.' : false };

async function revisions(root) {
  const result = {};
  for (const entry of await fs.readdir(root, { recursive: true, withFileTypes: true })) if (entry.isFile()) {
    const file = path.join(entry.parentPath, entry.name);
    result[path.relative(root, file).split(path.sep).join('/')] = contentRevision(await fs.readFile(file));
  }
  return result;
}

async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-world-scene-field-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  for (const [name, text] of Object.entries(seed.files)) {
    const file = path.join(root, name);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, text);
  }
  const query = createWorldQueryService(root), execute = createWorldCommandService(root);
  async function create(command, objectId, sourcePath, content) {
    const { worldId, revision } = await query({ command: 'world.inspect' });
    await execute({ command, objectId, sourcePath, content, documentType: 'character', mode: 'apply',
      worldId, baseRevision: revision, actorRef: { kind: 'tool', id: 'world-scene-field-test' } });
  }
  // The seed already registers the golden OC and uses the first projection ID for a story.
  const original = id => golden.observed.source.documents.find(row => row.record.id === id).content;
  const projection = original(golden.ids.first).replace(golden.ids.image, '');
  await create('projection.create', definitionId, projectionPath, projection);
  const scene = JSON.parse(original(objectId).replace(/^\uFEFF/, ''));
  scene.schemaVersion = 2;
  scene.actors = [
    { ...scene.actors[0], objectId: definitionId, instanceId: inherited },
    { ...scene.actors[1], objectId: definitionId, instanceId: local, size: [80, 60], speed: 160 },
  ];
  await create('scene.create', objectId, scenePath, serialize(scene));
  return { root, query, scene, projection };
}

const list = view => ({ command: 'scene.instances', objectId, expectedRevision: view.revision });
const read = (view, instanceId, field) => ({ ...list(view), command: 'scene.actor_field', instanceId, field });
const preview = (view, instanceId, field, value) => ({ ...read(view, instanceId, field), command: 'scene.actor_field_preview',
  ...(value === undefined ? { action: 'inherit' } : { action: 'set', value }) });
async function cli(root, { command, expectedRevision, instanceId, field, action, value }) {
  const { stdout } = await promisify(execFile)(process.execPath, [fileURLToPath(new URL('../world.mjs', import.meta.url)),
    '--root', root, '--command', command, '--object', objectId, '--revision', expectedRevision,
    ...(instanceId ? ['--instance', instanceId, '--field', field] : []), ...(action ? ['--action', action] : []),
    ...(value === undefined ? [] : ['--value', value])]);
  return JSON.parse(stdout);
}

test('World and CLI keep equal values tied to the saved instance and original UTF-16 token across reordering', async t => {
  const { root, query, scene, projection } = await fixture(t), before = await revisions(root);
  const { worldId, revision } = await query(), pin = { worldId, revision, objectId, sourceRevision: before[scenePath] };
  const directory = await query(list(pin));
  assert.deepEqual(directory, { ...pin, instanceIds: [inherited, local] });
  assert.deepEqual(await cli(root, list(pin)), directory);
  for (const [instanceId, field, origin, value, propertyPath, token] of [
    [inherited, 'speed', 'projection', 160, '/configuration/speed', '1.6e2'],
    [local, 'speed', 'override', 160, '/actors/1/speed', '160'],
    [inherited, 'size/0', 'projection', 80, '/configuration/width', '80'],
    [inherited, 'size/1', 'projection', 60, '/configuration/height', '60'],
    [local, 'size/0', 'override', 80, '/actors/1/size/0', '80'],
    [local, 'size/1', 'override', 60, '/actors/1/size/1', '60'],
    [inherited, 'imageResourceId', 'projection', null, '/configuration/image', '""'],
    [local, 'imageResourceId', 'cleared', null, '/actors/1/imageResourceId', 'null'],
  ]) {
    const request = read(pin, instanceId, field), result = await query(request);
    const projected = origin === 'projection', sourcePath = projected ? projectionPath : scenePath;
    const text = projected ? projection : serialize(scene);
    const sourceRange = locateJsonSource(parseJsonSource(text), propertyPath);
    assert.deepEqual(result, { ...pin, instanceId, definitionId, field, origin, value,
      location: { objectId: projected ? definitionId : objectId, sourcePath, sourceRevision: before[sourcePath], propertyPath, sourceRange } });
    assert.equal(sourceRange.encoding, 'utf-16');
    assert.equal(text.slice(sourceRange.start, sourceRange.end), token);
    if (field === 'speed' || field === 'size/1') assert.deepEqual(await cli(root, request), result);
  }
  const position = await query(read(pin, inherited, 'position'));
  assert.equal(position.origin, 'scene');
  assert.deepEqual(position.value, [100.25, 200]);
  const size = await query(read(pin, inherited, 'size'));
  assert.deepEqual(size.value, [80, 60]);
  assert.equal(size.location.sourceRange.propertyPath, '/configuration');
  assert.equal(size.location.sourceRange.exact, false);
  assert.deepEqual(await revisions(root), before);

  scene.actors.reverse();
  const moved = serialize(scene);
  await fs.writeFile(path.join(root, scenePath), moved);
  await assert.rejects(query(list(pin)), { errorCode: 'world_revision_conflict' });
  await assert.rejects(cli(root, read(pin, local, 'speed')), error => JSON.parse(error.stderr).errorCode === 'world_revision_conflict');
  const next = await query(), current = await query(read(next, local, 'speed'));
  assert.deepEqual((await query(list(next))).instanceIds, [local, inherited]);
  assert.equal(current.location.propertyPath, '/actors/0/speed');
  assert.equal(current.sourceRevision, contentRevision(moved));
  assert.deepEqual(await cli(root, read(next, local, 'speed')), current);
  assert.deepEqual(await revisions(root), { ...before, [scenePath]: contentRevision(moved) });
});

test('a preview predicts one local declaration or its removal without changing the saved World', async t => {
  const { root, query, scene } = await fixture(t), view = await query(), before = await revisions(root);
  const descriptor = view.commands.find(row => row.id === 'scene.actor_field_preview');
  assert.deepEqual(descriptor.effects, []); assert.deepEqual(descriptor.requiredCapabilities, ['world.read']);
  assert.ok(descriptor.inputSchema.required.includes('expectedRevision'));
  assert.equal(await query.sceneFieldEditAvailable(), true);
  for (const [instanceId, raw, origin, nextOrigin, changed] of [
    [inherited, '1.6e2', 'projection', 'override', true], [inherited, undefined, 'projection', 'projection', false],
    [local, '160.0', 'override', 'override', false], [local, undefined, 'override', 'projection', true],
    [inherited, '0', 'projection', 'override', true], [local, '37.5', 'override', 'override', true],
  ]) {
    const input = preview(view, instanceId, 'speed', raw), candidate = structuredClone(scene);
    const index = instanceId === inherited ? 0 : 1;
    if (raw === undefined) delete candidate.actors[index].speed;
    else candidate.actors[index].speed = Number(raw);
    const receipt = await query(input);
    assert.deepEqual(receipt, { worldId: view.worldId, revision: view.revision, objectId, sourceRevision: before[scenePath],
      instanceId, definitionId, field: 'speed', action: input.action, propertyPath: '/actors/' + index + '/speed',
      before: { origin, value: 160 }, after: { origin: nextOrigin, value: raw === undefined ? 160 : Number(raw) },
      afterSourceRevision: contentRevision(serialize(candidate)), changed });
  }
  for (const [field, raw] of [['speed', '0x20'], ['speed', '2001'], ['speed', '-1'], ['speed', '1e-999'],
    ['speed', ' '], ['color', '#abc'], ['controls', 'jump']]) {
    await assert.rejects(query(preview(view, inherited, field, raw)), { errorCode: 'scene_field_edit_invalid' });
  }
  assert.deepEqual(await revisions(root), before);
  const input = preview(view, inherited, 'controls', 'none');
  scene.actors.reverse();
  await fs.writeFile(path.join(root, scenePath), serialize(scene));
  await assert.rejects(query(input), { errorCode: 'world_revision_conflict' });
  const moved = await query({ ...input, expectedRevision: (await query()).revision });
  assert.equal(moved.propertyPath, '/actors/1/controls');
  assert.deepEqual(moved.after, { value: 'none', origin: 'override' });
});

test('matching labels on an injected snapshot do not substitute for the original scene bytes', async t => {
  const { root } = await fixture(t), observed = await readWorldSnapshot(root);
  const query = createWorldQueryService(root, { readSnapshot: () => observed }), view = await query();
  const doc = observed.source.documents.find(row => row.record.id === objectId);
  doc.content = doc.content.replace('"speed": 160', '"speed": 333');
  assert.notEqual(contentRevision(doc.content), doc.sourceRevision);
  await assert.rejects(query(preview(view, inherited, 'speed', '37.5')), { errorCode: 'scene_field_edit_conflict' });
});

test('HTTP reads the same saved bindings as the CLI and refuses duplicate fields and stale revisions', async t => {
  const { root, query, scene } = await fixture(t);
  const app = fileURLToPath(new URL('../../', import.meta.url));
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-http-field-'));
  t.after(() => fs.rm(temp, { recursive: true, force: true }));
  const base = await serve(t, app, previewEnvironment(app, root, temp));
  const get = (args, extra = '') => request(base, '/api/world?' + new URLSearchParams(args) + extra);
  const view = await query(), start = await revisions(root);
  for (const args of [list(view), read(view, inherited, 'size/1'), read(view, local, 'imageResourceId'),
    preview(view, inherited, 'color', '#Aa990080'), preview(view, local, 'speed'), preview(view, local, 'controls', 'none')]) {
    const response = await get(args);
    assert.equal(response.status, 200);
    assert.deepEqual(response.data, await cli(root, args));
  }
  const args = read(view, inherited, 'speed');
  for (const [query, suffix, status, errorCode] of [
    [args, '&field=color', 400, 'world_query_invalid'],
    [preview(view, local, 'speed', '0'), '&value=1', 400, 'world_query_invalid'],
    [preview(view, local, 'color', 'red'), '', 422, 'scene_field_edit_invalid'],
    [{ ...args, instanceId: definitionId }, '', 404, 'scene_instance_missing'],
    [{ ...args, objectId: definitionId }, '', 422, 'scene_field_unavailable'],
  ]) {
    const response = await get(query, suffix);
    assert.deepEqual([response.status, response.data.errorCode], [status, errorCode]);
  }
  assert.deepEqual(await revisions(root), start);
  await fs.writeFile(path.join(root, scenePath), serialize({ ...scene, title: 'Another revision' }));
  const stale = await get(args);
  assert.deepEqual([stale.status, stale.data.errorCode], [409, 'world_revision_conflict']);
  assert.equal((await get(preview(view, local, 'speed'))).status, 409);
});

test('Rust VM reads the same saved fields and rejects a stale World after a projection-only edit', native, async t => {
  const { root, query, projection, scene } = await fixture(t), before = await revisions(root);
  const service = createLeselangService({ queryWorld: query, executeWorldCommand: () => assert.fail('Unexpected author command'),
    runtime: createNodeLeselangRuntime({ resolveTool: () => getLeselangTool({ executable: worker }) }) });
  t.after(() => service.dispose());
  async function run(view, instanceId, field) {
    const result = await service.run({ scope: 'object-actions', expectedWorldId: view.worldId, expectedRevision: view.revision,
      source: instanceId
        ? 'fn main(scene: string, actor: string, key: string) = studio.scene.actor_field(scene_object_id: scene, instance_id: actor, field: key)'
        : 'fn main(scene: string) = studio.scene.instances.page(scene_object_id: scene, offset: 0)',
      arguments: instanceId ? { scene: objectId, actor: instanceId, key: field } : { scene: objectId } });
    assert.equal(result.status, 'verified');
    assert.equal(result.report.effects, 1);
    assert.deepEqual(result.proposals, []);
    return instanceId ? JSON.parse(result.report.result.value) : result.report.result.value;
  }
  const view = await query();
  assert.deepEqual(await run(view), (await query(list(view))).instanceIds);
  async function vmPreview(snapshot, instance, field, raw) {
    const input = preview(snapshot, instance, field, raw);
    const set = input.action === 'set';
    const result = await service.run({ scope: 'object-actions', expectedWorldId: snapshot.worldId, expectedRevision: snapshot.revision,
      source: set
        ? 'fn main(scene: string, actor: string, key: string, value: string) = studio.scene.preview_set(scene_object_id: scene, instance_id: actor, field: key, value: value)'
        : 'fn main(scene: string, actor: string, key: string) = studio.scene.preview_inherit(scene_object_id: scene, instance_id: actor, field: key)',
      arguments: { scene: objectId, actor: instance, key: field, ...(set && { value: raw }) } });
    assert.equal(result.status, 'verified'); assert.equal(result.report.effects, 1); assert.deepEqual(result.proposals, []);
    const receipt = JSON.parse(result.report.result.value);
    assert.deepEqual(receipt, await query(input));
    return receipt;
  }
  for (const [id, key, value] of [[inherited, 'speed', '160'], [inherited, 'color', '#226688'],
    [local, 'controls', 'none'], [local, 'speed'], [inherited, 'speed']]) {
    assert.equal((await vmPreview(view, id, key, value)).changed, value !== undefined || id === local);
  }
  const invalidEdit = error => error.errorCode === 'leselang_execution_failed'
    && error.payload?.diagnostics?.[0]?.code === 'leselang_scene_field_edit_invalid';
  await assert.rejects(vmPreview(view, local, 'speed', '-1'), invalidEdit);
  for (const instanceId of [inherited, local]) {
    for (const field of ['position', 'size', 'size/0', 'size/1', 'color', 'speed', 'controls', 'imageResourceId']) {
      assert.deepEqual(await run(view, instanceId, field), await query(read(view, instanceId, field)));
    }
  }
  assert.deepEqual(await revisions(root), before);
  const changed = projection.replace('1.6e2', '1.7e2');
  await fs.writeFile(path.join(root, projectionPath), changed);
  await assert.rejects(run(view, inherited, 'speed'), { errorCode: 'leselang_world_changed' });
  await assert.rejects(vmPreview(view, local, 'speed'), { errorCode: 'leselang_world_changed' });
  const next = await query(), updated = await run(next, inherited, 'speed');
  assert.deepEqual((await vmPreview(next, local, 'speed')).after, { origin: 'projection', value: 170 });
  assert.equal(updated.value, 170);
  assert.equal(updated.sourceRevision, before[scenePath]);
  assert.equal(updated.location.sourceRevision, contentRevision(changed));
  assert.deepEqual(updated, await query(read(next, inherited, 'speed')));
  assert.deepEqual(updated, await cli(root, read(next, inherited, 'speed')));
  assert.equal((await run(next, local, 'speed')).value, 160);
  assert.deepEqual(await revisions(root), { ...before, [projectionPath]: contentRevision(changed) });

  // The same empty image now has no declaration. Only the actor is a real source anchor.
  delete scene.actors[1].useProjectionDefaults;
  delete scene.actors[1].imageResourceId;
  const explicit = serialize(scene);
  await fs.writeFile(path.join(root, scenePath), explicit);
  const current = await query(), unset = await run(current, local, 'imageResourceId');
  await assert.rejects(vmPreview(current, local, 'speed'), invalidEdit);
  assert.deepEqual((await vmPreview(current, local, 'speed', '185')).after, { origin: 'scene', value: 185 });
  assert.deepEqual(unset, await query(read(current, local, 'imageResourceId')));
  assert.equal(unset.origin, 'unset');
  assert.equal(unset.value, null);
  assert.equal(unset.location.sourceRange.exact, false);
  assert.equal(unset.location.sourceRange.propertyPath, '/actors/1');
  assert.deepEqual(await revisions(root), { ...before, [projectionPath]: contentRevision(changed), [scenePath]: contentRevision(explicit) });
});
