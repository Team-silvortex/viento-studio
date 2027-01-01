import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import '../adapters/node-studio-core.mjs';
import { createWorldCommandService } from '../adapters/node-world-commands.mjs';
import { createWorldQueryService } from '../adapters/node-world-projection.mjs';
import { canonicalJson, createWorldProjection } from '../../engine/world-projection.mjs';
import { querySceneField } from '../../engine/world-scene-field.mjs';
import { write } from './helpers.mjs';

const golden = JSON.parse(await readFile(new URL('./fixtures/scene-model/legacy-plan-v1.json', import.meta.url), 'utf8'));
const { first, second, core, scene } = golden.ids;
const id = n => '11111111-1111-4111-8111-' + String(n).padStart(12, '0');
const digest = str => createHash('sha256').update(str).digest('hex');
const revision = str => 'sha256:' + digest(str);
const doc = (source, key) => source.documents.find(d => d.record?.id === key);
const json = d => JSON.parse(d.content.replace(/^\uFEFF/, ''));
const all = ['color', 'controls', 'height', 'image', 'speed', 'width'];
const actor = n => ({ objectId: first, position: [10, 20], useProjectionDefaults: true, instanceId: id(n) });
const fixture = () => {
  const source = structuredClone(golden.observed.source);
  source.workspace.version = 3;
  source.definition = { documentTypes: [{ id: 'document', label: 'Document' }] };
  return source;
};
const observe = async source => ({ source, projection: await createWorldProjection(source, { digest }) });
const read = async (observed, objectId = first, expectedRevision = observed.projection.world.revision) =>
  querySceneField(observed, { command: 'scene.projection_uses', objectId, expectedRevision }, { digest });

function add(source, n, content) {
  const sourcePath = 'documents/other/' + n + '.JSON';
  const record = { ...structuredClone(doc(source, scene).record), id: id(n), sourcePath };
  const row = { sourcePath, record, content, sourceRevision: content === null ? null : revision(content) };
  source.documents.push(row);
  return row;
}
function addScene(source, n, actors, extra) {
  return add(source, n, JSON.stringify({ ...json(doc(source, scene)), schemaVersion: 2, actors, ...extra }));
}
function remap(source, change) {
  const d = doc(source, first), value = json(d);
  change(value.template.snapshot, value.configuration);
  value.template.digest = revision(canonicalJson(value.template.snapshot));
  d.content = JSON.stringify(value); d.sourceRevision = revision(d.content);
}

test('saved v1–v3 instances use actual declarations across scenes, including identical IDs and fully local actors', async () => {
  const source = fixture(), base = doc(source, scene);
  const twins = addScene(source, 1, [
    actor(8), { ...actor(9), speed: 160, imageResourceId: null }, { ...actor(10), objectId: second },
  ]);
  const grouped = addScene(source, 2, [{ ...actor(8), groupId: id(11), useProjectionDefaults: false,
    speed: 160, color: '#112233', controls: 'none', size: [80, 60] }],
  { schemaVersion: 3, groups: [{ groupId: id(11), name: 'Group' }] });
  const legacy = add(source, 3, base.content);
  addScene(source, 4, [{ ...actor(12), objectId: second }]); // stale link to first remains
  const observed = await observe(source), before = structuredClone(observed);
  const row = (d, instanceId, keys, actorIndex = 0) => ({ sceneId: d.record.id, sceneRevision: d.sourceRevision, actorIndex, instanceId, keys });
  assert.deepEqual(await read(observed), {
    worldId: observed.projection.world.id, revision: observed.projection.world.revision,
    objectId: first, sourceRevision: doc(source, first).sourceRevision, unresolved: 0, limited: false,
    instances: [row(base, first, all), row(twins, id(8), all), row(twins, id(9), ['color', 'controls', 'height', 'width'], 1),
      row(grouped, id(8), []), row(legacy, first, all)],
  });
  assert.deepEqual((await read(observed, second)).instances[0], row(base, second, [], 1));
  assert.deepEqual(observed, before);
});

test('a saved scene can drop its last occurrence without dropping the old link', async () => {
  const source = fixture(), d = doc(source, scene), value = json(d);
  const before = await read(await observe(source));
  assert.equal(before.instances.length, 1);
  value.actors = value.actors.filter(a => a.objectId !== first);
  d.content = JSON.stringify(value); d.sourceRevision = revision(d.content);
  const after = await read(await observe(source));
  assert.notEqual(after.revision, before.revision);
  assert.deepEqual(after.instances, []); assert.equal(after.unresolved, 0); assert.equal(after.limited, false);
});

test('use custom keys once per occurrence, including an empty mapped image and a number shared with width', async () => {
  const source = fixture();
  remap(source, (snapshot, configuration) => {
    snapshot.fields.find(f => f.id === 'speed').id = 'pace_2';
    snapshot.runtime.width = snapshot.runtime.speed = 'pace_2';
    configuration.pace_2 = configuration.speed; delete configuration.speed;
    configuration.image = '';
  });
  addScene(source, 1, [{ ...actor(8), speed: 160 }, { ...actor(9), size: [160, 60], imageResourceId: null },
    { ...actor(10), size: [160, 60], speed: 160 }]);
  const result = await read(await observe(source));
  assert.equal(result.unresolved, 0);
  assert.deepEqual(result.instances.map(r => r.keys), [
    ['color', 'controls', 'height', 'image', 'pace_2'], ['color', 'controls', 'height', 'image', 'pace_2'],
    ['color', 'controls', 'pace_2'], ['color', 'controls', 'image'],
  ]);
});

test('report unknown records separately without counting recipes, valid unrelated JSON or unregistered files', async () => {
  const source = fixture();
  add(source, 1, '{');
  add(source, 2, null);
  add(source, 3, '{"format":"viento-scene2d","f\\u006frmat":"other"}');
  addScene(source, 4, [actor(8), actor(8)]);
  addScene(source, 5, [actor(8)]).record.relations = [];
  add(source, 6, '{"format":"viento-scene-composition","actors":[{}]}');
  add(source, 7, '{"format":"other","actors":[]}');
  add(source, 8, '{').record = null;
  addScene(source, 9, [actor(7)]).record = null;
  const result = await read(await observe(source));
  assert.equal(result.unresolved, 5);
  assert.equal(result.limited, false);
  assert.deepEqual(result.instances.map(r => r.sceneId), [scene]);
});

test('require a saved, valid runtime projection and a matching World and source revision', async () => {
  const source = fixture(), observed = await observe(source);
  for (const objectId of [core, scene]) await assert.rejects(read(observed, objectId), { errorCode: 'scene_field_unavailable' });
  await assert.rejects(read(observed, first, revision('stale')), { errorCode: 'world_revision_conflict' });
  const target = doc(source, first), saved = target.content;
  target.content += ' ';
  await assert.rejects(read(observed), { errorCode: 'world_read_conflict' });
  target.content = saved;
  doc(source, scene).content = '{}';
  await assert.rejects(read(observed), { errorCode: 'world_read_conflict' });
  const plain = fixture();
  remap(plain, snapshot => { delete snapshot.runtime; });
  await assert.rejects(read(await observe(plain)), { errorCode: 'scene_field_unavailable' });
});

test('512 rows are complete when exact, while further matching rows set limited', async () => {
  const source = fixture();
  for (let n = 1; n <= 4; n++) addScene(source, n, Array.from({ length: n === 4 ? 127 : 128 }, (_, i) => actor(i + 8)));
  const exact = await read(await observe(source));
  assert.equal(exact.instances.length, 512); assert.equal(exact.limited, false);
  addScene(source, 5, [actor(9)]);
  const extra = await read(await observe(source));
  assert.deepEqual(extra.instances, exact.instances); assert.equal(extra.limited, true);
});

test('document and UTF-8 scan limits never turn unvisited scenes into a complete zero', async () => {
  const observed = await observe(fixture());
  const before = observed.source.documents;
  for (const pending of [
    Array.from({ length: 1024 }, (_, n) => ({ record: { id: id(n) }, sourcePath: n + '.json', content: '{}', sourceRevision: revision('{}') })),
    [{ record: { id: id(1) }, sourcePath: 'large.json', content: JSON.stringify('界'.repeat(2_800_000)) }],
  ]) {
    observed.source.documents = [...pending, ...before];
    const result = await read(observed);
    assert.deepEqual(result.instances, []); assert.equal(result.unresolved, 0); assert.equal(result.limited, true);
  }
});

async function savedProject(t) {
  const base = await mkdtemp(join(tmpdir(), 'viento-projection-uses-')), root = join(base, 'workspace');
  t.after(() => rm(base, { recursive: true, force: true }));
  const seed = JSON.parse(await readFile(new URL('./fixtures/predecessor/v3.json', import.meta.url)));
  for (const [path, content] of Object.entries(seed.files)) await write(root, path, content);
  const query = createWorldQueryService(root), execute = createWorldCommandService(root);
  async function create(command, objectId, sourcePath, content) {
    const { worldId, revision: baseRevision } = await query();
    await execute({ command, mode: 'apply', worldId, baseRevision, objectId, sourcePath, documentType: 'character',
      content, actorRef: { kind: 'tool', id: 'projection-uses-test' } });
  }
  // The seed already registers the source character and uses the first projection ID for a story.
  const projection = doc(golden.observed.source, first).content.replace(golden.ids.image, '');
  await create('projection.create', second, 'documents/projections/guide.json', projection);
  const scenePath = 'documents/scenes/guides.json', guide = { ...actor(8), objectId: second };
  const value = { ...json(doc(golden.observed.source, scene)), schemaVersion: 2,
    actors: [guide, { ...guide, instanceId: id(9), speed: 160 }] };
  await create('scene.create', scene, scenePath, JSON.stringify(value));
  const { revision: expectedRevision } = await query();
  const expected = await query({ command: 'scene.projection_uses', objectId: second, expectedRevision });
  assert.deepEqual(expected.instances.map(row => row.keys), [all, all.filter(key => key !== 'speed')]);
  const changeScene = () => write(root, scenePath, JSON.stringify({ ...value, actors: value.actors.slice(1) }));
  return { base, root, query, expectedRevision, expected, changeScene };
}

test('World CLI returns the Node projection usage directory and rejects the old revision after a scene-only edit', async t => {
  const { root, query, expectedRevision, expected, changeScene } = await savedProject(t);
  const cli = () => promisify(execFile)(process.execPath, [fileURLToPath(new URL('../world.mjs', import.meta.url)),
    '--root', root, '--command', 'scene.projection_uses', '--object', second, '--revision', expectedRevision]);
  assert.deepEqual(JSON.parse((await cli()).stdout), expected);
  await changeScene();
  const { revision: currentRevision } = await query();
  assert.notEqual(currentRevision, expectedRevision);
  await assert.rejects(cli(), error => {
    assert.equal(error.code, 1); assert.equal(error.stdout, '');
    const failure = JSON.parse(error.stderr);
    assert.equal(failure.errorCode, 'world_revision_conflict');
    assert.equal(failure.expectedRevision, expectedRevision);
    assert.equal(failure.currentRevision, currentRevision);
    return true;
  });
});

test('CLI can only pin a World run once and cannot add proposal permission to discovery', async () => {
  const { runLeselang } = await import('../leselang.mjs');
  const root = ['--root', 'unused'], pin = ['--expected-revision', revision('saved')];
  const source = ['--source', 'unused.lese'];
  await assert.rejects(runLeselang([...root, '--catalog', ...pin]), /Catalog does not accept/);
  await assert.rejects(runLeselang([...root, ...source, ...pin, '--expected-revision=' + revision('edited')]), /single --expected-revision/);
  await assert.rejects(runLeselang([...root, ...source, ...pin, '--scope', 'unknown']), /Use --root for World/);
  await assert.rejects(runLeselang([...root, ...source, ...pin, '--scope', 'object-actions', '--allow-proposals']), /read-only/);
});

const worker = process.env.VIENTO_LESELANG_TEST_WORKER;
test('Lese CLI carries the usage directory revision into a default World read even when only a scene changes',
  { skip: worker && isAbsolute(worker) ? false : 'Requires VIENTO_LESELANG_TEST_WORKER for the native Rust VM.' }, async t => {
    const { base, root, query, expectedRevision, expected, changeScene } = await savedProject(t);
    const run = (...args) => promisify(execFile)(process.execPath, [fileURLToPath(new URL('../leselang.mjs', import.meta.url)),
      '--root', root, ...args], { env: { ...process.env, VIENTO_LESELANG_WORKER: worker } });
    const inspect = async (...args) => {
      const result = JSON.parse((await run(...args)).stdout);
      assert.equal(result.status, 'verified');
      assert.deepEqual(result.proposals, []);
      return result.report.result.value;
    };
    const pin = ['--expected-revision', expectedRevision];
    const source = ['--source', join(base, 'read.lese'), '--arg', 'object=' + second];
    await write(base, 'read.lese', 'fn main(object: string) = studio.scene.projection_uses.page(projection_object_id: object, offset: 0)');
    const [header, ...instances] = (await inspect('--scope', 'object-actions', ...pin, ...source)).map(row => JSON.parse(row));
    assert.deepEqual(instances, expected.instances);
    await write(base, 'read.lese', 'fn main(object: string, key: string) = studio.property.read(object_id: object, property_path: key)');
    const scalar = [...source, '--arg', 'key=' + header.propertyPaths.speed];
    assert.equal(await inspect(...pin, ...scalar), '1.6e2');
    assert.equal((await query()).revision, expectedRevision);
    await changeScene();
    await assert.rejects(run(...pin, ...scalar), error => JSON.parse(error.stderr).errorCode === 'leselang_world_changed');
    const { revision: refreshed } = await query();
    assert.notEqual(refreshed, expectedRevision);
    assert.equal(await inspect('--expected-revision', refreshed, ...scalar), '1.6e2');
  });
