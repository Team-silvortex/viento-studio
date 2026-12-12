import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { canonicalJson } from '../../engine/canonical-json.mjs';
import { GAME_PROGRESS_LIMITS, validateGameProgressProfile, validateGameProgressIdentity, gameProgressIdentity,
  createGameProgressRecord, inspectGameProgress, gameProgressSnapshot, validateGameProgressSnapshot,
  proposeGameProgressSave, validateGameProgressSaveProposal } from '../../engine/game-progress.mjs';
const digest = text => createHash('sha256').update(text).digest('hex'), ports = { digest };
const id = n => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
const profile = () => ({ format: 'viento-game-progress-profile', schemaVersion: 1, gameId: id(1), assemblyId: id(2), slotId: 'main', contentVersion: 1,
  keys: ['best_score', 'empty', 'flag', 'label'] });
const record = (overrides = {}) => createGameProgressRecord({ profile: profile(), commitId: id(3), generation: 1,
  entries: [{ key: 'best_score', value: 42 }, { key: 'empty', value: '' }, { key: 'flag', value: false }, { key: 'label', value: '旅人🌿' }], ...overrides }, ports);
const inspect = (text, p = profile()) => inspectGameProgress({ profile: p, text }, ports);
const bad = error => error.errorCode === 'game_progress_invalid';

test('identity is stable across builds and explicitly distinct across slots, content or assembly', () => {
  assert.deepEqual(gameProgressIdentity(profile()), { gameId: id(1), assemblyId: id(2), slotId: 'main', contentVersion: 1 });
  assert.notDeepEqual(gameProgressIdentity({ ...profile(), slotId: 'second' }), gameProgressIdentity(profile()));
  assert.throws(() => validateGameProgressProfile({ ...profile(), buildId: id(4) }), bad);
  assert.throws(() => validateGameProgressIdentity({ ...gameProgressIdentity(profile()), sessionId: id(5) }), bad);
});

test('missing is different from a valid empty checkpoint; zero/false/empty/unicode round trip exactly', async () => {
  const missing = await inspect(null), saved = await record(), ready = await inspect(saved.text);
  assert.equal(missing.status, 'missing'); assert.equal(missing.revision, null); assert.equal(missing.generation, null);
  assert.equal(ready.status, 'ready'); assert.equal(ready.revision, saved.revision); assert.equal(ready.generation, 1);
  assert.deepEqual(ready.entries, saved.record.entries);
  const empty = await record({ entries: [] }); assert.equal((await inspect(empty.text)).status, 'ready');
  assert.notEqual((await inspect(empty.text)).revision, null);
  const zero = await record({ entries: [{ key: 'best_score', value: -0 }] });
  assert.equal(Object.is((await inspect(zero.text)).entries[0].value, -0), false);
});

test('fresh commit identity prevents an ABA revision when values and generation repeat', async () => {
  const a = await record(), b = await record({ commitId: id(4) });
  assert.notEqual(a.revision, b.revision); assert.deepEqual(a.record.entries, b.record.entries);
});

test('strict source parsing rejects duplicate fields, tampering and trailing bytes without returning values', async () => {
  const a = await record();
  for (const text of [a.text.replace('"generation":1', '"generation":1,"generation":1'), a.text.replace('42', '43'), a.text + '{}', '{', 'null']) {
    const result = await inspect(text); assert.equal(result.status, 'corrupt'); assert.deepEqual(result.entries, []); assert.equal(result.generation, null);
    assert.equal(result.revision, `sha256:${digest(text)}`);
  }
});

test('checksum is validated before foreign ownership is attributed', async () => {
  const a = await record(), altered = JSON.parse(a.text); altered.identity.gameId = id(6);
  assert.equal((await inspect(JSON.stringify(altered))).status, 'corrupt');
});

for (const field of ['gameId', 'assemblyId', 'slotId']) test(`valid foreign ${field} remains distinct and unwriteable`, async () => {
  const p = { ...profile(), [field]: field === 'slotId' ? 'other' : id(7) };
  const a = await record({ profile: p }); const snapshot = await inspect(a.text);
  assert.equal(snapshot.status, 'foreign'); assert.deepEqual(snapshot.entries, []);
  await assert.rejects(proposeGameProgressSave({ profile: profile(), snapshot, entries: [], commitId: id(9) }, ports), { errorCode: 'game_progress_blocked' });
});

test('content compatibility and selected-key whitelist are independent of build fingerprints', async () => {
  const a = await record(); assert.equal((await inspect(a.text, { ...profile(), contentVersion: 2 })).status, 'incompatible');
  assert.equal((await inspect(a.text, { ...profile(), keys: ['best_score'] })).status, 'incompatible');
  const small = await record({ entries: [{ key: 'best_score', value: 42 }] });
  assert.equal((await inspect(small.text, { ...profile(), keys: ['best_score'] })).status, 'ready');
  assert.equal((await inspect(small.text, { ...profile(), keys: ['best_score', 'future'] })).status, 'ready');
  assert.equal((await inspect(JSON.stringify({ format: 'viento-game-progress', schemaVersion: 2 }))).status, 'incompatible');
});

test('only exact bounded serializable profiles and entries are admitted', async () => {
  let called = 0; const accessor = { ...profile() }; Object.defineProperty(accessor, 'gameId', { enumerable: true, get() { called++; return id(1); } });
  assert.throws(() => validateGameProgressProfile(accessor), bad); assert.equal(called, 0);
  const cycle = profile(); cycle.keys = [cycle]; assert.throws(() => validateGameProgressProfile(cycle), bad);
  const sparse = profile(); sparse.keys = Array(2); assert.throws(() => validateGameProgressProfile(sparse), bad);
  for (const p of [{ ...profile(), slotId: '../x' }, { ...profile(), slotId: 'MAIN' }, { ...profile(), contentVersion: 0 },
    { ...profile(), gameId: 'ANY' }, { ...profile(), keys: [] }, { ...profile(), keys: ['b', 'a'] },
    { ...profile(), keys: ['a', 'a'] }, { ...profile(), keys: ['constructor'] }, { ...profile(), keys: Array.from({ length: 33 }, (_, i) => 'k' + String(i).padStart(2, '0')) }]) assert.throws(() => validateGameProgressProfile(p), bad);
  for (const entries of [[{ key: 'undeclared', value: 1 }], [{ key: 'best_score', value: null }], [{ key: 'best_score', value: 1e10 }],
    [{ key: 'label', value: '\ud800' }], [{ key: 'label', value: 'x'.repeat(4097) }], [{ key: 'flag', value: [] }],
    [{ key: 'best_score', value: 1, origin: {} }], [{ key: 'best_score', value: 1 }, { key: 'best_score', value: 2 }]]) await assert.rejects(record({ entries }), bad);
});

test('aggregate UTF-8 value and serialized-file budgets are enforced', async () => {
  const keys = ['a', 'b', 'c', 'd']; const p = { ...profile(), keys };
  await assert.rejects(record({ profile: p, entries: keys.map(key => ({ key, value: 'x'.repeat(4096) })) }), bad);
  await assert.rejects(record({ profile: p, entries: keys.map(key => ({ key, value: '\u0000'.repeat(4000) })) }), bad);
  const oversized = ' '.repeat(GAME_PROGRESS_LIMITS.fileBytes + 1); assert.equal((await inspect(oversized)).status, 'corrupt');
});

test('review plans bind exact missing/ready revision, values, identity and incremented generation', async () => {
  const p = profile(), missing = await inspect(null);
  const proposal = await proposeGameProgressSave({ profile: p, snapshot: missing, entries: [{ key: 'best_score', value: 1 }], commitId: id(3) }, ports);
  assert.equal(proposal.expectedRevision, null); assert.equal(proposal.next.record.generation, 1); assert.ok(Object.isFrozen(proposal.next.record.entries));
  assert.deepEqual(await validateGameProgressSaveProposal(proposal, ports), proposal);
  const current = await inspect(proposal.next.text), updated = await proposeGameProgressSave({ profile: p, snapshot: current, entries: [], commitId: id(4) }, ports);
  assert.equal(updated.expectedRevision, current.revision); assert.equal(updated.next.record.generation, 2);
  for (const patch of [{ expectedRevision: '*' }, { expectedRevision: current.revision }, { next: { ...proposal.next, text: proposal.next.text + ' ' } },
    { profile: { ...p, slotId: 'other' } }, { next: { ...proposal.next, revision: 'sha256:' + '0'.repeat(64) } }]) await assert.rejects(validateGameProgressSaveProposal({ ...proposal, ...patch }, ports), bad);
  assert.notEqual(canonicalJson(updated), canonicalJson(proposal));
});

for (const status of ['corrupt', 'foreign', 'incompatible', 'interrupted', 'busy']) test(`${status} never supplies readable values or implicit overwrite authority`, async () => {
  const snapshot = gameProgressSnapshot(profile(), status);
  assert.deepEqual(snapshot.entries, []); assert.equal(snapshot.generation, null); assert.equal(snapshot.diagnostics[0].code, 'game_progress_' + status);
  await assert.rejects(proposeGameProgressSave({ profile: profile(), snapshot, entries: [], commitId: id(5) }, ports), { errorCode: 'game_progress_blocked' });
  assert.throws(() => validateGameProgressSnapshot({ ...snapshot, entries: [{ key: 'best_score', value: 1 }] }), bad);
});

test('digest failures propagate rather than being rewritten as corrupt file diagnoses', async () => {
  const a = await record(); let n = 0;
  await assert.rejects(inspectGameProgress({ profile: profile(), text: a.text }, { digest: () => ++n === 1 ? digest(a.text) : 'invalid' }), { errorCode: 'game_progress_digest_invalid' });
  await assert.rejects(record({ commitId: id(3) }).then(x => inspectGameProgress({ profile: profile(), text: x.text }, { digest: () => { throw new Error('host digest failed'); } })), /host digest failed/);
});

test('outer operation requests reject accessors and undeclared fields before digest or getter execution', async () => {
  let getters = 0, digests = 0;
  const input = { commitId: id(3), generation: 1, entries: [] };
  Object.defineProperty(input, 'profile', { enumerable: true, get() { getters++; return profile(); } });
  await assert.rejects(createGameProgressRecord(input, { digest() { digests++; return digest('x'); } }), bad);
  assert.equal(getters, 0); assert.equal(digests, 0);
  await assert.rejects(inspectGameProgress({ profile: profile(), text: null, path: '/unexpected' }, ports), bad);
});
