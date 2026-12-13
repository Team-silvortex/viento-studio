import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { FILM_RATES } from '../../engine/film-timeline.mjs';
import { createFilmPlayback, filmPlaybackFrame, playbackFrameAtTime } from '../../engine/film-playback.mjs';
import { createFilmTransport } from '../../web/modules/film-playback-transport.js';
import en from '../../web/i18n/en.js';
import ja from '../../web/i18n/ja.js';

const sample = async version => JSON.parse(await readFile(new URL(
  '../../docs/test-results/film-timeline/EP01-' + version + '-timeline.json', import.meta.url), 'utf8'));
const { cut, episode } = await sample('C002');
const plan = createFilmPlayback(cut, episode.cues);
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-10, actual + ' vs ' + expected);

test('locating the same frame in two saved versions follows their individual source ranges', async () => {
  const first = await sample('C001');
  const older = createFilmPlayback(first.cut, first.episode.cues);
  assert.equal(older.totalFrames,132);
  assert.equal(plan.totalFrames,68);
  assert.deepEqual([0,19,20,25,27,28,67].map(number => {
    const at = filmPlaybackFrame(plan,number);
    return [at.clipId,at.sourceFrame,at.audio.length];
  }), [['V002',4,0],['V002',23,0],['V001',0,1],['V001',5,1],['V001',7,1],['V003',24,0],['V003',63,0]]);
  const old = filmPlaybackFrame(older,25), edit = filmPlaybackFrame(plan,25);
  assert.notEqual(old.assetId,edit.assetId);
  near(old.audio[0].offsetSeconds,5/24);
  near(old.audio[0].remainingSeconds,.4-5/24);
  near(edit.audio[0].remainingSeconds,3/24);
  assert.equal(filmPlaybackFrame(older,28).audio.length,1);
  for (const n of [-1,.1,68,'0',NaN,Infinity]) assert.throws(() => filmPlaybackFrame(plan,n),{reason:'range'});
  assert.deepEqual(cut,(await sample('C002')).cut);
});

test('split and moved clips keep millisecond onset and source offset, even between display frames', () => {
  const cue = { ...episode.cues[0], shotId:'S01',startMs:173,endMs:1200 };
  const cues = [cue, { ...cue, id:'unrecorded',assetId:'' },{ ...cue,id:'second',startMs:140,endMs:300 }];
  const projection = createFilmPlayback(cut,cues);
  assert.equal(projection.audio.length,3);
  assert.equal(projection.audio[0].cueId,'second');
  near(projection.audio[0].offsetSeconds,4/24-.140);
  near(projection.audio[1].startSeconds,.173-4/24);
  assert.deepEqual(filmPlaybackFrame(projection,0).audio.map(item => item.cueId),['second']);
  assert.deepEqual(filmPlaybackFrame(projection,1).audio.map(item => item.cueId),['second','C01']);
  assert.equal(filmPlaybackFrame(projection,20).audio.length,0);
  const resumed = filmPlaybackFrame(projection,28).audio[0];
  near(resumed.offsetSeconds,1-.173);
  near(resumed.remainingSeconds,.2);
  assert.equal(filmPlaybackFrame(projection,33).audio.length,0);
});

test('frame boundaries round-trip at all offered rates with no long-run drift', () => {
  for (const rate of FILM_RATES) {
    const p = createFilmPlayback({ ...cut, rate, clips:[{...cut.clips[0],sourceIn:0,sourceOut:5000000}] },[]);
    for (const n of [0,1,7,31,999,100002,3999999,4999999]) {
      const at = filmPlaybackFrame(p,n);
      assert.equal(playbackFrameAtTime(p,at.timeSeconds),n);
      assert.equal(playbackFrameAtTime(p,at.timeSeconds-1e-8),Math.max(n-1,0));
    }
    assert.equal(playbackFrameAtTime(p,p.durationSeconds),p.totalFrames-1);
  }
  assert.throws(() => playbackFrameAtTime(plan,NaN));
});

function control(load = () => {}) {
  let position = 0, current = true, paused = 0, closed = 0, muted = false, last;
  const callbacks = new Map(), starts = [];
  let seq = 0;
  const audio = {
    start(time) { starts.push(time); position = time; return load(); },
    pause() { paused++; }, dispose() { closed++; }, now() { return position; }, mute(value) { muted = value; },
  };
  const transport = createFilmTransport({ plan, audio, current: () => current,
    request(fn) { callbacks.set(++seq, fn); return seq; }, cancel(handle) { callbacks.delete(handle); },
    onPosition(value) { last = value; } });
  return { transport, starts, callbacks, state: () => ({ ...last, muted, paused, closed }),
    tick(time) {
      position = time;
      const [key,fn] = callbacks.entries().next().value;
      callbacks.delete(key);
      fn();
    },
    loseOwner() { current = false; } };
}

test('playhead follows the audio clock despite dropped display frames. Pause freezes, playing seeks resume, end holds and replays', async () => {
  const h = control();
  const p = h.transport;
  p.followSource(6);
  await p.play();
  near(h.starts[0],6/24);
  h.tick(20/24);
  assert.equal(h.state().position.sourceFrame,0);
  const stale = [...h.callbacks.values()][0];
  p.pause();
  stale();
  assert.equal(h.state().status,'paused');
  assert.equal(h.callbacks.size,0);
  p.seek(25,false);
  p.seek(24,true);
  assert.equal(h.state().status,'paused');
  await p.play();
  near(h.starts[1],1);
  p.seek(27,false);
  p.seek(30,false);
  assert.equal(h.state().status,'seeking');
  await p.seek(28,true);
  assert.equal(h.state().status,'playing');
  assert.equal(h.state().position.clipId,'V003');
  near(h.starts[2],28/24);
  p.toggleMute();
  assert.equal(h.state().muted,true);
  h.tick(plan.durationSeconds+1);
  assert.equal(h.state().position.frame,67);
  assert.equal(h.state().status,'ended');
  assert.equal(h.callbacks.size,0);
  await p.play();
  assert.equal(h.starts.at(-1),0);
  h.loseOwner(); h.tick(.1);
  assert.equal(h.state().status,'paused');
  assert.equal(h.callbacks.size,0);
  p.dispose(); p.dispose();
  assert.equal(h.state().closed,1);
});

test('a superseded decode cannot restart a paused player or a closed version', async () => {
  const resolvers = [];
  const h = control(() => new Promise(resolve => resolvers.push(resolve)));
  const start = h.transport.play();
  h.transport.pause();
  resolvers.shift()(); await start;
  assert.equal(h.state().status,'paused');
  assert.equal(h.callbacks.size,0);
  const next = h.transport.play();
  h.transport.dispose();
  resolvers.shift()(); await next;
  assert.equal(h.callbacks.size,0);
  assert.equal(h.state().closed,1);
});

test('all playhead controls and device warnings have English and Japanese translations', async () => {
  const raw = await readFile(new URL('../../web/modules/app-film-playback.js', import.meta.url), 'utf8');
  for (const [, key] of raw.matchAll(/'([^'\n]*[\u4e00-\u9fff][^'\n]*)'/g)) {
    assert.ok(en[key], key); assert.ok(ja[key], key);
  }
});
