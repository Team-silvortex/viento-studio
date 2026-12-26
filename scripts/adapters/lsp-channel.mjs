import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { invalidLanguageResult } from '../../engine/source-language.mjs';
import { sourceError } from '../../engine/source-limits.mjs';

const failed = () => sourceError('workspace_language_failed');
const frameLimit = 4 * 1024 * 1024;

// LSP base protocol, one outstanding client request. Headers and UTF-8 body
// may both cross pipe chunks. Bound the frame and the whole one-shot session.
export function languageFrames(accept) {
  const buffer = Buffer.allocUnsafe(frameLimit + 4096);
  let filled = 0, total = 0, count = 0, header = 0, length;
  const decoder = new TextDecoder('utf-8', { fatal: true });
  return chunk => {
    if ((total += chunk.length) > 3 * frameLimit) throw invalidLanguageResult();
    for (let at = 0; at < chunk.length;) {
      const copied = chunk.copy(buffer, filled, at);
      if (!copied) throw invalidLanguageResult();
      at += copied;
      filled += copied;
      while (filled) {
        if (!header) {
          const end = buffer.subarray(0, filled).indexOf('\r\n\r\n');
          if (end === -1 && filled < 4096) break;
          if (end < 0 || end > 4092) throw invalidLanguageResult();
          const fields = buffer.toString('latin1', 0, end).split('\r\n').filter(field => /^content-length:/i.test(field));
          if (fields.length !== 1 || !/^content-length:\s*\d+$/i.test(fields[0])) throw invalidLanguageResult();
          length = Number(fields[0].split(':')[1]);
          if (!length || length > frameLimit || ++count > 4096) throw invalidLanguageResult();
          header = end + 4;
        }
        const next = header + length;
        if (filled < next) break;
        const message = JSON.parse(decoder.decode(buffer.subarray(header, next)));
        if (message?.jsonrpc !== '2.0' || Array.isArray(message)) throw invalidLanguageResult();
        accept(message);
        buffer.copyWithin(0, next, filled);
        filled -= next;
        header = 0;
      }
    }
  };
}

export function openLanguageChannel({ executable, args, cwd, env, signal, notification }) {
  signal.throwIfAborted();
  const group = process.platform !== 'win32';
  const child = spawn(executable, args, { cwd, env, detached: group, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
  const ended = Promise.withResolvers(), failure = Promise.withResolvers();
  failure.promise.catch(() => {});
  let sequence = 0, active, closed = false, error;
  const fail = reason => {
    if (error) return;
    error = reason;
    failure.reject(reason);
  };
  const send = message => {
    if (error) throw error;
    const data = JSON.stringify({ jsonrpc: '2.0', ...message });
    child.stdin.write('Content-Length: ' + Buffer.byteLength(data) + '\r\n\r\n' + data);
  };
  const notify = (method, params) => send({ method, params });
  const wait = result => Promise.race([result, failure.promise]);
  async function request(method, params) {
    if (active) throw failed();
    const id = ++sequence;
    active = { ...Promise.withResolvers(), id };
    try {
      send({ id, method, params });
      return await wait(active.promise);
    } finally { active = null; }
  }
  const decode = languageFrames(message => {
    const { id, method, params } = message;
    if (method && id === undefined) return notification(method, params);
    // No dynamic registrations, configuration reads, file edits or commands.
    if (method) {
      if (method === 'window/workDoneProgress/create') send({ id, result: null });
      else send({ id, error: { code: -32601, message: 'Unsupported client request' } });
      return;
    }
    if (!active || id !== active.id) throw invalidLanguageResult();
    if (message.error) active.reject(failed());
    else if (!Object.hasOwn(message, 'result')) throw invalidLanguageResult();
    else active.resolve(message.result);
  });
  const abort = () => {
    if (active && !error) notify('$/cancelRequest', { id: active.id });
    fail(signal.reason);
  };
  child.on('error', () => fail(sourceError('workspace_language_unavailable')));
  child.stdin.on('error', () => fail(failed()));
  child.stdout.on('error', () => fail(failed()));
  child.stdout.on('data', chunk => {
    if (!error) try { decode(chunk); } catch { fail(invalidLanguageResult()); }
  });
  child.once('close', () => {
    closed = true;
    fail(failed());
    ended.resolve();
  });
  signal.addEventListener('abort', abort, { once: true });
  async function close() {
    try {
      if (!error && !active) {
        await Promise.race([request('shutdown', null), delay(250, null, { ref: false })]);
        notify('exit');
        child.stdin.end();
        await Promise.race([ended.promise, delay(250, null, { ref: false })]);
      }
    } catch { /* the server may already be exiting */ }
    finally {
      signal.removeEventListener('abort', abort);
      if (!closed && child.pid) {
        try { process.kill(group ? -child.pid : child.pid, 'SIGKILL'); } catch { /* already exited */ }
      }
      await ended.promise;
    }
  }
  return { notify, request, wait, close };
}
