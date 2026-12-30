import { spawn } from 'node:child_process';
import { StringDecoder } from 'node:string_decoder';
import { createProcessOutputWindow } from './process-output-window.mjs';

// One fixed byte allowance can cover several children. Count the actual bytes
// before UTF-8 decoding, including a partial code point at a pipe boundary.
export class ProcessOutputBudget {
  #remaining;
  constructor(limit) {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 16 * 1024 * 1024) throw new Error('Invalid process output limit');
    this.#remaining = limit;
  }
  get remaining() { return this.#remaining; }
  take(bytes) {
    if (!Number.isSafeInteger(bytes) || bytes < 0) throw new Error('Invalid process output length');
    const accepted = Math.min(bytes, this.#remaining);
    this.#remaining -= accepted;
    return accepted;
  }
}

// One owner for process lifetime. POSIX children run in their own process group;
// cancellation and timeouts also reap descendants that inherited the pipes.
export function runBuildProcess(executable, args, { cwd, env, signal, timeoutMs = 30000, maxOutputBytes = 1024 * 1024, outputWindow, sharedBudget, onOutput, onStart, onStop } = {}) {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 3600000) throw new Error('Invalid process timeout');
  const local = new ProcessOutputBudget(maxOutputBytes);
  const rolling = outputWindow === undefined ? null : createProcessOutputWindow(maxOutputBytes, outputWindow);
  if (sharedBudget !== undefined && (rolling || !(sharedBudget instanceof ProcessOutputBudget))) throw new Error('Invalid shared process output budget');
  return new Promise(resolve => {
    const started = Date.now();
    if (signal?.aborted) { resolve({ status: 'cancelled', exitCode: null, stdout: '', stderr: '', durationMs: 0 }); return; }
    const child = spawn(executable, args, { cwd, env, shell: false, detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
    let status, stdout = '', stderr = '', killTimer;
    let observerFailed = false;
    const decoders = { stdout: new StringDecoder('utf8'), stderr: new StringDecoder('utf8') };
    const truncated = new Set();
    const kill = () => {
      try {
        if (process.platform === 'win32') child.kill('SIGKILL');
        else process.kill(-child.pid, 'SIGKILL');
      } catch (error) { if (error.code !== 'ESRCH') child.kill('SIGKILL'); }
    };
    const stop = reason => {
      if (status) return;
      status = reason;
      // Retire run-scoped effects before sending SIGTERM. Pipe drain and
      // descendant cleanup still belong to this process owner.
      try { onStop?.(reason); } catch { /* Cleanup must still proceed. */ }
      try {
        if (process.platform === 'win32') child.kill('SIGTERM');
        else process.kill(-child.pid, 'SIGTERM');
      } catch { /* May already have exited; close still drains the pipes. */ }
      killTimer = setTimeout(kill, 300);
    };
    const abort = () => stop('cancelled');
    const timer = setTimeout(() => stop('timeout'), timeoutMs);
    signal?.addEventListener('abort', abort, { once: true });
    if (signal?.aborted) abort();
    const observe = (callback, value) => {
      if (observerFailed || !callback) return;
      try { callback(value); }
      catch { observerFailed = true; stop('observer-failed'); }
    };
    const append = (stream, text) => {
      if (!text) return;
      if (rolling) {
        if (!rolling.append(stream, text)) stop('output-limit');
      } else if (stream === 'stdout') stdout += text; else stderr += text;
      observe(onOutput, { stream, text });
    };
    const capture = stream => data => {
      const allowed = (rolling || local).take(data.length);
      const accepted = sharedBudget ? sharedBudget.take(allowed) : allowed;
      if (accepted < data.length) truncated.add(stream);
      append(stream, decoders[stream].write(data.subarray(0, accepted)));
      if (accepted < data.length) stop('output-limit');
    };
    child.stdout.on('data', capture('stdout')); child.stderr.on('data', capture('stderr'));
    child.once('spawn', () => observe(onStart, { pid: child.pid }));
    child.on('error', error => {
      status ||= 'unavailable';
      const message = error.code || 'spawn-error';
      if (rolling) rolling.append('stderr', message); else stderr += message;
    });
    child.once('close', (exitCode, exitSignal) => {
      // A byte cutoff can split a valid character. Do not synthesize a
      // replacement for that suffix, or suppress the other pipe's real EOF.
      for (const stream of ['stdout', 'stderr']) {
        if (!truncated.has(stream)) append(stream, decoders[stream].end());
      }
      clearTimeout(timer); clearTimeout(killTimer); signal?.removeEventListener('abort', abort);
      // The group may still contain a child that closed its inherited pipes.
      if (process.platform !== 'win32' && child.pid) kill();
      resolve({ status: status || (exitCode === 0 ? 'succeeded' : 'failed'), exitCode, exitSignal,
        ...(rolling ? rolling.result() : { stdout, stderr }), durationMs: Date.now() - started });
    });
  });
}
