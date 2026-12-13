// Test an ordinary portable workspace after a desktop restore. No gameplay
// observer, injected script or generated project edit is used in the window.
import '../adapters/node-studio-core.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { planExport, writeExportZip } from '../lib/export-package.mjs';
import { transactionHash as hash } from '../lib/world-transaction-state.mjs';
import { buildProject, runProjectBuild } from '../adapters/node-project-build.mjs';
import { captureBuildSnapshot } from '../adapters/node-build-snapshot.mjs';
import { fingerprint, json } from './helpers/world-behavior-create-fixture.mjs';
import { GODOT_PLATFORMER_COURSE_SCRIPT } from '../../engine/godot-platformer-course-script.mjs';

const browser = await fs.realpath(process.argv[2]), binary = process.argv[3], tool = process.env.VIENTO_GODOT_BIN;
assert.ok(binary && path.isAbsolute(binary) && tool && path.isAbsolute(tool));
const read = async file => JSON.parse(await fs.readFile(file, 'utf8'));
const source = path.join(browser, 'author'), proof = await read(path.join(browser, 'browser.json'));
assert.equal(proof.status, 'passed');
assert.deepEqual(await fingerprint(source), proof.author);
assert.equal(await fs.readFile(path.join(source, proof.script.file), 'utf8'), GODOT_PLATFORMER_COURSE_SCRIPT);
const binding = proof.behavior.declaration.bindings[0], params = binding.parameters;
assert.equal(binding.instanceId, proof.scene.instances[0]);
const output = await fs.mkdtemp('/tmp/viento-course-native-');
const work = await fs.mkdtemp('/tmp/viento-course-build-');
const report = { status: 'running', startedAt: new Date().toISOString(), author: proof.author,
  browser: hash(await fs.readFile(path.join(browser, 'browser.json'))), driver: hash(await fs.readFile(new URL(import.meta.url))),
  desktopTool: hash(await fs.readFile(binary)) };
const targetId = proof.assembly.id;
async function build(root, directory, expectedSnapshotId) {
  const built = await buildProject({ root, targetId, output: directory, tool, expectedSnapshotId, timeoutMs: 90000 });
  assert.ok(built.ok, json(built.record?.diagnostics || built.diagnostics));
  assert.equal(built.record.snapshotId, expectedSnapshotId);
  return built.record;
}

function windowRun(directory, buildId) {
  const capture = name => ({ capture: path.join(output, name + '.png') });
  const right = ms => ({ key: 'Right', ms }), jump = ms => ({ chord: ['Right', 'space'], ms });
  const input = [
    capture('start'), { key: 'Left', ms: 780 }, { wait: 780 }, capture('early'),
    right(786), capture('active'), right(530), { wait: 850 }, capture('after'),
    { wait: 340 }, right(255), jump(1160), capture('jump'), jump(910), capture('finish'),
    { key: 'Escape', ms: 75 }, { finish: true },
  ];
  const child = spawnSync('python3', ['-B', 'scripts/tests/helpers/topdown-progress-input.py', process.execPath,
    'scripts/project-build.mjs', '--command', 'run', '--build', directory, '--tool', tool, '--window', '--interactive', '--timeout-ms', '45000'],
  { env: { ...process.env, VIENTO_PROGRESS_WINDOW_TITLE: 'Sky Crossing', XDG_DATA_HOME: path.join(work, 'data'),
    XDG_CACHE_HOME: path.join(work, 'cache'), XDG_CONFIG_HOME: path.join(work, 'config') },
    input: input.map(row => JSON.stringify(row) + '\n').join(''), encoding: 'utf8', maxBuffer: 24 * 1024 ** 2, timeout: 75000 });
  assert.equal(child.status, 0, child.stderr.slice(-1000));
  const result = JSON.parse(child.stdout.trim().split('\n').at(-1));
  assert.equal(result.exit, 0, result.stderr.slice(-1200));
  const { record, ok } = JSON.parse(result.stdout);
  assert.ok(ok && record.status === 'succeeded' && record.buildId === buildId);
  assert.deepEqual(record.diagnostics, []);
  for (const p of record.phases) assert.doesNotMatch(p.stderr, /SCRIPT ERROR|^ERROR:/m);
  const events = record.events, publications = events.filter(e => e.event === 'event-publish');
  assert.deepEqual(publications.map(e => [e.visitIndex, e.name]), [
    [1, 'course.death'], [2, 'course.respawn'], [2, 'course.checkpoint'], [2, 'course.death'],
    [3, 'course.respawn'], [3, 'course.complete'],
  ]);
  for (const e of publications) {
    assert.equal(e.value, binding.instanceId);
    assert.equal(e.instanceId, binding.instanceId);
    assert.equal(e.bindingId, binding.bindingId);
    assert.equal(e.sceneId, proof.scene.id);
  }
  assert.equal(record.eventPositions.counts.settled, 6);
  const exits = events.filter(e => e.event === 'scene-exit');
  assert.deepEqual(exits.map(e => e.reason), ['switch', 'switch', 'finished']);
  const positions = exits.map(e => e.actors.find(actor => actor.instanceId === binding.instanceId).position);
  assert.ok(positions[0][1] >= params.fall_y && positions[1][1] >= params.fall_y);
  assert.ok(Math.abs(positions[2][0] - params.finish_x) <= params.zone_width / 2);
  assert.ok(Math.abs(positions[2][1] - params.finish_y) <= params.zone_height / 2);
  assert.deepEqual(record.pause.transitions.map(t => [t.visitIndex, t.phase]), [[3, 'paused']]);
  assert.equal(events.at(-1).event, 'finished');
  const state = Object.fromEntries(record.runtime.project.sharedState.entries.map(row => [row.key, row.value]));
  const prefix = 'course.' + binding.bindingId + '.';
  assert.deepEqual(state, { [prefix + 'complete']: true, [prefix + 'checkpoint']: true, [prefix + 'deaths']: 2 });
  const frames = JSON.parse(execFileSync('python3', ['-c', `from PIL import Image, ImageChops
import json,sys
def bounds(img, color):
    r,g,b = img.point([255 if x==c else 0 for c in color for x in range(256)]).split()
    return ImageChops.multiply(ImageChops.multiply(r,g),b).getbbox()
def measure(name):
    with Image.open(sys.argv[1]+'/'+name+'.png') as original:
        assert original.size == (960,540)
        img=original.convert("RGB")
        return dict(player=bounds(img,(255,210,105)),green=bounds(img,(156,237,203)))
print(json.dumps({name:measure(name) for name in ('start','early','active','after','jump','finish')}))`, output]));
  const centerX = frame => (frame.player[0] + frame.player[2]) / 2;
  assert.equal(centerX(frames.start), 120);
  assert.deepEqual(frames.early.player, frames.start.player);
  assert.ok(Math.abs(centerX(frames.active) - params.checkpoint_x) <= params.zone_width / 2);
  assert.equal(centerX(frames.after), params.spawn_x);
  assert.equal(frames.after.player[3], 440);
  assert.equal(frames.jump.player[3], frames.jump.green[1]);
  assert.equal(frames.finish.player, null);
  return { sessionId: record.sessionId, input: input.map(row => row.capture ? path.basename(row.capture) : row), frames,
    publications, positions, state, pause: record.pause.transitions, visits: record.runtime.project.visits };
}

// A separate derived fixture exercises the optional destination and proves
// that a one-unit finish strip is detected between two fixed movement steps.
async function nextScene() {
  const root = path.join(work, 'two-scenes'), directory = path.join(work, 'two-build');
  await fs.cp(source, root, { recursive: true });
  const write = (file, value) => fs.writeFile(path.join(root, file), json(value));
  const target = randomUUID(), file = 'documents/scenes/destination.json';
  const scene = await read(path.join(root, proof.scene.file));
  const actor = { ...scene.actors[1], instanceId: randomUUID(), position: [480, 270] };
  await write(file, { ...scene, title: 'Destination', actors: [actor] });
  const registration = await read(path.join(root, 'metadata/documents/' + proof.scene.id + '.json'));
  await write('metadata/documents/' + target + '.json', { ...registration, id: target, sourcePath: file,
    relations: registration.relations.filter(row => row.targetId === actor.objectId) });
  const assembly = await read(path.join(root, proof.assembly.file));
  await write(proof.assembly.file, { ...assembly, sceneIds: [proof.scene.id, target] });
  const behavior = await read(path.join(root, proof.behavior.file));
  const settings = behavior.bindings[0].parameters;
  Object.assign(settings, { finish_x: 169.5, finish_y: 420, zone_width: 1, zone_height: 48, target_scene_id: target });
  await write(proof.behavior.file, behavior);
  const before = await fingerprint(root), snapshot = await captureBuildSnapshot(root, targetId);
  assert.ok(snapshot.ok, json(snapshot.diagnostics));
  const built = await build(root, directory, snapshot.snapshotId);
  const run = await runProjectBuild({ buildDirectory: directory, tool, expectedBuildId: built.buildId,
    // The project smoke moves right for 15 ticks. A single-scene replay cannot follow a scene switch.
    expectedSnapshotId: snapshot.snapshotId, timeoutMs: 60000 });
  assert.ok(run.ok, json(run.diagnostics || run.record?.diagnostics));
  const events = run.record.events;
  const visits = events.filter(e => e.event === 'scene-enter').map(e => e.sceneId);
  const published = events.filter(e => e.event === 'event-publish');
  assert.deepEqual(visits, [proof.scene.id, target]);
  assert.deepEqual(published.map(e => [e.name, e.value]), [['course.complete', binding.instanceId]]);
  assert.equal(events.at(-1).event, 'finished');
  assert.deepEqual(await fingerprint(root), before);
  return { snapshotId: snapshot.snapshotId, buildId: built.buildId, sessionId: run.record.sessionId, visits, published, settings };
}

try {
  const archive = path.join(output, 'Sky Crossing.viento.zip');
  await writeExportZip(await planExport(source, { kind: 'workspace' }), archive);
  report.archive = { file: path.basename(archive), sha256: hash(await fs.readFile(archive)) };
  const parent = path.join(work, 'import');
  await fs.mkdir(parent);
  const root = await fs.realpath(JSON.parse(execFileSync(binary, ['import', archive, parent], { timeout: 30000 })).root);
  assert.equal(path.dirname(root), await fs.realpath(parent));
  const restored = await fingerprint(root), { ['.viento/workspace.json']: marker, ...files } = restored;
  assert.ok(marker && (await read(path.join(root, '.viento/workspace.json'))).compatibilityGuard === true);
  assert.deepEqual(files, proof.author);
  const directory = path.join(work, 'build');
  const built = await build(root, directory, proof.review.plan.snapshotId);
  report.build = { buildId: built.buildId, snapshotId: built.snapshotId, backend: built.backend.version, tool: built.tool };
  const paths = ['build.json', 'snapshot.json', 'backend-project.json', 'source-map.json',
    ...built.artifact.files.map(row => 'project/' + row.path)];
  const inventory = async () => Object.fromEntries(await Promise.all(paths.map(async name => [name, hash(await fs.readFile(path.join(directory, name)))])));
  report.frozen = await inventory();
  if (process.argv.includes('--window')) report.window = windowRun(directory, built.buildId);
  assert.deepEqual(await inventory(), report.frozen);
  assert.deepEqual(await fingerprint(root), restored);
  report.destination = await nextScene();
  assert.deepEqual(await fingerprint(source), proof.author);
  report.status = 'passed';
} catch (error) {
  report.status = 'failed';
  throw error;
} finally {
  report.finishedAt = new Date().toISOString();
  await fs.writeFile(path.join(output, 'native.json'), json(report));
  console.log(json({ output, status: report.status, window: report.window?.positions, visits: report.destination?.visits }));
  await fs.rm(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
