// Actual native movement/collection of a separately retained, UI-authored workspace.
// No author declarations or generated runtime bytes are changed by this driver.
import '../adapters/node-studio-core.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { buildProject } from '../adapters/node-project-build.mjs';
import { GODOT4_EXECUTION_ADAPTER as adapter } from '../backends/godot4-adapter.mjs';
import { runBuildProcess } from '../lib/build-process.mjs';
import { readRegistry } from '../lib/workspace.mjs';

const appRoot = fileURLToPath(new URL('../../', import.meta.url));
const [authorArgument, outputArgument] = process.argv.slice(2);
const executable = process.env.VIENTO_GODOT_BIN;
assert.ok(authorArgument && outputArgument && executable && path.isAbsolute(executable), 'Pass an author directory, new /tmp output directory and trusted absolute VIENTO_GODOT_BIN.');
assert.ok(process.env.DISPLAY, 'Run under an isolated Xvfb display.');
const author = await fs.realpath(authorArgument), output = path.resolve(outputArgument);
assert.ok(output.startsWith('/tmp/'), 'Evidence is confined to a fresh /tmp directory.');
assert.ok(author !== output && !output.startsWith(author + path.sep) && !author.startsWith(output + path.sep), 'Author source and evidence need independent roots.');
await fs.mkdir(output, { recursive: true });
assert.deepEqual(await fs.readdir(output), [], 'Use a new empty evidence directory.');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
async function inventory(root) {
  const rows = [];
  for (const entry of await fs.readdir(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = path.join(entry.parentPath || entry.path, entry.name);
    rows.push([path.relative(root, file), hash(await fs.readFile(file))]);
  }
  return Object.fromEntries(rows.sort(([a], [b]) => a.localeCompare(b)));
}
const sourceNames = ['scripts/tests/from-blank-collect-native-smoke.mjs', 'scripts/tests/helpers/from-blank-collect-keyboard.py', 'scripts/tests/helpers/topdown-observer.gd'];
const sourceHashes = async () => Object.fromEntries(await Promise.all(sourceNames.map(async name => [name, hash(await fs.readFile(path.join(appRoot, name)))])));
const authorBefore = await inventory(author), sourcesBefore = await sourceHashes();
const registry = await readRegistry(author), documents = [];
for (const record of registry.documents) if (/\.json$/i.test(record.sourcePath)) {
  const text = await fs.readFile(path.join(author, record.sourcePath), 'utf8');
  documents.push({ record, value: JSON.parse(text.replace(/^\uFEFF/, '')) });
}
const only = (rows, label) => { assert.equal(rows.length, 1, label); return rows[0]; };
const assembly = only(documents.filter(row => row.value.format === 'viento-project-assembly'), 'One authored assembly');
assert.equal(assembly.value.sceneIds.length, 2, 'This bounded route has Start and Level only.');
const physics = only(documents.filter(row => row.value.format === 'viento-scene-physics2d'), 'One authored physics document');
const level = only(documents.filter(row => row.record.id === physics.value.sceneObjectId && row.value.format === 'viento-scene2d'), 'Physics points to the authored Level');
assert.ok(assembly.value.sceneIds.includes(level.record.id));
assert.notEqual(assembly.value.entrySceneId, level.record.id);
const start = only(documents.filter(row => row.record.id === assembly.value.entrySceneId && row.value.format === 'viento-scene2d'), 'Assembly entry points to Start');
const behavior = only(documents.filter(row => row.value.format === 'viento-scene-behaviors' && row.value.sceneObjectId === level.record.id), 'One Level behavior declaration');
const zone = only(behavior.value.bindings.filter(row => row.parameters.kind === 'collect'), 'One collectible zone binding');
const controller = only(behavior.value.bindings.filter(row => row.parameters.score_goal === 1), 'One score-goal controller binding');
const player = only(level.value.actors.filter(row => row.instanceId === zone.parameters.player_instance_id), 'Zone targets an authored player instance');
const token = only(level.value.actors.filter(row => row.instanceId === zone.instanceId), 'Zone belongs to an authored token instance');
assert.equal(level.value.actors.length, 2);
assert.equal(player.controls, 'arrows'); assert.ok(player.speed > 0);
assert.equal(token.controls, 'none'); assert.equal(token.speed, 0);
assert.equal(controller.instanceId, player.instanceId);
assert.ok(token.position[0] > player.position[0] + 80 && Math.abs(token.position[1] - player.position[1]) < 1, 'The token lies visibly to the right on the same route.');
const playerBody = only(physics.value.bodies.filter(row => row.instanceId === player.instanceId), 'One player body');
const tokenBody = only(physics.value.bodies.filter(row => row.instanceId === token.instanceId), 'One collectible body');
assert.equal(playerBody.kind, 'character'); assert.equal(tokenBody.kind, 'sensor');
assert.equal(playerBody.shape.kind, 'box'); assert.equal(tokenBody.shape.kind, 'box');
assert.ok(tokenBody.mask & playerBody.layer, 'The sensor observes the player layer.');
assert.deepEqual(playerBody.offset, [0, 0]); assert.deepEqual(tokenBody.offset, [0, 0]);
const clearance = (playerBody.shape.size[0] + tokenBody.shape.size[0]) / 2 + 30;
const rightTarget = token.position[0] + clearance;
assert.ok(rightTarget + player.size[0] / 2 < level.value.viewport[0]);
const contract = { assemblyId: assembly.record.id, assemblyTitle: assembly.value.title,
  startSceneId: start.record.id, levelSceneId: level.record.id, playerInstanceId: player.instanceId, tokenInstanceId: token.instanceId,
  playerPosition: player.position, tokenPosition: token.position, rightTarget, playerSpeed: player.speed,
  initialState: { score: 0, health: 3, door_open: false }, collectedState: { score: 1, health: 3, door_open: true },
  collectEvent: zone.parameters.event_name || 'game.collect', controllerBindingId: controller.bindingId, zoneBindingId: zone.bindingId };
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-from-blank-collect-native-'));
const buildDirectory = path.join(temporary, 'build'), directory = path.join(buildDirectory, 'project');
const env = { ...process.env, LIBGL_ALWAYS_SOFTWARE: '1', GODOT_SILENCE_ROOT_WARNING: '1',
  XDG_DATA_HOME: path.join(temporary, 'data'), XDG_CONFIG_HOME: path.join(temporary, 'config'), XDG_CACHE_HOME: path.join(temporary, 'cache') };
const succeeded = result => {
  assert.equal(result.status, 'succeeded', result.stdout + result.stderr);
  assert.doesNotMatch(result.stdout + result.stderr, /SCRIPT ERROR:|ERROR:|TOPDOWN_OBSERVER_ERROR:/);
};
let generated;
try {
  const built = await buildProject({ root: author, targetId: assembly.record.id, tool: executable, output: buildDirectory, timeoutMs: 90000 });
  assert.equal(built.ok, true, JSON.stringify(built));
  const snapshot = JSON.parse(await fs.readFile(path.join(buildDirectory, 'snapshot.json')));
  generated = await adapter.generate(snapshot.plan);
  const tool = await adapter.identify(executable), phases = [];
  for (const [file, bytes] of generated.files) assert.deepEqual(await fs.readFile(path.join(directory, file)), bytes, file);
  for (const phase of adapter.buildPhases) {
    const result = await adapter.executePhase({ phase, directory, tool, timeoutMs: 90000 });
    succeeded(result); phases.push({ phase, ...result });
  }
  await fs.writeFile(path.join(output, 'build-phases.json'), JSON.stringify(phases, null, 2) + '\n');
  const settings = generated.files.get('project.godot').toString('utf8');
  const entry = settings.match(/^run\/main_scene="res:\/\/([^"\r\n]+)"$/m)?.[1];
  assert.ok(entry && generated.files.has(entry), 'Generated outer project scene exists');
  const runtime = generated.files.get(entry).toString('utf8').match(/\[ext_resource type="Script" path="res:\/\/([^"\r\n]+\.gd)"/)?.[1];
  assert.ok(runtime && generated.files.has(runtime), 'Observe the actual generated outer runtime');
  const originalObserver = await fs.readFile(path.join(appRoot, 'scripts/tests/helpers/topdown-observer.gd'), 'utf8');
  const originalExtends = 'extends "res://retry-project-runtime.gd"';
  assert.equal(originalObserver.split(originalExtends).length, 2);
  const observer = originalObserver.replace(originalExtends, `extends "res://${runtime}"`);
  assert.equal(observer.replace(`extends "res://${runtime}"`, originalExtends), originalObserver, 'The observer changes only its superclass path; real physics forwarding is preserved.');
  await fs.writeFile(path.join(directory, 'from-blank-collect-observer.gd'), observer);
  await fs.writeFile(path.join(directory, 'from-blank-collect-observer.tscn'), '[gd_scene load_steps=2 format=3]\n\n[ext_resource type="Script" path="res://from-blank-collect-observer.gd" id="1"]\n\n[node name="VientoProject" type="Node2D"]\nscript = ExtResource("1")\nsample_directory = ' + JSON.stringify(path.join(output, 'frames')) + '\n');
  await fs.writeFile(path.join(output, 'contract.json'), JSON.stringify(contract, null, 2) + '\n');
  await fs.writeFile(path.join(output, 'observer.gd'), observer);
  await fs.copyFile(path.join(appRoot, 'scripts/tests/helpers/from-blank-collect-keyboard.py'), path.join(output, 'keyboard-driver.py'));
  succeeded(await runBuildProcess(executable, ['--path', directory, '--headless', '--check-only', '--script', 'res://from-blank-collect-observer.gd'], { cwd: directory, env, timeoutMs: 45000 }));
  const keyboard = await runBuildProcess('python3', [path.join(appRoot, 'scripts/tests/helpers/from-blank-collect-keyboard.py'), executable, directory, output], { cwd: directory, env, timeoutMs: 90000 });
  await fs.writeFile(path.join(output, 'driver-result.json'), JSON.stringify(keyboard, null, 2) + '\n'); succeeded(keyboard);
  const stdout = await fs.readFile(path.join(output, 'window-output.log'), 'utf8');
  const reader = adapter.createEventReader(snapshot.plan, { capabilities: generated.backend.capabilities });
  reader.push(stdout); const received = reader.finish(); assert.deepEqual(received.diagnostics, [], JSON.stringify(received.diagnostics));
  const visits = received.events.filter(event => event.event === 'scene-enter');
  assert.deepEqual(visits.map(event => event.sceneId), [start.record.id, level.record.id]);
  assert.deepEqual(visits.map(event => event.visitIndex), [1, 2]);
  assert.equal(received.events.at(-1).event, 'finished');
  const publications = received.events.filter(event => event.event === 'event-publish');
  const collect = publications.filter(event => event.name === contract.collectEvent);
  assert.equal(collect.length, 1, 'Crossing the same consumed sensor repeatedly cannot publish a second collection.');
  assert.equal(collect[0].value, token.instanceId);
  assert.equal(collect[0].bindingId, zone.bindingId);
  assert.equal(publications.filter(event => event.name === 'game.door_open').length, 1);
  assert.equal(publications.filter(event => event.name === 'game.complete' || event.name === 'game.failed').length, 0, 'This trial has no outcome route.');
  const keyboardData = JSON.parse(await fs.readFile(path.join(output, 'keyboard.json')));
  for (const label of ['level-initialized', 'collected-crossed-right', 'returned-left', 'crossed-consumed-again']) assert.ok(keyboardData.stages.some(row => row.label === label), label);
  const captures = Object.fromEntries(await Promise.all((await fs.readdir(path.join(output, 'frames'))).filter(file => file.endsWith('.png')).map(async file => [file, hash(await fs.readFile(path.join(output, 'frames', file)))])));
  assert.ok(Object.keys(captures).length >= 3, 'Capture Start, initialized Level and collected Level.');
  for (const [file, bytes] of generated.files) assert.deepEqual(await fs.readFile(path.join(directory, file)), bytes, 'Generated bytes unchanged: ' + file);
  assert.deepEqual(await inventory(author), authorBefore, 'All author files remain exact.');
  assert.deepEqual(await sourceHashes(), sourcesBefore, 'Acceptance sources remain exact during execution.');
  await fs.writeFile(path.join(output, 'verification.json'), JSON.stringify({ ok: true, tool, contract, outerRuntime: runtime,
    authorBefore, authorAfter: await inventory(author), sourcesBefore, sourcesAfter: await sourceHashes(), events: received.events,
    generatedFiles: Object.fromEntries([...generated.files].map(([file, bytes]) => [file, hash(bytes)])), captures,
    observerSource: { source: 'scripts/tests/helpers/topdown-observer.gd', sha256: hash(originalObserver), transformation: 'Only the extends path selects the generated outer runtime; inherited _ready and _physics_process run once.' },
    limitations: ['This independently builds the separate browser driver\'s retained author project; native input never writes author declarations.',
      'Actual Godot window under Xvfb/Mesa and synthetic XTest Enter/arrows/Escape; no physical GPU, installed Studio or device claim.',
      'One collectible and controller demonstrate movement, physical sensor entry, score/state/HUD updates and once-only consumption. No victory/loss, full reference game, persistent progress, offline relocation or standalone delivery claim.'] }, null, 2) + '\n');
  console.log(JSON.stringify({ ok: true, output, visits: visits.length, stages: keyboardData.stages.length, events: received.events.length, captures: Object.keys(captures).length, authorFiles: Object.keys(authorBefore).length, generatedFiles: generated.files.size }));
} finally { await fs.rm(temporary, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }); }
