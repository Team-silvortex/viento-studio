// Local, optional Linux adapter. Only the service supplies paths, from a
// private snapshot. Neither author text nor filenames become filter syntax.
import { execFile, spawn, spawnSync } from 'node:child_process';
import { stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { setImmediate } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { filmGainAt } from '../../engine/film-mix.mjs';
import { FILM_RENDER_LIMITS } from '../../engine/film-contract.mjs';
import { filmRenderFrame } from '../../engine/film-render.mjs';
import { createError } from '../../engine/service-error.mjs';

const python = '/usr/bin/python3';
const helper = fileURLToPath(new URL('./film-render-cairo.py', import.meta.url));
const run = promisify(execFile);
const rate = 48000;
let available;
const fail = (code = 'failed', status = 422) =>
  createError(status, 'Local movie export could not finish.', {}, 'film_render_' + code);

export function filmRenderAvailable() {
  if (process.platform !== 'linux' || !['x64', 'arm64'].includes(process.arch)) return false;
  return available ??= spawnSync(python, ['-I', '-B', helper, '--check'],
    { stdio: 'ignore', timeout: 4000 }).status === 0;
}

async function mixAudio(playback, files, target, signal) {
  const mix = new Float32Array(Math.round(playback.durationSeconds * rate) * 2);
  for (const span of playback.audio) {
    signal.throwIfAborted();
    if (span.trackMuted || span.mix?.muted || span.mix?.gainPercent === 0) continue;
    const start = Math.round(span.startSeconds * rate);
    const count = Math.round(span.endSeconds * rate) - start;
    if (!count) continue;
    // Decode only the audible portion. Short recordings leave a silent tail.
    let data;
    try {
      const { stdout } = await run('/usr/bin/ffmpeg', ['-nostdin', '-loglevel', 'error', '-xerror',
        '-threads', '1', '-filter_threads', '1', '-protocol_whitelist', 'file',
        '-format_whitelist', 'mov,mp3,ogg,wav,flac,aac', '-ss', String(span.offsetSeconds),
        '-i', files.get(span.assetId), '-map', '0:a:0', '-vn', '-t', String(count / rate),
        '-ac', '2', '-ar', String(rate), '-f', 'f32le', 'pipe:1'],
      { signal, timeout: 30000, killSignal: 'SIGKILL', encoding: 'buffer', maxBuffer: count * 8 + 65536 });
      data = stdout;
    } catch {
      signal.throwIfAborted();
      throw fail('media');
    }
    const samples = Math.min(count, Math.floor(data.length / 8));
    for (let i = 0; i < samples; i++) {
      if (i && i % 96000 === 0) await setImmediate(undefined, { signal });
      const gain = filmGainAt(span, span.offsetSeconds + i / rate);
      const index = 2 * (start + i);
      mix[index] += gain * data.readFloatLE(8 * i);
      mix[index + 1] += gain * data.readFloatLE(8 * i + 4);
    }
  }
  for (let i = 0; i < mix.length; i++) {
    if (!Number.isFinite(mix[i])) throw fail('media');
    mix[i] = Math.max(-1, Math.min(1, mix[i]));
  }
  await writeFile(target, Buffer.from(mix.buffer), { flag: 'wx', mode: 0o600, signal });
}

async function draw(directory, signal, onProgress) {
  signal.throwIfAborted();
  const child = spawn(python, ['-I', '-B', helper], {
    cwd: directory, detached: true, stdio: ['ignore', 'pipe', 'ignore'],
  });
  const lines = createInterface({ input: child.stdout });
  lines.on('line', line => { if (/^\d+$/.test(line)) onProgress(Number(line)); });
  // A detached process group includes every decoder and the encoder. Wait
  // for close before the service removes the job's private work directory.
  function stop() {
    if (child.pid && child.exitCode === null && child.signalCode === null) {
      try { process.kill(-child.pid, 'SIGKILL'); } catch { /* exited concurrently */ }
    }
  }
  signal.addEventListener('abort', stop, { once: true });
  try {
    const code = await new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('close', resolve);
    });
    signal.throwIfAborted();
    if (code === 3) throw fail('media');
    if (code === 4) throw fail('limit', 413);
    if (code !== 0) throw fail();
  } finally {
    signal.removeEventListener('abort', stop);
    lines.close();
  }
}

async function verify(output, summary, signal) {
  if ((await stat(output)).size >= FILM_RENDER_LIMITS.outputBytes) throw fail('limit', 413);
  const { stdout } = await run('/usr/bin/ffprobe', ['-v', 'error', '-protocol_whitelist', 'file',
    '-f', 'mov', '-count_packets', '-show_streams', '-of', 'json', output],
  { signal, timeout: 30000, killSignal: 'SIGKILL' });
  const { streams } = JSON.parse(stdout);
  const [video, audio] = streams;
  const { width, height, totalFrames, durationSeconds, rate: fps } = summary;
  const [n, d] = video.avg_frame_rate.split('/').map(Number);
  if (streams.length !== 2 || video.codec_name !== 'h264' || video.width !== width || video.height !== height
    || n * fps.denominator !== d * fps.numerator || Number(video.nb_read_packets) !== totalFrames
    || audio.codec_name !== 'aac' || audio.channels !== 2 || Number(audio.sample_rate) !== rate
    || !(Math.abs(Number(audio.duration) - durationSeconds) < .025)) throw fail();
}

export async function renderFilmMovie({ timeline, playback, summary, files, directory, output, signal, onProgress = () => {} }) {
  if (!filmRenderAvailable()) throw fail('unavailable', 503);
  const deadline = AbortSignal.timeout(15 * 60 * 1000);
  const stop = AbortSignal.any([signal, deadline]);
  const shots = new Map(timeline.episode.shots.map(shot => [shot.id, shot]));
  const clips = timeline.cut.clips.map(({ shotId, assetId }) => {
    const shot = shots.get(shotId);
    return assetId ? { assetId } : { label: [shotId, shot.frame || shot.action].filter(Boolean).join('\n') };
  });
  const frames = [];
  for (let i = 0; i < playback.totalFrames; i++) {
    if (i % 64 === 0) await setImmediate(undefined, { signal: stop });
    frames.push(filmRenderFrame(playback, i));
  }
  const plan = { width: summary.width, height: summary.height, rate: playback.rate,
    output, maxBytes: FILM_RENDER_LIMITS.outputBytes, assets: Object.fromEntries(files),
    clips, layers: Object.fromEntries((playback.layers || []).map(row => [row.id, row])), frames };
  await writeFile(path.join(directory, 'render.json'), JSON.stringify(plan),
    { flag: 'wx', mode: 0o600, signal: stop });
  await mixAudio(playback, files, path.join(directory, 'mix.f32'), stop);
  await draw(directory, stop, onProgress);
  await verify(output, summary, stop);
}
