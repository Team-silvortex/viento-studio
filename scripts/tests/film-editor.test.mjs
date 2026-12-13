import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { newFilmEpisode, newFilmShot, readFilmEpisode } from '../../engine/film-episode.mjs';
import { createFilmCut, editFilmCut, FILM_RATES } from '../../engine/film-timeline.mjs';
import { prepareFilmDelivery } from '../../engine/film-delivery.mjs';
import { filmEditorTarget, prepareFilmEditorAction, resolveFilmEditorAction } from '../../engine/film-editor.mjs';

const stale = { reason:'stale' };
const revision = data => 'sha256:' + createHash('sha256').update(data).digest('hex');
const original = '\uFEFF' + JSON.stringify({ ...newFilmEpisode(), title:'Departure', shots:[
  { ...newFilmShot('S1'), assetId:'still', sceneId:'scene', action:'Move', result:'Arrived' },
] }, null, 2).replaceAll('\n','\r\n').replace('Departure','Depar\\u0074ure') + '\r\n';

function open(content = original) {
  const path = 'episodes/ep.json', version = revision(content);
  const directory = { worldId:'world', revision:revision('world' + content),
    documents:[
      { id:'scene', type:'scene', revision:revision('scene') },
      { id:'ep', type:'episode', sourcePath:path, revision:version },
    ],
    assets:['still', 'replace', 'movie'].map(id => ({ id, kind:id === 'movie' ? 'video' : 'image',
      path:id + (id === 'movie' ? '.mp4' : '.png'), revision:revision(id) })),
  };
  return { directory, episode:readFilmEpisode(content), source:{ path, version, content, baseline:content },
    fresh:{ ...structuredClone(directory), content, sourceRevision:version } };
}

// Send plans through a data boundary, with no browser or in-process callbacks.
const prepare = (action, state) => JSON.parse(JSON.stringify(prepareFilmEditorAction(action, state)));
async function check(state) {
  const { report } = await resolveFilmEditorAction(prepare('check', state), state.fresh);
  return { ...state, report };
}

test('selection, plan and resolution bind the same episode, World, source and media snapshot', async () => {
  const state = open(), { source, directory, fresh } = state;
  assert.equal(filmEditorTarget(source, directory).episodeObjectId, 'ep');
  assert.throws(() => filmEditorTarget({ ...source, path:'other' }, directory), stale);
  assert.throws(() => filmEditorTarget({ ...source, version:revision('old') }, directory), stale);
  const plan = prepare('check', state);
  assert.deepEqual(plan.verifyAssetIds, []);
  for (const change of [{ worldId:'other' }, { revision:'other' }, { content:original + ' ' },
    { sourceRevision:revision('other') }, { assets:fresh.assets.slice(1) }]) {
    await assert.rejects(resolveFilmEditorAction(plan, { ...fresh, ...change }), stale);
  }
  const checked = await check(state);
  const apply = prepare('apply', checked);
  directory.assets[0].revision = revision('new');
  await assert.rejects(resolveFilmEditorAction(apply, { ...fresh, assets:directory.assets }), stale);
  directory.worldId = 'other';
  assert.throws(() => prepare('apply', checked), stale);
});

test('new and unsaved sources support check and draft application without authority to export or record', async () => {
  for (const creating of [true, false]) {
    const state = open();
    state.source.creating = creating;
    state.source.content += ' ';
    if (creating) state.fresh = state.directory;
    const checked = await check(state);
    assert.equal(checked.report.target.episodeObjectId, creating ? null : 'ep');
    assert.equal(checked.report.saved, false);
    assert.ok(checked.report.handoff);
    for (const action of ['board', 'manifest', 'record', 'cut']) assert.throws(() => prepare(action, checked), stale);
    const result = await resolveFilmEditorAction(prepare('apply', checked), state.fresh);
    assert.equal(result.content, original + ' ');
    assert.equal(state.source.baseline, original);
  }
});

test('recoverable issues allow draft application and preserve untouched spelling, BOM and CRLF', async () => {
  const state = open();
  state.episode.version = '';
  const checked = await check(state);
  assert.deepEqual(checked.report.issues, [{ code:'version', path:'/version' }]);
  assert.equal(checked.report.handoff, null);
  const next = await resolveFilmEditorAction(prepare('apply', checked), state.fresh);
  assert.equal(next.content, original.replace('"v1"', '""'));
  assert.equal(state.source.content, original);
  state.episode.title = 'Changed since check';
  assert.throws(() => prepare('apply', checked), stale);
});

async function savedCut() {
  const state = await check(open());
  const draft = createFilmCut(state.report.handoff, state.directory, FILM_RATES[0]);
  const cutDraft = editFilmCut(draft, { type:'replace', clipId:draft.clips[0].id, assetId:'replace' }, state.directory);
  const checked = await check({ ...state, cutDraft });
  const apply = prepare('apply', checked);
  assert.deepEqual(apply.verifyAssetIds, ['replace','still']);
  const next = await resolveFilmEditorAction(apply, state.fresh);
  assert.equal(state.episode.cuts, undefined);
  assert.equal(state.source.content, original);
  return check(open(next.content));
}

test('the current cut and storyboard verify their own media and keep earlier edits intact', async () => {
  const state = await savedCut();
  for (const action of ['board', 'manifest', 'cut']) {
    const plan = prepare(action, state);
    assert.deepEqual(plan.verifyAssetIds, action === 'cut' ? ['replace','still'] : ['still']);
    const result = await resolveFilmEditorAction(plan, state.fresh);
    assert.deepEqual(result.handoff, action === 'cut' ? state.report.timeline : state.report.handoff);
  }
  const cut = state.episode.cuts[0];
  const cutDraft = editFilmCut(cut, { type:'trim', clipId:cut.clips[0].id, sourceIn:1, sourceOut:10 }, state.directory);
  const checked = await check({ ...state, cutDraft });
  assert.throws(() => prepare('cut', checked), stale);
  const next = await resolveFilmEditorAction(prepare('apply', checked), state.fresh);
  const cuts = readFilmEpisode(next.content).cuts;
  assert.deepEqual(cuts[0], cut);
  assert.equal(cuts[1].parentId, 'C001');
  assert.equal(cuts[1].id, 'C002');
  cutDraft.clips[0].shotId = 'missing';
  const bad = await check({ ...state, cutDraft });
  assert.deepEqual(bad.report.issues, [{ code:'cutShot', path:'/cuts/1/clips/0/shotId' }]);
  assert.equal(bad.report.review, null);
  assert.throws(() => prepare('apply', bad), stale);
});

test('a receipt is a proposed append, and delivery is derived only after saving the master', async () => {
  let state = await savedCut();
  for (const decision of ['candidate', 'approved', 'master']) {
    const values = { decision, silent:'Silent', sound:'With sound', assetId:'movie', url:'' };
    const record = prepare('record', { ...state, values });
    assert.deepEqual(record.verifyAssetIds, ['replace','still','movie']);
    values.sound = 'new notes after dispatch';
    const { receipt } = await resolveFilmEditorAction(record, state.fresh);
    assert.equal(receipt.sound, 'With sound');
    assert.equal(state.episode.reviews.length, state.report.history.length);
    const episode = { ...state.episode, reviews:[...state.episode.reviews, receipt] };
    const checked = await check({ ...state, episode, reviewAsset:receipt.assetId });
    assert.equal(checked.report.delivery, undefined);
    assert.equal(checked.report.saved, false);
    const apply = prepare('apply', checked);
    assert.deepEqual(apply.verifyAssetIds, record.verifyAssetIds);
    const { content } = await resolveFilmEditorAction(apply, state.fresh);
    state = await check(open(content));
    assert.equal(state.report.history.at(-1).current, true);
    if (decision !== 'master') assert.equal(state.report.delivery, undefined);
  }
  assert.deepEqual(state.report.delivery, (await prepareFilmDelivery(state.fresh)).manifest);
  state.episode.title = 'Changed storyboard';
  const changed = await check(state);
  assert.equal(changed.report.timeline, null);
  assert.equal(changed.report.delivery, undefined);
  assert.ok(changed.report.history.every(row => !row.current && row.cutId === 'C001' && row.available));
});
