// Actual separate Godot/CLI processes over one frozen generated project.
// This is a saved-author fixture, not a from-blank GUI or full-game acceptance.
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { gameProgressRuntimeAuthor } from './helpers/game-progress-runtime-author-fixture.mjs';
import { createGameProgressStore } from '../adapters/node-game-progress.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const outputArgument = process.argv[2], godot = process.env.VIENTO_GODOT_BIN, worker = process.env.VIENTO_LESELANG_WORKER;
assert.ok(outputArgument && path.isAbsolute(outputArgument), 'Pass a fresh absolute /tmp evidence directory.');
const recovery = process.argv.includes('--recovery');
const output = path.resolve(outputArgument);
assert.ok(output.startsWith('/tmp/'), 'Evidence stays beneath /tmp.');
assert.ok(godot && path.isAbsolute(godot) && worker && path.isAbsolute(worker), 'Set trusted absolute cached VIENTO_GODOT_BIN and VIENTO_LESELANG_WORKER.');
await fs.mkdir(output, { recursive: true });
assert.ok((await fs.realpath(output)).startsWith('/tmp/')); assert.deepEqual(await fs.readdir(output), [], 'Use a new empty output directory.');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => JSON.stringify(value, null, 2) + '\n';
const write = (name, value) => fs.writeFile(path.join(output, name), json(value));
async function inventory(directory) {
  const values = [];
  for (const row of await fs.readdir(directory, { recursive: true, withFileTypes: true })) {
    if (!row.isFile()) continue;
    const file = path.join(row.parentPath || row.path, row.name);
    values.push([path.relative(directory, file), hash(await fs.readFile(file))]);
  }
  return Object.fromEntries(values.sort(([a], [b]) => a.localeCompare(b)));
}
const fixedSources = ['engine/project-shared-state.mjs', 'engine/project-runtime-events.mjs',
  'scripts/lib/build-process.mjs', 'scripts/adapters/node-project-build.mjs', 'scripts/backends/godot4-adapter.mjs', 'scripts/project-build.mjs',
  'scripts/leselang.mjs', 'scripts/game-progress.mjs', 'engine/leselang-control.mjs',
  'engine/godot-project-pause-script.mjs', 'engine/project-pause-observation.mjs',
  'scripts/backends/godot4/project-pause-runtime.gd', 'scripts/backends/godot4/project-pause-input.gd',
  ...['project-menu', 'project-pause', 'scene-retry', 'scene-restart'].map(layer => 'scripts/backends/godot4-' + layer + '-inventory.mjs'),
  'scripts/tests/helpers/project-shared-state-author-fixture.mjs', 'scripts/tests/helpers/project-scene-switching-fixture.mjs',
  'scripts/tests/helpers/project-assembly-backend-fixture.mjs',
  'scripts/tests/game-progress-runtime-smoke.mjs', 'scripts/tests/helpers/game-progress-runtime-author-fixture.mjs'];
const progressSources = [];
for (const directory of ['engine', 'scripts/adapters', 'scripts/lib', 'scripts/backends', 'scripts/backends/godot4']) {
  for (const name of await fs.readdir(path.join(root, directory))) if (/progress/.test(name) && /\.(?:mjs|gd)$/.test(name)) progressSources.push(directory + '/' + name);
}
const sources = [...new Set([...fixedSources, ...progressSources])].sort();
const sourceHashes = async () => Object.fromEntries(await Promise.all(sources.map(async name => [name, hash(await fs.readFile(path.join(root, name)))])));
const report = { schemaVersion: 1, startedAt: new Date().toISOString(), testedCommit: null,
  scope: 'Explicit Node-hosted generated-Godot progress: real separate processes and relocated frozen build, authored read to ordinary session writes, explicit save receipts and separate real-VM reads. No standalone storage or graphical authoring.' +
    (recovery ? ' Includes explicit recovery after killing a separate Node slot writer.' : ''),
  sourcesBefore: await sourceHashes(), calls: [], runs: [], vmRuns: [], checks: [] };
const env = { ...process.env, XDG_DATA_HOME: path.join(output, 'host-data'), XDG_CONFIG_HOME: path.join(output, 'host-config'),
  XDG_CACHE_HOME: path.join(output, 'host-cache'), GODOT_SILENCE_ROOT_WARNING: '1', LIBGL_ALWAYS_SOFTWARE: '1' };
const f = await gameProgressRuntimeAuthor(path.join(output, 'author'));
const authorBefore = await inventory(f.author), profileFile = path.join(output, 'profile.json'), dataRoot = path.join(output, 'player-data');
await fs.writeFile(profileFile, json(f.profile)); report.profile = f.profile; report.authorBefore = authorBefore;
const progress = createGameProgressStore({ profile: f.profile, dataRoot });
const buildDirectory = path.join(output, 'build'), relocated = path.join(output, 'relocated-build');
function cli(script, args, expectedStatus = 0, name = 'call-' + String(report.calls.length + 1)) {
  const result = spawnSync(process.execPath, [script, ...args], { cwd: root, env, encoding: 'utf8', timeout: 120000, maxBuffer: 16 * 1024 * 1024 });
  const captured = { name, script, args, status: result.status, signal: result.signal, stdout: result.stdout || '', stderr: result.stderr || '', error: result.error?.code || null };
  report.calls.push(captured);
  assert.equal(result.status, expectedStatus, name + ' ' + (captured.error || captured.signal || '') + ' ' + (captured.stderr || captured.stdout).slice(-4096));
  if (expectedStatus !== 0) return captured;
  try { return JSON.parse(result.stdout); } catch { throw new Error('CLI did not emit one JSON result: ' + captured.stdout.slice(-4096)); }
}
const built = cli('scripts/project-build.mjs', ['--command', 'build', '--root', f.author, '--target', f.assemblyId,
  '--tool', godot, '--output', buildDirectory, '--timeout-ms', '90000'], 0, 'build');
assert.equal(built.ok, true, json(built).slice(-4096));
const build = JSON.parse(await fs.readFile(path.join(buildDirectory, 'build.json'))), snapshot = JSON.parse(await fs.readFile(path.join(buildDirectory, 'snapshot.json')));
assert.equal(snapshot.plan.projectId, f.profile.gameId); assert.equal(snapshot.plan.assembly.objectId, f.profile.assemblyId);
assert.ok(build.backend.capabilities.includes('project.progress-port'), 'The new frozen generated project carries its dormant client.');
assert.ok(build.backend.capabilities.includes('project.pause'));
assert.equal(build.backend.version, '0.50.0');
report.build = { buildId: build.buildId, snapshotId: build.snapshotId, backend: build.backend, tool: build.tool };
async function frozenInventory(directory) {
  const values = {};
  for (const name of ['build.json', 'snapshot.json', 'source-map.json', 'backend-project.json', ...build.artifact.files.map(file => 'project/' + file.path)]) {
    values[name] = hash(await fs.readFile(path.join(directory, name)));
  }
  return values;
}
const frozenBefore = await frozenInventory(buildDirectory); report.frozenBefore = frozenBefore;
await fs.cp(buildDirectory, relocated, { recursive: true });
const runArgs = directory => ['--command', 'run', '--build', directory, '--tool', godot, '--interactive', '--timeout-ms', '45000'];
const withProgress = directory => [...runArgs(directory), '--progress-profile', profileFile, '--progress-data-root', dataRoot];
const markers = record => (record.phases || []).flatMap(phase => (phase.stdout || '').split('\n'))
  .filter(line => line.startsWith('PROGRESS_RUNTIME_FIXTURE:')).map(line => JSON.parse(line.slice('PROGRESS_RUNTIME_FIXTURE:'.length)));
function checkAdmitted(result, expectedPrevious, expectedValue, initialSnapshot) {
  assert.equal(result.ok, true, json(result.record?.diagnostics || result).slice(-4096));
  assert.equal(result.status, 'succeeded');
  const record = result.record, events = record.events;
  assert.deepEqual(record.diagnostics, []);
  const ready = events.find(event => event.event === 'ready'); assert.ok(ready);
  assert.equal(ready.stateRevision, 0, 'Every new process has an empty session ledger.');
  assert.equal(ready.protocol, build.backend.protocolVersion);
  assert.equal(events.at(-1).event, 'finished'); assert.equal(events.filter(event => event.event === 'ready').length, 1);
  assert.equal(events.filter(event => event.event === 'scene-enter').length, 1);
  const writes = events.filter(event => event.event === 'state');
  assert.deepEqual(writes.map(event => [event.key, event.value, event.revision]),
    [['best_score', expectedPrevious, 1], ['best_score', expectedValue, 2], ['session_only', 999, 3]]);
  for (const event of writes) { assert.equal(event.bindingId, f.firstBindingId); assert.equal(event.sceneId, f.entrySceneId); assert.equal(event.visitIndex, 1); }
  assert.equal(record.runtime.project.sharedState.revision, 3);
  assert.deepEqual(record.runtime.project.sharedState.entries.map(({key,value}) => ({key,value})),
    [{key:'best_score',value:expectedValue},{key:'session_only',value:999}]);
  const found = markers(record), loaded = found.filter(item => item.kind === 'loaded'), receipts = found.filter(item => item.kind === 'receipt');
  assert.equal(loaded.length, 1); assert.equal(receipts.length, 1);
  assert.equal(loaded[0].status, expectedPrevious === 0 ? 'missing' : 'ready');
  assert.equal(loaded[0].value, expectedPrevious === 0 ? null : expectedPrevious);
  assert.equal(receipts[0].receipt.status, 'saved'); assert.ok(receipts[0].receipt.requestId > 0);
  const paused = expectedPrevious === 1;
  assert.deepEqual(found.map(marker => marker.kind),
    ['loaded', 'requested', ...(paused ? ['paused-ack'] : []), 'receipt', 'retired']);
  assert.equal(found[1].requestId, receipts[0].receipt.requestId);
  assert.equal(found[1].value, expectedValue);
  assert.equal(found[1].paused, paused);
  assert.equal(found.at(-1).revoked, true, 'The departing behavior loses read, save and receipt access.');
  assert.equal(record.pause.phase, 'finished');
  assert.equal(record.pause.state, 'closed');
  assert.equal(record.pause.totalTransitions, paused ? 1 : 0);
  if (paused) {
    const observation = found[2], [transition] = record.pause.transitions;
    assert.equal(observation.paused, true);
    assert.ok(observation.frames >= 3 && observation.before > 0);
    assert.equal(observation.after, observation.before, 'Game callbacks stay frozen through the save receipt.');
    assert.equal(transition.phase, 'paused');
    assert.equal(transition.visitIndex, 1);
    assert.equal(transition.sceneId, f.entrySceneId);
    assert.equal(events.find(event => event.event === 'scene-exit').elapsedSeconds, transition.elapsedSeconds);
    assert.equal(events.at(-1).totalSeconds, transition.totalSeconds);
  }
  assert.deepEqual(record.progress.identity, initialSnapshot.identity);
  assert.deepEqual(record.progress.initial, initialSnapshot, 'The host receipt preserves the independently read startup snapshot.');
  assert.deepEqual(record.progress.receipts, [receipts[0].receipt], 'The host retains exactly the matching terminal save receipt.');
  const publicValues = JSON.stringify([events, record.runtime, record.progress, found]);
  assert.ok(!publicValues.includes(dataRoot), 'Public progress observations do not expose host player-data paths.');
  assert.doesNotMatch(publicValues, /http:\/\/127\.0\.0\.1:/, 'No ephemeral token endpoint leaks through public results.');
  return { result, markers: found };
}
const disabled = cli('scripts/project-build.mjs', runArgs(buildDirectory), 0, 'disabled-default');
assert.equal(disabled.ok, true, json(disabled).slice(-4096));
assert.deepEqual(markers(disabled.record), [{kind:'loaded',status:'disabled',value:null}]);
assert.equal(disabled.record.runtime.project.sharedState.revision, 0);
assert.equal((await progress.read()).status, 'missing'); await assert.rejects(fs.access(dataRoot), {code:'ENOENT'});
report.disabled = { status: disabled.status, markers: markers(disabled.record), sharedState: disabled.record.runtime.project.sharedState };
for (const [name, previous, value] of [['first-save',0,1], ['new-process-load',1,2]]) {
  const initialSnapshot = await progress.read();
  const result = cli('scripts/project-build.mjs', withProgress(buildDirectory), 0, name);
  const accepted = checkAdmitted(result, previous, value, initialSnapshot), stored = await progress.read();
  assert.equal(result.record.progress.receipts[0].revision, stored.revision);
  assert.equal(stored.status, 'ready'); assert.deepEqual(stored.entries, [{key:'best_score',value}]); assert.equal(stored.generation, value);
  report.runs.push({name,...accepted,stored});
}
assert.deepEqual(await frozenInventory(buildDirectory), frozenBefore);
await fs.rename(buildDirectory, buildDirectory + '-offline'); await fs.rename(f.author, f.author + '-offline');
try {
  const initialSnapshot = await progress.read();
  const result = cli('scripts/project-build.mjs', withProgress(relocated), 0, 'relocated-frozen-load');
  const accepted = checkAdmitted(result, 2, 3, initialSnapshot), stored = await progress.read();
  assert.equal(result.record.progress.receipts[0].revision, stored.revision);
  assert.deepEqual(stored.entries, [{key:'best_score',value:3}]); assert.equal(stored.generation, 3);
  report.runs.push({name:'relocated-frozen-load',...accepted,stored,originalAuthorAndBuildUnavailable:true});
} finally { await fs.rename(f.author + '-offline', f.author); await fs.rename(buildDirectory + '-offline', buildDirectory); }
assert.deepEqual(await frozenInventory(buildDirectory), frozenBefore); assert.deepEqual(await frozenInventory(relocated), frozenBefore);
const protectedBefore = await inventory(dataRoot);
const smokeArgs = ['--command','run','--build',buildDirectory,'--tool',godot,'--progress-profile',profileFile,'--progress-data-root',dataRoot];
const smokeRejected = cli('scripts/project-build.mjs', smokeArgs, 1, 'smoke-progress-rejected');
assert.match(smokeRejected.stdout + smokeRejected.stderr, /progress|interactive|smoke/i);
const foreignFile = path.join(output, 'foreign-profile.json');
await fs.writeFile(foreignFile, json({...f.profile, assemblyId:'00000000-0000-4000-8000-000000000999'}));
const foreignRejected = cli('scripts/project-build.mjs', [...runArgs(buildDirectory),'--progress-profile',foreignFile,'--progress-data-root',dataRoot], 1, 'foreign-identity-rejected');
assert.match(foreignRejected.stdout + foreignRejected.stderr, /progress|assembly|identity/i);
assert.deepEqual(await inventory(dataRoot), protectedBefore); report.rejections = {smoke:smokeRejected,foreign:foreignRejected};
const leseArgs = ['--scope','game-progress','--progress-profile',profileFile,'--data-root',dataRoot];
const catalog = cli('scripts/leselang.mjs', [...leseArgs,'--catalog'], 0, 'progress-catalog');
assert.equal(catalog.operations.length,4); assert.equal(catalog.progress.generation,3); assert.equal(catalog.canPropose,false);
async function vmRead(name, source, revision) {
  const filename = path.join(output, name + '.lese');
  await fs.writeFile(filename, source);
  const pin = revision ? ['--expected-revision', revision] : [];
  const result = cli('scripts/leselang.mjs', [...leseArgs, '--source', filename, ...pin], 0, 'vm-' + name);
  assert.equal(result.status, 'verified');
  assert.equal(result.report.effects, 1);
  assert.deepEqual(result.proposals, []);
  report.vmRuns.push({ name, result });
  return result.report.result;
}
const readScore = 'fn main() = studio.progress.value.read(key: "best_score")';
for (const [name,source,check] of [
  ['summary','fn main() = studio.progress.summary()', result => {const value=JSON.parse(result.value);assert.equal(value.generation,3);assert.equal(value.status,'ready');}],
  ['keys','fn main() = studio.progress.keys.page(offset: 0)', result => assert.deepEqual(result.value,['best_score'])],
  ['value',readScore, result => assert.deepEqual(JSON.parse(result.value),{key:'best_score',type:'number',value:3})],
]) {
  check(await vmRead(name, source, catalog.progress.revision));
}
assert.deepEqual(await inventory(dataRoot), protectedBefore);

// Kill only a disposable writer. An exception would run finally and would
// not exercise an unclosed operation across a real process boundary.
async function interruptAndRelaunch(phase, action, score) {
  const before = await progress.read();
  const proposal = await progress.reviewSave({ expectedRevision: before.revision, entries: [{ key: 'best_score', value: score }] });
  const { record, revision } = proposal.next;
  const writer = `
    import { createGameProgressStore } from './scripts/adapters/node-game-progress.mjs';
    const [phase, dataRoot, profile, request] = process.argv.slice(1);
    const store = createGameProgressStore({ profile: JSON.parse(profile), dataRoot,
      fault(step) { if (step === phase) process.kill(process.pid, 'SIGKILL'); } });
    const proposal = await store.reviewSave(JSON.parse(request));
    await store.applySave({ proposal });`;
  const request = { expectedRevision: before.revision, entries: record.entries, commitId: record.commitId };
  const killed = spawnSync(process.execPath, ['--input-type=module', '-e', writer, phase, dataRoot, json(f.profile), json(request)],
    { cwd: root, env, timeout: 15000, encoding: 'utf8' });
  assert.ifError(killed.error);
  assert.equal(killed.signal, 'SIGKILL', killed.stderr);
  const interrupted = await inventory(dataRoot);
  const target = path.join('game-progress', f.profile.gameId, f.profile.assemblyId, f.profile.slotId, 'progress.json');
  assert.equal('sha256:' + interrupted[target], action === 'publish' ? before.revision : revision);
  const inode = (await fs.stat(path.join(dataRoot, target), { bigint: true })).ino;
  assert.equal((await progress.read()).status, 'busy');
  const denied = cli('scripts/project-build.mjs', withProgress(relocated), 1, action + '-blocked-run');
  assert.match(denied.stdout, /game_progress_runtime_start_blocked/);
  const slot = ['--profile', profileFile, '--data-root', dataRoot];
  const receipt = cli('scripts/game-progress.mjs', ['--command', 'review-recovery', ...slot], 0, action + '-review');
  const { review } = receipt;
  assert.equal(receipt.ok, true);
  assert.equal(review.recoverable, true);
  assert.equal(review.action, action);
  assert.equal(review.commitId, record.commitId);
  assert.equal(review.generation, before.generation + 1);
  assert.equal(review.revision, revision);
  const summary = JSON.parse((await vmRead(action + '-review', 'fn main() = studio.progress.recovery.review()')).value);
  assert.deepEqual(summary, { format: 'viento-game-progress-recovery-summary', schemaVersion: 1,
    identity: before.identity, status: 'busy', revision: null, recoverable: true, action, evidence: review.evidence,
    commitId: record.commitId, generation: record.generation, candidateRevision: revision });
  assert.deepEqual(await inventory(dataRoot), interrupted, 'A blocked game and both reviews must preserve every slot byte.');

  const file = action + '-review.json';
  await write(file, receipt);
  const args = ['--command', 'apply-recovery', ...slot, '--review', path.join(output, file)];
  const applied = cli('scripts/game-progress.mjs', args, 0, action + '-apply');
  assert.equal(applied.ok, true);
  assert.equal(applied.outcome, 'recovered');
  assert.equal(applied.action, action);
  assert.equal(applied.commitId, record.commitId);
  const recovered = await progress.read();
  assert.deepEqual(applied.snapshot, recovered);
  assert.equal(recovered.revision, revision);
  assert.equal(recovered.generation, record.generation);
  assert.deepEqual(recovered.entries, record.entries);
  const committed = await inventory(dataRoot);
  const sameFile = (await fs.stat(path.join(dataRoot, target), { bigint: true })).ino === inode;
  assert.equal(sameFile, action === 'acknowledge', 'Acknowledgement must preserve the already published file.');
  cli('scripts/game-progress.mjs', args, 1, action + '-replay-refused');
  assert.deepEqual(await inventory(dataRoot), committed);

  const name = 'relaunch-after-' + action;
  const accepted = checkAdmitted(cli('scripts/project-build.mjs', withProgress(relocated), 0, name), score, score + 1, recovered);
  const stored = await progress.read();
  assert.equal(stored.generation, recovered.generation + 1);
  assert.equal(stored.revision, accepted.result.record.progress.receipts[0].revision);
  assert.deepEqual(stored.entries, [{ key: 'best_score', value: score + 1 }]);
  const finalValue = await vmRead(name, readScore, stored.revision);
  assert.deepEqual(JSON.parse(finalValue.value), { key: 'best_score', type: 'number', value: score + 1 });
  report.runs.push({ name, ...accepted, stored });
  report.recoveries.push({ phase, signal: killed.signal, before, interrupted, review, recovered, committed, sameFile, stored });
}
if (recovery) {
  report.recoveries = [];
  await interruptAndRelaunch('after-temp-sync', 'publish', 42);
  await interruptAndRelaunch('after-publish', 'acknowledge', 84);
}
report.authorAfter = await inventory(f.author); assert.deepEqual(report.authorAfter,authorBefore);
report.frozenAfter = await frozenInventory(buildDirectory); assert.deepEqual(report.frozenAfter,frozenBefore);
report.relocatedFrozenAfter = await frozenInventory(relocated); assert.deepEqual(report.relocatedFrozenAfter,frozenBefore);
report.sourcesAfter = await sourceHashes();assert.deepEqual(report.sourcesAfter,report.sourcesBefore);
report.final = await progress.read(); report.node=process.version; report.worker={sha256:hash(await fs.readFile(worker))};
report.checks = ['Default dormant client is disabled with no save/directory side effect','Three separate actual Godot processes load/write/save through ordinary session state and the same host-owned store',
  'Every ready starts stateRevision0; restored values receive real binding-sourced normal state frames; fixture completion calls the existing coordinator finish_project lifecycle without direct tree.quit or physical-input claims','Only profile-selected best_score persists; transient session_only is excluded',
  'The second durable launch requests project pause after normal gameplay ticks, refuses a state mutation, receives the save receipt while paused and closes without advancing game time or ticks',
  'Every granted visit rejects progress reads, receipt access and saves during author exit',
  'Original and relocated frozen generated files remain exact, with original author/build unavailable during relocated execution',
  'Explicit progress is rejected for smoke and a foreign assembly; player bytes stay unchanged','Three actual Rust VM reads observe the third generation without write authority',
  'All tested author/source/frozen bytes are preserved; no runtime ledger bootstrap, generated patch or standalone progress claim'];
if (recovery) report.checks.push(
  'Two SIGKILL interruptions blocked ordinary play. CLI and Rust VM reviews agreed and preserved the complete slot.',
  'Explicit recovery published a synced candidate or acknowledged an existing commit. Reusing either review failed without changing any slot bytes.',
  'Two fresh relocated Godot runs restored 42 and 84, saved 43 and 85 respectively and matched the Rust VM reads.');
report.status='passed';report.ok=true;report.finishedAt=new Date().toISOString();await write('verification.json',report);
console.log(json({ok:true,output,actualGodotRuntimeProcesses:report.runs.length+1,persistentRuns:report.runs.length,actualRustVmReads:report.vmRuns.length,cliProcesses:report.calls.length}));
