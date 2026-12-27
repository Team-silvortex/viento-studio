import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { createProjectBuildService } from '../lib/project-build-service.mjs';
import { buildHash } from '../adapters/node-build-snapshot.mjs';
import { createExecutionBackendRegistry } from '../adapters/node-execution-backends.mjs';
import { PLAYTEST, PLAYTEST_COUNTERS, PLAYTEST_LIMITS, PLAYTEST_PREFIX, nextPlaytestCharge } from '../../engine/project-playtest.mjs';
import { createProjectPlaytestReader } from '../../engine/project-playtest-reader.mjs';
import { capturePlaytestTask, validatePlaytestTask } from '../../engine/project-playtest-task.mjs';
import { backendSignature, matchedPlaytest } from '../../engine/project-build-observations.mjs';
import { runPlaytestWindow, finalizePlaytest, stageProjectPlaytest } from '../adapters/node-project-playtest.mjs';
import { runProjectBuild } from '../adapters/node-project-build.mjs';
import { runProjectBuildCommand } from '../project-build.mjs';
import { projectAssemblyAuthor, projectAssemblyBuildFixture } from './helpers/project-assembly-backend-fixture.mjs';
import { GODOT4_EXECUTION_ADAPTER } from '../backends/godot4-adapter.mjs';

const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const sessionId = id(1), assemblyId = id(2), sceneId = id(3), bindingId = id(4), scriptId = id(5);
const revision = 'sha256:' + 'a'.repeat(64);
const plan = {
  kind: 'project', assembly: { objectId: assemblyId, sourcePath: 'documents/assembly.json' },
  entrySceneId: sceneId, scenes: [
    { scene: { objectId: sceneId, sourcePath: 'documents/scene.json' },
      audio: { document: { tracks: [{ id: id(12) }] } }, animation: { document: { schemaVersion: 1 } },
      behaviors: { bindings: [{ bindingId, instanceId: id(14), implementation: { sourceObjectId: scriptId } }],
        sources: [{ objectId: scriptId, sourcePath: 'documents/controller.txt' }] } },
    { scene: { objectId: id(6), sourcePath: 'documents/end.json' } },
  ],
};
const zero = keys => Object.fromEntries(keys.map(key => [key, 0]));
const origin = (sequence, label, visit = 1) => ({ visit, sceneId, sequence, bindingId, label });
function ready() {
  return { protocol: 1, kind: 'ready', assemblyId, sessionId, index: 1, tick: 0, wallMs: 0, gameMs: 0, sceneId: null,
    paused: false, totals: zero(Object.keys(PLAYTEST_LIMITS)), counts: { ...zero(PLAYTEST_COUNTERS), frames: 1 },
    peaks: { event: 0, completion: 0, audio: 0, animation: 0, targets: 0 },
    anchors: { eventDelivery: null, completionDelivery: null, audio: null, animation: null, completion: null, entry: null },
    lastEvent: null, lastState: null, rejected: '', problem: null };
}
function sample(n = 1, kind = 'sample') {
  const value = ready(), events = 100 * n, changes = 900 * n;
  Object.assign(value.totals, { sceneVisits: n, eventPublishes: events, eventDeliveries: events,
    eventBytes: events * 20, eventRegistrations: n, stateMutations: changes, audioRequests: n, animationRequests: n });
  Object.assign(value.counts, { frames: 1 + 1200 * n, stateRevision: changes, handled: events,
    audioApplied: n, animationApplied: n });
  const ticket = { visit: n, sceneId, bindingId, requestId: n, sequence: n };
  Object.assign(value.peaks, { event: 1, audio: 1, animation: 1 });
  Object.assign(value.anchors, {
    eventDelivery: { visit: n, sceneId, bindingId, sequence: events, subscriptionId: n, status: 'handled' },
    audio: { ...ticket, trackId: id(12) },
    animation: { ...ticket, target: { kind: 'scene' } },
  });
  return { ...value, kind, index: 1 + n, tick: n * 60, wallMs: n * 1000, gameMs: n * 1000, sceneId,
    lastEvent: origin(events, 'player.enter', n), lastState: origin(changes, 'hp', n) };
}
const wire = frame => PLAYTEST_PREFIX + JSON.stringify(frame) + '\n';
const create = onSample => createProjectPlaytestReader(plan, { sessionId, onSample });

test('45 minutes of ordered samples stay bounded and never masquerade as an exhaustive trace', () => {
  let calls = 0;
  const reader = create(view => { calls++; view.latest.counts.frames = -1; view.recent.length = 0; });
  reader.push(wire(ready()));
  for (let n = 1; n <= 2700; n++) reader.push(wire(sample(n, n === 2700 ? 'finished' : 'sample')));
  assert.equal(reader.playtest.phase, 'stopping');
  assert.equal(reader.lifecycle.completed, false);
  reader.finish();
  const { latest, recent, retention, pending, phase } = reader.playtest;
  assert.equal(calls, 2701);
  assert.equal(phase, 'finished');
  assert.deepEqual(reader.lifecycle, { started: true, completed: true });
  assert.deepEqual(reader.diagnostics, []);
  assert.deepEqual(reader.events, []);
  assert.equal(latest.counts.stateRevision, 2430000);
  assert.equal(latest.totals.eventPublishes, 270000);
  assert.equal(latest.counts.frames, 3240001);
  assert.equal(recent[0].index, 2686);
  assert.deepEqual(retention, { limit: 16, total: 2701, retained: 16, dropped: 2685 });
  assert.deepEqual(Object.values(pending), [0, 0, 0, 0]);
  assert.ok(JSON.stringify(reader.playtest).length < 8192);
  recent.pop(); latest.totals.eventPublishes = -1;
  reader.push(wire(ready())); reader.finish();
  assert.equal(reader.playtest.recent.length, 16);
  assert.equal(reader.playtest.latest.totals.eventPublishes, 270000);
});

test('credit advances only with physics ticks, including partial credit and same-tick bursts', () => {
  const start = ready(), full = ready();
  full.totals.eventPublishes = 128;
  const charged = nextPlaytestCharge(start, full);
  assert.equal(charged.eventPublishes, 128 * 60);
  const next = structuredClone(full); next.totals.eventPublishes++;
  assert.equal(nextPlaytestCharge(full, next, charged), null);
  next.tick = 1; next.totals.eventPublishes = 130;
  assert.equal(nextPlaytestCharge(full, next, charged).eventPublishes, 128 * 60 - 8);
  next.totals.eventPublishes++;
  assert.equal(nextPlaytestCharge(full, next, charged), null);
  next.tick = 60; next.totals.eventPublishes = 256;
  assert.ok(nextPlaytestCharge(full, next, charged));
  next.totals.eventPublishes++;
  assert.equal(nextPlaytestCharge(full, next, charged), null);
  assert.equal(charged.eventPublishes, 128 * 60);
});

test('split prefixes, large unrelated logs, pause and a terminal line without newline are supported', () => {
  const reader = create();
  const row = { ...sample(), paused: true };
  const end = { ...row, index: 3, kind: 'finished', wallMs: 2450, paused: false };
  const data = wire(ready()).replace('\n', '\r\n') + wire(row);
  reader.push('x'.repeat(200000) + PLAYTEST_PREFIX + '{}\n');
  for (const part of data.match(/[\s\S]{1,7}/g)) reader.push(part);
  assert.equal(reader.playtest.phase, 'paused');
  reader.push(wire(end).trimEnd()); reader.finish();
  assert.equal(reader.playtest.phase, 'finished');
  assert.equal(reader.playtest.latest.gameMs, 1000);
  assert.equal(reader.playtest.latest.wallMs, 2450);
});

test('a malformed, duplicate or foreign frame permanently stops admission at the preceding sample', () => {
  const edits = [
    frame => { frame.anchors.animation.bindingId = id(9); }, frame => { frame.anchors.audio.requestId = 400; },
    frame => { frame.anchors.eventDelivery.subscriptionId = 4; }, frame => { frame.anchors.audio.trackId = id(15); },
    frame => { frame.anchors.eventDelivery.visit++; }, frame => { frame.anchors.animation.target = { kind: 'instance', instanceId: id(14) }; },
    frame => { frame.peaks.event = 0; }, frame => { frame.peaks.targets = 2; }, frame => { frame.peaks.audio = 65; },
    frame => { frame.sessionId = id(9); }, frame => { frame.assemblyId = id(9); },
    frame => { frame.sceneId = id(9); }, frame => { frame.index++; }, frame => { frame.protocol++; },
    frame => { frame.tick = 59; }, frame => { frame.totals.eventPublishes = 99; },
    frame => { frame.totals.stateMutations = 100; }, frame => { frame.counts.frames = 1200; },
    frame => { frame.counts.handled++; }, frame => { frame.totals.eventPublishes = 1000; },
    frame => { frame.lastState.sequence++; }, frame => { frame.lastEvent.bindingId = id(9); },
    frame => { frame.lastState.label = '__proto__'; }, frame => { frame.lastEvent.sceneId = id(6); },
    frame => { frame.lastEvent.value = 'extra'; }, frame => { frame.paused = 'false'; },
    frame => { frame.gameMs = 900; }, frame => { frame.wallMs--; }, frame => { frame.extra = 0; },
    frame => { frame.counts.stateRevision = 899; }, frame => { frame.totals.animationRequests = 100; },
    frame => { frame.counts.audioDiscarded = 1; }, frame => { frame.problem = { code: 'runtime_failure', bindingId }; },
    frame => { frame.rejected = 'eventPublishes'; }, frame => { frame.totals.sceneVisits = 1; frame.sceneId = id(6); },
  ];
  for (const edit of edits) {
    const reader = create(), bad = sample(2);
    edit(bad);
    reader.push(wire(ready()) + wire(sample()) + wire(bad) + wire(sample(2, 'finished')));
    reader.finish();
    assert.equal(reader.diagnostics[0]?.code, 'runtime_playtest_invalid', String(edit));
    assert.equal(reader.playtest.latest.index, 2, String(edit));
    assert.equal(reader.lifecycle.completed, false);
  }
  for (const after of [PLAYTEST_PREFIX + 'x'.repeat(8200), PLAYTEST_PREFIX + '☃'.repeat(4096) + '\n', wire(ready()),
    PLAYTEST_PREFIX + '{}\n', PLAYTEST_PREFIX + 'incomplete', wire(sample(1, 'finished')) + wire(sample(2))]) {
    const reader = create();
    reader.push(wire(ready()) + after); reader.finish();
    assert.equal(reader.diagnostics[0].code, 'runtime_playtest_invalid');
  }
});

test('a pending delivery or command cannot be reported as a clean finish', () => {
  for (const change of [
    frame => { frame.counts.handled--; }, frame => { frame.counts.audioApplied--; },
    frame => { frame.counts.animationApplied--; }, frame => { frame.totals.completionDeliveries++; frame.totals.completions++; },
  ]) {
    const reader = create(), frame = sample(1, 'finished');
    change(frame); reader.push(wire(ready()) + wire(frame)); reader.finish();
    assert.equal(reader.playtest.phase, 'incomplete');
    assert.equal(reader.diagnostics[0]?.code, 'runtime_playtest_invalid');
  }
  const reader = create();
  reader.push(wire(ready()) + wire(sample()) + wire(sample(2, 'finished')).trimEnd());
  reader.finish({ interrupted: true });
  assert.equal(reader.playtest.latest.index, 2);
  assert.equal(reader.diagnostics[0]?.code, 'runtime_playtest_incomplete');
});

test('an aborted burst identifies the frozen source without retaining authored values', () => {
  const reader = create(), frame = sample(1, 'aborted');
  frame.problem = { code: 'runtime_behavior_event_limit', bindingId };
  frame.rejected = 'eventPublishes';
  reader.push(wire(ready()) + wire(frame)); reader.finish();
  assert.equal(reader.playtest.phase, 'incomplete');
  assert.equal(reader.diagnostics[0].objectId, scriptId);
  assert.equal(reader.diagnostics[0].sourcePath, 'documents/controller.txt');
  assert.equal(reader.diagnostics[0].code, 'runtime_behavior_event_limit');
});

function runJob(playtest) {
  return { id: id(7), mode: 'playtest', kind: 'run', sceneId: assemblyId, targetId: assemblyId, targetKind: 'project',
    status: 'running', buildId: id(8), backendId: 'org.viento.godot4', snapshotId: revision, playtest };
}
test('target selection and typed task projection reject stale builds and malformed host observations', () => {
  const reader = create();
  reader.push(wire(ready()) + wire(sample()));
  const job = runJob(reader.playtest), backend = GODOT4_EXECUTION_ADAPTER.descriptor;
  const status = { job, backend, platform: 'linux',
    latestBuild: { id: job.buildId, backendId: job.backendId, targetKind: 'project', sceneId: assemblyId, snapshotId: revision,
      scenes: [{ sceneId, title: 'First room' }] } };
  const scope = { status, targetId: assemblyId, backendIdentity: backendSignature(backend),
    invalidatedBuilds: new Set(), invalidatedRuntimeJobs: new Set() };
  assert.deepEqual(matchedPlaytest(scope), { title: 'First room', playtest: capturePlaytestTask(job) });
  for (const change of [{ latest: { ...job.playtest.latest, totals: null } }, { latest: null }, { pending: {} },
    { pending: { ...job.playtest.pending, audio: -1, animation: 1 } }, { retention: null }, { phase: 'finished' }]) {
    const broken = { ...job, playtest: { ...job.playtest, ...change } };
    assert.throws(() => capturePlaytestTask(broken));
    assert.equal(matchedPlaytest({ ...scope, status: { ...status, job: broken } }), null);
  }
  for (const override of [{ snapshotId: 'sha256:' + 'b'.repeat(64) }, { buildId: id(9) }, { mode: 'window' }, { targetId: sceneId },
    { playtest: { ...job.playtest, sessionId: id(9) } }]) {
    assert.equal(matchedPlaytest({ ...scope, status: { ...status, job: { ...job, ...override } } }), null);
  }
  scope.invalidatedRuntimeJobs.add(job.id);
  assert.equal(matchedPlaytest(scope), null);
  const row = capturePlaytestTask(job);
  assert.equal(row.events, 100); assert.equal(row.retained, 2);
  assert.equal(capturePlaytestTask({ ...job, mode: undefined }), null);
  assert.equal(capturePlaytestTask(runJob(undefined)).phase, 'waiting');
  const hostile = { ...row };
  let invoked = false;
  Object.defineProperty(hostile, 'sceneId', { get() { invoked = true; } });
  assert.throws(() => validatePlaytestTask(hostile));
  assert.equal(invoked, false);
  for (const update of [{ events: -1 }, { status: 'succeeded' }, { lastEvent: 'secret\n' },
    { retained: 88 }, { queuePeak: 129 }, { targetPeak: 1200 }, { samples: 0 }, { extra: null }, { pending: NaN }, { sessionId: null }]) {
    assert.throws(() => validatePlaytestTask({ ...row, ...update }));
  }
});

test('no replay, capture, save, author target or unbounded timeout enters interactive admission', async () => {
  for (const options of [{ headless: true }, { smoke: true }, { capture: true }, { timeoutMs: PLAYTEST.timeoutMs + 1 },
    { physicsReplaySceneId: sceneId }, { runtimeCaseSceneId: sceneId }, { gameProgress: {} }, { controlProgram: {} }, { physicsControlProgram: {} }, { runtimeCase: {} }, { physicsReplayCase: {} }]) {
    const result = await runProjectBuild({ playtest: true, headless: false, smoke: false, ...options });
    assert.equal(result.diagnostics[0].code, 'runtime_playtest_mode');
  }
  for (const args of [['--command', 'plan'], ['--command', 'build'], ['--command', 'run'],
    ...[['--capture'], ['--progress-profile', '/missing'], ['--control-program', '/missing'], ['--root', '/missing'],
      ['--scene', id(1)], ['--target', id(1)], ['--output', '/missing'], ['--runtime-case', '/missing'], ['--runtime-suite', '/missing']]
      .map(input => ['--command', 'run', '--build', '/missing', ...input])]) {
    await assert.rejects(runProjectBuildCommand([...args, '--playtest']), { errorCode: 'runtime_playtest_mode' });
  }
});

test('the basic Godot assembly also supports playtests, and a changed template is rejected before launch', async t => {
  const { generated, adapter, assemblyId } = await projectAssemblyBuildFixture(t);
  const files = generated.files, runtime = files.get('project-runtime.gd').toString();
  const overlay = await adapter.preparePlaytest({ files, assemblyId, sessionId });
  assert.equal(JSON.parse(overlay.get('playtest.json')).sessionId, sessionId);
  assert.match(overlay.get('project-runtime.gd').toString(), /execution_budget\.can_visit/);
  assert.ok(!overlay.has('project.godot'));
  assert.equal(files.get('project-runtime.gd').toString(), runtime);
  assert.equal(files.has('playtest.json'), false);
  const altered = new Map(files);
  altered.set('project-runtime.gd', Buffer.from(runtime.replace('visit_index >= 64', 'visit_index >= 99')));
  await assert.rejects(adapter.preparePlaytest({ files: altered, assemblyId, sessionId }), { errorCode: 'runtime_playtest_unsupported' });
});

test('session overlay admission is atomic and cannot replace a non-generated file', async () => {
  const record = { sessionId, target: plan.assembly }, original = Buffer.from('old');
  const generated = { files: new Map([['project-runtime.gd', original]]) };
  const bytes = new Map([...generated.files, ['author.gd', original]]);
  for (const target of ['author.gd', '../x.gd', 'a/b.gd', 'project.godot']) {
    const overlay = new Map([['project-runtime.gd', Buffer.from('new')], [target, Buffer.from('unknown')]]);
    await assert.rejects(stageProjectPlaytest({ adapter: { preparePlaytest: () => overlay }, generated, bytes, record }),
      { errorCode: 'runtime_playtest_overlay_invalid' });
    assert.equal(bytes.get('project-runtime.gd'), original);
    assert.equal(record.playtestOverlay, undefined);
  }
  const overlay = new Map([['project-runtime.gd', Buffer.from('new')], ['playtest.json', Buffer.from('{}')]]);
  await stageProjectPlaytest({ adapter: { preparePlaytest: () => overlay }, generated, bytes, record });
  overlay.get('project-runtime.gd').fill(0);
  assert.equal(bytes.get('project-runtime.gd').toString(), 'new');
  assert.equal(generated.files.get('project-runtime.gd').toString(), 'old');
  assert.equal(record.playtestOverlay.files[1].previous, null);
  assert.notEqual(record.playtestOverlay.files[0].previous, record.playtestOverlay.files[0].sha256);
});

async function buildHost(t, { supported = true } = {}) {
  const world = await projectAssemblyAuthor(t);
  const tool = path.join(world.temporary, 'tool');
  await fs.writeFile(tool, 'fixture', { mode: 0o700 });
  const phases = [], release = Promise.withResolvers();
  const backendRegistry = createExecutionBackendRegistry([{
    ...GODOT4_EXECUTION_ADAPTER,
    ...(!supported && { preparePlaytest: undefined }),
    async identify(executable) {
      return { executable, version: '4.7.2.stable', sha256: buildHash(await fs.readFile(executable)),
        platform: process.platform, arch: process.arch };
    },
    async executePhase({ phase, directory, signal, onOutput }) {
      phases.push(phase);
      const result = { status: 'succeeded', exitCode: 0, stdout: '', stderr: '' };
      if (phase !== 'run') return result;
      const session = JSON.parse(await fs.readFile(path.join(directory, 'playtest.json'), 'utf8'));
      const first = { ...ready(), sessionId: session.sessionId, assemblyId: session.assemblyId };
      const second = { ...first, sceneId: world.entrySceneId, index: 2, kind: 'sample', wallMs: 1000,
        tick: 60, gameMs: 999, totals: { ...first.totals, sceneVisits: 1 }, counts: { ...first.counts, frames: 2 } };
      onOutput({ stream: 'stdout', text: wire(first) + wire(second) });
      if (!signal.aborted) await Promise.race([release.promise, once(signal, 'abort')]);
      if (signal.aborted) return { ...result, status: 'cancelled' };
      onOutput({ stream: 'stdout', text: wire({ ...second, index: 3, kind: 'finished', wallMs: 1020,
        tick: 61, gameMs: 1019, counts: { ...second.counts, frames: 4 } }) });
      return result;
    },
  }]);
  const service = createProjectBuildService(world.author, { cacheRoot: path.join(world.temporary, 'cache'), tool, backendRegistry });
  t.after(() => service.close());
  const waitFor = async condition => {
    for (const until = Date.now() + 15000; Date.now() < until; await delay(10)) {
      const status = await service.status({ raw: false });
      if (condition(status)) return status;
      if (status.job?.status === 'failed') assert.fail(JSON.stringify(status.job.diagnostics));
    }
    assert.fail('Playtest did not reach the expected job state');
  };
  const build = async targetId => {
    await service.command({ action: 'build', targetId });
    const state = await waitFor(s => s.job.status === 'succeeded');
    return { action: 'run', buildId: state.latestBuild.id, mode: 'playtest' };
  };
  return { ...world, service, build, release, waitFor, phases };
}

test('the build service refuses a scene, an unavailable hook and foreign job IDs without taking over the previous task',
  { skip: process.platform !== 'linux' }, async t => {
    for (const supported of [true, false]) {
      const f = await buildHost(t, { supported });
      const request = await f.build(supported ? f.entrySceneId : f.assemblyId);
      const before = await f.service.status();
      assert.equal(Boolean(before.playtest), supported);
      await assert.rejects(f.service.command(request), { errorCode: 'runtime_playtest_unsupported' });
      assert.equal((await f.service.status()).job.id, before.job.id);
      assert.equal(f.service.readPlaytest(before.job.id), null);
      assert.throws(() => f.service.readPlaytest(id(99)), { errorCode: 'build_job_missing' });
      assert.ok(!f.phases.includes('run'));
    }
  });

test('the current playtest remains isolated when the author goes offline and a later job replaces it',
  { skip: process.platform !== 'linux' }, async t => {
    const f = await buildHost(t);
    const request = await f.build(f.assemblyId);
    const offline = path.join(f.temporary, 'offline');
    await fs.rename(f.author, offline);
    const started = await f.service.command(request);
    try {
      const { job } = await f.waitFor(s => s.job.playtest?.phase === 'playing' && s.job.playtest.latest.sceneId);
      assert.equal(job.id, started.job.id);
      const live = f.service.readPlaytest(job.id);
      assert.equal(live.sceneId, f.entrySceneId);
      assert.equal(live.assemblyId, f.assemblyId);
      assert.equal(live.buildId, request.buildId);
      assert.equal(live.samples, 2);
      assert.equal(job.runtime, null);
      assert.equal(job.logs, undefined);
      job.playtest.latest.counts.stateRevision = 100;
      assert.equal(f.service.readPlaytest(job.id).stateChanges, 0);
      await assert.rejects(f.service.command(request), { errorCode: 'build_busy' });
      await assert.rejects(f.service.command({ action: 'inspect', jobId: job.id }), { errorCode: 'runtime_query_unavailable' });
      await assert.rejects(f.service.command({ action: 'cancel', jobId: id(99) }), { errorCode: 'build_job_missing' });
      assert.equal(f.service.readPlaytest(job.id).phase, 'playing');
      f.release.resolve();
      await f.waitFor(s => s.job.status === 'succeeded');
      const final = f.service.readPlaytest(job.id);
      assert.equal(final.phase, 'finished');
      assert.equal(final.sessionId, live.sessionId);
      assert.equal(final.samples, 3);
      assert.equal(f.phases.filter(phase => phase === 'run').length, 1);
      await fs.rename(offline, f.author);
      await f.service.command({ action: 'plan', targetId: f.assemblyId });
      assert.throws(() => f.service.readPlaytest(job.id), { errorCode: 'build_job_missing' });
      await f.waitFor(s => s.job.status === 'succeeded');
    } finally {
      f.release.resolve();
      await f.service.close();
    }
  });

function runWith(executePhase, controller = new AbortController()) {
  const published = [], record = { phases: [], diagnostics: [], sessionId, target: plan.assembly };
  const done = runPlaytestWindow({ adapter: { executePhase, diagnostics: () => [] }, plan, record, signal: controller.signal,
    start: async () => {}, publish: data => published.push(data), timeoutMs: PLAYTEST.timeoutMs });
  return { done, published, record };
}
test('a lost heartbeat stops only the owned phase and ignores a late output callback', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let output;
  const { done, published, record } = runWith(async ({ signal, onOutput }) => {
    output = onOutput;
    onOutput({ stream: 'stdout', text: wire(ready()) });
    t.mock.timers.tick(PLAYTEST.stallMs - 1);
    onOutput({ stream: 'stdout', text: wire(sample()) });
    t.mock.timers.tick(PLAYTEST.stallMs - 1);
    assert.equal(signal.aborted, false);
    onOutput({ stream: 'stdout', text: 'still printing unrelated text\n' });
    t.mock.timers.tick(2);
    assert.equal(signal.aborted, true);
    return Object.freeze({ status: 'cancelled' });
  });
  await done;
  assert.equal(record.phases[0].status, 'timeout');
  assert.equal(record.diagnostics[0].code, 'runtime_playtest_stalled');
  assert.equal(record.playtest.phase, 'incomplete');
  const before = published.length;
  output({ stream: 'stdout', text: wire(sample(2, 'finished')) });
  assert.equal(published.length, before);
  assert.equal(record.playtest.latest.index, 2);
});

test('caller cancellation wins over a terminal observation and a late nominal process success', async () => {
  const controller = new AbortController();
  const { done, record } = runWith(async ({ onOutput }) => {
    onOutput({ stream: 'stdout', text: wire(ready()) + wire(sample(1, 'finished')) });
    controller.abort();
    return { status: 'succeeded', exitCode: 0 };
  }, controller);
  await done;
  finalizePlaytest(record, controller.signal);
  assert.equal(record.status, 'cancelled');
  assert.equal(record.lifecycle.completed, false);
  assert.equal(record.playtest.phase, 'incomplete');
});
