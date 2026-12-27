// Run with a new /tmp output directory. No original game, system data root,
// installed Studio, real player profile or persistent display is used.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { transactionHash as hash } from '../lib/world-transaction-state.mjs';
import { validateGameProgressProfile } from '../../engine/game-progress.mjs';
import { runHostedWindow, progressDriver } from './helpers/hosted-progress-window.mjs';
import { fingerprint, json } from './helpers/world-behavior-create-fixture.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url)), directory = process.argv[2];
assert.ok(directory?.startsWith('/tmp/') && path.resolve(directory) === directory);
await fs.mkdir(directory, { mode: 0o700 });
assert.equal(await fs.realpath(directory), directory);
const { VIENTO_GODOT_BIN: tool, VIENTO_LESELANG_WORKER: worker, VIENTO_TEST_ARCHIVE_BINARY: importer } = process.env;
for (const executable of [tool, worker, importer]) assert.ok(executable && path.isAbsolute(executable));
const env = { ...process.env, XDG_DATA_HOME: path.join(directory, 'data'), XDG_CONFIG_HOME: path.join(directory, 'config'),
  XDG_CACHE_HOME: path.join(directory, 'cache'), PULSE_SERVER: 'unix:/nonexistent', GODOT_SILENCE_ROOT_WARNING: '1' };
const read = async file => JSON.parse(await fs.readFile(file, 'utf8'));
const write = async (file, value) => { await fs.writeFile(file, value, { flag: 'wx', mode: 0o600 }); return file; };
const digest = async file => hash(await fs.readFile(file));
const hashes = async (parent, list) => Object.fromEntries(await Promise.all(list.map(async name => [name, await digest(path.join(parent, name))])));
const sources = ['engine/game-progress.mjs', 'engine/game-progress-transfer.mjs', 'engine/leselang-progress-control.mjs',
  'scripts/game-progress.mjs', 'scripts/leselang.mjs', 'scripts/lib/leselang-progress-service.mjs',
  'scripts/adapters/node-game-progress.mjs', 'scripts/adapters/node-game-progress-journal.mjs',
  'scripts/adapters/node-game-progress-files.mjs', 'scripts/adapters/node-game-progress-transfer.mjs',
  'scripts/tests/game-progress-transfer-smoke.mjs', 'scripts/tests/helpers/hosted-progress-window.mjs', progressDriver];
const report = { schemaVersion: 1, node: process.version, startedAt: new Date().toISOString(), worker: await digest(worker),
  importer: await digest(importer), godot: await digest(tool), sources: await hashes(root, sources), games: [], ok: false };
const call = (bin, args, opts = {}) => spawnSync(bin, args, { cwd: root, env, timeout: 120000, encoding: 'utf8', maxBuffer: 32 * 1024 ** 2, ...opts });
function run(bin, args, failure = null) {
  const result = call(bin, args);
  assert.equal(result.status, failure ? 1 : 0, (result.stderr || result.stdout || String(result.error)).slice(-1300));
  const output = JSON.parse(failure ? result.stderr : result.stdout);
  if (failure) assert.equal(output.error.code, failure);
  return output;
}
const key = (key, ms = 110) => ({ key, ms });
const start = [key('Return'), { wait: 380 }], collect = [key('Right', 615), key('Up', 540)];
const save = [key('s', 550), { wait: 530 }], back = [key('c', 240), { wait: 520 }];
const crystal = n => 'c011ec70-2026-4113-8113-' + String(n).padStart(12, '0');
const topdown = path.join(root, 'examples/topdown-collect'), checkpoint = path.join(root, 'docs/test-results/checkpoint-progress');
const zip = path.join(checkpoint, 'Sky-Crossing-Checkpoint.viento.zip');
const original = await fingerprint(topdown), reference = await read(path.join(checkpoint, 'editor.json'));
assert.equal(await digest(zip), reference.archive.sha256);
async function exercise(name) {
  const sky = name === 'crossing', area = path.join(directory, name), file = part => path.join(area, part);
  await fs.mkdir(area);
  const sender = file('player A'), receiver = file('接收者 B'), temporary = file('interrupted'), build = file('assembly');
  const inputs = file('copy');
  await fs.mkdir(inputs);
  const author = sky ? run(importer, ['import', zip, inputs]).root : inputs;
  if (!sky) await fs.cp(topdown, author, { recursive: true });
  else assert.equal(path.dirname(author), inputs);
  assert.equal(await fs.realpath(author), author);
  const grant = sky ? path.join(checkpoint, 'checkpoint-profile.json') : path.join(author, 'progress-profile.json');
  if (sky) assert.equal(await digest(grant), reference.profile.sha256);
  const saved = await fingerprint(author), profile = validateGameProgressProfile(await read(grant));
  const result = { name, profile, author: saved, runs: [], vm: [], reviews: [], operations: [] };
  report.games.push(result);
  run(process.execPath, ['scripts/project-build.mjs', '--command', 'build', '--root', author, '--target', profile.assemblyId,
    '--tool', tool, '--output', build, '--timeout-ms', '90000']);
  const manifest = await read(path.join(build, 'build.json'));
  if (sky) assert.equal(manifest.snapshotId, reference.snapshotId);
  const inventory = ['build.json','snapshot.json','source-map.json','backend-project.json', ...manifest.artifact.files.map(x => 'project/' + x.path)];
  result.build = { id: manifest.buildId, snapshotId: manifest.snapshotId, backend: manifest.backend.version,
    tool: manifest.tool, inventory: await hashes(build, inventory) };
  const relocated = file('relocated copy');
  await fs.cp(build, relocated, { recursive: true });
  const play = async (stage, dataRoot, actions) => {
    const { record, input } = await runHostedWindow({ root, env: { ...env, VIENTO_PROGRESS_WINDOW_TITLE: sky ? 'Sky Crossing' : 'Crystal Courtyard' },
      build: dataRoot === sender ? build : relocated, tool, grant, dataRoot, actions: [...actions, { capture: file(stage + '.png') }] });
    assert.equal(record.lifecycle.completed, true); assert.equal(record.snapshotId, manifest.snapshotId);
    const shared = Object.fromEntries(record.runtime.project.sharedState.entries.map(e => [e.key, e.value]));
    const row = { stage, sessionId: record.sessionId, input: input.map(x => x.capture ? path.basename(x.capture) : x),
      progress: record.progress, state: shared, events: record.events.filter(e => e.event === 'event-publish').map(e => e.name),
      image: await digest(file(stage + '.png')) };
    if (sky) row.position = record.runtime.actors.find(a => a.instanceId === reference.plan.instanceId).position;
    result.runs.push(row);
    console.log(name, stage, row.events.join(' '), row.progress.receipts.map(x => x.status));
    return row;
  };
  const progress = (dataRoot, command, args = [], failure) => {
    const reply = run(process.execPath, ['scripts/game-progress.mjs', '--command', command, '--profile', grant, '--data-root', dataRoot, ...args], failure);
    result.operations.push({ root: dataRoot === sender ? 'sender' : dataRoot === receiver ? 'receiver' : 'recovery', command,
      outcome: reply.outcome || reply.snapshot?.status || reply.review?.plan?.action || reply.review?.action || reply.error?.code });
    return reply;
  };
  const inspect = dataRoot => progress(dataRoot, 'inspect').snapshot;
  const vm = async (dataRoot, source, extra = []) => {
    const program = await write(file('program-' + result.vm.length + '.lese'), 'fn main() = ' + source + '\n');
    const reply = run(process.execPath, ['scripts/leselang.mjs', '--scope', 'game-progress', '--progress-profile', grant,
      '--data-root', dataRoot, '--source', program, ...extra]);
    assert.equal(reply.status, 'verified'); assert.equal(reply.report.effects, 1); assert.deepEqual(reply.proposals, []);
    const summary = JSON.parse(reply.report.result.value);
    assert.doesNotMatch(JSON.stringify(summary), /\/tmp\/|\/home\/|"entries"|"incoming"|"previous"/);
    result.vm.push({ progress: reply.progress, summary });
    return summary;
  };
  const handoff = async (origin, target, stem) => {
    const snapshot = inspect(origin), frozen = await fingerprint(origin);
    const transfer = file(stem + '.viento-progress.json');
    const summary = await vm(origin, 'studio.progress.transfer.export_plan()', ['--expected-revision', snapshot.revision]);
    const exported = progress(origin, 'export', ['--expected-revision', snapshot.revision, '--output', transfer]);
    assert.deepEqual(exported.summary, summary); assert.equal(await digest(transfer), summary.transferRevision);
    progress(origin, 'export', ['--expected-revision', snapshot.revision, '--output', transfer], 'game_progress_output_exists');
    const args = ['--transfer', transfer];
    const incoming = progress(target, 'review-import', args);
    const plan = await vm(target, 'studio.progress.transfer.import_plan(transfer_revision: "' + summary.transferRevision + '")',
      ['--progress-transfer', transfer, '--expected-revision', incoming.review.plan.targetRevision ?? 'missing']);
    assert.deepEqual(incoming.review.plan, plan);
    assert.deepEqual(await fingerprint(origin), frozen);
    const savedReview = await write(file(stem + '-review.json'), json(incoming));
    result.reviews.push(incoming.review);
    return { plan, transfer, args, receipt: incoming.review, apply: [...args, '--review', savedReview] };
  };

  const first = await play('earned', sender, sky ? [key('Right', 790), ...save] :
    [...start, ...collect, key('Right', 1150), key('Down', 240), ...save]);
  const originalSave = inspect(sender);
  assert.equal(first.progress.initial.status, 'missing');
  assert.deepEqual(first.progress.receipts, [{ requestId: 1, status: 'saved', revision: originalSave.revision }]);
  assert.deepEqual(originalSave.entries, sky ? [{ key: profile.keys[0], value: true }] :
    [{ key: 'collected', value: crystal(302) }, { key: 'health', value: 2 }]);
  const forward = await handoff(sender, receiver, 'forward');
  assert.equal(forward.plan.action, 'create');
  await assert.rejects(fs.stat(receiver), { code: 'ENOENT' });
  const imported = progress(receiver, 'apply-import', forward.apply);
  assert.equal(imported.outcome, 'saved');
  assert.equal(imported.snapshot.generation, 1);
  assert.equal(imported.snapshot.revision, forward.receipt.nextRevision);
  assert.notEqual(imported.snapshot.revision, originalSave.revision);
  assert.deepEqual(imported.snapshot.entries, originalSave.entries);
  progress(receiver, 'apply-import', forward.apply, 'game_progress_transfer_changed');
  const same = progress(receiver, 'review-import', forward.args);
  assert.equal(same.review.plan.action, 'unchanged');
  const samePath = await write(file('same.json'), json(same));
  const noop = progress(receiver, 'apply-import', [...forward.args, '--review', samePath]);
  assert.equal(noop.outcome, 'unchanged'); assert.deepEqual(noop.snapshot, imported.snapshot);
  const second = await play('continued', receiver, sky ?
    [...back, key('Right', 510), { wait: 960 }, ...save] :
    [...start, key('Down', 385), key('Right', 1650), key('Right', 1270), key('Up', 920), ...save]);
  assert.deepEqual(second.progress.initial, imported.snapshot);
  const earned = inspect(receiver);
  assert.equal(earned.generation, 2);
  assert.deepEqual(second.progress.receipts, [{ requestId: 1, status: 'saved', revision: earned.revision }]);
  assert.deepEqual(earned.entries, sky ? [...originalSave.entries, { key: profile.keys[1], value: 1 }] :
    [{ key: 'collected', value: [302, 303, 304].map(crystal).join(',') }, { key: 'health', value: 2 }]);
  if (sky) assert.deepEqual(second.events, ['course.respawn', 'course.death', 'course.respawn']);
  else assert.ok(second.events.includes('game.door_open') && second.state.score === 3);
  const reverse = await handoff(receiver, sender, 'reverse');
  assert.equal(reverse.plan.action, 'replace');
  assert.deepEqual(inspect(sender), originalSave);
  progress(sender, 'apply-import', reverse.apply, 'game_progress_replace_required');
  progress(sender, 'apply-import', [...reverse.apply, '--replace-revision', earned.revision], 'game_progress_replace_required');
  assert.deepEqual(inspect(sender), originalSave);
  const returned = progress(sender, 'apply-import', [...reverse.apply, '--replace-revision', originalSave.revision]);
  assert.equal(returned.outcome, 'saved'); assert.deepEqual(returned.snapshot.entries, earned.entries);
  assert.equal(returned.snapshot.generation, 2); assert.notEqual(returned.snapshot.revision, earned.revision);
  assert.equal(returned.snapshot.revision, reverse.receipt.nextRevision);

  const checkContinued = async (stage, dataRoot, expected) => {
    const row = await play(stage, dataRoot, sky ? back : start);
    assert.deepEqual(row.progress.initial, expected);
    assert.deepEqual(row.progress.receipts, []);
    if (sky) {
      assert.deepEqual(row.events, ['course.respawn']);
      assert.equal(row.position[0], 296); assert.ok(Math.abs(row.position[1] - 420) < 1);
      assert.equal(row.state[profile.keys[0]], true); assert.equal(row.state[profile.keys[1]], 1);
    } else {
      assert.equal(row.state.score, 3); assert.equal(row.state.health, 2); assert.equal(row.state.door_open, true);
    }
    assert.deepEqual(inspect(dataRoot), expected);
  };
  await checkContinued('returned', sender, returned.snapshot);

  // Kill only this deliberately instrumented import process at a named
  // durability boundary. The journal owner must be verified before recovery.
  const phase = sky ? 'after-directory-sync' : 'after-temp-sync';
  const pending = progress(temporary, 'review-import', reverse.args);
  const stopped = call(process.execPath, ['--input-type=module', '-e', [
    "import {createGameProgressTransferHost} from './scripts/adapters/node-game-progress-transfer.mjs';",
    'const {profile,dataRoot,phase,request}=JSON.parse(process.argv[1]);',
    'const host=createGameProgressTransferHost({profile,dataRoot,fault(point){if(point===phase)process.kill(process.pid,"SIGKILL")}});',
    'await host.applyImport(request);'
  ].join('\n'), JSON.stringify({ phase, profile, dataRoot: temporary, request: { file: reverse.transfer, review: pending.review } })]);
  assert.equal(stopped.signal, 'SIGKILL', stopped.stderr);
  const evidence = await fingerprint(temporary);
  assert.equal(inspect(temporary).status, 'busy');
  assert.equal(progress(temporary, 'review-import', reverse.args).review.plan.action, 'blocked');
  const recovery = progress(temporary, 'review-recovery');
  const decision = await vm(temporary, 'studio.progress.recovery.review()');
  assert.equal(decision.action, sky ? 'acknowledge' : 'publish');
  assert.equal(recovery.review.action, decision.action); assert.equal(recovery.review.evidence, decision.evidence);
  assert.equal(recovery.review.revision, pending.review.nextRevision);
  assert.deepEqual(await fingerprint(temporary), evidence);
  const reviewFile = await write(file('recovery.json'), json(recovery));
  const recovered = progress(temporary, 'apply-recovery', ['--review', reviewFile]);
  assert.equal(recovered.outcome, 'recovered'); assert.equal(recovered.snapshot.revision, pending.review.nextRevision);
  assert.equal(recovered.snapshot.generation, 1); assert.deepEqual(recovered.snapshot.entries, earned.entries);
  result.recovery = { phase, signal: stopped.signal, action: decision.action, snapshot: recovered.snapshot };
  await checkContinued('recovered', temporary, recovered.snapshot);
  assert.deepEqual(await fingerprint(author), saved);
  for (const where of [build, relocated]) assert.deepEqual(await hashes(where, inventory), result.build.inventory);
  assert.deepEqual(inspect(receiver), earned);
  assert.deepEqual(inspect(sender), returned.snapshot);
  for (const row of [forward, reverse]) assert.equal(await digest(row.transfer), row.plan.transferRevision);
}
try {
  for (const name of ['courtyard', 'crossing']) await exercise(name);
  assert.deepEqual(await fingerprint(topdown), original);
  assert.equal(await digest(zip), reference.archive.sha256);
  assert.equal(await digest(path.join(checkpoint, 'checkpoint-profile.json')), reference.profile.sha256);
  assert.deepEqual(await hashes(root, sources), report.sources);
  report.ok = true;
} finally {
  report.finishedAt = new Date().toISOString();
  await write(path.join(directory, 'verification.json'), json(report));
}
console.log('Verified two game round trips, eight interactive launches, ten VM reads and two interrupted imports.');
