import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { FILM_DELIVERY_PATH, FILM_DELIVERY_MAX_BYTES } from '../../engine/film-delivery.mjs';
import { prepareFilmHandoff, prepareFilmTimeline } from '../../engine/film-handoff.mjs';
import { importFilmResult, createFilmComparison } from '../../web/modules/app-film-delivery.js';
import { configureRequestTransport } from '../../web/modules/app-services.js';
import en from '../../web/i18n/en.js';
import ja from '../../web/i18n/ja.js';

const hash = input => createHash('sha256').update(input).digest('hex');
const stale = { code:'film_render_conflict' };
const fixture = JSON.parse(await readFile(new URL('../../docs/test-results/film-motion/EP01-C006-timeline.json', import.meta.url)));

async function review(tweak) {
  const { episode, cut, references } = structuredClone(fixture);
  const content = JSON.stringify({ ...episode, reviews:[], cuts:[{ ...cut, id:'C001', parentId:'' }] });
  const assets = references.filter(row => row.kind);
  const directory = { content, worldId:'world', revision:'after', sourceRevision:'sha256:' + hash(content),
    documents:references.filter(row => row.type), assets };
  const handoff = await prepareFilmHandoff(content, directory);
  const timeline = await prepareFilmTimeline(handoff, JSON.parse(content).cuts[0], directory);
  const input = { episodeObjectId:'episode', expectedWorldId:'world', expectedRevision:'before',
    sourceRevision:directory.sourceRevision, cutId:'C001', fingerprint:timeline.fingerprint };
  const job = { ...input, jobId:'id', status:'completed', sha256:hash('movie') };
  const result = { assetId:'new-video', assetRevision:'sha256:' + job.sha256, reused:false };
  assets.push({ id:result.assetId, revision:result.assetRevision, name:'Review', path:'media/new.mp4', kind:'video' });
  const controller = new AbortController();
  const requests = [], reads = [];
  const options = { input, job, content, references, signal:controller.signal,
    request:async payload => { requests.push(payload); return result; },
    read:async (id, opts) => { reads.push({id,...opts}); return directory; } };
  tweak?.({ input, job, directory, result, options, controller });
  return { options, directory, requests, reads, result };
}

test('one import refreshes the World and verifies the exact MP4 and every referenced input without recording an approval', async () => {
  const { options, directory, requests, reads, result } = await review();
  const fresh = await importFilmResult(options);
  assert.deepEqual(requests, [{ action:'import', jobId:'id' }]);
  assert.equal(reads.length, 1);
  assert.equal(reads[0].id, 'episode');
  assert.equal(reads[0].signal, options.signal);
  assert.deepEqual(reads[0].verifyAssetIds, directory.assets.map(item => item.id));
  assert.equal(fresh.report.timeline.fingerprint, options.input.fingerprint);
  assert.equal(fresh.report.target.expectedRevision, directory.revision);
  assert.equal(fresh.report.saved, true);
  assert.deepEqual(fresh.report.history, []);
  assert.equal(fresh.directory.revision, 'after');
  assert.equal(fresh.assetId, result.assetId);
  assert.deepEqual(JSON.parse(fresh.directory.content).reviews, []);
  const reuse = await review(({ result, directory }) => { result.reused = true; directory.revision = 'before'; });
  assert.equal((await importFilmResult(reuse.options)).reused, true);
});

test('return to review pins the original selection before registration and rejects a moved source', async () => {
  const { options, result, reads } = await review();
  const ids = options.references.filter(entry => entry.kind).map(entry => entry.id);
  options.request = async () => {
    options.input.episodeObjectId = 'new selection';
    options.input.fingerprint = 'new cut';
    options.references.length = 0;
    return result;
  };
  const { report } = await importFilmResult(options);
  assert.equal(reads[0].id, 'episode');
  assert.deepEqual(reads[0].verifyAssetIds, [...ids, result.assetId]);
  assert.equal(report.target.episodeObjectId, 'episode');
  const moved = await review();
  moved.options.sourcePath = 'episodes/original.json';
  await assert.rejects(importFilmResult(moved.options), stale);
  assert.equal(moved.requests.length, 1);
});

test('stale, incomplete and mismatched render jobs do not dispatch writes', async () => {
  for (const key of ['episodeObjectId','sourceRevision','cutId','fingerprint','status','sha256']) {
    const { options, requests } = await review(({ job }) => { job[key] = 'stale'; });
    await assert.rejects(importFilmResult(options), stale);
    assert.deepEqual(requests, []);
  }
});

test('mismatched assets, owner changes and unknown import outcomes never bind a review or repeat the request', async () => {
  for (const change of [
    ({ directory }) => { directory.worldId = 'other'; },
    ({ directory }) => { directory.content += ' '; },
    ({ directory }) => { directory.sourceRevision = 'changed'; },
    ({ directory }) => { directory.assets.at(-1).path = 'movie.webm'; },
    ({ directory }) => { directory.assets.at(-1).revision = 'sha256:' + hash('other'); },
    ({ directory }) => { directory.assets.pop(); },
    ({ result }) => { result.assetRevision = 'sha256:' + hash('other'); },
    ({ input, job }) => { input.fingerprint = job.fingerprint = 'not the saved cut'; },
  ]) {
    const { options, requests } = await review(change);
    await assert.rejects(importFilmResult(options), stale);
    assert.equal(requests.length, 1);
  }
  let count = 0;
  const { options, reads } = await review(({ options }) => {
    options.request = async () => { count++; throw Error('unknown outcome'); };
  });
  await assert.rejects(importFilmResult(options), /unknown outcome/);
  assert.equal(count, 1);
  assert.deepEqual(reads, []);
  const cancelled = await review(({ options, controller }) => {
    const request = options.request;
    options.request = async args => { controller.abort(); return request(args); };
  });
  await assert.rejects(importFilmResult(cancelled.options), { name:'AbortError' });
  assert.equal(cancelled.requests.length, 1);
  assert.deepEqual(cancelled.reads, []);
});

function comparison() {
  const player = duration => ({ duration, currentTime:0, paused:true,
    play() { this.paused = false; return Promise.resolve(); }, pause() { this.paused = true; } });
  const left = player(10), right = player(5);
  let frame = null, errors = 0, current;
  const monitor = createFilmComparison({ left, right,
    changed(value) { current = value; }, failed() { errors++; },
    schedule(fn) { frame = fn; return 1; }, unschedule() { frame = null; } });
  return { left, right, monitor, tick:() => frame(), state:() => ({ current, frame, errors }) };
}

test('compare by common time, clamp the shorter version, correct drift and listen to only one movie', async () => {
  const { left, right, monitor, tick, state } = comparison();
  assert.ok(left.muted && right.muted);
  monitor.sound('left');
  assert.ok(!left.muted && right.muted);
  monitor.sound('right');
  assert.ok(left.muted && !right.muted);
  monitor.sound('mute');
  assert.ok(left.muted && right.muted);
  monitor.seek(-1);
  assert.equal(left.currentTime, 0);
  monitor.seek(18);
  assert.deepEqual([left.currentTime,right.currentTime], [5,5]);
  await monitor.toggle();
  assert.deepEqual(state().current, { running:true, time:0, duration:5 });
  assert.ok(!left.paused && !right.paused);
  left.currentTime = 2;
  tick();
  assert.equal(right.currentTime, 2);
  await monitor.toggle();
  assert.ok(left.paused && right.paused);
  monitor.seek(3.456);
  assert.equal(left.currentTime, right.currentTime);
  await monitor.toggle();
  right.ended = true;
  tick();
  assert.ok(left.paused && right.paused);
  assert.equal(state().frame, null);
  assert.deepEqual(state().current, { running:false, time:5, duration:5 });
});

test('a failed comparison pauses both monitors and a late rejection after disposal is ignored', async () => {
  const { left, right, monitor, state } = comparison();
  right.play = async () => { throw Error('denied'); };
  await monitor.toggle();
  assert.ok(left.paused && right.paused);
  assert.equal(state().errors, 1);
  assert.equal(state().frame, null);
  const pending = monitor.toggle();
  monitor.pause();
  await pending;
  assert.equal(state().errors, 1);
  assert.equal(state().frame, null);
});

test('authenticated delivery verifies a bounded ZIP body, digest and response type before creating a download', async t => {
  globalThis.location = { href:'http://127.0.0.1/web/' };
  globalThis.document = { getElementById:() => null, querySelectorAll:() => [] };
  globalThis.localStorage = { getItem:() => 'fixture' };
  globalThis.window = { localStorage };
  t.after(() => {
    configureRequestTransport(null);
    for (const key of ['document','location','window','localStorage']) delete globalThis[key];
  });
  const { readFilmDelivery } = await import('../../web/modules/app-film-service.js');
  const data = new Uint8Array([80,75,3,4]), input = { episodeObjectId:'episode', fingerprint:'timeline' };
  const expected = { 'content-type':'application/zip', 'x-viento-sha256':hash(data), 'content-length':'4' };
  let status = 200, headers = expected;
  configureRequestTransport(async (url, options) => {
    assert.equal(url, FILM_DELIVERY_PATH);
    assert.equal(options.headers.Authorization, 'Bearer fixture');
    assert.equal(options.method, 'POST');
    assert.equal(options.redirect, 'error');
    assert.deepEqual(JSON.parse(options.body), input);
    return new Response(data, { headers, status });
  });
  const blob = await readFilmDelivery(input);
  assert.equal(blob.type, 'application/zip');
  assert.deepEqual(new Uint8Array(await blob.arrayBuffer()), data);
  for (const invalid of [
    { 'content-type':'text/html' }, { 'content-length':'5' }, { 'x-viento-sha256':'0'.repeat(64) },
    { 'content-length':String(FILM_DELIVERY_MAX_BYTES + 1) }, { 'x-viento-sha256':'' },
  ]) {
    headers = { ...expected, ...invalid };
    await assert.rejects(readFilmDelivery(input));
  }
  headers = expected;
  status = 206;
  await assert.rejects(readFilmDelivery(input));
});

test('both locales cover all review controls and import and delivery messages', async () => {
  for (const file of ['app-film-review','app-film-episode']) {
    const source = await readFile(new URL('../../web/modules/' + file + '.js', import.meta.url), 'utf8');
    for (const [, key] of source.matchAll(/'([^'\n]*[\u4e00-\u9fff][^'\n]*)'/g)) {
      assert.ok(en[key], 'en ' + key);
      assert.ok(ja[key], 'ja ' + key);
    }
  }
});
