import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { validateBuildOutputLayout, selectBuildOutputs, BUILD_CLEANUP_SCOPES } from '../lib/build-output-policy.mjs';
import { cleanBuildOutputs } from '../adapters/node-build-cleanup.mjs';
import { cleanBuilds } from '../../desktop/clean.mjs';
import { appStoragePaths } from '../lib/app-storage.mjs';

const application = fileURLToPath(new URL('../../', import.meta.url));
const layout = JSON.parse(await fs.readFile(new URL('../lib/build-output-layout.json', import.meta.url), 'utf8'));
const hash = value => createHash('sha256').update(value).digest('hex');
const run = promisify(execFile);
async function fixture(t) {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-build-output-policy-'));
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const root = path.join(base, 'application'), storage = appStoragePaths({ env: {}, home: path.join(base, 'home') });
  await fs.mkdir(root);
  const write = async (name, bytes = 'cache') => {
    const file = path.isAbsolute(name) ? name : path.join(root, name); await fs.mkdir(path.dirname(file), { recursive: true }); await fs.writeFile(file, bytes); return file;
  };
  return { base, root, storage, write, options: { storage, env: {} } };
}

test('one frozen fixed catalog preserves all 26 historical default paths and exact order across all scopes', () => {
  const captured = validateBuildOutputLayout(layout), paths = captured.outputs.map(item => item.path);
  assert.equal(paths.length, 26); assert.equal(hash(JSON.stringify(paths)), '4a28b919ed9dedc2b4a904d6f56fcb585b051bcf5e2b929a0792716b9b722bb5');
  assert.deepEqual(BUILD_CLEANUP_SCOPES, ['rust', 'prepared', 'downloads', 'packaging', 'all']);
  assert.deepEqual(selectBuildOutputs(layout).map(item => item.path), paths);
  assert.deepEqual(selectBuildOutputs(layout, 'rust').map(item => item.path), ['crates/viento-studio-core/target', 'crates/viento-bevy-runtime/target', 'scripts/backends/bevy-rust/target', 'src-tauri/target']);
  assert.deepEqual(selectBuildOutputs(layout, 'downloads').map(item => item.path), ['desktop/.cache']);
  const prepared = selectBuildOutputs(layout, 'prepared'), packaging = selectBuildOutputs(layout, 'packaging');
  assert.equal(prepared.length, 21);
  assert.equal(packaging.length, 19);
  assert.deepEqual(packaging, prepared.filter(item => !['engine/studio-core.wasm', 'engine/studio-core.build.json'].includes(item.path)));
  assert.ok(Object.isFrozen(packaging));
  assert.ok(Object.isFrozen(captured.outputs[0]));
  assert.ok(!paths.some(item => /^(dist|workspaces|docs|node_modules|\.git)(\/|$)/.test(item)));
});

test('pure policy rejects malformed, executable, escaping, overlapping and ambiguous catalogs without calling accessors', () => {
  for (const mutate of [x => x.extra = true, x => x.schemaVersion = 2, x => x.outputs[0].scope = 'author', x => x.outputs[0].scope = 'packaging',
    x => x.outputs[0].path = '../outside', x => x.outputs[0].path = '/outside', x => x.outputs[0].path = 'crates\\target',
    x => x.outputs.push(x.outputs[0]), x => x.outputs.push({ path: 'src-tauri/target/extra', scope: 'rust' }), x => delete x.outputs[0]]) {
    const value = structuredClone(layout); mutate(value); assert.throws(() => validateBuildOutputLayout(value), TypeError);
  }
  let reads = 0; const accessor = structuredClone(layout);
  Object.defineProperty(accessor.outputs[0], 'path', { enumerable: true, get() { reads++; return 'dist'; } });
  assert.throws(() => validateBuildOutputLayout(accessor), TypeError); assert.equal(reads, 0);
  for (const scope of ['all/../', '', null, 1]) assert.throws(() => selectBuildOutputs(layout, scope), TypeError);
});

test('rust-only cleanup keeps usable WASM, prepared resources, Node sidecars, downloads, deliverables and author data', async t => {
  const f = await fixture(t), remove = selectBuildOutputs(layout, 'rust').map(item => `${item.path}/debug/cache`),
    keep = ['engine/studio-core.wasm', 'engine/studio-core.build.json', 'src-tauri/binaries/node', 'desktop/resources/web/app.js', 'desktop/.cache/node.tar.xz', 'dist/current/source.tar.gz', 'workspaces/story/documents/body.md'];
  for (const name of [...remove, ...keep]) await f.write(name, name);
  const preview = await cleanBuildOutputs(f.root, { ...f.options, scope: 'rust', dryRun: true });
  assert.equal(preview.targets.length, 4); assert.deepEqual(preview.removed, []); assert.equal(preview.estimates, true); assert.equal(preview.followsSymlinks, false);
  assert.ok(preview.totals.logicalBytes > 0); assert.ok(preview.totals.allocatedBytes >= 0);
  for (const name of remove) assert.equal(await fs.readFile(path.join(f.root, name), 'utf8'), name);
  const applied = await cleanBuildOutputs(f.root, { ...f.options, scope: 'rust' });
  assert.deepEqual(applied.removed, preview.targets.map(item => item.relative));
  for (const name of remove) await assert.rejects(fs.stat(path.join(f.root, name)), { code: 'ENOENT' });
  for (const name of keep) assert.equal(await fs.readFile(path.join(f.root, name), 'utf8'), name);
  assert.deepEqual(await cleanBuilds(f.root, { ...f.options, scope: 'rust' }), []);
});

test('packaging cleanup drops staged platform outputs and keeps the core, downloads and compiler caches', async t => {
  const f = await fixture(t), options = { ...f.options, scope: 'packaging' };
  const remove = ['src-tauri/binaries', 'src-tauri/gen/schemas', 'desktop/resources', 'desktop/ui/i18n', 'mobile/dist', 'src-tauri/gen/android/app/build'];
  const keep = ['engine/studio-core.wasm', 'engine/studio-core.build.json', 'desktop/.cache/node.tar.xz', 'src-tauri/target/debug/cache',
    'dist/current/source.tar.gz', 'src-tauri/gen/android/local.properties', 'workspaces/story/documents/body.md'];
  for (const name of remove) await f.write(`${name}/cache`);
  for (const name of keep) await f.write(name, name);
  const preview = await cleanBuildOutputs(f.root, { ...options, dryRun: true });
  assert.equal(preview.scope, 'packaging');
  assert.deepEqual(preview.removed, []);
  assert.deepEqual(preview.targets.map(item => item.relative), remove);
  assert.ok(preview.targets.every(item => item.scope === 'prepared'));
  for (const name of remove) assert.equal(await fs.readFile(path.join(f.root, name, 'cache'), 'utf8'), 'cache');
  assert.deepEqual(await cleanBuilds(f.root, options), remove);
  for (const name of remove) await assert.rejects(fs.stat(path.join(f.root, name)), { code: 'ENOENT' });
  for (const name of keep) assert.equal(await fs.readFile(path.join(f.root, name), 'utf8'), name);
  assert.deepEqual(await cleanBuilds(f.root, options), []);
});

test('packaging cleanup refuses a registered workspace before touching earlier platform outputs', async t => {
  const f = await fixture(t), earlier = await f.write('src-tauri/binaries/node', 'keep');
  const workspace = path.join(f.root, 'mobile/dist/story');
  const document = await f.write(path.join(workspace, 'documents/body.md'), 'author');
  await f.write(f.storage.libraryFile, JSON.stringify({ recent: [{ path: workspace }] }));
  for (const dryRun of [true, false]) {
    await assert.rejects(cleanBuildOutputs(f.root, { ...f.options, scope: 'packaging', dryRun }), /重叠/);
    assert.equal(await fs.readFile(earlier, 'utf8'), 'keep');
    assert.equal(await fs.readFile(document, 'utf8'), 'author');
  }
});

test('byte estimates deduplicate hardlinks and never traverse nested or top-level directory symlinks', async t => {
  const f = await fixture(t), target = path.join(f.root, 'src-tauri/target'); await fs.mkdir(target, { recursive: true });
  const bytes = Buffer.alloc(131072, 5); await fs.writeFile(path.join(target, 'first'), bytes); await fs.link(path.join(target, 'first'), path.join(target, 'second'));
  const outside = path.join(f.base, 'outside'); await fs.mkdir(outside); await fs.writeFile(path.join(outside, 'keep'), Buffer.alloc(1024 * 1024, 3));
  await fs.symlink(outside, path.join(target, 'outside-link'), 'dir');
  const report = await cleanBuildOutputs(f.root, { ...f.options, scope: 'rust', dryRun: true });
  assert.equal(report.totals.files, 2); assert.equal(report.totals.symlinks, 1); assert.ok(report.totals.logicalBytes < 200000);
  assert.ok(report.totals.logicalBytes >= bytes.length); await cleanBuildOutputs(f.root, { ...f.options, scope: 'rust' });
  assert.equal((await fs.readFile(path.join(outside, 'keep'))).length, 1024 * 1024);
  await fs.symlink(outside, target, 'dir'); await cleanBuildOutputs(f.root, { ...f.options, scope: 'rust' });
  await assert.rejects(fs.lstat(target), { code: 'ENOENT' }); assert.equal((await fs.readFile(path.join(outside, 'keep'))).length, 1024 * 1024);
});

for (const mode of ['workspace', 'external-assets']) test(`every recent library ${mode} prevents deletion before any earlier output is removed`, async t => {
  const f = await fixture(t); const earlier = await f.write('crates/viento-studio-core/target/debug/keep', 'early');
  const workspace = mode === 'workspace' ? path.join(f.root, 'src-tauri/target/story') : path.join(f.base, 'recent-work');
  const assetRoot = path.join(f.root, 'src-tauri/target/assets');
  await f.write(path.join(workspace, 'documents/body.md'), 'author');
  if (mode === 'external-assets') await f.write(path.join(workspace, '.viento/local.json'), JSON.stringify({ version: 1, assetStores: { main: assetRoot } }));
  await f.write(storageFile(f.storage), JSON.stringify({ recent: [{ path: path.join(f.base, 'already-moved') }, { path: workspace }] }));
  if (mode === 'external-assets') await f.write(path.join(assetRoot, 'image.png'), 'asset');
  for (const dryRun of [true, false]) {
    await assert.rejects(cleanBuildOutputs(f.root, { ...f.options, scope: 'rust', dryRun }), /重叠/);
    assert.equal(await fs.readFile(earlier, 'utf8'), 'early');
    assert.equal(await fs.readFile(path.join(workspace, 'documents/body.md'), 'utf8'), 'author');
  }
});
function storageFile(storage) { return storage.libraryFile; }

test('malformed recent library and explicit local binding data fail before any deletion', async t => {
  const f = await fixture(t), earlier = await f.write('src-tauri/target/debug/keep', 'keep');
  for (const value of [null, {}, { recent: null }, { recent: [null] }, { recent: [{ path: 'relative' }] }]) {
    await f.write(f.storage.libraryFile, JSON.stringify(value));
    await assert.rejects(cleanBuildOutputs(f.root, { ...f.options, scope: 'rust' }), /作品库/);
    assert.equal(await fs.readFile(earlier, 'utf8'), 'keep');
  }
  const workspace = path.join(f.base, 'selected'); await f.write(f.storage.libraryFile, JSON.stringify({ recent: [{ path: workspace }] }));
  for (const value of [null, { version: 2 }, { version: 1, assetStores: null }, { version: 1, assetStores: { main: null } }, { version: 1, assetStores: { main: '' } }]) {
    await f.write(path.join(workspace, '.viento/local.json'), JSON.stringify(value));
    await assert.rejects(cleanBuildOutputs(f.root, { ...f.options, scope: 'rust' }), /素材绑定/);
    assert.equal(await fs.readFile(earlier, 'utf8'), 'keep');
  }
});

test('a newly registered workspace during inspection is rechecked before all mutations', async t => {
  const f = await fixture(t), target = path.join(f.root, 'src-tauri/target'); await f.write('src-tauri/target/keep', 'new author');
  const original = fs.readdir; let changed = false;
  fs.readdir = async (...args) => { const entries = await original(...args); if (args[0] === target && !changed) {
    changed = true; await f.write(f.storage.libraryFile, JSON.stringify({ recent: [{ path: target }] }));
  } return entries; };
  try { await assert.rejects(cleanBuildOutputs(f.root, { ...f.options, scope: 'rust' }), /重叠/); }
  finally { fs.readdir = original; }
  assert.equal(changed, true); assert.equal(await fs.readFile(path.join(target, 'keep'), 'utf8'), 'new author');
});

test('a parent replaced by a link during byte inspection cannot be followed on apply or delete any earlier item', async t => {
  const f = await fixture(t), parent = path.join(f.root, 'crates/viento-studio-core'), target = path.join(parent, 'target'), moved = path.join(f.base, 'moved-parent');
  await fs.mkdir(target, { recursive: true }); const marker = await f.write('src-tauri/target/keep', 'later');
  const original = fs.readdir; let changed = false;
  fs.readdir = async (...args) => { const entries = await original(...args); if (args[0] === target && !changed) {
    changed = true; await fs.rename(parent, moved); await fs.symlink(moved, parent, 'dir');
  } return entries; };
  try { await assert.rejects(cleanBuildOutputs(f.root, { ...f.options, scope: 'rust' }), /父路径/); }
  finally { fs.readdir = original; }
  assert.equal(changed, true); assert.ok((await fs.lstat(parent)).isSymbolicLink()); assert.equal(await fs.readFile(marker, 'utf8'), 'later');
  assert.ok((await fs.stat(path.join(moved, 'target'))).isDirectory());
});

test('source packaging shares exactly the cleanup declaration while local/signing exclusions remain archive-only', async t => {
  const f = await fixture(t), script = path.join(application, 'desktop/package-source.py'), options = { env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' }, timeout: 15000 };
  let result;
  try { result = await run('python3', ['-B', '-c', 'import json,runpy,sys; p=runpy.run_path(sys.argv[1]);print(json.dumps(sorted(p["GENERATED"])))', script], options); }
  catch (error) {
    if (error.code === 'ENOENT') { t.skip('Python is required only for source archive verification'); return; }
    throw error;
  }
  const actual = JSON.parse(result.stdout), paths = layout.outputs.map(item => item.path), extras = ['web/data', 'src-tauri/gen/android/.idea', 'src-tauri/gen/android/local.properties', 'src-tauri/gen/android/key.properties', 'src-tauri/gen/android/keystore.properties'];
  assert.deepEqual(actual, [...paths, ...extras].sort()); assert.ok(extras.every(item => !paths.includes(item)));
  const bad = structuredClone(layout); bad.outputs[0].path = '../source'; const file = await f.write('bad-layout.json', JSON.stringify(bad));
  await assert.rejects(run('python3', ['-B', '-c', 'import pathlib,runpy,sys;runpy.run_path(sys.argv[1])["load_generated_outputs"](pathlib.Path(sys.argv[2]))', script, file], options), /Invalid fixed build-output layout/);
});

test('CLI preserves default text while strict scopes and JSON expose only inspected fixed targets', async t => {
  const f = await fixture(t), files = ['desktop/clean.mjs', 'scripts/adapters/node-build-cleanup.mjs', 'scripts/lib/build-output-policy.mjs', 'scripts/lib/build-output-layout.json', 'scripts/lib/app-storage.mjs'];
  for (const file of files) await f.write(file, await fs.readFile(path.join(application, file)));
  await f.write('src-tauri/target/debug/cache', 'cache'); await f.write('engine/studio-core.wasm', 'usable');
  const env = { ...process.env, XDG_CONFIG_HOME: path.join(f.base, 'config'), XDG_DATA_HOME: path.join(f.base, 'data') }; delete env.VIENTO_WORKSPACE_ROOT;
  const script = path.join(f.root, 'desktop/clean.mjs');
  const text = await run(process.execPath, [script, '--dry-run'], { env }); assert.match(text.stdout, /^将清理 2 个构建项：engine\/studio-core.wasm, src-tauri\/target/);
  const output = JSON.parse((await run(process.execPath, [script, '--scope', 'rust', '--dry-run', '--json'], { env })).stdout);
  assert.equal(output.scope, 'rust'); assert.deepEqual(output.targets.map(item => item.relative), ['src-tauri/target']); assert.equal(output.estimates, true); assert.deepEqual(output.removed, []);
  await f.write('desktop/resources/web/editor.js');
  const preview = JSON.parse((await run(process.execPath, [script, '--scope', 'packaging', '--dry-run', '--json'], { env })).stdout);
  assert.equal(preview.scope, 'packaging');
  assert.deepEqual(preview.targets.map(item => item.relative), ['desktop/resources']);
  assert.deepEqual(preview.removed, []);
  for (const args of [['--scope', 'unknown'], ['--root', '/'], ['--scope'], ['--json=true']]) await assert.rejects(run(process.execPath, [script, ...args], { env }));
  assert.equal(await fs.readFile(path.join(f.root, 'src-tauri/target/debug/cache'), 'utf8'), 'cache');
  assert.equal(await fs.readFile(path.join(f.root, 'engine/studio-core.wasm'), 'utf8'), 'usable');
});
