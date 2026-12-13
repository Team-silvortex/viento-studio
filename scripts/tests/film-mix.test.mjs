import test from 'node:test';
import assert from 'node:assert/strict';
import { newFilmEpisode, newFilmShot, newFilmCue, readFilmEpisode, serializeFilmEpisode } from '../../engine/film-episode.mjs';
import { prepareFilmHandoff, prepareFilmTimeline, addFilmReview, currentFilmReview } from '../../engine/film-handoff.mjs';
import { createFilmCut, editFilmCut, inspectFilmCut, nextFilmCut } from '../../engine/film-timeline.mjs';
import { createFilmPlayback, filmPlaybackFrame } from '../../engine/film-playback.mjs';
import { editFilmMix, getFilmMix, filmGainAt, filmGainPoints } from '../../engine/film-mix.mjs';

const revision = 'sha256:' + '3'.repeat(64);
const directory = { documents: [{ id: 'scene', type: 'scene', revision }], assets: [
  { id: 'voice', kind: 'audio', revision }, { id: 'movie', kind: 'video', path: 'review.mp4', revision },
] };
const cues = ['A','B'].map(id => ({ ...newFilmCue(id), assetId: 'voice', shotId: 'shot',
  startMs: 100, endMs: 500, fade: 'Director notes' }));
const episode = { ...newFilmEpisode(), title: 'Test', shots: [{ ...newFilmShot('shot'),
  sceneId: 'scene', action: 'Wait', result: 'Done' }], cues };
const plan = await prepareFilmHandoff(JSON.stringify(episode), directory);
const cut = createFilmCut(plan, directory, { numerator: 25, denominator: 1 });
const row = { cueId: 'B', gainPercent: 150, muted: false, fadeInMs: 100, fadeOutMs: 200 };
const mixed = editFilmMix(cut, cues, row);
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-10, a + ' != ' + b);

test('cue-level changes remain sparse, ordered and independent even with the same recording', () => {
  const second = editFilmMix(mixed, cues, { ...row, cueId: 'A', muted: true });
  assert.deepEqual(second.mix.map(m => m.cueId), ['A','B']);
  assert.deepEqual(mixed.mix, [row]);
  assert.equal(Object.hasOwn(cut, 'mix'), false);
  const old = getFilmMix(cut, 'B');
  assert.deepEqual(editFilmMix(mixed, cues, old), cut);
  const next = nextFilmCut(second, cut);
  next.mix[0].muted = false;
  assert.equal(second.mix[0].muted, true);
  const { audio } = filmPlaybackFrame(createFilmPlayback(second, cues), 6);
  assert.deepEqual(audio.map(item => item.gain), [0, 1.5]);
  assert.equal(cues[1].fade, 'Director notes');
});

test('mixed versions preserve old source tokens, review identity and the plan export', async () => {
  const first = await prepareFilmTimeline(plan, cut, directory);
  assert.equal(first.schemaVersion, 1);
  assert.ok(!Object.hasOwn(first, 'mixing'));
  const input = { decision: 'candidate', assetId: 'movie', silent: '', sound: '', url: '', fingerprint: first.fingerprint };
  const saved = { ...episode, cuts: [cut] };
  saved.reviews = [await addFilmReview(JSON.stringify(saved), directory, input)];
  const raw = '\uFEFF' + JSON.stringify(saved, null, 2).replaceAll('\n','\r\n').replace('C001','C\\u003001') + '\r\n';
  const next = nextFilmCut(mixed, cut);
  const changed = serializeFilmEpisode(raw, { ...saved, cuts: [cut, next] });
  const reopened = readFilmEpisode(changed);
  assert.ok(changed.includes('C\\u003001'));
  assert.ok(changed.startsWith(raw.slice(0, raw.lastIndexOf(']')).trimEnd()));
  assert.deepEqual(reopened.cuts[0], cut);
  assert.deepEqual(reopened.cuts[1], next);
  assert.deepEqual(await prepareFilmHandoff(changed, directory), plan);
  const exported = await prepareFilmTimeline(plan, reopened.cuts[1], directory);
  assert.equal(exported.schemaVersion, 2);
  assert.deepEqual(exported.cut.mix, [row]);
  assert.equal(exported.mixing.curve, 'linear-amplitude');
  assert.deepEqual(exported.cueProjection, first.cueProjection);
  assert.equal((await prepareFilmTimeline(plan, reopened.cuts[0], directory)).fingerprint, first.fingerprint);
  const gainChange = editFilmMix(next, cues, { ...row, gainPercent: 149 });
  assert.notEqual((await prepareFilmTimeline(plan, gainChange, directory)).fingerprint, exported.fingerprint);
  assert.equal(currentFilmReview(reopened, exported, directory), null);
  await assert.rejects(addFilmReview(changed, directory, input), { reason: 'version' });
  assert.throws(() => serializeFilmEpisode(changed, { ...reopened, cuts: [cut, gainChange] }), { reason: 'parent' });
});

test('overlapping fade limits, invalid scalar types, duplicate keys and unrecorded cues fail closed', () => {
  for (const delta of [{ gainPercent: -1 }, { gainPercent: 201 }, { gainPercent: 1.5 }, { gainPercent: '100' },
    { muted: 1 }, { fadeOutMs: -10 }, { fadeInMs: 0.2 }, { fadeInMs: 201 }, { cueId: 'missing' }, { extra: 0 }]) {
    assert.throws(() => editFilmMix(cut, cues, { ...row, ...delta }), { reason: 'mix' });
  }
  for (const mix of [null, [], [row,row], [{ ...row, muted: 1 }], [{ ...row, gainPercent: 210 }], [{ ...row, extra: 1 }]]) {
    assert.throws(() => readFilmEpisode(JSON.stringify({ ...episode, cuts: [{ ...cut, mix }] })), { reason: 'mix' });
  }
  assert.throws(() => editFilmMix(cut, [{ ...cues[1], assetId: '' }], row), { reason: 'mix' });
  assert.throws(() => editFilmMix(cut, [...cues, cues[1]], row), { reason: 'mix' });
});

test('stale history stays readable while current invalid cue references block preview and export', async () => {
  const content = JSON.stringify({ ...episode, cuts: [mixed], cues: [cues[0]] });
  const updated = await prepareFilmHandoff(content, directory);
  assert.deepEqual(readFilmEpisode(content).cuts, [mixed]);
  assert.deepEqual(inspectFilmCut(mixed, updated, directory), [{ code: 'stale', path: '/planFingerprint' }]);
  for (const settings of [{ ...row, cueId: 'missing' }, { ...row, fadeInMs: 201 }]) {
    const invalid = { ...cut, mix: [settings] };
    assert.deepEqual(inspectFilmCut(invalid, plan, directory), [{ code: 'mix', path: '/mix/0' }]);
    assert.throws(() => createFilmPlayback(invalid, cues), { reason:'mix' });
    await assert.rejects(prepareFilmTimeline(plan, invalid, directory), { reason: 'cut' });
  }
});

test('linear amplitude is sampled on the original cue clock after a split, move and trim', () => {
  const split = editFilmCut(mixed, { type:'split', clipId:'V001', at: 8 }, directory);
  const moved = editFilmCut(split, { type:'move', clipId:'V002', direction:'up' }, directory);
  const trimmed = editFilmCut(moved, { type:'trim', clipId:'V002', sourceIn: 10, sourceOut: 14 }, directory);
  const playback = createFilmPlayback(trimmed, cues);
  const at = frame => filmPlaybackFrame(playback, frame).audio.find(item => item.cueId === 'B');
  close(at(0).offsetSeconds, .30);
  close(at(0).gain, .75);
  close(at(2).gain, .15);
  assert.equal(at(3), undefined);
  close(at(7).gain, .30);
  close(at(8).gain, 0.9);
});

test('touching fades have a single peak and a seek inside a ramp never jumps to full volume', () => {
  const span = { mix: { ...row, fadeOutMs: 300 }, cueDurationSeconds: .4 };
  const points = filmGainPoints(span, 0, .4);
  assert.deepEqual(points.map(p => p.time), [0, .1, .4]);
  close(points[1].gain, 1.5);
  assert.equal(points[2].gain, 0);
  close(filmGainAt(span, .05), .75);
  const partial = filmGainPoints(span, .15, .10);
  assert.equal(partial.length, 2);
  close(partial[0].gain, 1.25);
  close(partial[1].gain, .75);
});
