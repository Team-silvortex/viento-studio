// Decode an actual downloaded C006 (all frames, both audio channels).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function measureMovie(file) {
  const { streams: [video, audio] } = JSON.parse(execFileSync('/usr/bin/ffprobe',
    ['-v', 'error', '-count_frames', '-show_streams', '-of', 'json', file]));
  assert.deepEqual([video.codec_name, video.width, video.height, video.avg_frame_rate, video.nb_read_frames],
    ['h264', 1080, 1920, '24/1', '68']);
  assert.deepEqual([audio.codec_name, audio.channels, audio.sample_rate], ['aac', 2, '48000']);
  assert.ok(Math.abs(audio.duration - video.duration) < .001 && Math.abs(68 / 24 - video.duration) < .001);
  const decode = (...args) => execFileSync('/usr/bin/ffmpeg',
    ['-v', 'error', '-xerror', '-threads', '2', '-i', file, ...args, 'pipe:1'], { maxBuffer: 20 * 1024 ** 2 });
  const pixels = decode('-an', '-vf', 'scale=216:384', '-pix_fmt', 'rgb24', '-f', 'rawvideo');
  assert.equal(pixels.length, 68 * 216 * 384 * 3);
  function backdrop(frame, y0, y1) {
    let first = 216, last = -1, darkest = 255, bright = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = 0; x < 216; x++) {
        const offset = ((frame * 384 + y) * 216 + x) * 3;
        const green = pixels[offset + 1];
        if (green < 155) {
          first = Math.min(first, x);
          last = Math.max(last, x);
          darkest = Math.min(darkest, green);
        }
        if (pixels[offset] > 225 && green > 210) bright++;
      }
    }
    return last < 0 ? null : { centerX: (first + last) / 2, darkest, bright };
  }
  const title = {}, captions = {};
  for (let frame = 0; frame < 68; frame++) {
    const heading = backdrop(frame, 0, 100), subtitle = backdrop(frame, 284, 365);
    assert.equal(Boolean(heading), frame >= 16 && frame < 32, 'title at ' + frame);
    assert.equal(Boolean(subtitle), frame >= 18 && frame < 30, 'caption at ' + frame);
    if (heading) title[frame] = heading;
    if (subtitle) {
      assert.ok(subtitle.bright > 100);
      captions[frame] = subtitle;
    }
  }
  assert.ok(title[24].centerX - title[16].centerX > 19);
  assert.ok(title[24].darkest - title[16].darkest > 30);
  assert.ok(Math.abs(title[27].centerX - title[24].centerX) <= 1);
  assert.ok(Math.abs(title[28].centerX - title[16].centerX) <= 1);
  const pcm = decode('-vn', '-f', 'f32le');
  assert.ok(pcm.length >= 68 * 2000 * 8);
  const peaks = [];
  for (let frame = 0; frame < 68; frame++) {
    const pair = [0, 0];
    for (let i = 0; i < 4000; i++) {
      const value = Math.abs(pcm.readFloatLE(4 * (frame * 4000 + i)));
      pair[i % 2] = Math.max(value, pair[i % 2]);
    }
    for (const peak of pair) {
      if (frame >= 16 && frame < 30) assert.ok(peak > .02 && peak < .11);
      else assert.ok(peak < .005);
    }
    peaks.push(pair.map(p => Number(p.toFixed(5))));
  }
  assert.ok(peaks[22][0] > peaks[18][0] && peaks[18][0] > peaks[29][0]);
  return { frames: Number(video.nb_read_frames), videoSeconds: Number(video.duration),
    audioSeconds: Number(audio.duration), title, captions, stereoPeaksByFrame: peaks };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(JSON.stringify(measureMovie(process.argv[2]), null, 2));
}
