import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { setImmediate as flush } from 'node:timers/promises';
import { readFile } from 'node:fs/promises';
import { createFilmRender } from '../../web/modules/app-film-render.js';
import { configureRequestTransport } from '../../web/modules/app-services.js';
import { FILM_RENDER_PATH } from '../../engine/film-render.mjs';
import en from '../../web/i18n/en.js';
import ja from '../../web/i18n/ja.js';

const input = { episodeObjectId:'episode', expectedWorldId:'world', expectedRevision:'revision',
  sourceRevision:'source', cutId:'C006', fingerprint:'fingerprint' };
const job = { ...input, jobId:'one', status:'running', completedFrames:0, totalFrames:68, fileName:'movie.mp4' };
const done = { ...job, completedFrames:68, status:'completed', bytes:1234 };
const fail = code => Object.assign(Error('Private service details'), { code });
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function fixture(t) {
  const requests = [], reads = [], downloads = [], timers = new Set();
  t.mock.method(globalThis, 'setTimeout', (fn, ms) => {
    assert.ok(ms >= 1000);
    timers.add(fn);
    return fn;
  });
  t.mock.method(globalThis, 'clearTimeout', fn => timers.delete(fn));
  const controller = createFilmRender({
    request(payload) {
      const gate = deferred();
      requests.push({ payload, ...gate });
      return gate.promise;
    },
    read(row, signal) {
      const gate = deferred();
      reads.push({ row, signal, ...gate });
      return gate.promise;
    },
    save(...args) { downloads.push(args); },
    changed() {},
  });
  const poll = () => {
    assert.equal(timers.size, 1);
    const [run] = timers;
    timers.delete(run);
    run();
  };
  const actions = () => requests.map(row => row.payload.action);
  return { controller, requests, reads, downloads, timers, poll, actions };
}

test('explicit start only, one poll at a time and late progress cannot undo cancellation', async t => {
  const { controller:c, requests, timers, poll, actions } = fixture(t);
  c.start(null); c.cancel(); await c.download(input);
  assert.deepEqual(requests, []);
  c.start(input); c.start(input);
  assert.deepEqual(actions(), ['start']);
  assert.deepEqual(requests[0].payload, { action:'start', ...input });
  assert.ok(c.busy());
  requests[0].resolve(job); await flush();
  assert.equal(c.phase, 'running');
  poll();
  assert.equal(timers.size, 0);
  requests[1].resolve({ ...job, completedFrames:15 }); await flush();
  assert.match(c.message(), /15 \/ 68/);
  poll();
  c.cancel(); c.cancel();
  assert.deepEqual(actions(), ['start','status','status','cancel']);
  requests[3].resolve({ ...job, status:'cancelled' }); await flush();
  requests[2].resolve(done); await flush();
  assert.equal(c.phase, 'cancelled');
  assert.equal(c.busy(), false);
  assert.equal(timers.size, 0);
  c.reset();
  assert.deepEqual(requests[4].payload, { action:'release', jobId:'one' });
});

test('closing before start settles cleans up only that job and does not disturb a reopened cut', async t => {
  const { controller:c, requests, actions, timers } = fixture(t);
  c.start(input); c.reset(); c.start(input);
  requests[1].resolve({ ...job, jobId:'two' }); await flush();
  requests[0].resolve(job); await flush();
  assert.deepEqual(requests[2].payload, { action:'cancel', jobId:'one' });
  requests[2].resolve({ ...job, status:'cancelled' }); await flush();
  assert.deepEqual(requests[3].payload, { action:'release', jobId:'one' });
  assert.equal(c.job.jobId, 'two');
  assert.equal(timers.size, 1);
  c.cancel(); c.reset();
  requests[4].resolve({ ...done, jobId:'two' }); await flush();
  assert.deepEqual(actions(), ['start','start','cancel','release','cancel','release']);
  assert.equal(c.phase, 'idle');
  assert.equal(timers.size, 0);
});

test('a verified video can be downloaded repeatedly and release waits for a pending GET', async t => {
  const { controller:c, requests, reads, downloads, actions } = fixture(t);
  c.start(input); requests[0].resolve(done); await flush();
  await c.download({ ...input, sourceRevision:'another' });
  assert.equal(reads.length, 0);
  const first = c.download(input);
  c.start(input); await c.download(input);
  assert.equal(reads.length, 1);
  reads[0].resolve('blob'); await first;
  assert.deepEqual(downloads, [['blob','movie.mp4']]);
  assert.equal(c.phase, 'completed');
  const again = c.download(input);
  reads[1].reject(fail('broken')); await again;
  assert.equal(c.phase, 'completed');
  assert.match(c.message(), /MP4/);
  const last = c.download(input);
  c.reset();
  assert.equal(reads[2].signal.aborted, true);
  assert.deepEqual(actions(), ['start']);
  reads[2].resolve('late'); await last;
  assert.equal(downloads.length, 1);
  assert.deepEqual(actions(), ['start','release']);
  assert.equal(c.phase, 'idle');
});

test('service errors, unexpected identity and expiration never expose another download or retry a start', async t => {
  const { controller:c, requests, reads, timers } = fixture(t);
  for (const code of ['conflict','busy','unavailable','media','limit','invalid','failed','local_only']) {
    c.start(input);
    requests.at(-1).reject(fail('film_render_' + code)); await flush();
    assert.equal(c.phase, 'failed');
    assert.ok(c.message() && !c.message().includes('Private'));
  }
  c.start(input); requests.at(-1).resolve({ ...done, cutId:'C005' }); await flush();
  await c.download(input);
  assert.equal(reads.length, 0);
  assert.equal(c.phase, 'failed');
  c.start(input); requests.at(-1).resolve(done); await flush();
  const current = c.download(input);
  reads[0].reject(fail('film_render_missing')); await current;
  assert.equal(c.phase, 'failed');
  assert.equal(timers.size, 0);
  assert.equal(requests.length, 10);
});

test('render requests use the authenticated transport and validate MP4 size, type and digest', async t => {
  globalThis.location = { href:'http://127.0.0.1/web/' };
  globalThis.document = { getElementById:() => null, querySelectorAll:() => [] };
  globalThis.localStorage = { getItem:() => 'fixture' };
  globalThis.window = { localStorage };
  t.after(() => {
    configureRequestTransport(null);
    for (const key of ['document','location','window','localStorage']) delete globalThis[key];
  });
  const { requestFilmRender, readFilmRender } = await import('../../web/modules/app-film-service.js');
  const data = new Uint8Array([1,2,3,4]);
  const signed = { ...done, bytes:data.length, sha256:createHash('sha256').update(data).digest('hex') };
  let type = 'video/mp4';
  configureRequestTransport(async (url, options) => {
    assert.equal(options.headers.Authorization,'Bearer fixture');
    assert.equal(options.redirect,'error');
    if (options.method === 'POST') {
      assert.equal(url, FILM_RENDER_PATH);
      assert.deepEqual(JSON.parse(options.body), { action:'status', jobId:'one' });
      return Response.json({ ok:true, data:signed });
    }
    assert.equal(url, FILM_RENDER_PATH + '?id=one');
    return new Response(data, { headers:{ 'Content-Type':type, 'Content-Length':String(data.length) } });
  });
  assert.deepEqual(await requestFilmRender({ action:'status', jobId:'one' }), signed);
  const blob = await readFilmRender(signed);
  assert.equal(blob.type, 'video/mp4');
  assert.deepEqual(new Uint8Array(await blob.arrayBuffer()), data);
  await assert.rejects(readFilmRender({ ...signed, bytes:10 }));
  await assert.rejects(readFilmRender({ ...signed, sha256:'0'.repeat(64) }));
  type = 'text/html';
  await assert.rejects(readFilmRender(signed));
});

test('render status and failure messages have English and Japanese translations', async () => {
  const source = await readFile(new URL('../../web/modules/app-film-render.js', import.meta.url), 'utf8');
  for (const [, key] of source.matchAll(/'([^'\n]*[\u4e00-\u9fff][^'\n]*)'/g)) {
    assert.ok(en[key], 'en ' + key); assert.ok(ja[key], 'ja ' + key);
  }
});
