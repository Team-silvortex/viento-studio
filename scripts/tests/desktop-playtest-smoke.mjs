// Linux opt-in. Exercise Extended playtest through a staged Tauri window.
// The UI driver only accepts these two repository archives in a private home.
import '../adapters/node-studio-core.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { buildHash } from '../adapters/node-build-snapshot.mjs';
import { PLAYTEST } from '../../engine/project-playtest.mjs';
import { withDesktopGame } from './helpers/desktop-game.mjs';

const name = process.env.VIENTO_PLAYTEST_GAME;
const seconds = Number(process.env.VIENTO_PLAYTEST_SECONDS ?? 1800);
assert.ok(['courtyard', 'crossing'].includes(name));
assert.ok([30, 90, 1800].includes(seconds));
const courtyard = name === 'courtyard';
const fixtures = 'docs/test-results/portable-author-games';
const read = async file => JSON.parse(await fs.readFile(file, 'utf8'));
const game = (await read(path.join(fixtures, 'results.json'))).games.find(g => g.name === name);
assert.equal(path.basename(game.archive.file), game.archive.file);
const archive = await fs.readFile(path.join(fixtures, game.archive.file));
assert.equal('sha256:' + buildHash(archive), game.archive.sha256);

await withDesktopGame(name, async () => ({
  archive, object: game.selection.objectId, mode: 'playtest',
  env: { VIENTO_PLAYTEST_SECONDS: String(seconds) },
}), async ({ at, result }) => {
  const trial = result.desktop.playtest;
  assert.equal(trial.snapshotId, game.plan.snapshotId);
  const build = result.desktop.build;
  assert.equal(build.snapshotId, trial.snapshotId);
  assert.equal(build.buildId, trial.buildId);
  assert.ok(build.scripts > 0);
  assert.deepEqual(build.phases.map(p => p.phase), ['import', 'script-check']);
  assert.ok(build.phases.every(p => p.status === 'succeeded' && p.durationMs >= 0));
  assert.equal(trial.seconds, seconds);
  if (courtyard) {
    const pause = result.desktop.pause;
    assert.equal(pause.resumed, true);
    assert.ok(pause.end[0] > pause.start[0]);
    assert.equal(pause.end[1], pause.start[1]);
  }
  assert.ok(trial.cycles > 0 && trial.keyPresses > trial.cycles && trial.readingsKiB.length >= 2);
  const file = at('receipt.json');
  assert.equal(buildHash(await fs.readFile(file)), trial.receipt);
  const receipt = await read(file);
  for (const key of ['snapshotId', 'buildId', 'sessionId']) assert.equal(receipt[key], trial[key]);
  assert.equal(receipt.mode, 'playtest');
  assert.equal(receipt.lifecycle.completed, true);
  assert.equal(receipt.status, 'succeeded');
  assert.deepEqual(receipt.diagnostics, []);
  assert.deepEqual(receipt.events, []);
  assert.equal(receipt.runtime, null);
  const processRun = receipt.phases.find(row => row.phase === 'run');
  assert.equal(processRun.status, 'succeeded');
  assert.ok(processRun.durationMs >= seconds * 1000);
  const view = receipt.playtest, last = view.latest;
  assert.equal(view.phase, 'finished');
  assert.equal(last.kind, 'finished');
  assert.equal(last.sessionId, trial.sessionId);
  assert.ok(Math.min(last.gameMs, last.wallMs) >= seconds * 1000);
  assert.ok(last.totals.eventPublishes > 0 && last.counts.stateRevision > 0);
  assert.ok(Object.values(view.pending).every(value => value === 0));
  assert.deepEqual(trial.final, {
    wall: Math.floor(last.wallMs / 1000), played: Math.floor(last.gameMs / 1000),
    counts: [last.totals.sceneVisits, last.totals.eventPublishes, last.counts.stateRevision, 0],
  });
  if (seconds >= 1800) {
    assert.ok(last.totals.eventPublishes > 128 && last.counts.stateRevision > 1024 && last.totals.sceneVisits > 64);
    assert.equal(view.recent.length, PLAYTEST.retainedSamples);
    assert.ok(last.peaks.event > 0 && last.peaks.audio > 0);
    assert.equal(last.anchors.audio.sequence, last.counts.audioApplied);
    assert.ok(last.anchors.eventDelivery.sequence <= last.totals.eventPublishes);
    if (!courtyard) {
      assert.ok(last.counts.animationApplied > 256 && last.totals.completions > 320);
      assert.equal(last.peaks.targets, 1);
      assert.equal(last.anchors.animation.target.kind, 'instance');
      assert.ok(last.anchors.completion.targetCommandSequence <= last.anchors.completion.commandSequence);
    }
    assert.ok(trial.readingsKiB.length >= 25);
  }
  result.summary = { retention: view.retention, latest: last, pending: view.pending,
    processMs: processRun.durationMs, outputRetention: processRun.outputRetention };
  console.log('Finished', trial.cycles, trial.final, view.retention);
});
