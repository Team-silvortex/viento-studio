// Only the packaged Linux workspace host supplies this private directory.
// Socket names are short for sockaddr_un. Neither a save nor a picker path
// is accepted from the web view. The control event carries no player values.
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import { parseGameProgressTransfer, progressTransferFileName } from '../../engine/game-progress-transfer.mjs';
import { capturePreviewTransferRequest } from '../../engine/project-progress-transfer.mjs';

const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const digest = text => createHash('sha256').update(text).digest('hex');
const failed = statusCode => Object.assign(Error('Desktop save unavailable.'), { statusCode });

export function createDesktopProgressExport({ directory, command, timeout = 15000 } = {}) {
  if (process.platform !== 'linux' || !directory || !path.isAbsolute(directory) || typeof command !== 'function') return null;
  const spent = new Map();
  let active, closed = false;
  async function dispatch(input, emit, current = () => true) {
    const { requestId, transferRevision, ...fields } = input ?? {};
    if (!uuid(requestId) || typeof transferRevision !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(transferRevision)
      || Object.keys(fields).length !== 2 || !Object.hasOwn(fields, 'buildId') || !Object.hasOwn(fields, 'progressReviewId')) throw failed(400);
    const request = capturePreviewTransferRequest({ ...fields, action: 'progress-export' });
    const now = Date.now();
    for (const [key, expires] of spent) if (expires <= now) spent.delete(key);
    if (closed || active || spent.has(requestId) || spent.size >= 256) throw failed(409);
    // The review itself expires within five minutes. Reserve this user gesture
    // before the first await and never dispatch it a second time.
    spent.set(requestId, now + 5 * 60 * 1000);
    const address = path.join(directory, requestId.slice(0, 12));
    let timer, listener, peer, stopped = false;
    const stop = () => {
      stopped = true;
      clearTimeout(timer);
      peer?.destroy();
      if (listener?.listening) listener.close();
      if (active === stop) active = null;
    };
    const check = () => { if (stopped || closed || !current()) throw failed(409); };
    active = stop;
    try {
      const stat = await fs.lstat(directory);
      if (!stat.isDirectory() || stat.uid !== process.getuid() || (stat.mode & 0o077) !== 0
        || await fs.realpath(directory) !== directory || Buffer.byteLength(address) > 107) throw failed(503);
      check();
      // Re-read with the original build and slot grant. Any edit between
      // browser verification and dispatch invalidates the handoff.
      const result = await command(request);
      check();
      const { text, summary } = await parseGameProgressTransfer(result.text, { digest });
      if (summary.transferRevision !== transferRevision || result.summary?.transferRevision !== transferRevision) throw failed(409);
      check();
      const fileName = progressTransferFileName(summary);
      listener = net.createServer(socket => {
        if (peer || stopped) { socket.destroy(); return; }
        peer = socket;
        listener.close();
        socket.once('error', stop);
        socket.once('close', stop);
        let received = '';
        socket.setEncoding('utf8');
        socket.on('data', chunk => {
          received += chunk;
          if (!requestId.startsWith(received)) return stop();
          if (received === requestId) {
            socket.removeAllListeners('data');
            socket.end(text);
          }
        });
      });
      await new Promise((resolve, reject) => {
        listener.once('error', reject);
        listener.listen(address, resolve);
      });
      listener.on('error', stop);
      check();
      timer = setTimeout(stop, timeout);
      timer.unref();
      emit({ type: 'progress-export', requestId, transferRevision, fileName });
    } catch (cause) {
      stop();
      throw failed([400, 403, 404, 409, 410, 422].includes(cause?.statusCode) ? cause.statusCode : 503);
    }
  }
  return Object.freeze({ dispatch, close() { closed = true; active?.(); } });
}
