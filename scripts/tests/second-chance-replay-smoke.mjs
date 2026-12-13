// Reopen the ZIP actually downloaded in Studio. Drive the assembly review,
// build and both preview launches in a fresh editor with a private display.
import '../adapters/node-studio-core.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { setTimeout as delay } from 'node:timers/promises';
import { transactionHash as hash } from '../lib/world-transaction-state.mjs';
import { buildHash } from '../adapters/node-build-snapshot.mjs';
import { projectBuildCacheRoot } from '../adapters/node-project-build.mjs';
import { fingerprint, json } from './helpers/world-behavior-create-fixture.mjs';
import { openBuildEditor } from './helpers/world-build-browser.mjs';
import { earlyRetry, windowRun } from './helpers/second-chance-routes.mjs';

const source = await fs.realpath(process.argv[3]), binary = process.argv[4];
assert.ok(path.isAbsolute(binary) && path.isAbsolute(process.env.VIENTO_GODOT_BIN));
const read = async file => JSON.parse(await fs.readFile(file, 'utf8'));
const browserFile = path.join(source, 'browser.json'), proof = await read(browserFile);
assert.equal(proof.status, 'passed');
assert.equal(proof.template.documents, 0);
assert.equal(proof.template.assets, 0);
assert.equal(proof.review.plan.sceneCount, 2);
assert.equal(path.basename(proof.archive.file), proof.archive.file);
const archive = path.join(source, proof.archive.file);
assert.equal(hash(await fs.readFile(archive)), proof.archive.sha256);
const output = await fs.mkdtemp('/tmp/viento-platformer-play-');
const temporary = await fs.mkdtemp('/tmp/viento-platformer-restored-');
const cleanups = [], fixture = { after: fn => cleanups.push(fn) };
const report = { status: 'running', startedAt: new Date().toISOString(), errors: [], screenshots: [], posts: [],
  authorReceipt: hash(await fs.readFile(browserFile)), archive: proof.archive, desktopTool: hash(await fs.readFile(binary)),
  driver: hash(await fs.readFile(new URL(import.meta.url))) };

async function startDisplay() {
  const child = spawn('python3', ['-B', 'scripts/tests/helpers/topdown-progress-input.py', '--editor'], {
    env: { ...process.env, VIENTO_PROGRESS_WINDOW_TITLE: 'Sky Crossing' }, stdio: ['pipe', 'pipe', 'inherit'],
  });
  const reader = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  fixture.after(async () => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    const done = once(child, 'exit');
    child.stdin.end();
    const timer = setTimeout(() => child.kill(), 3000);
    try { await done; } finally { clearTimeout(timer); }
  });
  async function receive() {
    const { value, done } = await reader.next();
    assert.ok(!done, 'X11 input driver exited');
    return JSON.parse(value);
  }
  const { display } = await receive();
  assert.match(display, /^:\d+$/);
  process.env.DISPLAY = display;
  process.env.XDG_SESSION_TYPE = 'x11';
  process.env.LIBGL_ALWAYS_SOFTWARE = '1';
  for (const key of ['WAYLAND_DISPLAY', 'WAYLAND_SOCKET', 'XAUTHORITY']) delete process.env[key];
  return async input => {
    child.stdin.write(JSON.stringify(input) + '\n');
    while (!(await receive()).session) { /* wait for all inputs */ }
  };
}

let editor;
try {
  const parent = path.join(temporary, 'import');
  await fs.mkdir(parent);
  const author = await fs.realpath(JSON.parse(execFileSync(binary, ['import', archive, parent], { timeout: 30000 })).root);
  assert.equal(path.dirname(author), await fs.realpath(parent));
  const restored = await fingerprint(author), { ['.viento/workspace.json']: marker, ...files } = restored;
  assert.ok(marker && (await read(path.join(author, '.viento/workspace.json'))).compatibilityGuard === true);
  assert.deepEqual(files, proof.author);
  report.author = files;

  const drive = await startDisplay();
  editor = await openBuildEditor({ fixture, temporary, author, output, report, generate: true });
  // Indexing materializes disposable .viento/cache entries on first open.
  // Compare the entire author tree and desktop marker separately from them.
  const indexed = await fingerprint(author);
  const cachePrefix = '.viento/cache/';
  const durable = tree => Object.fromEntries(Object.entries(tree).filter(([name]) => !name.startsWith(cachePrefix)));
  assert.deepEqual(durable(indexed), restored);
  report.indexFiles = Object.keys(indexed).filter(name => name.startsWith(cachePrefix)).length;
  const { click, capture, state, select, review, ready, lese, authors } = editor;
  async function complete(kind, previous) {
    for (const until = Date.now() + 120000; Date.now() < until; await delay(300)) {
      const { job } = await state();
      if (!job || job.id === previous || job.kind !== kind || ['queued', 'running'].includes(job.status)) continue;
      assert.equal(job.status, 'succeeded', json(job.diagnostics));
      const task = await lese({ scope: 'host-task', expectedJobId: job.id, arguments: { job: job.id },
        source: 'fn main(job: string) = studio.task.summary(job_id: job)' });
      assert.equal(task.jobId, job.id);
      assert.equal(task.status, 'succeeded');
      report.tasks.push(task);
      console.log(kind, job.status);
      return job;
    }
    throw Error('Timed out waiting for ' + kind);
  }
  report.tasks = [];
  await click('#worldBrowserBtn');
  const command = await select(proof.assembly.id, proof.assembly.file, 'project');
  await click(review);
  await ready('#projectBuildReviewContinue');
  const reviewed = await complete('plan');
  assert.deepEqual(reviewed.selection, command.selection);
  assert.equal(reviewed.plan.snapshotId, proof.review.plan.snapshotId);
  await click('#projectBuildReviewContinue');
  await click('#projectBuildGenerate');
  const built = await complete('build', reviewed.id);
  await ready('#projectBuildWindow');
  const cache = projectBuildCacheRoot({ XDG_CACHE_HOME: path.join(temporary, 'cache') });
  const directory = path.join(cache, 'editor', buildHash(author).slice(0, 24), 'org.viento.godot4', built.id);
  const record = await read(path.join(directory, 'build.json'));
  assert.equal(record.snapshotId, reviewed.plan.snapshotId);
  assert.equal(record.buildId, (await state()).latestBuild.id);
  report.build = { buildId: record.buildId, snapshotId: record.snapshotId, backend: record.backend.version, tool: record.tool };
  const paths = ['build.json', 'snapshot.json', 'backend-project.json', 'source-map.json',
    ...record.artifact.files.map(row => 'project/' + row.path)];
  const inventory = async () => Object.fromEntries(await Promise.all(paths.map(async name => [name, hash(await fs.readFile(path.join(directory, name)))])));
  report.frozen = await inventory();
  await capture('restored-build.png');
  const sessions = path.join(directory, 'sessions');
  const seen = new Set();
  let last = built.id;
  async function launch(input) {
    await click('#projectBuildWindow');
    await drive(input);
    const run = await complete('run', last);
    last = run.id;
    assert.equal(run.buildId, record.buildId);
    const fresh = (await fs.readdir(sessions)).filter(id => !seen.has(id));
    assert.equal(fresh.length, 1);
    seen.add(fresh[0]);
    const receipt = await read(path.join(sessions, fresh[0], 'session.json'));
    assert.equal(receipt.buildId, record.buildId);
    assert.equal(receipt.sessionId, fresh[0]);
    assert.equal(receipt.mode, 'window-preview');
    assert.equal(receipt.smoke, false);
    return receipt;
  }
  report.window = await windowRun(output, launch, proof.game);
  report.early = await earlyRetry(output, launch, proof.game);
  assert.deepEqual(report.posts.map(p => p.payload.action), ['plan', 'build', 'run', 'run']);
  assert.deepEqual(await inventory(), report.frozen);
  assert.deepEqual(await authors(), proof.author);
  assert.deepEqual(durable(await fingerprint(author)), restored);
  assert.deepEqual(report.errors, []);
  report.status = 'passed';
} catch (error) {
  await editor?.capture('failure-editor.png').catch(() => {});
  report.status = 'failed';
  throw error;
} finally {
  report.finishedAt = new Date().toISOString();
  await fs.writeFile(path.join(output, 'play.json'), json(report));
  console.log(json({ output, status: report.status }));
  for (const cleanup of cleanups.reverse()) await cleanup();
  await fs.rm(temporary, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}
