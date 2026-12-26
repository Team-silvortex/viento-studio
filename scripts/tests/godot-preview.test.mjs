import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { describeGodotProject, GODOT_PREVIEW_LIMITS } from '../../engine/godot-project-preview.mjs';
import { createNativeGodotDiagnostics } from '../../engine/godot-project-diagnostics.mjs';
import { inspectNativeProject, nativeProjectRoot } from '../adapters/node-godot-project-source.mjs';
import { createGodotPreviewService } from '../lib/godot-preview-service.mjs';
import { previewCommand } from '../godot-preview.mjs';
import { linux, nativeProject, simulatedEditor, calls, config, validScript, review, output } from './helpers/native-godot-project.mjs';

const code = errorCode => ({ errorCode });
const source = (view, name) => ({ snapshotId: view.snapshotId, index: view.project.files.findIndex(file => file.path === name) });

test('native entry resolves Godot 4 paths and unique text scene UIDs without executing expressions', () => {
  const scene = { path: '场景/a.tscn', kind: 'scene' };
  const describe = (text, map = new Map()) => describeGodotProject(text, [scene], map);
  const entry = 'uid://abc';
  assert.equal(describe(config(entry), new Map([[entry, scene.path]])).mainScene, scene.path);
  assert.equal(describe(config('res://' + scene.path)).mainScene, scene.path);
  assert.throws(() => describe(config(entry), new Map([[entry, null]])), code('godot_entry_missing'));
  assert.throws(() => describe(config().replace('version=5', 'version=4')), code('godot_project_format'));
  assert.throws(() => describe(config('res://../a.tscn')), code('godot_entry_missing'));
  assert.throws(() => describe(config().replace('"res://main.tscn"', 'load("res://场景/a.tscn")')), code('godot_entry_missing'));
});

test('diagnostics are bounded, split-stream aware and link only reviewed text files', () => {
  const items = [];
  const parser = createNativeGodotDiagnostics([{ path: 'a file.gd', readable: true }, { path: 'binary.tres', readable: false }],
    item => items.push(item));
  const push = (text, stream = 'stderr') => parser.push({ text, stream });
  push('\x1b[31mSCRIPT ER'); push('ROR: malformed\x1b[0m\n');
  push('res://a file.gd:99\n', 'stdout');
  push('   at: reload (res://a file.gd:'); push('7)\r\n');
  push('ERROR: unsupported\nres://binary.tres:1\nres://../a file.gd:8\n');
  push('x'.repeat(9000) + '\nWARNING: ignored\n');
  push('ERROR: more\n'.repeat(70) + 'ERROR: no final newline');
  assert.equal(parser.finish(), 73);
  assert.equal(items.length, GODOT_PREVIEW_LIMITS.diagnostics);
  assert.deepEqual(items[0], { message: 'SCRIPT ERROR: malformed', sourcePath: 'a file.gd', line: 7 });
  assert.deepEqual(items[1], { message: 'ERROR: unsupported' });
});

test('scan and source reads preserve bytes, ignore caches, and pin membership including empty directories', linux, async t => {
  const { folder, project, write, fingerprint } = await nativeProject(t);
  assert.throws(() => nativeProjectRoot('/project.godot'), code('godot_source_invalid'));
  assert.throws(() => nativeProjectRoot('project.godot'), code('godot_source_invalid'));
  assert.equal(nativeProjectRoot(project), folder);
  for (const file of ['.git/HEAD', '.godot/uid_cache.bin', '.viento/project.json', 'build/a.bin', 'exports/archive.zip', 'node_modules/file']) {
    await write(file, 'ignored');
  }
  const raw = '\ufeff# 日本語\r\n' + validScript;
  await write('scripts/start.gd', raw);
  await write('textures/.gdignore', '');
  await write('textures/background.png', Buffer.from([0x7f, 0, 0xff]));
  await write('malformed.cfg', Buffer.from([0xc0]));
  await write('large.gd', Buffer.alloc(GODOT_PREVIEW_LIMITS.sourceBytes + 1));
  await write('project.godot', config('uid://b1zzfz7aa4jg4'));
  const before = await fingerprint();
  const host = createGodotPreviewService({ project });
  t.after(() => host.close());
  const view = await host.inspect();
  assert.equal(view.project.mainScene, 'main.tscn');
  assert.equal(view.project.files.length, 7);
  assert.equal(view.project.scripts, 2);
  assert.equal(JSON.stringify(view).includes(folder), false);
  assert.equal((await host.source(source(view, 'scripts/start.gd'))).content, raw);
  await assert.rejects(host.source(source(view, 'malformed.cfg')), code('godot_source_encoding'));
  for (const file of ['large.gd', 'textures/background.png', 'missing']) {
    await assert.rejects(host.source(source(view, file)), code('godot_source_unavailable'));
  }
  assert.throws(() => host.run(review(view)), code('godot_tool_required'));
  assert.equal(await fingerprint(), before);
  assert.equal((await host.inspect({ refresh: true })).snapshotId, view.snapshotId);
  await fs.mkdir(path.join(folder, 'empty'));
  assert.notEqual((await host.inspect({ refresh: true })).snapshotId, view.snapshotId);
  await assert.rejects(host.source(source(view, 'scripts/start.gd')), code('godot_review_changed'));
  await write('another.tscn', await fs.readFile(path.join(folder, 'main.tscn')));
  await assert.rejects(host.inspect({ refresh: true }), code('godot_entry_missing'));
  assert.equal(host.status().reviewId, null);
});

test('refuse symlinks, oversized files and changed source before starting any executable', linux, async t => {
  const f = await nativeProject(t);
  const host = createGodotPreviewService({ project: f.project, executable: await simulatedEditor(f) });
  t.after(() => host.close());
  const view = await host.inspect();
  view.project.files[0].path = '../other';
  assert.equal((await host.inspect()).project.files[0].path, 'main.tscn');
  await f.write('scripts/start.gd', validScript.replace('READY', 'LATER'));
  await assert.rejects(host.source(source(view, 'scripts/start.gd')), code('godot_source_changed'));
  const { job } = host.run(review(view));
  assert.equal((await host.wait(job.jobId)).job.errorCode, 'godot_source_changed');
  await assert.rejects(calls(f), { code: 'ENOENT' });
  await f.write('scripts/start.gd', validScript);
  const restored = await host.inspect({ refresh: true });
  assert.equal(restored.snapshotId, view.snapshotId);
  assert.equal(restored.job, null);
  assert.notEqual(restored.reviewId, view.reviewId);
  const retry = host.run(review(restored)).job;
  assert.equal((await host.wait(retry.jobId)).job.status, 'succeeded');
  const link = path.join(f.folder, 'ref');
  await fs.symlink(f.root, link);
  await assert.rejects(inspectNativeProject(f.folder), code('godot_source_invalid'));
  await fs.unlink(link);
  await f.write('long.bin', '');
  await fs.truncate(path.join(f.folder, 'long.bin'), GODOT_PREVIEW_LIMITS.fileBytes + 1);
  await assert.rejects(inspectNativeProject(f.folder), code('godot_project_limit'));
});

test('one review admits one job; cancellation precedes drain and stale observers are inert', linux, async t => {
  const { project } = await nativeProject(t);
  const pending = Promise.withResolvers(), started = Promise.withResolvers();
  let launches = 0, late;
  const host = createGodotPreviewService({ project, executable: '/trusted/editor', execute: async options => {
    launches++;
    if (launches > 1) return;
    late = options;
    options.onPhase('import');
    options.onOutput({ text: 'before' });
    started.resolve();
    await pending.promise;
  } });
  t.after(() => { pending.resolve(); return host.close(); });
  const view = await host.inspect();
  assert.throws(() => host.run({ ...review(view), path: '/any' }), code('godot_request_invalid'));
  const { job, reviewId } = host.run(review(view));
  await started.promise;
  assert.throws(() => host.run(review(view)), code('godot_busy'));
  await assert.rejects(host.inspect({ refresh: true }), code('godot_busy'));
  assert.throws(() => host.cancel({ jobId: 'other' }), code('godot_job_missing'));
  assert.equal(host.cancel({ jobId: job.jobId }).job.phase, 'cancelling');
  assert.equal(late.signal.aborted, true);
  late.onOutput({ text: 'drained' }); late.onDiagnostic({ message: 'gone' }); late.onPhase('window');
  assert.equal(host.status().job.phase, 'cancelling');
  assert.throws(() => host.run({ reviewId, snapshotId: view.snapshotId }), code('godot_busy'));
  pending.resolve();
  assert.equal((await host.wait(job.jobId)).job.status, 'cancelled');
  assert.equal(host.readOutput(output(job.jobId)).logs.text, 'before');
  assert.equal(host.status().job.diagnostics.length, 0);
  assert.throws(() => host.run(review(view)), code('godot_review_changed'));
  const second = host.run(review(host.status())).job;
  late.onVersion('4.0'); late.onOutput({ text: 'stale' });
  assert.equal((await host.wait(second.jobId)).job.version, null);
  assert.equal(host.readOutput(output(second.jobId)).logs.text, '');
  assert.throws(() => host.cancel({ jobId: job.jobId }), code('godot_job_missing'));
  assert.equal(launches, 2);
});

test('close before first dispatch skips work and permanently revokes admission', linux, async t => {
  const { project } = await nativeProject(t);
  let count = 0;
  const host = createGodotPreviewService({ project, executable: '/tool', execute: () => { count++; } });
  const view = await host.inspect();
  host.run(review(view));
  const closing = host.close();
  assert.equal(closing, host.close());
  await closing;
  assert.equal(count, 0);
  assert.throws(() => host.status(), code('godot_closed'));
  await assert.rejects(host.inspect(), code('godot_closed'));
});

test('CLI inspection and explicit execution share snapshot, temporary saves and raw console ownership', linux, async t => {
  const f = await nativeProject(t);
  await f.write('.godot/marker', 'unchanged');
  await f.write('.viento/demo', 'unchanged');
  const before = await f.fingerprint();
  const argv = ['--project', f.project, '--godot', await simulatedEditor(f), '--command'];
  const info = await previewCommand([...argv, 'inspect']);
  assert.equal(info.files, 3);
  assert.equal(info.name, 'Twilight Station');
  await assert.rejects(previewCommand([...argv, 'run']), code('godot_request_invalid'));
  await assert.rejects(previewCommand([...argv, 'run', '--expected-snapshot', 'wrong']), code('godot_source_changed'));
  await assert.rejects(calls(f), { code: 'ENOENT' });
  const { job, logs } = await previewCommand([...argv, 'run', '--expected-snapshot', info.snapshotId]);
  assert.equal(job.status, 'succeeded', logs.text);
  assert.match(logs.text, /opaque game output/);
  assert.equal(job.retention.events.total, 0);
  assert.equal(job.snapshotId, info.snapshotId);
  assert.equal(job.buildId, null);
  const history = await calls(f);
  assert.deepEqual(history.map(value => value.args), [['--version'], ['--headless', '--import'], []]);
  assert.ok(history.every(entry => entry.home === history[0].home));
  await assert.rejects(fs.stat(history[0].home), { code: 'ENOENT' });
  assert.equal(await f.fingerprint(), before);
});

for (const [mode, errorCode, stages] of [['old', 'godot_tool_version', 1], ['parse', 'godot_import_errors', 2],
  ['error', 'godot_window_errors', 3], ['exit', 'godot_process_failed', 3], ['wait', 'godot_process_timeout', 3],
  ['flood', 'godot_process_output_limit', 3]]) {
  test('native process ' + mode + ' reports failure and reaps its private tree', linux, async t => {
    const f = await nativeProject(t);
    const host = createGodotPreviewService({ project: f.project, executable: await simulatedEditor(f, mode),
      windowMs: mode === 'wait' ? 500 : 5000 });
    t.after(() => host.close());
    const id = host.run(review(await host.inspect())).job.jobId;
    const { job } = await host.wait(id);
    assert.equal(job.errorCode, errorCode);
    assert.equal(job.status, mode === 'wait' ? 'timeout' : 'failed');
    if (mode === 'parse') assert.equal(job.diagnostics[0].line, 3);
    if (mode === 'error') {
      assert.equal(job.diagnostics[0].message, 'ERROR: runtime fault');
      assert.ok(host.readOutput(output(id)).logs.dropped > 0);
    }
    const history = await calls(f);
    assert.equal(history.length, stages);
    await assert.rejects(fs.stat(history[0].home), { code: 'ENOENT' });
  });
}
