import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dialogHarness } from './dialog-harness.mjs';
import { newFilmEpisode, newFilmShot, newFilmCue, inspectFilmEpisode } from '../../engine/film-episode.mjs';
import { setupFilmEpisodeForm } from '../../web/modules/app-film-episode-form.js';
import en from '../../web/i18n/en.js';
import ja from '../../web/i18n/ja.js';

const revision = 'sha256:' + '1'.repeat(64);
const directory = {
  documents: ['scene', 'character', 'prop', 'location', 'document'].map(type => ({ id: type, type, name: type, revision })),
  assets: ['image', 'video', 'audio'].map(kind => ({ id: kind, kind, name: '<b>Test</b>', revision })),
};

async function fixture(t, initial = {}) {
  const { document } = await dialogHarness('app-scene-behavior-references');
  const episode = Object.assign(newFilmEpisode(), initial);
  const container = document.createElement('section');
  document.body.append(container);
  let count = 0, language = {};
  const api = setupFilmEpisodeForm({ container, episode, directory,
    translate: (key, ...args) => (language[key] || key).replace(/\{(\d+)\}/g, (_, i) => args[i]),
    onChange: () => { count++; } });
  t.after(() => api.dispose());
  const el = id => container.querySelector('#filmEdit' + id);
  function set(id, value) {
    const field = el(id);
    if (typeof value === 'boolean') field.checked = value;
    else field.value = value;
    field.dispatch(field.tagName === 'SELECT' || field.type === 'checkbox' ? 'change' : 'input');
  }
  return { document, container, episode, set, el, api, changes: () => count, click: id => el(id).click(),
    language(next) { language = next; api.refresh(); } };
}

test('a single episode needs no series and picks document and asset references by identity', async t => {
  const { episode, set, el, click, changes, container } = await fixture(t);
  assert.equal(el('SeriesId').value, '');
  assert.equal(el('Width').value, '1080');
  set('Title', 'The crossing');
  set('LeadId', 'character');
  click('ShotsTab'); assert.equal(changes(), 2);
  click('AddShot');
  assert.equal(el('ShotId').value, 'S01');
  assert.equal(el('ShotRequired').checked, true);
  assert.deepEqual(el('ShotSceneId').children.map(option => option.value), ['', 'scene']);
  assert.deepEqual(el('ShotAssetId').children.map(option => option.value), ['', 'image', 'video']);
  assert.notEqual(el('ShotAssetId').children[1].textContent, el('ShotAssetId').children[2].textContent);
  assert.equal(container.querySelector('b'), null);
  set('ShotSceneId', 'scene'); set('ShotPropId', 'prop'); set('ShotLocationId', 'location');
  set('ShotAction', 'Turn the sign'); set('ShotResult', 'The arrow points left');
  set('ShotDialogue', 'The way out\n→'); set('ShotSpeakerId', 'character');
  set('ShotAssetId', 'image'); set('ShotAssetId', 'video'); set('ShotAssetId', 'image');
  assert.deepEqual(episode.assets.map(row => row.assetId), ['image', 'video']);
  assert.equal(episode.shots[0].dialogue, 'The way out\n→');
  click('CuesTab');
  set('NoVoice', true);
  click('AddCue');
  assert.equal(el('CueShotId').value, 'S01');
  assert.deepEqual(el('CueAssetId').children.map(option => option.value), ['', 'audio']);
  set('CueKind', 'foley'); set('CueAssetId', 'audio'); set('CueStartMs', '100'); set('CueEndMs', '600');
  assert.equal(episode.cues[0].startMs, 100);
  assert.equal(episode.noVoice, true);
  assert.deepEqual(episode.assets.map(row => row.assetId), ['image', 'video', 'audio']);
  click('AssetsTab'); set('AssetList', '2'); set('AssetVersion', 'v2');
  set('AssetOrigin', 'Recorded on location'); set('AssetUsage', 'All episodes');
  assert.equal(episode.assets[2].version, 'v2');
  assert.deepEqual(inspectFilmEpisode(episode, directory).issues, []);
});

test('adjacent shot moves preserve identity and cue links and retired controls are inert', async t => {
  const h = await fixture(t);
  h.click('ShotsTab'); h.click('AddShot');
  const first = h.episode.shots[0], retired = h.el('ShotAction');
  h.set('ShotAction', 'Look up');
  h.click('AddShot');
  assert.equal(h.el('ShotDown').disabled, true);
  h.click('CuesTab'); h.click('AddCue');
  const cue = h.episode.cues[0];
  h.click('ShotsTab'); h.click('ShotUp');
  assert.equal(h.el('ShotList').value, '0');
  assert.equal(h.el('ShotId').value, 'S02');
  assert.equal(h.el('ShotUp').disabled, true);
  assert.equal(h.episode.shots[1], first);
  assert.equal(cue.shotId, 'S02');
  const n = h.changes();
  retired.value = 'old'; retired.dispatch('input');
  h.el('ShotUp').dispatch('click');
  assert.equal(h.changes(), n);
  assert.equal(first.action, 'Look up');
  h.click('ShotDown');
  assert.equal(h.episode.shots[0], first);
  h.click('ShotRemove'); h.click('ShotKeep');
  assert.equal(h.changes(), n + 1);
  h.click('ShotRemove'); h.click('ShotConfirmRemove');
  assert.equal(h.episode.shots.length, 1);
  h.click('AddShot');
  assert.equal(h.el('ShotId').value, 'S03', 'avoid attaching a stale cue to a new shot');
  h.click('CuesTab');
  assert.equal(h.el('CueShotId').value, 'S02');
  assert.match(h.el('CueShotId').textContent, /引用失效/);
  assert.ok(inspectFilmEpisode(h.episode, directory).issues.some(issue => issue.code === 'shot'));
  const late = h.el('AddCue');
  h.api.dispose(); late.click();
  assert.equal(h.episode.cues.length, 1);
});

test('missing references and incomplete durations survive locale and section changes', async t => {
  const shot = { ...newFilmShot('S03'), sceneId: 'missing', assetId: 'gone' };
  const h = await fixture(t, { shots: [shot] });
  h.click('ShotsTab');
  assert.equal(h.el('ShotSceneId').value, 'missing');
  assert.equal(h.el('ShotAssetId').value, 'gone');
  assert.equal(h.changes(), 0);
  h.set('ShotDurationMs', '');
  const duration = h.el('ShotDurationMs');
  duration.focus();
  for (const language of [en, ja, {}]) {
    h.language(language);
    assert.equal(h.el('ShotDurationMs'), duration);
    assert.equal(h.document.activeElement, duration);
    assert.equal(duration.value, '');
    assert.equal(duration.getAttribute('aria-invalid'), 'true');
    assert.equal(h.el('ShotSceneId').value, 'missing');
  }
  h.click('EpisodeTab'); h.click('ShotsTab');
  assert.equal(h.el('ShotDurationMs').value, '');
  assert.equal(h.changes(), 1);
  h.set('ShotDurationMs', '30001');
  assert.equal(shot.durationMs, 30001);
  assert.equal(h.el('Jump0').style.flexGrow, '30001');
  assert.equal(h.el('Time').dataset.over, 'true');
  h.set('ShotDurationMs', '30000');
  assert.equal(h.el('Time').dataset.over, 'false');
});

test('row limits and invalid imported choices are visible and never mutate during rendering', async t => {
  const shots = Array.from({ length: 256 }, (_, index) => newFilmShot('s' + index));
  const cues = Array.from({ length: 512 }, (_, index) => newFilmCue('c' + index));
  cues[0].kind = 'other';
  const h = await fixture(t, { shots, cues });
  h.click('ShotsTab'); assert.equal(h.el('AddShot').disabled, true);
  h.click('CuesTab'); assert.equal(h.el('AddCue').disabled, true);
  assert.equal(h.el('CueKind').value, 'other');
  assert.match(h.el('CueKind').textContent, /引用失效/);
  assert.equal(h.changes(), 0);
});

test('episode planning strings are available in English and Japanese', async () => {
  const source = await readFile(new URL('../../web/modules/app-film-episode-form.js', import.meta.url), 'utf8');
  for (const [, key] of source.matchAll(/'([^'\n]*[\u4e00-\u9fff][^'\n]*)'/g)) {
    assert.ok(en[key], 'en ' + key); assert.ok(ja[key], 'ja ' + key);
  }
});
