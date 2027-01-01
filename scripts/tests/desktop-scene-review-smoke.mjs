// Native Linux, isolated restore and clipboard. Add --play for an explicit build and window run.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { buildHash } from '../adapters/node-build-snapshot.mjs';
import { withDesktopGame } from './helpers/desktop-game.mjs';

const play = process.argv.includes('--play');
const fixtures = 'docs/test-results/portable-author-games';
const { games } = JSON.parse(await fs.readFile(path.join(fixtures, 'results.json'), 'utf8'));
const game = games.find(row => row.name === 'crossing');
assert.equal(path.basename(game.archive.file), game.archive.file);
const archive = await fs.readFile(path.join(fixtures, game.archive.file));
assert.equal('sha256:' + buildHash(archive), game.archive.sha256);
await withDesktopGame('crossing', async () => ({
  archive, object: game.selection.objectId, mode: 'scene-review', env: play ? { VIENTO_TEST_SCENE_WINDOW: '1' } : {},
}), async ({ at, result }) => {
  const { member, snapshots, sourceDigests, draftBlocked, reopened } = result.desktop.comparison;
  assert.equal(member, 'documents/scenes/retry.json');
  assert.equal(snapshots[0], game.plan.snapshotId);
  const moves = result.desktop.memberMoves;
  assert.deepEqual(moves.map(move => move.path), ['documents/scenes/harbor.json', member]);
  assert.match(moves[0].snapshot, /^sha256:[a-f0-9]{64}$/);
  assert.notEqual(moves[0].snapshot, snapshots[0]);
  assert.equal(moves[1].snapshot, snapshots[0]);
  assert.equal(snapshots.length, 3);
  assert.equal(new Set(snapshots).size, 3);
  assert.equal(draftBlocked, true);
  assert.equal(reopened, true);
  const roots = await fs.readdir(at('restore'));
  assert.equal(roots.length, 1);
  const saved = await fs.readFile(at(path.join('restore', roots[0], member)), 'utf8');
  assert.equal(saved.split('        840,').length, 2);
  assert.deepEqual(sourceDigests, [480, 496, 840].map(x => buildHash(saved.replace('        840,', '        ' + x + ','))));
  assert.equal('sha256:' + buildHash(await fs.readFile(path.join(fixtures, game.archive.file))), game.archive.sha256);
  if (play) {
    const preview = result.desktop.preview;
    const bytes = await fs.readFile(at('preview.json'));
    assert.equal(buildHash(bytes), preview.receipt);
    const record = JSON.parse(bytes);
    assert.equal(record.status, 'succeeded');
    assert.equal(record.runtime.project.activeSceneId, preview.memberId);
    assert.equal(record.snapshotId, snapshots[2]);
    assert.equal(record.buildId, preview.buildId);
    assert.deepEqual(record.diagnostics, []);
    assert.deepEqual(preview.health, [2, 1, 0]);
    assert.deepEqual(record.events.filter(e => e.event === 'state' && e.key === 'health').map(e => e.value), preview.health);
    assert.deepEqual(record.events.filter(e => e.event === 'scene-enter').map(e => e.sceneId),
      [game.plan.entrySceneId, preview.memberId]);
    const runner = record.runtime.actors.find(a => a.instanceId === preview.instanceId);
    assert.deepEqual(runner.position, [840, 115]);
    console.log('Passed edited scene preview', runner.position);
  } else assert.equal(result.desktop.preview, undefined);
  console.log('Passed native scene review', snapshots);
});
