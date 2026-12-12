import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runProjectBuildCommand } from '../project-build.mjs';
import { runProjectBuild, projectBuildCacheRoot } from '../adapters/node-project-build.mjs';
import { createExecutionBackendRegistry } from '../adapters/node-execution-backends.mjs';
import { createProjectRuntimeEventReader } from '../../engine/project-runtime-events.mjs';
import { createGameProgressStore } from '../adapters/node-game-progress.mjs';
import { projectAssemblyBuildFixture } from './helpers/project-assembly-backend-fixture.mjs';
import { actorStates } from './helpers/project-runtime-fixture.mjs';
const invalid = { errorCode: 'game_progress_runtime_unsupported' };
const profile = f => ({ format: 'viento-game-progress-profile', schemaVersion: 1, gameId: f.captured.plan.projectId, assemblyId: f.assemblyId, slotId: 'main', contentVersion: 1, keys: ['score'] });
const changedId = '00000000-0000-4000-8000-000000000099';
async function directory(t) { const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-progress-run-host-')); t.after(() => fs.rm(root, { recursive: true, force: true })); return root; }
function runFixture(f, onRun) {
  let failure;
  const adapter = { ...f.adapter,
    identify: async () => ({ ...f.build.tool, executable: process.execPath }),
    // Trusted deterministic carrier: actual runtime admission stays enabled.
    createEventReader: (plan, options) => createProjectRuntimeEventReader(plan, options),
    async executePhase(options) {
      if (options.phase === 'run') { try { await onRun(options); } catch (error) { failure = error; throw error; } }
      return { status: 'succeeded', exitCode: 0, stdout: '', stderr: '', durationMs: 0 };
    },
  };
  return { backendRegistry: createExecutionBackendRegistry([adapter]), assertCarrier() { if (failure) throw failure; } };
}
function frames(f, options) {
  const protocol = f.build.backend.protocolVersion, plan = f.captured.plan, scene = plan.scenes.find(x => x.scene.objectId === plan.entrySceneId), binding = scene.behaviors.bindings[0];
  let revision = 0;
  const emit = frame => options.onOutput({ stream: 'stdout', text: 'VIENTO_PROJECT:' + JSON.stringify({ protocol, ...frame }) + '\n' });
  const origin = { visitIndex: 1, sceneId: scene.scene.objectId, bindingId: binding.bindingId, instanceId: binding.instanceId, objectId: binding.objectId };
  return {
    anchor: () => ({ ...origin, stateRevision: revision }),
    ready() {
      emit({ event: 'ready', assemblyId: f.assemblyId, entrySceneId: plan.entrySceneId, stateRevision: 0, eventSequence: 0, audioCommandSequence: 0 });
      emit({ event: 'scene-enter', visitIndex: 1, sceneId: scene.scene.objectId });
      emit({ event: 'scene-event', visitIndex: 1, sceneId: scene.scene.objectId, stream: 'runtime', frame: { protocol: scene.schemaVersion, event: 'ready', sceneObjectId: scene.scene.objectId, actors: actorStates(scene) } });
    },
    state(value, key = 'score') { emit({ event: 'state', ...origin, revision: ++revision, operation: 'set', key, value }); },
    malformed() { options.onOutput({ stream: 'stdout', text: 'VIENTO_PROJECT:{broken}\n' }); },
    finish() {
      emit({ event: 'scene-exit', visitIndex: 1, sceneId: scene.scene.objectId, reason: 'finished', elapsedSeconds: 0, actors: actorStates(scene) });
      emit({ event: 'finished', assemblyId: f.assemblyId, visitCount: 1, totalSeconds: 0, stateRevision: revision, eventSequence: 0, audioCommandSequence: 0 });
    },
  };
}
async function call(environment, request) {
  assert.match(environment?.VIENTO_GAME_PROGRESS_ENDPOINT || '', /^http:\/\/127\.0\.0\.1:\d+\/progress$/);
  const response = await fetch(environment.VIENTO_GAME_PROGRESS_ENDPOINT, { method: 'POST', headers: {
    Authorization: 'Bearer ' + environment.VIENTO_GAME_PROGRESS_TOKEN, 'Content-Type': 'application/json',
  }, body: JSON.stringify(request) });
  return response.json();
}
const inspect = environment => call(environment, { protocol: 1, operation: 'inspect' });
const save = (environment, anchor, expectedRevision = null, requestId = 1) => call(environment, { protocol: 1, operation: 'save', requestId, expectedRevision, anchor });

for (const args of [
  ['--command', 'plan'], ['--command', 'build'], ['--command', 'inspect'], ['--command', 'tool-check'],
  ['--command', 'run'], ['--command', 'run', '--interactive', '--capture'],
  ['--command', 'run', '--interactive', '--control-program', '/missing/control.json'],
  ['--command', 'run', '--interactive', '--runtime-case', '/missing/case.json'],
  ['--command', 'run', '--interactive', '--runtime-suite', 'anything'],
  ['--command', 'run', '--interactive', '--root', '/missing/author'],
]) test('CLI refuses progress before input IO for ' + args.join(' '), async () => {
  await assert.rejects(runProjectBuildCommand([...args, '--build', '/missing/build', '--progress-profile', '/missing/profile.json']), invalid);
});

test('CLI rejects missing/relative progress profile, unbound data root and unsupported backend before IO', async () => {
  for (const flags of [['--progress-data-root', '/absolute/data'], ['--progress-profile', 'relative.json'], ['--progress-profile', '/missing/profile.json', '--progress-data-root', 'relative'], ['--progress-profile', '/missing/profile.json', '--backend', 'org.viento.bevy']]) {
    await assert.rejects(runProjectBuildCommand(['--command', 'run', '--interactive', '--build', '/missing/build', ...flags]), invalid);
  }
});

test('CLI strictly parses a bounded profile and rejects duplicate fields before reading the build', async t => {
  const root = await directory(t), file = path.join(root, 'profile.json');
  await fs.writeFile(file, '{"format":"viento-game-progress-profile","schemaVersion":1,"schemaVersion":1}');
  await assert.rejects(runProjectBuildCommand(['--command', 'run', '--interactive', '--build', '/missing/build', '--progress-profile', file]), { errorCode: 'game_progress_runtime_invalid' });
});

test('host captures trusted data before await and refuses getters or unsafe execution modes without creating output', async t => {
  const root = await directory(t), buildDirectory = path.join(root, 'missing'); let called = 0;
  const input = {}; Object.defineProperty(input, 'profile', { enumerable: true, get() { called++; return {}; } });
  const getter = await runProjectBuild({ buildDirectory, gameProgress: input, smoke: false });
  assert.equal(getter.diagnostics[0].code, 'game_progress_runtime_invalid'); assert.equal(called, 0);
  const p = { format: 'viento-game-progress-profile', schemaVersion: 1, gameId: changedId, assemblyId: changedId, slotId: 'main', contentVersion: 1, keys: ['score'] };
  for (const dataRoot of [null, 123, 'relative']) {
    const result = await runProjectBuild({ buildDirectory, smoke: false, gameProgress: { profile: p, dataRoot } });
    assert.equal(result.diagnostics[0].code, 'game_progress_runtime_invalid');
  }
  for (const options of [{}, { smoke: true }, { smoke: false, capture: true }, { smoke: false, backendId: 'org.viento.bevy' }, { smoke: false, controlProgram: {} }]) {
    const result = await runProjectBuild({ buildDirectory, gameProgress: { profile: p, dataRoot: path.join(root, 'data') }, ...options });
    assert.equal(result.diagnostics[0].code, 'game_progress_runtime_unsupported');
  }
  await assert.rejects(fs.access(buildDirectory), { code: 'ENOENT' }); await assert.rejects(fs.access(path.join(root, 'data')), { code: 'ENOENT' });
});

test('frozen game and assembly identity and protected build/session/cache locations reject before a runtime starts', async t => {
  const f = await projectAssemblyBuildFixture(t), p = profile(f), external = path.join(f.temporary, 'progress-data');
  const carrier = runFixture(f, () => assert.fail('runtime must not start'));
  for (const profileInput of [{ ...p, gameId: changedId }, { ...p, assemblyId: changedId }]) {
    const result = await runProjectBuild({ buildDirectory: f.directory, smoke: false, ...carrier, gameProgress: { profile: profileInput, dataRoot: external } });
    assert.equal(result.diagnostics[0].code, 'game_progress_runtime_identity');
  }
  for (const dataRoot of [f.directory, path.join(f.directory, 'sessions', 'future'), path.join(projectBuildCacheRoot(), 'progress-host-boundary-never-created')]) {
    const result = await runProjectBuild({ buildDirectory: f.directory, smoke: false, ...carrier, gameProgress: { profile: p, dataRoot } });
    assert.equal(result.diagnostics[0].code, 'game_progress_runtime_location');
  }
  await assert.rejects(fs.access(external), { code: 'ENOENT' }); await assert.rejects(fs.access(path.join(f.directory, 'sessions')), { code: 'ENOENT' });
});

test('normal run defaults to no progress environment, no record and no persistence', async t => {
  const f = await projectAssemblyBuildFixture(t), carrier = runFixture(f, async options => {
    assert.equal(options.progressEnvironment, undefined); const stream = frames(f, options); stream.ready(); stream.finish();
  });
  const result = await runProjectBuild({ buildDirectory: f.directory, smoke: false, ...carrier }); carrier.assertCarrier();
  assert.equal(result.ok, true, JSON.stringify(result.record?.diagnostics)); assert.equal(result.record.progress, undefined);
});

test('explicit host runs save admitted values, relaunch with a fresh ledger, and close their private endpoint', { timeout: 20000 }, async t => {
  const f = await projectAssemblyBuildFixture(t), dataRoot = path.join(f.temporary, 'player-data'), p = profile(f), endpoints = [];
  const captured = { profile: structuredClone(p), dataRoot };
  const firstCarrier = runFixture(f, async options => {
    endpoints.push(options.progressEnvironment); const stream = frames(f, options); stream.ready();
    const initial = await inspect(options.progressEnvironment); assert.equal(initial.snapshot.status, 'missing');
    stream.state(7); stream.state('not persisted', 'unselected'); const result = await save(options.progressEnvironment, stream.anchor()); assert.equal(result.receipt.status, 'saved'); stream.finish();
  });
  const pending = runProjectBuild({ buildDirectory: f.directory, smoke: false, ...firstCarrier, gameProgress: captured });
  captured.profile.keys[0] = 'mutated_after_dispatch'; captured.dataRoot = path.join(f.temporary, 'wrong-data');
  const first = await pending; firstCarrier.assertCarrier(); assert.equal(first.ok, true, JSON.stringify(first.record?.diagnostics));
  assert.equal(first.record.runtime.project.sharedState.revision, 2); assert.equal(first.record.progress.initial.status, 'missing'); assert.equal(first.record.progress.receipts[0].status, 'saved');
  assert.equal(JSON.stringify(first.record.progress).includes(endpoints[0].VIENTO_GAME_PROGRESS_TOKEN), false); assert.equal(JSON.stringify(first.record.progress).includes(dataRoot), false);
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(first.sessionDirectory, 'session.json'))).progress, first.record.progress);
  await assert.rejects(fs.access(path.join(first.sessionDirectory, 'project')), { code: 'ENOENT' });
  await assert.rejects(fetch(endpoints[0].VIENTO_GAME_PROGRESS_ENDPOINT, { signal: AbortSignal.timeout(1000) }));
  const secondCarrier = runFixture(f, async options => {
    endpoints.push(options.progressEnvironment); const stream = frames(f, options); stream.ready();
    const loaded = await inspect(options.progressEnvironment); assert.equal(loaded.snapshot.entries[0].value, 7);
    // Loading storage never bootstraps session state. Only ordinary state frames do.
    assert.equal(stream.anchor().stateRevision, 0); stream.state(8);
    assert.equal((await save(options.progressEnvironment, stream.anchor(), loaded.snapshot.revision)).receipt.status, 'saved'); stream.finish();
  });
  const second = await runProjectBuild({ buildDirectory: f.directory, smoke: false, ...secondCarrier, gameProgress: { profile: p, dataRoot } }); secondCarrier.assertCarrier();
  assert.equal(second.ok, true, JSON.stringify(second.record?.diagnostics)); assert.notEqual(second.record.sessionId, first.record.sessionId);
  assert.equal(second.record.runtime.project.sharedState.revision, 1); assert.equal(second.record.progress.initial.generation, 1);
  assert.deepEqual((await createGameProgressStore({ profile: p, dataRoot }).read()).entries, [{ key: 'score', value: 8 }]);
  assert.notEqual(endpoints[0].VIENTO_GAME_PROGRESS_TOKEN, endpoints[1].VIENTO_GAME_PROGRESS_TOKEN);
});

test('capture waits for stdout admission but rejects old revisions, wrong bindings and diagnosed output', { timeout: 20000 }, async t => {
  const f = await projectAssemblyBuildFixture(t), dataRoot = path.join(f.temporary, 'player-data'); let replies;
  const carrier = runFixture(f, async options => {
    const stream = frames(f, options); stream.ready();
    const pending = save(options.progressEnvironment, { ...stream.anchor(), stateRevision: 1 });
    const timer = setTimeout(() => stream.state(7), 25); t.after(() => clearTimeout(timer));
    const accepted = await pending; assert.equal(accepted.receipt.status, 'saved');
    const head = (await inspect(options.progressEnvironment)).snapshot.revision;
    const stale = await save(options.progressEnvironment, { ...stream.anchor(), stateRevision: 0 }, head, 2);
    const wrong = await save(options.progressEnvironment, { ...stream.anchor(), bindingId: changedId }, head, 3);
    stream.malformed(); const diagnosed = await save(options.progressEnvironment, stream.anchor(), head, 4);
    replies = [stale, wrong, diagnosed]; stream.finish();
  });
  const result = await runProjectBuild({ buildDirectory: f.directory, smoke: false, ...carrier, gameProgress: { profile: profile(f), dataRoot } }); carrier.assertCarrier();
  assert.equal(result.ok, false); for (const reply of replies) assert.equal(reply.receipt.status, 'rejected');
  assert.deepEqual(result.record.progress.receipts.map(x => x.status), ['saved', 'rejected', 'rejected', 'rejected']);
  assert.equal((await createGameProgressStore({ profile: profile(f), dataRoot }).read()).generation, 1);
});

test('unobserved future state times out without publication, and a finished visit cannot checkpoint', { timeout: 20000 }, async t => {
  const f = await projectAssemblyBuildFixture(t), dataRoot = path.join(f.temporary, 'player-data');
  const carrier = runFixture(f, async options => {
    const stream = frames(f, options); stream.ready();
    const started = Date.now(), future = await save(options.progressEnvironment, { ...stream.anchor(), stateRevision: 2 });
    assert.equal(future.receipt.status, 'rejected'); assert.equal(future.receipt.errorCode, 'game_progress_runtime_unobserved'); assert.ok(Date.now() - started < 5000);
    stream.finish(); const dead = await save(options.progressEnvironment, stream.anchor(), null, 2);
    assert.equal(dead.receipt.status, 'rejected');
  });
  const result = await runProjectBuild({ buildDirectory: f.directory, smoke: false, ...carrier, gameProgress: { profile: profile(f), dataRoot } }); carrier.assertCarrier();
  assert.equal(result.ok, true, JSON.stringify(result.record?.diagnostics)); assert.deepEqual(result.record.progress.receipts.map(x => x.status), ['rejected', 'rejected']);
  await assert.rejects(fs.access(dataRoot), { code: 'ENOENT' });
});

test('cancellation retires capture and stores terminal rejection before deleting the runtime copy', { timeout: 20000 }, async t => {
  const f = await projectAssemblyBuildFixture(t), dataRoot = path.join(f.temporary, 'player-data'), controller = new AbortController(); let endpoint;
  const carrier = runFixture(f, async options => {
    endpoint = options.progressEnvironment; const stream = frames(f, options); stream.ready();
    const pending = save(endpoint, { ...stream.anchor(), stateRevision: 1 });
    await new Promise(resolve => setTimeout(resolve, 25)); controller.abort(); await assert.rejects(pending);
    return;
  });
  const result = await runProjectBuild({ buildDirectory: f.directory, smoke: false, ...carrier, signal: controller.signal, gameProgress: { profile: profile(f), dataRoot } }); carrier.assertCarrier();
  assert.equal(result.record.progress.receipts[0].status, 'rejected'); assert.equal(result.record.progress.receipts[0].errorCode, 'game_progress_cancelled');
  await assert.rejects(fs.access(path.join(result.sessionDirectory, 'project')), { code: 'ENOENT' });
  await assert.rejects(fetch(endpoint.VIENTO_GAME_PROGRESS_ENDPOINT, { signal: AbortSignal.timeout(1000) })); await assert.rejects(fs.access(dataRoot), { code: 'ENOENT' });
});

test('actual public CLI carries the external profile to frozen identity admission without an author root', { timeout: 20000 }, async t => {
  const f = await projectAssemblyBuildFixture(t), file = path.join(f.temporary, 'progress-profile.json'); await fs.writeFile(file, JSON.stringify({ ...profile(f), assemblyId: changedId }));
  const result = spawnSync(process.execPath, [fileURLToPath(new URL('../project-build.mjs', import.meta.url)), '--command', 'run', '--interactive', '--build', f.directory, '--progress-profile', file, '--progress-data-root', path.join(f.temporary, 'player-data')], { encoding: 'utf8' });
  assert.equal(result.status, 1, result.stderr); const output = JSON.parse(result.stdout); assert.equal(output.diagnostics[0].code, 'game_progress_runtime_identity');
  await assert.rejects(fs.access(path.join(f.directory, 'sessions')), { code: 'ENOENT' }); await assert.rejects(fs.access(path.join(f.temporary, 'player-data')), { code: 'ENOENT' });
});

test('a logical process stop closes progress admission before the carrier returns', async t => {
  const f = await projectAssemblyBuildFixture(t), dataRoot = await directory(t);
  const carrier = runFixture(f, async options => {
    const stream = frames(f, options);
    stream.ready(); stream.state(9);
    assert.equal((await inspect(options.progressEnvironment)).snapshot.status, 'missing');
    options.onStop('timeout');
    await assert.rejects(save(options.progressEnvironment, stream.anchor()));
    stream.finish();
  });
  const result = await runProjectBuild({ buildDirectory: f.directory, backendRegistry: carrier.backendRegistry,
    smoke: false, tool: process.execPath, gameProgress: { profile: profile(f), dataRoot } });
  carrier.assertCarrier();
  assert.deepEqual(result.record.progress.receipts, []);
  assert.equal((await createGameProgressStore({ profile: profile(f), dataRoot }).read()).status, 'missing');
});
