import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import yauzl from 'yauzl';
import { FILM_DELIVERY_PATH, prepareFilmDelivery } from '../../engine/film-delivery.mjs';
import { addFilmReview } from '../../engine/film-handoff.mjs';
import { prepareFilmRender } from '../../engine/film-render.mjs';
import { createFilmEpisodeService } from '../lib/film-episode-service.mjs';
import { createFilmDeliveryService, deliveryRequest } from '../lib/film-delivery-service.mjs';
import { createFilmRenderService } from '../lib/film-render-service.mjs';
import { importMediaAsset } from '../lib/media-assets.mjs';
import { runFilmDeliveryCommand } from '../film-delivery.mjs';
import { portablePath, withRegistryLock } from '../lib/workspace.mjs';
import { fingerprint } from './helpers/world-behavior-create-fixture.mjs';
import { request, serve } from './helpers.mjs';

const movie = await fs.readFile(new URL('../../docs/test-results/film-render/EP01-C006.mp4', import.meta.url));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const episodeObjectId = '5b0ee832-c7fe-47ee-87fb-d19225634090';
const conflict = { errorCode: 'film_delivery_conflict' };
const stale = { errorCode: 'film_render_conflict' };

async function fixture(t, rendered = movie) {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-delivery-test-'));
  t.after(() => fs.rm(temp, { recursive: true, force: true }));
  const root = path.join(temp, 'workspace');
  const archive = await yauzl.openPromise(new URL('../../docs/test-results/film-motion/Last%20Train.viento.zip', import.meta.url),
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
  const episode = path.join(root, 'documents/episodes/platform.json');
  const read = createFilmEpisodeService(root);
  const source = () => read({ episodeObjectId });
  let output;
  const jobs = createFilmRenderService(root, { enabled: true, available: () => true, async render(request) {
    output = request.output;
    await fs.writeFile(output, rendered, { flag: 'wx' });
  } });
  const delivery = createFilmDeliveryService(root);
  t.after(() => Promise.all([jobs.close(), delivery.close()]));
  async function finish() {
    const { summary } = await prepareFilmRender(await source());
    const job = await jobs.command({ action: 'start', episodeObjectId, expectedWorldId: summary.worldId,
      expectedRevision: summary.revision, sourceRevision: summary.sourceRevision,
      cutId: summary.cutId, fingerprint: summary.fingerprint });
    const report = await jobs.wait(job.jobId);
    assert.equal(report.status, 'completed');
    return { action: 'import', jobId: job.jobId };
  }
  async function master() {
    const { assetId } = await jobs.command(await finish());
    const directory = await source();
    const { summary } = await prepareFilmRender(directory);
    const data = JSON.parse(directory.content);
    for (const decision of ['candidate', 'approved', 'master']) {
      const row = await addFilmReview(JSON.stringify(data), directory, { decision, assetId, fingerprint: summary.fingerprint,
        silent: 'Titles checked', sound: 'Mix checked', url: '' });
      data.reviews.push(row);
    }
    await fs.writeFile(episode, JSON.stringify(data, null, 2) + '\n');
    const saved = await source();
    const plan = await prepareFilmDelivery(saved);
    const asset = id => path.join(root, 'assets', saved.assets.find(a => a.id === id).path);
    return { input: deliveryRequest(episodeObjectId, saved, plan), plan,
      film: asset(assetId), still: asset(summary.assetIds.find(id => asset(id).endsWith('.png'))) };
  }
  return { temp, root, episode, jobs, delivery, finish, master, source, get output() { return output; } };
}

async function unpack(file) {
  const zip = await yauzl.openPromise(file, { lazyEntries: true, autoClose: false, strictFileNames: true });
  const files = new Map();
  try {
    for await (const entry of zip.eachEntry()) {
      assert.ok(portablePath(entry.fileName) && !files.has(entry.fileName));
      const parts = [];
      for await (const bytes of await zip.openReadStreamPromise(entry)) parts.push(bytes);
      files.set(entry.fileName, Buffer.concat(parts));
    }
  } finally { zip.close(); }
  return files;
}

test('one explicit import registers the retained MP4, preserves original text and reuses verified MP4 bytes on a later render', async t => {
  const f = await fixture(t);
  const original = await fs.readFile(f.episode);
  // Some registries contain the same container bytes under a MOV extension.
  await importMediaAsset(f.root, Readable.from([movie]), 'other.mov');
  const input = await f.finish();
  await assert.rejects(f.jobs.command({ ...input, assetId: 'forged' }), { errorCode: 'film_render_invalid' });
  const first = f.jobs.command(input);
  await assert.rejects(f.jobs.command(input), { errorCode: 'film_render_busy' });
  const result = await first;
  assert.equal(result.assetRevision, 'sha256:' + hash(movie));
  assert.equal(result.reused, false);
  const row = (await f.source()).assets.find(a => a.id === result.assetId);
  assert.equal(row.kind, 'video');
  assert.match(row.path, /\.mp4$/);
  assert.deepEqual(await fs.readFile(path.join(f.root, 'assets', row.path)), movie);
  assert.deepEqual(await fs.readFile(f.episode), original);
  const after = await fingerprint(f.root);
  await assert.rejects(f.jobs.command(input), stale);
  assert.deepEqual(await f.jobs.command(await f.finish()), { ...result, reused: true });
  assert.deepEqual(await fingerprint(f.root), after);
});

test('registry lock serializes registration with a source change, and release waits for a pinned import', async t => {
  const f = await fixture(t);
  const input = await f.finish();
  const output = f.output;
  const before = await fingerprint(f.root);
  let registration;
  await withRegistryLock(f.root, async () => {
    registration = f.jobs.command(input);
    await f.jobs.command({ action: 'release', jobId: input.jobId });
    await fs.stat(output);
    await fs.appendFile(f.episode, ' ');
  });
  before['documents/episodes/platform.json'] = 'sha256:' + hash(await fs.readFile(f.episode));
  await assert.rejects(registration, stale);
  await f.jobs.close();
  await assert.rejects(fs.stat(output), { code: 'ENOENT' });
  assert.deepEqual(await fingerprint(f.root), before);
});

test('altered output bytes and same-size source changes block registration', async t => {
  for (const target of ['source', 'render']) {
    const f = await fixture(t);
    const request = await f.finish();
    const file = target === 'source'
      ? path.join(f.root, 'assets', (await f.source()).assets.find(row => row.kind === 'audio').path) : f.output;
    const bytes = await fs.readFile(file);
    bytes[bytes.length - 2] ^= 1;
    await fs.writeFile(file, bytes);
    const before = await fingerprint(f.root);
    await assert.rejects(f.jobs.command(request), stale);
    assert.deepEqual(await fingerprint(f.root), before);
  }
});

test('CLI publishes only to a new external ZIP, preserving author bytes and all four payload digests', async t => {
  const f = await fixture(t);
  const run = output => runFilmDeliveryCommand(['--root', f.root, '--episode', episodeObjectId, '--output', output]);
  const file = path.join(f.temp, 'new.zip');
  await assert.rejects(run(file), { errorCode: 'film_delivery_ineligible' });
  const { input, plan } = await f.master();
  const before = await fingerprint(f.root);
  const report = await run(file);
  assert.equal(report.sha256, hash(await fs.readFile(file)));
  assert.equal(report.decision, 'master');
  assert.equal(report.cutId, 'C006');
  const files = await unpack(file);
  assert.deepEqual([...files.keys()].sort(), ['SHA256SUMS', 'manifest.json', 'movie.mp4', 'reviews.json', 'timeline.json']);
  const sums = files.get('SHA256SUMS').toString().trimEnd().split('\n');
  assert.equal(sums.length, 4);
  for (const line of sums) {
    const [digest, name] = line.split('  ');
    assert.equal(hash(files.get(name)), digest);
  }
  assert.deepEqual(files.get('movie.mp4'), movie);
  assert.deepEqual(JSON.parse(files.get('manifest.json')), plan.manifest);
  assert.deepEqual(JSON.parse(files.get('reviews.json')), plan.chain);
  assert.deepEqual(JSON.parse(files.get('timeline.json')), plan.handoff);
  const again = await f.delivery.download(input, async ({ file: replay }) => {
    assert.deepEqual(await fs.readFile(replay), await fs.readFile(file));
  });
  assert.equal(again.sha256, report.sha256);
  await assert.rejects(run(file), { errorCode: 'film_delivery_exists' });
  await assert.rejects(run(path.join(f.root, 'new.zip')), { errorCode: 'film_delivery_invalid' });
  const alias = path.join(f.temp, 'store');
  await fs.symlink(path.join(f.root, 'assets'), alias, 'junction');
  await assert.rejects(run(path.join(alias, 'new.zip')), { errorCode: 'film_delivery_invalid' });
  assert.equal(hash(await fs.readFile(file)), report.sha256);
  assert.deepEqual(await fingerprint(f.root), before);
});

test('only the exact saved request and unchanged underlying media can reach the download callback', async t => {
  const f = await fixture(t);
  const { input, film, still } = await f.master();
  let calls = 0;
  const send = async () => { calls++; };
  for (const extra of [{ path: 'attempt' }, { assetId: null }, { movie: [] }]) {
    await assert.rejects(f.delivery.download({ ...input, ...extra }, send), { errorCode: 'film_delivery_invalid' });
  }
  for (const key of ['sourceRevision', 'expectedRevision', 'fingerprint', 'assetRevision']) {
    await assert.rejects(f.delivery.download({ ...input, [key]: 'sha256:' + '0'.repeat(64) }, send), conflict);
  }
  for (const file of [film, still]) {
    const bytes = await fs.readFile(file);
    const changed = Buffer.from(bytes);
    changed[changed.length - 1] ^= 1;
    await fs.writeFile(file, changed);
    await assert.rejects(f.delivery.download(input, send), conflict);
    await fs.writeFile(file, bytes);
  }
  await fs.appendFile(f.episode, '\n');
  await assert.rejects(f.delivery.download(input, send), conflict);
  assert.equal(calls, 0);
});

test('delivery has one temporary slot, propagates cancellation and removes files even when sending fails', async t => {
  const f = await fixture(t);
  const { input } = await f.master();
  let last;
  const controller = new AbortController();
  const save = async ({ file }) => {
    last = file;
    await assert.rejects(f.delivery.download(input, save), { errorCode: 'film_delivery_busy' });
    throw new Error('hidden path: ' + file);
  };
  await assert.rejects(f.delivery.download(input, save), { errorCode: 'film_delivery_failed' });
  await assert.rejects(fs.stat(last), { code: 'ENOENT' });
  controller.abort();
  await assert.rejects(f.delivery.download(input, save, { signal: controller.signal }), { name: 'AbortError' });
});

test('desktop owner shutdown interrupts a held ZIP and retires staging before exit', {
  skip: process.platform !== 'linux', timeout: 45000,
}, async t => {
  // Pad the MP4 with a valid free-space box so the transfer cannot finish
  // inside the socket buffer before the desktop owner closes its pipe.
  const free = Buffer.alloc(16 * 1024 ** 2);
  free.writeUInt32BE(free.length); free.write('free', 4);
  const f = await fixture(t, Buffer.concat([movie, free]));
  await f.master();
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const token = randomUUID().replaceAll('-', '');
  const child = spawn(process.execPath, [path.join(root, 'scripts/desktop-server.mjs'), '--port', '0'], {
    cwd:f.root, env:{ ...process.env, VIENTO_APP_ROOT:root, VIENTO_WORKSPACE_ROOT:f.root,
      TMPDIR:f.temp, XDG_CACHE_HOME:path.join(f.temp, 'cache'), XDG_CONFIG_HOME:path.join(f.temp, 'config'),
      XDG_DATA_HOME:path.join(f.temp, 'data'), DOC_API_HOST:'127.0.0.1', PORT:'0',
      VIENTO_SESSION_TOKEN:token, DOC_API_TOKEN:'', DOC_API_WRITE_TOKEN:'', DOC_API_REQUIRE_WRITE_AUTH:'0' },
    stdio:['pipe','pipe','pipe'],
  });
  const exit = once(child, 'exit');
  t.after(async () => { if (child.exitCode === null) child.kill('SIGKILL'); await exit; });
  let base, errors = '';
  child.stderr.on('data', chunk => { errors += chunk; });
  for await (const line of createInterface({ input:child.stdout })) {
    if (line.startsWith('VIENTO_EVENT ')) {
      const event = JSON.parse(line.slice('VIENTO_EVENT '.length));
      if (event.type === 'ready') { base = 'http://127.0.0.1:' + event.port; break; }
    }
  }
  assert.ok(base, errors);
  const handshake = await fetch(base + '/__desktop/session/' + token, { redirect:'manual' });
  assert.equal(handshake.status, 302);
  const saved = await f.source();
  const input = deliveryRequest(episodeObjectId, saved, await prepareFilmDelivery(saved));
  const response = await fetch(base + FILM_DELIVERY_PATH, { method:'POST', body:JSON.stringify(input),
    headers:{ 'Content-Type':'application/json', Cookie:handshake.headers.get('set-cookie').split(';')[0] } });
  assert.equal(response.status, 200, errors);
  const staging = async () => (await fs.readdir(f.temp)).filter(item => item.startsWith('viento-film-delivery-'));
  assert.equal((await staging()).length, 1);
  child.stdin.end('VIENTO_SHUTDOWN\n');
  assert.deepEqual(await exit, [0,null], errors);
  await response.body.cancel().catch(() => {});
  assert.deepEqual(await staging(), []);
  assert.equal((await f.source()).sourceRevision, saved.sourceRevision);
});

test('real local HTTP delivery works with rendering disabled, checks request grants and returns exact ZIP digest', async t => {
  const f = await fixture(t);
  const { input } = await f.master();
  const base = await serve(t, fileURLToPath(new URL('../../', import.meta.url)), {
    VIENTO_WORKSPACE_ROOT: f.root, DOC_API_TOKEN: 'film-editor-test', VIENTO_DISABLE_FILM_RENDER: '1',
  });
  const capabilities = (await request(base, '/api/capabilities')).data;
  assert.equal(capabilities.filmDelivery, true);
  assert.equal(capabilities.filmRender, false);
  const auth = { authorization: 'Bearer film-editor-test' };
  const post = (headers = auth, suffix = '') => fetch(base + FILM_DELIVERY_PATH + suffix, {
    method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(input),
  });
  assert.equal((await post({})).status, 401);
  assert.equal((await post({ ...auth, origin: 'https://foreign.invalid' })).status, 403);
  assert.equal((await post(auth, '?id=attempt')).status, 400);
  assert.equal((await post({ ...auth, range: 'bytes=0-1' })).status, 400);
  const response = await post();
  assert.equal(response.status, 200);
  const data = Buffer.from(await response.arrayBuffer());
  assert.equal(response.headers.get('content-type'), 'application/zip');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(Number(response.headers.get('content-length')), data.length);
  assert.equal(response.headers.get('x-viento-sha256'), hash(data));
  assert.deepEqual(data.subarray(0, 2).toString(), 'PK');
});
