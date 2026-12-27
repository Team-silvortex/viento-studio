import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { canonicalJson } from '../../engine/canonical-json.mjs';
import { gameProgressSnapshot, GAME_PROGRESS_LIMITS } from '../../engine/game-progress.mjs';
import { createGameProgressTransfer, parseGameProgressTransfer, planGameProgressImport,
  GAME_PROGRESS_TRANSFER_BYTES } from '../../engine/game-progress-transfer.mjs';

const digest = text => createHash('sha256').update(text).digest('hex');
const sha = text => 'sha256:' + digest(text);
const profile = { format: 'viento-game-progress-profile', schemaVersion: 1, gameId: '12345678-1234-4321-8000-000000000001',
  assemblyId: '12345678-1234-4321-8000-000000000002', slotId: 'main', contentVersion: 1, keys: ['flag', 'hp', 'label', 'optional'] };
const entries = [{ key: 'flag', value: false }, { key: 'hp', value: 0 }, { key: 'label', value: '勇者\n冒険 😀' }];
const ready = (values = entries, generation = 7, owner = profile) => gameProgressSnapshot(owner, 'ready',
  { revision: sha('save-' + generation), generation, entries: values });
const make = (snapshot = ready(), owner = profile) => createGameProgressTransfer({ profile: owner, snapshot }, { digest });
const plan = (transfer, snapshot = gameProgressSnapshot(profile, 'missing'), owner = profile) =>
  planGameProgressImport({ profile: owner, snapshot, transfer }, { digest });
const errorCode = code => err => err.errorCode === 'game_progress_' + code;

test('transfer keeps the complete selected contract and exact scalars without session, storage or author metadata', async () => {
  const saved = structuredClone(ready()), owner = structuredClone(profile);
  const pending = make(saved, owner);
  saved.entries[2].value = 'late'; owner.keys.pop();
  const file = await pending;
  assert.equal(file.summary.bytes, Buffer.byteLength(file.text));
  assert.equal(file.summary.transferRevision, sha(file.text));
  assert.equal(file.text, canonicalJson(file.transfer) + '\n');
  assert.deepEqual(file, await parseGameProgressTransfer(file.text, { digest }));
  assert.deepEqual(file.transfer.entries, entries);
  assert.deepEqual(file.transfer.profile.keys, profile.keys);
  assert.equal(file.transfer.sourceRevision, ready().revision);
  assert.equal(file.transfer.sourceGeneration, 7);
  assert.match(file.transfer.checksum, /^sha256:[a-f0-9]{64}$/);
  assert.deepEqual(file.summary.keys, ['flag', 'hp', 'label']);
  assert.equal(file.summary.entries, undefined);
  assert.doesNotMatch(file.text, /commitId|dataRoot|visitId|sessionId|sourcePath|lock|candidate/);
  assert.ok(Object.isFrozen(file.transfer.entries[0]) && Object.isFrozen(file.summary.keys));
});

test('plans distinguish absence, values that compare false, removal, changes and identical imports without leaking player values', async () => {
  const { transfer } = await make();
  const create = await plan(transfer);
  assert.equal(create.action, 'create'); assert.equal(create.targetRevision, null);
  assert.deepEqual(create.changes, { added: ['flag', 'hp', 'label'], removed: [], changed: [], unchanged: [] });
  const different = ready([{ key: 'flag', value: 0 }, { key: 'hp', value: 0 }, { key: 'optional', value: 'private' }], 41);
  const replace = await plan(transfer, different);
  assert.equal(replace.action, 'replace'); assert.equal(replace.targetGeneration, 41);
  assert.deepEqual(replace.changes, { added: ['label'], removed: ['optional'], changed: ['flag'], unchanged: ['hp'] });
  assert.equal(replace.targetRevision, different.revision);
  assert.equal(replace.sourceGeneration, 7);
  assert.doesNotMatch(JSON.stringify(replace), /private|勇者|entries|value/);
  assert.ok(Object.isFrozen(replace.changes.added));
  assert.equal((await plan(transfer, ready(entries, 6))).action, 'unchanged');
  const empty = (await make(ready([]))).transfer;
  assert.equal((await plan(empty)).action, 'create');
  assert.equal((await plan(empty, ready([]))).action, 'unchanged');
  assert.deepEqual((await plan(empty, ready())).changes.removed, ['flag', 'hp', 'label']);
});

for (const status of ['busy', 'interrupted', 'foreign', 'incompatible', 'corrupt', 'missing']) {
  test(status + ' cannot be exported and protected slots cannot accept imports', async () => {
    const target = gameProgressSnapshot(profile, status);
    await assert.rejects(make(target), errorCode('transfer_unavailable'));
    const next = await plan((await make()).transfer, target);
    assert.equal(next.action, status === 'missing' ? 'create' : 'blocked');
    if (status !== 'missing') {
      assert.equal(next.reason, status);
      assert.deepEqual(next.changes, { added: [], changed: [], removed: [], unchanged: [] });
    }
  });
}

test('generation limit blocks new writes but permits an identical review', async () => {
  const { transfer } = await make(), max = GAME_PROGRESS_LIMITS.generation;
  assert.equal((await plan(transfer, ready(entries, max))).action, 'unchanged');
  const full = await plan(transfer, ready([], max));
  assert.equal(full.action, 'blocked'); assert.equal(full.reason, 'generation_limit');
});

test('another game, assembly, slot, content version or unused selected key cannot cross an import review', async () => {
  const { transfer } = await make();
  for (const [key, value] of Object.entries({ gameId: profile.assemblyId, assemblyId: profile.gameId, slotId: 'second', contentVersion: 2,
    keys: profile.keys.slice(0, -1) })) {
    const target = { ...profile, [key]: value };
    const issue = ['keys', 'contentVersion'].includes(key) ? 'transfer_incompatible' : 'transfer_foreign';
    await assert.rejects(plan(transfer, gameProgressSnapshot(target, 'missing'), target), errorCode(issue));
  }
  await assert.rejects(make(ready(), { ...profile, keys: ['flag'] }), errorCode('transfer_invalid'));
  await assert.rejects(make(ready(), { ...profile, slotId: 'different' }), errorCode('transfer_invalid'));
  await assert.rejects(plan(transfer, ready(), { ...profile, keys: ['flag'] }), errorCode('transfer_invalid'));
});

test('canonical file and detached DTO both reject altered, ambiguous or extra fields and fail closed on digest errors', async () => {
  const { transfer, text } = await make();
  for (const patch of [{ sourceGeneration: 8 }, { sourceRevision: sha('other') }, { entries: [] }, { checksum: sha('other') },
    { profile: { ...profile, contentVersion: 2 } }, { path: '/elsewhere' }, { schemaVersion: 2 }, { entries: [...entries, entries[0]] }]) {
    const candidate = { ...transfer, ...patch };
    await assert.rejects(plan(candidate));
    await assert.rejects(parseGameProgressTransfer(canonicalJson(candidate) + '\n', { digest }));
  }
  for (const bad of [null, '', '\ufeff' + text, text.trim(), text + '\n', text.replace('{', '{"format":"viento-game-progress-transfer",'),
    text.replace('false', 'true'), '{}\n', 'x'.repeat(GAME_PROGRESS_TRANSFER_BYTES + 1)]) {
    await assert.rejects(parseGameProgressTransfer(bad, { digest }));
  }
  await assert.rejects(parseGameProgressTransfer(text, { digest: () => 'failed' }), errorCode('digest_invalid'));
  let calls = 0; const accessor = { ...transfer };
  Object.defineProperty(accessor, 'entries', { enumerable: true, get() { calls++; return []; } });
  await assert.rejects(plan(accessor)); assert.equal(calls, 0);
});

test('the four largest bounded strings round-trip with a full 32-key allowlist', async () => {
  const keys = Array.from({ length: 32 }, (_, index) => 'key' + String(index).padStart(2, '0') + 'x'.repeat(59));
  const owner = { ...profile, keys };
  const values = keys.slice(0, 4).map(key => ({ key, value: '吃'.repeat(1344) }));
  const result = await make(ready(values, 1, owner), owner);
  assert.ok(result.summary.bytes <= GAME_PROGRESS_TRANSFER_BYTES);
  assert.deepEqual((await parseGameProgressTransfer(result.text, { digest })).transfer.entries, values);
  assert.throws(() => ready([...values, { key: keys[4], value: 'a' }], 1, owner));
});
