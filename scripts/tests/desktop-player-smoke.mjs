// Opt-in acceptance of the Linux desktop shell with the prepared Node sidecar.
// Only the two repository fixtures are accepted. Never use the user's library.
import '../adapters/node-studio-core.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { buildHash } from '../adapters/node-build-snapshot.mjs';
import { playerKitPaths } from '../adapters/node-player-kit.mjs';
import { verifyPlayerDelivery } from '../adapters/node-player-delivery.mjs';
import { exerciseLinuxPlayer } from './helpers/exercise-linux-player.mjs';
import { withDesktopGame } from './helpers/desktop-game.mjs';

const name = process.env.VIENTO_PLAYER_GAME;
assert.ok(['courtyard', 'crossing'].includes(name));
const fixtures = 'docs/test-results/portable-author-games';
const read = async file => JSON.parse(await fs.readFile(file, 'utf8'));
const game = (await read(path.join(fixtures, 'results.json'))).games.find(g => g.name === name);
assert.equal(path.basename(game.archive.file), game.archive.file);
const archive = await fs.readFile(path.join(fixtures, game.archive.file));
assert.equal('sha256:' + buildHash(archive), game.archive.sha256);
await withDesktopGame(name, async ({ result }) => {
  result.clean = [];
  const config = playerKitPaths();
  return { archive, object: game.selection.objectId, mode: 'player',
    env: { VIENTO_PLAYER_GODOT_BIN: config.editor, VIENTO_PLAYER_KIT: config.kit } };
}, play);

async function play({ at, file, result, scratch }) {
  const output = at('play');
  await fs.mkdir(output, { mode: 0o700 });
  const temporary = await fs.mkdtemp(path.join(scratch, 'copy-'));
  try {
    const copy = path.join(temporary, 'local-export.zip');
    await fs.copyFile(file, copy, fs.constants.COPYFILE_EXCL);
    const expectedSha256 = result.desktop.delivery.sha256;
    result.delivery = await verifyPlayerDelivery(copy, { expectedSha256 });
    await exerciseLinuxPlayer({ file: copy, game, temporary, output, evidence: result });
    assert.deepEqual(await verifyPlayerDelivery(file, { expectedSha256 }), result.delivery);
  } finally {
    await fs.rm(temporary, { recursive: true, force: true });
  }
}
