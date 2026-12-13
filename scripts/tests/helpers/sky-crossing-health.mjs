// Assemble a portable integration fixture from two saved Studio author runs.
// Keep the original workspaces, including the first course, byte-for-byte intact.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listScriptStarters } from '../../../engine/script-authoring.mjs';
import { transactionHash as hash } from '../../lib/world-transaction-state.mjs';
import { fingerprint, json } from './world-behavior-create-fixture.mjs';

const previous = fileURLToPath(new URL('../../../docs/test-results/platformer-course/', import.meta.url));
const gallery = fileURLToPath(new URL('../../../examples/topdown-collect/', import.meta.url));
const id = n => '8ad1c552-60d0-4e6d-85bc-' + String(n).padStart(12, '0');
const resource = n => 'c011ec70-2026-4113-8113-' + String(n).padStart(12, '0');
const meta = key => 'metadata/documents/' + key + '.json';
const reference = (targetId, slot = '', kind = 'references') => ({ kind, targetId, slot });
const read = async file => JSON.parse(await fs.readFile(file, 'utf8'));

export async function assembleHealthCourse(browser, binary, work) {
  const evidence = await read(path.join(browser, 'browser.json')), source = path.join(browser, 'author');
  assert.equal(evidence.status, 'passed');
  assert.deepEqual(await fingerprint(source), evidence.author);
  const parent = path.join(work, 'original');
  await fs.mkdir(parent);
  const archive = path.join(previous, 'Sky Crossing.viento.zip');
  const expected = (await read(path.join(previous, 'verification.json'))).evidenceSha256[path.basename(archive)];
  assert.equal(hash(await fs.readFile(archive)), 'sha256:' + expected);
  const original = await fs.realpath(JSON.parse(execFileSync(binary, ['import', archive, parent], { timeout: 30000 })).root);
  assert.equal(path.dirname(original), await fs.realpath(parent));
  const root = path.join(work, 'author');
  await fs.cp(original, root, { recursive: true, filter: file => path.basename(file) !== '.viento' });
  const get = name => read(path.join(root, name));
  async function put(name, value) {
    const file = path.join(root, name);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, typeof value === 'string' || Buffer.isBuffer(value) ? value : json(value));
  }
  const { scene, assembly, script, behavior } = evidence;
  const level = await get(scene.file), runner = level.actors[0], player = runner.instanceId;
  const health = (await read(path.join(source, behavior.file))).bindings[0];
  assert.equal(health.instanceId, player);
  assert.equal(health.implementation.sourceObjectId, script.id);
  const settings = health.parameters;
  assert.equal(settings.max_health, 2);
  assert.equal(settings.damage, 1);
  const starters = new Map(listScriptStarters().map(item => [item.id, item.content]));
  const healthSource = await fs.readFile(path.join(source, script.file), 'utf8');
  assert.equal(healthSource, starters.get('godot-character-health'));
  await put(script.file, healthSource);
  await put(meta(script.id), await read(path.join(source, meta(script.id))));
  const registration = await get(meta(scene.id));
  const related = (slot, kind) => registration.relations.find(r => kind ? r.kind === kind : r.slot === slot).targetId;
  const behaviorId = related('', 'behavior'), behaviorMeta = await get(meta(behaviorId));
  const behaviors = await get(behaviorMeta.sourcePath), course = behaviors.bindings[0];
  assert.equal(course.instanceId, player);
  const physicsMeta = await get(meta(related('physics2d'))), physics = await get(physicsMeta.sourcePath);
  const add = async (key, file, content, relations = [], assetBindings = []) => {
    await put(file, content);
    await put(meta(key), { ...registration, id: key, sourcePath: file, relations, assetBindings });
  };
  const bind = (n, instanceId, sourceObjectId, parameters) => ({
    bindingId: id(n), instanceId, implementation: { ...health.implementation, sourceObjectId }, parameters, events: [],
  });
  for (const [n, starter] of [[1, 'physics-sensor'], [2, 'project-event-audio'], [3, 'project-animation-event'],
    [4, 'event-scene-switch'], [5, 'project-menu']]) {
    const text = starters.get('godot-' + starter);
    assert.ok(text);
    await add(id(n), 'documents/scripts/' + starter + '.txt', text);
  }

  // Reuse original CC0 resources, registrations and the HUD state bindings.
  for (const n of [200, 203, 207]) {
    const name = 'metadata/assets/' + resource(n) + '.json', asset = await read(path.join(gallery, name));
    const file = 'assets/' + asset.location.path, bytes = await fs.readFile(path.join(gallery, file));
    assert.equal(hash(bytes), 'sha256:' + asset.content.sha256);
    await put(name, asset);
    await put(file, bytes);
  }
  const runnerMeta = await get(meta(runner.objectId));
  runnerMeta.assetBindings.push({ assetId: resource(200), role: 'image' });
  await put(meta(runner.objectId), runnerMeta);
  Object.assign(runner, { imageResourceId: resource(200), color: '#ffffff', size: [48, 48] });
  const hazard = id(10), spikes = id(11), loss = id(12), menuActor = id(13);
  await add(hazard, 'documents/definitions/hazard.md', '# Spikes\n\nLose one point on entry. Jump over the spikes to avoid damage.\n',
    [], [{ assetId: resource(203), role: 'image' }]);
  level.actors.push({ objectId: hazard, instanceId: spikes, position: [195, 418], size: [54, 48],
    color: '#ffffff', speed: 0, controls: 'none', imageResourceId: resource(203) });
  physics.bodies.push({ id: id(14), instanceId: spikes, kind: 'sensor', layer: 2, mask: 1, offset: [0, 4],
    shape: { kind: 'box', size: [32, 24] } });
  await put(physicsMeta.sourcePath, physics);
  await put(scene.file, level);

  const baseHud = await read(path.join(gallery, 'documents/hud/level.json'));
  const label = baseHud.elements.find(e => e.content?.key === 'health'), bar = baseHud.elements.find(e => e.kind === 'bar');
  Object.assign(label, { anchor: 'top-right', offset: [-24, 12], size: [170, 26], color: '#e9f5ffff',
    content: { ...label.content, key: settings.health_key, prefix: 'Health   ', suffix: ' / 2' } });
  Object.assign(bar, { key: settings.health_key, offset: [-24, 44], size: [170, 14], max: 2, fallback: 2,
    fillColor: '#7ce5ba', backgroundColor: '#533549' });
  await add(id(20), 'documents/hud/health.json', { ...baseHud, sceneObjectId: scene.id, elements: [label, bar] }, [reference(scene.id, 'scene')]);
  const track = id(21), clip = id(22);
  await add(id(23), 'documents/audio/hurt.json', { format: 'viento-scene-audio', schemaVersion: 1, sceneObjectId: scene.id,
    tracks: [{ id: track, resourceId: resource(207), role: 'effect', volume: 0.45, loop: false }], cues: [] },
  [reference(scene.id, 'scene')], [{ assetId: resource(207), role: 'audio' }]);
  const keys = rows => rows.map(([atSeconds, value]) => ({ atSeconds, value }));
  await add(id(24), 'documents/animations/hurt.json', { format: 'viento-scene-animation', schemaVersion: 4,
    playbackScope: 'instance', sceneObjectId: scene.id, durationSeconds: 0.6, loop: false,
    clips: [{ id: clip, name: 'Hurt', startSeconds: 0, endSeconds: 0.6, loop: false }],
    tracks: [{ id: id(25), instanceId: player, property: 'scale2d', interpolation: 'linear',
      keyframes: keys([[0, [1, 1]], [0.09, [1.2, 0.72]], [0.19, [0.94, 1.12]], [0.33, [1, 1]], [0.6, [1, 1]]]) },
    { id: id(26), instanceId: player, property: 'opacity', interpolation: 'linear',
      keyframes: keys([[0, 1], [0.12, 0.4], [0.23, 1], [0.34, 0.4], [0.46, 1], [0.6, 1]]) }] }, [reference(scene.id, 'scene')]);
  registration.relations.push(reference(hazard), reference(id(20), 'hud2d'), reference(id(23), '', 'audio'),
    reference(id(24), '', 'animation'));
  await put(meta(scene.id), registration);

  const sensor = bind(30, spikes, id(1), { entered_event: settings.damage_event, exited_event: '' });
  const sound = bind(31, player, id(2), { event_name: settings.hurt_event, track_id: track, instance_id: player });
  const reaction = bind(32, player, id(3), { event_name: settings.hurt_event, clip_id: clip });
  const navigation = bind(33, player, id(4), { event_name: settings.depleted_event, target_scene_id: loss, payload_filter: player });
  behaviors.bindings.push(health, sensor, sound, reaction, navigation);
  for (const binding of behaviors.bindings.slice(1)) behaviorMeta.relations.push(reference(binding.implementation.sourceObjectId));
  await put(behaviorMeta.sourcePath, behaviors);
  await put(meta(behaviorId), behaviorMeta);

  // The menu owns explicit retry values. Revive is consumed by the existing
  // course on entry, which chooses the start or the active checkpoint.
  const revive = 'course.' + course.bindingId + '.revive';
  const buttons = [{ id: 'retry', label: 'Try again', command: 'retry', targetSceneId: scene.id,
    values: { [settings.health_key]: settings.max_health, [revive]: true } },
  { id: 'finish', label: 'Exit preview', command: 'finish' }];
  const menu = bind(34, menuActor, id(5), { title: 'Out of health', display_mode: 'scene', items_json: JSON.stringify(buttons) });
  await add(id(35), 'documents/behaviors/retry.json', { ...behaviors, sceneObjectId: loss, bindings: [menu] },
    [reference(loss), reference(id(5))]);
  await add(loss, 'documents/scenes/retry.json', { ...level, title: 'Sky Crossing', background: '#281c30',
    actors: [{ ...runner, instanceId: menuActor, controls: 'none', speed: 0, position: [480, 115] }] },
  [reference(runner.objectId), reference(id(35), '', 'behavior')]);
  const project = await get(assembly.file);
  project.sceneIds.push(loss);
  await put(assembly.file, project);
  const workspace = await get('workspace.json');
  await put('workspace.json', { ...workspace, id: id(99), name: 'Sky Crossing - Second Chance' });
  assert.deepEqual(await fingerprint(source), evidence.author);
  return { root, targetId: assembly.id, level: scene.id, loss, player, health, sensor, reaction, sound, navigation, course,
    revive, menu, track, clip, priorArchive: 'sha256:' + expected };
}
