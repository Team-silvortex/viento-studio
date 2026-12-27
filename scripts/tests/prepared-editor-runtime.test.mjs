import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import test from 'node:test';
import { stageLinuxEditor } from '../../desktop/stage-linux.mjs';
import { inspectEditorRuntime } from './helpers/prepared-editor-runtime.mjs';

const sha = text => createHash('sha256').update(text).digest('hex');

async function prepared(t) {
  const temp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'editor-runtime-')));
  t.after(() => fs.rm(temp, { recursive: true, force: true }));
  const source = path.join(temp, 'source'), runtime = path.join(temp, 'runtime');
  async function write(root, name, text) {
    const file = path.join(root, name);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, text);
    return file;
  }
  const shared = {
    VERSION: '0.4.2\n', 'web/app.js': 'editor', 'scripts/desktop-server.mjs': 'desktop',
    'scripts/doc-site-server.mjs': 'serve', 'scripts/ops/rebuild.mjs': 'index',
    'scripts/source-folder.mjs': 'source', 'scripts/godot-preview.mjs': 'preview',
    'scripts/standardize-docs.mjs': 'standardize', 'scripts/build-static-doc-site.mjs': 'build',
    'engine/studio-core.wasm': 'core', 'engine/studio-core.build.json': JSON.stringify({ wasmSha256: sha('core') }),
  };
  for (const [file, text] of Object.entries(shared)) {
    await write(source, file, text);
    await write(runtime, file, text);
  }
  await write(source, 'desktop/node-runtime.json', JSON.stringify({ version: 'v24.0.0', licenseSha256: sha('license') }));
  await write(runtime, 'NODE-LICENSE', 'license');
  await write(runtime, 'package.json', JSON.stringify({ type: 'module', displayVersion: '0.4.2' }));
  const node = await write(temp, 'node', 'prepared sidecar');
  return { source, runtime, write, temp, node, inspect: (version = 'v24.0.0') => inspectEditorRuntime(source, runtime, node, version) };
}

test('prepared editor records the actual runtime and rejects stale or missing files', async t => {
  const { source, runtime, inspect, write } = await prepared(t);
  const receipt = await inspect();
  assert.equal(receipt.files, 13);
  assert.equal(receipt.nodeSha256, sha('prepared sidecar'));
  assert.equal(receipt.wasmSha256, sha('core'));
  assert.deepEqual(await inspect(), receipt);
  assert.ok(!JSON.stringify(receipt).includes(source));
  await assert.rejects(inspect('v10.0.0'), /sidecar/);
  await write(runtime, 'web/app.js', 'new editor');
  await assert.rejects(inspect(), /Mismatched desktop file/);
  await write(source, 'web/app.js', 'new editor');
  assert.notEqual((await inspect()).manifestSha256, receipt.manifestSha256);
  for (const name of ['web/app.js', 'scripts/source-folder.mjs', 'scripts/godot-preview.mjs',
    'scripts/standardize-docs.mjs', 'scripts/build-static-doc-site.mjs']) {
    await fs.unlink(path.join(runtime, name));
    await assert.rejects(inspect(), { message: 'Missing desktop resource: ' + name });
    await fs.copyFile(path.join(source, name), path.join(runtime, name));
  }
});

test('prepared editor rejects user data and tests even when they also exist in source', async t => {
  const { source, runtime, inspect, write } = await prepared(t);
  for (const name of ['web/data/work.json', 'scripts/tests/fixture.mjs', 'scripts/check-project.mjs', 'engine/progress.json', 'web/slot.viento-progress.json', 'project.viento.zip']) {
    await write(source, name, 'private');
    await write(runtime, name, 'private');
    await assert.rejects(inspect(), { code: 'ERR_ASSERTION' });
    await fs.unlink(path.join(runtime, name));
  }
  await inspect();
});

test('prepared editor verifies the packaged core against its build record', async t => {
  const { source, runtime, inspect, write } = await prepared(t);
  await inspect();
  for (const root of [source, runtime]) await write(root, 'engine/studio-core.wasm', 'different core');
  await assert.rejects(inspect(), { code: 'ERR_ASSERTION' });
});


async function incrementalBuild(t) {
  const { temp, source, runtime, write } = await prepared(t);
  const release = path.join(temp, 'release');
  const output = path.join(temp, 'new output');
  const current = path.join(source, 'desktop/resources');
  await fs.mkdir(path.join(source, 'schemas'));
  await write(source, 'src-tauri/binaries/viento-node-x86_64-unknown-linux-gnu', 'prepared sidecar');
  await write(release, 'viento-studio', 'host');
  await write(release, 'viento-node', 'prepared sidecar');
  await fs.cp(runtime, current, { recursive: true });
  await fs.cp(runtime, path.join(release, 'runtime'), { recursive: true });
  const stage = () => stageLinuxEditor({ source, release, output, version: 'v24.0.0' });
  return { stage, output, source, current, write, release };
}

test('a fresh prefix uses the current manifest and leaves the old release tree and previous output alone', async t => {
  const { stage, write, release, output } = await incrementalBuild(t);
  const old = await write(release, 'runtime/scripts/check-project.mjs', 'obsolete');
  await write(release, 'runtime/web/data/work.json', 'outside the manifest');
  const { prefix, hostSha256, runtime } = await stage();
  assert.equal(hostSha256, sha('host'));
  assert.equal(prefix, path.join(output, 'usr'));
  assert.equal(runtime.files, 13);
  assert.equal(await fs.readFile(path.join(prefix, 'bin/viento-node'), 'utf8'), 'prepared sidecar');
  const staged = path.join(prefix, 'lib/Viento Studio/runtime');
  assert.equal(await fs.readFile(path.join(staged, 'web/app.js'), 'utf8'), 'editor');
  for (const name of ['scripts/check-project.mjs', 'web/data/work.json']) {
    await assert.rejects(fs.access(path.join(staged, name)), { code: 'ENOENT' });
  }
  await assert.rejects(stage(), { code: 'EEXIST' });
  assert.equal(await fs.readFile(old, 'utf8'), 'obsolete');
  assert.equal(await fs.readFile(path.join(prefix, 'bin/viento-studio'), 'utf8'), 'host');
});

test('missing, modified or mixed release inputs never publish a partial editor', async t => {
  const { stage, output, release, write, source } = await incrementalBuild(t);
  const absent = () => assert.rejects(fs.access(output), { code: 'ENOENT' });
  const target = path.join(release, 'runtime/web/app.js');
  await fs.unlink(target);
  await assert.rejects(stage(), { code: 'ENOENT' });
  await absent();
  await fs.writeFile(target, 'other release');
  await assert.rejects(stage(), /Mismatched desktop file: web\/app.js/);
  await absent();
  await fs.writeFile(target, 'editor');
  await write(release, 'viento-node', 'different sidecar');
  await assert.rejects(stage(), /Different Node sidecar/);
  await absent();
  await write(release, 'viento-node', 'prepared sidecar');
  await write(source, 'scripts/lib/new-read.mjs', 'required by the checkout');
  await assert.rejects(stage(), /Missing prepared input: scripts\/lib\/new-read.mjs/);
  await absent();
});
