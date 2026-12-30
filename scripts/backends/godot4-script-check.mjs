import path from 'node:path';
import { ProcessOutputBudget, runBuildProcess } from '../lib/build-process.mjs';

function hasDiagnostic(row) {
  const text = (row.stdout + '\n' + row.stderr).replace(/\x1b\[[0-9;]*m/g, '');
  return /^[^\S\r\n]*(?:SCRIPT ERROR:|ERROR:)/m.test(text);
}

// The adapter has already validated this inventory and completed import. Only
// check-only processes can overlap. Neither import nor gameplay uses this pool.
export async function checkGodotScripts(executable, directory, inventory, options) {
  const scripts = [...inventory];
  if (!scripts.length) throw new Error('No Godot scripts to check');
  const count = process.platform === 'linux' && scripts.length >= 16 ? 2 : 1;
  const started = performance.now();
  const elapsed = () => Math.floor(performance.now() - started);
  const sharedBudget = new ProcessOutputBudget(1024 * 1024);
  const peers = new AbortController();
  const signal = options.signal ? AbortSignal.any([options.signal, peers.signal]) : peers.signal;
  const results = [];
  let next = 0, stopped, observerFailed = false;
  function onOutput(part) {
    // A cancellation still drains output. A view that threw is retired for
    // both processes, including bytes written during the peer's shutdown.
    if (observerFailed) return;
    try { options.onOutput?.(part); }
    catch (error) { observerFailed = true; throw error; }
  }
  function stop(index, reason) {
    if (stopped !== undefined) return;
    stopped = index;
    peers.abort();
    if (reason) options.onStop?.(reason);
  }

  async function check(slot) {
    // Keep Godot logs and caches private to each checker. The project and its
    // imported resources are read from the same frozen input directory.
    const env = { ...options.env };
    if (count > 1) for (const name of ['DATA', 'CACHE', 'CONFIG']) {
      env['XDG_' + name + '_HOME'] = path.join(directory, '.host', 'checker-' + slot, name.toLowerCase());
    }
    while (next < scripts.length && stopped === undefined) {
      const index = next++;
      const timeoutMs = options.timeoutMs - elapsed();
      if (signal.aborted || timeoutMs <= 0 || !sharedBudget.remaining) {
        const status = signal.aborted ? 'cancelled' : timeoutMs <= 0 ? 'timeout' : 'output-limit';
        results[index] = { status, exitCode: null, stdout: '', stderr: '' };
        stop(index);
        return;
      }
      try {
        const args = ['--path', directory, '--headless', '--script', 'res://' + scripts[index], '--check-only'];
        const row = await runBuildProcess(executable, args, { ...options, env, signal, timeoutMs, sharedBudget, onOutput,
          onStop: reason => stop(index, reason) });
        results[index] = row;
        // Stop even on a colored parser error with exit code 0. Keep the actual
        // process status so diagnostics can report the source, without a second
        // synthetic process failure.
        if (row.status !== 'succeeded' || hasDiagnostic(row)) stop(index);
      } catch (error) {
        stop(index);
        throw error;
      }
    }
  }

  // Wait for every process group to drain before the caller cleans .host and
  // .godot. Live output follows arrival, diagnostic records follow the inventory.
  const workers = await Promise.allSettled(Array.from({ length: count }, (_, slot) => check(slot)));
  const rejected = workers.find(row => row.status === 'rejected');
  if (rejected) throw rejected.reason;
  const result = results[stopped ?? scripts.length - 1];
  // Parsers look at whole lines and their following source locations. Keep
  // other scripts' banners, partial lines and shutdown noise out of this record.
  if (stopped !== undefined && hasDiagnostic(result)) return { ...result, durationMs: elapsed() };
  const retained = stopped === undefined ? results : results.slice(0, stopped + 1)
    .filter(row => row === result || row.status === 'succeeded');
  return { ...result, stdout: retained.map(row => row.stdout).join(''), stderr: retained.map(row => row.stderr).join(''),
    durationMs: elapsed() };
}
