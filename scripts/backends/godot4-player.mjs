import fs from 'node:fs/promises';
import path from 'node:path';
import { PLAYTEST, PLAYTEST_LIMITS } from '../../engine/project-playtest.mjs';
import { PLAYER_PROFILE } from '../../engine/standalone-player.mjs';
import { buildHash, readBuildFile } from '../adapters/node-build-snapshot.mjs';
import { playerError, inspectPlayerFile } from '../adapters/node-player-kit.mjs';
import { runBuildProcess } from '../lib/build-process.mjs';
import { resolveContainedPath } from '../lib/contained-path.mjs';
import { prepareGodotPlaytest } from './godot4-playtest.mjs';

const template = name => fs.readFile(new URL('./godot4/player-' + name + '.gd', import.meta.url));
const unsupported = () => playerError('player_unsupported', 'Select a supported Godot project assembly with sustained execution.');
const failed = () => playerError('player_export_failed', 'Godot could not export a complete Linux player.');
const presets = release => [
  '[preset.0]', 'name="Linux"', 'platform="Linux"', 'runnable=true', 'dedicated_server=false', 'custom_features=""',
  'export_filter="all_resources"', 'include_filter="*.json"', 'exclude_filter="*.txt"', 'script_export_mode=2',
  '', '[preset.0.options]', 'custom_template/release=' + JSON.stringify(release),
  'binary_format/embed_pck=false', 'binary_format/architecture="x86_64"', 'debug/export_console_wrapper=0', '',
].join('\n');

export async function godotPlayerOverlay(files, source) {
  // Reuse the exact frozen adapter's sustained scheduling changes. Substitute
  // the release ports before writing anything. No playtest session is run,
  // its temporary policy, heartbeat and observer never enter the pack.
  let overlay;
  try { overlay = await prepareGodotPlaytest({ files, assemblyId: source.assemblyId, sessionId: source.buildId }); }
  catch (error) { if (error.errorCode === 'runtime_playtest_unsupported') throw unsupported(); throw error; }
  overlay.delete('playtest.json');
  if (files.has('player.json')) throw unsupported();
  overlay.set('player.json', Buffer.from(JSON.stringify({ assemblyId: source.assemblyId, limits: PLAYTEST_LIMITS,
    refillTicks: PLAYTEST.refillTicks, font: PLAYER_PROFILE.font }) + '\n'));
  overlay.set('execution-clock-host.gd', await template('host'));
  overlay.set('execution-frame-emitter.gd', await template('emitter'));
  if (files.has('progress-transport.gd')) overlay.set('progress-transport.gd', await template('progress'));
  function replace(file, before, after) {
    const code = (overlay.get(file) || files.get(file))?.toString();
    if (!code || code.split(before).length !== 2) throw unsupported();
    overlay.set(file, Buffer.from(code.replace(before, after)));
  }
  replace('project-runtime.gd', 'smoke = "--viento-smoke" in OS.get_cmdline_user_args()', 'smoke = false');
  // During shutdown the menu can outlive its buttons' membership in the tree.
  if (files.has('project-menu-input.gd')) replace('project-menu-input.gd',
    '\t\t\tbutton.release_focus()\n', '\t\t\tif button.is_inside_tree():\n\t\t\t\tbutton.release_focus()\n');
  if (files.has('project-pause-runtime.gd')) replace('project-pause-runtime.gd',
    '\tprint("VIENTO_PROJECT_PAUSE:" + JSON.stringify({"protocol": 1, "event": "state", "sequence": pause_sequence,\n'
    + '\t\t"visitIndex": visit_index, "sceneId": current_scene, "phase": pause_phase,\n'
    + '\t\t"elapsedSeconds": elapsed_seconds, "totalSeconds": total_seconds}, "", true, true))\n', '');
  return overlay;
}

async function materialize(plan, source, directory, signal) {
  const files = new Map(), inventory = {};
  const resources = new Set(plan.delivery.project.resources.map(item => item.generatedPath));
  for (const row of plan.entries) {
    if (!row.expected || !row.path.startsWith('project/')) continue;
    const name = row.path.slice('project/'.length);
    // Exclude frozen regeneration witnesses and old project settings. Only
    // manifest members are copied, never additional files in the build tree.
    if (name.endsWith('.txt') || name.endsWith('.godot') && name !== 'project.godot') continue;
    const input = await resolveContainedPath(row.base, path.join(row.base, row.relative));
    // Only generated source participates in the overlay. Stream verified
    // media directly to its private destination, one bounded chunk at a time.
    if (resources.has(row.path)) {
      const copy = path.join(directory, name);
      await fs.mkdir(path.dirname(copy), { recursive: true, mode: 0o700 });
      await inspectPlayerFile(input, { copy, signal, limit: row.expected.size, expected: row.expected });
      inventory[name] = null;
      continue;
    }
    const bytes = await readBuildFile(input, row.expected.size, signal);
    if (bytes.length !== row.expected.size || buildHash(bytes) !== row.expected.sha256) {
      throw playerError('backend_project_delivery_changed', 'The reviewed project changed during export.', 409);
    }
    files.set(name, bytes);
  }
  for (const [name, bytes] of await godotPlayerOverlay(files, source)) files.set(name, bytes);
  for (const [name, bytes] of files) {
    signal?.throwIfAborted();
    const destination = path.join(directory, name);
    await fs.mkdir(path.dirname(destination), { recursive: true, mode: 0o700 });
    await fs.writeFile(destination, bytes, { flag: 'wx', mode: 0o600, signal });
    if (name !== 'project.godot') inventory[name] = name.endsWith('.json') ? buildHash(bytes) : null;
    files.delete(name);
  }
  return inventory;
}

export async function exportGodotPlayer({ plan, source, root, editor, release, destination, signal, onPhase }) {
  const directory = path.join(root, 'project'), check = path.join(root, 'check'), home = path.join(root, 'home');
  for (const item of [directory,check,home]) await fs.mkdir(item, { mode: 0o700 });
  const inventory = await materialize(plan, source, directory, signal);
  const write = (file, bytes) => fs.writeFile(file, bytes, { flag: 'wx', mode: 0o600, signal });
  await write(path.join(directory, 'export_presets.cfg'), presets(release));
  const env = { HOME: home, XDG_CACHE_HOME: home, XDG_DATA_HOME: home, XDG_CONFIG_HOME: home, TMPDIR: home,
    LANG: 'C.UTF-8', GODOT_SILENCE_ROOT_WARNING: '1' };
  async function run(cwd, args) {
    signal?.throwIfAborted();
    const result = await runBuildProcess(editor, ['--headless','--audio-driver','Dummy','--path',cwd,...args],
      { cwd, env, signal, timeoutMs: 120000, maxOutputBytes: 4 * 1024 * 1024 });
    signal?.throwIfAborted();
    if (result.status === 'timeout') throw playerError('player_export_timeout', 'Godot player export timed out.');
    if (result.status !== 'succeeded' || result.exitCode !== 0 || /ERROR:|SCRIPT ERROR:|Failed to export/.test(result.stdout + result.stderr)) throw failed();
    return result.stdout;
  }
  onPhase('export');
  await run(directory, ['--export-release', 'Linux', path.join(destination, PLAYER_PROFILE.executable)]);
  const inspector = path.join(check, 'inspect.gd'), inputs = path.join(root, 'inventory.json');
  await write(path.join(check, 'project.godot'), 'config_version=5\n');
  await write(inspector, await template('pack-check'));
  await write(inputs, JSON.stringify(inventory));
  const result = await run(check, ['--script', inspector, '--', path.join(destination, PLAYER_PROFILE.pack), inputs]);
  if (!result.split(/\r?\n/).includes('VIENTO_VERIFIED_PACK:' + Object.keys(inventory).length)) throw failed();
  onPhase('package');
}
