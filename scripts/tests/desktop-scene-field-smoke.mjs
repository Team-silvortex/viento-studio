// Import an immutable reference archive into a fresh Linux library, edit one
// speed in WebKit and inspect the actual generated Godot assembly without play.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { buildHash } from '../adapters/node-build-snapshot.mjs';
import { withDesktopGame } from './helpers/desktop-game.mjs';

const fixtures = 'docs/test-results/portable-author-games';
const { games } = JSON.parse(await fs.readFile(path.join(fixtures, 'results.json'), 'utf8'));
const game = games.find(row => row.name === 'crossing');
assert.equal(path.basename(game.archive.file), game.archive.file);
const file = path.join(fixtures, game.archive.file);
const archive = await fs.readFile(file);
assert.equal('sha256:' + buildHash(archive), game.archive.sha256);
await withDesktopGame(game.name, async () => ({ archive, object: game.selection.objectId, mode: 'scene-field' }),
  async ({ at, result }) => {
    const { field } = result.desktop;
    assert.match(field.snapshot, /^sha256:[a-f0-9]{64}$/);
    assert.notEqual(field.snapshot, game.plan.snapshotId);
    const roots = await fs.readdir(at('restore'));
    assert.equal(roots.length, 1);
    const saved = await fs.readFile(at(path.join('restore', roots[0], field.path)), 'utf8');
    assert.equal(buildHash(saved), field.after);
    assert.equal(buildHash(saved.replace('"speed": 237.5', '"speed": 220')), field.before);
    assert.deepEqual(field.members.map(row => [row.path, row.speed]), [[field.path, 237.5], ['documents/scenes/retry.json', 0]]);
    assert.equal(field.members[0].revision, 'sha256:' + field.after);
    assert.equal('sha256:' + buildHash(await fs.readFile(file)), game.archive.sha256);
    console.log('Passed native field edit and Godot assembly', field.snapshot);
  });
