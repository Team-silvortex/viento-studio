import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dialogHarness } from './dialog-harness.mjs';
import { newFilmEpisode, newFilmShot, newFilmCue } from '../../engine/film-episode.mjs';
import { createFilmCut } from '../../engine/film-timeline.mjs';
import { editFilmAudio, filmAudioClips } from '../../engine/film-audio-tracks.mjs';
import { setupFilmTimeline } from '../../web/modules/app-film-timeline.js';
import en from '../../web/i18n/en.js';
import ja from '../../web/i18n/ja.js';

const revision = 'sha256:' + '7'.repeat(64);
const audio = { kind: 'audio', name: 'Theme', id: 'bell', revision };
const assets = [audio, { ...audio, id:'other' }, { ...audio, id:'image', kind:'image' }];
const plan = { ...newFilmEpisode(), shots:[newFilmShot('S1'),newFilmShot('S2')] };
const handoff = { episode:plan, fingerprint:revision };
const cut = createFilmCut(handoff, { assets }, { numerator:24, denominator:1 });
const withTrack = editFilmAudio(cut, { type:'put', id:'', assetId:'bell', kind:'music', startFrame:60, sourceIn:5,
  sourceOut:30, gainPercent:90, fadeInMs:30, fadeOutMs:50, muted:false }, { assets }, plan);

async function setup(t, { base=cut, media=assets, episode=plan, fingerprint=revision } = {}) {
  const { document } = await dialogHarness('app-scene-behavior-references');
  const container = document.createElement('section');
  document.body.append(container);
  const edits = [], pending = [];
  let lang = {};
  const api = setupFilmTimeline({ container, episode:{ ...episode, cuts:[base] }, directory:{ assets:media },
    handoff:{ episode, fingerprint },
    translate:(key,...args) => (lang[key] || key).replace(/\{(\d+)\}/g, (_,i) => args[i]),
    onChange:value => edits.push(value), onPending:(flag,kind) => pending.push(flag ? kind : false) });
  t.after(() => api.dispose());
  const el = id => container.querySelector('#filmCut' + id);
  const field = id => el('Audio' + id);
  const set = (id, value) => {
    const input = field(id);
    if (input.type === 'checkbox') { input.checked = value; input.dispatch('change'); }
    else { input.value = String(value); input.dispatch(input.tagName === 'SELECT' ? 'change' : 'input'); }
  };
  field('Open').click();
  return { el, field, set, container, pending, click:id => field(id).click(), edits,
    locale(next) { lang = next; api.refresh(); } };
}

test('new audio starts at the playhead, stays independent of picture edits and follows normal undo', async t => {
  const h = await setup(t);
  const scrub = h.el('Scrub');
  scrub.value = '63'; scrub.dispatch('input');
  h.click('Add');
  assert.equal(h.field('Start').value, '63');
  assert.equal(h.field('Asset').children.length, 3);
  assert.match(h.field('Asset').children[1].textContent, /bell/);
  h.set('Kind','music'); h.set('In',1); h.set('Out',21); h.set('Gain',70);
  h.set('FadeIn',25); h.set('FadeOut',50);
  h.click('Apply');
  assert.deepEqual(h.pending, ['audio',false]);
  const [clip] = filmAudioClips(h.edits.at(-1));
  assert.deepEqual(clip, { id:'A001', kind:'music', trackMuted:false, assetId:'bell', assetRevision:revision,
    startFrame:63, sourceIn:1, sourceOut:21, endFrame:83, gainPercent:70, muted:false, fadeInMs:25, fadeOutMs:50 });
  assert.equal(h.field('List').value,'A001');
  h.el('Down').click();
  assert.deepEqual(filmAudioClips(h.edits.at(-1)), [clip]);
  h.el('Undo').click();
  h.click('Locate');
  assert.equal(h.container.querySelector('#filmPlayBar').dataset.frame,'63');
  h.click('Remove');
  assert.equal(h.edits.at(-1).audioTracks,undefined);
  h.el('Undo').click();
  assert.equal(h.field('List').value,'A001');
  assert.equal(h.field('FadeOut').value,'50');
  assert.equal(cut.audioTracks,undefined);
});

test('unapplied audio, cue mixing and picture trim cannot replace each other', async t => {
  const episode = { ...plan, cues:[{ ...newFilmCue('cue'), shotId:'S1', assetId:'bell' }] };
  const h = await setup(t, { episode, base:withTrack });
  h.el('MixOpen').click();
  h.set('Out','');
  const input = h.field('Out');
  input.focus();
  for (const locale of [en,ja,{}]) {
    h.locale(locale);
    assert.equal(input.ownerDocument.activeElement,input);
    assert.equal(input.value,'');
    assert.equal(input.getAttribute('aria-invalid'),'true');
    for (const id of ['Apply','Locate','Remove','Add','MuteMusic','List','Open']) assert.ok(h.field(id).disabled,id);
    for (const id of ['Clip0','Clip1','In','Out','Split','SetIn','Generate','Version','MixGain']) assert.ok(h.el(id).disabled,id);
    assert.ok(h.container.querySelector('#filmPlayToggle').disabled);
  }
  h.set('Out',6); h.set('FadeOut',12);
  assert.ok(h.field('Apply').disabled);
  h.set('FadeOut',11);
  assert.ok(!h.field('Apply').disabled);
  h.click('Cancel');
  assert.equal(h.field('Out').value,'30');
  h.el('MixGain').value = '0'; h.el('MixGain').dispatch('input');
  assert.ok(h.field('Add').disabled);
  h.el('MixCancel').click();
  assert.ok(!h.field('Add').disabled);
  h.el('Out').value = '10'; h.el('Out').dispatch('input');
  assert.ok(h.field('Gain').disabled);
  h.el('Reset').click();
  h.click('Add'); h.click('Cancel');
  assert.equal(h.field('List').value,'A001');
  assert.equal(h.edits.length,0);
});

test('same-lane overlaps stack, track mute is separate and past-picture tails remain editable', async t => {
  const h = await setup(t, { base:withTrack });
  h.click('Add'); h.set('Kind','music'); h.set('Start',65);
  h.set('Out',100); h.set('Muted',true); h.click('Apply');
  assert.equal(h.field('List').value,'A002');
  assert.notEqual(h.field('ClipA001').style.top,h.field('ClipA002').style.top);
  assert.equal(h.field('Lanes').dataset.truncated,'true');
  assert.match(h.field('Hint').textContent,/21/);
  h.click('MuteMusic');
  assert.deepEqual(filmAudioClips(h.edits.at(-1)).map(c => [c.id,c.muted,c.trackMuted]),
    [['A001',false,true],['A002',true,true]]);
  h.click('ClipA001');
  assert.equal(h.field('Start').value,'60');
  h.set('List','A002');
  h.set('Start',144); h.click('Apply');
  assert.ok(h.field('Locate').disabled);
  assert.equal(h.field('Start').value,'144');
  h.set('Kind','ambient'); h.click('Apply');
  assert.equal(h.field('MuteAmbient').getAttribute('aria-pressed'),'false');
  assert.equal(h.field('MuteMusic').getAttribute('aria-pressed'),'true');
  assert.equal(withTrack.audioTracks[0].muted,false);
});

test('replacing stale registrations requires explicit selection, with old history always read-only', async t => {
  const updated = 'sha256:' + '8'.repeat(64);
  const h = await setup(t,{ base:withTrack, media:[{ ...audio,revision:updated }] });
  assert.equal(h.field('Asset').value,'');
  assert.ok(h.field('Apply').disabled);
  h.set('Asset','bell');
  h.click('Apply');
  assert.equal(filmAudioClips(h.edits.at(-1))[0].assetRevision,updated);
  const prior = h.field('Remove');
  h.el('Version').value = 'C001'; h.el('Version').dispatch('change');
  for (const id of ['Add','Start','Asset','MuteMusic','Muted','Apply','Remove','AtPlayhead']) assert.ok(h.field(id).disabled,id);
  prior.click(); h.click('Remove');
  assert.equal(h.edits.length,1);
  assert.equal(filmAudioClips(withTrack)[0].assetRevision,revision);
  const stale = await setup(t,{ base:withTrack, fingerprint:updated });
  assert.ok(stale.field('Add').disabled);
  assert.ok(stale.field('Remove').disabled);
});

test('recording absence and voice/music policy are reflected in controls and all labels are translated', async t => {
  const empty = await setup(t,{ media:[] });
  assert.ok(empty.field('Add').disabled);
  assert.match(empty.field('Hint').textContent,/素材管理/);
  const h = await setup(t,{ episode:{ ...plan, noVoice:true, noMusic:true } });
  h.click('Add');
  assert.equal(h.field('Kind').value,'ambient');
  assert.ok(h.field('Kind').children[0].disabled);
  assert.ok(h.field('Kind').children[1].disabled);
  const raw = await readFile(new URL('../../web/modules/app-film-audio-tracks.js',import.meta.url),'utf8');
  for (const [, key] of raw.matchAll(/'([^'\n]*[\u4e00-\u9fff][^'\n]*)'/g)) {
    assert.ok(en[key], 'en ' + key); assert.ok(ja[key], 'ja ' + key);
  }
});

test('horizontal drag stages a snapped start only on release, preserving undo and cancellation', async t => {
  const h = await setup(t, { base:withTrack });
  const tile = h.field('ClipA001');
  tile.parentElement.getBoundingClientRect = () => ({ width:720 });
  tile.setPointerCapture = () => {};
  const send = (type,x,id=1) => tile.dispatch('pointer'+type,{button:0,pointerId:id,clientX:x});
  const left = tile.style.left;
  send('down',300); send('move',315); send('up',315,2);
  assert.equal(h.field('Start').value,'60');
  assert.notEqual(tile.style.left,left);
  send('cancel',315); send('up',315);
  assert.equal(tile.style.left,left);
  assert.equal(h.field('Start').value,'60');
  send('down',300); send('move',317); send('up',317);
  assert.equal(h.field('Start').value,'63');
  assert.ok(h.el('Version').disabled);
  h.click('Cancel');
  assert.equal(h.field('Start').value,'60');
  assert.equal(tile.style.left,left);
  send('down',300); send('up',-300);
  assert.equal(h.field('Start').value,'0');
  assert.equal(h.edits.length,0);
  h.click('Apply');
  assert.equal(filmAudioClips(h.edits[0])[0].startFrame,0);
  h.el('Undo').click();
  assert.equal(h.field('Start').value,'60');
  h.el('Version').value='C001'; h.el('Version').dispatch('change');
  assert.ok(!h.field('ClipA001').classList.contains('audio-movable'));
});
