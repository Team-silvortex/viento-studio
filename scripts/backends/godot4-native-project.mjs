import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { runBuildProcess } from '../lib/build-process.mjs';
import { inspectNativeProject } from '../adapters/node-godot-project-source.mjs';
import { createNativeGodotDiagnostics } from '../../engine/godot-project-diagnostics.mjs';
import { GODOT_PREVIEW_LIMITS as limits, previewError } from '../../engine/godot-project-preview.mjs';

// Godot runs trusted project code with the current user's OS permissions.
// A fresh project copy and user data keep normal imports, caches and saves
// separate. They are not a sandbox for untrusted code.
function gameEnvironment(home) {
  const env = {
    HOME: home, XDG_DATA_HOME: path.join(home, 'data'), XDG_CONFIG_HOME: path.join(home, 'config'),
    XDG_CACHE_HOME: path.join(home, 'cache'), XDG_STATE_HOME: path.join(home, 'state'),
    TMPDIR: home, PATH: '/usr/local/bin:/usr/bin:/bin', GODOT_SILENCE_ROOT_WARNING: '1',
  };
  for (const key of ['LANG', 'LANGUAGE', 'LC_ALL', 'DISPLAY', 'XAUTHORITY', 'WAYLAND_DISPLAY', 'XDG_RUNTIME_DIR',
    'XDG_SESSION_TYPE', 'PULSE_SERVER', 'LIBGL_ALWAYS_SOFTWARE', 'DRI_PRIME']) {
    if (process.env[key]) env[key] = process.env[key];
  }
  if (env.DISPLAY && !env.XAUTHORITY) env.XAUTHORITY = path.join(os.homedir(), '.Xauthority');
  return env;
}

async function temporaryDirectory(root) {
  const parent = await fs.realpath(os.tmpdir());
  if (parent === root || parent.startsWith(root + path.sep)) throw previewError('godot_temporary_unavailable');
  return fs.mkdtemp(path.join(parent, 'viento-godot-'));
}

function checkProcess(result) {
  if (result.status === 'succeeded') return;
  throw previewError('godot_process_' + result.status.replaceAll('-', '_'));
}

export async function runNativeGodot({ root, snapshotId, executable, signal, onPhase, onOutput, onDiagnostic,
  onVersion, windowMs = limits.windowMs }) {
  if (process.platform !== 'linux') throw previewError('godot_platform_unsupported');
  if (!executable || !path.isAbsolute(executable)) throw previewError('godot_tool_required');
  const home = await temporaryDirectory(root);
  try {
    signal.throwIfAborted();
    const cwd = path.join(home, 'project');
    await fs.mkdir(cwd, { mode: 0o700 });
    const reviewed = await inspectNativeProject(root, { signal, output: cwd, expected: snapshotId });
    const env = gameEnvironment(home);
    signal.throwIfAborted();
    onPhase('tool');
    const tool = await fs.realpath(executable).catch(() => null);
    if (!tool || tool.startsWith(root + path.sep)) throw previewError('godot_tool_required');
    const version = await runBuildProcess(tool, ['--version'], { env, cwd: home, timeoutMs: 10000, signal });
    checkProcess(version);
    const label = version.stdout.trim();
    if (!/^4\.\d+[\w.+-]{0,120}$/.test(label)) throw previewError('godot_tool_version');
    onVersion(label);

    // No generated runtime arguments, control programs or event readers.
    // Raw output is diagnostic text, even if the game prints a protocol tag.
    for (const phase of ['import', 'window']) {
      signal.throwIfAborted();
      onPhase(phase);
      const importing = phase === 'import';
      const diagnostics = createNativeGodotDiagnostics(reviewed.files, onDiagnostic);
      const result = await runBuildProcess(tool, importing ? ['--headless', '--import'] : [], {
        cwd, env, signal, timeoutMs: importing ? limits.importMs : windowMs,
        // Diagnostics are stored separately above, so all complete lines may rotate.
        outputWindow: importing ? undefined : { bytesPerSecond: 256 * 1024, contextLines: 0, preserveLine: () => false },
        onOutput(part) { diagnostics.push(part); onOutput(part); },
      });
      const errors = diagnostics.finish();
      checkProcess(result);
      if (errors) throw previewError('godot_' + phase + '_errors');
    }
  } finally {
    onPhase('cleanup');
    try { await fs.rm(home, { recursive: true, force: true, maxRetries: 4, retryDelay: 50 }); }
    catch { throw previewError('godot_cleanup_failed'); }
  }
}
