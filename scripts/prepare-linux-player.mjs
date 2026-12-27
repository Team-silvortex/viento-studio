// Explicit, offline preparation. Never fetch or adopt files from an author
// workspace. The editor is verified in its existing host location.
import fs from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { PLAYER_KIT, PLAYER_PROFILE } from '../engine/standalone-player.mjs';
import { playerKitPaths, stagePlayerKit } from './adapters/node-player-kit.mjs';

const { values } = parseArgs({ strict: true, options: {
  template: { type: 'string' }, notices: { type: 'string' },
  font: { type: 'string', default: '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc' },
  'font-notice': { type: 'string', default: '/usr/share/doc/fonts-noto-cjk/copyright' },
  check: { type: 'boolean' }, help: { type: 'boolean' },
} });
if (values.help) {
  console.log('node scripts/prepare-linux-player.mjs --template linux_release.x86_64 --notices <Godot 4.7.2 source root> [--font <TTC> --font-notice <copyright>]\nnode scripts/prepare-linux-player.mjs --check');
} else {
  let temporary;
  try {
    const paths = playerKitPaths();
    if (!values.check) {
      if (!values.template || !values.notices) throw Error('Provide --template and --notices, or use --check.');
      const sources = new Map(PLAYER_KIT.map((pin, index) => [pin.path, path.resolve(
        [values.template, values.font, values['font-notice']][index] || path.join(values.notices, path.basename(pin.path)))]));
      await fs.mkdir(path.dirname(paths.kit), { recursive: true, mode: 0o700 });
      temporary = await fs.mkdtemp(paths.kit + '.prepare-');
      await stagePlayerKit({ paths, destination: temporary, sources });
      try { await fs.lstat(paths.kit); throw Error('The kit already exists. Use --check or select a new VIENTO_PLAYER_KIT.'); }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
      await fs.rename(temporary, paths.kit); temporary = null;
    }
    await stagePlayerKit({ paths });
    console.log(JSON.stringify({ ok: true, profile: PLAYER_PROFILE, files: PLAYER_KIT }, null, 2));
  } catch (error) {
    console.error(error.message); process.exitCode = 1;
  } finally { if (temporary) await fs.rm(temporary, { recursive: true, force: true }); }
}
