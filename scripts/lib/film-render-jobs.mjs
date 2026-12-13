import { createHash, randomUUID } from 'node:crypto';
import { constants, createReadStream, createWriteStream } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { FILM_RENDER_LIMITS } from '../../engine/film-contract.mjs';
import { prepareFilmRender } from '../../engine/film-render.mjs';
import { mediaKindForName } from '../../engine/media-format.mjs';
import { createError } from '../../engine/service-error.mjs';
import { resolveContainedPath } from './contained-path.mjs';
import { filmOutputDirectory } from './film-output.mjs';
import { importMediaAsset } from './media-assets.mjs';
import { fingerprint, portablePath, resolveAssetRoot } from './workspace.mjs';

const services = new Set();
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const revision = value => typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value);
const startKeys = ['action', 'episodeObjectId', 'expectedWorldId', 'expectedRevision', 'sourceRevision', 'cutId', 'fingerprint'];
const exact = (value, keys) => value && typeof value === 'object' && !Array.isArray(value)
  && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const fail = (code, status = 400) => createError(status, 'Film render request rejected.', {}, 'film_render_' + code);
const conflict = () => fail('conflict', 409);
async function remove(directory) {
  if (directory) await fs.rm(directory, { recursive: true, force: true, maxRetries: 3 });
}

function renderError(error) {
  const code = error?.errorCode;
  if (['film_episode_conflict', 'film_episode_missing', 'world_read_conflict', 'world_recovery_required'].includes(code)) return conflict();
  if (code === 'film_episode_limit') return fail('limit', 413);
  if (code === 'film_episode_invalid') return fail('invalid');
  if (['film_render_invalid', 'film_render_limit', 'film_render_media', 'film_render_unavailable',
    'film_render_failed', 'film_render_conflict', 'film_render_busy'].includes(code)) {
    return fail(code.slice('film_render_'.length), error.statusCode || 422);
  }
  return fail('failed', 500);
}

async function freezeAssets(root, assets, ids, directory, signal) {
  const store = resolveAssetRoot(root);
  const boundary = path.resolve(store) === path.resolve(root, 'assets') ? root : store;
  const index = new Map(assets.map(asset => [asset.id, asset]));
  const files = new Map();
  let remaining = FILM_RENDER_LIMITS.assetBytes;
  for (const id of ids) {
    signal.throwIfAborted();
    const asset = index.get(id);
    if (!asset || !portablePath(asset.path) || mediaKindForName(asset.path) !== asset.kind) throw fail('media', 422);
    const file = path.join(directory, String(files.size) + path.extname(asset.path).toLowerCase());
    try {
      const source = await resolveContainedPath(boundary, path.join(store, asset.path));
      const stat = await fs.lstat(source);
      if (!stat.isFile() || stat.size === 0) throw fail('media', 422);
      remaining -= stat.size;
      if (remaining < 0) throw fail('limit', 413);
      // Bound reads even if a file grows during capture. Only bytes that made
      // it into the private snapshot count toward its registration digest.
      const hash = createHash('sha256');
      const stream = createReadStream(source, { end: stat.size - 1,
        flags: constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK });
      await pipeline(stream, async function* (chunks) {
        for await (const bytes of chunks) { hash.update(bytes); yield bytes; }
      }, createWriteStream(file, { flags: 'wx', mode: 0o600 }), { signal });
      if ('sha256:' + hash.digest('hex') !== asset.revision) throw conflict();
    } catch (error) {
      signal.throwIfAborted();
      if (error.errorCode?.startsWith('film_render_')) throw error;
      throw conflict();
    }
    files.set(id, file);
  }
  return files;
}

export async function stopFilmRenderServices() {
  await Promise.all([...services].map(service => service.close()));
}

// The host selects the adapter. The job lifecycle owns admission, immutable
// source capture, cancellation, registration and file leases for any adapter.
export function createFilmRenderJobs(root, { filmEpisode, render, available, enabled, ttlMs = 15 * 60 * 1000 }) {
  const jobs = new Map();
  let active, closing;
  const canRender = () => !closing && enabled && available();

  // A release immediately revokes new requests. Account for the file until
  // the last already-open range or download has finished reading it.
  function retire(job) {
    clearTimeout(job.timer);
    job.retiring ??= Promise.allSettled(job.readers).then(async () => {
      try { await remove(job.directory); }
      catch {
        // Keep failed cleanups charged against the quota and retry on close.
        job.expiresAt = 0;
        job.retiring = null;
        throw fail('failed', 500);
      }
      jobs.delete(job.report.jobId);
    });
    return job.retiring;
  }

  function lookup(id) {
    if (!uuid(id)) throw fail('invalid');
    const job = jobs.get(id);
    if (closing || !job || job.retiring || job.expiresAt <= Date.now()) throw fail('missing', 404);
    return job;
  }

  async function readPlan(input, signal, verifyAssetIds) {
    const directory = await filmEpisode({ episodeObjectId: input.episodeObjectId, verifyAssetIds }, { signal });
    if (directory.worldId !== input.expectedWorldId || directory.revision !== input.expectedRevision
      || directory.sourceRevision !== input.sourceRevision) throw conflict();
    const plan = await prepareFilmRender(directory);
    if (plan.summary.cutId !== input.cutId || plan.summary.fingerprint !== input.fingerprint) throw conflict();
    signal.throwIfAborted();
    return { plan, assets: directory.assets };
  }

  async function admit(input, signal) {
    const saved = await readPlan(input, signal);
    const prior = [...jobs.values()];
    const movies = prior.filter(job => job.report.status === 'completed');
    if (movies.length >= 2 || prior.length >= 8) {
      const victim = (movies.length >= 2 ? movies : prior).find(job => job.readers.size === 0);
      if (!victim) throw fail('busy', 409);
      await retire(victim);
    }
    return saved;
  }

  async function execute(job, input, { plan, assets }) {
    const { report, controller: { signal } } = job;
    try {
      const temporary = await filmOutputDirectory(root, os.tmpdir(), () => fail('invalid'));
      job.directory = await fs.mkdtemp(path.join(temporary, 'viento-film-render-'));
      const directory = path.join(job.directory, 'work');
      await fs.mkdir(directory, { mode: 0o700 });
      const files = await freezeAssets(root, assets, plan.summary.assetIds, directory, signal);
      signal.throwIfAborted();
      job.output = path.join(job.directory, 'movie.mp4');
      await render({ ...plan, files, directory, output: job.output, signal, onProgress(frames) {
        if (!signal.aborted && Number.isSafeInteger(frames) && frames > report.completedFrames) {
          report.completedFrames = Math.min(frames, report.totalFrames);
        }
      } });
      signal.throwIfAborted();
      await remove(directory);
      const stat = await fs.lstat(job.output);
      if (!stat.isFile() || !stat.size) throw fail('failed', 500);
      if (stat.size > FILM_RENDER_LIMITS.outputBytes) throw fail('limit', 413);
      const { size, sha256 } = await fingerprint(job.output, { signal });
      // Recheck live bytes, saved episode, World and latest cut after encoding.
      await readPlan(input, signal, plan.summary.assetIds);
      signal.throwIfAborted();
      job.saved = { input, assetIds: plan.summary.assetIds };
      Object.assign(report, { status: 'completed', completedFrames: report.totalFrames, bytes: size, sha256 });
    } catch (error) {
      // A cleanup error must not leave an uncaught background rejection.
      // Retirement also removes the directory on release, expiry and close.
      await remove(job.directory).catch(() => {});
      if (signal.aborted) report.status = 'cancelled';
      else Object.assign(report, { status: 'failed', errorCode: renderError(error).errorCode });
    } finally {
      active = null;
      job.expiresAt = Date.now() + ttlMs;
      job.timer = setTimeout(() => retire(job).catch(() => {}), ttlMs);
      job.timer.unref();
    }
  }

  async function start(input) {
    if (!exact(input, startKeys) || !uuid(input.episodeObjectId)
      || typeof input.expectedWorldId !== 'string' || !input.expectedWorldId || input.expectedWorldId.length > 128
      || !revision(input.expectedRevision) || !revision(input.sourceRevision) || !revision(input.fingerprint)
      || typeof input.cutId !== 'string' || !/^C\d{3}$/.test(input.cutId)) throw fail('invalid');
    if (!canRender()) throw fail('unavailable', 503);
    if (active) throw fail('busy', 409);
    // Claim the single slot before the first asynchronous World read.
    const job = active = { controller: new AbortController(), readers: new Set() };
    const { episodeObjectId, cutId, fingerprint, sourceRevision } = input;
    try {
      job.admission = admit(input, job.controller.signal);
      const saved = await job.admission;
      job.admission = null;
      job.controller.signal.throwIfAborted();
      const jobId = randomUUID();
      job.report = { jobId, status: 'running', episodeObjectId, cutId, fingerprint, sourceRevision,
        completedFrames: 0, totalFrames: saved.plan.summary.totalFrames, fileName: 'viento-' + cutId + '-' + jobId + '.mp4' };
      jobs.set(jobId, job);
      job.done = execute(job, input, saved);
      return { ...job.report };
    } catch (error) {
      active = null;
      throw renderError(error);
    }
  }

  // Register only bytes from the retained result. The job owns the original
  // request and source list, neither can be replaced by an import caller.
  async function register(job) {
    const { signal } = job.controller;
    const { bytes, sha256, cutId } = job.report;
    const { input, assetIds } = job.saved;
    const stat = await fs.lstat(job.output);
    if (!stat.isFile() || stat.size !== bytes) throw conflict();
    const file = createReadStream(job.output, { signal, flags: constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK });
    file.on('error', () => {}); // Opening can fail before the importer starts consuming.
    try {
      const name = 'viento-' + cutId + '-' + sha256.slice(0, 12) + '.mp4';
      const { asset, reused } = await importMediaAsset(root, file, name, {
        maxBytes: bytes, matchExtension: true,
        async beforeCommit(content, destination) {
          if (content.size !== bytes || content.sha256 !== sha256) throw conflict();
          if (destination && (await fingerprint(destination, { signal })).sha256 !== sha256) throw conflict();
          await readPlan(input, signal, assetIds);
        },
      });
      return { assetId: asset.id, assetRevision: 'sha256:' + sha256, reused };
    } finally { file.destroy(); }
  }

  async function command(input) {
    if (input?.action === 'start') return start({ ...input });
    if (!exact(input, ['action', 'jobId']) || !['status', 'cancel', 'release', 'import'].includes(input.action)) throw fail('invalid');
    const job = lookup(input.jobId);
    if (input.action === 'import') {
      if (!job.saved || job.report.status !== 'completed') throw fail('missing', 404);
      if (job.importing) throw fail('busy', 409);
      const task = job.importing = register(job);
      job.readers.add(task);
      try { return await task; }
      catch (error) {
        if (error.errorCode === 'media_import_rejected' || error.code === 'ENOENT') throw conflict();
        throw renderError(error);
      } finally { job.readers.delete(task); job.importing = null; }
    }
    if (input.action === 'release') {
      if (job === active) throw fail('busy', 409);
      const retired = retire(job);
      if (job.readers.size) retired.catch(() => {});
      else await retired;
      return { released: true };
    }
    if (input.action === 'cancel' && job === active) {
      job.controller.abort();
      await job.done;
    }
    return { ...job.report };
  }

  async function download(id, send) {
    const job = lookup(id);
    if (job.report.status !== 'completed') throw fail('missing', 404);
    const transfer = Promise.resolve().then(() => send({ file: job.output, fileName: job.report.fileName, signal: job.controller.signal }));
    job.readers.add(transfer);
    try { return await transfer; }
    catch { throw fail('failed', 500); }
    finally { job.readers.delete(transfer); }
  }

  const service = {
    available: canRender, command, download,
    getStatus: id => ({ ...lookup(id).report }),
    async wait(id) { const job = lookup(id); await job.done; return { ...job.report }; },
    close() {
      closing ??= (async () => {
        active?.controller.abort();
        for (const job of jobs.values()) job.controller.abort();
        await Promise.allSettled([active?.admission, active?.done]);
        await Promise.allSettled([...jobs.values()].map(retire));
        services.delete(service);
      })();
      return closing;
    },
  };
  services.add(service);
  return service;
}
