import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import yauzl from 'yauzl';
import { filmRenderFrame, prepareFilmRender } from '../../engine/film-render.mjs';
import { createFilmPlayback } from '../../engine/film-playback.mjs';
import { prepareFilmHandoff } from '../../engine/film-handoff.mjs';
import { filmRenderAvailable, renderFilmMovie } from '../lib/film-render-ffmpeg.mjs';
import { measureMovie } from './helpers/film-render-measure.mjs';

const proof = new URL('../../docs/test-results/film-motion/', import.meta.url);
const { references, fingerprint } = JSON.parse(await fs.readFile(new URL('EP01-C006-timeline.json', proof)));
async function fixture(directory) {
  const zip = await yauzl.openPromise(new URL('Last%20Train.viento.zip', proof),
    { lazyEntries: true, autoClose: false, strictFileNames: true });
  const assets = references.filter(row => row.kind);
  const documents = references.filter(row => row.type);
  const files = new Map();
  let content;
  try {
    for await (const entry of zip.eachEntry()) {
      const asset = assets.find(row => 'assets/' + row.path === entry.fileName);
      if (entry.fileName === 'documents/episodes/platform.json') {
        const parts = [];
        for await (const part of await zip.openReadStreamPromise(entry)) parts.push(part);
        content = Buffer.concat(parts).toString();
      } else if (directory && asset) {
        const file = path.join(directory, 'input' + files.size + path.extname(asset.path));
        await fs.writeFile(file, await zip.openReadStreamPromise(entry), { flag: 'wx' });
        files.set(asset.id, file);
      }
    }
  } finally { zip.close(); }
  assert.ok(content);
  return { content, documents, assets, files };
}

test('render samples resolve the saved C006 identity, trim, overlay clock and held transition tails', async () => {
  const directory = await fixture();
  const { playback, summary } = await prepareFilmRender(directory);
  assert.equal(summary.cutId, 'C006');
  assert.equal(summary.fingerprint, fingerprint);
  assert.equal(summary.totalFrames, 68);
  assert.equal(summary.assetIds.length, 3);
  assert.equal(playback.audio.length, 3);
  assert.equal(filmRenderFrame(playback, 0).sourceFrame, 4);
  const middle = filmRenderFrame(playback, 23);
  assert.deepEqual(middle.transition, { kind: 'dissolve', progress: .5, sourceFrame: 23 });
  assert.deepEqual(middle.layers.map(item => item.id), ['L002', 'L004', 'L003', 'L001']);
  assert.equal(middle.layers[1].sourceFrame, 5);
  assert.equal(Object.hasOwn(middle.layers.at(-1), 'text'), false);
  assert.deepEqual(filmRenderFrame(playback, 30).transition, { kind: 'wipe', progress: .5, sourceFrame: 7 });
  assert.throws(() => filmRenderFrame(playback, 68), RangeError);
});

test('missing cuts, stale plans, odd sizes and excessive duration never produce render plans', async () => {
  const directory = await fixture();
  const data = JSON.parse(directory.content);
  const plan = body => prepareFilmRender({ ...directory, content: JSON.stringify(body) });
  await assert.rejects(plan({ ...data, cuts: [] }), { errorCode: 'film_render_invalid' });
  await assert.rejects(plan({ ...data, title: 'Changed' }), { errorCode: 'film_render_conflict' });
  data.width = 1081;
  data.cuts.at(-1).planFingerprint = (await prepareFilmHandoff(JSON.stringify(data), directory)).fingerprint;
  await assert.rejects(plan(data), { errorCode: 'film_render_limit' });
  const original = JSON.parse(directory.content);
  original.cuts.at(-1).clips.at(-1).sourceOut = 4000;
  await assert.rejects(plan(original), { errorCode: 'film_render_limit' });
});

// Codec tests are opt-in. Enabling them on an unprovisioned host must fail.
if (process.env.VIENTO_TEST_FILM_RENDER === '1') {
  async function setup(t) {
    assert.ok(filmRenderAvailable());
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-encode-test-'));
    t.after(() => fs.rm(directory, { recursive: true, force: true }));
    const input = await fixture(directory);
    const plan = await prepareFilmRender(input);
    return { ...plan, directory, output: path.join(directory, 'movie.mp4'),
      files: input.files, signal: new AbortController().signal, onProgress() {} };
  }
  test('decode the real six-cut export and measure title motion, subtitle edges and stereo mix', async t => {
    const request = await setup(t);
    const progress = [];
    await renderFilmMovie({ ...request, onProgress: n => progress.push(n) });
    assert.deepEqual(progress, Array.from({ length: 68 }, (_, i) => i + 1));
    measureMovie(request.output);
    // Check exact linear gains before AAC quantization. A constant source
    // makes a shifted or restarted envelope visible even on a silent tail.
    const wav = path.join(request.directory, 'unity.wav');
    execFileSync('/usr/bin/ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i',
      'aevalsrc=0.5|0.5:s=48000:d=0.2', '-c:a', 'pcm_s16le', wav]);
    const sub = await setup(t);
    sub.files.set(sub.playback.audio[0].assetId, wav);
    sub.summary.width = sub.summary.height = 96;
    await renderFilmMovie(sub);
    const pcm = await fs.readFile(path.join(sub.directory, 'mix.f32'));
    const at = sample => pcm.readFloatLE(sample * 8);
    // At frame 16 the independent music starts at recording sample 2000.
    assert.equal(at(32000), 0);
    assert.ok(Math.abs(at(32720) - .175) < .0001);
    assert.ok(Math.abs(at(39599) - .35) < .0001);
    assert.equal(at(39600), 0);
    // The shot cue starts on frame 20 and its 100 ms fade overlaps
    // a 40% ambient track at frame 22.
    assert.equal(at(40000), 0);
    assert.equal(at(42400), .125);
    assert.ok(Math.abs(at(44800) - .45) < .0001);
    assert.equal(at(52000), 0);
  });
  test('encode contrasting sources at a fractional rate and decode dissolve, wipe and inset pixels', async t => {
    const request = await setup(t);
    const { files, timeline: { cut, episode }, summary, directory, output } = request;
    const ffmpeg = (...args) => execFileSync('/usr/bin/ffmpeg', ['-v', 'error', '-threads', '1', ...args], { maxBuffer: 4 * 1024 ** 2 });
    const still = path.join(directory, 'red.png'), movie = path.join(directory, 'colors.mp4');
    ffmpeg('-f', 'lavfi', '-i', 'color=red:s=96x96', '-frames:v', '1', still);
    ffmpeg('-f', 'lavfi', '-i', 'color=blue:s=96x96:r=5:d=0.4', '-vf', "drawbox=c=lime:t=fill:enable='gte(n,1)'", '-c:v', 'libx264', movie);
    files.set(cut.clips[0].assetId, still);
    files.set(cut.clips[1].assetId, movie);
    cut.rate = { numerator: 24000, denominator: 1001 };
    cut.layers = cut.layers.filter(row => row.kind === 'video');
    cut.keyframes = cut.keyframes.filter(key => key.layerId === cut.layers[0].id);
    cut.audioTracks.forEach(track => { track.muted = true; });
    cut.mix[0].muted = true;
    Object.assign(summary, { width: 96, height: 96, rate: cut.rate, durationSeconds: 68 * 1001 / 24000 });
    await renderFilmMovie({ ...request, playback: createFilmPlayback(cut, episode.cues) });
    const data = ffmpeg('-i', output, '-an', '-pix_fmt', 'rgb24', '-f', 'rawvideo', 'pipe:1');
    function pixel(frame, x, y, expected) {
      const pos = ((frame * 96 + y) * 96 + x) * 3;
      const actual = Array.from(data.subarray(pos, pos + 3));
      assert.ok(actual.length === 3 && actual.every((c, i) => Math.abs(c - expected[i]) < 12),
        JSON.stringify({ frame, x, y, actual, expected }));
    }
    pixel(19, 70, 48, [38, 0, 217]);
    pixel(20, 10, 8, [223, 0, 32]);
    pixel(23, 10, 8, [128, 0, 128]);
    pixel(23, 50, 48, [45, 166, 45]);
    pixel(26, 10, 8, [32, 223, 0]);
    pixel(30, 20, 8, [255, 0, 0]);
    pixel(30, 75, 8, [0, 255, 0]);
    assert.ok((await fs.readFile(path.join(directory, 'mix.f32'))).every(byte => byte === 0));
  });
  test('missing decodable video fails closed and abort stops the active encoder', async t => {
    const request = await setup(t);
    const stop = new AbortController();
    await assert.rejects(renderFilmMovie({ ...request, signal: stop.signal,
      onProgress: n => { if (n === 2) stop.abort(); } }), { name: 'AbortError' });
    const broken = await setup(t);
    await fs.writeFile(broken.files.get(broken.timeline.cut.clips[1].assetId), 'bad video');
    await assert.rejects(renderFilmMovie(broken), { errorCode: 'film_render_media' });
  });
}
