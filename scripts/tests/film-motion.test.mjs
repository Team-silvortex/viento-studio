import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { editFilmMotion, projectFilmMotion, sampleFilmPose, validateFilmMotion } from '../../engine/film-motion.mjs';
import { editFilmCut, filmCutTimeline, nextFilmCut, FILM_RATES } from '../../engine/film-timeline.mjs';
import { editFilmLayer } from '../../engine/film-layers.mjs';
import { createFilmPlayback, filmPlaybackFrame } from '../../engine/film-playback.mjs';
import { prepareFilmTimeline } from '../../engine/film-handoff.mjs';
import { readFilmEpisode, serializeFilmEpisode } from '../../engine/film-episode.mjs';

const saved = JSON.parse(await readFile(new URL('../../docs/test-results/film-layers/EP01-C005-timeline.json',import.meta.url)));
const { cut: base, episode, references } = saved;
const directory = { assets: references.filter(row => row.kind) };
const plan = { episode, references, fingerprint:base.planFingerprint };
const key = { type:'key', layerId:'L002', offset:8, x:20, y:14, width:80, height:24, opacity:55, easing:'smooth' };
const step = { ...key, offset:12, easing:'hold', x:0, y:6, width:100, height:16, opacity:95 };
const linear = { ...key, layerId:'L004', offset:6, easing:'linear', x:17, y:14, width:75, height:56 };
const dissolve = { type:'transition', clipId:'V001', durationFrames:7, kind:'dissolve', tail:'hold' };
const wipe = { ...dissolve, clipId:'V003', kind:'wipe', durationFrames:5 };
const edit = (c,...commands) => commands.reduce(editFilmMotion,c);
const cut = edit(base,linear,step,key,wipe,dissolve);
const play = c => createFilmPlayback(c,episode.cues);
const playback = play(cut);
const at = (frame,id) => filmPlaybackFrame(playback,frame).layers.find(layer => layer.id === id);
const transition = (frame,p=playback) => filmPlaybackFrame(p,frame).transition;
const title = base.layers[0];

test('sample local keys in either direction with implicit origin, smoothstep, hold and exact endpoints',()=>{
  const sample = offset => sampleFilmPose(cut,title,offset);
  assert.deepEqual(sample(8),{x:20,y:14,width:80,height:24,opacity:55});
  assert.deepEqual(sample(11),sample(8));
  assert.deepEqual(sample(12),sample(0));
  assert.deepEqual(sample(15),sample(12));
  assert.deepEqual(sample(2),{x:3.125,y:7.25,width:96.875,height:17.25,opacity:88.75});
  assert.equal(at(15,'L002'),undefined);
  assert.equal(at(32,'L002'),undefined);
  assert.equal(at(20,'L002').x,10);
  assert.equal(at(21,'L004').x,37);
  assert.equal(at(22,'L004').opacity,70);
  assert.equal(at(26,'L004').width,75);
  assert.equal(at(22,'L004').sourceFrame,4);
  assert.equal(at(23,'L001').text,base.layers.at(-1).text);
  const first = edit(cut,{...key,offset:0,opacity:0});
  assert.equal(sampleFilmPose(first,title,0).opacity,0);
  assert.equal(sampleFilmPose(first,title,4).opacity,27.5);
  assert.equal(sampleFilmPose(base,title,4).opacity,95);
});

test('transition endpoints use the outgoing trim without inserting, deleting or replaying audio samples',()=>{
  for (const rate of FILM_RATES) {
    const original = play({...base,rate});
    const animated = play({...cut,rate});
    assert.equal(animated.totalFrames,original.totalFrames);
    assert.deepEqual(animated.audio,original.audio);
    for (let frame=0;frame<animated.totalFrames;frame++) {
      const { layers, transition, ...rest } = filmPlaybackFrame(animated,frame);
      const { layers: oldLayers, ...before } = filmPlaybackFrame(original,frame);
      assert.deepEqual(rest,before);
      assert.deepEqual(layers.map(row=>row.sourceFrame),oldLayers.map(row=>row.sourceFrame));
      if (frame>=20 && frame<27) {
        assert.equal(transition.kind,'dissolve');
        assert.equal(transition.progress,(frame-19)/8);
        assert.equal(transition.fromClipId,'V002');
        assert.equal(transition.sourceFrame,23);
      } else if (frame>=28 && frame<33) {
        assert.equal(transition.kind,'wipe');
        assert.equal(transition.progress,(frame-27)/6);
        assert.equal(transition.fromClipId,'V001');
        assert.equal(transition.sourceFrame,7);
      } else assert.equal(transition,undefined);
    }
  }
  const postroll = play(edit(cut,{...wipe,tail:'continue'}));
  assert.equal(transition(32,postroll).sourceFrame,12);
  assert.equal(transition(28,postroll).sourceFrame,8);
  const single = play(edit(base,{...dissolve,durationFrames:1}));
  assert.equal(transition(20,single).progress,.5);
  assert.equal(transition(21,single),undefined);
});

test('moving a layer retimes its keys, shortening through keys is blocked, removal cleans only that layer',()=>{
  const move = { ...title,type:'put',startFrame:31,endFrame:47 };
  const moved = editFilmLayer(cut,move,directory);
  const projected = projectFilmMotion(moved,filmCutTimeline(moved));
  assert.deepEqual(projected.keyframes.map(k=>k.frame),[39,43,25]);
  assert.equal(filmPlaybackFrame(play(moved),39).layers[0].x,20);
  assert.throws(()=>editFilmLayer(cut,{...move,endFrame:43},directory),{reason:'keyframe'});
  const removed = editFilmLayer(cut,{type:'remove',id:title.id},directory);
  assert.deepEqual(removed.keyframes.map(k=>k.layerId),['L004']);
  const restored = editFilmLayer(removed,{...move,id:''},directory);
  assert.equal(restored.layers[restored.layers.length-2].id,'L002');
  assert.equal(sampleFilmPose(restored,restored.layers.at(-2),8).x,0);
  assert.equal(cut.keyframes.length,3);
});

test('trims, splits and moves retain transition ownership, rejecting invalid first clips and short incoming clips',()=>{
  const picture = cmd=>editFilmCut(cut,cmd,directory);
  assert.throws(()=>picture({type:'move',clipId:'V001',direction:'up'}),{reason:'transition'});
  assert.throws(()=>picture({type:'trim',clipId:'V001',sourceIn:1,sourceOut:7}),{reason:'transition'});
  assert.throws(()=>picture({type:'split',clipId:'V001',at:6}),{reason:'transition'});
  const split = picture({type:'split',clipId:'V001',at:7});
  assert.equal(transition(28,play(split)).fromClipId,'V004');
  assert.equal(transition(26,play(split)).kind,'dissolve');
  assert.equal(transition(27,play(split)),undefined);
  const moved = picture({type:'move',clipId:'V003',direction:'up'});
  assert.deepEqual(moved.transitions.map(t=>t.clipId),['V003','V001']);
  assert.equal(transition(20,play(moved)).kind,'wipe');
  assert.equal(transition(60,play(moved)).fromClipId,'V003');
  const shortened = picture({type:'trim',clipId:'V002',sourceIn:4,sourceOut:14});
  assert.equal(transition(10,play(shortened)).sourceFrame,13);
  assert.equal(transition(18,play(shortened)).progress,1/6);
});

test('canonical edits update a single point, remain immutable and recover the exact v4 identity on removal',async()=>{
  const changed = edit(cut,{...key,x:1});
  assert.equal(changed.keyframes.length,3);
  assert.equal(changed.keyframes[0].x,1);
  assert.equal(cut.keyframes[0].x,20);
  const empty = edit(cut,...cut.keyframes.map(({layerId,offset})=>({type:'unkey',layerId,offset})),
    ...cut.transitions.map(({clipId})=>({type:'cut',clipId})));
  assert.deepEqual(empty,base);
  assert.deepEqual(await prepareFilmTimeline(plan,empty,directory),saved);
  const res = await prepareFilmTimeline(plan,cut,directory);
  assert.equal(res.schemaVersion,5);
  assert.deepEqual(res.audioProjection,saved.audioProjection);
  assert.deepEqual(res.cueProjection,saved.cueProjection);
  assert.deepEqual(res.timing,saved.timing);
  assert.equal(res.motionProjection.transitions[1].sourceFrame,7);
  assert.equal(res.motionProjection.transitions[1].endFrame,33);
  assert.notEqual(res.fingerprint,(await prepareFilmTimeline(plan,changed,directory)).fingerprint);
  assert.notEqual(res.fingerprint,(await prepareFilmTimeline(plan,edit(cut,{...wipe,tail:'continue'}),directory)).fingerprint);
  const pictureOnly = {...base};
  delete pictureOnly.layers;
  const handoff = await prepareFilmTimeline(plan,edit(pictureOnly,dissolve),directory);
  assert.equal(handoff.schemaVersion,5);
  assert.deepEqual(handoff.motionProjection.keyframes,[]);
  assert.equal(handoff.layerProjection,undefined);
  assert.equal(transition(23,play(handoff.cut)).progress,.5);
});

test('motion snapshots isolate playback and previous versions from edits and preserve older source ranges',()=>{
  const first = nextFilmCut(base);
  const next = nextFilmCut(cut,first);
  const history = {...episode,reviews:[],cuts:[first]};
  const raw = '\uFEFF'+JSON.stringify(history,null,2).replaceAll('\n','\r\n')+'\r\n';
  const written = serializeFilmEpisode(raw,{...history,cuts:[first,next]});
  assert.ok(written.startsWith(raw.slice(0,raw.lastIndexOf(']')).trimEnd()));
  assert.deepEqual(readFilmEpisode(written).cuts,[first,next]);
  const playback = play(next);
  next.keyframes[0].x=17;
  next.transitions[0].tail='continue';
  assert.equal(playback.keyframes[0].x,20);
  assert.equal(cut.keyframes[0].x,20);
  assert.equal(transition(23,playback).tail,'hold');
  assert.equal(cut.transitions[0].tail,'hold');
  assert.equal(first.keyframes,undefined);
});

test('invalid commands and malformed saved motion cannot bypass timing, type, order or box checks',()=>{
  for (const delta of [{offset:-1},{offset:16},{offset:.5},{layerId:'missing'},{x:21},{width:0},
    {y:77},{height:99},{opacity:101},{opacity:0.1},{easing:'random'},{extra:true}]) {
    assert.throws(()=>edit(base,{...key,...delta}),{errorCode:'film_episode_invalid'});
  }
  for (const delta of [{clipId:'V002'},{clipId:'missing'},{durationFrames:0},{durationFrames:9},
    {durationFrames:.5},{kind:'random'},{tail:'random'},{extra:true}]) {
    assert.throws(()=>edit(base,{...dissolve,...delta}),{reason:'transition'});
  }
  const bad = [{keyframes:[]},{keyframes:null},{keyframes:[null]},{transitions:[]},{transitions:null},
    {transitions:[cut.transitions[0],cut.transitions[0]]},{transitions:[...cut.transitions].reverse()},
    {keyframes:[cut.keyframes[0],cut.keyframes[0]]},{keyframes:[...cut.keyframes].reverse()}];
  for (const delta of bad) assert.throws(()=>filmCutTimeline({...base,...delta}),{errorCode:'film_episode_invalid'});
  assert.throws(()=>edit(base,{type:'unkey',layerId:key.layerId,offset:1}),{reason:'keyframe'});
  assert.throws(()=>edit(base,{type:'cut',clipId:'V001'}),{reason:'transition'});
  const long = editFilmCut(base,{type:'trim',clipId:'V002',sourceIn:0,sourceOut:5184000},directory);
  assert.throws(()=>edit(long,{...dissolve,tail:'continue'}),{reason:'transition'});
  assert.doesNotThrow(()=>edit(long,dissolve));
});

test('bounded keys permit updating a full stack without admitting a single extra point',()=>{
  const layers = Array.from({length:17},(_,i)=>({...title,id:'L'+String(i+1).padStart(3,'0'),startFrame:i*300,endFrame:(i+1)*300}));
  const keys = layer => Array.from({length:256},(_,offset)=>({...cut.keyframes[0],layerId:layer.id,offset}));
  const full = {...base,layers,keyframes:layers.slice(0,16).flatMap(keys)};
  validateFilmMotion(full);
  assert.throws(()=>edit(full,{...key,layerId:layers.at(-1).id}),{reason:'limit'});
  assert.throws(()=>edit({...full,keyframes:keys(layers[0])},{...key,layerId:layers[0].id,offset:256}),{reason:'limit'});
  assert.equal(edit(full,{...key,x:2}).keyframes.length,4096);
});
