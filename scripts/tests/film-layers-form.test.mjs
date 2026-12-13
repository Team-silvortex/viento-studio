import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { openFilmLayerForm } from './helpers/film-layer-form.mjs';
import { newFilmEpisode, newFilmShot, newFilmCue } from '../../engine/film-episode.mjs';
import { createFilmCut } from '../../engine/film-timeline.mjs';
import { editFilmLayer, newFilmLayer } from '../../engine/film-layers.mjs';
import en from '../../web/i18n/en.js';
import ja from '../../web/i18n/ja.js';

const revision = 'sha256:' + 'a'.repeat(64);
const image = { id:'map', name:'Still', kind:'image', revision };
const assets = [image, { ...image, id:'other' }, { id:'take', name:'Shot', kind:'video', revision },
  { id:'bell', name:'Bell', kind:'audio', revision }];
const episode = { ...newFilmEpisode(), shots:[newFilmShot('S1'),newFilmShot('S2')],
  cues:[{ ...newFilmCue('cue'), shotId:'S1', assetId:'bell' }] };
const cut = createFilmCut({ episode, fingerprint:revision }, { assets }, { numerator:24, denominator:1 });
const picture = editFilmLayer(cut, { ...newFilmLayer('image',5,40,episode), assetId:'map' }, { assets });
const caption = editFilmLayer(cut, { ...newFilmLayer('caption',5,40,episode), text:'Hello' }, { assets });

async function setup(t, { base = cut, media = assets, fingerprint = revision } = {}) {
  return openFilmLayerForm(t, { base, media, fingerprint, episode, prefix:'Layer' });
}

test('caption starts at the playhead, preserves literal lines across shots and follows undo', async t => {
  const h = await setup(t);
  h.el('Scrub').value = '64'; h.el('Scrub').dispatch('input');
  h.click('AddCaption');
  assert.equal(h.field('Start').value,'64');
  assert.ok(h.field('Apply').disabled);
  const text = '你好，世界\n<b>Hello</b> {0} 🌗';
  h.set('Text',text); h.set('End',88); h.set('Color','#aaccee'); h.set('Backdrop',false);
  h.set('FontSize',50); h.set('Opacity',85);
  h.click('Apply');
  assert.deepEqual(h.pending,['layer',false]);
  assert.deepEqual(h.rows(),[{ id:'L001', kind:'caption', text, startFrame:64, endFrame:88,
    x:5, y:75, width:90, height:20, opacity:85, fontSize:50, color:'#aaccee', backdrop:false }]);
  assert.equal(h.field('Text').value,text);
  assert.equal(h.container.querySelector('.film-layer').textContent,text);
  assert.equal(h.container.querySelector('#filmPlayBar').dataset.frame,'64');
  assert.equal(h.field('List').value,'L001');
  assert.ok(h.field('Front').disabled && h.field('Back').disabled);
  h.el('Down').click();
  assert.equal(h.rows()[0].startFrame,64);
  h.click('Locate');
  assert.equal(h.container.querySelector('#filmPlayBar').dataset.frame,'64');
  h.click('Remove');
  assert.equal(h.edits.at(-1).layers,undefined);
  h.el('Undo').click();
  assert.equal(h.field('Text').value,text);
  assert.equal(cut.layers,undefined);
});

test('caption overlap and invalid position, timing, font and opacity block Apply but touching edges work', async t => {
  const h = await setup(t,{ base:caption });
  h.click('AddCaption'); h.set('Text','Next'); h.set('Start',39); h.set('End',72);
  assert.ok(h.field('Apply').disabled);
  assert.match(h.field('Hint').textContent,/重叠/);
  assert.equal(h.field('Start').getAttribute('aria-invalid'),'true');
  h.set('Start',40);
  for (const [key,value] of [['End',40],['Start',-1],['Width',96],['Height',26],['X',11],['Y',81],
    ['Opacity',''],['Opacity',101],['FontSize',0],['FontSize',2049],['Text',' '],['Text','a'.repeat(1025)]]) {
    const original = h.field(key).value;
    h.set(key,value);
    assert.ok(h.field('Apply').disabled,key);
    assert.equal(h.field(key).getAttribute('aria-invalid'),'true',key);
    h.set(key,original);
    assert.ok(!h.field('Apply').disabled,key);
  }
  h.click('Apply');
  assert.deepEqual(h.rows().map(row => [row.startFrame,row.endFrame]),[[5,40],[40,72]]);
  assert.equal(h.field('ClipL001').style.top,h.field('ClipL002').style.top);
  h.click('ClipL001');
  assert.equal(h.field('Text').value,'Hello');
  h.set('List','L002');
  assert.equal(h.field('Text').value,'Next');
});

test('text, image and video layers stay ordered below captions with independent source and sizing', async t => {
  const h = await setup(t,{ base:caption });
  h.click('AddText'); h.set('Text','Title'); h.click('Apply');
  h.click('AddImage');
  assert.equal(h.field('Asset').children.length,3);
  assert.match(h.field('Asset').children[1].textContent,/map/);
  assert.ok(h.field('SourceIn').parentElement.hidden);
  h.set('Asset','other'); h.set('Fit','cover');
  h.set('X',10); h.set('Y',20); h.set('Width',30); h.set('Height',40);
  h.click('Apply');
  h.click('AddVideo');
  assert.equal(h.field('Asset').children.length,2);
  assert.ok(!h.field('SourceIn').parentElement.hidden);
  h.set('SourceIn',5184000);
  assert.ok(h.field('Apply').disabled);
  h.set('SourceIn',16); h.click('Apply');
  assert.deepEqual(h.rows().map(row => row.kind),['text','image','video','caption']);
  assert.deepEqual(h.rows()[1],{ id:'L003', kind:'image', assetId:'other', assetRevision:revision, fit:'cover',
    startFrame:0, endFrame:48, sourceIn:0, x:10, y:20, width:30, height:40, opacity:100 });
  assert.equal(h.rows()[2].sourceIn,16);
  assert.equal(h.field('List').value,'L004');
  assert.ok(h.field('Front').disabled);
  assert.ok(parseInt(h.field('ClipL004').style.top) < parseInt(h.field('ClipL003').style.top));
  h.click('Back');
  assert.deepEqual(h.rows().map(row => row.kind),['text','video','image','caption']);
  assert.equal(h.field('List').value,'L004');
  h.click('Front');
  assert.deepEqual(h.rows().map(row => row.kind),['text','image','video','caption']);
  h.el('Undo').click();
  assert.deepEqual(h.rows().map(row => row.kind),['text','video','image','caption']);
  h.el('Redo').click();
  assert.deepEqual(h.rows().map(row => row.kind),['text','image','video','caption']);
});

test('unapplied layer and audio, cue and picture drafts cannot replace each other during locale changes', async t => {
  const h = await setup(t,{ base:caption });
  h.el('AudioOpen').click(); h.el('MixOpen').click();
  h.click('AddText');
  const input = h.field('Text');
  h.set('Text','山中\nShadows');
  input.focus();
  for (const lang of [en,ja,{}]) {
    h.locale(lang);
    assert.equal(input.ownerDocument.activeElement,input);
    assert.equal(input.value,'山中\nShadows');
    assert.equal(h.field('Open').textContent,lang['字幕与画面合成'] || '字幕与画面合成');
    for (const id of ['Locate','Remove','AddVideo','ClipL001','List','Open']) assert.ok(h.field(id).disabled,id);
    for (const id of ['Clip0','Clip1','In','Out','Split','Generate','Version','MixGain','AudioAdd']) assert.ok(h.el(id).disabled,id);
    assert.ok(h.container.querySelector('#filmPlayToggle').disabled);
  }
  h.click('Cancel');
  assert.equal(h.field('Text').value,'Hello');
  h.el('AudioAdd').click();
  assert.ok(h.field('Text').disabled);
  h.el('AudioCancel').click();
  h.el('MixGain').value = '0'; h.el('MixGain').dispatch('input');
  assert.ok(h.field('AddCaption').disabled);
  h.el('MixCancel').click();
  h.el('Out').value = '46'; h.el('Out').dispatch('input');
  assert.ok(h.field('AddImage').disabled);
  h.el('Reset').click();
  assert.ok(!h.field('AddImage').disabled);
  assert.equal(h.edits.length,0);
});

test('stale media must be selected again and historical or stale plans remain read-only', async t => {
  const updated = 'sha256:' + 'b'.repeat(64);
  const h = await setup(t,{ base:picture, media:[{ ...image, revision:updated }] });
  assert.equal(h.field('Asset').value,'');
  assert.ok(h.field('AddVideo').disabled);
  assert.ok(!h.field('AddText').disabled);
  h.set('Opacity',55);
  assert.ok(h.field('Apply').disabled);
  h.set('Asset','map');
  h.click('Apply');
  assert.equal(h.rows()[0].assetRevision,updated);
  const prior = h.field('Remove');
  h.el('Version').value = 'C001'; h.el('Version').dispatch('change');
  for (const id of ['AddCaption','AddImage','Start','Asset','Opacity','Apply','Remove','AtPlayhead']) assert.ok(h.field(id).disabled,id);
  prior.click(); h.click('Remove');
  assert.equal(h.edits.length,1);
  assert.equal(picture.layers[0].assetRevision,revision);
  const stale = await setup(t,{ base:picture, fingerprint:updated });
  assert.ok(stale.field('AddCaption').disabled);
  assert.ok(stale.field('Remove').disabled);
});

test('moving to the playhead keeps duration and tails beyond the picture editable', async t => {
  const h = await setup(t,{ base:caption });
  h.el('Clip1').click();
  h.el('Scrub').value = '68'; h.el('Scrub').dispatch('input');
  h.click('AtPlayhead');
  assert.equal(h.field('Start').value,'140');
  assert.equal(h.field('End').value,'175');
  h.click('Apply');
  assert.equal(h.field('Lanes').dataset.truncated,'true');
  assert.match(h.field('Hint').textContent,/31/);
  h.set('Start',144); h.click('Apply');
  assert.ok(h.field('Locate').disabled);
  assert.equal(h.rows()[0].endFrame,175);
  const raw = await readFile(new URL('../../web/modules/app-film-layers.js',import.meta.url),'utf8');
  for (const [, key] of raw.matchAll(/'([^'\n]*[\u4e00-\u9fff][^'\n]*)'/g)) {
    assert.ok(en[key], 'en ' + key); assert.ok(ja[key], 'ja ' + key);
  }
});

test('a position-only edit preserves authored CRLF, color spelling and the previous version', async t => {
  const text = 'A\r\nB', color = '#AABBCC';
  const base = editFilmLayer(cut, { ...newFilmLayer('text',0,8,episode), text, color }, { assets });
  const h = await setup(t,{ base });
  assert.equal(h.field('Text').value,'A\nB');
  h.field('Color').value = color.toLowerCase();
  h.set('X',0); h.click('Apply');
  assert.deepEqual(h.rows(),[{ ...base.layers[0], x:0 }]);
  assert.equal(base.layers[0].x,5);
});
