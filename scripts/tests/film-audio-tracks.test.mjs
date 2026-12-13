import test from 'node:test';
import assert from 'node:assert/strict';
import { newFilmEpisode, newFilmShot, newFilmCue, readFilmEpisode, serializeFilmEpisode } from '../../engine/film-episode.mjs';
import { prepareFilmHandoff, prepareFilmTimeline, currentFilmReview, addFilmReview } from '../../engine/film-handoff.mjs';
import { createFilmCut, editFilmCut, inspectFilmCut, nextFilmCut, FILM_RATES } from '../../engine/film-timeline.mjs';
import { createFilmPlayback, filmPlaybackFrame } from '../../engine/film-playback.mjs';
import { filmGainPoints } from '../../engine/film-mix.mjs';
import { editFilmAudio, filmAudioClips, projectFilmAudio } from '../../engine/film-audio-tracks.mjs';
import { collectDocumentMediaDependencies } from '../../engine/document-media-dependencies.mjs';

const rev = c => 'sha256:' + c.repeat(64);
const voice = '00000000-1234-4567-8123-123456789abc', music = '99999999-1234-4567-8123-123456789abc';
const directory = {
  documents: [{ id:'location', type:'scene', revision:rev('a') }],
  assets: [{ id:voice, kind:'audio', revision:rev('1') }, { id:music, kind:'audio', revision:rev('2') },
    { id:'review', kind:'video', path:'review.mp4', revision:rev('3') }],
};
const ep = { ...newFilmEpisode(), title:'Station',
  shots: ['X','Y','Z'].map(id => ({ ...newFilmShot(id), durationMs:1000, action:'Look', result:'Found', sceneId:'location' })),
  cues: [{ ...newFilmCue('station'), kind:'ambient', shotId:'Y', assetId:voice }] };
const plan = await prepareFilmHandoff(JSON.stringify(ep),directory);
const original = createFilmCut(plan,directory,{numerator:25,denominator:1});
const command = { type:'put', id:'', kind:'music', assetId:music, startFrame:20, sourceIn:100, sourceOut:140,
  gainPercent:50, muted:false, fadeInMs:400, fadeOutMs:800 };
const add = (cut, changes = {}) => editFilmAudio(cut, { ...command,...changes }, directory,ep);
const cut = add(original);
const play = cut => createFilmPlayback(cut,ep.cues);
const close = (a,b) => assert.ok(Math.abs(a-b) < 1e-9, a + ' vs ' + b);
const voiceAt = (p,frame,id = 'A001') => filmPlaybackFrame(p,frame).audio.find(a => a.audioClipId === id);

test('one trimmed recording crosses two picture edits, with independent offsets and fades', () => {
  const p = play(cut);
  assert.equal(p.independent.length,1);
  assert.equal(p.audio.length,2);
  assert.equal(p.audio[0].audioClipId,'A001');
  assert.equal(voiceAt(p,19),undefined);
  assert.equal(voiceAt(p,20).offsetSeconds,4);
  close(voiceAt(p,20).gain,0);
  close(voiceAt(p,25).gain,.25);
  close(voiceAt(p,30).gain,.5);
  close(voiceAt(p,50).offsetSeconds,5.2);
  close(voiceAt(p,50).gain,.25);
  close(voiceAt(p,59).remainingSeconds,1/25);
  assert.equal(voiceAt(p,60),undefined);
  const points = filmGainPoints(p.independent[0],4.2,1.4);
  for (const [i,value] of [.25,.5,.5,0].entries()) close(points[i].gain,value);
  const split = editFilmCut(cut,{type:'split',clipId:'V002',at:10},directory);
  const moved = editFilmCut(split,{type:'move',clipId:'V001',direction:'down'},directory);
  assert.notEqual(filmPlaybackFrame(play(moved),25).shotId,filmPlaybackFrame(p,25).shotId);
  assert.deepEqual(play(moved).independent,p.independent);
  assert.deepEqual(voiceAt(play(moved),25),voiceAt(p,25));
});

test('overlapping clips share recording identities but not gains, lane mutes or schedule entries', () => {
  let both = add(cut,{startFrame:24,gainPercent:80});
  both = add(both,{kind:'dialogue',assetId:voice,startFrame:25});
  const muted = editFilmAudio(both,{type:'mute',kind:'music',muted:true},directory);
  assert.equal(filmPlaybackFrame(play(muted),36).audio.length,4);
  for (const id of ['A001','A002']) {
    assert.equal(voiceAt(play(muted),36,id).gain,0);
    assert.equal(voiceAt(play(muted),36,id).mix.muted,false);
  }
  close(voiceAt(play(muted),36,'A003').gain,.5);
  assert.equal(voiceAt(play(both),36,'A002').gain,.8);
  const other = add(muted,{id:'A001',kind:'foley',startFrame:2});
  assert.equal(voiceAt(play(other),12).trackMuted,false);
  assert.deepEqual(filmAudioClips(other).map(c => c.id),['A003','A002','A001']);
  const empty = editFilmAudio(cut,{type:'remove',id:'A001'},directory);
  assert.deepEqual(empty,original);
  assert.equal(original.audioTracks,undefined);
  assert.equal(cut.audioTracks[0].muted,false);
});

test('trim or shorten picture preserves the authored tail, omitting fully hidden clips until picture returns', async () => {
  const extra = add(cut,{kind:'foley',startFrame:55});
  const trim = (c,id,sourceOut) => editFilmCut(c,{type:'trim',clipId:id,sourceIn:0,sourceOut},directory);
  const short = trim(trim(extra,'V001',1),'V003',2);
  const timeline = await prepareFilmTimeline(plan,short,directory);
  assert.equal(timeline.timing.totalFrames,28);
  assert.deepEqual(timeline.audioProjection.clips.map(c=>[c.id,c.durationFrames,c.playedSourceOut]),[['A001',8,108],['A002',0,100]]);
  assert.equal(play(short).independent.length,1);
  close(voiceAt(play(short),27).gain,.35);
  close(voiceAt(play(short),27).remainingSeconds,.04);
  assert.deepEqual(play(trim(trim(short,'V001',25),'V003',25)).independent,play(extra).independent);
  assert.deepEqual(short.audioTracks,extra.audioTracks);
});

test('rational frame clocks include the start and exclude the end at all supported rates', () => {
  for (const rate of FILM_RATES) {
    const base = createFilmCut(plan,directory,rate);
    const max = Math.floor(8*1000*rate.denominator/rate.numerator);
    const change = { sourceIn:9,sourceOut:17,fadeInMs:max,fadeOutMs:0 };
    const p = play(add(base,change));
    close(voiceAt(p,20).offsetSeconds,9*rate.denominator/rate.numerator);
    close(voiceAt(p,27).offsetSeconds,16*rate.denominator/rate.numerator);
    assert.equal(voiceAt(p,28),undefined);
    assert.throws(() => add(base,{...change,fadeOutMs:1}),{reason:'audio'});
  }
});

test('a new audio version retains source tokens and old plan, invalidates review and carries track-only dependencies', async () => {
  const first = await prepareFilmTimeline(plan,original,directory);
  const decision = { decision:'candidate', assetId:'review', silent:'',sound:'',url:'',fingerprint:first.fingerprint };
  const prior = { ...ep,cuts:[original],reviews:[] };
  prior.reviews.push(await addFilmReview(JSON.stringify(prior),directory,decision));
  const raw = '\uFEFF'+JSON.stringify(prior,null,2).replaceAll('\n','\r\n').replace('Station','Sta\\u0074ion')+'\r\n';
  const next = nextFilmCut(cut,original);
  const saved = serializeFilmEpisode(raw,{...prior,cuts:[original,next]});
  assert.ok(saved.startsWith(raw.slice(0,raw.lastIndexOf(']')).trimEnd()));
  assert.deepEqual(await prepareFilmHandoff(saved,directory),plan);
  assert.deepEqual(readFilmEpisode(saved).cuts,[original,next]);
  const rendered = await prepareFilmTimeline(plan,next,directory);
  assert.equal(rendered.schemaVersion,3);
  assert.deepEqual(rendered.references.filter(r => r.id === music),[directory.assets[1]]);
  assert.equal(currentFilmReview(readFilmEpisode(saved),rendered,directory),null);
  await assert.rejects(addFilmReview(saved,directory,decision),{reason:'version'});
  const muted = editFilmAudio(next,{type:'mute',kind:'music',muted:true},directory);
  assert.notEqual((await prepareFilmTimeline(plan,muted,directory)).fingerprint,rendered.fingerprint);
  assert.equal((await prepareFilmTimeline(plan,original,directory)).fingerprint,first.fingerprint);
  const history = {...prior,cuts:[original,next,nextFilmCut(original,next)]};
  const attachments = collectDocumentMediaDependencies([{type:'json',value:history}],'ep.json',JSON.stringify(history));
  assert.equal(attachments.urls.filter(url=>url.includes(music)).length,1);
  next.audioTracks[0].clips[0].muted = true;
  assert.equal(cut.audioTracks[0].clips[0].muted,false);
});

test('invalid track data, stale media, episode sound flags and bounds are checked independently of picture clips', async () => {
  const different = structuredClone(directory);
  different.assets[1].revision = rev('6');
  assert.deepEqual(inspectFilmCut(cut,plan,different),[{code:'asset',path:'/audioTracks/0/clips/0/assetId'}]);
  await assert.rejects(prepareFilmTimeline(plan,cut,different),{reason:'cut'});
  const rebound = editFilmAudio(cut,{...command,id:'A001'},different);
  assert.deepEqual(inspectFilmCut(rebound,plan,different),[]);
  assert.equal(rebound.audioTracks[0].clips[0].assetRevision,rev('6'));
  for (const change of [{sourceIn:-1},{sourceOut:100},{sourceOut:5184001},{startFrame:5184000},{startFrame:1.2},
    {id:'missing'},{gainPercent:201},{fadeOutMs:1201},{muted:0},{kind:'wrong'},{extra:42}]) {
    assert.throws(() => add(cut,change),{reason:'audio'});
  }
  for (const assetId of ['review','missing']) assert.throws(() => add(cut,{assetId}),{reason:'asset'});
  for (const [kind,flag] of [['music','noMusic'],['dialogue','noVoice']]) {
    assert.throws(() => editFilmAudio(original,{...command,kind},directory,{[flag]:true}),{reason:'sound'});
  }
  const lane = cut.audioTracks[0], clip = lane.clips[0];
  for (const audioTracks of [[],null,[lane,lane],[{...lane,clips:[]}],[{...lane,muted:42}],
    [lane,{...lane,kind:'ambient'}],[{...lane,clips:[{...clip,assetRevision:''}]}]]) {
    assert.throws(() => readFilmEpisode(JSON.stringify({...ep,cuts:[{...cut,audioTracks}]})),{errorCode:'film_episode_invalid'});
  }
  const full = {...cut,audioTracks:[{...lane,clips:Array.from({length:512},(_,i)=>({...clip,id:'A'+String(i+1).padStart(3,'0')}))}]};
  assert.throws(() => add(full),{reason:'limit'});
  assert.equal(projectFilmAudio(full,75).length,512);
});
