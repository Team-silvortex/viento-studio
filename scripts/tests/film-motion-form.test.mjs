import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { openFilmLayerForm } from './helpers/film-layer-form.mjs';
import { newFilmEpisode, newFilmShot, newFilmCue } from '../../engine/film-episode.mjs';
import { createFilmCut } from '../../engine/film-timeline.mjs';
import { editFilmLayer, newFilmLayer } from '../../engine/film-layers.mjs';
import { editFilmMotion } from '../../engine/film-motion.mjs';
import en from '../../web/i18n/en.js';
import ja from '../../web/i18n/ja.js';

const revision = 'sha256:' + 'c'.repeat(64);
const assets = [{ id:'bell', name:'Bell', kind:'audio', revision }];
const episode = { ...newFilmEpisode(), shots:[newFilmShot('S1'),newFilmShot('S2'),newFilmShot('S3')],
  cues:[{ ...newFilmCue('cue'), shotId:'S1', assetId:'bell' }] };
const cut = createFilmCut({ episode, fingerprint:revision }, { assets }, { numerator:24, denominator:1 });
const caption = editFilmLayer(cut, { ...newFilmLayer('caption',5,40,episode), text:'A', x:4, width:96 }, { assets });
const key = { layerId:'L001',offset:18,x:5,y:55,width:95,height:30,opacity:45,easing:'linear' };
const keyed = editFilmMotion(caption, { type:'key', ...key });
const blend = { clipId:'V002', kind:'dissolve', durationFrames:9, tail:'hold' };
const animated = editFilmMotion(keyed, { type:'transition', ...blend });

async function setup(t, base = animated, fingerprint = revision) {
  const h = await openFilmLayerForm(t, { base, media:assets, episode, fingerprint, prefix:'Motion' });
  const play = id => h.container.querySelector('#filmPlay' + id);
  const seek = frame => { play('Seek').value = String(frame); play('Seek').dispatch('change'); };
  const transition = id => h.el('Transition' + id);
  return { ...h, play, seek, transition, frame:() => play('Bar').dataset.frame,
    select:(id,value) => h.update('Transition' + id,value), press:id => transition(id).click() };
}

test('absolute frame edits stay layer-relative, and playhead sampling rounds inside the canvas', async t => {
  const h = await setup(t, caption);
  assert.equal(h.field('Frame').value,'5');
  h.click('AtPlayhead');
  assert.match(h.field('Hint').textContent,/5 至 39/);
  assert.equal(h.pending.length,0);
  h.set('Frame',23); h.set('Width',95); h.set('X',5); h.set('Y',55); h.set('Height',30); h.set('Opacity',45);
  h.click('Apply');
  assert.deepEqual(h.edits.at(-1).keyframes,[key]);
  assert.deepEqual(h.pending,['motion',false]);
  assert.equal(h.frame(),'23');
  assert.equal(h.field('Keys').value,'18');
  assert.equal(h.field('Mark18').getAttribute('aria-pressed'),'true');
  h.seek(14);
  const actual = h.container.querySelector('.film-layer').style;
  assert.equal(actual.left,'4.5%');
  assert.equal(actual.width,'95.5%');
  assert.equal(h.container.querySelector('.film-layer-guide').style.left,actual.left);
  h.click('AtPlayhead');
  assert.deepEqual(['Frame','X','Y','Width','Height','Opacity'].map(id => h.field(id).value),['14','4','65','96','25','73']);
  assert.ok(!h.field('Apply').disabled);
  h.click('Cancel');
  assert.equal(h.field('Frame').value,'23');
  assert.equal(h.edits.length,1);
  h.click('AtPlayhead'); h.set('Easing','smooth'); h.click('Apply');
  assert.deepEqual(h.edits.at(-1).keyframes.map(k => [k.offset,k.easing]),[[9,'smooth'],[18,'linear']]);
  h.click('Mark18');
  assert.equal(h.frame(),'23');
  h.set('Keys',9);
  h.click('Locate');
  assert.equal(h.frame(),'14');
  h.set('Easing','hold'); h.click('Apply');
  assert.deepEqual(h.edits.at(-1).keyframes.map(k => k.easing),['hold','linear']);
  h.click('Remove');
  assert.deepEqual(h.edits.at(-1).keyframes,[key]);
  h.el('Undo').click();
  assert.equal(h.field('Easing').value,'hold');
  h.el('Redo').click();
  assert.equal(h.field('Mark9'),null);
  assert.equal(caption.keyframes,undefined);
});

test('invalid poses and timing lock conflicting panels until corrected or canceled in any locale', async t => {
  const h = await setup(t);
  for (const [id,value] of [['Frame',4],['Frame',40],['Frame','5.5'],['X',6],['Width',0],['Height',46],['Y',71],
    ['Opacity',-1],['Opacity',101],['Opacity','']]) {
    h.set(id,value);
    assert.ok(h.field('Apply').disabled,id);
    assert.equal(h.field(id).getAttribute('aria-invalid'),'true',id);
    h.click('Cancel');
  }
  h.set('Frame','');
  const input = h.field('Frame');
  input.focus();
  for (const language of [ja,en,{}]) {
    h.locale(language);
    assert.equal(input.ownerDocument.activeElement,input);
    assert.equal(input.value,'');
    assert.equal(h.field('Open').textContent,language['关键帧与转场'] || '关键帧与转场');
    for (const id of ['Layer','Keys','Open','Mark18','Locate','Remove','AtPlayhead']) assert.ok(h.field(id).disabled,id);
    for (const id of ['Clip1','LayerAddCaption','AudioAdd','MixGain','TransitionKind','TransitionRemove','TransitionLocate',
      'TransitionClip','TransitionMark1','Generate','Out','At','Version','Undo']) assert.ok(h.el(id).disabled,id);
    assert.ok(h.play('Seek').disabled);
  }
  h.click('Cancel');
  h.update('LayerText','B');
  assert.ok(h.field('Opacity').disabled && h.transition('Tail').disabled);
  h.el('LayerCancel').click();
  h.update('Out',71);
  assert.ok(h.field('Open').disabled && h.transition('Clip').disabled);
  h.el('Reset').click();
  assert.ok(!h.field('Open').disabled && !h.transition('Clip').disabled);
  assert.equal(h.edits.length,0);
});

test('only incoming clips take transitions, with explicit postroll, midpoint preview and cut restoration', async t => {
  const h = await setup(t, cut);
  assert.equal(h.field('Layer'),null);
  assert.deepEqual(h.transition('Clip').children.map(item => item.value),['V002','V003']);
  assert.equal(h.transition('Kind').value,'dissolve');
  assert.equal(h.transition('Tail').value,'hold');
  assert.equal(h.transition('Duration').value,'12');
  h.select('Duration',9); h.press('Apply');
  assert.deepEqual(h.edits.at(-1).transitions,[blend]);
  assert.equal(h.frame(),'76');
  assert.equal(h.play('Base').style.opacity,'0.5');
  assert.equal(h.play('Outgoing').hidden,false);
  h.seek(81);
  assert.ok(h.play('Outgoing').hidden);
  h.select('Clip','V003');
  assert.deepEqual(h.pending,['motion',false]);
  h.select('Kind','wipe'); h.select('Duration',1); h.select('Tail','continue');
  assert.match(h.transition('Hint').textContent,/源出点/);
  h.press('Apply');
  assert.deepEqual(h.edits.at(-1).transitions,[blend,{ clipId:'V003', kind:'wipe', durationFrames:1, tail:'continue' }]);
  assert.deepEqual(h.edits.at(-1).clips,cut.clips);
  assert.equal(h.play('Base').style.clipPath,'inset(0 50% 0 0)');
  h.press('Mark1');
  assert.equal(h.frame(),'72');
  assert.equal(h.transition('Kind').value,'dissolve');
  h.select('Clip','V003');
  h.press('Locate');
  assert.equal(h.frame(),'144');
  h.press('Remove');
  assert.deepEqual(h.edits.at(-1).transitions,[blend]);
  h.el('Undo').click();
  assert.equal(h.transition('Tail').value,'continue');
  h.el('Redo').click();
  assert.ok(h.transition('Remove').disabled);
  assert.equal(cut.transitions,undefined);
});

test('transition drafts enforce incoming and outgoing bounds and cannot overwrite another draft', async t => {
  const end = 5184000;
  const base = { ...animated, clips: [{ ...cut.clips[0],sourceIn:end-72,sourceOut:end }, ...cut.clips.slice(1)] };
  const h = await setup(t,base);
  for (const value of [0,73,'',1.5]) {
    h.select('Duration',value);
    assert.ok(h.transition('Apply').disabled);
    assert.equal(h.transition('Duration').getAttribute('aria-invalid'),'true');
    assert.match(h.transition('Hint').textContent,/1 至 72/);
  }
  h.select('Duration',72);
  assert.ok(!h.transition('Apply').disabled);
  h.select('Tail','continue');
  assert.ok(h.transition('Apply').disabled);
  assert.equal(h.transition('Tail').getAttribute('aria-invalid'),'true');
  for (const language of [en,ja,{}]) {
    h.locale(language);
    assert.equal(h.transition('Tail').value,'continue');
    for (const id of ['Keys','Frame','Apply','Remove','Mark18']) assert.ok(h.field(id).disabled,id);
    for (const id of ['Clip','Remove','Mark1','Locate']) assert.ok(h.transition(id).disabled,id);
    assert.ok(h.el('LayerAddText').disabled && h.play('Seek').disabled);
  }
  h.press('Cancel');
  assert.equal(h.transition('Tail').value,'hold');
  assert.equal(h.transition('Duration').value,'9');
  assert.equal(h.edits.length,0);
});

test('moving layers carries their keys, shortening is guarded and removal warns about linked keys', async t => {
  const base = editFilmLayer(keyed,{ ...newFilmLayer('text',0,42,episode),text:'Title' },{ assets });
  const h = await setup(t,base);
  h.set('Layer','L001');
  assert.equal(h.field('Frame').value,'23');
  h.el('LayerOpen').click();
  assert.match(h.el('LayerRemove').textContent,/1 个关键帧/);
  h.update('LayerEnd',23);
  assert.match(h.el('LayerHint').textContent,/移除/);
  assert.ok(h.el('LayerApply').disabled);
  h.el('LayerCancel').click();
  h.update('LayerStart',8); h.el('LayerApply').click();
  assert.equal(h.field('Frame').value,'26');
  assert.equal(h.field('Layer').value,'L001');
  h.el('LayerRemove').click();
  assert.equal(h.edits.at(-1).keyframes,undefined);
  assert.equal(h.el('LayerRemove').textContent,'移除图层');
  h.el('Undo').click();
  assert.deepEqual(h.edits.at(-1).keyframes,[key]);
});

test('saved cuts stay inspectable, stale shots cannot be edited, and off-picture keys do not seek', async t => {
  const h = await setup(t);
  h.set('Opacity',0); h.click('Apply');
  const detached = h.field('Remove');
  h.update('Version','C001');
  assert.equal(h.field('Opacity').value,'45');
  for (const id of ['Apply','Frame','Remove','AtPlayhead','Opacity','Easing']) assert.ok(h.field(id).disabled,id);
  for (const id of ['Apply','Kind','Remove','Duration','Tail']) assert.ok(h.transition(id).disabled,id);
  detached.click(); h.click('Remove'); h.press('Remove');
  h.click('Mark18');
  assert.equal(h.frame(),'23');
  assert.equal(h.edits.length,1);
  h.update('Version','current');
  assert.equal(h.field('Opacity').value,'0');
  assert.deepEqual(animated.keyframes,[key]);
  const stale = await setup(t,animated,'sha256:' + 'd'.repeat(64));
  assert.ok(stale.field('Remove').disabled && stale.transition('Kind').disabled && stale.field('Locate').disabled);
  const tail = await setup(t, { ...animated, layers:[{ ...animated.layers[0], startFrame:215, endFrame:240 }] });
  assert.equal(tail.field('Lanes').dataset.truncated,'true');
  assert.ok(tail.field('Locate').disabled);
  tail.click('Mark18');
  assert.match(tail.field('Hint').textContent,/无法预览/);
  tail.click('Remove');
  assert.equal(tail.edits.at(-1).keyframes,undefined);
});

test('a full layer still allows updating an existing frame, and all panel labels have English and Japanese text', async t => {
  const h = await setup(t,{ ...keyed, clips:[cut.clips[0]], layers:[{ ...keyed.layers[0],endFrame:300 }],
    keyframes:Array.from({length:256},(_,offset) => ({ ...key,offset })) });
  assert.equal(h.transition('Clip'),null);
  h.set('Frame',261);
  assert.ok(h.field('Apply').disabled);
  assert.match(h.field('Hint').textContent,/256/);
  h.click('Cancel');
  h.set('Opacity',0);
  assert.ok(!h.field('Apply').disabled);
  const source = await readFile(new URL('../../web/modules/app-film-motion.js',import.meta.url),'utf8');
  for (const [,message] of source.matchAll(/'([^'\n]*[\u4e00-\u9fff][^'\n]*)'/g)) {
    assert.ok(en[message],'en ' + message); assert.ok(ja[message],'ja ' + message);
  }
});
