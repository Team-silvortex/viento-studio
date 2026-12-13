// Exercise the same saved assemblies on both sides of a desktop archive import.
// Author fixtures come from the recorded Blank runs, never generated projects.
import '../adapters/node-studio-core.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { V2_GUARD } from '../lib/workspace.mjs';
import { transactionHash as hash } from '../lib/world-transaction-state.mjs';
import { fingerprint, json } from './helpers/world-behavior-create-fixture.mjs';
import { openBuildEditor, wait } from './helpers/world-build-browser.mjs';
import { checkPortableSave } from './helpers/check-portable-save.mjs';
import { checkWorkspaceExport } from './helpers/check-workspace-export.mjs';
import { exportWorkspace } from './helpers/second-chance-export.mjs';

const binary = process.argv[3];
assert.ok(binary && path.isAbsolute(binary), 'Pass Chrome and the absolute path to workspace-archive.');
assert.ok(process.env.VIENTO_GODOT_BIN && path.isAbsolute(process.env.VIENTO_GODOT_BIN), 'Set VIENTO_GODOT_BIN.');
const results = fileURLToPath(new URL('../../docs/test-results/', import.meta.url));
const read = async file => JSON.parse(gunzipSync(await fs.readFile(path.join(results, file, 'browser.json.gz'))));
const importZip = (file, parent) => JSON.parse(execFileSync(binary, ['import', file, parent],
  { stdio: 'pipe', timeout: 30000 })).root;
const output = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-portable-games-'));
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-portable-work-'));
const evidence = { node: process.version, driver: hash(await fs.readFile(new URL(import.meta.url))),
  importer: hash(await fs.readFile(binary)), godot: hash(await fs.readFile(process.env.VIENTO_GODOT_BIN)), games: [] };

async function inspect(editor, assembly, restored) {
  const { click, select, review, ready, state, lese } = editor;
  const tasks = [];
  async function checkTask(kind) {
    // A cold Godot import can outlast the ordinary 20-second UI wait.
    let job;
    for (const until = Date.now() + 120000; Date.now() < until; await delay(300)) {
      ({ job } = await state());
      if (job?.kind === kind && !['queued', 'running'].includes(job.status)) break;
    }
    assert.equal(job?.kind, kind);
    assert.equal(job.status, 'succeeded', json(job.diagnostics));
    const summary = await lese({ scope: 'host-task', expectedJobId: job.id, arguments: { job: job.id },
      source: 'fn main(job: string) = studio.task.summary(job_id: job)' });
    assert.equal(summary.jobId, job.id);
    assert.equal(summary.status, job.status);
    tasks.push(kind);
    return job;
  }
  await click('#worldBrowserBtn');
  const command = await select(assembly.id, assembly.sourcePath, 'project');
  const { worldId, revision, objectId } = command.selection;
  const actions = await lese({ scope: 'object-actions', expectedWorldId: worldId, expectedRevision: revision,
    source: 'fn main(object: string) = studio.object.actions(object_id: object)', arguments: { object: objectId } });
  for (const key of ['worldId', 'revision', 'objectId', 'sourceRevision']) assert.equal(actions[key], command.selection[key]);
  const offered = actions.actions.find(row => row.id === 'workspace.archive');
  assert.deepEqual(offered, { id: 'workspace.archive', output: 'author-zip', status: 'available', reason: null });
  await click(review);
  await ready('#projectBuildReviewContinue');
  const { selection, plan } = await checkTask('plan');
  assert.deepEqual(selection, command.selection);
  assert.equal((await state()).latestBuild, null);
  if (!restored) return { selection, plan, offered, tasks };
  await click('#projectBuildReviewContinue');
  await click('#projectBuildGenerate');
  await checkTask('build');
  await ready('#projectBuildWindow');
  const { latestBuild } = await state();
  assert.equal(latestBuild.targetId, assembly.id);
  assert.equal(latestBuild.snapshotId, plan.snapshotId);
  assert.equal(latestBuild.entrySceneId, plan.entrySceneId);
  return { selection, plan, offered, tasks, buildId: latestBuild.id };
}

async function visit(author, assembly, expected, output, restored) {
  const profile = await fs.mkdtemp(path.join(temporary, 'editor-'));
  const cleanups = [], fixture = { after: fn => cleanups.push(fn) };
  const report = { errors: [], saves: [], posts: [], screenshots: [], checks: [] };
  let editor;
  try {
    editor = await openBuildEditor({ fixture, temporary: profile, author, output, report, generate: restored });
    assert.deepEqual(report.before, expected);
    await editor.ready('#docList button[data-path]');
    await wait(editor.active, 'active document');
    if (!restored) {
      editor.saves = report.saves;
      report.saveChecks = await checkPortableSave(editor, author);
      report.exportChecks = await checkWorkspaceExport(editor, author, output);
      await exportWorkspace({ ...editor, report, output, wait });
    }
    const result = await inspect(editor, assembly, restored);
    assert.deepEqual(report.posts.filter(row => !row.payload.action.endsWith('-list')).map(row => row.payload.action), result.tasks);
    assert.deepEqual(await editor.authors(), expected);
    assert.deepEqual(report.errors, []);
    evidence.browser = report.browser;
    evidence.worker = report.workerSha256;
    return { ...result, archive: report.archive, saveChecks: report.saveChecks, exportChecks: report.exportChecks };
  } catch (error) {
    await editor?.capture('failure.png').catch(() => {});
    throw error;
  } finally {
    for (const cleanup of cleanups.reverse()) await cleanup();
  }
}

async function exercise(name, author, expected, assembly, reference) {
  const folder = path.join(output, name);
  await fs.mkdir(folder);
  const source = await visit(author, assembly, expected, folder, false);
  assert.equal(source.plan.sceneCount, reference.sceneCount ?? reference.sceneIds.length);
  assert.equal(source.plan.entrySceneId, reference.entrySceneId);
  assert.equal(source.plan.snapshotId, reference.snapshotId);
  // Neither the original path nor its build cache can serve the restored editor.
  await fs.rename(author, author + '-offline');
  const parent = await fs.mkdtemp(path.join(temporary, 'import-'));
  const archive = path.join(folder, source.archive.file);
  const bytes = await fs.readFile(archive);
  const truncated = path.join(temporary, name + '-partial.viento.zip');
  await fs.writeFile(truncated, bytes.subarray(0, bytes.length >> 1));
  assert.throws(() => importZip(truncated, parent), error => error.status === 1 && error.stderr.length > 0);
  assert.deepEqual(await fs.readdir(parent), []);

  async function restore() {
    const root = await fs.realpath(importZip(archive, parent));
    assert.equal(path.dirname(root), await fs.realpath(parent));
    const { ['.viento/workspace.json']: marker, ...files } = await fingerprint(root);
    assert.ok(marker);
    assert.deepEqual(JSON.parse(await fs.readFile(path.join(root, '.viento/workspace.json'))), V2_GUARD);
    assert.deepEqual(files, expected);
    return root;
  }
  const first = await restore();
  // Simulate local edits after the first import. They must survive importing again.
  await fs.appendFile(path.join(first, assembly.sourcePath), '\n');
  const local = await fingerprint(first);
  const second = await restore();
  assert.notEqual(second, first);
  assert.deepEqual(await fingerprint(first), local);
  assert.equal(hash(await fs.readFile(archive)), source.archive.sha256);
  const restored = await visit(second, assembly, expected, folder, true);
  assert.deepEqual(restored.selection, source.selection);
  assert.deepEqual(restored.plan, source.plan);
  assert.deepEqual(restored.offered, source.offered);
  const assets = Object.fromEntries(Object.entries(expected).filter(([file]) => file.startsWith('assets/')));
  const fonts = Object.keys(expected).filter(file => /\.(ttf|otf|ttc|woff2?)$/i.test(file));
  assert.equal(Object.keys(assets).length, source.plan.resourceCount);
  evidence.games.push({ name, files: Object.keys(expected).length, archive: source.archive,
    saveChecks: source.saveChecks, exportChecks: source.exportChecks, assets, fonts, leseArchive: source.offered,
    truncatedRejected: true, restores: 2, localEditPreserved: true, selection: source.selection, plan: source.plan,
    buildId: restored.buildId, leseTasks: { original: source.tasks, restored: restored.tasks } });
  console.log(name, 'passed');
}

try {
  const top = await read('full-blank-topdown/browser');
  assert.equal(top.ok, true);
  const root = path.join(temporary, 'courtyard');
  await fs.cp(path.join(results, 'full-blank-topdown/author-final'), root, { recursive: true });
  const files = Object.fromEntries(Object.entries(top.authorFinal.hashes).map(([file, sha]) => [file, 'sha256:' + sha]));
  assert.deepEqual(await fingerprint(root), files);
  await exercise('courtyard', root, files, top.authoring.assembly, top.plan);

  const sky = await read('menu-recovery-order');
  assert.equal(sky.status, 'passed');
  const zip = path.join(results, 'menu-recovery-order', sky.archive.file);
  assert.equal(hash(await fs.readFile(zip)), sky.archive.sha256);
  const imported = importZip(zip, temporary);
  await exercise('crossing', imported, sky.author, { id: sky.assembly.id, sourcePath: sky.assembly.file }, sky.review.plan);
  evidence.status = 'passed';
} finally {
  evidence.status ??= 'failed';
  await fs.writeFile(path.join(output, 'results.json'), json(evidence));
  console.log(json({ output, status: evidence.status }));
  await fs.rm(temporary, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}
