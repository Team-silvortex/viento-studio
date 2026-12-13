import { filmGainPoints } from '../../engine/film-mix.mjs';
import { mediaUrl } from '../../engine/media-format.mjs';

const LOOKAHEAD = 2, MAX_SOURCES = 64, CACHE_ENTRIES = 12;
const MAX_FILE = 12 * 1024 * 1024, MAX_DECODED = 64 * 1024 * 1024;
const limit = () => Object.assign(new Error('Audio preview budget exceeded.'), { code: 'limit' });

// A browser can keep resume() pending and a native decoder cannot be aborted.
// Never hold the picture transport or a subsequent play request open for either.
function waitFor(operation, signal, ms) {
  let abort, timer;
  const interrupted = new Promise((_, reject) => {
    abort = () => reject(new Error('Preview interrupted.'));
    timer = setTimeout(abort, ms);
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) abort();
  });
  return Promise.race([operation, interrupted]).finally(() => {
    clearTimeout(timer);
    signal.removeEventListener('abort', abort);
  });
}

async function verifiedBytes(asset, fetchMedia, signal) {
  const url = mediaUrl('asset:' + asset.id);
  if (!url || asset.kind !== 'audio' || !/^sha256:[a-f0-9]{64}$/.test(asset.revision)) throw new Error('Missing audio.');
  const response = await fetchMedia(url, { signal, cache: 'no-store', redirect: 'error', credentials: 'same-origin' });
  if (response.status !== 200 || response.redirected || !response.body) throw new Error('Missing audio.');
  // The directory records the registered hash, not a trusted body length.
  if (Number(response.headers.get('content-length')) > MAX_FILE) throw limit();
  const reader = response.body.getReader(), chunks = [];
  let length = 0;
  try {
    for (;;) {
      signal.throwIfAborted();
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_FILE) throw limit();
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(length);
  let at = 0;
  for (const chunk of chunks) { bytes.set(chunk, at); at += chunk.length; }
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  if ('sha256:' + [...digest].map(b => b.toString(16).padStart(2, '0')).join('') !== asset.revision) {
    throw new Error('Audio revision changed.');
  }
  return bytes.buffer;
}

// One adapter is scoped to a checked plan and directory. Only decoded audio
// from this snapshot survives pause. Every run gets its own clock and nodes.
export function createFilmPlaybackAudio({
  plan, directory, onWarning = () => {},
  createContext = () => new globalThis.AudioContext(),
  fetchMedia = (...args) => globalThis.fetch(...args),
  clock = () => performance.now() / 1000,
}) {
  const { durationSeconds } = plan;
  // Saved silence never needs media or a voice. Preview mute stays reversible
  // during playback and therefore acts only on the shared output.
  const audio = plan.audio.filter(cue => !cue.trackMuted && !cue.mix?.muted && cue.mix?.gainPercent !== 0);
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) throw new RangeError('Invalid playback duration.');
  const assets = new Map(directory.assets.map(a => [a.id, a]));
  const cache = new Map();
  let context, gain, run, disposed = false, muted = false, position = 0;
  let bytesCached = 0, decoder = Promise.resolve();
  const current = owner => owner === run && !owner.controller.signal.aborted;
  function warn(owner, code) {
    if (!current(owner) || owner.warnings.has(code)) return;
    owner.warnings.add(code);
    try { onWarning(code); } catch { /* A view failure must not stop playback. */ }
  }
  function releaseDevice() {
    try { gain?.disconnect(); } catch { /* Already disconnected. */ }
    try { if (context) Promise.resolve(context.close()).catch(() => {}); } catch { /* Already closed. */ }
    context = gain = null;
  }
  function disconnect(owner, source) {
    const envelope = owner.nodes.get(source);
    if (!owner.nodes.delete(source)) return;
    source.onended = null;
    try { source.stop(); } catch { /* May already have finished. */ }
    try { source.disconnect(); } catch { /* Already disconnected. */ }
    try { envelope?.disconnect(); } catch { /* Already disconnected. */ }
  }
  function stopAudio(owner) {
    owner.controller.abort();
    owner.request?.abort();
    clearTimeout(owner.timer);
    for (const source of owner.nodes.keys()) disconnect(owner, source);
  }
  function fallback(owner) {
    // Preserve elapsed time if a device is interrupted mid-playback.
    owner.from = position;
    owner.anchor = clock();
    owner.wall = true;
    warn(owner, 'audio');
    if (!current(owner)) return;
    stopAudio(owner);
    releaseDevice();
  }
  function now() {
    if (!run || run.anchor === null) return position;
    if (!run.wall && (context.state !== 'running' || !Number.isFinite(context.currentTime))) {
      fallback(run);
      return position;
    }
    const elapsed = (run.wall ? clock() : context.currentTime) - run.anchor;
    position = Math.min(durationSeconds, Math.max(position, run.from + elapsed));
    return position;
  }
  function pause() {
    if (!run) return;
    now();
    const previous = run;
    run = null;
    if (previous) stopAudio(previous);
  }
  function remember(owner, id, buffer) {
    const size = buffer.length * buffer.numberOfChannels * 4;
    if (!Number.isSafeInteger(size) || size <= 0 || size > MAX_DECODED) throw limit();
    // Sources hold their buffers until they end. Count those bytes even
    // while evicting the least recently used inactive entries.
    const live = new Set(Array.from(owner.nodes.keys(), node => node.buffer));
    for (const [key, prior] of cache) {
      if (cache.size < CACHE_ENTRIES && bytesCached + size <= MAX_DECODED) break;
      if (live.has(prior)) continue;
      cache.delete(key);
      bytesCached -= prior.length * prior.numberOfChannels * 4;
    }
    if (cache.size >= CACHE_ENTRIES || bytesCached + size > MAX_DECODED) throw limit();
    cache.set(id, buffer);
    bytesCached += size;
  }

  async function read(owner, id) {
    if (!current(owner)) return;
    const signal = owner.controller.signal;
    let error = 'asset';
    try {
      const request = new AbortController();
      owner.request = request;
      let bytes;
      try {
        bytes = await waitFor(verifiedBytes(assets.get(id), fetchMedia, request.signal), signal, 6000);
      } finally { request.abort(); owner.request = null; }
      error = 'audio';
      // Serialize actual decoder work across cancelled runs as well.
      await waitFor(decoder, signal, 6000);
      if (!current(owner)) return;
      const decoding = Promise.resolve(context.decodeAudioData(bytes));
      decoder = decoding.then(() => {}, () => {});
      const buffer = await waitFor(decoding, signal, 6000);
      if (!current(owner)) return;
      if (!Number.isFinite(buffer.duration) || buffer.duration <= 0) throw new Error('Invalid duration.');
      remember(owner, id, buffer);
      return buffer;
    } catch (failure) {
      owner.failed.add(id);
      warn(owner, failure?.code === 'limit' ? 'limit' : error);
    }
  }
  function load(owner, id) {
    if (owner.pending.has(id)) return owner.pending.get(id);
    const task = owner.queue.then(() => read(owner, id)).finally(() => owner.pending.delete(id));
    owner.pending.set(id, task);
    owner.queue = task.then(() => {});
    return task;
  }
  function schedule(owner, cue, buffer) {
    if (!current(owner) || !buffer) return;
    const time = now();
    if (!current(owner)) return;
    const start = Math.max(cue.startSeconds, time);
    const offset = cue.offsetSeconds + (start - cue.startSeconds);
    const requested = Math.min(cue.endSeconds - start, durationSeconds - start);
    if (cue.audioClipId && requested > 0 && buffer.duration - offset + .001 < requested) {
      warn(owner, 'shortAudio');
      if (!current(owner)) return;
    }
    const length = Math.min(requested, buffer.duration - offset);
    if (!(length > 0) || offset < 0) return;
    let source;
    try {
      source = context.createBufferSource();
      owner.nodes.set(source, null);
      source.buffer = buffer;
      const when = owner.anchor + (start - owner.from);
      if (cue.mix) {
        // Seek, trim and late decoding can all enter an existing fade. Schedule
        // the remainder against the same device clock as this source.
        const [first, ...ramps] = filmGainPoints(cue, offset, length);
        const envelope = context.createGain();
        owner.nodes.set(source, envelope);
        envelope.gain.setValueAtTime(first.gain, when);
        for (const point of ramps) envelope.gain.linearRampToValueAtTime(point.gain, when + point.time);
        envelope.connect(gain);
        source.connect(envelope);
      } else source.connect(gain);
      source.onended = () => disconnect(owner, source);
      source.start(when, offset, length);
    } catch {
      if (source) disconnect(owner, source);
      warn(owner, 'audio');
    }
  }
  function pump(owner) {
    if (!current(owner)) return;
    const time = now();
    if (!current(owner) || time >= durationSeconds) return;
    while (owner.index < audio.length && current(owner)) {
      const cue = audio[owner.index];
      if (cue.startSeconds >= durationSeconds) return;
      if (cue.startSeconds > time + LOOKAHEAD) {
        const delay = Math.max(100, Math.min(60000, 1000 * (cue.startSeconds - time - LOOKAHEAD)));
        owner.timer = setTimeout(() => pump(owner), delay);
        return;
      }
      owner.index++;
      if (cue.endSeconds <= time || owner.failed.has(cue.assetId)) continue;
      if (owner.nodes.size + owner.waiting >= MAX_SOURCES) { warn(owner, 'limit'); continue; }
      const buffer = cache.get(cue.assetId);
      if (buffer) {
        cache.delete(cue.assetId);
        cache.set(cue.assetId, buffer);
        schedule(owner, cue, buffer);
      } else {
        owner.waiting++;
        load(owner, cue.assetId).then(decoded => {
          owner.waiting--;
          schedule(owner, cue, decoded);
        });
      }
    }
  }
  async function start(fromSeconds = 0) {
    if (disposed) return;
    pause();
    position = Number.isFinite(fromSeconds) ? Math.max(0, Math.min(fromSeconds, durationSeconds)) : 0;
    const index = audio.findIndex(cue => cue.endSeconds > position && cue.startSeconds < durationSeconds);
    const owner = { controller: new AbortController(), nodes: new Map(), warnings: new Set(), failed: new Set(),
      pending: new Map(), queue: Promise.resolve(), waiting: 0, index, from: position, anchor: null, wall: false };
    run = owner;
    if (index < 0 || position >= durationSeconds) {
      owner.wall = true; owner.anchor = clock(); return;
    }
    const signal = owner.controller.signal;
    try {
      // Unlock in the original click stack, before the first await.
      context ??= createContext();
      await waitFor(context.resume(), signal, 1000);
      if (!current(owner)) return;
      if (context.state !== 'running' || !Number.isFinite(context.currentTime)) throw new Error('Audio unavailable.');
      if (!gain) {
        gain = context.createGain();
        gain.gain.value = muted ? 0 : 1;
        gain.connect(context.destination);
      }
      // Give immediate cues a short head start. Late loads join at their
      // actual position, without delaying a cut or stretching the picture.
      const warm = new Set();
      for (let i = index; i < audio.length && i < index + MAX_SOURCES; i++) {
        const cue = audio[i];
        if (cue.startSeconds > position + 0.1) break;
        if (cue.endSeconds > position && !cache.has(cue.assetId)) warm.add(load(owner, cue.assetId));
        if (warm.size === CACHE_ENTRIES) break;
      }
      if (warm.size) {
        try { await waitFor(Promise.all(warm), signal, 250); } catch { /* Continue with the ready cues. */ }
      }
      if (!current(owner)) return;
      owner.anchor = context.currentTime;
      pump(owner);
    } catch {
      if (current(owner)) fallback(owner);
    }
  }
  function mute(value) {
    muted = Boolean(value);
    if (gain) gain.gain.value = muted ? 0 : 1;
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    pause();
    cache.clear();
    releaseDevice();
  }
  return Object.freeze({ start, now, pause, mute, dispose });
}
