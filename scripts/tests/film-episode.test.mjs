import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { newFilmEpisode, newFilmShot, newFilmCue, newFilmAsset, readFilmEpisode, serializeFilmEpisode,
  inspectFilmEpisode, moveFilmShot, FILM_DECISIONS } from '../../engine/film-episode.mjs';
import { prepareFilmHandoff, currentFilmReview, addFilmReview, filmStoryboard } from '../../engine/film-handoff.mjs';
import { createFilmEpisodeService } from '../lib/film-episode-service.mjs';
import en from '../../web/i18n/en.js';
import ja from '../../web/i18n/ja.js';

const rev = c => 'sha256:' + c.repeat(64);
function fixture() {
  const directory = {
    documents: ['scene', 'character', 'prop', 'location', 'document'].map(type => ({ id: type, type, name: type, revision: rev('1') })),
    assets: ['image', 'audio', 'video', 'other'].map(id => ({ id, kind: id === 'other' ? 'video' : id,
      path: id === 'other' ? 'old.mov' : id + '.mp4', revision: rev('2'), name: id })),
  };
  const episode = { ...newFilmEpisode(), title: 'A | B <test>', language: 'en', leadId: 'character',
    shots: ['A', 'B', 'C'].map((id, i) => ({ ...newFilmShot(id), sceneId: 'scene', propId: 'prop',
      durationMs: 1000 * (i + 1), before: 'before', action: 'move', result: 'arrived', assetId: i === 1 ? 'image' : '' })),
    cues: [{ ...newFilmCue('FX'), shotId: 'B', kind: 'foley', assetId: 'audio' }],
    assets: [newFilmAsset('image'), newFilmAsset('audio')] };
  return { episode, directory };
}
test('the actual Shorts template is a clean editable standalone episode', async () => {
  const catalog = JSON.parse(await fs.readFile(new URL('../lib/project-templates.json', import.meta.url)));
  const raw = catalog.presets.find(row => row.packageId === 'org.viento.oc-film.shorts').templates['episode.json'];
  assert.deepEqual(readFilmEpisode(raw), newFilmEpisode());
  assert.equal(serializeFilmEpisode(raw, newFilmEpisode()), raw);
  assert.throws(() => readFilmEpisode(raw.replace('"title"', '"title": "x", "title"')));
  assert.throws(() => readFilmEpisode(raw.replace('30000', '1e999')));
  assert.throws(() => readFilmEpisode(raw.replace('"shots"', '"unsupported"')));
});

test('moving a shot preserves IDs, relative sound cues, props, original tokens and a reversible source', async () => {
  const { episode, directory } = fixture();
  const raw = '\uFEFF' + JSON.stringify(episode, null, 2).replaceAll('\n','\r\n').replace('2000,','2e3,').replace('"B"', '"\\u0042"') + '\r\n';
  const moved = moveFilmShot(raw, 'B', 'down');
  assert.equal(moveFilmShot(moved, 'B', 'up'), raw);
  assert.throws(() => moveFilmShot(moved, 'B', 'down'));
  const handoff = await prepareFilmHandoff(moved, directory);
  assert.deepEqual(handoff.episode.cues, episode.cues);
  assert.deepEqual(handoff.timing.timeline.map(row => [row.shotId, row.startMs, row.endMs]), [['A',0,1000], ['C',1000,4000], ['B',4000,6000]]);
  assert.deepEqual(handoff.references.map(r => r.id), ['audio', 'character', 'image', 'prop', 'scene']);
  assert.equal(handoff.episode.shots[2].propId, 'prop');
  assert.match(filmStoryboard(handoff), /A \\\| B &lt;test&gt;/);
  assert.ok(!filmStoryboard(handoff).includes('<test>'));
  const revised = readFilmEpisode(moved); revised.ending = 'Later.';
  const updated = serializeFilmEpisode(moved, revised);
  assert.equal(updated.replace('"Later."', '""'), moved);
});

test('diagnostics identify individual rows, reject wrong media roles and block broken handoffs without discarding drafts', async () => {
  const { episode, directory } = fixture();
  episode.budgetMs = 2; episode.shots[0].action = ''; episode.shots[0].sceneId = 'character';
  episode.shots[1].id = 'A'; episode.shots[1].result = ' '; episode.shots[1].assetId = 'audio';
  episode.shots[2].required = false; episode.shots[2].action = '';
  episode.cues.push({ ...newFilmCue('FX'), shotId: 'C', endMs: 3001, kind: 'music' }); episode.noMusic = true;
  const raw = JSON.stringify(episode), result = inspectFilmEpisode(readFilmEpisode(raw), directory);
  for (const [code, path] of [['duplicate','/shots/1/id'], ['budget','/budgetMs'], ['document','/shots/0/sceneId'],
    ['action','/shots/0/action'], ['result','/shots/1/result'], ['asset','/shots/1/assetId'], ['shot','/cues/0/shotId'],
    ['duplicate','/cues/1/id'], ['range','/cues/1/endMs'], ['sound','/cues/1/kind']]) {
    assert.ok(result.issues.some(item => item.path === path && item.code === code), path);
  }
  assert.ok(!result.issues.find(item => item.path === '/shots/2/action'));
  await assert.rejects(prepareFilmHandoff(raw, directory), { reason: 'issues' });
  assert.equal(JSON.stringify(episode), raw);
  assert.throws(() => moveFilmShot(raw, 'A', 'down'));
});

test('each review stage is explicit, tied to the exact video and production basis, and previous receipts survive recuts', async () => {
  const { episode, directory } = fixture();
  const render = () => JSON.stringify(episode);
  const first = await prepareFilmHandoff(render(), directory);
  const input = { fingerprint: first.fingerprint, assetId: 'video', decision: 'candidate', silent: 'Readable', sound: 'Clear', url: '' };
  const append = async patch => addFilmReview(render(), directory, { ...input, ...patch });
  await assert.rejects(append({ decision: 'approved' }), { reason: 'sequence' });
  await assert.rejects(append({ assetId: 'other' }), { reason: 'video' });
  await assert.rejects(append({ fingerprint: rev('9') }), { reason: 'version' });
  for (const decision of FILM_DECISIONS) {
    if (decision === 'approved') await assert.rejects(append({ decision, silent: ' ' }), { reason: 'notes' });
    if (decision === 'published') await assert.rejects(append({ decision, url: 'file:///test' }), { reason: 'url' });
    const receipt = await append({ decision, url: decision === 'published' ? 'https://example.org/release' : '' });
    episode.reviews.push(receipt);
    const plan = await prepareFilmHandoff(render(), directory);
    assert.equal(plan.fingerprint, first.fingerprint);
    assert.equal(currentFilmReview(episode, plan, directory), receipt);
    assert.equal(Object.hasOwn(plan.episode, 'reviews'), false);
  }
  const original = render();
  directory.assets[2].revision = rev('4');
  assert.equal(currentFilmReview(episode, first, directory), null);
  directory.assets[2].revision = rev('2');
  for (const [object, key, next] of [[directory.documents[0], 'revision', rev('5')], [directory.assets[0], 'revision', rev('3')],
    [episode, 'version', 'v2'], [episode.shots[1], 'action', 'turn'], [episode.assets[0], 'version', 'v2']]) {
    const old = object[key]; object[key] = next;
    const plan = await prepareFilmHandoff(render(), directory);
    assert.notEqual(plan.fingerprint, first.fingerprint);
    assert.equal(currentFilmReview(episode, plan, directory), null);
    assert.equal(episode.reviews.length, 5);
    object[key] = old;
  }
  assert.equal(render(), original);
  directory.documents[4].revision = rev('6');
  assert.equal((await prepareFilmHandoff(render(), directory)).fingerprint, first.fingerprint);
});

test('the directory reads one saved snapshot with no dependency on an engine, filters missing media and honors cancellation', async () => {
  const id = '00000000-0000-4000-8000-000000000001';
  const doc = { sourcePath: 'documents/episodes/p.json', record: { id, sourcePath: 'documents/episodes/p.json' },
    descriptor: { documentType: 'episode' }, content: JSON.stringify(newFilmEpisode()), sourceRevision: rev('1') };
  const read = createFilmEpisodeService(null, { readSnapshot: async () => ({
    source: { documents: [doc], assets: [{ record: { kind: 'video' }, availability: 'missing' }] },
    projection: { world: { id: 'world', revision: rev('2') }, objects: [] },
  }) });
  const index = await read({ episodeObjectId: null });
  assert.equal(index.content, undefined); assert.deepEqual(index.assets, []);
  assert.equal((await read({ episodeObjectId: id })).content, doc.content);
  await assert.rejects(read({ episodeObjectId: id, extra: 0 }), { statusCode: 400 });
  await assert.rejects(read({ episodeObjectId: id }, { signal: AbortSignal.abort() }), { name: 'AbortError' });
  doc.descriptor.documentType = 'scene';
  await assert.rejects(read({ episodeObjectId: id }), { statusCode: 404 });
});

test('episode host messages have English and Japanese translations', async () => {
  const raw = await fs.readFile(new URL('../../web/modules/app-film-episode.js', import.meta.url), 'utf8');
  for (const [, key] of raw.matchAll(/'([^'\n]*[\u4e00-\u9fff][^'\n]*)'/g)) {
    assert.ok(en[key], key); assert.ok(ja[key], key);
  }
});

test('handoff detects same-size changes to registered MP4 bytes even when the catalog is unchanged', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'film-check-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  await fs.mkdir(path.join(root, 'assets'));
  const file = path.join(root, 'assets/proof.mp4');
  await fs.writeFile(file, 'v1');
  const id = '00000000-0000-4000-8000-000000000001', assetId = '00000000-0000-4000-8000-000000000002';
  const sourcePath = 'documents/episodes/1.json';
  const document = { sourcePath, descriptor: { documentType: 'episode' }, record: { id, sourcePath },
    sourceRevision: rev('1'), content: JSON.stringify(newFilmEpisode()) };
  const video = { availability: 'present-unverified', record: { id: assetId, name: 'Proof', kind: 'video',
    location: { path: 'proof.mp4' }, content: { sha256: createHash('sha256').update('v1').digest('hex') } } };
  const read = createFilmEpisodeService(root, { readSnapshot: async () => ({
    source: { documents: [document], assets: [video] }, projection: { world: { id: 'world', revision: rev('1') }, objects: [] },
  }) });
  const request = { episodeObjectId: id, verifyAssetIds: [assetId] };
  assert.equal((await read(request)).assets.length, 1);
  await fs.writeFile(file, 'v2');
  await assert.rejects(read(request), { errorCode: 'film_episode_conflict' });
  await assert.rejects(read({ ...request, episodeObjectId: null }), { statusCode: 400 });
});
