import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dialogHarness } from './dialog-harness.mjs';
import { newFilmEpisode, newFilmShot, newFilmCue } from '../../engine/film-episode.mjs';
import { createFilmCut } from '../../engine/film-timeline.mjs';
import { setupFilmTimeline } from '../../web/modules/app-film-timeline.js';
import en from '../../web/i18n/en.js';
import ja from '../../web/i18n/ja.js';

const revision = 'sha256:' + '9'.repeat(64), changed = 'sha256:' + 'a'.repeat(64);
const image = 'e0a73dbc-095b-4361-9ddb-1e07508bd6a7', video = '2e3c510b-e58a-4fd7-8756-31411f60af4a';
const directory = { assets: [
  { id: image, name: 'Image', kind: 'image', revision },
  { id: video, name: 'Video', kind: 'video', revision },
  { id: 'audio', name: 'Audio', kind: 'audio', revision },
] };
const episode = {
  ...newFilmEpisode(),
  shots: [{ ...newFilmShot('A'), action: '<em>Wait</em>' }, { ...newFilmShot('B'), assetId: image }],
  cues: [{ ...newFilmCue('cue'), shotId: 'A', startMs: 0, endMs: 500 }],
};
const handoff = { episode, fingerprint: revision };
const cut = createFilmCut(handoff, directory, { numerator: 24, denominator: 1 });

async function setup(t, cuts = [], plan = handoff) {
  const { document } = await dialogHarness('app-scene-behavior-references');
  const container = document.createElement('section');
  document.body.append(container);
  const edits = [], pending = [], history = [];
  let lang = {};
  const api = setupFilmTimeline({ container, episode: { ...plan.episode, cuts }, directory, handoff: plan,
    translate: (key, ...args) => (lang[key] || key).replace(/\{(\d+)\}/g, (_, i) => args[i]),
    onChange: item => edits.push(item), onPending: flag => pending.push(flag), onHistory: flag => history.push(flag) });
  t.after(() => api.dispose());
  const el = id => container.querySelector('#filmCut' + id);
  function set(id, value) {
    const control = el(id);
    control.value = String(value);
    control.dispatch(control.tagName === 'SELECT' ? 'change' : 'input');
  }
  return { container, el, set, click: id => el(id).click(), dispose: api.dispose, edits, pending, history,
    locale(next) { lang = next; api.refresh(); } };
}

test('generation requires an explicit action and undo can return to an episode with no cuts', async t => {
  const h = await setup(t);
  assert.equal(h.el('Track'), null);
  assert.equal(h.el('Rate').value, '24/1');
  h.set('Rate', '30000/1001');
  h.locale(en);
  assert.equal(h.edits.length, 0);
  h.click('Generate');
  assert.deepEqual(h.edits[0].rate, { numerator: 30000, denominator: 1001 });
  assert.deepEqual(h.edits[0].clips.map(c => c.sourceOut), [90, 90]);
  assert.equal(h.el('Clip0').getAttribute('aria-pressed'), 'true');
  assert.match(h.el('Preview').textContent, /<em>Wait/);
  assert.equal(h.el('Preview').querySelector('em'), null);
  assert.equal(h.el('Up').disabled, true);
  h.click('Undo');
  assert.equal(h.edits.at(-1), null);
  assert.equal(h.el('Track'), null);
  h.click('Redo');
  assert.equal(h.el('Track').children.length, 2);
  h.click('Clip1');
  assert.equal(h.el('Preview').querySelector('img').src, '/asset-files/' + image);
  assert.equal(h.el('Down').disabled, true);
  assert.equal(h.edits.length, 3);
});

test('incomplete trims block other operations, preserve focus and can be reset across locale changes', async t => {
  const h = await setup(t, [cut]);
  const input = h.el('Out');
  h.set('Out', '');
  input.focus();
  for (const language of [ja, en, {}]) {
    h.locale(language);
    assert.equal(input, h.el('Out'));
    assert.equal(input.ownerDocument.activeElement, input);
    assert.equal(input.value, '');
    assert.equal(input.getAttribute('aria-invalid'), 'true');
    for (const key of ['Trim', 'Version', 'Generate', 'Split', 'AssetId', 'Clip0', 'Clip1', 'ClipList', 'Down']) assert.ok(h.el(key).disabled, key);
  }
  h.set('Out', 0);
  h.click('Trim'); h.click('Clip1');
  assert.equal(h.edits.length, 0);
  h.click('Reset');
  assert.equal(h.el('Out').value, '72');
  assert.deepEqual(h.pending, [true, false]);
  h.set('In', 12); h.set('Out', 46); h.click('Trim');
  assert.deepEqual(h.pending, [true, false, true, false]);
  assert.deepEqual([h.el('In').value, h.el('Out').value], ['12', '46']);
  assert.ok(h.el('Omitted'));
  h.click('Undo');
  assert.equal(h.el('Omitted'), null);
  assert.equal(h.edits.at(-1), null);
});

test('source scrubbing, split and move keep timeline frame positions and cue ownership aligned', async t => {
  const h = await setup(t, [cut]);
  h.set('At', 72); assert.ok(h.el('Split').disabled);
  h.set('At', 0); assert.ok(h.el('Split').disabled);
  h.set('Scrub', 2); h.click('SetIn');
  h.set('Scrub', 54); h.click('SetLast');
  assert.equal(h.edits.length, 0);
  h.click('Trim');
  assert.deepEqual([h.el('In').value, h.el('Out').value], ['2', '55']);
  h.set('At', 8);
  assert.equal(h.el('Scrub').value, '8');
  h.click('Split');
  assert.equal(h.el('ClipList').value, '1');
  assert.deepEqual([h.el('In').value, h.el('Out').value], ['8', '55']);
  assert.match(h.el('Cues').textContent, /cue · 6–10f/);
  assert.deepEqual(h.el('Track').children.map(c => c.style.flexGrow), ['6', '47', '72']);
  h.click('Down');
  assert.equal(h.el('ClipList').value, '2');
  assert.match(h.el('Cues').textContent, /cue · 78–82f/);
  h.click('Undo'); h.click('Redo');
  assert.equal(h.el('ClipList').value, '2');
  assert.equal(cut.clips.length, 2);
  assert.equal(cut.clips[0].sourceIn, 0);
  assert.equal(episode.shots[0].id, 'A');
  assert.equal(episode.cues[0].startMs, 0);
});

test('read-only history retains the active draft and does not expose edits through stale controls', async t => {
  const h = await setup(t, [cut]);
  h.click('Clip1');
  assert.deepEqual(h.el('AssetId').children.map(opt => opt.value), ['', image, video]);
  h.set('AssetId', video);
  const preview = h.el('Preview').querySelector('video');
  assert.equal(preview.src, '/asset-files/' + video);
  assert.equal(preview.muted, true);
  preview.readyState = 1; preview.duration = 1; preview.dispatch('loadedmetadata');
  assert.equal(h.el('MediaNote').hidden, false);
  h.set('At', 6);
  assert.equal(preview.currentTime, 0.25);
  const prior = h.el('Up');
  h.set('Version', 'C001');
  h.click('Clip1');
  assert.equal(h.el('AssetId').value, image);
  assert.equal(h.el('In').disabled, true);
  for (const key of ['Generate', 'Undo', 'Up', 'SetIn', 'Trim', 'Split', 'AssetId']) assert.ok(h.el(key).disabled, key);
  prior.click(); h.click('Up');
  h.set('Version', 'current');
  assert.deepEqual(h.history, [true, false]);
  assert.equal(h.el('AssetId').value, video);
  assert.equal(h.edits.length, 1);
  h.click('Undo');
  assert.equal(h.edits.at(-1), null);
  h.set('AssetId', '');
  assert.equal(h.el('Redo').disabled, true);
  const late = h.el('Up');
  h.dispose(); late.click();
  assert.equal(h.edits.length, 3);
});

test('changed media must be explicitly rebound and stale storyboard versions can be rebuilt or kept', async t => {
  const old = structuredClone(cut);
  old.clips[1].assetRevision = changed;
  const changedMedia = await setup(t, [old]);
  changedMedia.click('Clip1');
  assert.equal(changedMedia.el('Preview').querySelector('img'), null);
  assert.equal(changedMedia.el('AssetId').value, 'missing');
  changedMedia.set('AssetId', image);
  assert.equal(changedMedia.edits.at(-1).clips[1].assetRevision, revision);
  assert.equal(old.clips[1].assetRevision, changed);

  const h = await setup(t, [cut], { ...handoff, fingerprint: changed });
  assert.equal(h.el('In').disabled, true);
  assert.equal(h.el('Cues'), null);
  assert.equal(h.el('Preview').textContent.includes('Wait'), false);
  h.set('Rate', '30/1');
  h.click('Generate'); h.click('CancelGenerate');
  assert.equal(h.edits.length, 0);
  h.click('Generate'); h.click('ConfirmGenerate');
  assert.equal(h.edits[0].parentId, 'C001');
  assert.equal(h.edits[0].planFingerprint, changed);
  assert.equal(h.el('Out').value, '90');
  h.click('Undo');
  assert.equal(h.edits.at(-1), null);
  assert.equal(h.el('Out').value, '72');
});

test('timeline messages have English and Japanese counterparts', async () => {
  const raw = await readFile(new URL('../../web/modules/app-film-timeline.js', import.meta.url), 'utf8');
  for (const [, key] of raw.matchAll(/'([^'\n]*[\u4e00-\u9fff][^'\n]*)'/g)) {
    assert.ok(en[key], 'en ' + key); assert.ok(ja[key], 'ja ' + key);
  }
});

const recorded = { ...episode, cues: [
  { ...episode.cues[0], id:'talk', assetId:'audio' },
  { ...episode.cues[0], id:'echo', assetId:'audio', startMs:250 },
  { ...episode.cues[0], id:'note' },
] };

test('mix changes lock tentative trims, navigation and playback, then stage exactly one edit', async t => {
  const h = await setup(t, [cut], { ...handoff, episode: recorded });
  const player = id => h.container.querySelector('#filmPlay' + id);
  h.click('MixOpen');
  assert.deepEqual(h.el('MixCue').children.map(opt => opt.value), ['talk','echo']);
  h.set('MixCue', 'echo');
  h.set('MixGain', 201);
  assert.equal(h.el('MixGain').getAttribute('aria-invalid'), 'true');
  h.set('MixGain', '50');
  h.set('MixIn', '250');
  h.set('MixOut', '1');
  h.el('MixIn').focus();
  for (const locale of [en, ja, {}]) {
    h.locale(locale);
    assert.equal(h.el('MixIn').value, '250');
    assert.equal(h.el('MixIn').ownerDocument.activeElement, h.el('MixIn'));
    assert.equal(h.el('MixOut').getAttribute('aria-invalid'), 'true');
    assert.ok(h.el('MixHint').textContent.includes('250'));
    for (const id of ['MixOpen','MixLocate','MixApply','Version','Generate','Undo','MixCue','Clip1','In','Out','SetLast','Split']) {
      assert.ok(h.el(id).disabled, id);
    }
    for (const id of ['Toggle','Seek','Edit']) assert.ok(player(id).disabled, id);
  }
  assert.equal(h.edits.length, 0);
  h.set('MixOut', 0);
  assert.ok(!h.el('MixApply').disabled);
  h.click('MixApply');
  assert.deepEqual(h.pending, [true,false]);
  assert.equal(h.edits.length, 1);
  assert.deepEqual(h.edits[0].mix, [{cueId:'echo', gainPercent:50, muted:false, fadeInMs:250, fadeOutMs:0}]);
  assert.equal(h.el('MixCue').value, 'echo');
  assert.equal(h.el('MixGain').value, '50');
  h.set('MixCue','talk');
  assert.equal(h.el('MixGain').value, '100');
  h.click('Undo');
  assert.equal(h.edits.at(-1), null);
  assert.equal(cut.mix, undefined);
});

test('trimmed-out cues keep their mix through undo and only visible cues can be located', async t => {
  const h = await setup(t, [cut], { ...handoff, episode: recorded });
  h.click('MixOpen');
  h.set('MixIn', 90);
  h.click('MixApply');
  h.set('In', 15);
  for (const id of ['MixGain','MixIn','MixReset','MixLocate','MixCue']) assert.ok(h.el(id).disabled);
  h.click('Trim');
  assert.ok(h.el('MixLocate').disabled);
  assert.match(h.el('MixHint').textContent, /已被裁掉/);
  assert.equal(h.edits.at(-1).mix[0].fadeInMs, 90);
  h.click('Undo');
  assert.ok(!h.el('MixLocate').disabled);
  h.click('MixReset'); h.click('MixCancel');
  assert.equal(h.el('MixIn').value, '90');
  const prior = h.el('MixReset');
  h.set('Version','C001');
  prior.click();
  assert.equal(h.el('MixIn').value, '0');
  assert.ok(h.el('MixReset').disabled);
  h.set('Version','current');
  assert.equal(h.el('MixIn').value, '90');
  h.click('MixReset'); h.click('MixApply');
  assert.equal(h.edits.at(-1).mix, undefined);
});

test('no recorded audio means no mixer, and mixer text has both translations', async t => {
  const h = await setup(t,[cut]);
  assert.equal(h.el('MixOpen'),null);
  const raw = await readFile(new URL('../../web/modules/app-film-mixer.js', import.meta.url), 'utf8');
  for (const [, key] of raw.matchAll(/'([^'\n]*[\u4e00-\u9fff][^'\n]*)'/g)) {
    assert.ok(en[key], 'en ' + key); assert.ok(ja[key], 'ja ' + key);
  }
});
