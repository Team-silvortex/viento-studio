// Use the unmodified portable copy and plan from the Blank browser run.
// Only the real Godot project host supplies positions and collision identities.
import '../adapters/node-studio-core.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import yauzl from 'yauzl';
import { buildProject, runProjectBuild } from '../adapters/node-project-build.mjs';
import { planExport, writeExportZip } from '../lib/export-package.mjs';
import { transactionHash as hash } from '../lib/world-transaction-state.mjs';
import { fingerprint } from './helpers/world-behavior-create-fixture.mjs';

const browser = await fs.realpath(process.argv[2]), tool = process.env.VIENTO_GODOT_BIN;
const author = await fs.realpath(path.join(browser, 'author'));
assert.ok(browser.startsWith('/tmp/') && author === path.join(browser, 'author') && tool && path.isAbsolute(tool));
const proof = JSON.parse(await fs.readFile(path.join(browser, 'browser.json'), 'utf8'));
assert.equal(proof.status, 'passed');
assert.deepEqual(await fingerprint(author), proof.author);
const output = await fs.mkdtemp('/tmp/viento-crossing-native-');
const build = path.join(output, 'build'), archive = path.join(output, 'Sky Crossing.viento.zip');
const report = { startedAt: new Date().toISOString(), output, status: 'running', author: proof.author,
  driver: hash(await fs.readFile(new URL(import.meta.url))), replay: [] };

async function exportAuthor() {
  await writeExportZip(await planExport(author, { kind: 'workspace' }), archive);
  const zip = await yauzl.openPromise(archive, { lazyEntries: true, autoClose: false });
  const files = new Map();
  try {
    for await (const entry of zip.eachEntry()) {
      assert.ok(!files.has(entry.fileName));
      const chunks = [];
      for await (const chunk of await zip.openReadStreamPromise(entry)) chunks.push(chunk);
      const bytes = Buffer.concat(chunks);
      if (entry.fileName === 'manifest.json') assert.equal(JSON.parse(bytes).format, 'viento-archive');
      files.set(entry.fileName, hash(bytes));
    }
  } finally { zip.close(); }
  assert.ok(files.delete('manifest.json'));
  assert.deepEqual(Object.fromEntries(files), proof.author);
  return { file: path.basename(archive), sha256: hash(await fs.readFile(archive)), verifiedFiles: files.size };
}

const { scene, physics } = proof;
const source = await fs.readFile(path.join(author, 'documents/physics/crossing.json'), 'utf8');
assert.equal(physics.file, 'documents/physics/crossing.json');
const { bodies } = JSON.parse(source);
function verifyBody(observation, index) {
  const ref = observation.source;
  assert.equal(observation.instanceId, bodies[index].instanceId);
  assert.equal(observation.bodyId, bodies[index].id);
  assert.equal(ref.sourceRevision, hash(source));
  assert.equal(ref.objectId, physics.objectId);
  assert.equal(ref.sourcePath, physics.file);
  assert.equal(ref.propertyPath, '/bodies/' + index);
  assert.deepEqual(JSON.parse(source.slice(ref.sourceRange.start, ref.sourceRange.end)), bodies[index]);
}

async function replay(buildId, snapshotId) {
  const program = { format: 'viento-physics2d-input-replay', schemaVersion: 1, fixedDelta: 1 / 60,
    steps: Array.from({ length: 30 }, (_, i) => ({ left: false, right: i < 28, up: false, down: false, jump: i === 20 })) };
  const result = await runProjectBuild({ buildDirectory: build, tool, expectedBuildId: buildId, expectedSnapshotId: snapshotId,
    physicsControlProgram: program, physicsReplaySceneId: scene.id, timeoutMs: 60000 });
  const { record } = result;
  assert.ok(result.ok, JSON.stringify(result.diagnostics || record?.diagnostics));
  assert.ok(record.physicsControl.complete && !record.physics.limited);
  const { samples } = record.physics;
  assert.equal(samples.length, 30);
  for (const sample of samples) {
    assert.equal(sample.sceneId, scene.id);
    verifyBody(sample, 0);
    for (const contact of sample.contacts) verifyBody(contact.collider, 1);
  }
  const landing = samples.find(sample => sample.contacts.some(item => item.normal[1] < -0.7));
  assert.ok(landing && landing.stepIndex < 21 && landing.positionAfter[1] > samples[0].positionBefore[1] + 25);
  assert.ok(samples[19].contacts.length > 0);
  assert.ok(samples[20].contacts.length === 0 && samples[20].positionAfter[1] < samples[20].positionBefore[1] - 5);
  assert.ok(samples[29].positionAfter[0] > samples[0].positionBefore[0] + 90);
  return { session: record.sessionId, program, landing: landing.stepIndex, jump: samples[20].stepIndex, samples };
}

// A separate interactive run checks visible carriage with ordinary key presses.
// The existing private display driver captures the window, without a game script.
function checkWindow(buildId) {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const pictures = ['landing.png', 'carry.png'].map(name => path.join(output, name));
  const input = [{ key: 'Right', ms: 1060 }, { key: 'space', ms: 40 }, { key: 'Right', ms: 640 },
    { capture: pictures[0] }, { wait: 650 }, { capture: pictures[1] }, { key: 'Escape', ms: 100 }, { finish: true }];
  const child = spawnSync('python3', ['-B', 'scripts/tests/helpers/topdown-progress-input.py', process.execPath,
    'scripts/project-build.mjs', '--command', 'run', '--build', build, '--tool', tool, '--window', '--interactive', '--timeout-ms', '40000'],
  { cwd: root, env: { ...process.env, VIENTO_PROGRESS_WINDOW_TITLE: 'Sky Crossing', XDG_DATA_HOME: path.join(output, 'data'),
    XDG_CACHE_HOME: path.join(output, 'cache'), XDG_CONFIG_HOME: path.join(output, 'config') },
  input: input.map(item => JSON.stringify(item) + '\n').join(''), encoding: 'utf8', maxBuffer: 20 * 1024 ** 2, timeout: 65000 });
  assert.equal(child.status, 0, child.stderr.slice(-1200));
  const result = JSON.parse(child.stdout.trim().split('\n').at(-1));
  assert.equal(result.exit, 0, result.stderr?.slice(-1200));
  const { record, ok } = JSON.parse(result.stdout);
  assert.ok(ok && record.status === 'succeeded' && record.buildId === buildId);
  assert.deepEqual(record.diagnostics, []);
  const measure = spawnSync('python3', ['-c', `from PIL import Image
import json, sys
def observe(file):
    with Image.open(file) as img:
        assert img.size == (960, 540)
        frame = {}
        for name, color in [('player', (255,210,105)), ('platform', (156,237,203)), ('lift', (178,148,238))]:
            mask = img.point([int(x == c) * 255 for c in color for x in range(256)])
            r, g, b = mask.split()
            from PIL.ImageChops import multiply
            frame[name] = multiply(multiply(r,g),b).getbbox()
        return frame
print(json.dumps([observe(p) for p in sys.argv[1:]]))`, ...pictures], { encoding: 'utf8', timeout: 10000 });
  assert.equal(measure.status, 0, measure.stderr);
  const frames = JSON.parse(measure.stdout);
  for (const { player, platform } of frames) {
    assert.ok(player[2] > platform[0] && player[0] < platform[2]);
    assert.ok(Math.abs(player[3] - platform[1]) <= 1);
  }
  const dx = key => frames[1][key][0] - frames[0][key][0];
  assert.ok(Math.abs(dx('platform')) > 10 && Math.abs(dx('player') - dx('platform')) <= 2, JSON.stringify(frames));
  assert.ok(Math.abs(frames[1].lift[1] - frames[0].lift[1]) > 5);
  return { session: record.sessionId, frames, input: input.map(row => row.capture ? path.basename(row.capture) : row) };
}

try {
  report.archive = await exportAuthor();
  const built = await buildProject({ root: author, targetId: proof.assembly.id, tool, output: build,
    expectedSnapshotId: proof.review.plan.snapshotId, timeoutMs: 90000 });
  assert.ok(built.ok, JSON.stringify(built.diagnostics || built.record?.diagnostics));
  const { buildId, snapshotId } = built.record;
  assert.equal(snapshotId, proof.review.plan.snapshotId);
  report.build = { buildId, snapshotId, tool: built.record.tool };
  const frozenFiles = ['build.json', 'snapshot.json', 'source-map.json', 'backend-project.json',
    ...built.record.artifact.files.map(row => 'project/' + row.path)];
  const inventory = async () => Object.fromEntries(await Promise.all(frozenFiles.map(async name =>
    [name, hash(await fs.readFile(path.join(build, name)))])));
  report.frozen = await inventory();
  for (let i = 0; i < 2; i++) report.replay.push(await replay(buildId, snapshotId));
  assert.deepEqual(report.replay[0].samples, report.replay[1].samples);
  if (process.argv.includes('--window')) report.window = checkWindow(buildId);
  assert.deepEqual(await inventory(), report.frozen);
  assert.deepEqual(await fingerprint(author), proof.author);
  report.status = 'passed';
} finally {
  report.finishedAt = new Date().toISOString();
  await fs.writeFile(path.join(output, 'native.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ output, status: report.status, sessions: report.replay.length, window: report.window?.frames }));
}
