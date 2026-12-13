import test from 'node:test';
import assert from 'node:assert/strict';
import { newFilmEpisode, newFilmShot, readFilmEpisode, serializeFilmEpisode } from '../../engine/film-episode.mjs';
import { prepareFilmHandoff, prepareFilmTimeline, currentFilmReview, addFilmReview } from '../../engine/film-handoff.mjs';
import { createFilmCut, editFilmCut, inspectFilmCut, nextFilmCut, FILM_RATES } from '../../engine/film-timeline.mjs';
import { createFilmPlayback, filmPlaybackFrame } from '../../engine/film-playback.mjs';
import { newFilmLayer, editFilmLayer, validateFilmLayers, projectFilmLayers } from '../../engine/film-layers.mjs';
import { collectDocumentMediaDependencies } from '../../engine/document-media-dependencies.mjs';

const rev = c => 'sha256:' + c.repeat(64);
const image = '00000000-1234-4567-8123-123456789abc', video = '11111111-1234-4567-8123-123456789abc';
const directory = {
  documents: [{ id:'location', type:'scene', revision:rev('a') }],
  assets: [{ id:image, kind:'image', revision:rev('1') }, { id:video, kind:'video', path:'loop.mp4', revision:rev('2') }],
};
const ep = { ...newFilmEpisode(), title:'Station',
  shots: ['X','Y'].map(id => ({ ...newFilmShot(id), durationMs:1000, action:'Look', result:'Found', sceneId:'location' })) };
const plan = await prepareFilmHandoff(JSON.stringify(ep),directory);
const original = createFilmCut(plan,directory,{numerator:24,denominator:1});
const literal = '  <字幕> 🌗 & "title"\n終電  ';
const add = (cut,kind,values={},dir=directory) => editFilmLayer(cut,{
  ...newFilmLayer(kind,20,28,ep),
  ...({caption:{text:literal},text:{text:'Platform'},image:{assetId:image},video:{assetId:video,sourceIn:8}}[kind]),
  ...values,
},dir);
const cut = ['caption','text','image','video'].reduce((c,kind)=>add(c,kind),original);
const play = c => createFilmPlayback(c,[]);
const ids = rows => rows.map(row => row.id);
const move = (c,id,direction) => editFilmLayer(c,{type:'move',id,direction},directory);
const remove = (c,id) => editFilmLayer(c,{type:'remove',id},directory);

test('a picture cut or split never restarts video, subtitles or titles at any supported time base', () => {
  for (const rate of FILM_RATES) {
    const base = createFilmCut(plan,directory,rate);
    const end = base.clips[0].sourceOut;
    const stacked = {...base, layers:cut.layers.map(row=>({...row,startFrame:end-2,endFrame:end+2}))};
    const edited = editFilmCut(stacked,{type:'split',clipId:'V001',at:end-1},directory);
    for (const sequence of [stacked,edited]) {
      const p = play(sequence);
      assert.deepEqual(filmPlaybackFrame(p,end-3).layers,[]);
      for (let i=0;i<4;i++) {
        const at = filmPlaybackFrame(p,end-2+i);
        assert.equal(at.shotId,i<2?'X':'Y');
        assert.deepEqual(ids(at.layers),['L002','L003','L004','L001']);
        assert.equal(at.layers[1].sourceFrame,0);
        assert.equal(at.layers[2].sourceFrame,8+i);
        assert.equal(at.layers[3].text,literal);
        assert.deepEqual(at.audio,[]);
        at.layers[2].sourceIn = -99;
      }
      assert.deepEqual(filmPlaybackFrame(p,end+2).layers,[]);
    }
  }
});

test('subtitles sort by time above a stable mutable stack and can touch without overlapping', () => {
  const adjacent = add(add(cut,'caption',{startFrame:28,endFrame:31}),'caption',{startFrame:0,endFrame:20});
  assert.deepEqual(ids(adjacent.layers),['L002','L003','L004','L006','L001','L005']);
  assert.deepEqual(ids(filmPlaybackFrame(play(adjacent),28).layers),['L005']);
  assert.throws(()=>add(adjacent,'caption',{id:'L005',startFrame:27,endFrame:29}),{reason:'overlap'});
  const raised = move(adjacent,'L002','front');
  assert.deepEqual(ids(raised.layers),['L003','L002','L004','L006','L001','L005']);
  assert.deepEqual(move(raised,'L002','back'),adjacent);
  const replacement = add(raised,'text',{id:'L002',text:'New title',x:0,y:0,width:100,height:100,opacity:0});
  assert.deepEqual(ids(replacement.layers),ids(raised.layers));
  assert.equal(raised.layers[1].text,'Platform');
  assert.throws(()=>move(raised,'L004','front'),{reason:'move'});
  assert.throws(()=>move(raised,'L001','back'),{reason:'move'});
  assert.throws(()=>move(raised,'L003','back'),{reason:'move'});
  assert.deepEqual(ids(cut.layers).reduce(remove,cut),original);
  assert.equal(play(original).layers,undefined);
});

test('the v4 projection preserves hidden tails and canvas semantics when a cut is shortened', async () => {
  const extra = add(cut,'image',{startFrame:32,endFrame:45});
  const trim = (c,n) => editFilmCut(c,{type:'trim',clipId:'V002',sourceIn:0,sourceOut:n},directory);
  const short = trim(extra,1);
  const timeline = await prepareFilmTimeline(plan,short,directory);
  assert.equal(timeline.schemaVersion,4);
  const {clips,...rules} = timeline.layerProjection;
  assert.deepEqual(rules,{origin:'sequence-start',coordinates:'top-left-percent',stack:'back-to-front',
    fontUnit:'canvas-pixel',width:ep.width,height:ep.height,videoAudio:'muted'});
  assert.deepEqual(clips.map(c=>[c.id,c.durationFrames]),[['L002',5],['L003',5],['L004',5],['L005',0],['L001',5]]);
  assert.equal(clips[2].playedSourceOut,13);
  assert.equal(clips[2].endFrame,28);
  assert.deepEqual(trim(short,24),extra);
  assert.equal(projectFilmLayers(extra,48)[2].playedSourceOut,16);
  assert.equal(timeline.references.filter(r=>r.id===image).length,1);
  assert.notEqual((await prepareFilmTimeline(plan,move(short,'L003','back'),directory)).fingerprint,timeline.fingerprint);
});

test('appending a layered cut keeps old source bytes, invalidates review and preserves historical media on share',async()=>{
  const first = await prepareFilmTimeline(plan,original,directory);
  const prior = {...ep,cuts:[original]};
  const decision = { decision:'candidate', assetId:video, silent:'',sound:'',url:'',fingerprint:first.fingerprint };
  const review = await addFilmReview(JSON.stringify(prior),directory,decision);
  const raw = '\uFEFF'+JSON.stringify({...prior,reviews:[review]},null,2).replaceAll('\n','\r\n').replace('Station','Sta\\u0074ion')+'\r\n';
  const next = nextFilmCut(cut,original);
  const saved = serializeFilmEpisode(raw,{...readFilmEpisode(raw),cuts:[original,next]});
  assert.ok(saved.startsWith(raw.slice(0,raw.lastIndexOf(']')).trimEnd()));
  const reopened = readFilmEpisode(saved);
  assert.deepEqual(reopened.cuts,[original,next]);
  assert.deepEqual(await prepareFilmHandoff(saved,directory),plan);
  assert.deepEqual(await prepareFilmTimeline(plan,reopened.cuts[0],directory),first);
  const timeline = await prepareFilmTimeline(plan,next,directory);
  assert.equal(currentFilmReview(reopened,timeline,directory),null);
  await assert.rejects(addFilmReview(saved,directory,decision),{reason:'version'});
  const history = {...ep,cuts:[original,next,nextFilmCut(original,next)]};
  const attachments = collectDocumentMediaDependencies([{type:'json',value:history}],'ep.json',JSON.stringify(history));
  for (const id of [image,video]) assert.equal(attachments.urls.filter(url=>url.includes(id)).length,1);
  next.layers[0].text = 'Revised';
  assert.equal(cut.layers[0].text,'Platform');
});

test('a replaced overlay asset blocks handoff until explicitly rebound or removed', async()=>{
  const dir = structuredClone(directory);
  dir.assets[0].revision = rev('5');
  assert.deepEqual(inspectFilmCut(cut,plan,dir),[{code:'asset',path:'/layers/1/assetId'}]);
  await assert.rejects(prepareFilmTimeline(plan,cut,dir),{reason:'cut'});
  const rebound = add(cut,'image',{id:'L003'},dir);
  assert.equal(rebound.layers[1].assetRevision,rev('5'));
  assert.equal(cut.layers[1].assetRevision,rev('1'));
  assert.deepEqual(inspectFilmCut(rebound,plan,dir),[]);
  assert.deepEqual(inspectFilmCut(remove(cut,'L003'),plan,dir),[]);
  dir.assets[0].kind = 'video';
  assert.throws(()=>add(cut,'image',{id:'L003'},dir),{reason:'asset'});
});

test('strict layer shape, content, frame ranges, placement and source types apply to edits and saved cuts',()=>{
  for (const values of [{text:' '},{text:'\0'},{text:'\ud800'},{text:'x'.repeat(1025)},{fontSize:0},{fontSize:2049},
    {color:'blue'},{backdrop:'false'},{x:11},{y:81},{width:0},{height:1.1},{opacity:101},{opacity:-1},
    {startFrame:-1},{endFrame:20},{startFrame:1.1},{endFrame:5184001},{id:'L001'},{id:'missing'},{html:'<img>'}]) {
    assert.throws(()=>add(cut,'text',values),{errorCode:'film_episode_invalid'});
  }
  for (const values of [{assetId:video},{fit:'stretch'},{sourceIn:1},{assetRevision:rev('1')}]) {
    assert.throws(()=>add(cut,'image',values),{errorCode:'film_episode_invalid'});
  }
  assert.throws(()=>add(cut,'video',{sourceIn:5183999}),{reason:'range'});
  assert.throws(()=>remove(cut,'missing'),{reason:'layer'});
  const [title,still,,caption] = cut.layers;
  for (const layers of [[],null,[null],[title,title],[caption,title],[{...title,id:'L000'}],[{...still,assetRevision:''}]]) {
    assert.throws(()=>readFilmEpisode(JSON.stringify({...ep,cuts:[{...cut,layers}]})),{errorCode:'film_episode_invalid'});
  }
});

test('capacity limits apply to simultaneous layers, with decoder slots reused at exact out points',()=>{
  let full = add(add(cut,'video'),'video');
  assert.throws(()=>add(full,'video'),{reason:'limit'});
  full = add(full,'video',{startFrame:28,endFrame:30});
  for (let i=0;i<3;i++) full = add(full,'text');
  assert.throws(()=>add(full,'image'),{reason:'limit'});
  assert.equal(filmPlaybackFrame(play(full),27).layers.length,9);
  const layers = Array.from({length:512},(_,i)=>({...cut.layers[0],id:'L'+String(i+1).padStart(3,'0'),startFrame:i,endFrame:i+1}));
  validateFilmLayers(layers);
  assert.throws(()=>add({...original,layers},'image'),{reason:'limit'});
});
