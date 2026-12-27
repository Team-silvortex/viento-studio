// Exercise the ordinary browser editor, live Rust host observations and
// interactive Godot windows. Work only with copies under a private /tmp root.
import '../adapters/node-studio-core.mjs';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { transactionHash as hash } from '../lib/world-transaction-state.mjs';
import { V2_GUARD } from '../lib/workspace.mjs';
import { buildHash } from '../adapters/node-build-snapshot.mjs';
import { projectBuildCacheRoot } from '../adapters/node-project-build.mjs';
import { createGameProgressStore } from '../adapters/node-game-progress.mjs';
import { capturePreviewProgressTask } from '../../engine/project-progress-task.mjs';
import { fingerprint, json } from './helpers/world-behavior-create-fixture.mjs';
import { openBuildEditor, wait } from './helpers/world-build-browser.mjs';
import { selectEditorRuntime } from './helpers/prepared-editor-runtime.mjs';
import { buildWorkflowInputs } from './helpers/build-workflow-inputs.mjs';
import { recoverInEditor, recoverySources } from './helpers/editor-progress-recovery.mjs';
import { transferBetweenEditors, transferSources } from './helpers/editor-progress-transfer.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url)), output = process.env.VIENTO_PREVIEW_EVIDENCE;
const { VIENTO_GODOT_BIN: tool, VIENTO_LESELANG_WORKER: worker, VIENTO_TEST_ARCHIVE_BINARY: importer } = process.env;
for (const file of [tool, worker, importer]) assert.ok(file && path.isAbsolute(file));
assert.ok(output?.startsWith('/tmp/') && output === path.resolve(output));
await fs.mkdir(output, { mode: 0o700 });
assert.equal(await fs.realpath(output), output);
const read = async file => JSON.parse(await fs.readFile(file, 'utf8'));
const digest = async file => hash(await fs.readFile(file));
const checkpoint = path.join(root, 'docs/test-results/checkpoint-progress');
const reference = await read(path.join(checkpoint, 'editor.json'));
const archive = path.join(checkpoint, 'Sky-Crossing-Checkpoint.viento.zip');
const example = path.join(root, 'examples/topdown-collect'), original = await fingerprint(example);
assert.equal(await digest(archive), reference.archive.sha256);
const inline = process.env.VIENTO_PREVIEW_PROFILE === '1';
const transfer = process.env.VIENTO_PREVIEW_TRANSFER === '1';
const recovery = process.env.VIENTO_PREVIEW_RECOVERY === '1';
assert.ok(!(transfer && recovery), 'Choose one editor evidence scenario');
const sourceMap = () => buildWorkflowInputs([
  'scripts/tests/helpers/progress-profile-ui.mjs', 'engine/progress-profile-plan.mjs', 'web/modules/app-progress-profile.js',
  'web/modules/progress-profile-feedback.js', 'scripts/lib/leselang-progress-profile.mjs', 'scripts/lib/leselang-assembly-reader.mjs',
  ...transferSources, ...recoverySources, 'engine/project-progress-preview.mjs', 'engine/project-progress-task.mjs',
  'scripts/lib/project-progress-preview.mjs', 'scripts/lib/game-progress-runtime-service.mjs',
  'scripts/tests/project-progress-preview-smoke.mjs',
]);
const evidence = { ok: false, startedAt: new Date().toISOString(), node: process.version,
  godot: await digest(tool), worker: await digest(worker), importer: await digest(importer), sources: await sourceMap(), games: [] };
process.env.PULSE_SERVER = 'unix:/nonexistent';
process.env.GODOT_SILENCE_ROOT_WARNING = '1';
process.env.VIENTO_DISABLE_PROGRESS_PREVIEW = '0';
const key = (key, ms = 110) => ({ key, ms });
const start = [key('Return'), { wait: 380 }], collect = [key('Right', 615), key('Up', 540)];
const save = [key('s', 550), { wait: 530 }], back = [key('c', 240), { wait: 520 }];

async function startDisplay(fixture, title) {
  const child = spawn('python3', ['-B', 'scripts/tests/helpers/topdown-progress-input.py', '--editor'], {
    env: { ...process.env, VIENTO_PROGRESS_WINDOW_TITLE: title }, stdio: ['pipe', 'pipe', 'inherit'],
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

async function exercise(runtime, name, step = 'preview', input = null) {
  const sky = name === 'crossing', directory = path.join(output, transfer ? name + '-' + step : name);
  const file = part => path.join(directory, part);
  const temporary = step === 'return' ? path.join(output, name + '-send/private') : file('private');
  const parent = file('copy');
  await fs.mkdir(directory);
  // Reopen the original, isolated app data with another clean browser
  // profile, a fresh example copy and another independent build.
  if (step === 'return') await fs.rename(path.join(temporary, 'chrome'), path.join(temporary, 'chrome-previous'));
  else await fs.mkdir(temporary);
  await fs.mkdir(parent);
  const author = sky ? await fs.realpath(JSON.parse(execFileSync(importer, ['import', archive, parent], { timeout: 30000 })).root) : parent;
  if (sky) assert.equal(path.dirname(author), parent);
  else await fs.cp(example, author, { recursive: true });
  const durable = async () => Object.fromEntries(Object.entries(await fingerprint(author)).filter(([key]) => !key.startsWith('.viento/cache/')));
  const before = await durable(), grant = file('profile.json');
  await fs.copyFile(sky ? path.join(checkpoint, 'checkpoint-profile.json') : path.join(author, 'progress-profile.json'), grant);
  if (sky) assert.equal(await digest(grant), reference.profile.sha256);
  const profile = await read(grant);
  const assemblyPath = 'documents/projects/' + (sky ? 'crossing' : 'game') + '.json';
  const result = { name, step, author: before, profile, tasks: [], reads: [], snapshots: [], images: {} };
  evidence.games.push(result);
  const cleanup = [], fixture = { after: fn => cleanup.push(fn) };
  const report = { errors: [], posts: [], screenshots: [] };
  let editor;
  try {
    const drive = await startDisplay(fixture, sky ? 'Sky Crossing' : 'Crystal Courtyard');
    editor = await openBuildEditor({ app: runtime.root, fixture, temporary, author, output: directory, report, generate: true });
    const { call, click, select, review, state, evaluate, capture, ready, lese } = editor;
    // A raw example gains precisely the v2 compatibility marker on its first
    // editor open. An archive restored by the desktop importer already has it.
    const opened = await durable();
    const guard = '.viento/workspace.json';
    if (sky) assert.deepEqual(opened, before);
    else {
      assert.equal(Object.hasOwn(before, guard), false);
      assert.deepEqual(opened, { ...before, [guard]: hash(JSON.stringify(V2_GUARD, null, 2) + '\n') });
    }
    assert.deepEqual(await read(path.join(author, guard)), V2_GUARD);
    result.openedGuard = opened[guard];
    const task = async job => {
      const read = await lese({ scope: 'host-task', expectedJobId: job.id, arguments: { job: job.id },
        source: 'fn main(job: string) = studio.task.progress(job_id: job)' });
      assert.deepEqual(read, capturePreviewProgressTask(job));
      assert.doesNotMatch(JSON.stringify(read), /entries|dataRoot|progress\.json|\/tmp\/|reviewId/);
      result.reads.push(read);
      return read;
    };
    async function jobFor(kind, { after, until = job => job.status !== 'running', expected = 'succeeded' } = {}) {
      for (const end = Date.now() + 90000; Date.now() < end; await delay(160)) {
        const { job } = await state();
        if (!job || job.kind !== kind || job.id === after) continue;
        if (!until(job) && job.status === 'running') continue;
        assert.equal(job.status, expected, JSON.stringify(job.diagnostics));
        assert.ok(until(job));
        return job;
      }
      throw Error('Timed out waiting for ' + kind);
    }
    assert.equal((await state()).progressPreview, true);
    await click('#worldBrowserBtn');
    const command = await select(profile.assemblyId, assemblyPath, 'project');
    await click(review);
    await ready('#projectBuildReviewContinue');
    const planned = await jobFor('plan');
    assert.deepEqual(planned.selection, command.selection);
    if (sky) assert.equal(planned.plan.snapshotId, reference.snapshotId);
    await click('#projectBuildReviewContinue');
    await click('#projectBuildGenerate');
    const built = await jobFor('build');
    const cache = projectBuildCacheRoot({ XDG_CACHE_HOME: path.join(temporary, 'cache') });
    const build = path.join(cache, 'editor', buildHash(author).slice(0, 24), 'org.viento.godot4', built.id);
    const manifest = await read(path.join(build, 'build.json'));
    const paths = ['build.json', 'snapshot.json', 'backend-project.json', 'source-map.json',
      ...manifest.artifact.files.map(row => 'project/' + row.path)];
    const inventory = async () => Object.fromEntries(await Promise.all(paths.map(async pathName => [pathName, await digest(path.join(build, pathName))])));
    result.build = { id: manifest.buildId, snapshotId: planned.plan.snapshotId, backend: manifest.backend.version, files: await inventory() };
    const dataRoot = path.join(temporary, 'data/io.viento.studio');
    const previewRoot = path.join(dataRoot, 'preview-data');
    const store = createGameProgressStore({ dataRoot: previewRoot, profile });
    const ordinary = createGameProgressStore({ dataRoot, profile });
    const absent = async () => {
      assert.equal((await ordinary.read()).status, 'missing');
      await assert.rejects(fs.stat(path.join(dataRoot, 'game-progress')), { code: 'ENOENT' });
    };
    await absent();
    const prefix = '#projectBuildProgress', panel = suffix => prefix + suffix;
    const text = suffix => evaluate("document.querySelector('" + panel(suffix) + "').textContent");
    const checked = async () => {
      await click(panel('Review')); await ready(panel('Run'));
      const post = report.posts.at(-1);
      assert.deepEqual(post.payload, { action: 'progress-review', buildId: manifest.buildId, expectedSnapshotId: planned.plan.snapshotId, profile });
      assert.equal(post.status, 200);
      assert.ok((await text('Scope')).includes(profile.slotId));
      result.snapshots.push({ scope: await text('Scope'), message: await text('Message') });
    };
    const choose = async () => {
      if (!await evaluate("document.querySelector('#projectBuildProgress').open")) await click(panel(' > summary'));
      if (inline) {
        const { checkProfileForm } = await import('./helpers/progress-profile-ui.mjs');
        await checkProfileForm({ editor, selection: command.selection, profile, report, result });
        return checked();
      }
      const node = (await call('DOM.querySelector', { nodeId: (await call('DOM.getDocument')).root.nodeId, selector: panel('Profile') })).nodeId;
      const count = report.posts.length;
      await call('DOM.setFileInputFiles', { nodeId: node, files: [grant] });
      await ready(panel('Review'));
      assert.equal(report.posts.length, count);
      await checked();
    };
    const capturePanel = async (name, selector = prefix) => {
      await evaluate("document.querySelector('" + selector + "').scrollIntoView({ block: 'center' })");
      await delay(180);
      await capture(name);
      result.images[name] = await digest(file(name));
    };
    await choose();
    if (step !== 'return') {
      assert.equal((await store.read()).status, 'missing');
      await assert.rejects(fs.stat(previewRoot), { code: 'ENOENT' });
    }
    console.log(name, step, 'reviewed', manifest.buildId);
    const run = async ({ stage, actions, cancel = false, ordinary = false, stale = false }) => {
      const prior = (await state()).job.id;
      await click(ordinary ? '#projectBuildWindow' : panel('Run'));
      const job = await jobFor('run', { after: prior, ...(stale ? { expected: 'failed' } :
        { until: row => row.phase === 'running', expected: 'running' }) });
      assert.equal(job.buildId, manifest.buildId); assert.equal(job.snapshotId, manifest.snapshotId);
      const row = { stage, job: job.id };
      result.tasks.push(row);
      if (!ordinary) {
        const post = report.posts.filter(entry => entry.payload.action === 'run').at(-1);
        const { progressReviewId, ...rest } = post.payload;
        assert.deepEqual(rest, { action: 'run', mode: 'progress', buildId: manifest.buildId });
        assert.match(progressReviewId, /^[\da-f-]{36}$/);
        assert.equal(job.mode, 'progress');
        assert.equal(job.progressPreview.opened, !stale);
        if (stale) {
          assert.ok(job.diagnostics.some(d => d.code === 'game_progress_conflict'), JSON.stringify(job.diagnostics));
          row.status = job.status;
          row.diagnostics = job.diagnostics.map(d => d.code);
          assert.equal((await task(job)).opened, false);
          return;
        }
      } else assert.equal(job.progressPreview, undefined);
      const shot = stage + '.png';
      const input = [{ wait: 540 }, ...actions, { capture: file(shot) }, ...cancel ? [] : [key('Escape')], { finish: true }];
      await drive(input);
      result.images[shot] = await digest(file(shot));
      row.input = input.map(step => step.capture ? { capture: shot } : step);
      if (cancel) {
        const active = (await state()).job;
        assert.equal(active.id, job.id);
        assert.equal(active.status, 'running');
        const live = await task(active);
        assert.equal(live.saved, 1);
        await wait(async () => (await text('Result')).includes(live.lastSavedRevision.slice(7, 19)), 'live save receipt');
        await capturePanel(recovery ? stage + '-receipt.png' : 'receipt.png', panel('Result'));
        await click('#projectBuildCancel');
      }
      const done = await jobFor('run', { after: prior, expected: cancel ? 'cancelled' : 'succeeded' });
      assert.equal(done.id, job.id);
      row.status = done.status;
      row.diagnostics = done.diagnostics.map(d => d.code);
      row.state = Object.fromEntries(done.runtime.project.sharedState.entries.map(e => [e.key, e.value]));
      if (sky) row.position = done.runtime.actors.find(actor => actor.instanceId === reference.plan.instanceId).position;
      if (ordinary) assert.equal(done.progressPreview, undefined);
      else {
        const terminal = await task(done);
        assert.equal(terminal.saved, +cancel);
        assert.equal(terminal.unknown, 0);
        assert.equal(terminal.rejected, 0);
        await ready(panel('Review'));
        assert.equal(await evaluate("document.querySelector('#projectBuildProgressRun').disabled"), true);
      }
      console.log(name, stage, row.status, JSON.stringify(row.state).slice(0, 220));
      return row;
    };
    if (recovery || transfer) {
      const scenario = recovery ? recoverInEditor : transferBetweenEditors;
      const outputFile = await scenario({ step, input, sky, directory, result, report, store, profile, previewRoot,
        run, editor, checked, capturePanel, text, panel, key, start, save, back, collect });
      await absent();
      assert.deepEqual(await durable(), opened);
      assert.deepEqual(await inventory(), result.build.files);
      assert.deepEqual(report.errors, []);
      assert.equal(report.posts.filter(row => row.payload.action === 'run').length, result.tasks.length);
      return outputFile;
    }
    await run({ stage: 'saved', cancel: true, actions: sky ? [key('Right', 790), ...save] :
      [...start, ...collect, key('Right', 1150), key('Down', 240), ...save] });
    const saved = await store.read();
    assert.equal(saved.status, 'ready'); assert.equal(saved.generation, 1);
    assert.equal(result.reads.at(-1).lastSavedRevision, saved.revision);
    assert.deepEqual(saved.entries, sky ? [{ key: profile.keys[0], value: true }] :
      [{ key: 'collected', value: 'c011ec70-2026-4113-8113-000000000302' }, { key: 'health', value: 2 }]);
    await absent();
    await click('#projectBuildClose');
    await click('#projectBuildBtn');
    await choose();
    assert.ok(result.snapshots.at(-1).message.includes(saved.revision.slice(7, 19)));
    const language = async (id, width) => {
      await call('Emulation.setDeviceMetricsOverride', { width, height: width === 390 ? 844 : 960, deviceScaleFactor: 1, mobile: false });
      const count = report.posts.length;
      await evaluate("(await import('/web/i18n/index.js')).applyLanguage(" + JSON.stringify(id) + ")");
      const state = await evaluate(`(() => {
        const panel = document.getElementById('projectBuildProgress'), button = document.getElementById('projectBuildProgressRun');
        const rect = panel.getBoundingClientRect();
        return { id: document.documentElement.lang, name: document.getElementById('projectBuildProgressName').innerText,
          button: button.innerText, disabled: button.disabled, overflow: panel.scrollWidth - panel.clientWidth,
          left: rect.left, right: rect.right, width: innerWidth,
          stacked: document.getElementById('projectBuildProgressReview').getBoundingClientRect().bottom <= button.getBoundingClientRect().top };
      })()`);
      assert.equal(state.id, id);
      if (width === 390) assert.equal(state.stacked, true);
      assert.equal(state.name, inline ? '' : path.basename(grant));
      if (inline) {
        const label = await text('Draft');
        assert.equal(label, { 'zh-CN': '在此配置', en: 'Set up here', ja: 'ここで設定' }[id]);
        state.draft = label;
      }
      assert.equal(state.disabled, false);
      assert.equal(state.button, { 'zh-CN': '使用此槽位试玩', en: 'Play with this slot', ja: 'このスロットでプレイ' }[id]);
      assert.ok(state.overflow <= 1 && state.left >= 0 && state.right <= width + 1, JSON.stringify(state));
      assert.equal(report.posts.length, count);
      (result.languages ??= []).push(state);
    };
    await language('en', 1120);
    await capturePanel('en.png');
    await language('ja', 390);
    await capturePanel('ja-narrow.png');
    await language('zh-CN', 1440);
    await call('Emulation.clearDeviceMetricsOverride');
    await click(panel('Fields > summary'));
    assert.equal(await text('Keys'), profile.keys.join('\n'));
    await click(panel('Fields > summary'));
    await capturePanel('review.png');
    const restored = await run({ stage: 'continued', actions: sky ? back : start });
    const observation = result.reads.at(-1);
    assert.equal(observation.initialRevision, saved.revision);
    assert.equal(observation.initialGeneration, 1);
    if (sky) {
      assert.equal(restored.position[0], 296);
      assert.ok(Math.abs(restored.position[1] - 420) < 1);
      assert.equal(restored.state[profile.keys[0]], true);
    } else {
      assert.equal(restored.state.score, 1);
      assert.equal(restored.state.health, 2);
    }
    assert.deepEqual(await store.read(), saved);
    const fresh = await run({ stage: 'ordinary', actions: sky ? back : start, ordinary: true });
    if (sky) assert.equal(fresh.state[profile.keys[0]], undefined);
    else { assert.equal(fresh.state.score, 0); assert.equal(fresh.state.health, 3); }
    await ready(panel('Review'));
    assert.deepEqual(await store.read(), saved);
    await checked();
    // A separate writer commits between the author's review and launch.
    const proposal = await store.reviewSave({ expectedRevision: saved.revision, entries: saved.entries,
      commitId: 'e04e49db-685f-40f5-b880-cd9c1b6257d6' });
    const concurrent = await store.applySave({ proposal });
    assert.equal(concurrent.outcome, 'saved');
    await run({ stage: 'stale', stale: true });
    assert.deepEqual(await store.read(), concurrent.snapshot);
    await ready(panel('Review')); await checked();
    assert.ok(result.snapshots.at(-1).message.includes(concurrent.snapshot.revision.slice(7, 19)));
    assert.deepEqual(await durable(), opened);
    assert.deepEqual(await inventory(), result.build.files);
    await absent();
    assert.deepEqual(report.errors, []);
    assert.equal(report.posts.filter(row => row.payload.action === 'run').length, 4);
    console.log(name, 'confirmed concurrent change and re-review');
  } catch (error) {
    if (editor) {
      await editor.capture('failure.png').catch(() => {});
      console.error('Editor reports', JSON.stringify(report.errors).slice(0, 560));
      console.error(await editor.evaluate("document.querySelector('#projectBuildProgress')?.innerText").catch(() => ''));
      const job = (await editor.state().catch(() => null))?.job;
      if (job) console.error(job.kind, job.status, job.phase, job.diagnostics?.slice(0, 3));
    }
    throw error;
  } finally {
    for (const release of cleanup.reverse()) await release();
    result.browser = report.browser;
    result.errors = report.errors;
    result.requests = report.posts.map(row => ({ action: row.payload.action, mode: row.payload.mode, status: row.status }));
  }
}
try {
  const runtime = await selectEditorRuntime(root, evidence);
  for (const name of ['crossing', 'courtyard']) {
    if (!transfer) { await exercise(runtime, name, recovery ? 'recovery' : 'preview'); continue; }
    const original = await exercise(runtime, name, 'send');
    const returned = await exercise(runtime, name, 'receive', original);
    await exercise(runtime, name, 'return', returned);
    const builds = evidence.games.slice(-3).map(game => game.build);
    assert.equal(new Set(builds.map(row => row.id)).size, 3);
    assert.equal(new Set(builds.map(row => row.snapshotId)).size, 1);
  }
  assert.deepEqual(await fingerprint(example), original);
  assert.equal(await digest(archive), reference.archive.sha256);
  assert.equal(await digest(path.join(checkpoint, 'checkpoint-profile.json')), reference.profile.sha256);
  assert.deepEqual(await sourceMap(), evidence.sources);
  await runtime.verify();
  evidence.ok = true;
} finally {
  evidence.finishedAt = new Date().toISOString();
  await fs.writeFile(path.join(output, 'verification.json'), json(evidence), { flag: 'wx', mode: 0o600 });
}
console.log(recovery ? 'Verified both interrupted save phases and actual continued gameplay for two editor projects.'
  : transfer ? 'Verified two-way GUI transfers, native plans, conflicts and continued gameplay for both games.'
  : 'Verified six game launches, two blocked launches and eight native progress observations.');
