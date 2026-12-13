// Test an ordinary portable workspace after a desktop restore. No gameplay
// observer, injected script or generated project edit is used in the window.
import '../adapters/node-studio-core.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { planExport, writeExportZip } from '../lib/export-package.mjs';
import { transactionHash as hash } from '../lib/world-transaction-state.mjs';
import { buildProject } from '../adapters/node-project-build.mjs';
import { captureBuildSnapshot } from '../adapters/node-build-snapshot.mjs';
import { fingerprint, json } from './helpers/world-behavior-create-fixture.mjs';
import { earlyRetry, windowRun } from './helpers/second-chance-routes.mjs';
import { assembleHealthCourse } from './helpers/sky-crossing-health.mjs';

const browser = await fs.realpath(process.argv[2]), binary = process.argv[3], tool = process.env.VIENTO_GODOT_BIN;
assert.ok(binary && path.isAbsolute(binary) && tool && path.isAbsolute(tool));
const read = async file => JSON.parse(await fs.readFile(file, 'utf8'));
const output = await fs.mkdtemp('/tmp/viento-health-run-');
const work = await fs.mkdtemp('/tmp/viento-health-build-');
const report = { status: 'running', startedAt: new Date().toISOString(),
  browser: hash(await fs.readFile(path.join(browser, 'browser.json'))), driver: hash(await fs.readFile(new URL(import.meta.url))),
  fixture: hash(await fs.readFile(new URL('./helpers/sky-crossing-health.mjs', import.meta.url))),
  desktopTool: hash(await fs.readFile(binary)) };

function runWindow(directory, buildId, input) {
  const child = spawnSync('python3', ['-B', 'scripts/tests/helpers/topdown-progress-input.py', process.execPath,
    'scripts/project-build.mjs', '--command', 'run', '--build', directory, '--tool', tool, '--window', '--interactive', '--timeout-ms', '55000'],
  { env: { ...process.env, VIENTO_PROGRESS_WINDOW_TITLE: 'Sky Crossing', XDG_DATA_HOME: path.join(work, 'data'),
    XDG_CACHE_HOME: path.join(work, 'cache'), XDG_CONFIG_HOME: path.join(work, 'config') },
    input: input.map(row => JSON.stringify(row) + '\n').join(''), encoding: 'utf8', maxBuffer: 24 * 1024 ** 2, timeout: 75000 });
  assert.equal(child.status, 0, child.stderr.slice(-1000));
  const result = JSON.parse(child.stdout.trim().split('\n').at(-1));
  assert.equal(result.exit, 0, result.stderr.slice(-1200));
  const { record, ok } = JSON.parse(result.stdout);
  assert.ok(ok && record.status === 'succeeded' && record.buildId === buildId);
  return record;
}

try {
  const { root: source, targetId, ...fixture } = await assembleHealthCourse(browser, binary, work);
  report.author = await fingerprint(source);
  report.priorArchive = fixture.priorArchive;
  const snapshot = await captureBuildSnapshot(source, targetId);
  assert.ok(snapshot.ok, json(snapshot.diagnostics));
  const archive = path.join(output, 'Sky Crossing - Second Chance.viento.zip');
  await writeExportZip(await planExport(source, { kind: 'workspace' }), archive);
  report.archive = { file: path.basename(archive), sha256: hash(await fs.readFile(archive)) };
  const parent = path.join(work, 'import');
  await fs.mkdir(parent);
  const root = await fs.realpath(JSON.parse(execFileSync(binary, ['import', archive, parent], { timeout: 30000 })).root);
  assert.equal(path.dirname(root), await fs.realpath(parent));
  const restored = await fingerprint(root), { ['.viento/workspace.json']: marker, ...files } = restored;
  assert.ok(marker && (await read(path.join(root, '.viento/workspace.json'))).compatibilityGuard === true);
  assert.deepEqual(files, report.author);
  const directory = path.join(work, 'build');
  const result = await buildProject({ root, targetId, output: directory, tool, expectedSnapshotId: snapshot.snapshotId, timeoutMs: 90000 });
  assert.ok(result.ok, json(result.record?.diagnostics || result.diagnostics));
  const built = result.record;
  assert.equal(built.snapshotId, snapshot.snapshotId);
  report.build = { buildId: built.buildId, snapshotId: built.snapshotId, backend: built.backend.version, tool: built.tool };
  const paths = ['build.json', 'snapshot.json', 'backend-project.json', 'source-map.json',
    ...built.artifact.files.map(row => 'project/' + row.path)];
  const inventory = async () => Object.fromEntries(await Promise.all(paths.map(async name => [name, hash(await fs.readFile(path.join(directory, name)))])));
  report.frozen = await inventory();
  if (process.argv.includes('--window')) {
    const launch = input => runWindow(directory, built.buildId, input);
    report.window = await windowRun(output, launch, fixture);
    report.early = await earlyRetry(output, launch, fixture);
  }
  assert.deepEqual(await inventory(), report.frozen);
  assert.deepEqual(await fingerprint(root), restored);
  assert.deepEqual(await fingerprint(source), report.author);
  report.status = 'passed';
} finally {
  report.finishedAt = new Date().toISOString();
  await fs.writeFile(path.join(output, 'native.json'), json(report));
  console.log(json({ output, status: report.status, window: report.window?.positions, visits: report.window?.healthLog }));
  await fs.rm(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
