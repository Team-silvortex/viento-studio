// One explicitly owned runtime gets one loopback capability. It can inspect
// one profile or request a checkpoint derived by the trusted runtime reader.
// Neither HTTP input nor authored scripts choose values, paths or identities.
import { createServer } from 'node:http';
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { createGameProgressStore } from '../adapters/node-game-progress.mjs';
import { parseJsonSource } from '../../engine/json-source.mjs';
import { validateGameProgressProfile, validateGameProgressSnapshot } from '../../engine/game-progress.mjs';
import { copyProjectRuntimeData, freezeProjectRuntimeData } from '../../engine/project-runtime-contracts.mjs';
import { validateGameProgressRuntimeAnchor, GAME_PROGRESS_RUNTIME_PROTOCOL as PROTOCOL, GAME_PROGRESS_RUNTIME_MAX_REQUESTS as MAX_REQUESTS } from '../../engine/game-progress-runtime.mjs';

const LIMIT = 65536;
const fail = (code, statusCode = 400) => Object.assign(new Error('The owned runtime progress request cannot complete.'), { errorCode: code, statusCode });
const cancelled = () => fail('game_progress_cancelled', 409);
const revisionValid = value => value === null || typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value);
function record(input, required, optional = []) {
  if (!input || ![Object.prototype, null].includes(Object.getPrototypeOf(input))) throw fail('game_progress_runtime_request_invalid');
  const descriptors = Object.getOwnPropertyDescriptors(input), keys = Reflect.ownKeys(descriptors);
  if (required.some(key => !Object.hasOwn(descriptors, key)) || keys.some(key => typeof key !== 'string' || ![...required, ...optional].includes(key)
    || !descriptors[key].enumerable || !Object.hasOwn(descriptors[key], 'value'))) throw fail('game_progress_runtime_request_invalid');
  return Object.fromEntries(keys.map(key => [key, descriptors[key].value]));
}
function captureRequest(input) {
  const value = copyProjectRuntimeData(input);
  const shape = record(value, ['protocol', 'operation'], ['requestId', 'expectedRevision', 'anchor']);
  if (shape.protocol !== PROTOCOL || !['load', 'inspect', 'save'].includes(shape.operation)) throw fail('game_progress_runtime_request_invalid');
  if (shape.operation !== 'save') { record(shape, ['protocol', 'operation']); return freezeProjectRuntimeData(shape); }
  record(shape, ['protocol', 'operation', 'requestId', 'expectedRevision', 'anchor']);
  if (!Number.isInteger(shape.requestId) || shape.requestId < 1 || shape.requestId > MAX_REQUESTS || !revisionValid(shape.expectedRevision)) throw fail('game_progress_runtime_request_invalid');
  shape.anchor = validateGameProgressRuntimeAnchor(shape.anchor);
  return freezeProjectRuntimeData(shape);
}
const publicCode = (error, fallback) => typeof error?.errorCode === 'string' && /^game_progress_[a-z_]{1,100}$/.test(error.errorCode) ? error.errorCode : fallback;
const detached = value => freezeProjectRuntimeData(copyProjectRuntimeData(value));
// The portable store can retain more text than this runtime can round-trip.
// Check both directions so a successful checkpoint always remains loadable.
function validateRuntimeText(entries) {
  if (entries.some(({ value }) => typeof value === 'string' && /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value))) {
    throw fail('game_progress_runtime_text_unsupported', 422);
  }
}
function jsonBody(request) {
  return new Promise((resolve, reject) => {
    let size = 0, settled = false; const chunks = [];
    const cleanup = () => { request.off('data', data); request.off('end', end); request.off('aborted', abort); request.off('error', abort); request.off('close', close); };
    const finish = (error, value) => { if (settled) return; settled = true; cleanup(); if (error) { request.resume(); reject(error); } else resolve(value); };
    const data = chunk => {
      size += chunk.length;
      if (size > LIMIT) { finish(fail('game_progress_runtime_body_limit', 413)); return; }
      chunks.push(chunk);
    };
    const end = () => {
      try {
        const source = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(Buffer.concat(chunks));
        const parsed = parseJsonSource(source); if (!parsed.ok) throw fail('game_progress_runtime_request_invalid');
        finish(null, captureRequest(parsed.value));
      } catch { finish(fail('game_progress_runtime_request_invalid')); }
    };
    const abort = () => finish(fail('game_progress_runtime_request_incomplete'));
    const close = () => { if (!request.complete) abort(); };
    request.on('data', data); request.once('end', end); request.once('aborted', abort); request.once('error', abort); request.once('close', close);
  });
}
async function captureWithSignal(port, anchor, signal) {
  if (signal.aborted) throw cancelled();
  const selected = Promise.resolve().then(() => { if (signal.aborted) throw cancelled(); return port(anchor, { signal }); });
  selected.catch(() => {}); let abort;
  const interrupted = new Promise((_, reject) => { abort = () => reject(cancelled()); signal.addEventListener('abort', abort, { once: true }); });
  try { const result = await Promise.race([selected, interrupted]); if (signal.aborted) throw cancelled(); return detached(result); }
  finally { signal.removeEventListener('abort', abort); }
}

export async function startGameProgressRuntimeService(options) {
  // Capture all executable properties before the first await. The returned
  // snapshot and each selected state are independent, frozen data.
  const input = record(options, ['profile'], ['dataRoot', 'signal', 'captureSelectedState', 'expectedRevision', 'onReceipts']);
  const profile = validateGameProgressProfile(input.profile), capture = input.captureSelectedState;
  if (Object.hasOwn(input, 'expectedRevision') && !revisionValid(input.expectedRevision)
    || input.onReceipts !== undefined && typeof input.onReceipts !== 'function'
    || capture !== undefined && typeof capture !== 'function' || input.signal !== undefined && !(input.signal instanceof AbortSignal)) throw fail('game_progress_runtime_request_invalid');
  const store = createGameProgressStore({ profile, ...(input.dataRoot !== undefined ? { dataRoot: input.dataRoot } : {}) });
  const lifetime = new AbortController(), signal = AbortSignal.any([lifetime.signal, ...(input.signal ? [input.signal] : [])]);
  if (signal.aborted) throw cancelled();
  const snapshot = detached(validateGameProgressSnapshot(await store.read({ signal })));
  if (signal.aborted) throw cancelled();
  if (!['missing', 'ready'].includes(snapshot.status)) throw fail('game_progress_runtime_start_blocked', 409);
  if (Object.hasOwn(input, 'expectedRevision') && input.expectedRevision !== snapshot.revision) throw fail('game_progress_conflict', 409);
  // The startup read and the write precondition must describe the same
  // revision even if a different process writes before the game connects.
  // Use little-endian binary64 for numbers to avoid engine JSON underflow.
  validateRuntimeText(snapshot.entries);
  const startup = { ...snapshot, entries: snapshot.entries.map(({ key, value }) => {
    if (typeof value !== 'number') return { key, value };
    const bytes = Buffer.alloc(8);
    bytes.writeDoubleLE(value);
    return { key, numberBytes: [...bytes] };
  }) };
  let head = snapshot, active = null, poisoned = false, closed = false, closing = null;
  const consumed = new Set(), terminal = new Map(), pending = new Set(), sockets = new Set();
  const token = randomBytes(32).toString('hex'), authorization = Buffer.from(`Bearer ${token}`);
  const authenticate = request => {
    const supplied = request.headers.authorization;
    if (typeof supplied !== 'string' || Buffer.byteLength(supplied) !== authorization.length || request.rawHeaders.filter((value, index) => index % 2 === 0 && value.toLowerCase() === 'authorization').length !== 1) return false;
    return timingSafeEqual(Buffer.from(supplied), authorization);
  };
  const send = (response, value, statusCode = 200) => {
    if (response.destroyed || response.writableEnded) return;
    response.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); response.end(JSON.stringify(value));
  };
  const receipt = (requestId, status, details = {}) => detached({ requestId, status, ...details });
  // Report in commit order. Observation is optional and can never veto or
  // reclassify an already settled save (even on owner cancellation).
  function rememberReceipt(id, result) {
    terminal.set(id, result);
    if (input.onReceipts) {
      try { Promise.resolve(input.onReceipts(detached([...terminal.values()]))).catch(() => {}); }
      catch { /* observers do not own the write */ }
    }
  }
  const rejectSave = (requestId, code, remember = true) => {
    const result = receipt(requestId, 'rejected', { errorCode: code }); if (remember) rememberReceipt(requestId, result);
    return { protocol: PROTOCOL, ok: false, receipt: result };
  };
  async function save(request) {
    const id = request.requestId;
    if (consumed.has(id)) return rejectSave(id, 'game_progress_runtime_request_replayed', false);
    consumed.add(id); // No completed, failed or unknown request ID can redispatch.
    if (closed || signal.aborted) return rejectSave(id, 'game_progress_cancelled');
    if (typeof capture !== 'function') return rejectSave(id, 'game_progress_runtime_save_forbidden');
    if (poisoned) return rejectSave(id, 'game_progress_runtime_outcome_unknown');
    if (active !== null) return rejectSave(id, 'game_progress_runtime_busy');
    if (request.expectedRevision !== head.revision) return rejectSave(id, 'game_progress_conflict');
    active = id; let dispatched = false;
    try {
      const entries = await captureWithSignal(capture, request.anchor, signal);
      validateRuntimeText(entries);
      const proposal = await store.reviewSave({ expectedRevision: head.revision, entries, commitId: randomUUID(), signal });
      if (signal.aborted) throw cancelled();
      dispatched = true;
      const result = await store.applySave({ proposal, signal });
      if (result?.outcome !== 'saved') {
        poisoned = true; const resultReceipt = receipt(id, 'unknown', { errorCode: 'game_progress_apply_unknown' }); rememberReceipt(id, resultReceipt);
        return { protocol: PROTOCOL, ok: false, receipt: resultReceipt };
      }
      head = detached(validateGameProgressSnapshot(result.snapshot));
      const resultReceipt = receipt(id, 'saved', { revision: head.revision }); rememberReceipt(id, resultReceipt);
      return { protocol: PROTOCOL, ok: true, receipt: resultReceipt };
    } catch (error) {
      // The existing store reports every post-publication failure as unknown.
      // An unexpected carrier failure after dispatch is conservatively unknown.
      const code = publicCode(error, dispatched ? 'game_progress_apply_unknown' : 'game_progress_runtime_capture_failed');
      if (code === 'game_progress_apply_unknown') {
        poisoned = true; const resultReceipt = receipt(id, 'unknown', { errorCode: code }); rememberReceipt(id, resultReceipt);
        return { protocol: PROTOCOL, ok: false, receipt: resultReceipt };
      }
      return rejectSave(id, code);
    } finally { if (active === id) active = null; }
  }
  let port;
  const server = createServer((request, response) => {
    const handle = async () => {
      try {
        if (closed || signal.aborted) throw cancelled();
        if (request.socket.remoteAddress !== '127.0.0.1' || request.headers.host !== `127.0.0.1:${port}`
          || request.rawHeaders.filter((value, index) => index % 2 === 0 && value.toLowerCase() === 'host').length !== 1
          || Object.hasOwn(request.headers, 'origin')) throw fail('game_progress_runtime_origin_forbidden', 403);
        if (request.method !== 'POST' || request.url !== '/progress') throw fail('game_progress_runtime_endpoint_invalid', 404);
        if (!authenticate(request)) throw fail('game_progress_runtime_unauthorized', 401);
        if (typeof request.headers['content-type'] !== 'string' || !/^application\/json(?:;\s*charset=utf-8)?$/i.test(request.headers['content-type'])) throw fail('game_progress_runtime_content_type', 415);
        const input = await jsonBody(request);
        if (closed || signal.aborted) throw cancelled();
        if (input.operation === 'load') {
          // The selected keys can include absent values. Keep them separate from the immutable storage snapshot.
          send(response, { protocol: PROTOCOL, ok: true, snapshot: startup, keys: profile.keys });
        } else if (input.operation === 'inspect') {
          const current = detached(validateGameProgressSnapshot(await store.read({ signal })));
          send(response, { protocol: PROTOCOL, ok: true, snapshot: current });
        } else send(response, await save(input));
      } catch (error) {
        send(response, { protocol: PROTOCOL, ok: false, errorCode: publicCode(error, 'game_progress_runtime_failed') }, error?.statusCode || 409);
      }
    };
    const operation = handle(); pending.add(operation); operation.finally(() => pending.delete(operation));
  });
  server.on('connection', socket => { sockets.add(socket); socket.once('close', () => sockets.delete(socket)); });
  const close = () => {
    if (closing) return closing;
    closed = true; lifetime.abort();
    closing = (async () => {
      input.signal?.removeEventListener('abort', onOwnerAbort);
      const stopped = new Promise(resolve => server.close(() => resolve()));
      for (const socket of sockets) socket.destroy();
      await Promise.allSettled([...pending]); await stopped;
    })();
    return closing;
  };
  const onOwnerAbort = () => { void close(); };
  try {
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', () => { server.off('error', reject); resolve(); }); });
    port = server.address().port;
    input.signal?.addEventListener('abort', onOwnerAbort, { once: true });
    if (signal.aborted) { await close(); throw cancelled(); }
  } catch (error) { await close(); throw error; }
  return Object.freeze({ environment: Object.freeze({ VIENTO_GAME_PROGRESS_ENDPOINT: `http://127.0.0.1:${port}/progress`, VIENTO_GAME_PROGRESS_TOKEN: token }),
    snapshot, close,
    receipts: () => detached([...terminal.values()].sort((first, second) => first.requestId - second.requestId)) });
}
