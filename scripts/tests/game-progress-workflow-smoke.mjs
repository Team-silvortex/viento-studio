// Independent process/VM acceptance for durable progress storage only.
// Does not claim runtime bootstrap, a graphical checkpoint editor or automatic recovery.
import { editorHostInputs } from './helpers/editor-host-inputs.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createGameProgressStore } from '../adapters/node-game-progress.mjs';
import { inspectGameProgress } from '../../engine/game-progress.mjs';
const repo = fileURLToPath(new URL('../../', import.meta.url));
const output = path.resolve(process.argv[2] || '/tmp/viento-game-progress-workflow');
assert.ok(output.startsWith('/tmp/'));
await fs.mkdir(output, { recursive: true }); assert.deepEqual(await fs.readdir(output), [], 'Use a fresh output directory');
assert.ok((await fs.realpath(output)).startsWith('/tmp/'));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const files = editorHostInputs(['engine/game-progress-transfer.mjs', 'scripts/adapters/node-game-progress-transfer.mjs',
  'scripts/adapters/node-game-progress-files.mjs', 'engine/game-progress.mjs', 'engine/leselang-progress-control.mjs', 'engine/leselang-control.mjs',
  'scripts/adapters/node-game-progress.mjs', 'scripts/adapters/node-game-progress-journal.mjs', 'scripts/game-progress.mjs', 'scripts/leselang.mjs', 'scripts/lib/leselang-service.mjs',
  'scripts/lib/leselang-progress-service.mjs', 'scripts/lib/doc-api-service.mjs', 'scripts/lib/doc-server-routes.mjs', 'scripts/tests/game-progress-workflow-smoke.mjs']);
const inventory = async root => {
  const found = {};
  for (const item of (await fs.readdir(root, { recursive: true, withFileTypes: true })).filter(row => row.isFile())) {
    const p = path.join(item.parentPath || item.path, item.name); found[path.relative(root, p)] = hash(await fs.readFile(p));
  }
  return Object.fromEntries(Object.entries(found).sort(([a], [b]) => a.localeCompare(b)));
};
const sourceHashes = async () => Object.fromEntries(await Promise.all(files.map(async name => [name, hash(await fs.readFile(path.join(repo, name)))])));
const author = path.join(repo, 'docs/test-results/full-blank-topdown/author-final'), authorBefore = await inventory(author);
const assembly = (await Promise.all((await fs.readdir(path.join(author, 'metadata/documents'))).map(async name => JSON.parse(await fs.readFile(path.join(author, 'metadata/documents', name)))))).find(row => row.sourcePath === 'documents/projects/game.json');
assert.ok(assembly);
const profile = { format: 'viento-game-progress-profile', schemaVersion: 1, gameId: randomUUID(), assemblyId: assembly.id,
  slotId: 'main', contentVersion: 1, keys: ['best_score', 'empty', 'flag', 'label'] };
const env = { ...process.env, XDG_DATA_HOME: path.join(output, 'user-data'), XDG_CONFIG_HOME: path.join(output, 'config'), XDG_CACHE_HOME: path.join(output, 'cache') };
const profileFile = path.join(output, 'profile.json'), entriesFile = path.join(output, 'entries.json'), reviewFile = path.join(output, 'review.json');
const dataRoot = path.join(env.XDG_DATA_HOME, 'io.viento.studio');
await fs.writeFile(profileFile, JSON.stringify(profile));
await fs.writeFile(entriesFile, JSON.stringify([{ key: 'best_score', value: 3 }, { key: 'empty', value: '' }, { key: 'flag', value: false }, { key: 'label', value: '旅人🌿' }]));
const version = (await fs.readFile(path.join(repo, 'VERSION'), 'utf8')).trim();
const revision = spawnSync('git', ['--git-dir', path.join(repo, '.git'), 'rev-parse', '--verify', 'HEAD'],
  { cwd: repo, encoding: 'utf8', timeout: 5000 });
const report = { startedAt: new Date().toISOString(), scope: 'Independent progress-store foundation; no generated-game Continue or full progress gate acceptance',
  sourceBaseCommit: revision.status === 0 ? revision.stdout.trim() : null, sourceVersion: version + ' working tree', testedCommit: null,
  sourcesBefore: await sourceHashes(), authorBefore, profile, calls: [], vmRuns: [], checks: [] };
function cli(script, args, expected = 0) {
  const result = spawnSync(process.execPath, [script, ...args], { cwd: repo, env, encoding: 'utf8', timeout: 45000, maxBuffer: 4 * 1024 * 1024 });
  const captured = { script, args, status: result.status, signal: result.signal, stdout: result.stdout, stderr: result.stderr };
  report.calls.push(captured); assert.equal(result.status, expected, JSON.stringify(captured));
  return expected === 0 ? JSON.parse(result.stdout) : captured;
}
const args = command => ['--command', command, '--profile', profileFile];
const inspect = () => cli('scripts/game-progress.mjs', args('inspect')).snapshot;
const first = inspect(); assert.equal(first.status, 'missing'); await assert.rejects(fs.access(dataRoot), { code: 'ENOENT' });
const review = cli('scripts/game-progress.mjs', [...args('review'), '--entries', entriesFile, '--expected-revision', 'missing']);
await fs.writeFile(reviewFile, JSON.stringify(review)); await assert.rejects(fs.access(dataRoot), { code: 'ENOENT' });
const saved = cli('scripts/game-progress.mjs', [...args('apply'), '--review', reviewFile]); assert.equal(saved.outcome, 'saved');
const head = inspect(); assert.equal(head.status, 'ready'); assert.equal(head.generation, 1); assert.deepEqual(head.entries, review.proposal.next.record.entries);
assert.equal(head.revision, review.proposal.next.revision);
const slot = path.join(dataRoot, 'game-progress', profile.gameId, profile.assemblyId, profile.slotId), persisted = path.join(slot, 'progress.json');
const savedBytes = await fs.readFile(persisted); assert.equal('sha256:' + hash(savedBytes), head.revision);
assert.equal((await fs.stat(persisted)).mode & 0o777, 0o600);
report.checks.push('Separate inspect/review/apply/inspect processes; review has no disk publication; exact scalar values survive process exit');
// Delete only a private copy of an actual tested generated-project delivery.
await fs.mkdir(env.XDG_CACHE_HOME, { recursive: true });
await fs.copyFile(path.join(repo, 'docs/test-results/full-blank-topdown/native/full-blank-topdown.viento-build.zip'), path.join(env.XDG_CACHE_HOME, 'copied-game.viento-build.zip'));
await fs.rm(env.XDG_CACHE_HOME, { recursive: true }); assert.deepEqual(inspect(), head);
const lese = ['--scope', 'game-progress', '--progress-profile', profileFile];
const catalog = cli('scripts/leselang.mjs', [...lese, '--catalog']); assert.equal(catalog.operations.length, 6); assert.equal(catalog.progress.revision, head.revision);
assert.deepEqual(catalog.operations.slice(4).map(item => item.name),
  ['studio.progress.transfer.export_plan', 'studio.progress.transfer.import_plan']);
assert.ok(catalog.operations.every(item => item.capability === 'studio.progress.read'));
assert.equal(catalog.control.operations[4].available, true);
assert.ok(catalog.control.operations[5].unavailableReasons.includes('progress_transfer_unavailable'));
assert.equal(catalog.progress.entries, undefined); assert.equal(catalog.canPropose, false);
for (const [name, source, arguments_, verify] of [
  ['summary', 'fn main() = studio.progress.summary()', [], result => assert.equal(JSON.parse(result.value).revision, head.revision)],
  ['keys', 'fn main() = studio.progress.keys.page(offset: 0)', [], result => assert.deepEqual(result.value, profile.keys)],
  ...head.entries.map(entry => [entry.key, 'fn main(key: string) = studio.progress.value.read(key: key)', ['--arg', 'key=' + entry.key], result => assert.deepEqual(JSON.parse(result.value), { key: entry.key, type: typeof entry.value, value: entry.value })]),
  ['missing-key', 'fn main() = studio.progress.value.read(key: "absent")', [], result => assert.equal(result.value, null)],
]) {
  const file = path.join(output, name + '.lese'); await fs.writeFile(file, source);
  const result = cli('scripts/leselang.mjs', [...lese, '--source', file, '--expected-revision', head.revision, ...arguments_]);
  assert.equal(result.status, 'verified'); assert.equal(result.report.effects, 1); assert.deepEqual(result.proposals, []); verify(result.report.result); report.vmRuns.push({ name, result });
}
assert.deepEqual(await fs.readFile(persisted), savedBytes);
const world = cli('scripts/leselang.mjs', ['--root', author, '--catalog']); assert.equal(world.operations.length, 32);
const stale = cli('scripts/game-progress.mjs', [...args('apply'), '--review', reviewFile], 1); assert.match(stale.stderr, /game_progress_conflict/);
// External BOM addition must change the exact file revision; it is not an ABA.
await fs.writeFile(persisted, Buffer.concat([Buffer.from([239, 187, 191]), savedBytes]));
const bom = inspect(); assert.equal(bom.status, 'ready'); assert.notEqual(bom.revision, head.revision); assert.equal(bom.revision, 'sha256:' + hash(await fs.readFile(persisted)));
const program = path.join(output, 'summary.lese'); const staleVm = cli('scripts/leselang.mjs', [...lese, '--source', program, '--expected-revision', head.revision], 1); assert.match(staleVm.stderr, /leselang_progress_changed/);
const unknownProfile = { ...profile, slotId: 'unknown' };
const unknownStore = createGameProgressStore({ profile: unknownProfile, dataRoot, fault(phase) { if (phase === 'after-publish') throw new Error('simulated lost post-publication acknowledgement'); } });
const unknownPlan = await unknownStore.reviewSave({ expectedRevision: null, entries: [{ key: 'best_score', value: 9 }] });
const unknown = await unknownStore.applySave({ proposal: unknownPlan }); assert.equal(unknown.outcome, 'unknown');
await assert.rejects(unknownStore.applySave({ proposal: unknownPlan }), { errorCode: 'game_progress_proposal_invalid' });
const afterUnknown = await unknownStore.read(); assert.equal(afterUnknown.revision, unknownPlan.next.revision); assert.equal(afterUnknown.entries[0].value, 9);
report.unknown = { result: unknown, reread: afterUnknown, replayRejected: true };
// An actual killed process bypasses finally, unlike an injected exception.
const crashProfile = { ...profile, slotId: 'crash' };
const moduleUrl = new URL('../adapters/node-game-progress.mjs', import.meta.url).href;
const code = `import {createGameProgressStore} from ${JSON.stringify(moduleUrl)}; const s=createGameProgressStore({profile:${JSON.stringify(crashProfile)},dataRoot:${JSON.stringify(dataRoot)},fault(phase){if(phase==='after-temp-sync')process.kill(process.pid,'SIGKILL');}});const p=await s.reviewSave({expectedRevision:null,entries:[{key:'best_score',value:7}]});await s.applySave({proposal:p});`;
const killed = spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: repo, env, encoding: 'utf8', timeout: 10000 });
assert.equal(killed.signal, 'SIGKILL');
const crashDir = path.join(dataRoot, 'game-progress', profile.gameId, profile.assemblyId, 'crash'), crashBefore = await inventory(crashDir);
const crashed = createGameProgressStore({ profile: crashProfile, dataRoot }); const busy = await crashed.read(); assert.equal(busy.status, 'busy');
const recovery = await crashed.reviewRecovery();
if (process.platform === 'linux' && await fs.access('/usr/bin/flock', fs.constants.X_OK).then(() => true, () => false)) {
  assert.equal(recovery.recoverable, true); assert.equal(recovery.action, 'publish');
} else assert.equal(recovery.recoverable, false);
await assert.rejects(crashed.applyRecovery(), { errorCode: 'game_progress_recovery_unavailable' }); assert.deepEqual(await inventory(crashDir), crashBefore);
report.crash = { exitCode: killed.status, signal: killed.signal, snapshot: busy, recovery, preservedFiles: crashBefore, automaticRecovery: false };
report.checks.push('Read after deleting private generated-source cache copy', 'Seven actual Rust VM read runs; unchanged World catalogue; no proposal/write grant',
  'Stale apply and stale VM revision rejected', 'Raw UTF-8 BOM changes byte revision', 'Post-publication acknowledgement loss returns unknown and cannot replay', 'Actual SIGKILL leaves a busy slot, preserving all evidence until explicit recovery');
report.authorAfter = await inventory(author); assert.deepEqual(report.authorAfter, authorBefore);
report.sourcesAfter = await sourceHashes(); assert.deepEqual(report.sourcesAfter, report.sourcesBefore);
report.node = process.version; report.worker = { path: process.env.VIENTO_LESELANG_WORKER, sha256: hash(await fs.readFile(process.env.VIENTO_LESELANG_WORKER)) };
report.final = { initial: head, bom, persistedBytes: (await fs.stat(persisted)).size, dataRoot, inspectedRootOutsideAuthorAndCache: !dataRoot.startsWith(author + path.sep) && !dataRoot.startsWith(env.XDG_CACHE_HOME + path.sep) };
report.ok = true; report.finishedAt = new Date().toISOString();
await fs.writeFile(path.join(output, 'verification.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ ok: true, output, actualVmRuns: report.vmRuns.length, cliProcesses: report.calls.length, crashSignal: report.crash.signal }));
