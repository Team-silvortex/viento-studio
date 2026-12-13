// A delivery is a read of one saved master. The request supplies the
// identities seen in the editor, never paths, notes, ZIP entries or bytes.
import { createHash } from 'node:crypto';
import { constants, createReadStream, createWriteStream } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import yazl from 'yazl';
import { FILM_DELIVERY_MAX_BYTES } from '../../engine/film-contract.mjs';
import { prepareFilmDelivery } from '../../engine/film-delivery.mjs';
import { MEDIA_MAX_BYTES } from '../../engine/media-format.mjs';
import { createError } from '../../engine/service-error.mjs';
import { resolveContainedPath } from './contained-path.mjs';
import { createFilmEpisodeService } from './film-episode-service.mjs';
import { filmOutputDirectory } from './film-output.mjs';
import { fingerprint, portablePath, resolveAssetRoot } from './workspace.mjs';

const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const revision = value => typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value);
const keys = ['episodeObjectId', 'expectedWorldId', 'expectedRevision', 'sourceRevision', 'fingerprint', 'assetId', 'assetRevision'];
const fail = (code, status = 400) => createError(status, 'Film delivery request rejected.', {}, 'film_delivery_' + code);
const conflict = () => fail('conflict', 409);
const limit = () => fail('limit', 413);

export function deliveryRequest(episodeObjectId, directory, { receipt }) {
  return { episodeObjectId, expectedWorldId: directory.worldId, expectedRevision: directory.revision,
    sourceRevision: directory.sourceRevision, fingerprint: receipt.fingerprint,
    assetId: receipt.assetId, assetRevision: receipt.assetRevision };
}

function validate(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).length !== keys.length
    || !keys.every(key => Object.hasOwn(input, key)) || !uuid(input.episodeObjectId) || !uuid(input.assetId)
    || typeof input.expectedWorldId !== 'string' || !input.expectedWorldId || input.expectedWorldId.length > 128
    || ![input.expectedRevision, input.sourceRevision, input.fingerprint, input.assetRevision].every(revision)) {
    throw fail('invalid');
  }
}

async function writeArchive(root, asset, { manifest, handoff, chain }, file, signal) {
  if (!portablePath(asset.path)) throw conflict();
  const store = resolveAssetRoot(root);
  const base = path.resolve(store) === path.join(root, 'assets') ? root : store;
  const movie = await resolveContainedPath(base, path.join(store, asset.path));
  const stat = await fs.lstat(movie);
  if (!stat.isFile() || !stat.size) throw conflict();
  if (stat.size > MEDIA_MAX_BYTES) throw limit();
  const entries = [['manifest.json', manifest], [manifest.plan, handoff], [manifest.reviews, chain]]
    .map(([name, value]) => [name, Buffer.from(JSON.stringify(value, null, 2) + '\n')]);
  const expected = asset.revision.slice('sha256:'.length);
  const checksums = entries.map(([name, data]) => createHash('sha256').update(data).digest('hex') + '  ' + name);
  checksums.push(expected + '  ' + manifest.movie);
  entries.push(['SHA256SUMS', Buffer.from(checksums.join('\n') + '\n')]);
  // Fixed entry times and uncompressed payloads make repeated exports of
  // the same master comparable by hash. Reserve space for ZIP headers.
  if (entries.reduce((n, [, data]) => n + data.length, 4096) > FILM_DELIVERY_MAX_BYTES - MEDIA_MAX_BYTES) throw limit();
  const options = { mtime: new Date(2000, 0, 1), forceDosTimestamp: true, compress: false };
  const zip = new yazl.ZipFile();
  const hash = createHash('sha256');
  const verified = new Transform({
    transform(bytes, encoding, done) { hash.update(bytes); done(null, bytes); },
    flush(done) { done(hash.digest('hex') === expected ? undefined : conflict()); },
  });
  const stop = error => { zip.outputStream.destroy(error); verified.destroy(error); };
  zip.on('error', stop);
  // Keep the input under backpressure and hash the exact bytes sent to ZIP.
  const writing = pipeline(zip.outputStream, createWriteStream(file, { flags: 'wx', mode: 0o600 }), { signal });
  const reading = pipeline(createReadStream(movie, { flags: constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
    end: stat.size - 1 }), verified, { signal });
  try {
    zip.addReadStream(verified, manifest.movie, { ...options, size: stat.size });
    for (const [name, bytes] of entries) zip.addBuffer(bytes, name, options);
    zip.end();
    await Promise.all([writing, reading]);
  } catch (error) {
    stop(error);
    await Promise.allSettled([writing, reading]);
    throw error;
  }
}

export function createFilmDeliveryService(root, { filmEpisode = createFilmEpisodeService(root) } = {}) {
  const host = new AbortController();
  let active;
  async function deliver(input, send, signal) {
    const { episodeObjectId } = input;
    let directory;
    try {
      signal.throwIfAborted();
      const source = await filmEpisode({ episodeObjectId }, { signal });
      const plan = await prepareFilmDelivery(source);
      const expected = deliveryRequest(episodeObjectId, source, plan);
      if (keys.some(key => expected[key] !== input[key])) throw conflict();
      const asset = source.assets.find(row => row.id === input.assetId);
      const temp = await filmOutputDirectory(root, os.tmpdir(), () => fail('failed', 500));
      directory = await fs.mkdtemp(path.join(temp, 'viento-film-delivery-'));
      const file = path.join(directory, 'delivery.zip');
      await writeArchive(root, asset, plan, file, signal);
      const { size, sha256 } = await fingerprint(file, { signal });
      if (size > FILM_DELIVERY_MAX_BYTES) throw limit();
      // Re-read all media, including the selected movie. A same-size
      // replacement need not move the World revision.
      const verifyAssetIds = plan.handoff.references.filter(row => row.kind).map(row => row.id);
      verifyAssetIds.push(asset.id);
      const fresh = await filmEpisode({ episodeObjectId, verifyAssetIds }, { signal });
      if (fresh.worldId !== source.worldId || fresh.revision !== source.revision
        || fresh.sourceRevision !== source.sourceRevision) throw conflict();
      signal.throwIfAborted();
      const report = { bytes: size, sha256, assetId: asset.id, assetRevision: asset.revision,
        cutId: plan.manifest.cutId, decision: plan.receipt.decision, fingerprint: plan.receipt.fingerprint,
        sourceRevision: fresh.sourceRevision };
      await send({ ...report, file, signal });
      return report;
    } catch (error) {
      signal.throwIfAborted();
      if (error.errorCode?.startsWith('film_delivery_')) throw error;
      if (error.statusCode === 413) throw limit();
      if (error.errorCode === 'film_episode_invalid') throw fail('invalid');
      if (error.statusCode === 409 || error.statusCode === 404 || error.errorCode === 'path_forbidden'
        || error.code === 'ENOENT') throw conflict();
      throw fail('failed', 500);
    } finally {
      if (directory) await fs.rm(directory, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
    }
  }

  return {
    async download(input, send, { signal } = {}) {
      validate(input);
      if (active) throw fail('busy', 409);
      const stop = signal ? AbortSignal.any([host.signal, signal]) : host.signal;
      active = deliver({ ...input }, send, stop);
      try { return await active; }
      finally { active = null; }
    },
    async close() {
      host.abort();
      await Promise.allSettled([active]);
    },
  };
}
