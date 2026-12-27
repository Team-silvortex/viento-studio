// Exercise an already verified Linux reference game on a private X server.
// This is a test fixture, never an automatic launch after a product export.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { verifyPlayerDelivery } from '../../adapters/node-player-delivery.mjs';
import { PLAYER_PROFILE } from '../../../engine/standalone-player.mjs';

export async function exerciseLinuxPlayer({ file, game, temporary, output, evidence }) {
  const courtyard = game.name === 'courtyard';
  assert.ok(courtyard || game.name === 'crossing');
  const { delivery } = evidence;
  assert.match(delivery.archiveSha256, /^[0-9a-f]{64}$/);
  assert.deepEqual(await verifyPlayerDelivery(file, { expectedSha256: delivery.archiveSha256 }), delivery);
  assert.equal(delivery.manifest.source.snapshotId, game.plan.snapshotId);
  assert.equal(delivery.manifest.source.assemblyId, game.selection.objectId);
  assert.equal(delivery.manifest.source.sourceRevision, game.selection.sourceRevision);
  const folder = path.join(temporary, '移動したゲーム · Linux');
  execFileSync('unzip', ['-q', file, '-d', folder]);
  const command = path.join(folder, PLAYER_PROFILE.executable);
  await fs.access(command, fs.constants.X_OK);
  const image = file => ({ capture: path.join(output, file) });
  const key = (key, ms = 100) => ({ key, ms });
  const moves = courtyard ? [key('Down'), key('Return'), { wait: 400 }, key('p'), { wait: 300 }, image('pause.png'),
    key('Return'), { wait: 550 }, key('Right', 610), key('Up', 555)] :
    [key('Right', 340), key('Left', 338), key('Right', 340), { wait: 800 }];
  for (const language of ['en','zh_CN','ja']) {
    const actions = [{ wait: 500 }, image('entry-' + language + '.png'),
      ...(language === 'zh_CN' ? [...moves, { wait: 500 }, image('level.png')] : []), key('Escape'), { finish: true }];
    const raw = execFileSync('python3', ['-B', 'scripts/tests/helpers/topdown-progress-input.py',
      'python3', '-B', 'scripts/tests/helpers/linux-player-root.py', folder, language], {
      input: actions.map(value => JSON.stringify(value) + '\n').join(''), encoding: 'utf8', timeout: 55000,
      env: { ...process.env, VIENTO_PROGRESS_WINDOW_TITLE: courtyard ? 'Crystal Courtyard' : 'Sky Crossing' },
    });
    const frames = raw.trim().split('\n').map(line => JSON.parse(line));
    const result = frames.at(-1);
    assert.equal(result.exit, 0, raw);
    assert.doesNotMatch(result.stderr, /ERROR:|SCRIPT ERROR|Fontconfig error/);
    assert.doesNotMatch(result.stdout, /VIENTO_(?:PLAYTEST|EXECUTION|PROJECT|PHYSICS)/);
    if (language === 'en') {
      assert.doesNotMatch(result.stdout, /VIENTO_PLAYER/);
      evidence.clean.push({ language, ordinaryLaunch: true, exit: result.exit, keys: 1,
        warnings: result.stderr.split('\n').filter(row => row.startsWith('WARNING:')) });
      console.log('Clean ordinary launch', language);
      continue;
    }
    const info = JSON.parse(result.stdout.match(/^VIENTO_PLAYER:(.*)$/m)?.[1]);
    assert.equal(info.assemblyId, game.selection.objectId);
    assert.equal(info.font, 'Noto Sans CJK ' + (language === 'ja' ? 'JP' : 'SC'));
    assert.equal(info.face, language === 'ja' ? 0 : 2);
    assert.equal(info.fontSha256, PLAYER_PROFILE.font.sha256);
    assert.ok(info.attached && info.controls > 0 && !info.systemFallback);
    evidence.clean.push({ language, ...info, exit: result.exit, keys: actions.filter(action => action.key).length,
      warnings: result.stderr.split('\n').filter(row => row.startsWith('WARNING:')) });
    console.log('Clean launch', language, info.font, info.controls);
  }
  // Only change the disposable extraction. The verified ZIP is retained.
  const font = path.join(folder, PLAYER_PROFILE.font.path);
  if (courtyard) await fs.unlink(font);
  else {
    const handle = await fs.open(font, 'r+');
    try {
      const byte = Buffer.alloc(1);
      await handle.read(byte, 0, 1, 512); byte[0] ^= 1;
      await handle.write(byte, 0, 1, 512);
    } finally { await handle.close(); }
  }
  const raw = execFileSync('python3', ['-B', 'scripts/tests/helpers/topdown-progress-input.py',
    'python3', '-B', 'scripts/tests/helpers/linux-player-root.py', folder, 'en'], {
    input: '', encoding: 'utf8', timeout: 35000,
    env: { ...process.env, VIENTO_PROGRESS_WINDOW_TITLE: 'No playable window expected' },
  });
  const failure = JSON.parse(raw.trim().split('\n').at(-1));
  assert.equal(failure.exit, 1, raw);
  assert.match(failure.stderr, /packaged Noto Sans CJK font is missing, damaged or unsupported/);
  assert.doesNotMatch(failure.stderr, /SCRIPT ERROR/);
  evidence.invalidFont = { change: courtyard ? 'missing' : 'same-size change', exit: failure.exit };
}
