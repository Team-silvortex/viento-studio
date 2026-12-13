import test from 'node:test';
import assert from 'node:assert/strict';
import { newFilmEpisode, newFilmShot, newFilmCue, readFilmEpisode, serializeFilmEpisode } from '../../engine/film-episode.mjs';
import { createFilmCut, editFilmCut, nextFilmCut, inspectFilmCut, filmCutTimeline, projectFilmCues,
  validateFilmCuts, FILM_RATES } from '../../engine/film-timeline.mjs';
import { prepareFilmHandoff, prepareFilmTimeline, currentFilmReview, addFilmReview } from '../../engine/film-handoff.mjs';
import { collectDocumentMediaDependencies } from '../../engine/document-media-dependencies.mjs';

const rate = { numerator: 24, denominator: 1 };
const rev = c => 'sha256:' + c.repeat(64);
const still = 'aaaa1111-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
const other = 'bbbb2222-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
async function setup(durations = [1000, 1000, 1000], fps = rate) {
  const directory = {
    documents: [{ id: 'station', type: 'scene', name: 'Station', revision: rev('0') }],
    assets: [still, other, 'voice', 'review'].map((id, i) => ({ id, kind: ['image','video','audio','video'][i],
      name: id, path: id + ['.png','.mov','.wav','.mp4'][i], revision: rev(String(i + 1)) })),
  };
  const episode = { ...newFilmEpisode(), title: 'Departure', budgetMs: 86400000,
    shots: durations.map((durationMs, i) => ({ ...newFilmShot('S' + i), sceneId: 'station', durationMs,
      assetId: i === 1 ? still : '', action: 'Move', result: 'Moved' })) };
  const source = '\uFEFF' + JSON.stringify(episode, null, 2).replaceAll('\n', '\r\n').replace('Departure', 'Depar\\u0074ure') + '\r\n';
  const plan = await prepareFilmHandoff(source, directory);
  const cut = createFilmCut(plan, directory, fps);
  return { directory, episode, source, plan, cut };
}
const edit = (cut, type, fields, directory) => editFilmCut(cut, { type, clipId: 'V002', ...fields }, directory);
test('sample cumulative rational boundaries without per-shot drift and keep every positive shot', async () => {
  for (const fps of FILM_RATES) {
    const { cut } = await setup(Array(210).fill(137), fps);
    const { totalFrames, clips } = filmCutTimeline(cut);
    assert.equal(totalFrames, Math.round(210 * 137 * fps.numerator / (1000 * fps.denominator)));
    clips.forEach((clip, i) => {
      assert.equal(clip.startFrame, i ? clips[i-1].endFrame : 0);
      assert.equal(clip.endFrame - clip.startFrame, clip.durationFrames);
    });
  }
  const { cut } = await setup([1,1,998]);
  assert.deepEqual(filmCutTimeline(cut).clips.map(c => c.durationFrames), [1,1,22]);
  assert.equal(cut.clips[0].assetId, '');
  assert.equal(cut.clips[1].assetRevision, rev('1'));
});

test('trim, split, move and replacement preserve the plan and unaffected clips including prior media revisions', async () => {
  const { plan, cut, directory } = await setup();
  const frozen = structuredClone({ plan, cut });
  const trimmed = edit(cut, 'trim', { sourceIn: 4, sourceOut: 21 });
  const split = edit(trimmed, 'split', { at: 13 });
  const right = split.clips[2];
  assert.deepEqual(right, { ...trimmed.clips[1], id: 'V004', sourceIn: 13 });
  assert.equal(filmCutTimeline(trimmed).totalFrames, filmCutTimeline(split).totalFrames);
  const moved = edit(split, 'move', { direction: 'up' });
  assert.deepEqual(moved.clips.map(c => c.id), ['V002','V001','V004','V003']);
  const newer = nextFilmCut(edit(cut, 'replace', { assetId: other }, directory), cut);
  assert.equal(newer.id, 'C002');
  assert.equal(newer.parentId, 'C001');
  assert.deepEqual(newer.clips, cut.clips.map((c,i) => i === 1 ? { ...c, assetId: other, assetRevision: rev('2') } : c));
  assert.deepEqual({ plan, cut }, frozen);
  const again = createFilmCut(plan, directory, FILM_RATES[2], newer);
  assert.equal(again.parentId, 'C002');
  assert.equal(again.rate.numerator, 30);
  assert.equal(again.clips[1].assetId, still);
  validateFilmCuts([cut, newer, again]);
});

test('cue projection intersects both halves and follows a moved fragment, reporting omitted cues', async () => {
  const { cut } = await setup();
  const trimmed = edit(cut, 'trim', { sourceIn: 4, sourceOut: 21 });
  const moved = edit(edit(trimmed, 'split', { at: 13 }), 'move', { direction: 'up' });
  const cues = [{ ...newFilmCue('short'), shotId: 'S1', startMs: 5, endMs: 140 },
    { ...newFilmCue('cross'), shotId: 'S1', startMs: 500, endMs: 750 }];
  assert.deepEqual(projectFilmCues(moved, cues), { omittedCueIds: ['short'], spans: [
    { cueId: 'cross', clipId: 'V002', startFrame: 8, endFrame: 9 },
    { cueId: 'cross', clipId: 'V004', startFrame: 33, endFrame: 38 },
  ] });
  assert.equal(cues[1].endMs, 750);
});

test('malformed rates, bounds, duplicate IDs, invalid positions and broken parent chains fail explicitly', async () => {
  const { plan, directory, cut, episode } = await setup();
  for (const numerator of [0, -1, 29.97, '24', 1000]) {
    assert.throws(() => createFilmCut(plan, directory, { numerator, denominator: 1 }), { reason: 'rate' });
  }
  for (const [sourceIn, sourceOut] of [[0,0],[4,2],[-1,1],[0,0.5],[0,Number.MAX_SAFE_INTEGER]]) {
    assert.throws(() => edit(cut,'trim',{ sourceIn, sourceOut }), { reason: 'range' });
  }
  for (const at of [0,24,1.5]) assert.throws(() => edit(cut,'split',{ at }), { reason: 'split' });
  assert.throws(() => edit(cut, 'move', { clipId: 'V001', direction: 'up' }), { reason: 'move' });
  assert.throws(() => edit(cut, 'move', { clipId: 'missing', direction: 'up' }), { reason: 'clip' });
  for (const assetId of ['missing','voice']) assert.throws(() => edit(cut, 'replace', { assetId }, directory), { reason: 'asset' });
  for (const bad of [{ ...cut, parentId: 'C001' }, { ...cut, unused: true }, { ...cut, clips: [] },
    { ...cut, clips: [cut.clips[0],cut.clips[0]] },{ ...cut, clips: [{ ...cut.clips[1], assetRevision: '' }] }]) {
    assert.throws(() => readFilmEpisode(JSON.stringify({ ...episode, cuts: [bad] })), { errorCode: 'film_episode_invalid' });
  }
});

test('old sources gain one optional cut at a time without changing any prior token or the plan fingerprint', async () => {
  const { episode, source, plan, directory, cut } = await setup();
  assert.equal(serializeFilmEpisode(source, episode), source);
  const first = serializeFilmEpisode(source, { ...episode, cuts: [cut] });
  assert.ok(first.startsWith(source.slice(0, source.lastIndexOf('\r\n}'))));
  assert.ok(!first.replaceAll('\r\n','').includes('\n'));
  const next = nextFilmCut(edit(cut,'replace',{ assetId: other },directory),cut);
  const second = serializeFilmEpisode(first, { ...episode, cuts: [cut, next] });
  assert.ok(second.startsWith(first.slice(0, first.lastIndexOf('\r\n  ]'))));
  assert.deepEqual(await prepareFilmHandoff(second,directory),plan);
  assert.throws(() => serializeFilmEpisode(first,{ ...episode, cuts: [next] }), { reason:'parent' });
  assert.deepEqual(readFilmEpisode(second), { ...episode, cuts: [cut, next] });
  const empty = JSON.stringify({ ...episode,cuts:[] });
  assert.deepEqual(readFilmEpisode(serializeFilmEpisode(empty,{ ...episode,cuts:[cut] })).cuts,[cut]);
});

test('each edit has its own handoff and review identity with new media. A replaced source or scene blocks stale review', async () => {
  const { episode, plan, directory, cut } = await setup();
  const first = await prepareFilmTimeline(plan, cut, directory);
  const content = JSON.stringify({ ...episode, cuts:[cut] });
  const input = { decision:'candidate', assetId:'review', silent:'', sound:'', url:'', fingerprint:first.fingerprint };
  const receipt = await addFilmReview(content,directory,input);
  const saved = { ...episode, cuts:[cut], reviews:[receipt] };
  assert.equal(currentFilmReview(saved,first,directory),receipt);
  const newer = nextFilmCut(edit(cut,'replace',{ assetId:other },directory),cut);
  saved.cuts.push(newer);
  assert.equal(currentFilmReview(saved,first,directory),null);
  const timeline = await prepareFilmTimeline(plan,newer,directory);
  assert.equal(timeline.timing.totalFrames,72);
  assert.equal(timeline.references.find(r => r.id === other).revision,rev('2'));
  assert.notEqual(first.fingerprint,timeline.fingerprint);
  assert.equal(currentFilmReview(saved,timeline,directory),null);
  await assert.rejects(addFilmReview(JSON.stringify(saved),directory,input), { reason:'version' });
  directory.assets[1].revision = rev('5');
  assert.deepEqual(inspectFilmCut(newer,plan,directory),[{code:'asset',path:'/clips/1/assetId'}]);
  await assert.rejects(prepareFilmTimeline(plan,newer,directory),{reason:'cut'});
  directory.documents[0].revision = rev('7');
  const replanned = await prepareFilmHandoff(content,directory);
  assert.equal(inspectFilmCut(cut,replanned,directory)[0].code,'stale');
  await assert.rejects(addFilmReview(content,directory,input),{ reason:'cut' });
});

test('document sharing discovers media retained only by an earlier cut', async () => {
  const { episode, cut, directory } = await setup();
  const changed = nextFilmCut(edit(cut,'replace',{assetId:other},directory),cut);
  const data = { ...episode,cuts:[cut,changed,nextFilmCut(cut,changed)] };
  const media = collectDocumentMediaDependencies([{type:'json',value:data}], 'ep.json',JSON.stringify(data));
  assert.ok(media.urls.some(url => url.includes(other)));
  assert.equal(media.urls.filter(url => url.includes(still)).length,1);
});
