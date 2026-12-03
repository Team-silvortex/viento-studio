// Real reference-game composition, with all author/build writes isolated in /tmp.
import '../adapters/node-studio-core.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import yauzl from 'yauzl';
import { buildProject } from '../adapters/node-project-build.mjs';
import { GODOT4_EXECUTION_ADAPTER as adapter } from '../backends/godot4-adapter.mjs';
import { runBuildProcess } from '../lib/build-process.mjs';
import { inspectBackendProject } from '../adapters/node-backend-project.mjs';
import { planBackendProjectDelivery, verifyBackendProjectDelivery } from '../adapters/node-backend-project-delivery.mjs';
import { writeExportZip } from '../lib/export-package.mjs';

const appRoot = fileURLToPath(new URL('../../', import.meta.url));
const source = path.resolve(process.env.VIENTO_TOPDOWN_SOURCE || path.join(appRoot, 'examples/topdown-collect'));
const output = path.resolve(process.env.VIENTO_TOPDOWN_FLOW_OUTPUT || `/tmp/viento-topdown-flow/native-${Date.now()}`);
const executable = process.env.VIENTO_GODOT_BIN;
assert.ok(executable && path.isAbsolute(executable), 'Set VIENTO_GODOT_BIN to the trusted absolute Godot executable.');
assert.ok(output.startsWith('/tmp/'), 'This smoke writes evidence only beneath /tmp.');
assert.ok(process.env.DISPLAY, 'Run under an isolated Xvfb display.');
await fs.mkdir(output, { recursive: true });
assert.deepEqual(await fs.readdir(output), [], 'Use a fresh empty evidence directory.');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const ident = number => `c011ec70-2026-4113-8113-${String(number).padStart(12, '0')}`;
const sourceNames = ['scripts/tests/topdown-collect-flow-native-smoke.mjs', 'scripts/tests/helpers/topdown-flow-keyboard.py', 'scripts/tests/helpers/topdown-flow-observer.gd',
  'scripts/backends/godot4-adapter.mjs', 'scripts/backends/godot4/project-runtime.gd', 'scripts/backends/godot4/retry-project-runtime.gd',
  'scripts/backends/godot4/restart-project-runtime.gd', 'scripts/backends/godot4/project-pause-runtime.gd', 'scripts/backends/godot4/project-pause-input.gd',
  'scripts/backends/godot4/project-menu-runtime.gd', 'scripts/backends/godot4/project-menu-input.gd'];
const sourceHashes = async () => Object.fromEntries(await Promise.all(sourceNames.map(async name => [name, hash(await fs.readFile(path.join(appRoot, name)))])));
async function inventory(root) {
  const entries = [];
  for (const row of await fs.readdir(root, { recursive: true, withFileTypes: true })) if (row.isFile()) {
    const file = path.join(row.parentPath || row.path, row.name), name = path.relative(root, file);
    if (!name.split(path.sep).some(part => part.startsWith('.'))) entries.push([name, hash(await fs.readFile(file))]);
  }
  return Object.fromEntries(entries.sort(([a], [b]) => a.localeCompare(b)));
}
const success = result => {
  assert.equal(result.status, 'succeeded', result.stdout + result.stderr);
  assert.doesNotMatch(result.stdout + result.stderr, /SCRIPT ERROR:|ERROR:|TOPDOWN_OBSERVER_ERROR:/);
};
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-topdown-flow-native-'));
const author = path.join(temporary, 'author'), buildDirectory = path.join(temporary, 'build');
const sampleBefore = await inventory(source), sourcesBefore = await sourceHashes();
await fs.cp(source, author, { recursive: true });
const authorBefore = await inventory(author);
assert.deepEqual(authorBefore, sampleBefore);
const env = { ...process.env, LIBGL_ALWAYS_SOFTWARE: '1', GODOT_SILENCE_ROOT_WARNING: '1', XDG_DATA_HOME: path.join(temporary, 'data'),
  XDG_CONFIG_HOME: path.join(temporary, 'config'), XDG_CACHE_HOME: path.join(temporary, 'cache') };
const results = [];
let generated, snapshot, tool;
async function runWindow(directory, name, startMode) {
  const target = path.join(output, name); await fs.mkdir(target);
  const phases = [];
  for (const phase of adapter.buildPhases) {
    const result = await adapter.executePhase({ phase, directory, tool, timeoutMs: 90000 }); success(result); phases.push({ phase, ...result });
  }
  await fs.writeFile(path.join(target, 'build-phases.json'), JSON.stringify(phases, null, 2) + '\n');
  const observerName = 'topdown-flow-observer';
  await fs.copyFile(path.join(appRoot, 'scripts/tests/helpers/topdown-flow-observer.gd'), path.join(directory, observerName + '.gd'));
  await fs.writeFile(path.join(directory, observerName + '.tscn'), ['[gd_scene load_steps=2 format=3]', '',
    '[ext_resource type="Script" path="res://topdown-flow-observer.gd" id="1"]', '', '[node name="VientoProject" type="Node2D"]',
    'script = ExtResource("1")', 'sample_directory = ' + JSON.stringify(path.join(target, 'frames')), ''].join('\n'));
  const flow = { assemblyTitle: snapshot.plan.assembly.title, start: ident(30), game: ident(31), win: ident(32), fail: ident(33), startMode };
  await fs.writeFile(path.join(directory, 'topdown-flow.json'), JSON.stringify(flow, null, 2) + '\n');
  try {
    success(await runBuildProcess(executable, ['--path', directory, '--headless', '--check-only', '--script', 'res://topdown-flow-observer.gd'], { cwd: directory, env, timeoutMs: 45000 }));
    success(await runBuildProcess('python3', [path.join(appRoot, 'scripts/tests/helpers/topdown-flow-keyboard.py'), executable, directory, target], { cwd: directory, env, timeoutMs: 150000 }));
    const stdout = await fs.readFile(path.join(target, 'window-output.log'), 'utf8');
    const reader = adapter.createEventReader(snapshot.plan, { capabilities: generated.backend.capabilities });
    reader.push(stdout); const received = reader.finish();
    assert.deepEqual(received.diagnostics, [], JSON.stringify(received.diagnostics));
    const visits = received.events.filter(event => event.event === 'scene-enter');
    assert.deepEqual(visits.map(event => event.sceneId), [30, 31, 31, 32, 31, 33, 31].map(ident));
    assert.deepEqual(visits.map(event => event.visitIndex), [1, 2, 3, 4, 5, 6, 7]);
    assert.equal(received.events.at(-1).event, 'finished');
    const published = received.events.filter(event => event.event === 'event-publish');
    for (const [eventName, count] of [['game.collect', 4], ['game.door_open', 1], ['game.hazard', 3], ['game.complete', 1], ['game.failed', 1]]) {
      assert.equal(published.filter(event => event.name === eventName).length, count, eventName);
    }
    const pauseFrames = stdout.split('\n').filter(line => line.startsWith('VIENTO_PROJECT_PAUSE:')).map(line => JSON.parse(line.slice('VIENTO_PROJECT_PAUSE:'.length)));
    assert.ok(pauseFrames.some(frame => frame.phase === 'waiting-for-release'));
    assert.ok(pauseFrames.some(frame => frame.phase === 'running'));
    assert.ok(pauseFrames.every((frame, index) => frame.sequence === index + 1));
    const data = JSON.parse(await fs.readFile(path.join(target, 'keyboard.json')));
    const captures = Object.fromEntries(await Promise.all((await fs.readdir(path.join(target, 'frames'))).filter(file => file.endsWith('.png'))
      .map(async file => [file, hash(await fs.readFile(path.join(target, 'frames', file)))])));
    assert.ok(Object.keys(captures).length >= 10, 'Capture every visit and pause transitions.');
    for (const [file, bytes] of generated.files) assert.deepEqual(await fs.readFile(path.join(directory, file)), bytes, file);
    const result = { name, ok: true, startMode, visits: visits.length, stages: data.stages.length, events: received.events.length, pauseFrames: pauseFrames.length, screenshots: Object.keys(captures).length };
    await fs.writeFile(path.join(target, 'verification.json'), JSON.stringify({ ...result, flow, events: received.events, pauseFrames, captures }, null, 2) + '\n');
    results.push(result);
  } finally {
    for (const file of ['topdown-flow-observer.gd', 'topdown-flow-observer.gd.uid', 'topdown-flow-observer.tscn', 'topdown-flow.json']) await fs.rm(path.join(directory, file), { force: true });
  }
}
try {
  const built = await buildProject({ root: author, targetId: ident(100), tool: executable, output: buildDirectory, timeoutMs: 90000 });
  assert.equal(built.ok, true, JSON.stringify(built));
  snapshot = JSON.parse(await fs.readFile(path.join(buildDirectory, 'snapshot.json')));
  generated = await adapter.generate(snapshot.plan); tool = await adapter.identify(executable);
  for (const capability of ['project.menu', 'project.pause', 'project.scene-restart']) assert.ok(generated.backend.capabilities.includes(capability), capability);
  await fs.writeFile(path.join(output, 'build.json'), JSON.stringify({ built, tool, plan: snapshot.plan, backend: generated.backend }, null, 2) + '\n');
  await runWindow(path.join(buildDirectory, 'project'), 'original', 'keyboard');
  const inspect = () => inspectBackendProject({ buildDirectory });
  const delivery = await planBackendProjectDelivery({ inspection: await inspect(), assertCurrent: inspect });
  const zip = path.join(output, 'topdown-flow.viento-build.zip');
  await writeExportZip(delivery, zip); const verified = await verifyBackendProjectDelivery(zip);
  const relocated = path.join(temporary, 'relocated'); await fs.mkdir(relocated);
  const archive = await yauzl.openPromise(zip, { lazyEntries: true, autoClose: false });
  try {
    for await (const entry of archive.eachEntry()) {
      assert.ok(!entry.fileName.startsWith('/') && !entry.fileName.split('/').includes('..'));
      const chunks = []; for await (const chunk of await archive.openReadStreamPromise(entry)) chunks.push(chunk);
      const file = path.join(relocated, entry.fileName); await fs.mkdir(path.dirname(file), { recursive: true }); await fs.writeFile(file, Buffer.concat(chunks));
    }
  } finally { archive.close(); }
  await fs.rename(author, author + '.offline'); await fs.rename(buildDirectory, buildDirectory + '.offline');
  await assert.rejects(fs.access(author), { code: 'ENOENT' }); await assert.rejects(fs.access(buildDirectory), { code: 'ENOENT' });
  await runWindow(path.join(relocated, 'project'), 'offline', 'mouse');
  assert.deepEqual(await inventory(author + '.offline'), authorBefore);
  assert.deepEqual(await inventory(source), sampleBefore);
  assert.deepEqual(await sourceHashes(), sourcesBefore);
  for (const file of ['topdown-flow-keyboard.py', 'topdown-flow-observer.gd']) await fs.copyFile(path.join(appRoot, 'scripts/tests/helpers', file), path.join(output, file));
  await fs.writeFile(path.join(output, 'verification.json'), JSON.stringify({ ok: true, results, tool, source, sampleBefore, sampleAfter: await inventory(source),
    authorBefore, authorAfter: await inventory(author + '.offline'), sourcesBefore, sourcesAfter: await sourceHashes(),
    generatedFiles: Object.fromEntries([...generated.files].map(([file, bytes]) => [file, hash(bytes)])),
    offline: { originalPathsUnavailable: true, zip: { bytes: (await fs.stat(zip)).size, sha256: hash(await fs.readFile(zip)), verified } },
    limitations: ['Actual generated project in Godot/Xvfb/Mesa, XTest synthetic mouse and keyboard; not installed Studio, physical-device or GPU validation.',
      'A separate observer scene calls the complete generated menu runtime superclass once, and adds an ALWAYS read-only monitor. No gameplay ports, clocks or author data are driven by the observer.',
      'Combines the existing reference game with ordinary official menu, pause and restart declarations; not complete game creation from a blank UI, cross-launch save, sustained 30-minute play or standalone engine-free export.'] }, null, 2) + '\n');
  console.log(JSON.stringify({ ok: true, results, output }));
} finally { await fs.rm(temporary, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }); }
