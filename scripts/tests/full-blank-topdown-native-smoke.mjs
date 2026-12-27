// Build and exercise one separately retained UI-authored game. The caller owns
// blank-project provenance; this driver never constructs author declarations.
import '../adapters/node-studio-core.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { verifyCrystalRotations } from './helpers/verify-crystal-rotations.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import yauzl from 'yauzl';
import { buildProject } from '../adapters/node-project-build.mjs';
import { GODOT4_EXECUTION_ADAPTER as adapter } from '../backends/godot4-adapter.mjs';
import { runBuildProcess } from '../lib/build-process.mjs';
import { readRegistry } from '../lib/workspace.mjs';
import { inspectBackendProject } from '../adapters/node-backend-project.mjs';
import { planBackendProjectDelivery, verifyBackendProjectDelivery } from '../adapters/node-backend-project-delivery.mjs';
import { writeExportZip } from '../lib/export-package.mjs';

const appRoot = fileURLToPath(new URL('../../', import.meta.url));
const [authorArgument, outputArgument] = process.argv.slice(2), executable = process.env.VIENTO_GODOT_BIN;
assert.ok(authorArgument && outputArgument && executable && path.isAbsolute(executable), 'Pass UI authorDir, fresh /tmp outputDir and trusted absolute VIENTO_GODOT_BIN.');
assert.ok(process.env.DISPLAY, 'Use an isolated Xvfb display.');
const source = await fs.realpath(authorArgument), output = path.resolve(outputArgument);
assert.ok(source.startsWith('/tmp/') && output.startsWith('/tmp/'), 'Both retained author and fresh evidence roots must be beneath /tmp.');
assert.ok(source !== output && !output.startsWith(source + path.sep) && !source.startsWith(output + path.sep), 'Author and evidence roots must be independent.');
await fs.mkdir(output, { recursive: true });
const realOutput = await fs.realpath(output);
assert.ok(realOutput.startsWith('/tmp/'), 'Evidence real path must remain under /tmp.');
assert.ok(realOutput !== source && !realOutput.startsWith(source + path.sep) && !source.startsWith(realOutput + path.sep), 'Author and evidence real paths must be independent.');
assert.deepEqual(await fs.readdir(output), [], 'Use a fresh empty evidence directory.');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
async function inventory(root) {
  const entries = [];
  for (const row of await fs.readdir(root, { recursive: true, withFileTypes: true })) if (row.isFile()) {
    const file = path.join(row.parentPath || row.path, row.name);
    entries.push([path.relative(root, file), hash(await fs.readFile(file))]);
  }
  return Object.fromEntries(entries.sort(([a], [b]) => a.localeCompare(b)));
}
const sourceNames = ['scripts/tests/helpers/verify-crystal-rotations.mjs', 'scripts/tests/full-blank-topdown-native-smoke.mjs', 'scripts/tests/helpers/full-blank-topdown-keyboard.py',
  'scripts/tests/helpers/topdown-flow-observer.gd', 'scripts/backends/godot4-adapter.mjs', 'scripts/backends/godot4/project-runtime.gd',
  'scripts/backends/godot4/retry-project-runtime.gd', 'scripts/backends/godot4/restart-project-runtime.gd',
  'scripts/backends/godot4/project-pause-runtime.gd', 'scripts/backends/godot4/project-pause-input.gd',
  'scripts/backends/godot4/project-menu-runtime.gd', 'scripts/backends/godot4/project-menu-input.gd'];
const sourceHashes = async () => Object.fromEntries(await Promise.all(sourceNames.map(async name => [name, hash(await fs.readFile(path.join(appRoot, name)))])));
const sourceBefore = await inventory(source), sourcesBefore = await sourceHashes();
const registry = await readRegistry(source), byPath = sourcePath => {
  const matches = registry.documents.filter(item => item.sourcePath === sourcePath); assert.equal(matches.length, 1, `One registration for ${sourcePath}`); return matches[0];
};
const read = async sourcePath => ({ record: byPath(sourcePath), value: JSON.parse((await fs.readFile(path.join(source, sourcePath), 'utf8')).replace(/^\uFEFF/, '')) });
const assembly = await read('documents/projects/game.json');
assert.equal(assembly.value.format, 'viento-project-assembly');
const restartKey = process.env.VIENTO_TOPDOWN_RESTART_KEY ?? 'KeyR';
assert.ok(['KeyR', 'KeyT'].includes(restartKey));
const mapVariant = process.env.VIENTO_TOPDOWN_MAP_VARIANT ?? 'original';
assert.ok(['original','alternate'].includes(mapVariant));
const originalMap = await read('documents/inputs/keyboard.json');
const keyboardMap = mapVariant === 'alternate' ? await read('documents/inputs/alternate.json') : originalMap;
if (mapVariant === 'alternate') {
  assert.equal(restartKey, 'KeyT');
  assert.notEqual(assembly.value.inputMapId, originalMap.record.id);
  assert.deepEqual(originalMap.value.actions, [{ name:'pause', keys:['KeyP'] },{ name:'restart_game', keys:['KeyR'] }]);
  assert.deepEqual(keyboardMap.value.actions, [{ name:'pause', keys:['KeyP'] },{ name:'restart_game', keys:['KeyT'] }]);
}
assert.equal(assembly.value.inputMapId, keyboardMap.record.id);
assert.deepEqual(keyboardMap.value.actions.filter(row => row.name === 'restart_game'), [{ name: 'restart_game', keys: [restartKey] }]);
const scenes = Object.fromEntries(await Promise.all(['start', 'level', 'win', 'fail'].map(async name => [name, await read(`documents/scenes/${name}.json`)])));
assert.deepEqual([...assembly.value.sceneIds].sort(), Object.values(scenes).map(row => row.record.id).sort());
assert.equal(assembly.value.entrySceneId, scenes.start.record.id);
const level = scenes.level.value; assert.equal(level.format, 'viento-scene2d'); assert.ok([2, 3].includes(level.schemaVersion));
assert.deepEqual(level.viewport, [960, 540]); assert.equal(level.actors.length, 11, 'Contract expects Player, three crystals, hazard, gate, exit and four walls.');
const positions = [[140, 380], [300, 240], [570, 480], [900, 240], [600, 300], [1080, 380], [1180, 380], [640, 100], [640, 660], [36, 380], [1244, 380]];
const identities = Object.fromEntries([...Object.entries(scenes).map(([name, scene]) => [{ start: 30, level: 31, win: 32, fail: 33 }[name], scene.record.id]),
  ...level.actors.map((actor, index) => [301 + index, actor.instanceId])]);
assert.equal(new Set(Object.values(identities)).size, 15, 'All scene and actor identities are distinct.');
level.actors.forEach((actor, index) => assert.deepEqual(actor.position, positions[index], `Authored actor ${index} uses the declared reference route position.`));
const animation = await read('documents/animations/crystals.json');
assert.equal(animation.value.sceneObjectId, scenes.level.record.id);
assert.equal(animation.value.durationSeconds, 2);
assert.equal(animation.value.loop, true);
assert.deepEqual(animation.value.tracks.map(({ id, ...track }) => track), [302, 303, 304].map(number => ({
  instanceId: identities[number], property: 'rotation2d', interpolation: 'linear',
  keyframes: [{ atSeconds: 0, value: 0 }, { atSeconds: 2, value: 360 }],
})));
const levelBehavior = await read('documents/behaviors/level.json');
assert.equal(levelBehavior.value.sceneObjectId, scenes.level.record.id);
const bindings = levelBehavior.value.bindings;
const controller = bindings.filter(row => row.parameters.score_goal === 3); assert.equal(controller.length, 1); assert.equal(controller[0].instanceId, identities[301]);
for (const [index, kind] of [[302, 'collect'], [303, 'collect'], [304, 'collect'], [305, 'hazard'], [307, 'exit']]) {
  const matches = bindings.filter(row => row.instanceId === identities[index] && row.parameters.kind === kind);
  assert.equal(matches.length, 1, `One ${kind} binding for actor ${index}`); assert.equal(matches[0].parameters.player_instance_id, identities[301]);
}
const levelAudio = await read('documents/audio/level.json'), winAudio = await read('documents/audio/win.json');
assert.equal(levelAudio.value.format, 'viento-scene-audio'); assert.equal(levelAudio.value.sceneObjectId, scenes.level.record.id);
assert.equal(winAudio.value.format, 'viento-scene-audio'); assert.equal(winAudio.value.sceneObjectId, scenes.win.record.id);
const eventAudio = Object.fromEntries(['game.collect', 'game.hazard'].map(name => {
  const matches = bindings.filter(row => row.parameters.event_name === name && typeof row.parameters.track_id === 'string');
  assert.equal(matches.length, 1, `One event-audio binding for ${name}`);
  const binding = matches[0], tracks = levelAudio.value.tracks.filter(track => track.id === binding.parameters.track_id);
  assert.equal(tracks.length, 1, `Saved Level audio contains the ${name} track`);
  return [name, { bindingId: binding.bindingId, trackId: tracks[0].id, resourceId: tracks[0].resourceId }];
}));
const winPlayCues = winAudio.value.cues.filter(cue => cue.action === 'play'); assert.ok(winPlayCues.length > 0, 'Victory audio has an explicitly authored play cue.');
for (const cue of winPlayCues) assert.ok(winAudio.value.tracks.some(track => track.id === cue.trackId), 'Victory cue belongs to a saved win track.');
const contract = { restartKey, mapVariant, inputMapId: keyboardMap.record.id, originalMapId: originalMap.record.id, assemblyId: assembly.record.id, assemblyTitle: assembly.value.title, identities, positions,
  start: scenes.start.record.id, game: scenes.level.record.id, win: scenes.win.record.id, fail: scenes.fail.record.id,
  eventAudio, winPlayCues, initialState: { score: 0, health: 3, door_open: false }, expectedVisits: [30, 31, 31, 32, 31, 33, 31].map(number => identities[number]),
  authorProvenance: 'External UI browser receipt must establish blank initialization and ordinary authoring; this driver only reads the retained root.' };
await fs.writeFile(path.join(output, 'contract.json'), JSON.stringify(contract, null, 2) + '\n');
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-full-blank-topdown-native-'));
const author = path.join(temporary, 'author'), buildDirectory = path.join(temporary, 'build');
await fs.cp(source, author, { recursive: true }); const authorBefore = await inventory(author); assert.deepEqual(authorBefore, sourceBefore);
const env = { ...process.env, LIBGL_ALWAYS_SOFTWARE: '1', GODOT_SILENCE_ROOT_WARNING: '1', XDG_DATA_HOME: path.join(temporary, 'data'),
  XDG_CONFIG_HOME: path.join(temporary, 'config'), XDG_CACHE_HOME: path.join(temporary, 'cache') };
const results = [], success = result => { assert.equal(result.status, 'succeeded', result.stdout + result.stderr); assert.doesNotMatch(result.stdout + result.stderr, /SCRIPT ERROR:|ERROR:|TOPDOWN_OBSERVER_ERROR:/); };
let generated, snapshot, tool, observer;
const stageLabels = ['start-menu', 'first-attempt', 'held-motion-frozen', 'mouse-resume-no-input-leak', 'focus-loss-frozen', 'refocus-remains-paused',
  'explicit-resume-after-focus', 'resume-wait-frozen', 'released-controls-resumed', 'same-scene-restart', 'locked-door-real-collision',
  'all-crystals-door-open', 'victory', 'mouse-victory-retry', 'hazard-entry-once', 'failure', 'keyboard-failure-retry', 'paused-before-menu-finish'];
async function runWindow(directory, name, startMode) {
  const target = path.join(output, name); await fs.mkdir(target); const phases = [];
  for (const [file, bytes] of generated.files) assert.deepEqual(await fs.readFile(path.join(directory, file)), bytes, `Before native execution: ${file}`);
  for (const phase of adapter.buildPhases) { const result = await adapter.executePhase({ phase, directory, tool, timeoutMs: 90000 }); success(result); phases.push({ phase, ...result }); }
  await fs.writeFile(path.join(target, 'build-phases.json'), JSON.stringify(phases, null, 2) + '\n');
  const observerName = 'full-blank-topdown-observer';
  await fs.writeFile(path.join(directory, observerName + '.gd'), observer);
  await fs.writeFile(path.join(directory, observerName + '.tscn'), ['[gd_scene load_steps=2 format=3]', '',
    '[ext_resource type="Script" path="res://full-blank-topdown-observer.gd" id="1"]', '', '[node name="VientoProject" type="Node2D"]',
    'script = ExtResource("1")', 'sample_directory = ' + JSON.stringify(path.join(target, 'frames')), ''].join('\n'));
  const flow = { ...contract, startMode };
  await fs.writeFile(path.join(directory, 'topdown-flow.json'), JSON.stringify(flow, null, 2) + '\n');
  try {
    success(await runBuildProcess(executable, ['--path', directory, '--headless', '--check-only', '--script', `res://${observerName}.gd`], { cwd: directory, env, timeoutMs: 45000 }));
    const driver = await runBuildProcess('python3', [path.join(appRoot, 'scripts/tests/helpers/full-blank-topdown-keyboard.py'), executable, directory, target], { cwd: directory, env, timeoutMs: 180000 });
    await fs.writeFile(path.join(target, 'driver-result.json'), JSON.stringify(driver, null, 2) + '\n'); success(driver);
    const stdout = await fs.readFile(path.join(target, 'window-output.log'), 'utf8');
    const reader = adapter.createEventReader(snapshot.plan, { capabilities: generated.backend.capabilities }); reader.push(stdout); const received = reader.finish();
    assert.deepEqual(received.diagnostics, [], JSON.stringify(received.diagnostics));
    const visits = received.events.filter(event => event.event === 'scene-enter'); assert.deepEqual(visits.map(event => event.sceneId), contract.expectedVisits);
    assert.deepEqual(visits.map(event => event.visitIndex), [1, 2, 3, 4, 5, 6, 7]); assert.equal(received.events.at(-1).event, 'finished');
    const published = received.events.filter(event => event.event === 'event-publish');
    for (const [eventName, count] of [['game.collect', 4], ['game.door_open', 1], ['game.hazard', 3], ['game.complete', 1], ['game.failed', 1]]) assert.equal(published.filter(event => event.name === eventName).length, count, eventName);
    const audioCommands = received.events.filter(event => event.event === 'audio-command' && event.action === 'play');
    const acceptedAudio = {};
    for (const [name, count] of [['game.collect', 4], ['game.hazard', 3]]) {
      const target = contract.eventAudio[name];
      const commands = audioCommands.filter(event => event.sceneId === contract.game && event.bindingId === target.bindingId && event.trackId === target.trackId && event.resourceId === target.resourceId);
      assert.equal(commands.length, count, `Actual admitted audio play requests for ${name}`); acceptedAudio[name] = commands.length;
    }
    const winAudioCommands = received.events.filter(event => event.event === 'scene-event' && event.sceneId === contract.win && event.stream === 'audio'
      && event.frame.event === 'command' && event.frame.action === 'play' && contract.winPlayCues.some(cue => cue.id === event.frame.cueId && cue.trackId === event.frame.trackId));
    assert.ok(winAudioCommands.length >= 1, 'At least one actual admitted victory play cue belongs to the saved Win scene.'); acceptedAudio.winCue = winAudioCommands.length;
    const pauseFrames = stdout.split('\n').filter(line => line.startsWith('VIENTO_PROJECT_PAUSE:')).map(line => JSON.parse(line.slice('VIENTO_PROJECT_PAUSE:'.length)));
    for (const phase of ['waiting-for-release', 'running', 'paused']) assert.ok(pauseFrames.some(frame => frame.phase === phase), phase);
    assert.ok(pauseFrames.every((frame, index) => frame.sequence === index + 1));
    const keyboard = JSON.parse(await fs.readFile(path.join(target, 'keyboard.json')));
    const rotation = verifyCrystalRotations(keyboard.samples, contract);
    assert.equal(keyboard.flow.restartKey, restartKey);
    if (restartKey === 'KeyT') {
      assert.ok(keyboard.stages.some(stage => stage.label === 'former-restart-key-inactive' && stage.sample.visit === 2));
      assert.deepEqual(keyboard.actions.filter(row => ['0x72', '0x74'].includes(row.symbol)).map(row => [row.symbol, row.down]),
        [['0x72', true], ['0x72', false], ['0x74', true], ['0x74', false]]);
    }
    for (const label of stageLabels) assert.ok(keyboard.stages.some(stage => stage.label === label), `Recorded stage ${label}`);
    const captures = Object.fromEntries(await Promise.all((await fs.readdir(path.join(target, 'frames'))).filter(file => file.endsWith('.png')).map(async file => [file, hash(await fs.readFile(path.join(target, 'frames', file)))])));
    assert.ok(Object.keys(captures).length >= 10, 'Capture scene visits and pause transitions.');
    for (const [file, bytes] of generated.files) assert.deepEqual(await fs.readFile(path.join(directory, file)), bytes, `Generated bytes remain exact: ${file}`);
    const result = { name, ok: true, startMode, restartKey, rotation, visits: visits.length, stages: keyboard.stages.length, events: received.events.length, acceptedAudio, pauseFrames: pauseFrames.length, screenshots: Object.keys(captures).length };
    await fs.writeFile(path.join(target, 'verification.json'), JSON.stringify({ ...result, flow, events: received.events, pauseFrames, captures }, null, 2) + '\n'); results.push(result);
  } finally {
    for (const file of [observerName + '.gd', observerName + '.gd.uid', observerName + '.tscn', 'topdown-flow.json']) await fs.rm(path.join(directory, file), { force: true });
  }
}
try {
  const built = await buildProject({ root: author, targetId: assembly.record.id, tool: executable, output: buildDirectory, timeoutMs: 90000 }); assert.equal(built.ok, true, JSON.stringify(built));
  snapshot = JSON.parse(await fs.readFile(path.join(buildDirectory, 'snapshot.json'))); generated = await adapter.generate(snapshot.plan); tool = await adapter.identify(executable);
  for (const capability of ['project.menu', 'project.pause', 'project.scene-restart']) assert.ok(generated.backend.capabilities.includes(capability), capability);
  const settings = generated.files.get('project.godot').toString('utf8'), entry = settings.match(/^run\/main_scene="res:\/\/([^"\r\n]+)"$/m)?.[1];
  assert.ok(entry && generated.files.has(entry)); const runtime = generated.files.get(entry).toString('utf8').match(/\[ext_resource type="Script" path="res:\/\/([^"\r\n]+\.gd)"/)?.[1];
  assert.ok(runtime && generated.files.has(runtime));
  const originalObserver = await fs.readFile(path.join(appRoot, 'scripts/tests/helpers/topdown-flow-observer.gd'), 'utf8'), originalExtends = 'extends "res://project-menu-runtime.gd"';
  assert.equal(originalObserver.split(originalExtends).length, 2); observer = originalObserver.replace(originalExtends, `extends "res://${runtime}"`);
  assert.equal(observer.replace(`extends "res://${runtime}"`, originalExtends), originalObserver, 'Only select the actual generated outer runtime; inherited lifecycle runs once.');
  await fs.writeFile(path.join(output, 'observer.gd'), observer);
  await fs.writeFile(path.join(output, 'build.json'), JSON.stringify({ built, tool, plan: snapshot.plan, backend: generated.backend, outerRuntime: runtime }, null, 2) + '\n');
  await runWindow(path.join(buildDirectory, 'project'), 'original', 'keyboard');
  const inspect = () => inspectBackendProject({ buildDirectory }); const delivery = await planBackendProjectDelivery({ inspection: await inspect(), assertCurrent: inspect });
  const zip = path.join(output, 'full-blank-topdown.viento-build.zip'); await writeExportZip(delivery, zip); const verified = await verifyBackendProjectDelivery(zip);
  const relocated = path.join(temporary, 'relocated'); await fs.mkdir(relocated);
  const archive = await yauzl.openPromise(zip, { lazyEntries: true, autoClose: false });
  try {
    for await (const entry of archive.eachEntry()) {
      assert.ok(!entry.fileName.startsWith('/') && !entry.fileName.includes('\\') && !entry.fileName.split('/').some(part => !part || part === '..' || part === '.'));
      const chunks = []; for await (const chunk of await archive.openReadStreamPromise(entry)) chunks.push(chunk);
      const file = path.join(relocated, entry.fileName); await fs.mkdir(path.dirname(file), { recursive: true }); await fs.writeFile(file, Buffer.concat(chunks));
    }
  } finally { archive.close(); }
  await fs.rename(author, author + '.offline'); await fs.rename(buildDirectory, buildDirectory + '.offline');
  await assert.rejects(fs.access(author), { code: 'ENOENT' }); await assert.rejects(fs.access(buildDirectory), { code: 'ENOENT' });
  await runWindow(path.join(relocated, 'project'), 'offline', 'mouse');
  assert.deepEqual(await inventory(author + '.offline'), authorBefore); assert.deepEqual(await inventory(source), sourceBefore); assert.deepEqual(await sourceHashes(), sourcesBefore);
  await fs.copyFile(path.join(appRoot, 'scripts/tests/helpers/full-blank-topdown-keyboard.py'), path.join(output, 'keyboard-driver.py'));
  await fs.writeFile(path.join(output, 'verification.json'), JSON.stringify({ ok: true, results, tool, source, sourceBefore, sourceAfter: await inventory(source),
    authorBefore, authorAfter: await inventory(author + '.offline'), sourcesBefore, sourcesAfter: await sourceHashes(), contract,
    generatedFiles: Object.fromEntries([...generated.files].map(([file, bytes]) => [file, hash(bytes)])),
    observerSource: { source: 'scripts/tests/helpers/topdown-flow-observer.gd', sha256: hash(originalObserver), transformation: 'Only extends selects generated outer runtime; independent monitor only observes.' },
    offline: { stagedAuthorAndBuildUnavailable: true, retainedBrowserAuthorUnmodified: true, zip: { bytes: (await fs.stat(zip)).size, sha256: hash(await fs.readFile(zip)), verified } },
    limitations: ['Real Godot/Xvfb/Mesa with Dummy audio and XTest keyboard/mouse/focus, not physical GPU/device or installed Studio.',
      'The input retained UI author root remains available and byte-exact. The separately staged author and original generated-build paths are unavailable for relocated execution; the ZIP is a Godot source project, not standalone engine-free distribution.',
      'Caller browser evidence must establish official-blank ordinary authoring. A reference-copy preflight of this driver cannot establish blank-project provenance.',
      'Gameplay routes cover collection, real door collision/opening, damage/outcomes, pause/focus/release, same-scene restart, both menu retries and admitted collect/hazard/victory audio play requests; these commands do not prove physical speaker output. This is not sustained-play, cross-launch progress or broader backend/platform acceptance.'] }, null, 2) + '\n');
  console.log(JSON.stringify({ ok: true, results, output }));
} finally { await fs.rm(temporary, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }); }
