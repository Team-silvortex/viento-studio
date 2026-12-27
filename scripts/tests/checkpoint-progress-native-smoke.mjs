// Reopen only the companion editor smoke's disposable export. Each launch
// uses the published CLI profile, a private data root and a new Godot process.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { transactionHash as hash } from '../lib/world-transaction-state.mjs';
import { createGameProgressStore } from '../adapters/node-game-progress.mjs';
import { GODOT_CHECKPOINT_PROGRESS_SCRIPT } from '../../engine/godot-checkpoint-progress-script.mjs';
import { GODOT_PLATFORMER_COURSE_SCRIPT } from '../../engine/godot-platformer-course-script.mjs';
import { validateGameProgressProfile } from '../../engine/game-progress.mjs';
import { fingerprint, json } from './helpers/world-behavior-create-fixture.mjs';
import { runHostedWindow, progressDriver } from './helpers/hosted-progress-window.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const [editor, directory] = process.argv.slice(2);
for (const dir of [editor, directory]) assert.ok(dir?.startsWith('/tmp/') && path.resolve(dir) === dir, 'Pass a test editor export and a fresh /tmp directory.');
assert.equal(await fs.realpath(editor), editor);
await fs.mkdir(directory, { mode: 0o700 });
assert.equal(await fs.realpath(directory), directory);
const tool = process.env.VIENTO_GODOT_BIN, worker = process.env.VIENTO_LESELANG_WORKER, importer = process.env.VIENTO_TEST_ARCHIVE_BINARY;
for (const executable of [worker, tool, importer]) assert.ok(executable && path.isAbsolute(executable), 'Set the trusted Godot, Lese and desktop importer paths.');
const env = { ...process.env, VIENTO_PROGRESS_WINDOW_TITLE: 'Sky Crossing', XDG_CACHE_HOME: path.join(directory, 'cache'),
  XDG_CONFIG_HOME: path.join(directory, 'config'), XDG_DATA_HOME: path.join(directory, 'data'), GODOT_SILENCE_ROOT_WARNING: '1' };
const read = async file => JSON.parse(await fs.readFile(file, 'utf8'));
const write = (name, value) => fs.writeFile(path.join(directory, name), json(value), { flag: 'wx' });
const inputs = await read(path.join(editor, 'editor.json'));
assert.equal(inputs.status, 'succeeded');
const refs = path.join(root, 'docs/test-results/portable-author-games');
const original = (await read(path.join(refs, 'results.json'))).games.find(row => row.name === 'crossing');
assert.equal(original.archive.sha256, inputs.initialArchive);
async function verified(base, receipt) {
  assert.equal(path.basename(receipt.file), receipt.file);
  const file = path.join(base, receipt.file), bytes = await fs.readFile(file);
  assert.equal(await fs.realpath(file), file);
  assert.equal(hash(bytes), receipt.sha256); assert.equal(bytes.length, receipt.bytes);
  return file;
}
const archive = await verified(editor, inputs.archive), grant = await verified(editor, inputs.profile);
const profile = validateGameProgressProfile(await read(grant));
assert.deepEqual(profile, inputs.plan.profile); assert.equal(profile.assemblyId, original.selection.objectId);
const dataRoot = path.join(directory, 'player'), build = path.join(directory, 'build');
const store = createGameProgressStore({ profile, dataRoot });
const runTool = (executable, args) => {
  const result = spawnSync(executable, args, { cwd: root, env, encoding: 'utf8', timeout: 120000, maxBuffer: 32 * 1024 ** 2 });
  assert.equal(result.status, 0, (result.stderr || result.stdout || String(result.error)).slice(-1400));
  return JSON.parse(result.stdout);
};
const cli = (script, args) => runTool(process.execPath, [script, ...args]);
const restore = async (zip, name) => {
  const parent = path.join(directory, name);
  await fs.mkdir(parent);
  const dir = runTool(importer, ['import', zip, parent]).root;
  assert.equal(await fs.realpath(dir), dir); assert.equal(path.dirname(dir), parent);
  return dir;
};
const author = await restore(archive, 'imported'), reference = await restore(await verified(refs, original.archive), 'reference');
const saved = await fingerprint(author);
const inventory = async where => Object.fromEntries(Object.entries(await fingerprint(where)).filter(([file]) => !file.startsWith('.viento/')));
const [before, after] = await Promise.all([inventory(reference), inventory(author)]);
const changed = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(file => before[file] !== after[file]).sort();
assert.deepEqual(changed, inputs.changed);
const behaviors = 'documents/behaviors/course.json';
const prior = await read(path.join(reference, behaviors)), current = await read(path.join(author, behaviors));
assert.deepEqual(current.bindings.slice(0, -1), prior.bindings);
const companion = current.bindings.at(-1), course = current.bindings[0], scene = current.sceneObjectId;
assert.equal(companion.bindingId, inputs.bindingId); assert.equal(companion.instanceId, course.instanceId);
assert.deepEqual(companion.parameters, { course_binding_id: course.bindingId });
const newRecord = 'metadata/documents/' + companion.implementation.sourceObjectId + '.json';
assert.equal((await read(path.join(author, newRecord))).sourcePath, 'documents/scripts/checkpoint.txt');
assert.equal(await fs.readFile(path.join(author, 'documents/scripts/checkpoint.txt'), 'utf8'), GODOT_CHECKPOINT_PROGRESS_SCRIPT);
assert.equal(await fs.readFile(path.join(author, 'documents/scripts/course.txt'), 'utf8'), GODOT_PLATFORMER_COURSE_SCRIPT);
const oldFiles = Object.keys(before).filter(key => key !== behaviors && key !== 'documents/projects/crossing.json'
  && key !== 'metadata/documents/77ee2243-222f-4360-a683-a8291f7a9180.json');
for (const name of oldFiles) assert.equal(before[name], after[name], name);
assert.equal(Object.keys(after).length, Object.keys(before).length + 4);
const prefix = 'course.' + course.bindingId + '.', flag = prefix + 'checkpoint', falls = prefix + 'deaths', slot = prefix + 'slot';
assert.deepEqual(profile.keys, [flag, falls]);
const sources = [progressDriver, 'scripts/tests/helpers/hosted-progress-window.mjs', 'scripts/tests/checkpoint-progress-native-smoke.mjs',
  'scripts/tests/checkpoint-progress-smoke.mjs', 'scripts/project-build.mjs', 'scripts/lib/game-progress-runtime-service.mjs',
  'scripts/adapters/node-game-progress.mjs', 'scripts/adapters/node-game-progress-journal.mjs', 'scripts/game-progress.mjs',
  'scripts/backends/godot4/progress-runtime.gd', 'scripts/backends/godot4/progress-transport.gd',
  'engine/godot-checkpoint-progress-script.mjs', 'engine/checkpoint-progress.mjs', 'engine/game-progress.mjs',
  'scripts/lib/leselang-service.mjs', 'scripts/lib/leselang-progress-service.mjs'];
const hashes = async (base, names) => Object.fromEntries(await Promise.all(names.map(async name => [name, hash(await fs.readFile(path.join(base, name)))])));
const report = { schemaVersion: 1, startedAt: new Date().toISOString(), node: process.version,
  worker: hash(await fs.readFile(worker)), importer: hash(await fs.readFile(importer)), godot: hash(await fs.readFile(tool)),
  sources: await hashes(root, sources), archive: inputs.archive, original: original.archive, changed, profile, runs: [], vm: [], recovery: [] };
const entries = count => [{ key: flag, value: true }, ...(count === null ? [] : [{ key: falls, value: count }])];
const key = (key, ms = 110) => ({ key, ms }), screen = name => ({ capture: path.join(directory, name + '.png') });
const reach = key('Right', 790), resume = [key('c', 240), { wait: 520 }], save = [key('s', 750), { wait: 400 }];
async function run(name, actions, { beforeInput, profilePath = grant } = {}) {
  const { record, input } = await runHostedWindow({ root, env, build, tool, grant: profilePath, dataRoot, actions, beforeInput });
  assert.equal(record.snapshotId, inputs.snapshotId); assert.equal(record.lifecycle.completed, true);
  const project = record.runtime.project;
  const player = record.runtime.actors.find(row => row.instanceId === course.instanceId);
  assert.equal(player.positionCurrent, true);
  const published = record.events.filter(e => e.event === 'event-publish');
  for (const event of published.filter(e => e.name.startsWith('course.'))) assert.equal(event.bindingId, course.bindingId);
  const result = { name, sessionId: record.sessionId, input: input.map(x => x.capture ? path.basename(x.capture) : x),
    progress: record.progress, visits: project.visits.map(x => x.sceneId),
    state: Object.fromEntries(project.sharedState.entries.map(row => [row.key, row.value])),
    position: player.position, events: published.map(e => e.name),
    edits: record.events.filter(e => e.event === 'state').map(({ revision, key, value, bindingId }) => ({ revision, key, value, bindingId })),
    captures: await hashes(directory, actions.filter(x => x.capture).map(x => path.basename(x.capture))) };
  await write(name + '.json', result); report.runs.push(result);
  console.log(name, result.events.join(', '), result.progress?.receipts.map(x => x.status));
  return result;
}
const verifySave = (run, snapshot, generation) => {
  assert.equal(snapshot.generation, generation); assert.equal(snapshot.status, 'ready');
  assert.deepEqual(run.progress.receipts, [{ requestId: 1, status: 'saved', revision: snapshot.revision }]);
  assert.equal(run.state[slot], 'saved');
  assert.deepEqual(run.edits.filter(row => row.key === slot && row.bindingId === companion.bindingId)
    .map(row => row.value).slice(-2), ['pending', 'saved']);
};
const checkResume = (result, snapshot, count) => {
  assert.deepEqual(result.progress.initial, snapshot); assert.deepEqual(result.progress.receipts, []);
  assert.deepEqual(result.visits, [scene, scene]); assert.deepEqual(result.events, ['course.respawn']);
  assert.equal(result.position[0], course.parameters.spawn_x); assert.ok(Math.abs(result.position[1] - 420) < 1);
  assert.equal(result.state[flag], true); assert.equal(result.state[falls], count);
  assert.equal(result.state[slot], 'continued'); assert.equal(result.state.health, 2);
  assert.equal(result.state[prefix + 'revive'], undefined);
};
async function seed(values) {
  const proposal = await store.reviewSave({ expectedRevision: (await store.read()).revision, entries: values });
  const applied = await store.applySave({ proposal });
  assert.equal(applied.outcome, 'saved'); return applied.snapshot;
}
const scope = ['--scope', 'game-progress', '--progress-profile', grant, '--data-root', dataRoot];
async function vm(name, source, expectedRevision) {
  const file = path.join(directory, name + '.lese');
  await fs.writeFile(file, 'fn main() = ' + source + '\n', { flag: 'wx' });
  const result = cli('scripts/leselang.mjs', [...scope, '--source', file, ...(expectedRevision ? ['--expected-revision', expectedRevision] : [])]);
  assert.equal(result.status, 'verified'); assert.deepEqual(result.proposals, []);
  report.vm.push(result);
  return JSON.parse(result.report.result.value);
}
async function interrupt(phase, action, earned) {
  // Kill only our disposable writer. No studio, editor or user process is interrupted.
  const previous = await store.read();
  const proposal = await store.reviewSave({ expectedRevision: previous.revision, entries: earned.entries });
  const child = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import { createGameProgressStore } from './scripts/adapters/node-game-progress.mjs';
    const input = JSON.parse(process.argv[1]);
    const store = createGameProgressStore({ profile: input.profile, dataRoot: process.argv[2],
      fault(phase) { if (phase === process.argv[3]) process.kill(process.pid, 'SIGKILL'); } });
    const { commitId, entries } = input.next.record;
    const proposal = await store.reviewSave({ expectedRevision: input.expectedRevision, commitId, entries });
    await store.applySave({ proposal });`, JSON.stringify(proposal), dataRoot, phase], { cwd: root, env, timeout: 10000 });
  assert.equal(child.signal, 'SIGKILL', String(child.stderr));
  assert.equal((await store.read()).status, 'busy');
  const frozen = await fingerprint(dataRoot), args = ['--profile', grant, '--data-root', dataRoot];
  const review = cli('scripts/game-progress.mjs', ['--command', 'review-recovery', ...args]);
  assert.equal(review.review.action, action); assert.equal(review.review.revision, proposal.next.revision);
  const decision = await vm(action, 'studio.progress.recovery.review()');
  assert.equal(decision.action, action); assert.equal(decision.evidence, review.review.evidence);
  assert.equal(decision.candidateRevision, proposal.next.revision); assert.deepEqual(await fingerprint(dataRoot), frozen);
  const file = action + '-review.json';
  await write(file, review);
  const applied = cli('scripts/game-progress.mjs', ['--command', 'apply-recovery', ...args, '--review', path.join(directory, file)]);
  assert.equal(applied.outcome, 'recovered'); assert.equal(applied.snapshot.revision, proposal.next.revision);
  assert.equal(applied.snapshot.generation, previous.generation + 1); assert.deepEqual(applied.snapshot.entries, earned.entries);
  assert.deepEqual(await store.read(), applied.snapshot);
  const result = await run(action, [screen(action + '-prompt'), ...resume, screen(action + '-restored')]);
  checkResume(result, applied.snapshot, earned.entries.find(entry => entry.key === falls)?.value ?? 0);
  assert.deepEqual(await store.read(), applied.snapshot);
  report.recovery.push({ phase, signal: child.signal, review: review.review, applied, sessionId: result.sessionId });
}
async function exercise() {
  cli('scripts/project-build.mjs', ['--command', 'build', '--root', author, '--target', profile.assemblyId,
    '--tool', tool, '--output', build, '--timeout-ms', '90000']);
  const manifest = await read(path.join(build, 'build.json'));
  assert.equal(manifest.snapshotId, inputs.snapshotId);
  report.build = { id: manifest.buildId, snapshotId: manifest.snapshotId, tool: manifest.tool, backend: manifest.backend.version };
  const frozen = ['build.json', 'snapshot.json', 'source-map.json', 'backend-project.json', ...manifest.artifact.files.map(x => 'project/' + x.path)];
  report.inventory = await hashes(build, frozen);
  assert.equal((await store.read()).status, 'missing');
  const first = await run('first', [screen('start'), key('s'), key('c'), reach, screen('active'),
    { chord: ['Control_L', 's'], ms: 90 }, ...save, screen('saved')]);
  assert.equal(first.progress.initial.status, 'missing');
  assert.deepEqual(first.events, ['hazard.entered', 'health.hurt', 'course.checkpoint']);
  assert.equal(first.state.health, 1); assert.equal(first.state[falls], undefined);
  const checkpoint = await store.read();
  assert.deepEqual(checkpoint.entries, entries(null)); verifySave(first, checkpoint, 1);

  const resumed = await run('continue', [screen('continue-prompt'), ...resume, key('c'), screen('continued')]);
  checkResume(resumed, checkpoint, 0); assert.deepEqual(await store.read(), checkpoint);
  const next = await run('fall', [...resume, key('Right', 510), { wait: 960 }, ...save, screen('saved-fall')]);
  assert.deepEqual(next.progress.initial, checkpoint);
  assert.deepEqual(next.events, ['course.respawn', 'course.death', 'course.respawn']);
  assert.equal(next.state[falls], 1); assert.equal(next.position[0], course.parameters.spawn_x);
  const second = await store.read();
  assert.deepEqual(second.entries, entries(1)); verifySave(next, second, 2);
  for (const { key, value } of second.entries) {
    const actual = await vm(key, 'studio.progress.value.read(key: "' + key + '")', second.revision);
    assert.deepEqual(actual, { key, value, type: typeof value });
  }
  assert.deepEqual(await store.read(), second);
  const fresh = await run('fresh', [key('s'), screen('fresh-start')]);
  assert.deepEqual(fresh.progress.initial, second); assert.deepEqual(fresh.progress.receipts, []);
  assert.deepEqual(fresh.events, []); assert.equal(fresh.position[0], 120);
  assert.deepEqual(fresh.state, { health: 2 }); assert.deepEqual(await store.read(), second);
  const again = await run('reopen', [...resume, screen('one-fall')]);
  checkResume(again, second, 1);
  const finished = await run('finish', [...resume, key('Right', 255), { chord: ['Right','space'], ms: 1160 },
    { chord: ['Right','space'], ms: 910 }, { wait: 360 }, key('s'), screen('complete')]);
  assert.deepEqual(finished.events, ['course.respawn', 'course.complete']);
  assert.equal(finished.state[prefix + 'complete'], true); assert.deepEqual(finished.progress.receipts, []);
  assert.deepEqual(await store.read(), second);
  let competing;
  const conflict = await run('conflict', [...resume, ...save, ...save, screen('conflict')], {
    beforeInput: async () => { competing = await seed(checkpoint.entries); },
  });
  assert.deepEqual(conflict.progress.initial, second);
  assert.deepEqual(conflict.progress.receipts, [{ requestId: 1, status: 'rejected', errorCode: 'game_progress_conflict' }]);
  assert.deepEqual(await store.read(), competing);
  await interrupt('after-temp-sync', 'publish', second);
  await interrupt('after-directory-sync', 'acknowledge', checkpoint);

  const protectedHead = await seed(entries(1.25));
  const malformed = await run('invalid', [key('c'), reach, ...save, screen('invalid')]);
  assert.deepEqual(malformed.progress.initial, protectedHead);
  assert.deepEqual(malformed.progress.receipts, []); assert.equal(malformed.state[slot], undefined);
  assert.deepEqual(malformed.visits, [scene]); assert.deepEqual(await store.read(), protectedHead);
  const mismatch = { ...profile, slotId: 'other-profile', keys: [...profile.keys, 'health'] };
  await write('other.json', mismatch);
  const wrong = await run('mismatch', [key('c'), reach, ...save, screen('mismatch')], { profilePath: path.join(directory, 'other.json') });
  assert.equal(wrong.progress.initial.status, 'missing'); assert.deepEqual(wrong.progress.receipts, []);
  assert.equal((await createGameProgressStore({ profile: mismatch, dataRoot }).read()).status, 'missing');
  const disabled = await run('disabled', [key('c'), reach, ...save, screen('session-only')], { profilePath: null });
  assert.equal(disabled.progress, undefined); assert.equal(disabled.state[slot], undefined);
  assert.deepEqual(disabled.events, ['hazard.entered', 'health.hurt', 'course.checkpoint']);
  assert.deepEqual(await store.read(), protectedHead);
  assert.equal(new Set(report.runs.map(run => run.sessionId)).size, report.runs.length);
  assert.deepEqual(await hashes(build, frozen), report.inventory);
  assert.deepEqual(await hashes(root, sources), report.sources);
  assert.deepEqual(await fingerprint(author), saved);
  await verified(editor, inputs.archive); await verified(editor, inputs.profile);
  report.ok = true;
}
try { await exercise(); }
finally {
  report.finishedAt = new Date().toISOString();
  await write('verification.json', report);
}
console.log('Verified', report.runs.length, 'hosted launches,', report.vm.length, 'native VM reads and both recovery phases.');
