import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { createFilmPlaybackAudio } from '../../web/modules/film-playback-audio.js';
import { createFilmPlayback } from '../../engine/film-playback.mjs';

const id = n => '00000000-0000-4000-9000-' + String(n).padStart(12, '0');
const content = new Uint8Array([1, 2, 3, 4]);
const revision = 'sha256:' + createHash('sha256').update(content).digest('hex');
const asset = { id: id(1), revision, kind: 'audio' };
const cue = { assetId: id(1), startSeconds: 0, endSeconds: 3, offsetSeconds: 0 };
const decoded = { length: 192000, numberOfChannels: 2, duration: 4 };
const gate = () => {
  let resolve, reject;
  const promise = new Promise((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
};
async function until(condition) {
  for (let i = 0; i < 250; i++) {
    if (condition()) return;
    await sleep(4);
  }
  assert.fail('Playback event did not arrive.');
}

function fixture(t, config = {}) {
  const nodes = [], events = [], warnings = [], reads = [];
  const wall = { seconds: 10 };
  let hasMaster = false;
  const master = { gain: { value: 1 }, connect() {}, disconnect() { events.push('disconnect'); } };
  const device = {
    currentTime: 5, state: 'running', destination: {},
    resume() { events.push('resume'); return config.resume?.(); },
    close() { events.push('close'); device.state = 'closed'; },
    createGain() {
      if (!hasMaster) { hasMaster = true; return master; }
      const points = [];
      return {
        points,
        gain: {
          setValueAtTime(value, time) { points.push(['set', value, time]); },
          linearRampToValueAtTime(value, time) { points.push(['ramp', value, time]); },
        },
        connect(output) { this.output = output; },
        disconnect() { this.released = true; },
      };
    },
    decodeAudioData(bytes) {
      events.push('decode');
      assert.ok(bytes instanceof ArrayBuffer);
      return config.decode?.() || Promise.resolve(decoded);
    },
    createBufferSource() {
      const node = {
        connect(gain) { node.gain = gain; },
        start(...args) { node.startArgs = args; config.start?.(); },
        stop() { node.stopped = true; },
        disconnect() { node.released = true; },
      };
      nodes.push(node);
      return node;
    },
  };
  const player = createFilmPlaybackAudio({
    plan: config.plan || { durationSeconds: 30, audio: config.audio || [cue] },
    directory: { assets: config.assets || [asset] },
    onWarning: code => warnings.push(code), clock: () => wall.seconds,
    createContext: () => { hasMaster = false; events.push('open'); return config.context ? config.context() : device; },
    fetchMedia(url, options) {
      reads.push({ url, options });
      return config.fetch?.(url, options) || Promise.resolve(new Response(content));
    },
  });
  t.after(() => player.dispose());
  return { player, device, master, events, nodes, warnings, wall, reads };
}

test('scheduled cue spans retain trim offsets, join in progress and stop at the asset or cut end', async t => {
  const clip = { shotId: 's', assetId: '', assetRevision: '', sourceIn: 12 };
  const cut = { id: 'C001', parentId: '', planFingerprint: revision, rate: { numerator: 24, denominator: 1 },
    clips: [{ ...clip, id: 'V001', sourceOut: 60 }, { ...clip, id: 'V002', sourceIn: 60, sourceOut: 144 }] };
  const plan = createFilmPlayback(cut, [{ id: 'bell', kind: 'foley', assetId: id(1), shotId: 's', startMs: 250, endMs: 6000 }]);
  const h = fixture(t, { plan });
  assert.deepEqual(h.events, []);
  h.player.mute(true);
  const starting = h.player.start(0.5);
  assert.deepEqual(h.events, ['open', 'resume']);
  await starting;
  assert.equal(h.player.now(), 0.5);
  assert.equal(h.reads.length, 1);
  assert.equal(h.reads[0].url, '/asset-files/' + id(1));
  assert.equal(h.reads[0].options.cache, 'no-store');
  assert.equal(h.reads[0].options.redirect, 'error');
  assert.deepEqual(h.nodes.map(n => n.startArgs), [[5, 0.75, 1.5], [6.5, 2.25, 1.75]]);
  assert.ok(h.nodes.every(n => n.gain === h.master));
  assert.equal(h.master.gain.value, 0);
  h.player.mute(false);
  assert.equal(h.master.gain.value, 1);
  h.device.currentTime = 6.25;
  assert.equal(h.player.now(), 1.75);
  h.player.pause();
  assert.ok(h.nodes.every(n => n.stopped && n.released && !n.onended));
  h.device.currentTime = 10;
  assert.equal(h.player.now(), 1.75);
  await h.player.start(1.75);
  assert.equal(h.reads.length, 1);
  assert.equal(h.events.filter(event => event === 'decode').length, 1);
  assert.deepEqual(h.nodes[2].startArgs, [10, 2, 0.25]);
  h.nodes[2].onended();
  assert.ok(h.nodes[2].released);
  h.player.dispose();
  h.player.dispose();
  await h.player.start(0);
  assert.ok(h.nodes.every(n => n.released));
  assert.deepEqual(h.events.slice(-2), ['disconnect', 'close']);
  assert.equal(h.events.filter(event => event === 'close').length, 1);
  assert.deepEqual(h.warnings, []);
});

const mixed = (overrides = {}) => ({ ...cue, cueDurationSeconds: 4, offsetSeconds: 0.25, endSeconds: 3.5,
  mix: { gainPercent: 50, muted: false, fadeInMs: 1000, fadeOutMs: 1000, ...overrides } });

test('saved mute and zero gain skip decoding and voice limits without silencing another cue', async t => {
  const silent = [mixed({ muted: true }), mixed({ gainPercent: 0 })];
  const h = fixture(t, { audio: silent });
  await h.player.start();
  h.player.mute(false);
  h.wall.seconds += 1.5;
  assert.equal(h.player.now(), 1.5);
  assert.deepEqual(h.events, []);
  assert.deepEqual(h.reads, []);
  const overlap = fixture(t, { audio: [
    ...Array.from({ length: 80 }, (_, i) => ({ ...silent[i % 2], assetId: id(2) })), cue,
  ], assets: [asset, { ...asset, id: id(2) }] });
  await overlap.player.start();
  assert.deepEqual(overlap.reads.map(row => row.url), ['/asset-files/' + id(1)]);
  assert.equal(overlap.events.filter(event => event === 'decode').length, 1);
  assert.deepEqual(overlap.nodes.map(node => node.startArgs), [[5, 0, 3]]);
  assert.deepEqual(overlap.warnings, []);
});

test('overlapping sources schedule independent trimmed envelopes and resume inside the original fade', async t => {
  const h = fixture(t, { audio: [
    mixed(), { ...mixed({ gainPercent: 75, fadeInMs: 0, fadeOutMs: 0 }), startSeconds: 1, endSeconds: 2 },
  ] });
  await h.player.start(0.25);
  assert.deepEqual(h.nodes.map(node => node.startArgs), [[5, 0.5, 3.25], [5.75, 0.25, 1]]);
  const [first, second] = h.nodes;
  assert.equal(first.buffer, second.buffer);
  assert.notEqual(first.gain, second.gain);
  for (const node of h.nodes) assert.equal(node.gain.output, h.master);
  assert.deepEqual(first.gain.points, [
    ['set', 0.25, 5], ['ramp', 0.5, 5.5], ['ramp', 0.5, 7.5], ['ramp', 0.125, 8.25],
  ]);
  assert.deepEqual(second.gain.points[0], ['set', 0.75, 5.75]);
  h.player.mute(true);
  assert.equal(h.master.gain.value, 0);
  h.player.mute(false);
  assert.equal(h.master.gain.value, 1);
  assert.equal(first.gain.points.length, 4);
  second.onended();
  assert.ok(second.released && second.gain.released);
  assert.ok(!first.released && !first.gain.released);
  h.device.currentTime = 7.75;
  h.player.pause();
  assert.ok(first.released && first.gain.released);
  assert.equal(h.player.now(), 3);
  h.device.currentTime = 10;
  await h.player.start(h.player.now());
  const resumed = h.nodes[2];
  assert.deepEqual(resumed.startArgs, [10, 3.25, 0.5]);
  assert.deepEqual(resumed.gain.points, [['set', 0.375, 10], ['ramp', 0.125, 10.5]]);
  h.player.dispose();
  assert.ok(resumed.released && resumed.gain.released);
  assert.deepEqual(h.warnings, []);
});

test('late media joins at its current gain and cuts the envelope short at the decoded buffer end', async t => {
  const pending = gate();
  const h = fixture(t, { audio: [{ ...mixed({ gainPercent: 75 }), startSeconds: 1, endSeconds: 4 }],
    decode: () => pending.promise });
  await h.player.start();
  await until(() => h.events.includes('decode'));
  h.device.currentTime = 6.5;
  pending.resolve({ ...decoded, duration: 3.125 });
  await until(() => h.nodes.length);
  assert.deepEqual(h.nodes[0].startArgs, [6.5, 0.75, 2.375]);
  assert.deepEqual(h.nodes[0].gain.points, [
    ['set', 0.5625, 6.5], ['ramp', 0.75, 6.75], ['ramp', 0.75, 8.75], ['ramp', 0.65625, 8.875],
  ]);
  assert.deepEqual(h.warnings, []);
});

test('a picture split carries the cue gain into the next source without restarting its fade', async t => {
  const clip = { shotId: 's', assetId: '', assetRevision: '' };
  const cut = { id: 'C001', parentId: '', planFingerprint: revision, rate: { numerator: 24, denominator: 1 },
    clips: [{ ...clip, id: 'V001', sourceIn: 0, sourceOut: 12 }, { ...clip, id: 'V002', sourceIn: 12, sourceOut: 48 }],
    mix: [{ cueId: 'bell', gainPercent: 150, muted: false, fadeInMs: 1000, fadeOutMs: 500 }] };
  const plan = createFilmPlayback(cut, [{ id: 'bell', kind: 'foley', assetId: id(1), shotId: 's', startMs: 0, endMs: 2000 }]);
  const h = fixture(t, { plan });
  await h.player.start();
  const [left, right] = h.nodes;
  assert.deepEqual(left.gain.points, [['set', 0, 5], ['ramp', 0.75, 5.5]]);
  assert.deepEqual(right.gain.points, [
    ['set', 0.75, 5.5], ['ramp', 1.5, 6], ['ramp', 1.5, 6.5], ['ramp', 0, 7],
  ]);
  assert.deepEqual(h.warnings, []);
});

test('a failed start releases the automation node and reports the audio error once', async t => {
  const h = fixture(t, { audio: [mixed(), mixed()], start() { throw new Error('Unavailable'); } });
  await h.player.start();
  assert.equal(h.nodes.length, 2);
  assert.ok(h.nodes.every(node => node.released && node.gain.released && !node.onended));
  assert.deepEqual(h.warnings, ['audio']);
});

test('an empty, finished or unavailable audio track leaves a monotonic picture clock', async t => {
  const silent = fixture(t, { audio: [] });
  await silent.player.start(2);
  silent.wall.seconds += 1.5;
  assert.equal(silent.player.now(), 3.5);
  silent.wall.seconds -= 1;
  assert.equal(silent.player.now(), 3.5);
  silent.wall.seconds = 100;
  assert.equal(silent.player.now(), 30);
  assert.deepEqual(silent.events, []);
  const done = fixture(t);
  await done.player.start(8);
  assert.deepEqual(done.events, []);
  assert.equal(done.player.now(), 8);
  for (const config of [{ context() { throw Error('No Web Audio'); } }, { resume: async () => { throw Error('No device'); } }]) {
    const h = fixture(t, config);
    await h.player.start(1);
    h.wall.seconds += 2;
    assert.equal(h.player.now(), 3);
    assert.deepEqual(h.warnings, ['audio']);
    assert.equal(h.nodes.length, 0);
  }
});

test('device interruption stops active sound and switches clocks without a jump', async t => {
  const h = fixture(t);
  await h.player.start(1);
  h.device.currentTime += 1;
  assert.equal(h.player.now(), 2);
  h.device.currentTime -= 0.125;
  assert.equal(h.player.now(), 2);
  h.device.state = 'suspended';
  assert.equal(h.player.now(), 2);
  assert.ok(h.nodes[0].stopped);
  h.wall.seconds += 2;
  assert.equal(h.player.now(), 4);
  assert.deepEqual(h.warnings, ['audio']);
});

test('stopping during unlock or fetch settles immediately and cannot revive a stale source', async t => {
  const unlock = gate();
  const held = fixture(t, { resume: () => unlock.promise });
  const start = held.player.start(0);
  held.player.pause(); await start;
  unlock.reject(Error('late'));
  const transfer = gate();
  const h = fixture(t, { fetch: () => transfer.promise });
  const loading = h.player.start(0);
  await until(() => h.reads.length);
  h.player.pause();
  assert.equal(h.reads[0].options.signal.aborted, true);
  await loading;
  transfer.resolve(new Response(content));
  await sleep(5);
  for (const session of [held, h]) {
    assert.equal(session.nodes.length, 0);
    assert.ok(!session.events.includes('decode'));
    assert.deepEqual(session.warnings, []);
  }
});

test('a replacement request waits for the old decoder, discards its output and starts only the latest source', async t => {
  const pending = gate();
  let calls = 0;
  const h = fixture(t, { decode: () => ++calls === 1 ? pending.promise : Promise.resolve(decoded) });
  const old = h.player.start();
  await until(() => calls === 1);
  const replacement = h.player.start(0.5);
  await old;
  await until(() => h.reads.length === 2);
  assert.equal(calls, 1);
  pending.resolve(decoded);
  await replacement;
  await until(() => h.nodes.length);
  assert.equal(calls, 2);
  assert.deepEqual(h.nodes.map(n => n.startArgs), [[5, 0.5, 2.5]]);
  assert.deepEqual(h.warnings, []);
});

test('a late cue joins at its current offset and a distant cue is loaded only inside the preview window', async t => {
  const transfer = gate();
  const h = fixture(t, { fetch: () => transfer.promise, audio: [
    { ...cue, startSeconds: 2.05, offsetSeconds: 0.25 }, { ...cue, startSeconds: 25, endSeconds: 27 },
  ] });
  await h.player.start(0);
  assert.equal(h.reads.length, 0);
  h.device.currentTime = 5.5;
  await until(() => h.reads.length);
  h.device.currentTime = 7.5;
  transfer.resolve(new Response(content));
  await until(() => h.nodes.length);
  const [when, offset, length] = h.nodes[0].startArgs;
  assert.equal(when, 7.5);
  assert.ok(Math.abs(offset - 0.7) < 1e-8);
  assert.equal(length, 0.5);
  assert.equal(h.nodes.length, 1);
  h.player.pause();
});

test('only registered audio bytes with the expected SHA-256 enter the decoder', async t => {
  for (const config of [
    { assets: [] }, { assets: [{ ...asset, kind: 'video' }] },
    { fetch: async () => new Response(content, { status: 206 }) },
    { fetch: async () => new Response(new Uint8Array([1, 2, 3, 5])) },
  ]) {
    const h = fixture(t, config);
    await h.player.start();
    assert.deepEqual(h.warnings, ['asset']);
    assert.ok(!h.events.includes('decode'));
    assert.equal(h.nodes.length, 0);
    if (config.assets) assert.equal(h.reads.length, 0);
  }
  const h = fixture(t, { decode: async () => { throw new Error('Unsupported codec'); } });
  await h.player.start();
  assert.deepEqual(h.warnings, ['audio']);
  h.device.currentTime += 1;
  assert.equal(h.player.now(), 1);
});

test('bounded preview rejects oversized transfers, decoded buffers and excess voices', async t => {
  for (const config of [
    { fetch: async () => new Response(content, { headers: { 'content-length': String(13 * 1024 * 1024) } }) },
    { decode: async () => ({ ...decoded, length: 10000000 }) },
  ]) {
    const h = fixture(t, config);
    await h.player.start();
    assert.deepEqual(h.warnings, ['limit']);
    assert.equal(h.nodes.length, 0);
  }
  const h = fixture(t, { audio: Array.from({ length: 70 }, () => cue) });
  await h.player.start();
  assert.equal(h.nodes.length, 64);
  assert.equal(h.reads.length, 1);
  assert.deepEqual(h.warnings, ['limit']);
  h.player.pause();
  assert.ok(h.nodes.every(n => n.stopped && n.released));
});

test('independent audio spans schedule once across picture boundaries, even from inside a trimmed fade', async t => {
  const clip = { shotId:'test', sourceIn:0, sourceOut:5, assetId:'', assetRevision:'' };
  const cut = { id:'C001', parentId:'', planFingerprint:revision, rate:{numerator:25,denominator:1},
    clips:['V001','V002','V003'].map(id => ({...clip,id})),
    audioTracks:[{kind:'music', muted:false, clips:[{id:'A001', assetId:asset.id, assetRevision:revision,
      startFrame:1, sourceIn:25, sourceOut:37, gainPercent:50, muted:false, fadeInMs:160, fadeOutMs:80}]}] };
  const { player, nodes, warnings, reads, device } = fixture(t,{plan:createFilmPlayback(cut,[])});
  await player.start(0);
  assert.equal(nodes.length,1);
  const near = (a,b) => assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
  near(nodes[0].startArgs[1],1);
  near(nodes[0].startArgs[2],12/25);
  near(nodes[0].gain.points[0][1],0);
  near(nodes[0].gain.points[1][1],.5);
  near(nodes[0].gain.points[1][2],device.currentTime+.2);
  device.currentTime += .12;
  player.pause();
  assert.equal(nodes[0].gain.released,true);
  await player.start(.12);
  assert.equal(nodes.length,2);
  near(nodes[1].startArgs[1],1.08);
  near(nodes[1].gain.points[0][1],.25);
  assert.equal(reads.length,1);
  assert.deepEqual(warnings,[]);
  cut.audioTracks[0].muted=true;
  const muted = fixture(t,{plan:createFilmPlayback(cut,[])});
  await muted.player.start(0);
  assert.equal(muted.reads.length,0);
  assert.equal(muted.nodes.length,0);
});

test('independent clips outside the recording warn once, without scheduling invalid ranges', async t => {
  const audio = [{...cue,audioClipId:'A001',offsetSeconds:3.75},{...cue,audioClipId:'A002',offsetSeconds:10}];
  const {player,nodes,warnings}=fixture(t,{audio});
  await player.start(0);
  assert.deepEqual(warnings,['shortAudio']);
  assert.equal(nodes.length,1);
  assert.equal(nodes[0].startArgs[2],.25);
});
