// Drive the unmodified, saved Crystal Courtyard assembly through the public
// host. Each session owns a private X display, a CLI and a new game process.
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createGameProgressStore } from '../adapters/node-game-progress.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const directory = process.argv[2], tool = process.env.VIENTO_GODOT_BIN, worker = process.env.VIENTO_LESELANG_WORKER;
assert.ok(directory && path.resolve(directory) === directory && directory.startsWith('/tmp/'), 'Use a fresh absolute /tmp directory.');
assert.ok(tool && worker && path.isAbsolute(tool) && path.isAbsolute(worker), 'Provide both trusted tools.');
await fs.mkdir(directory, { recursive: true });
assert.equal(await fs.realpath(directory), directory);
assert.deepEqual(await fs.readdir(directory), []);
const env = { ...process.env, XDG_DATA_HOME: path.join(directory, 'data'), XDG_CACHE_HOME: path.join(directory, 'cache'),
  XDG_CONFIG_HOME: path.join(directory, 'config'), GODOT_SILENCE_ROOT_WARNING: '1' };
const driver = 'scripts/tests/helpers/topdown-progress-input.py';
const author = path.join(root, 'examples/topdown-collect');
const profileFile = path.join(author, 'progress-profile.json'), dataRoot = path.join(directory, 'player');
const profile = JSON.parse(await fs.readFile(profileFile));
const store = createGameProgressStore({ profile, dataRoot });
const hash = data => createHash('sha256').update(data).digest('hex');
const write = (name, data) => fs.writeFile(path.join(directory, name), JSON.stringify(data, null, 2) + '\n');
const sources = [driver, 'scripts/tests/topdown-progress-native-smoke.mjs', 'scripts/project-build.mjs',
  'scripts/lib/game-progress-runtime-service.mjs', 'scripts/backends/godot4/progress-runtime.gd',
  'scripts/backends/godot4/progress-transport.gd', 'scripts/adapters/node-project-build.mjs',
  'scripts/adapters/node-game-progress.mjs', 'scripts/adapters/node-game-progress-journal.mjs', 'scripts/game-progress.mjs',
  'engine/game-progress.mjs', 'engine/game-progress-runtime.mjs',
  'scripts/leselang.mjs', 'scripts/lib/leselang-progress-service.mjs', 'engine/leselang-progress-control.mjs'];
const hashes = async (where, names) => Object.fromEntries(await Promise.all(names.map(async name =>
  [name, hash(await fs.readFile(path.join(where, name)))])));
async function inventory(where) {
  const names = [];
  for (const file of await fs.readdir(where, { recursive: true, withFileTypes: true })) {
    assert.ok(file.isDirectory() || file.isFile());
    if (file.isFile()) names.push(path.relative(where, path.join(file.parentPath ?? file.path, file.name)));
  }
  return hashes(where, names.sort());
}
const report = { schemaVersion: 1, startedAt: new Date().toISOString(), node: process.version, testedCommit: null,
  sourceHashes: await hashes(root, sources), author: await inventory(author), profile, runs: [], vm: [] };
const cli = (script, args) => {
  const result = spawnSync(process.execPath, [script, ...args], { cwd: root, env, encoding: 'utf8', maxBuffer: 16 * 1024 ** 2, timeout: 120000 });
  assert.equal(result.status, 0, (result.stderr || result.stdout || String(result.error)).slice(-1600));
  return JSON.parse(result.stdout);
};
const build = path.join(directory, 'build');
cli('scripts/project-build.mjs', ['--command', 'build', '--root', author, '--target', profile.assemblyId,
  '--tool', tool, '--output', build, '--timeout-ms', '90000']);
const manifest = JSON.parse(await fs.readFile(path.join(build, 'build.json')));
report.build = { id: manifest.buildId, snapshotId: manifest.snapshotId, tool: manifest.tool, backend: manifest.backend.version };
const frozen = ['build.json', 'snapshot.json', 'source-map.json', 'backend-project.json', ...manifest.artifact.files.map(x => 'project/' + x.path)];
report.inventory = await hashes(build, frozen);
const key = (key, ms = 110) => ({ key, ms });
const screen = name => ({ capture: path.join(directory, name + '.png') });
const enter = [key('Return'), { wait: 380 }];
const save = [key('s', 280), { wait: 550 }];
const pickup = [key('Right', 615), key('Up', 540)];
const id = n => 'c011ec70-2026-4113-8113-' + String(n).padStart(12, '0');
const entries = (ids, health) => [{ key: 'collected', value: ids.map(id).join(',') }, { key: 'health', value: health }];
async function seed(selected) {
  const proposal = await store.reviewSave({ expectedRevision: (await store.read()).revision, entries: selected });
  const result = await store.applySave({ proposal });
  assert.equal(result.outcome, 'saved');
  return result.snapshot;
}

async function run(name, actions, { beforeInput, grant = profileFile } = {}) {
  const args = ['scripts/project-build.mjs', '--command', 'run', '--build', build, '--tool', tool,
    '--window', '--interactive', '--timeout-ms', '45000'];
  if (grant) args.push('--progress-profile', grant, '--progress-data-root', dataRoot);
  const child = spawn('python3', ['-B', driver, process.execPath, ...args], { cwd: root, env, stdio: ['pipe', 'pipe', 'pipe'] });
  const closed = once(child, 'close');
  const lines = createInterface({ input: child.stdout });
  let errors = '', finished, ready = false, done = 0;
  child.stderr.on('data', bytes => { errors += bytes.toString(); });
  const input = [{ wait: 500 }, ...actions, key('Escape'), { finish: true }];
  try {
    for await (const line of lines) {
      const event = JSON.parse(line);
      if (event.ready) {
        ready = true;
        child.stdin.write(JSON.stringify(input[0]) + '\n');
      } else if (event.done) {
        if (++done === 1 && beforeInput) await beforeInput();
        child.stdin.write(JSON.stringify(input[done]) + '\n');
      } else if ('exit' in event) finished = event;
    }
    const [code] = await closed;
    assert.equal(code, 0, errors.slice(-1600));
    assert.equal(finished?.exit, 0, (finished?.stderr || finished?.stdout || errors).slice(-1600));
    assert.ok(ready && done === input.length - 1);
    const { record, ok } = JSON.parse(finished.stdout);
    assert.ok(ok && record.status === 'succeeded', JSON.stringify(record.diagnostics).slice(0, 1200));
    assert.deepEqual(record.diagnostics, []);
    for (const p of record.phases) assert.doesNotMatch(p.stderr, /SCRIPT ERROR|^ERROR:/m);
    assert.equal(record.events.find(e => e.event === 'ready').stateRevision, 0);
    assert.equal(record.events.at(-1).event, 'finished');
    const project = record.runtime.project;
    const result = { name, sessionId: record.sessionId, input: input.map(x => x.capture ? path.basename(x.capture) : x),
      progress: record.progress, visits: project.visits.map(x => x.sceneId),
      state: Object.fromEntries(project.sharedState.entries.map(e => [e.key, e.value])),
      events: record.events.filter(e => ['state','event-publish'].includes(e.event))
        .map(({ event, name, value, key, revision, bindingId }) => ({ event, name, value, key, revision, bindingId })),
      captures: await hashes(directory, actions.filter(a => a.capture).map(a => path.basename(a.capture))) };
    await write(name + '.json', result);
    report.runs.push(result);
    console.log(name, result.state.score, result.state.health, result.progress?.receipts.map(x => x.status));
    return result;
  } finally {
    child.stdin.end();
    if (child.exitCode === null && !child.signalCode) child.kill('SIGTERM');
    await closed;
  }
}

const first = await run('first', [screen('new-game'), ...enter, ...pickup, key('Right', 1150), key('Down', 240), ...save, screen('saved')]);
assert.equal(first.progress.initial.status, 'missing');
const checkpoint = await store.read();
assert.deepEqual(checkpoint.entries, entries([302], 2));
assert.equal(checkpoint.generation, 1);
assert.deepEqual(first.progress.receipts, [{ requestId: 1, status: 'saved', revision: checkpoint.revision }]);
assert.equal(first.state.score, 1);
assert.equal(first.state.health, 2);
const resumed = await run('continue', [screen('continue-menu'), ...enter, ...pickup, screen('resumed')]);
assert.deepEqual(resumed.progress.initial, checkpoint);
assert.deepEqual(resumed.state, { checkpoint_enabled: true, collected: id(302), health: 2, score: 1, door_open: false });
assert.ok(resumed.events.every(e => e.event === 'state' && e.bindingId === id(400)), 'Revisiting the saved pickup cannot emit another collect event.');
assert.deepEqual(resumed.progress.receipts, []);
const fresh = await run('new', [key('Tab'), ...enter, screen('fresh')]);
assert.deepEqual(fresh.state, { checkpoint_enabled: true, collected: '', health: 3, score: 0, door_open: false });
assert.deepEqual(fresh.progress.receipts, []);
const restarted = await run('restart', [...enter, key('r'), { wait: 480 }, ...pickup]);
assert.deepEqual(restarted.visits, [id(30),id(31),id(31)]);
assert.equal(restarted.state.score, 1);
assert.equal(restarted.state.health, 3);
assert.equal(restarted.events.filter(e => e.name === 'game.collect').length, 1);
assert.deepEqual(await store.read(), checkpoint);

const scope = ['--scope','game-progress','--progress-profile',profileFile,'--data-root',dataRoot];
report.workerSha256 = hash(await fs.readFile(worker));
for (const { key: field, value } of checkpoint.entries) {
  const program = path.join(directory, field + '.lese');
  await fs.writeFile(program, 'fn main() = studio.progress.value.read(key: "' + field + '")');
  const result = cli('scripts/leselang.mjs', [...scope, '--source', program, '--expected-revision', checkpoint.revision]);
  assert.equal(result.status, 'verified');
  assert.deepEqual(result.proposals, []);
  assert.deepEqual(JSON.parse(result.report.result.value), { key: field, value, type: typeof value });
  report.vm.push(result);
}
assert.deepEqual(await store.read(), checkpoint);
// Continue the first player's own slot. Both generations must be earned in
// ordinary gameplay before any independent writer is introduced.
const complete = await run('collect', [...enter, key('Down', 385), key('Right', 1650), key('Right', 1270),
  key('Up', 920), ...save, screen('all-crystals')]);
assert.deepEqual(complete.progress.initial, checkpoint);
assert.deepEqual(complete.events.filter(e => e.name === 'game.collect').map(e => e.value), [id(303), id(304)]);
assert.ok(complete.events.some(e => e.name === 'game.door_open'));
const full = await store.read();
assert.deepEqual(full.entries, entries([302, 303, 304], 2));
assert.equal(full.generation, 2);
assert.deepEqual(complete.progress.receipts, [{ requestId: 1, status: 'saved', revision: full.revision }]);
const win = await run('gate', [...enter, screen('open-gate'), key('Right', 4160), { wait: 450 }, screen('win')]);
assert.deepEqual(win.progress.initial, full);
assert.equal(win.state.score, 3);
assert.equal(win.state.health, 2);
assert.equal(win.state.door_open, true);
assert.deepEqual(win.visits, [id(30), id(31), id(32)]);
assert.ok(win.events.some(e => e.name === 'game.complete'));
assert.deepEqual(await store.read(), full);

let competing;
const conflict = await run('conflict', [...enter, ...save, ...save, screen('conflict')], {
  beforeInput: async () => { competing = await seed(entries([302], 1)); },
});
assert.deepEqual(conflict.progress.initial, full);
assert.deepEqual(conflict.progress.receipts, [{ requestId: 1, status: 'rejected', errorCode: 'game_progress_conflict' }]);
assert.deepEqual(await store.read(), competing);
report.competing = competing;

if (process.argv.includes('--recovery')) {
  // Use values earned by the first player, in the real slot after the
  // conflict. Only the disposable storage writer is interrupted.
  const proposal = await store.reviewSave({ expectedRevision: competing.revision, entries: checkpoint.entries });
  const interrupted = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import { createGameProgressStore } from './scripts/adapters/node-game-progress.mjs';
    const input = JSON.parse(process.argv[1]);
    const store = createGameProgressStore({ profile: input.profile, dataRoot: process.argv[2],
      fault(phase) { if (phase === 'after-temp-sync') process.kill(process.pid, 'SIGKILL'); } });
    const { commitId, entries } = input.next.record;
    const proposal = await store.reviewSave({ expectedRevision: input.expectedRevision, commitId, entries });
    await store.applySave({ proposal });`, JSON.stringify(proposal), dataRoot], { cwd: root, env, timeout: 10000 });
  assert.equal(interrupted.signal, 'SIGKILL');
  assert.equal((await store.read()).status, 'busy');
  const before = await inventory(dataRoot), args = ['--profile', profileFile, '--data-root', dataRoot];
  const receipt = cli('scripts/game-progress.mjs', ['--command', 'review-recovery', ...args]);
  assert.equal(receipt.review.action, 'publish');
  assert.equal(receipt.review.revision, proposal.next.revision);
  const program = path.join(directory, 'recovery.lese');
  await fs.writeFile(program, 'fn main() = studio.progress.recovery.review()');
  const result = cli('scripts/leselang.mjs', [...scope, '--source', program]);
  assert.equal(result.status, 'verified'); assert.deepEqual(result.proposals, []);
  const decision = JSON.parse(result.report.result.value);
  assert.equal(decision.action, 'publish'); assert.equal(decision.evidence, receipt.review.evidence);
  assert.equal(decision.candidateRevision, proposal.next.revision);
  report.vm.push(result);
  assert.deepEqual(await inventory(dataRoot), before);
  await write('review.json', receipt);
  const applied = cli('scripts/game-progress.mjs', ['--command', 'apply-recovery', ...args, '--review', path.join(directory, 'review.json')]);
  assert.equal(applied.outcome, 'recovered');
  assert.equal(applied.snapshot.revision, proposal.next.revision);
  assert.deepEqual(applied.snapshot.entries, checkpoint.entries);
  const continued = await run('recovered', [screen('recovered-menu'), ...enter, ...pickup, screen('recovered-game')]);
  assert.deepEqual(continued.progress.initial, applied.snapshot);
  assert.deepEqual(continued.progress.receipts, []);
  assert.deepEqual(continued.state, resumed.state);
  assert.ok(continued.events.every(e => e.name !== 'game.collect'));
  assert.deepEqual(await store.read(), applied.snapshot);
  report.recovery = { signal: interrupted.signal, review: receipt.review, applied, sessionId: continued.sessionId };
}

const invalid = await seed(entries([302,302], 2));
report.invalid = invalid;
const blocked = await run('invalid', [screen('invalid-slot'), ...enter, ...save]);
assert.equal(blocked.state.checkpoint_enabled, undefined);
assert.equal(blocked.state.score, 0);
assert.deepEqual(blocked.progress.receipts, []);
assert.deepEqual(await store.read(), invalid);
const ordinary = await run('disabled', [...enter, ...save], { grant: null });
assert.deepEqual(ordinary.state, { health: 3, score: 0, door_open: false });
assert.equal(ordinary.progress, undefined);
assert.deepEqual(await store.read(), invalid);
assert.equal(new Set(report.runs.map(x => x.sessionId)).size, report.runs.length);
assert.deepEqual(await hashes(root, sources), report.sourceHashes);
assert.deepEqual(await hashes(build, frozen), report.inventory);
assert.deepEqual(await inventory(author), report.author);
report.finishedAt = new Date().toISOString();
report.ok = true;
await write('verification.json', report);
console.log('Verified', report.runs.length, 'windowed runs and', report.vm.length, 'Rust VM reads.');
