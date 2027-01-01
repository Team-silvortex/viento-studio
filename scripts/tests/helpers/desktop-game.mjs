// Test a prepared Linux desktop without inheriting a user's library or display.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { buildHash } from '../../adapters/node-build-snapshot.mjs';
import { selectEditorRuntime } from './prepared-editor-runtime.mjs';

const source = path.resolve(import.meta.dirname, '..', '..', '..');
const read = async file => JSON.parse(await fs.readFile(file, 'utf8'));

export async function withDesktopGame(name, fixture, verify) {
  assert.equal(process.platform, 'linux');
  assert.equal(process.cwd(), source);
  assert.ok(['courtyard', 'crossing'].includes(name));
  const result = { name, status: 'failed' };
  const runtime = await selectEditorRuntime(source, result);
  assert.ok(result.preparedEditor, 'Set VIENTO_TEST_DESKTOP_RUNTIME to the prepared /usr/lib/Viento Studio/runtime');
  const bin = path.dirname(process.execPath);
  assert.equal(path.basename(bin), 'bin');
  assert.equal(runtime.root, path.resolve(bin, '../lib/Viento Studio/runtime'));
  const app = path.join(bin, 'viento-studio');
  assert.equal(await fs.realpath(app), app);
  const stamp = async () => buildHash(await fs.readFile(app));
  result.studioSha256 = await stamp();
  const godot = process.env.VIENTO_GODOT_BIN;
  assert.ok(godot && path.isAbsolute(godot), 'Choose the Godot build host explicitly');

  const root = await fs.mkdtemp('/tmp/viento-player-ui-');
  console.log('Evidence', root);
  const at = file => path.join(root, file);
  // Keep the display and socket paths short. Large builds can use a separate
  // private filesystem chosen through the test runner's TMPDIR.
  const scratch = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-desktop-cache-'));
  try {
    const dirs = ['home', 'home/Downloads', 'home/Documents', 'home/Desktop', 'cache', 'data', 'config', 'state', 'runtime', 'tmp'];
    for (const dir of dirs) await fs.mkdir(at(dir), { mode: 0o700 });
    const { archive, object, mode, env = {} } = await fixture({ name, at, result });
    assert.ok(['progress', 'player', 'playtest', 'recovery', 'scene-review', 'scene-field', 'projection-impact'].includes(mode));
    assert.match(object, /^[a-f0-9-]{36}$/);
    result.archive = 'sha256:' + buildHash(archive);
    const file = await desktop({ at, archive, name, mode, app, object, env, godot, root, result, scratch });
    if (mode === 'player') {
      const builds = path.join(scratch, 'io.viento.studio/builds');
      assert.deepEqual((await fs.readdir(builds)).filter(key => key.startsWith('viento-player-')), []);
      result.stagingReleased = true;
    }
    await verify({ at, file, result, scratch });
    await runtime.verify();
    assert.equal(await stamp(), result.studioSha256);
    result.status = 'succeeded';
  } finally {
    await fs.writeFile(at('result.json'), JSON.stringify(result, null, 2) + '\n');
    await fs.rm(scratch, { recursive: true, force: true, maxRetries: 2 });
  }
}

async function desktop({ at, archive, name, mode, app, object, env, godot, root, result, scratch }) {
  await fs.writeFile(at('trial.viento.zip'), archive, { flag: 'wx', mode: 0o600 });
  // Pulse is unavailable here. Keep ALSA fallback in the same private test
  // environment so a live desktop device is neither required nor selected.
  const alsa = at('config/test-alsa.conf');
  await fs.writeFile(alsa, 'pcm.!default { type null }\n', { flag: 'wx', mode: 0o600 });
  await fs.writeFile(at('config/user-dirs.dirs'),
    'XDG_DOWNLOAD_DIR="$HOME/Downloads"\nXDG_DOCUMENTS_DIR="$HOME/Documents"\n');
  // Deliberately no inherited displays, bus, clipboard, home or Studio session.
  execFileSync('xvfb-run', ['--auto-servernum', '--server-num=240', '--server-args=-screen 0 1520x1000x24 -nolisten tcp',
    'dbus-run-session', '--', '/usr/bin/python3', '-B', path.join(import.meta.dirname, 'desktop_player_ui.py'),
    app, name, object, mode], {
    cwd: root, stdio: 'inherit',
    env: {
      PATH: '/usr/local/bin:/usr/bin:/bin', HOME: at('home'), TMPDIR: at('tmp'),
      XDG_RUNTIME_DIR: at('runtime'), XDG_CACHE_HOME: scratch, XDG_CONFIG_HOME: at('config'),
      XDG_DATA_HOME: at('data'), XDG_STATE_HOME: at('state'), XDG_SESSION_TYPE: 'x11',
      GDK_BACKEND: 'x11', GTK_A11Y: 'atspi', GSETTINGS_BACKEND: 'memory', NO_AT_BRIDGE: '0',
      GIO_USE_VFS: 'local', GVFS_DISABLE_FUSE: '1', PULSE_SERVER: 'unix:/nonexistent',
      LIBGL_ALWAYS_SOFTWARE: '1', LP_NUM_THREADS: '2', WEBKIT_DISABLE_DMABUF_RENDERER: '1',
      LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8',
      VIENTO_GODOT_BIN: godot, ...env, ALSA_CONFIG_PATH: alsa,
      VIENTO_EXECUTION_BACKEND: 'org.viento.godot4', VIENTO_DISABLE_PROJECT_BUILD: '0',
    },
  });
  const report = await read(at('report.json'));
  assert.equal(report.game, name);
  assert.equal('sha256:' + report.archive, result.archive);
  assert.equal(report.object, object);
  assert.equal(report.exit, 0);
  const expected = {
    player: ['prepared', 'cancel-download', 'download'],
    progress: ['profile', 'review-import', 'import-slot', 'cancelled', 'exported'],
    playtest: ['playtest', 'playing', 'finished'],
    recovery: ['profile', 'deferred', 'rechecked', 'recovered', 'loaded', 'ordinary'],
    'scene-review': ['compare', 'source', 'draft', 'save', 'recheck', 'reopen',
      ...(env.VIENTO_TEST_SCENE_WINDOW === '1' ? ['unchanged', 'build', 'preview'] : [])],
  };
  if (mode === 'projection-impact') {
    assert.deepEqual(report.actions, ['import', 'inspect', 'preview', 'conflict', 'choose', 'review', 'save', 'reopen', 'release']);
  } else if (mode === 'scene-field') {
    assert.deepEqual(report.actions, ['import', 'preview', 'draft', 'undo', 'redo', 'save', 'reopen', 'plan', 'build', 'release']);
  } else assert.deepEqual(report.actions, ['import', 'return-to-previous', name === 'crossing' ? 'enter' : 'click',
    'select', 'review', ...(mode === 'scene-review' ? [] : ['build']), ...expected[mode], 'release']);
  result.desktop = report;
  if (['playtest', 'recovery', 'scene-review', 'scene-field', 'projection-impact'].includes(mode)) {
    assert.equal(report.delivery, undefined);
    assert.deepEqual(await fs.readdir(at('home/Downloads')), []);
    return;
  }
  assert.equal(path.basename(report.delivery.file), report.delivery.file);
  const file = at('home/Downloads/' + report.delivery.file);
  assert.equal(await fs.realpath(file), file);
  return file;
}
