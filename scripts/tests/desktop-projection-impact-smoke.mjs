// Verify a shared edit in an isolated Linux desktop library. The external
// edit occurs after returning from an unsaved, then undone, scene override.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { buildHash } from '../adapters/node-build-snapshot.mjs';
import { withDesktopGame } from './helpers/desktop-game.mjs';

const fixtures = 'docs/test-results/portable-author-games';
const { games } = JSON.parse(await fs.readFile(path.join(fixtures, 'results.json'), 'utf8'));
const game = games.find(row => row.name === 'courtyard');
assert.equal(path.basename(game.archive.file), game.archive.file);
const file = path.join(fixtures, game.archive.file);
const archive = await fs.readFile(file);
assert.equal('sha256:' + buildHash(archive), game.archive.sha256);
await withDesktopGame(game.name, async () => ({ archive, object: game.selection.objectId, mode: 'projection-impact' }),
  async ({ at, result }) => {
    const { impact } = result.desktop;
    const roots = await fs.readdir(at('restore'));
    assert.equal(roots.length, 1);
    assert.equal(impact.scene, 'documents/scenes/level.json');
    const scene = await fs.readFile(at(path.join('restore', roots[0], impact.scene)), 'utf8');
    const { visit } = impact;
    assert.deepEqual(visit.steps, ['preview', 'draft', 'undo', 'return']);
    assert.deepEqual([visit.inherited, visit.override, visit.affected], [260, 260, 1]);
    assert.equal(visit.source, buildHash(scene));
    assert.equal(visit.undo, visit.source);
    const expected = JSON.parse(scene);
    const player = expected.actors[0];
    assert.equal(player.instanceId, impact.instanceId);
    assert.equal(player.useProjectionDefaults, true);
    assert.equal(Object.hasOwn(player, 'speed'), false);
    player.speed = 260;
    assert.notEqual(visit.draft, visit.source);
    assert.equal(visit.draft, buildHash(JSON.stringify(expected, null, 2) + '\n'));
    assert.equal(impact.path, 'documents/projections/player-game.json');
    const saved = await fs.readFile(at(path.join('restore', roots[0], impact.path)), 'utf8');
    assert.equal(buildHash(saved), impact.after);
    const { speed, health } = JSON.parse(saved).configuration;
    assert.deepEqual([speed, health], [315, 120]);
    assert.equal(buildHash(saved.replace('"speed": 315', '"speed": 270')), impact.external);
    assert.equal(buildHash(saved.replace('"speed": 315', '"speed": 260').replace('"health": 120', '"health": 100')), impact.before);
    assert.equal('sha256:' + buildHash(await fs.readFile(file)), game.archive.sha256);
    console.log('Passed instance override, undo, projection return, external edit and re-open', impact.after);
  });
