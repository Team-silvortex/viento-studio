import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import yauzl from 'yauzl';
import { FILM_RENDER_LIMITS, FILM_RENDER_PATH, prepareFilmRender } from '../../engine/film-render.mjs';
import { createFilmEpisodeService } from '../lib/film-episode-service.mjs';
import { createFilmRenderService } from '../lib/film-render-service.mjs';
import { portablePath } from '../lib/workspace.mjs';
import { runFilmRenderCommand } from '../film-render.mjs';
import { filmRenderAvailable } from '../lib/film-render-ffmpeg.mjs';
import { request, serve } from './helpers.mjs';
import { fingerprint } from './helpers/world-behavior-create-fixture.mjs';

const episodeObjectId = '5b0ee832-c7fe-47ee-87fb-d19225634090';
const movie = Buffer.from('fixture encoder output');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const fake = async ({ output }) => fs.writeFile(output, movie, { flag: 'wx' });
const gate = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
const missing = { errorCode: 'film_render_missing' }, busy = { errorCode: 'film_render_busy' };

async function fixture(t, options = {}) {
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-movie-test-'));
  t.after(() => fs.rm(temporary, { recursive: true, force: true }));
  const root = path.join(temporary, 'author');
  const archive = await yauzl.openPromise(new URL('../../docs/test-results/film-timeline/Last%20Train.viento.zip', import.meta.url),
    { lazyEntries: true, autoClose: false, strictFileNames: true });
  try {
    for await (const entry of archive.eachEntry()) {
      if (entry.fileName === 'manifest.json') continue;
      assert.ok(portablePath(entry.fileName) && entry.uncompressedSize < 1024 * 1024);
      const file = path.join(root, entry.fileName);
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, await archive.openReadStreamPromise(entry), { flag: 'wx' });
    }
  } finally { archive.close(); }
  const filmEpisode = createFilmEpisodeService(root);
  const directory = await filmEpisode({ episodeObjectId });
  const { summary } = await prepareFilmRender(directory);
  assert.equal(summary.cutId, 'C002');
  const input = { action: 'start', episodeObjectId, expectedWorldId: summary.worldId, expectedRevision: summary.revision,
    sourceRevision: summary.sourceRevision, cutId: summary.cutId, fingerprint: summary.fingerprint };
  const service = createFilmRenderService(root, { filmEpisode, render: fake, enabled: true, available: () => true, ...options });
  t.after(() => service.close());
  const asset = id => path.join(root, 'assets', directory.assets.find(row => row.id === id).path);
  const start = () => service.command(input);
  return { root, temporary, asset, summary, input, service, start, finish: async () => service.wait((await start()).jobId) };
}

test('C002 accepts only exact saved identities, fences concurrent admission and preserves C001 and every author byte', async t => {
  let output, calls = 0;
  const f = await fixture(t, { async render(request) {
    calls++;
    output = request.output;
    assert.equal(request.summary.cutId, 'C002');
    assert.deepEqual([...request.files.keys()], f.summary.assetIds);
    for (const [id, file] of request.files) {
      assert.equal(path.dirname(file), request.directory);
      assert.ok(!file.startsWith(f.root));
      assert.deepEqual(await fs.readFile(file), await fs.readFile(f.asset(id)));
    }
    await fake(request);
  } });
  const before = await fingerprint(f.root);
  for (const extra of [{ output: '/tmp/output' }, { args: [] }, { timeline: {} }, { path: 'movie' }, { fingerprint: null }]) {
    await assert.rejects(f.service.command({ ...f.input, ...extra }), { errorCode: 'film_render_invalid' });
  }
  for (const patch of [{ cutId: 'C001' }, { expectedWorldId: 'another' },
    ...['fingerprint', 'expectedRevision', 'sourceRevision'].map(key => ({ [key]: 'sha256:' + '0'.repeat(64) }))]) {
    await assert.rejects(f.service.command({ ...f.input, ...patch }), { errorCode: 'film_render_conflict' });
  }
  const pending = f.start();
  await assert.rejects(f.start(), busy);
  const job = await pending;
  assert.equal(job.status, 'running');
  job.status = 'completed';
  assert.equal(f.service.getStatus(job.jobId).status, 'running');
  const result = await f.service.wait(job.jobId);
  assert.equal(result.status, 'completed');
  assert.equal(calls, 1);
  assert.equal(result.completedFrames, f.summary.totalFrames);
  assert.equal(result.sha256, hash(movie));
  assert.equal(result.bytes, movie.length);
  assert.deepEqual(await fs.readdir(path.dirname(output)), ['movie.mp4']);
  assert.deepEqual(await fingerprint(f.root), before);
  assert.equal(JSON.stringify(result).includes(path.dirname(output)), false);
  await f.service.close();
  await assert.rejects(fs.stat(path.dirname(output)), { code: 'ENOENT' });
});

test('same-size live media and source changes invalidate snapshots before publication', async t => {
  let output, calls = 0;
  const f = await fixture(t, { async render(request) {
    calls++;
    output = request.output;
    const [id, copy] = [...request.files][0];
    const original = await fs.readFile(copy);
    if (calls === 1) await fs.writeFile(f.asset(id), Buffer.alloc(original.length));
    else await fs.appendFile(path.join(f.root, 'documents/episodes/platform.json'), '\n');
    assert.deepEqual(await fs.readFile(copy), original);
    await fake(request);
  } });
  const source = f.asset(f.summary.assetIds[0]), original = await fs.readFile(source);
  await fs.writeFile(source, Buffer.alloc(original.length));
  assert.equal((await f.finish()).errorCode, 'film_render_conflict');
  assert.equal(calls, 0);
  for (const count of [1, 2]) {
    await fs.writeFile(source, original);
    const result = await f.finish();
    assert.equal(calls, count);
    assert.equal(result.status, 'failed');
    assert.equal(result.errorCode, 'film_render_conflict');
    await assert.rejects(f.service.download(result.jobId, () => assert.fail()), missing);
    await assert.rejects(fs.stat(path.dirname(output)), { code: 'ENOENT' });
  }
});

test('cancel and shutdown abort the encoder once, keep the slot reserved through cleanup and discard partial MP4 files', async t => {
  for (const close of [false, true]) {
    const entered = gate(), drain = gate();
    const f = await fixture(t, { async render(request) {
      await fake(request);
      request.onProgress(3);
      request.onProgress(2);
      entered.resolve(request);
      await once(request.signal, 'abort');
      await drain.promise;
    } });
    const { jobId } = await f.start();
    const request = await entered.promise;
    assert.equal(f.service.getStatus(jobId).completedFrames, 3);
    await assert.rejects(f.service.command({ action: 'release', jobId }), busy);
    const stopped = close ? f.service.close() : f.service.command({ action: 'cancel', jobId });
    assert.equal(request.signal.aborted, true);
    if (!close) await assert.rejects(f.start(), busy);
    drain.resolve();
    const result = await stopped;
    if (!close) {
      assert.equal(result.status, 'cancelled');
      assert.deepEqual(await f.service.command({ action: 'cancel', jobId }), result);
    }
    await assert.rejects(fs.stat(path.dirname(request.output)), { code: 'ENOENT' });
  }
});

test('retained files are bounded and release revokes new reads without truncating a download in progress', async t => {
  const f = await fixture(t);
  const first = await f.finish(), second = await f.finish();
  const entered = gate(), drain = gate();
  const transfer = f.service.download(first.jobId, async ({ file }) => {
    entered.resolve(file);
    await drain.promise;
    return fs.readFile(file);
  });
  const file = await entered.promise;
  assert.deepEqual(await f.service.command({ action: 'release', jobId: first.jobId }), { released: true });
  assert.throws(() => f.service.getStatus(first.jobId), missing);
  const third = await f.finish();
  assert.equal(third.status, 'completed');
  assert.throws(() => f.service.getStatus(second.jobId), missing);
  drain.resolve();
  assert.deepEqual(await transfer, movie);
  await f.service.close();
  await assert.rejects(fs.stat(file), { code: 'ENOENT' });
  const short = await fixture(t, { ttlMs: 30 });
  const expired = await short.finish();
  await delay(60);
  assert.throws(() => short.service.getStatus(expired.jobId), missing);
});

test('unavailable hosts, over-limit files and encoder errors cannot publish private data', async t => {
  const disabled = await fixture(t, { enabled: false });
  assert.equal(disabled.service.available(), false);
  await assert.rejects(disabled.start(), { errorCode: 'film_render_unavailable' });
  const f = await fixture(t, { async render(request) {
    await fake(request);
    await fs.truncate(request.output, FILM_RENDER_LIMITS.outputBytes + 1);
  } });
  assert.equal((await f.finish()).errorCode, 'film_render_limit');
  const broken = await fixture(t, { async render() { throw new Error('private media path'); } });
  const failure = await broken.finish();
  assert.equal(failure.errorCode, 'film_render_failed');
  assert.equal(JSON.stringify(failure).includes('private'), false);
});

test('HTTP enforces local editor, origin, JSON and authorization on commands and MP4 range downloads', async t => {
  const f = await fixture(t);
  const previous = process.env.DOC_API_TOKEN;
  process.env.DOC_API_TOKEN = 'film-local-test';
  const { handleApiRequest } = await import('../lib/doc-server-routes.mjs?film-render-http');
  if (previous === undefined) delete process.env.DOC_API_TOKEN;
  else process.env.DOC_API_TOKEN = previous;
  const server = createServer(async (request, response) => {
    const requestUrl = new URL(request.url, 'http://127.0.0.1');
    await handleApiRequest({ pathname: requestUrl.pathname, requestUrl, request, response, service: { filmRender: f.service } });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.close(); server.closeAllConnections(); });
  const base = 'http://127.0.0.1:' + server.address().port + FILM_RENDER_PATH;
  const auth = { authorization: 'Bearer film-local-test' };
  const post = (value, headers = auth, suffix = '') => fetch(base + suffix, { method: 'POST',
    headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(value) });
  assert.equal((await post(f.input, {})).status, 401);
  assert.equal((await post(f.input, { authorization: 'bad' })).status, 403);
  assert.equal((await post(f.input, { ...auth, origin: 'https://foreign.invalid' })).status, 403);
  assert.equal((await post(f.input, { ...auth, 'content-type': 'text/plain' })).status, 415);
  assert.equal((await post(f.input, auth, '?path=/tmp')).status, 400);
  const start = await post(f.input);
  assert.equal(start.status, 200);
  const { jobId } = (await start.json()).data;
  const result = await f.service.wait(jobId);
  assert.deepEqual((await (await post({ action: 'status', jobId })).json()).data, result);
  assert.equal(result.status, 'completed');
  const url = base + '?id=' + jobId;
  assert.equal((await fetch(url)).status, 401);
  assert.equal((await fetch(url, { headers: { ...auth, origin: 'null' } })).status, 403);
  assert.equal((await fetch(url + '&id=' + jobId, { headers: auth })).status, 400);
  const range = await fetch(url, { headers: { ...auth, range: 'bytes=2-5' } });
  assert.equal(range.status, 206);
  assert.equal(range.headers.get('content-type'), 'video/mp4');
  assert.equal(range.headers.get('cache-control'), 'no-store');
  assert.ok(range.headers.get('content-disposition').includes(result.fileName));
  assert.deepEqual(Buffer.from(await range.arrayBuffer()), movie.subarray(2, 6));
  assert.equal((await post({ action: 'release', jobId })).status, 200);
  assert.equal((await fetch(url, { headers: auth })).status, 404);
});

test('the editor exposes movie export independently of game builds and cleans up the real C002 download on shutdown',
  { timeout: 60000 }, async t => {
    const f = await fixture(t);
    const app = fileURLToPath(new URL('../../', import.meta.url));
    const before = await fingerprint(f.root);
    const temp = path.join(f.temporary, 'jobs');
    await fs.mkdir(temp);
    for (const disabled of [true, false]) {
      const cleanup = [];
      const base = await serve({ after: fn => cleanup.push(fn) }, app, {
        VIENTO_WORKSPACE_ROOT: f.root, VIENTO_DISABLE_PROJECT_BUILD: '1',
        VIENTO_DISABLE_FILM_RENDER: disabled ? '1' : '0', TMPDIR: temp,
      });
      try {
        const capabilities = (await request(base, '/api/capabilities')).data;
        assert.equal(capabilities.projectBuild, false);
        assert.equal(capabilities.filmRender, !disabled && filmRenderAvailable());
        const started = await request(base, FILM_RENDER_PATH, f.input);
        if (!capabilities.filmRender) {
          assert.equal(started.status, 503);
          assert.equal(started.data.errorCode, 'film_render_unavailable');
          continue;
        }
        assert.equal(started.status, 200);
        const { jobId } = started.data;
        let report = started.data;
        while (report.status === 'running') {
          await delay(100);
          report = (await request(base, FILM_RENDER_PATH, { action: 'status', jobId })).data;
        }
        assert.equal(report.status, 'completed', JSON.stringify(report));
        assert.equal(report.completedFrames, 68);
        const response = await fetch(base + FILM_RENDER_PATH + '?id=' + jobId);
        const data = Buffer.from(await response.arrayBuffer());
        assert.equal(response.status, 200);
        assert.equal(data.length, report.bytes);
        assert.equal(hash(data), report.sha256);
        assert.equal(data.toString('ascii', 4, 8), 'ftyp');
        assert.equal((await fs.readdir(temp)).filter(name => name.startsWith('viento-film-render-')).length, 1);
      } finally { for (const close of cleanup) await close(); }
      assert.deepEqual(await fs.readdir(temp), []);
    }
    assert.deepEqual(await fingerprint(f.root), before);
  });

test('CLI rejects existing output, project paths, aliased asset paths and extra encoder options', async t => {
  const f = await fixture(t), before = await fingerprint(f.root);
  const run = (file, ...args) => runFilmRenderCommand(['--root', f.root, '--episode', episodeObjectId, '--output', file, ...args]);
  const existing = path.join(f.temporary, 'old.mp4');
  await fs.writeFile(existing, movie);
  await assert.rejects(run(existing), { errorCode: 'film_render_exists' });
  assert.deepEqual(await fs.readFile(existing), movie);
  const alias = path.join(f.temporary, 'alias');
  await fs.symlink(path.join(f.root, 'assets'), alias, 'junction');
  for (const file of [path.join(f.root, 'new.mp4'), path.join(alias, 'new.mp4'), path.join(f.temporary, 'new.mov')]) {
    await assert.rejects(run(file), { errorCode: 'film_render_invalid' });
  }
  await assert.rejects(run(existing, '--args', '-i'), { code: 'ERR_PARSE_ARGS_UNKNOWN_OPTION' });
  assert.deepEqual(await fingerprint(f.root), before);
});
