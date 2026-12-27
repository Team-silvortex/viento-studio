// Exercise both sides of save publication through the real desktop UI.
// Only interrupt the dedicated test writer in a new, private test home.
import '../adapters/node-studio-core.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { buildHash } from '../adapters/node-build-snapshot.mjs';
import { createGameProgressStore } from '../adapters/node-game-progress.mjs';
import { leselangRecoverySummary } from '../../engine/leselang-progress-control.mjs';
import { withDesktopGame } from './helpers/desktop-game.mjs';
import { desktopProgressFixture } from './helpers/desktop-progress-fixture.mjs';
import { interruptPreviewSave } from './helpers/interrupt-preview-save.mjs';

const worker = process.env.VIENTO_LESELANG_WORKER;
const phase = process.env.VIENTO_TEST_PROGRESS_PHASE;
assert.ok(worker && path.isAbsolute(worker));
assert.ok(['after-temp-sync', 'after-publish'].includes(phase));
const hash = async file => 'sha256:' + buildHash(await fs.readFile(file));
const read = async file => JSON.parse(await fs.readFile(file, 'utf8'));
const write = (file, value) => fs.writeFile(file, value, { flag: 'wx', mode: 0o600 });
const data = at => at('data/io.viento.studio/preview-data');

async function observe(at, revision) {
  const reply = JSON.parse(execFileSync(process.execPath, ['scripts/leselang.mjs', '--scope', 'game-progress',
    '--progress-profile', at('profile.json'), '--data-root', data(at), '--source', at('review.lese'),
    ...(revision ? ['--expected-revision', revision] : [])], { timeout: 30000, encoding: 'utf8',
    env: { ...process.env, HOME: at('home'), XDG_CONFIG_HOME: at('config'),
      XDG_CACHE_HOME: at('cache'), XDG_DATA_HOME: at('data'), TMPDIR: at('tmp') } }));
  assert.equal(reply.status, 'verified');
  assert.equal(reply.report.effects, 1);
  assert.deepEqual(reply.proposals, []);
  return JSON.parse(reply.report.result.value);
}

let expected;
await withDesktopGame(process.env.VIENTO_PLAYER_GAME, async ({ at, name, result }) => {
  const { archive, profile, entries } = await desktopProgressFixture({ at, name, result });
  const dataRoot = data(at);
  await fs.mkdir(dataRoot, { recursive: true, mode: 0o700 });
  const storage = { dataRoot, profile };
  const store = createGameProgressStore(storage);
  const seed = name === 'crossing' ? { key: profile.keys[0], value: false } : { key: 'health', value: 3 };
  const proposal = await store.reviewSave({ expectedRevision: null, entries: [seed] });
  const saved = await store.applySave({ proposal });
  assert.equal(saved.outcome, 'saved');
  assert.equal(saved.snapshot.generation, 1);
  const blocked = await interruptPreviewSave(storage, entries, phase);
  assert.equal(blocked.generation, 2);
  assert.notEqual(blocked.revision, saved.snapshot.revision);
  result.phase = phase;
  result.previous = saved.snapshot.revision;
  result.worker = await hash(worker);
  await write(at('review.lese'), 'fn main() = studio.progress.recovery.review()\n');
  result.before = await observe(at);
  assert.deepEqual(result.before, leselangRecoverySummary(blocked));
  assert.deepEqual(await store.reviewRecovery(), blocked);
  await write(at('expected.json'), JSON.stringify({ ...result.before, previous: result.previous }));
  expected = { entries, profile };
  return { archive, object: profile.assemblyId, mode: 'recovery' };
}, async ({ at, result }) => {
  const { name } = result;
  assert.equal(name, process.env.VIENTO_PLAYER_GAME);
  const { entries, profile } = expected;
  assert.deepEqual(await read(at('profile.json')), profile);
  const store = createGameProgressStore({ profile, dataRoot: data(at) });
  const restored = await store.read();
  assert.equal(restored.status, 'ready');
  assert.equal(restored.revision, result.before.candidateRevision);
  assert.equal(restored.generation, 2);
  assert.deepEqual(restored.entries, entries);
  result.after = await observe(at, restored.revision);
  assert.deepEqual(result.after, leselangRecoverySummary(await store.reviewRecovery()));
  assert.equal(result.after.recoverable, false);
  assert.deepEqual(await store.read(), restored);
  assert.equal(await hash(worker), result.worker);
  const runs = result.desktop.runs;
  assert.equal(runs.length, 2);
  assert.notEqual(runs[0].sessionId, runs[1].sessionId);
  assert.equal(runs[0].buildId, runs[1].buildId);
  assert.equal(runs[0].snapshotId, runs[1].snapshotId);
  for (const [index, run] of runs.entries()) {
    const fresh = index === 1;
    const file = at(fresh ? 'ordinary.json' : 'loaded.json');
    assert.equal(await hash(file), run.receipt);
    const receipt = await read(file);
    assert.equal(receipt.status, 'succeeded');
    assert.equal(receipt.lifecycle.completed, true);
    for (const key of ['buildId', 'snapshotId', 'sessionId']) assert.equal(receipt[key], run[key]);
    assert.deepEqual(receipt.diagnostics, []);
    if (fresh) assert.equal(receipt.progress, undefined);
    else {
      assert.deepEqual(receipt.progress.initial, restored);
      assert.deepEqual(receipt.progress.receipts, []);
    }
    const state = Object.fromEntries(receipt.runtime.project.sharedState.entries.map(e => [e.key, e.value]));
    if (name === 'crossing') {
      const reference = await read('docs/test-results/checkpoint-progress/editor.json');
      const player = receipt.runtime.actors.find(item => item.instanceId === reference.plan.instanceId);
      assert.equal(player.position[0], fresh ? 120 : 296);
      assert.ok(Math.abs(player.position[1] - 420) < 1);
      assert.equal(state[profile.keys[0]], fresh ? undefined : true);
      run.position = player.position;
    } else {
      assert.equal(state.score, fresh ? 0 : 1);
      assert.equal(state.health, fresh ? 3 : 2);
      run.score = state.score;
      run.health = state.health;
    }
  }
  console.log('Recovery verified', result.before.action, name, result.before.generation, result.after.recoverable);
});
