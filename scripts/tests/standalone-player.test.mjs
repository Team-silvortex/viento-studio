import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';
import { projectAssemblyAuthor, projectAssemblyBuildFixture } from './helpers/project-assembly-backend-fixture.mjs';
import { backendProjectFixture } from './helpers/backend-project-fixture.mjs';
import { buildHash } from '../adapters/node-build-snapshot.mjs';
import { godotPlayerOverlay } from '../backends/godot4-player.mjs';
import { GODOT4_EXECUTION_ADAPTER } from '../backends/godot4-adapter.mjs';
import { createExecutionBackendRegistry } from '../adapters/node-execution-backends.mjs';
import { createProjectBuildService } from '../lib/project-build-service.mjs';
import { createExportService } from '../lib/export-service.mjs';
import { createPlayerTask } from '../lib/project-player-task.mjs';
import { inspectBackendProject } from '../adapters/node-backend-project.mjs';
import { stagePlayerKit, inspectPlayerFile, playerStorageFailure } from '../adapters/node-player-kit.mjs';
import { planPlayerDelivery, verifyPlayerDelivery } from '../adapters/node-player-delivery.mjs';
import { runProjectBuildCommand } from '../project-build.mjs';
import { capturePlayerTask, playerSource, validatePlayerManifest, validatePlayerReceipt,
  PLAYER_FORMAT, PLAYER_KIT, PLAYER_PROFILE, PLAYER_KIND, PLAYER_TARGET } from '../../engine/standalone-player.mjs';

const linux = { skip: process.platform !== 'linux' || process.arch !== 'x64' };
const receiptError = { errorCode: 'player_receipt_invalid' };

test('player receipts bind every distribution pin, the reviewed assembly and one exact archive', async t => {
  const f = await projectAssemblyBuildFixture(t);
  const source = playerSource(f.project, f.manifestSha256);
  const manifest = { format: PLAYER_FORMAT, schemaVersion: 1, profile: PLAYER_PROFILE, source,
    files: [...PLAYER_KIT, ...['game.pck','README.txt'].map(path => ({ path, size: 1000, sha256: buildHash(path) }))] };
  const value = { manifest, bytes: 44500000, manifestSha256: buildHash('manifest'), archiveSha256: buildHash('archive') };
  assert.deepEqual(validatePlayerReceipt(value, source), value);
  assert.throws(() => validatePlayerManifest(manifest, { ...source, sourceRevision: 'sha256:' + buildHash('new') }), receiptError);
  let reads = 0;
  for (const mutate of [r => r.manifest.files.pop(), r => r.manifest.files.push(r.manifest.files[0]),
    r => r.manifest.files[0].size++, r => { r.manifest.files[1].sha256 = buildHash('fallback'); },
    r => { r.manifest.files[2].path = '../../license'; }, r => { r.manifest.profile.font.systemFallback = true; },
    r => { r.manifest.source.buildId = f.assemblyId; }, r => { r.manifest.files.at(-2).size = 0; },
    r => { r.manifest.source.buildToolSha256 = ''; }, r => { r.manifest.profile.progress = 'host'; },
    r => { r.downloadId = 'hidden'; }, r => { r.bytes = Infinity; }, r => { r.manifestSha256 = null; },
    r => Object.defineProperty(r.manifest.files[0], 'size', { get() { reads++; return 1; } })]) {
    const copy = structuredClone(value); mutate(copy);
    assert.throws(() => validatePlayerReceipt(copy, source), receiptError);
  }
  assert.equal(reads, 0);
});

test('release scheduling preserves the frozen game and author bytes, omits host output and refuses divergent wrappers', async t => {
  const f = await projectAssemblyBuildFixture(t);
  const files = f.generated.files, source = playerSource(f.project, f.manifestSha256);
  const hashes = () => [...files].map(([name, data]) => [name, buildHash(data)]);
  const before = hashes(), changes = await godotPlayerOverlay(files, source);
  assert.deepEqual(hashes(), before);
  assert.equal(changes.has('playtest.json'), false);
  assert.ok(!changes.has('project.godot'));
  assert.ok(![...changes.keys()].some(name => name.includes('/') || name.startsWith('behaviors/')));
  assert.match(changes.get('project-runtime.gd').toString(), /execution_budget\.can_visit/);
  assert.doesNotMatch(changes.get('execution-frame-emitter.gd').toString(), /print\(|observe/);
  assert.doesNotMatch(changes.get('execution-clock-host.gd').toString(), /VIENTO_PLAYTEST|sessionId/);
  if (files.has('progress-transport.gd')) assert.doesNotMatch(changes.get('progress-transport.gd').toString(), /HTTPRequest|OS\.get_environment/);
  assert.equal(JSON.parse(changes.get('player.json')).assemblyId, f.assemblyId);
  for (const [name, value] of [['player.json','{}'],['project-runtime.gd','bad'],['project.godot','bad']]) {
    await assert.rejects(godotPlayerOverlay(new Map([...files,[name,Buffer.from(value)]]), source), { errorCode: 'player_unsupported' });
  }
});

test('a changed or missing pinned tool cannot run and a symlink cannot replace a pinned input', linux, async t => {
  const f = await projectAssemblyBuildFixture(t);
  const paths = { editor: path.join(f.temporary, 'exporter'), kit: f.temporary };
  await assert.rejects(stagePlayerKit({ paths }), { errorCode: 'player_kit_missing' });
  await fs.writeFile(paths.editor, 'fixture', { mode: 0o700 });
  await assert.rejects(stagePlayerKit({ paths }), { errorCode: 'player_kit_invalid' });
  const file = path.join(f.temporary, 'copy');
  await fs.symlink(paths.editor, file);
  await assert.rejects(inspectPlayerFile(file, { limit: 1000 }), { code: 'ELOOP' });
  await assert.rejects(inspectPlayerFile(paths.editor, { limit: 1000, expected: { size: 7, sha256: buildHash('changed') } }), { errorCode: 'player_file_changed' });
  const inspection = await inspectBackendProject({ buildDirectory: f.directory });
  const assertCurrent = async () => {};
  await assert.rejects(planPlayerDelivery({ inspection, assertCurrent, paths }), { errorCode: 'player_kit_invalid' });
  await fs.appendFile(path.join(f.directory, 'project/project.godot'), '\n');
  await assert.rejects(planPlayerDelivery({ inspection, assertCurrent, paths }), { errorCode: 'backend_project_delivery_changed' });
});

test('CLI rejects mixed inputs, changed archives, unsupported scenes, overwrite, in-build output and cancellation', linux, async t => {
  const f = await projectAssemblyBuildFixture(t);
  const existing = path.join(f.temporary, 'chosen.zip');
  await fs.writeFile(existing, 'preserved');
  const command = ['--command','standalone','--build',f.directory,'--output',existing];
  for (const extra of [['--window'],['--playtest'],['--tool',process.execPath],['--root',f.author],['--package',existing],['--backend','org.viento.bevy']]) {
    await assert.rejects(runProjectBuildCommand([...command,...extra]), { errorCode: 'build_request_invalid' });
  }
  await assert.rejects(runProjectBuildCommand(command), { errorCode: 'player_output_exists' });
  await assert.rejects(runProjectBuildCommand([...command.slice(0,-1),path.join(f.directory,'game.zip')]), { errorCode: 'player_output_invalid' });
  await assert.rejects(runProjectBuildCommand(command, { signal: AbortSignal.abort() }), { name: 'AbortError' });
  await assert.rejects(verifyPlayerDelivery(existing), { errorCode: 'player_archive_invalid' });
  assert.equal(await fs.readFile(existing, 'utf8'), 'preserved');
  for (const backend of ['godot','bevy']) {
    const scene = await backendProjectFixture(t, { backend });
    const inspection = await inspectBackendProject({ buildDirectory: scene.directory });
    await assert.rejects(planPlayerDelivery({ inspection }), { errorCode: 'player_unsupported' });
  }
});

test('player task cancellation, timeout and failure never manufacture a completed receipt', async t => {
  const f = await projectAssemblyBuildFixture(t);
  const inspection = { project: f.project, inspection: { manifestSha256: f.manifestSha256 } };
  for (const status of ['cancelled','timeout','failed']) {
    const controller = new AbortController(), task = createPlayerTask(inspection, controller.signal);
    assert.equal(capturePlayerTask(task.job).phase, 'verify');
    task.onPhase('check');
    if (status === 'cancelled') {
      controller.abort();
      assert.equal(capturePlayerTask(task.job).phase, 'cancelling');
      assert.throws(() => task.publish({}), { name: 'AbortError' });
    } else assert.throws(() => task.publish({}), receiptError);
    task.reject({ errorCode: status === 'timeout' ? 'player_export_timeout' : '/tmp/private' });
    const end = capturePlayerTask(task.job);
    assert.equal(end.status, status);
    assert.equal(end.result, null);
    assert.equal(end.target, PLAYER_TARGET);
    assert.ok(!JSON.stringify(end).includes('private'));
  }
});

test('delivery rejects stale source and client paths before dispatch and keeps failed jobs retryable', linux, async t => {
  const world = await projectAssemblyAuthor(t);
  const cacheRoot = path.join(world.temporary, 'cache'), tool = path.join(world.temporary, 'tool');
  await fs.writeFile(tool, 'fixture', { mode: 0o700 });
  const prior = process.env.VIENTO_PLAYER_GODOT_BIN;
  process.env.VIENTO_PLAYER_GODOT_BIN = path.join(world.temporary, 'missing');
  t.after(() => { if (prior === undefined) delete process.env.VIENTO_PLAYER_GODOT_BIN; else process.env.VIENTO_PLAYER_GODOT_BIN = prior; });
  const backendRegistry = createExecutionBackendRegistry([{ ...GODOT4_EXECUTION_ADAPTER,
    async identify(executable) { return { executable, version: '4.7.2.stable', sha256: buildHash('fixture'), platform: 'linux', arch: 'x64' }; },
    async executePhase() { return { status: 'succeeded', exitCode: 0, stdout: '', stderr: '' }; },
  }]);
  const host = createProjectBuildService(world.author, { cacheRoot, backendRegistry, tool, deliveryEnabled: true });
  t.after(() => host.close());
  const delivery = createExportService(world.author, { planBackendProjectDelivery: host.deliveryPlan });
  await host.command({ action: 'build', targetId: world.assemblyId });
  for (let i = 0; i < 1500 && host.currentTask().status === 'running'; i++) await delay(10);
  const build = host.currentTask();
  assert.equal(build.status, 'succeeded');
  const inspection = await host.command({ action: 'inspect-project', buildId: build.buildId });
  const request = { kind: PLAYER_KIND, buildId: build.buildId, expectedManifestSha256: inspection.inspection.manifestSha256,
    expectedSnapshotId: inspection.project.snapshotId };
  for (const fields of [{ tool }, { font: tool }, { output: tool }, { template: tool }, { scratchRoot: world.author }, { action: 'run' }]) {
    await assert.rejects(delivery.create({ ...request, ...fields }), { errorCode: 'build_request_invalid' });
  }
  for (const stale of [{ expectedSnapshotId: 'sha256:' + buildHash('old') }, { expectedManifestSha256: buildHash('old') }]) {
    await assert.rejects(delivery.create({ ...request, ...stale }), { errorCode: 'backend_project_delivery_changed' });
  }
  assert.deepEqual(host.currentTask(), build);
  const original = fs.mkdtemp;
  for (const [cause, errorCode] of [
    [{ errno: -os.constants.errno.EDQUOT, code: 'Unknown system error -122' }, 'player_storage_quota'],
    [{ code: 'ENOSPC' }, 'player_storage_full'],
  ]) {
    let attempts = 0;
    const spy = t.mock.method(fs, 'mkdtemp', async (prefix, ...rest) => {
      if (path.basename(prefix) !== 'viento-player-') return original(prefix, ...rest);
      assert.equal(path.dirname(prefix), cacheRoot);
      attempts++;
      throw Object.assign(Error('private path'), cause);
    });
    try {
      await assert.rejects(delivery.create(request), { errorCode, statusCode: 507 });
      const failed = host.readPlayer(host.currentTask().jobId);
      assert.equal(failed.errorCode, errorCode);
      assert.equal(failed.status, 'failed');
      assert.equal(failed.result, null);
      assert.equal(attempts, 1);
      assert.ok(!JSON.stringify(failed).includes('private path'));
    } finally { spy.mock.restore(); }
  }
  await assert.rejects(delivery.create(request), { errorCode: 'player_kit_missing' });
  const failed = host.currentTask();
  assert.equal(failed.status, 'failed');
  assert.equal(host.readPlayer(failed.jobId).result, null);
  assert.equal(host.readPlayer(failed.jobId).errorCode, 'player_kit_missing');
  await assert.rejects(host.command({ action: 'cancel', jobId: build.jobId }), { errorCode: 'build_job_missing' });
  const fallback = await delivery.create({ ...request, kind: 'backend-project' });
  assert.ok(fallback.fileName.endsWith('.viento-build.zip'));
  await delivery.release(fallback.id);
});

test('staging a pinned tool distinguishes disk exhaustion from an invalid kit', linux, async t => {
  const paths = { editor: '/not-opened/fixture-godot', kit: '/not-opened/kit' };
  const denied = Object.assign(Error('private path'), { code: 'EACCES' });
  assert.equal(playerStorageFailure(denied), denied);
  const unavailable = Object.assign(Error('not a storage error'), { code: 'Unknown system error -122' });
  assert.equal(playerStorageFailure(unavailable), unavailable);
  for (const [code, expected] of [['EDQUOT','player_storage_quota'], ['ENOSPC','player_storage_full']]) {
    const spy = t.mock.method(fs, 'open', async () => { throw Object.assign(Error('private path'), { code }); });
    try { await assert.rejects(stagePlayerKit({ paths }), { errorCode: expected, statusCode: 507 }); }
    finally { spy.mock.restore(); }
  }
});
