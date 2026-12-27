import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runCommand } from '../lib/process.mjs';
import { exclude, dependencies } from './helpers/module-boundaries.mjs';

// A build captures author data. Only the query host can ask which tools
// are available. Even a lazy return through object.actions couples both.
const queryOrExecution = /^scripts\/(?:backends\/|adapters\/node-(?:world-projection|object-actions|execution-[^/]+)\.mjs$)/;

test('capturing a build cannot reach World query dispatch or an execution backend', async () => {
  await exclude('scripts/adapters/node-build-snapshot.mjs', queryOrExecution);
});

test('World snapshot readers have no query host, core loader or backend dependency', async () => {
  for (const entry of ['scripts/adapters/node-world-snapshot.mjs', 'scripts/lib/world-snapshot-reader.mjs']) {
    await exclude(entry, queryOrExecution);
    await exclude(entry, /^scripts\/adapters\/node-(?:studio-core|build-snapshot|world-commands)\.mjs$/);
  }
});

test('the query facade exposes the same fenced readers as the direct snapshot entry', async () => {
  const readers = await import('../adapters/node-world-snapshot.mjs');
  const facade = await import('../adapters/node-world-projection.mjs');
  for (const name of ['readWorldSnapshot', 'readWorldWithRegistry', 'readWorldProjection']) {
    assert.equal(typeof readers[name], 'function');
    assert.equal(facade[name], readers[name]);
  }
});

test('loading execution adapters does not load author capture, workspace access or the core loader', async () => {
  // Frozen generators import node-build-snapshot for file helpers. They must
  // not pay for capture until the host explicitly requests a scene.
  const eager = /^scripts\/(?:adapters\/node-(?:build-capture|world-snapshot|world-projection|studio-core)|lib\/(?:workspace|world-snapshot-reader))\.mjs$/;
  for (const entry of ['node-execution-backends', 'node-execution-tool', 'node-build-snapshot']) {
    await exclude('scripts/adapters/' + entry + '.mjs', eager, { staticOnly: true });
  }
  await exclude('scripts/adapters/node-build-files.mjs', /^(?:scripts|web|engine)\//);
});

test('capture is still checked for transitive imports when an entry was also checked for startup', async () => {
  const file = 'scripts/adapters/node-build-snapshot.mjs';
  const capture = 'scripts/adapters/node-build-capture.mjs';
  assert.ok(!(await dependencies(file, { staticOnly: true })).includes(capture));
  assert.ok((await dependencies(file)).includes(capture));
  await exclude(capture, queryOrExecution);
});

test('the build facade forwards file helpers and selection checks without changing their identity', async () => {
  const facade = await import('../adapters/node-build-snapshot.mjs');
  const files = await import('../adapters/node-build-files.mjs');
  const selection = await import('../adapters/node-build-selection.mjs');
  for (const [source, keys] of [
    [files, ['buildError', 'buildHash', 'readBuildFile']],
    [selection, ['assertBuildSelection', 'buildSelectionConflict', 'matchesBuildSelection']],
  ]) {
    for (const key of keys) {
      assert.equal(typeof source[key], 'function');
      assert.equal(facade[key], source[key]);
    }
  }
});

test('cold discovery and rejected requests stay lightweight until concurrent preview and build', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'studio-cold-capture-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  await fs.cp(new URL('../../examples/scene2d/', import.meta.url), root, { recursive: true });
  const probe = fileURLToPath(new URL('./helpers/build-capture-startup.mjs', import.meta.url));
  await runCommand(process.execPath, [probe, root]);
});

test('shared build file reads keep byte bounds, cancellation and the original error codes', async t => {
  const { readBuildFile, buildHash } = await import('../adapters/node-build-files.mjs');
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'studio-file-read-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const input = path.join(root, 'input'), bytes = Buffer.from([0, 23, 255, 0, 10]);
  await fs.writeFile(input, bytes);
  const copy = await readBuildFile(input, bytes.length);
  assert.deepEqual(copy, bytes);
  assert.equal(buildHash(copy), buildHash(bytes));
  await assert.rejects(readBuildFile(input, bytes.length - 1), { errorCode: 'build_input_limit' });
  const controller = new AbortController(), reason = new Error('cancelled before open');
  controller.abort(reason);
  await assert.rejects(readBuildFile(path.join(root, 'missing'), 1, controller.signal), error => error === reason);
  assert.deepEqual(await fs.readFile(input), bytes);
});

for (const example of ['scene-audio', 'scene-animation', 'topdown-collect']) {
  test('a cold host restores the saved plan for ' + example + ' without an author workspace', async t => {
    const { captureBuildSnapshot } = await import('../adapters/node-build-snapshot.mjs');
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'studio-reopen-'));
    t.after(() => fs.rm(root, { recursive: true, force: true }));
    const author = path.join(root, 'author'), directory = path.join(root, 'saved');
    await fs.cp(new URL('../../examples/' + example + '/', import.meta.url), author, { recursive: true });
    const target = example === 'topdown-collect'
      ? JSON.parse(await fs.readFile(path.join(author, 'progress-profile.json'), 'utf8')).assemblyId
      : 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
    const { ok, snapshotId, snapshot, diagnostics } = await captureBuildSnapshot(author, target);
    assert.ok(ok, JSON.stringify(diagnostics));
    await fs.mkdir(directory);
    await fs.writeFile(path.join(directory, 'snapshot.json'), JSON.stringify(snapshot));
    await fs.writeFile(path.join(directory, 'build.json'), JSON.stringify({
      format: 'viento-build-record', schemaVersion: 1, snapshotId, status: 'succeeded', backend: { id: 'org.viento.godot4' },
    }));
    await fs.rm(author, { recursive: true });
    const probe = fileURLToPath(new URL('./helpers/reopen-build.mjs', import.meta.url));
    await runCommand(process.execPath, [probe, directory, snapshotId]);
  });
}
