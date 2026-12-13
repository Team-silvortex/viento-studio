import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { readFilmEpisode, serializeFilmEpisode } from '../../engine/film-episode.mjs';
import { addFilmReview, currentFilmReview, filmTimelineFingerprint, prepareFilmHandoff } from '../../engine/film-handoff.mjs';
import { compareFilmReviews, filmReviewHistory, prepareFilmDelivery } from '../../engine/film-delivery.mjs';

const rev = n => 'sha256:' + String(n).repeat(64);
const example = JSON.parse(await readFile(new URL('../../docs/test-results/film-motion/EP01-C006-timeline.json', import.meta.url)));
const invalid = { errorCode: 'film_delivery_invalid' }, conflict = { errorCode: 'film_delivery_conflict' };
const ineligible = { errorCode: 'film_delivery_ineligible' };
function fixture(storyboard = false) {
  const { episode, references, cut } = structuredClone(example);
  episode.reviews = [];
  if (!storyboard) episode.cuts = [{ ...cut, id: 'C001', parentId: '' }];
  const assets = references.filter(row => row.kind);
  for (const [i, id] of ['old', 'new', 'copy'].entries()) assets.push({
    id, name: 'Film', kind: 'video', path: id + '.mp4', revision: rev(i === 0 ? 1 : 2),
  });
  const directory = { documents: references.filter(row => row.type), assets, sourceRevision: rev(9),
    get content() { return JSON.stringify(episode); } };
  async function record(decision, assetId = 'new', notes = 'OK') {
    const fingerprint = episode.cuts ? await filmTimelineFingerprint(episode.cuts.at(-1))
      : (await prepareFilmHandoff(directory.content, directory)).fingerprint;
    const entry = await addFilmReview(directory.content, directory, { assetId, fingerprint, decision,
      silent: notes, sound: notes, url: decision === 'published' ? 'https://example.org/show' : '' });
    episode.reviews.push(entry);
    return entry;
  }
  return { directory, episode, record };
}

test('match historical fingerprints even after a recut, distinguish edits from re-registered bytes', async () => {
  const { directory, episode, record } = fixture();
  await record('candidate', 'old');
  await record('candidate');
  await record('candidate', 'copy');
  const cut = structuredClone(episode.cuts[0]);
  cut.clips.at(-1).sourceOut--;
  episode.cuts.push({ ...cut, id: 'C002', parentId: 'C001' });
  await record('candidate');
  const history = await filmReviewHistory(episode, directory);
  assert.deepEqual(history.map(row => row.cutId), ['C001','C001','C001','C002']);
  assert.deepEqual(history.map(row => row.current), [false,false,false,true]);
  assert.ok(history.every(row => row.available && row.name === 'Film'));
  const { sameMovie, sameEdit } = await compareFilmReviews(episode, directory, 0, 1);
  assert.ok(sameEdit && !sameMovie);
  const copy = await compareFilmReviews(episode, directory, 2, 3);
  assert.ok(copy.sameMovie && !copy.sameEdit);
  for (const index of [0, -1, 4, .5, '1', null]) {
    await assert.rejects(compareFilmReviews(episode, directory, 0, index), invalid);
  }
  directory.assets.find(row => row.id === 'old').revision = rev(4);
  directory.documents.length = 0;
  const removed = await filmReviewHistory(episode, directory);
  assert.ok(removed.every(row => !row.current));
  assert.equal(removed[0].available, false);
  assert.equal(removed[0].cutId, 'C001');
  await assert.rejects(compareFilmReviews(episode, directory, 0, 3), conflict);
});

test('package only the latest explicit candidate cycle, for timelines and storyboard-only episodes', async () => {
  for (const storyboard of [true, false]) {
    const { directory, episode, record } = fixture(storyboard);
    await assert.rejects(prepareFilmDelivery(directory), ineligible);
    await record('candidate', 'old', 'private prior review');
    await record('candidate');
    await record('approved');
    await assert.rejects(prepareFilmDelivery(directory), ineligible);
    for (const [i, stage] of ['master','authorized','published'].entries()) {
      await record(stage);
      const before = directory.content;
      const plan = await prepareFilmDelivery(directory);
      assert.equal(plan.receipt.decision, stage);
      assert.equal(plan.manifest.decision, stage);
      assert.equal(plan.manifest.sourceRevision, rev(9));
      assert.equal(plan.manifest.assetRevision, rev(2));
      assert.equal(plan.manifest.fingerprint, plan.handoff.fingerprint);
      assert.equal(plan.manifest.reviewCount, i + 3);
      assert.equal(plan.manifest.cutId, storyboard ? '' : 'C001');
      assert.equal(plan.manifest.plan, storyboard ? 'handoff.json' : 'timeline.json');
      assert.deepEqual(plan.chain, episode.reviews.slice(1));
      assert.ok(!JSON.stringify(plan).includes('private prior review'));
      assert.equal(directory.content, before);
    }
    await record('candidate', 'old');
    await assert.rejects(prepareFilmDelivery(directory), ineligible);
  }
});

test('a partial, mixed or edited review chain cannot advance or qualify a delivery', async () => {
  const { directory, episode, record } = fixture();
  for (const stage of ['candidate', 'approved', 'master']) await record(stage);
  const { handoff } = await prepareFilmDelivery(directory);
  const saved = structuredClone(episode.reviews);
  for (const damage of [
    rows => rows.shift(), rows => rows.splice(1, 1), rows => { rows[1].version = 'v2'; },
    rows => { rows[1].silent = ' '; }, rows => { rows[1].sound = ''; },
    rows => { rows[1].assetId = 'copy'; }, rows => { rows[0].assetRevision = rev(3); },
    rows => { rows[1].fingerprint = rev(1); }, rows => { rows[1].sources.pop(); },
    rows => { rows[0].sources[0].revision = rev(4); }, rows => { rows[2].url = 'https://example.org'; },
  ]) {
    episode.reviews = structuredClone(saved);
    damage(episode.reviews);
    assert.equal(currentFilmReview(episode, handoff, directory), null);
    await assert.rejects(prepareFilmDelivery(directory), conflict);
    await assert.rejects(record('authorized'), { reason:'sequence' });
  }
  episode.reviews = saved;
  episode.cuts[0].clips.at(-1).sourceOut--;
  await assert.rejects(prepareFilmDelivery(directory), conflict);
  episode.cuts[0].clips.at(-1).sourceOut++;
  directory.documents[0].revision = rev(5);
  await assert.rejects(prepareFilmDelivery(directory), conflict);
  await assert.rejects(prepareFilmDelivery({ ...directory, content:'{}' }), invalid);
});

test('structured recording appends one receipt without rewriting old tokens, shot text, BOM or line endings', async () => {
  const { episode, record } = fixture();
  await record('candidate');
  const before = '\uFEFF' + JSON.stringify(episode, null, 2).replaceAll('\n','\r\n')
    .replace('"OK"', '"O\\u004b"').replace('1080,','1.08e3,') + '\r\n';
  await record('approved');
  const next = serializeFilmEpisode(before, episode);
  assert.deepEqual(readFilmEpisode(next), episode);
  const end = before.indexOf('\r\n  ],\r\n  "cuts"');
  assert.ok(end > 0);
  assert.ok(next.startsWith(before.slice(0, end) + ',\r\n'));
  assert.ok(next.endsWith(before.slice(end)));
  episode.reviews[0].sound = 'rewritten';
  assert.throws(() => serializeFilmEpisode(before, episode), { reason:'parent' });
});
