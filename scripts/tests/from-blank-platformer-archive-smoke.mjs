// Verify an editable delivery on a machine without the original author directory.
// With no second argument, use the small archive and replay retained in the guide.
import '../adapters/node-studio-core.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { buildProject, runProjectBuild } from '../adapters/node-project-build.mjs';
import { transactionHash as hash } from '../lib/world-transaction-state.mjs';
import { fingerprint } from './helpers/world-behavior-create-fixture.mjs';

const binary = process.argv[2], tool = process.env.VIENTO_GODOT_BIN;
assert.ok(binary && path.isAbsolute(binary), 'Supply an absolute path to the desktop workspace-archive tool.');
assert.ok(tool && path.isAbsolute(tool), 'Set VIENTO_GODOT_BIN to the local Godot executable.');
const directory = process.argv[3] || fileURLToPath(new URL('../../docs/test-results/from-blank-platformer/', import.meta.url));
const reference = JSON.parse(process.argv[3] ? await fs.readFile(path.join(directory, 'native.json'), 'utf8')
  : gunzipSync(await fs.readFile(path.join(directory, 'native.json.gz'))).toString('utf8'));
const archive = path.join(directory, 'Sky Crossing.viento.zip');
assert.equal(reference.status, 'passed');
assert.equal(hash(await fs.readFile(archive)), reference.archive.sha256);
const run = (...args) => JSON.parse(execFileSync(binary, args, { timeout: 30000, encoding: 'utf8' }));
const work = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-crossing-restore-'));
async function restore(file, name) {
  const parent = path.join(work, name);
  await fs.mkdir(parent);
  const root = await fs.realpath(run('import', file, parent).root);
  assert.equal(path.dirname(root), await fs.realpath(parent));
  const files = await fingerprint(root);
  const marker = '.viento/workspace.json';
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(root, marker), 'utf8')), {
    format: 'viento-workspace', version: 2, id: '00000000-0000-0000-0000-000000000000',
    name: 'Viento Studio 0.2+ required', createdAt: 0, compatibilityGuard: true,
  });
  delete files[marker];
  assert.deepEqual(files, reference.author);
  return root;
}

try {
  const first = await restore(archive, 'first'), repacked = path.join(work, 'desktop.viento.zip');
  const before = await fingerprint(first);
  run('export', first, repacked);
  assert.deepEqual(await fingerprint(first), before);
  const root = await restore(repacked, 'second'), output = path.join(work, 'new-build');
  const restored = await fingerprint(root);
  const registry = Object.keys(reference.author).filter(name => name.startsWith('metadata/documents/'));
  const assemblies = [];
  for (const name of registry) {
    const doc = JSON.parse(await fs.readFile(path.join(root, name), 'utf8'));
    if (doc.sourcePath === 'documents/projects/crossing.json') assemblies.push(doc.id);
  }
  assert.equal(assemblies.length, 1);
  const expectedSnapshotId = reference.build.snapshotId;
  const built = await buildProject({ root, targetId: assemblies[0], tool, output, expectedSnapshotId, timeoutMs: 90000 });
  assert.ok(built.ok, JSON.stringify(built.record?.diagnostics || built.diagnostics));
  assert.equal(built.record.snapshotId, expectedSnapshotId);
  const { program, samples } = reference.replay[0];
  assert.equal(samples.length, 30);
  const replay = await runProjectBuild({ buildDirectory: output, tool, expectedBuildId: built.record.buildId, expectedSnapshotId,
    physicsControlProgram: program, physicsReplaySceneId: samples[0].sceneId, timeoutMs: 60000 });
  assert.ok(replay.ok, JSON.stringify(replay.record?.diagnostics || replay.diagnostics));
  assert.ok(replay.record.physicsControl.complete && !replay.record.physics.limited);
  assert.deepEqual(replay.record.physics.samples, samples);
  assert.deepEqual(await fingerprint(root), restored);
  console.log(JSON.stringify({ status: 'passed', driver: hash(await fs.readFile(new URL(import.meta.url))),
    binarySha256: hash(await fs.readFile(binary)), authorArchive: reference.archive.sha256,
    nativeArchive: hash(await fs.readFile(repacked)), verifiedFilesPerRestore: Object.keys(reference.author).length,
    restores: 2, separateCompatibilityGuard: true, snapshotId: expectedSnapshotId, tool: built.record.tool,
    buildId: built.record.buildId, session: replay.record.sessionId, identicalSamples: samples.length }, null, 2));
} finally {
  await fs.rm(work, { recursive: true, force: true });
}
