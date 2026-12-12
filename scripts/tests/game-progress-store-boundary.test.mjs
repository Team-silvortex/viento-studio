import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createGameProgressStore } from '../adapters/node-game-progress.mjs';
const id = n => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
const profile = () => ({ format: 'viento-game-progress-profile', schemaVersion: 1, gameId: id(1), assemblyId: id(2), slotId: 'main', contentVersion: 1, keys: ['score'] });
const entries = value => [{ key: 'score', value }];
const code = expected => error => error.errorCode === expected;
const unsafe = error => ['game_progress_storage_changed', 'game_progress_storage_unavailable'].includes(error.errorCode);
async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-progress-boundary-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const p = profile(), dataRoot = path.join(root, 'external-data'), directory = path.join(dataRoot, 'game-progress', p.gameId, p.assemblyId, p.slotId);
  return { root, profile: p, dataRoot, directory, target: path.join(directory, 'progress.json'), lock: path.join(directory, '.progress.lock'), store: createGameProgressStore({ profile: p, dataRoot }) };
}
async function save(store, value) {
  const snapshot = await store.read(), proposal = await store.reviewSave({ expectedRevision: snapshot.revision, entries: entries(value) });
  return store.applySave({ proposal });
}

for (const link of ['symlink', 'hardlink']) test(`${link} target is refused and referenced bytes stay unchanged`, async t => {
  const f = await fixture(t); await fs.mkdir(f.directory, { recursive: true });
  const outside = path.join(f.root, 'unrelated.txt'), original = Buffer.from('not an editable author or save target'); await fs.writeFile(outside, original);
  if (link === 'symlink') await fs.symlink(outside, f.target); else await fs.link(outside, f.target);
  await assert.rejects(f.store.read(), unsafe);
  await assert.rejects(f.store.reviewSave({ expectedRevision: null, entries: [] }), unsafe);
  assert.deepEqual(await fs.readFile(outside), original);
  assert.ok(link === 'symlink' ? (await fs.lstat(f.target)).isSymbolicLink() : (await fs.stat(f.target)).nlink === 2);
});

test('linked namespace and hardlinked lock cannot be interpreted as storage ownership', async t => {
  const f = await fixture(t), elsewhere = path.join(f.root, 'elsewhere'); await fs.mkdir(elsewhere); await fs.symlink(elsewhere, f.dataRoot);
  await assert.rejects(f.store.read(), code('game_progress_storage_changed')); assert.deepEqual(await fs.readdir(elsewhere), []);
  await fs.unlink(f.dataRoot); await fs.mkdir(f.directory, { recursive: true }); await fs.writeFile(f.lock, '{}'); await fs.link(f.lock, path.join(f.root, 'lock-copy'));
  await assert.rejects(f.store.read(), code('game_progress_storage_changed')); assert.equal((await fs.stat(f.lock)).nlink, 2);
});

test('unknown lock and orphan temp remain distinct busy/interrupted outcomes without implicit cleanup', async t => {
  const f = await fixture(t); await fs.mkdir(f.directory, { recursive: true });
  const lockBytes = Buffer.from('{"pid":1,"stale":true}'); await fs.writeFile(f.lock, lockBytes);
  assert.equal((await f.store.read()).status, 'busy'); assert.equal((await f.store.reviewRecovery()).recoverable, false);
  await assert.rejects(f.store.reviewSave({ expectedRevision: null, entries: [] }), code('game_progress_blocked'));
  await assert.rejects(f.store.applyRecovery(), code('game_progress_recovery_unavailable')); assert.deepEqual(await fs.readFile(f.lock), lockBytes);
  await fs.unlink(f.lock);
  const pending = path.join(f.directory, '.progress-00000000-0000-4000-8000-000000000000.tmp'), bytes = Buffer.from('unknown pending bytes'); await fs.writeFile(pending, bytes);
  assert.equal((await f.store.read()).status, 'interrupted'); assert.equal((await f.store.reviewRecovery()).recoverable, false);
  await assert.rejects(f.store.reviewSave({ expectedRevision: null, entries: [] }), code('game_progress_blocked'));
  assert.deepEqual(await fs.readFile(pending), bytes);
});

test('unknown lock acquisition can cancel without stealing or changing the owner', { timeout: 10000 }, async t => {
  const f = await fixture(t), proposal = await f.store.reviewSave({ expectedRevision: null, entries: entries(1) });
  await fs.mkdir(f.directory, { recursive: true }); const bytes = Buffer.from('unconfirmed owner'); await fs.writeFile(f.lock, bytes);
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 40); t.after(() => clearTimeout(timer));
  await assert.rejects(f.store.applySave({ proposal, signal: controller.signal }), code('game_progress_cancelled'));
  assert.deepEqual(await fs.readFile(f.lock), bytes); await assert.rejects(fs.access(f.target), { code: 'ENOENT' });
});

test('replacing a bound physical namespace fails closed and preserves the displaced directory', async t => {
  const f = await fixture(t); await save(f.store, 1); const original = await fs.readFile(f.target), displaced = f.directory + '-displaced';
  await fs.rename(f.directory, displaced); await fs.mkdir(f.directory);
  await assert.rejects(f.store.read(), code('game_progress_storage_changed'));
  assert.deepEqual(await fs.readFile(path.join(displaced, 'progress.json')), original); assert.deepEqual(await fs.readdir(f.directory), []);
});

test('target replacement during review/apply is rejected even when semantic bytes match', async t => {
  const f = await fixture(t); await save(f.store, 1); const old = await fs.readFile(f.target), displaced = path.join(f.directory, 'displaced.json');
  const store = createGameProgressStore({ profile: f.profile, dataRoot: f.dataRoot, async fault(phase) {
    if (phase === 'before-publish') { await fs.rename(f.target, displaced); await fs.writeFile(f.target, old); }
  } });
  const proposal = await store.reviewSave({ expectedRevision: (await store.read()).revision, entries: entries(2) });
  await assert.rejects(store.applySave({ proposal }), code('game_progress_conflict'));
  assert.deepEqual(await fs.readFile(f.target), old); assert.deepEqual(await fs.readFile(displaced), old); assert.equal((await f.store.read()).generation, 1);
});

test('changed staged bytes never publish, and replaced unowned staged files are preserved', async t => {
  const f = await fixture(t); await save(f.store, 1); const old = await fs.readFile(f.target), outsider = Buffer.from('not owned by transaction'); let replacement;
  const store = createGameProgressStore({ profile: f.profile, dataRoot: f.dataRoot, async fault(phase) {
    if (phase === 'before-publish') {
      replacement = path.join(f.directory, (await fs.readdir(f.directory)).find(name => name.endsWith('.tmp')));
      await fs.rename(replacement, replacement + '.displaced'); await fs.writeFile(replacement, outsider);
    }
  } });
  const proposal = await store.reviewSave({ expectedRevision: (await store.read()).revision, entries: entries(2) });
  await assert.rejects(store.applySave({ proposal }), code('game_progress_conflict'));
  assert.deepEqual(await fs.readFile(f.target), old); assert.deepEqual(await fs.readFile(replacement), outsider); assert.equal((await f.store.read()).status, 'interrupted');
  await assert.rejects(fs.access(f.lock), { code: 'ENOENT' });
});

test('replaced lock is never removed as if it were the dispatched owner', async t => {
  const f = await fixture(t); await save(f.store, 1); const old = await fs.readFile(f.target), outsider = Buffer.from('new lock owner');
  const store = createGameProgressStore({ profile: f.profile, dataRoot: f.dataRoot, async fault(phase) {
    if (phase === 'before-publish') { await fs.rename(f.lock, f.lock + '.displaced'); await fs.writeFile(f.lock, outsider); }
  } });
  const proposal = await store.reviewSave({ expectedRevision: (await store.read()).revision, entries: entries(2) });
  await assert.rejects(store.applySave({ proposal }), code('game_progress_storage_changed'));
  assert.deepEqual(await fs.readFile(f.target), old); assert.deepEqual(await fs.readFile(f.lock), outsider); assert.equal((await f.store.read()).status, 'busy');
});

function cli(args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [fileURLToPath(new URL('../game-progress.mjs', import.meta.url)), ...args], { env, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = ''; child.stdout.on('data', data => { stdout += data; }); child.stderr.on('data', data => { stderr += data; });
    child.once('error', reject); child.once('close', exitCode => resolve({ exitCode, stdout, stderr }));
  });
}
async function externalInputs(f) {
  const profileFile = path.join(f.root, 'profile.json'), entriesFile = path.join(f.root, 'entries.json'), reviewFile = path.join(f.root, 'review.json');
  await fs.writeFile(profileFile, JSON.stringify(f.profile)); await fs.writeFile(entriesFile, JSON.stringify(entries(3)));
  return { profileFile, entriesFile, reviewFile, args: ['--profile', profileFile, '--data-root', f.dataRoot] };
}

test('real CLI inspect/review/apply and fresh-process inspect retain progress outside author/build trees', { timeout: 20000 }, async t => {
  const f = await fixture(t), input = await externalInputs(f), author = path.join(f.root, 'author'), build = path.join(f.root, 'build');
  await fs.mkdir(author); await fs.mkdir(build); await fs.writeFile(path.join(author, 'keep.txt'), 'author'); await fs.writeFile(path.join(build, 'keep.txt'), 'generated');
  const inspected = await cli(['--command', 'inspect', ...input.args]); assert.equal(inspected.exitCode, 0, inspected.stderr); assert.equal(JSON.parse(inspected.stdout).snapshot.status, 'missing');
  const reviewed = await cli(['--command', 'review', ...input.args, '--entries', input.entriesFile, '--expected-revision', 'missing']);
  assert.equal(reviewed.exitCode, 0, reviewed.stderr); await assert.rejects(fs.access(f.dataRoot), { code: 'ENOENT' }); await fs.writeFile(input.reviewFile, reviewed.stdout);
  const applied = await cli(['--command', 'apply', ...input.args, '--review', input.reviewFile]); assert.equal(applied.exitCode, 0, applied.stderr); assert.equal(JSON.parse(applied.stdout).outcome, 'saved');
  const relaunched = await cli(['--command', 'inspect', ...input.args]); assert.equal(relaunched.exitCode, 0, relaunched.stderr); assert.deepEqual(JSON.parse(relaunched.stdout).snapshot.entries, entries(3));
  const replay = await cli(['--command', 'apply', ...input.args, '--review', input.reviewFile]); assert.equal(replay.exitCode, 1); assert.equal(JSON.parse(replay.stderr).error.code, 'game_progress_conflict');
  assert.equal(await fs.readFile(path.join(author, 'keep.txt'), 'utf8'), 'author'); assert.equal(await fs.readFile(path.join(build, 'keep.txt'), 'utf8'), 'generated');
  assert.deepEqual(await fs.readdir(author), ['keep.txt']); assert.deepEqual(await fs.readdir(build), ['keep.txt']);
});

for (const source of ['profile', 'entries', 'review']) test(`CLI rejects duplicate decoded fields in ${source} JSON before any publication`, { timeout: 20000 }, async t => {
  const f = await fixture(t), input = await externalInputs(f); let command;
  if (source === 'profile') {
    await fs.writeFile(input.profileFile, JSON.stringify(f.profile).replace('"contentVersion":1', '"contentVersion":1,"contentVersion":1'));
    command = ['--command', 'inspect', ...input.args];
  } else if (source === 'entries') {
    await fs.writeFile(input.entriesFile, '[{"key":"score","value":3,"value":99}]'); command = ['--command', 'review', ...input.args, '--entries', input.entriesFile, '--expected-revision', 'missing'];
  } else {
    const reviewed = await cli(['--command', 'review', ...input.args, '--entries', input.entriesFile, '--expected-revision', 'missing']); assert.equal(reviewed.exitCode, 0, reviewed.stderr);
    await fs.writeFile(input.reviewFile, reviewed.stdout.replace('"ok": true', '"ok": true,"ok": true'));
    command = ['--command', 'apply', ...input.args, '--review', input.reviewFile];
  }
  const result = await cli(command); assert.equal(result.exitCode, 1); assert.equal(JSON.parse(result.stderr).error.code, 'game_progress_cli_invalid');
  await assert.rejects(fs.access(f.dataRoot), { code: 'ENOENT' });
});

test('CLI rejects ambiguous commands, tampered review data and invalid profile without leaking paths', { timeout: 20000 }, async t => {
  const f = await fixture(t), input = await externalInputs(f);
  for (const args of [['--command', 'save', ...input.args], ['--command', 'inspect', '--command', 'apply', ...input.args], ['--command', 'review', ...input.args, '--entries', input.entriesFile]]) {
    const result = await cli(args); assert.equal(result.exitCode, 1); assert.equal(JSON.parse(result.stderr).error.code, 'game_progress_cli_invalid');
  }
  const reviewed = await cli(['--command', 'review', ...input.args, '--entries', input.entriesFile, '--expected-revision', 'missing']); const envelope = JSON.parse(reviewed.stdout);
  envelope.proposal.next.record.entries[0].value = 100; await fs.writeFile(input.reviewFile, JSON.stringify(envelope));
  const tampered = await cli(['--command', 'apply', ...input.args, '--review', input.reviewFile]); assert.equal(tampered.exitCode, 1); assert.equal(JSON.parse(tampered.stderr).error.code, 'game_progress_invalid');
  assert.equal(tampered.stderr.includes(f.root), false); await assert.rejects(fs.access(f.dataRoot), { code: 'ENOENT' });
});

test('CLI default follows isolated application-data configuration rather than the profile directory', { timeout: 20000 }, async t => {
  const f = await fixture(t), input = await externalInputs(f), env = { ...process.env, XDG_DATA_HOME: path.join(f.root, 'xdg-data') };
  const args = ['--profile', input.profileFile], reviewed = await cli(['--command', 'review', ...args, '--entries', input.entriesFile, '--expected-revision', 'missing'], env);
  assert.equal(reviewed.exitCode, 0, reviewed.stderr); await fs.writeFile(input.reviewFile, reviewed.stdout);
  const applied = await cli(['--command', 'apply', ...args, '--review', input.reviewFile], env); assert.equal(applied.exitCode, 0, applied.stderr);
  const file = path.join(env.XDG_DATA_HOME, 'io.viento.studio', 'game-progress', f.profile.gameId, f.profile.assemblyId, f.profile.slotId, 'progress.json');
  assert.equal(JSON.parse(await fs.readFile(file, 'utf8')).generation, 1); await assert.rejects(fs.access(f.dataRoot), { code: 'ENOENT' });
});
