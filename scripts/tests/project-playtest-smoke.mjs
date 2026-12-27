// Linux opt-in acceptance. Start from a pinned portable project, open Studio,
// then play an ordinary window using physical key edges on a private X server.
import '../adapters/node-studio-core.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { setTimeout as delay } from 'node:timers/promises';
import { transactionHash as hash } from '../lib/world-transaction-state.mjs';
import { buildHash } from '../adapters/node-build-snapshot.mjs';
import { projectBuildCacheRoot } from '../adapters/node-project-build.mjs';
import { fingerprint } from './helpers/world-behavior-create-fixture.mjs';
import { openBuildEditor, wait } from './helpers/world-build-browser.mjs';
import { selectEditorRuntime } from './helpers/prepared-editor-runtime.mjs';
import { buildWorkflowInputs } from './helpers/build-workflow-inputs.mjs';
import { PLAYTEST } from '../../engine/project-playtest.mjs';

const source = 'docs/test-results/portable-author-games';
const read = async file => JSON.parse(await fs.readFile(file, 'utf8'));
const name = process.env.VIENTO_PLAYTEST_GAME;
const seconds = Number(process.env.VIENTO_PLAYTEST_SECONDS ?? 1800);
assert.ok(['courtyard', 'crossing'].includes(name) && Number.isInteger(seconds) && seconds >= 12 && seconds <= 2100);
const game = (await read(path.join(source, 'results.json'))).games.find(row => row.name === name);
const courtyard = name === 'courtyard';
const archive = path.join(source, game.archive.file);
assert.equal(path.basename(archive), game.archive.file);
assert.equal(hash(await fs.readFile(archive)), game.archive.sha256);
const output = await fs.mkdtemp(path.join(os.tmpdir(), 'playtest-' + name + '-'));
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'studio-playtest-'));
const author = path.join(temporary, 'workspace');
const cleanup = [], fixture = { after: fn => cleanup.push(fn) };
const report = { errors: [], posts: [], screenshots: [] };
const sourceMap = () => buildWorkflowInputs([
  'engine/project-playtest.mjs', 'engine/project-playtest-anchors.mjs', 'engine/project-playtest-reader.mjs',
  'engine/project-playtest-task.mjs', 'scripts/tests/project-playtest-smoke.mjs',
]);
const evidence = { name, seconds, sources: await sourceMap(), archive: game.archive.sha256, driver: hash(await fs.readFile(new URL(import.meta.url))),
  godot: hash(await fs.readFile(process.env.VIENTO_GODOT_BIN)), status: 'failed', memoryKiB: [], cycles: 0, keyPresses: 0 };
console.log('Evidence', output);

async function startDisplay() {
  const child = spawn('python3', ['-B', 'scripts/tests/helpers/topdown-progress-input.py', '--playtest'], {
    env: { ...process.env, VIENTO_PROGRESS_WINDOW_TITLE: courtyard ? 'Crystal Courtyard' : 'Sky Crossing' },
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  fixture.after(async () => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    const done = once(child, 'exit');
    child.stdin.end();
    const timer = setTimeout(() => child.kill(), 3000);
    try { await done; } finally { clearTimeout(timer); }
  });
  const reader = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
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
  return async message => {
    child.stdin.write(message === 'start' ? 'start\n' : JSON.stringify(message) + '\n');
    assert.equal((await receive())[message === 'start' ? 'ready' : 'done'], true);
  };
}

async function memory(project) {
  const children = async pid => (await fs.readFile('/proc/' + pid + '/task/' + pid + '/children', 'utf8')).trim().split(' ').filter(Boolean);
  const rss = async pid => {
    const status = await fs.readFile('/proc/' + pid + '/status', 'utf8');
    const values = { rss: Number(/^VmRSS:\s+(\d+)/m.exec(status)?.[1]), peak: Number(/^VmHWM:\s+(\d+)/m.exec(status)?.[1]),
      swap: Number(/^VmSwap:\s+(\d+)/m.exec(status)?.[1] ?? 0) };
    assert.ok(Object.values(values).every(n => Number.isSafeInteger(n) && n >= 0) && values.rss > 0);
    return values;
  };
  for (const host of await children(process.pid)) {
    try {
      for (const gamePid of await children(host)) {
        if (await fs.readlink('/proc/' + gamePid + '/cwd') === project) {
          return { host: await rss(host), game: await rss(gamePid) };
        }
      }
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  throw Error('Cannot identify the project process in this test session.');
}

try {
  const runtime = await selectEditorRuntime(process.cwd(), evidence);
  await fs.mkdir(author);
  execFileSync('unzip', ['-q', archive, '-x', 'manifest.json', '-d', author]);
  const durable = async () => Object.fromEntries(Object.entries(await fingerprint(author)).filter(([file]) => !file.startsWith('.viento/cache/')));
  const restored = await durable();
  const drive = await startDisplay();
  const key = async (key, ms = 100) => { await drive({ key, ms }); evidence.keyPresses++; };
  const assemblyPath = courtyard ? 'documents/projects/game.json' : 'documents/projects/crossing.json';
  const assembly = await read(path.join(author, assemblyPath));
  const level = assembly.sceneIds[courtyard ? 1 : 0];
  const editor = await openBuildEditor({ app: runtime.root, fixture, temporary, author, output, report, generate: true });
  const { click, select, review, state, evaluate, capture, ready, lese } = editor;
  async function jobFor(kind, terminal = true) {
    for (const until = Date.now() + 120000; Date.now() < until; await delay(250)) {
      const { job } = await state();
      if (job?.kind !== kind) continue;
      if (job.status === 'running' && !terminal) return job;
      if (['running', 'queued'].includes(job.status)) continue;
      assert.equal(job.status, 'succeeded', JSON.stringify(job.diagnostics));
      return job;
    }
    throw Error('Timed out waiting for ' + kind);
  }
  const task = async job => lese({ scope: 'host-task', expectedJobId: job.id, arguments: { job: job.id },
    source: 'fn main(job: string) = studio.task.playtest(job_id: job)' });
  await click('#worldBrowserBtn');
  const command = await select(game.selection.objectId, assemblyPath, 'project');
  await click(review);
  await ready('#projectBuildReviewContinue');
  const planned = await jobFor('plan');
  assert.deepEqual(planned.selection, command.selection);
  assert.equal(planned.plan.snapshotId, game.plan.snapshotId);
  await click('#projectBuildReviewContinue');
  await click('#projectBuildGenerate');
  const built = await jobFor('build');
  console.log('Built', built.id);
  await ready('#projectBuildPlaytest');
  const cache = projectBuildCacheRoot({ XDG_CACHE_HOME: path.join(temporary, 'cache') });
  const directory = path.join(cache, 'editor', buildHash(author).slice(0, 24), 'org.viento.godot4', built.id);
  const manifest = await read(path.join(directory, 'build.json'));
  const paths = ['build.json', 'snapshot.json', 'backend-project.json', 'source-map.json',
    ...manifest.artifact.files.map(row => 'project/' + row.path)];
  const inventory = async () => Object.fromEntries(await Promise.all(paths.map(async file => [file, hash(await fs.readFile(path.join(directory, file)))])));
  const frozen = await inventory();
  Object.assign(evidence, { browser: report.browser, worker: report.workerSha256, snapshotId: planned.plan.snapshotId,
    buildId: manifest.buildId, backend: manifest.backend.version });
  const started = performance.now();
  await click('#projectBuildPlaytest');
  const job = await jobFor('run', false);
  assert.equal(job.mode, 'playtest');
  assert.equal(job.buildId, manifest.buildId);
  const observe = async () => {
    const { job: live } = await state();
    assert.equal(live.id, job.id);
    assert.equal(live.status, 'running', JSON.stringify(live.diagnostics));
    assert.equal(live.runtime, null);
    if (live.playtest) assert.ok(live.playtest.recent.length <= PLAYTEST.retainedSamples);
    return live.playtest?.latest;
  };
  await drive('start');
  await wait(async () => (await observe())?.sceneId === assembly.entrySceneId, 'entry scene');
  const live = await task(job);
  assert.equal(live.status, 'running');
  assert.equal(live.sessionId, (await observe()).sessionId);
  assert.equal(live.snapshotId, game.plan.snapshotId);
  await ready('#projectBuildPlaytestPanel');
  const languages = { en: 'Extended playtest', ja: '長時間プレイテスト', 'zh-CN': '持续试玩' };
  for (const [language, label] of Object.entries(languages)) {
    await evaluate("(await import('/web/i18n/index.js')).applyLanguage(" + JSON.stringify(language) + ")");
    assert.equal(await evaluate("document.querySelector('#projectBuildPlaytest').textContent"), label);
    assert.ok(await evaluate("document.querySelector('#projectBuildPlaytestPanel').checkVisibility()"));
  }
  evidence.languages = Object.keys(languages);
  await click('#projectBuildClose');
  await click('#projectBuildBtn');
  await ready('#projectBuildCancel');
  await ready('#projectBuildPlaytestPanel');
  assert.equal((await observe()).sessionId, live.sessionId);
  assert.equal(report.posts.filter(row => row.payload.action === 'run').length, 1);
  evidence.reopened = true;
  if (courtyard) {
    await key('Down'); await key('Return');
    await wait(async () => (await observe()).sceneId === level, 'start menu');
    await key('p');
    await wait(async () => (await observe()).paused, 'pause menu');
    const paused = await observe();
    await wait(async () => (await observe()).index > paused.index, 'heartbeat during pause');
    const held = await observe();
    assert.equal(held.gameMs, paused.gameMs);
    evidence.pausedMs = held.wallMs - paused.wallMs;
    await key('Return');
    await wait(async () => !(await observe()).paused, 'resume play');
  }
  const sessionId = (await observe()).sessionId;
  const session = path.join(directory, 'sessions', sessionId);
  let nextReading = 0, priorVisit = 0, unchanged = 0;
  do {
    const frame = await observe();
    if (frame.wallMs >= nextReading) {
      const usage = await memory(path.join(session, 'project'));
      const point = { wallMs: frame.wallMs, gameMs: frame.gameMs, visits: frame.totals.sceneVisits,
        events: frame.totals.eventPublishes, states: frame.counts.stateRevision, ...usage };
      evidence.memoryKiB.push(point);
      console.log(JSON.stringify(point));
      nextReading = frame.wallMs + (seconds >= 1800 ? 60000 : 5000);
    }
    if (Math.min(frame.wallMs, frame.gameMs) >= seconds * 1000) break;
    assert.ok(performance.now() - started < (seconds + 300) * 1000, 'playtest made insufficient progress');
    if (courtyard) {
      await key('Right', 610);
      await key('Up', 555);
      if (!evidence.cycles) await drive({ capture: path.join(output, 'game.png') });
      await key('r');
      await delay(520);
    } else {
      // A slow display can miss a key edge. Re-center against the start
      // boundary if repeated attempts did not reach a new visit.
      unchanged = priorVisit === frame.totals.sceneVisits ? unchanged + 1 : 0;
      priorVisit = frame.totals.sceneVisits;
      if (unchanged >= 2) {
        await key('Left', 1300); await key('Right', 850);
        await key('Left', 1050); await key('Right', 850);
      } else {
        await key('Right', 340); await key('Left', 338); await key('Right', 340);
      }
      await delay(420);
      if (!evidence.cycles) await drive({ capture: path.join(output, 'game.png') });
      await key('Return');
      await delay(820);
    }
    evidence.cycles++;
  } while (true);
  await key('Escape');
  const final = await jobFor('run');
  const view = final.playtest, last = view.latest;
  assert.equal(final.id, job.id);
  assert.equal(view.phase, 'finished');
  assert.equal(last.kind, 'finished');
  assert.equal(last.sessionId, sessionId);
  assert.ok(Math.min(last.gameMs, last.wallMs) >= seconds * 1000);
  assert.ok(last.totals.eventPublishes > 0 && last.counts.stateRevision > 0);
  assert.deepEqual(final.diagnostics, []);
  assert.ok(Object.values(view.pending).every(value => value === 0));
  const completed = await task(final);
  assert.equal(completed.status, 'succeeded');
  assert.equal(completed.sessionId, sessionId);
  assert.equal(completed.events, last.totals.eventPublishes);
  assert.equal(completed.stateChanges, last.counts.stateRevision);
  assert.equal(completed.retained, view.retention.retained);
  assert.equal(completed.targetPeak, last.peaks.targets);
  assert.equal(completed.queuePeak, Math.max(last.peaks.event, last.peaks.completion, last.peaks.audio, last.peaks.animation));
  assert.equal(completed.jobId, job.id);
  assert.equal(completed.buildId, manifest.buildId);
  assert.equal(completed.snapshotId, game.plan.snapshotId);
  assert.equal(completed.pending, 0);
  evidence.lese = { operation: 'studio.task.playtest', phases: [live.phase, completed.phase], jobId: completed.jobId };
  await wait(async () => evaluate("document.querySelector('#projectBuildCancel').hidden && document.querySelector('#projectBuildPlaytestPanel').checkVisibility()"), 'final editor summary');
  await evaluate("document.querySelector('#projectBuildPlaytest').scrollIntoView({block:'center'})");
  const text = await evaluate("document.querySelector('#projectBuildPlaytestCounts').textContent");
  assert.ok(text.includes(String(completed.events)) && text.includes(String(completed.stateChanges)));
  await capture('editor.png');
  const receipt = await read(path.join(session, 'session.json'));
  assert.deepEqual(receipt.playtest, view);
  assert.equal(receipt.mode, 'playtest');
  assert.equal(receipt.lifecycle.completed, true);
  const processRun = receipt.phases.find(row => row.phase === 'run');
  assert.equal(processRun.status, 'succeeded');
  assert.ok(processRun.durationMs >= seconds * 1000);
  evidence.processMs = processRun.durationMs;
  evidence.outputRetention = processRun.outputRetention;
  evidence.overlay = receipt.playtestOverlay.files.map(({ path, previous, sha256 }) => ({ path, previous, sha256 }));
  assert.deepEqual(receipt.events, []);
  assert.equal(receipt.runtime, null);
  assert.ok(!(await fs.readdir(session)).includes('project'));
  assert.deepEqual(await inventory(), frozen);
  assert.deepEqual(await durable(), restored);
  assert.deepEqual(report.errors, []);
  Object.assign(evidence, { sessionId, retention: view.retention, latest: last, pending: view.pending,
    filesVerified: Object.keys(restored).length, frozenFilesVerified: paths.length,
    receiptBytes: (await fs.stat(path.join(session, 'session.json'))).size });
  if (seconds >= 1800) {
    assert.ok(last.totals.eventPublishes > 128 && last.counts.stateRevision > 1024 && last.totals.sceneVisits > 64);
    assert.equal(view.recent.length, PLAYTEST.retainedSamples);
    assert.ok(last.peaks.event > 0 && last.peaks.audio > 0);
    assert.equal(last.anchors.audio.sequence, last.counts.audioApplied);
    assert.ok(last.anchors.eventDelivery.sequence <= last.totals.eventPublishes);
    if (!courtyard) {
      assert.ok(last.counts.animationApplied > 256 && last.totals.completions > 320);
      assert.equal(last.peaks.targets, 1);
      assert.equal(last.anchors.animation.target.kind, 'instance');
      assert.ok(last.anchors.completion.targetCommandSequence <= last.anchors.completion.commandSequence);
    }
    assert.ok(evidence.memoryKiB.length >= 25);
  }
  assert.deepEqual(await sourceMap(), evidence.sources);
  await runtime.verify();
  evidence.elapsedMs = Math.round(performance.now() - started);
  evidence.status = 'succeeded';
  console.log('Finished', last.totals, last.counts);
} finally {
  await fs.writeFile(path.join(output, 'result.json'), JSON.stringify(evidence, null, 2) + '\n');
  for (const fn of cleanup.reverse()) await fn();
  await fs.rm(temporary, { recursive: true, force: true });
}
