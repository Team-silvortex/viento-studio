// Opt-in real toolchain acceptance. Only a new disposable two-scene fixture
// and children started by this test are changed or interrupted.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { appendFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { projectAssemblyAuthor } from './helpers/project-assembly-backend-fixture.mjs';
import { createProjectBuildService } from '../lib/project-build-service.mjs';
import { createExportService } from '../lib/export-service.mjs';
import { PLAYER_KIND } from '../../engine/standalone-player.mjs';
import { exportPlayerDelivery } from '../adapters/node-player-delivery.mjs';

const entry = fileURLToPath(new URL('../project-build.mjs', import.meta.url));

test('real Linux player CLI and publication boundaries', { timeout: 480000 }, async t => {
  const { temporary, author, assemblyId } = await projectAssemblyAuthor(t);
  const buildDirectory = path.join(temporary, 'derived'), work = path.join(temporary, 'tools');
  const output = path.join(temporary, 'game with spaces.zip');
  await fs.mkdir(work);
  function command(args, expected = 0) {
    let child;
    const done = new Promise((resolve, reject) => {
      child = execFile(process.execPath, [entry, '--command', ...args], {
        timeout: 180000, env: { ...process.env, TMPDIR: work },
      }, (error, stdout, stderr) => {
        try {
          assert.equal(error?.code ?? 0, expected, stderr || stdout.slice(0, 400));
          const result = JSON.parse(stdout);
          assert.equal(result.ok, expected === 0);
          resolve(result);
        } catch (failure) { reject(failure); }
      });
    });
    return { child, done };
  }
  const args = ['standalone','--build',buildDirectory,'--output',output];
  const build = await command(['build','--root',author,'--target',assemblyId,'--output',buildDirectory]).done;
  const clean = async () => {
    assert.deepEqual((await fs.readdir(temporary)).filter(name => name.startsWith('.viento-player-')), []);
    assert.deepEqual((await fs.readdir(work)).filter(name => name.startsWith('viento-player-')), []);
  };
  await t.test('SIGINT during export returns cancelled and removes private files', async () => {
    const { child, done } = command(args, 1);
    const interrupt = async () => {
      while (child.exitCode === null && child.signalCode === null) {
        const root = (await fs.readdir(work)).find(name => name.startsWith('viento-player-'));
        if (root && await fs.stat(path.join(work, root, 'project/export_presets.cfg')).catch(() => null)) {
          assert.ok(child.kill('SIGINT'));
          return;
        }
        await delay(25);
      }
    };
    const [result] = await Promise.all([done, interrupt()]);
    assert.equal(result.status, 'cancelled');
    assert.equal(result.errorCode, 'player_cancelled');
    await assert.rejects(fs.stat(output), { code: 'ENOENT' });
    await clean();
  });
  await t.test('a verified retry binds the source, refuses overwrite and detects a wrong external digest', async () => {
    const { delivery } = await command(args).done;
    assert.equal(delivery.manifest.source.buildId, build.record.buildId);
    assert.equal(delivery.manifest.source.assemblyId, assemblyId);
    const verify = ['verify-player','--package',output,'--sha256'];
    assert.equal((await command(args, 1).done).errorCode, 'player_output_exists');
    assert.equal((await command([...verify, '0'.repeat(64)], 1).done).errorCode, 'player_archive_invalid');
    assert.deepEqual((await command([...verify, delivery.archiveSha256]).done).delivery, delivery);
    await clean();
    await fs.unlink(output);
  });
  await t.test('an external file appearing during verification wins publication', async () => {
    await assert.rejects(exportPlayerDelivery({ buildDirectory, output, onPhase(phase) {
      if (phase === 'check') writeFileSync(output, 'Another export', { flag: 'wx' });
    } }), { errorCode: 'player_output_exists' });
    assert.equal(await fs.readFile(output, 'utf8'), 'Another export');
    await clean();
    await fs.unlink(output);
  });
  await t.test('late changes to frozen evidence block publication even after ZIP creation', async () => {
    const copy = path.join(temporary, 'other build');
    await fs.cp(buildDirectory, copy, { recursive: true });
    const map = path.join(copy, 'source-map.json');
    await assert.rejects(exportPlayerDelivery({ buildDirectory: copy, output, onPhase(phase) {
      if (phase === 'check') appendFileSync(map, ' ');
    } }), { errorCode: 'backend_project_changed' });
    assert.ok((await fs.readFile(map, 'utf8')).endsWith(' '));
    await assert.rejects(fs.stat(output), { code: 'ENOENT' });
    await clean();
  });
  await t.test('a derived file changed after Godot export invalidates the pending ZIP', async () => {
    const file = path.join(buildDirectory, 'project/project.godot');
    await assert.rejects(exportPlayerDelivery({ buildDirectory, output, onPhase(phase) {
      if (phase === 'package') appendFileSync(file, '\n; concurrent edit\n');
    } }), { errorCode: 'backend_project_delivery_changed' });
    assert.match(await fs.readFile(file, 'utf8'), /; concurrent edit/);
    await assert.rejects(fs.stat(output), { code: 'ENOENT' });
    await clean();
  });
});

test('host task cancellation and shutdown revoke player preparation and clean partial output', { timeout: 240000 }, async t => {
  const { temporary, author, assemblyId } = await projectAssemblyAuthor(t);
  const host = createProjectBuildService(author, {
    cacheRoot: path.join(temporary, 'builds'), tool: process.env.VIENTO_GODOT_BIN, deliveryEnabled: true,
  });
  const exports = createExportService(author, { planBackendProjectDelivery: host.deliveryPlan });
  const cache = path.join(author, '.viento/cache/exports');
  const jobs = () => fs.readdir(cache).catch(error => { if (error.code === 'ENOENT') return []; throw error; });
  try {
    await host.command({ action: 'build', targetId: assemblyId });
    for (let i = 0; i < 2400 && host.currentTask().status === 'running'; i++) await delay(25);
    const build = host.currentTask();
    assert.equal(build.status, 'succeeded');
    const inspection = await host.command({ action: 'inspect-project', buildId: build.buildId });
    const request = { kind: PLAYER_KIND, buildId: build.buildId, expectedManifestSha256: inspection.inspection.manifestSha256,
      expectedSnapshotId: inspection.project.snapshotId };
    let previous = build.jobId;
    for (const phase of ['package','export']) {
      const pending = exports.create(request).then(value => ({ value }), error => ({ error }));
      let live;
      for (let i = 0; i < 2400; i++) {
        const task = host.currentTask();
        if (task.jobId !== previous) {
          assert.equal(task.kind, 'standalone');
          assert.equal(task.status, 'running');
          if (task.phase === phase) {
            if (phase === 'export') { live = task; break; }
            const [id] = await jobs();
            const written = id && (await fs.stat(path.join(cache, id, 'payload.zip')).catch(() => null))?.size;
            if (written > 0) { live = task; break; }
          }
        }
        await delay(25);
      }
      assert.ok(live, phase);
      await assert.rejects(host.command({ action: 'cancel', jobId: previous }), { errorCode: 'build_job_missing' });
      await assert.rejects(host.command({ action: 'build', targetId: assemblyId }), { errorCode: 'build_busy' });
      if (phase === 'package') {
        await host.command({ action: 'cancel', jobId: live.jobId });
      } else {
        await host.close();
        assert.throws(() => host.readPlayer(live.jobId), { errorCode: 'build_service_closed' });
      }
      const { value, error } = await pending;
      assert.equal(value, undefined);
      assert.equal(error.statusCode, 409);
      assert.equal(error.errorCode, 'player_cancelled');
      assert.deepEqual(await jobs(), []);
      assert.deepEqual((await fs.readdir(path.join(temporary, 'builds'))).filter(name => name.startsWith('viento-player-')), []);
      if (phase === 'package') {
        const task = host.readPlayer(live.jobId);
        assert.equal(task.status, 'cancelled');
        assert.equal(task.result, null);
        assert.equal(task.errorCode, error.errorCode);
      }
      previous = live.jobId;
    }
  } finally { await host.close(); }
});
