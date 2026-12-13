// Saved identities only. A directory read never changes a project or decodes media.
import '../adapters/node-studio-core.mjs';
import path from 'node:path';
import { fingerprint, resolveAssetRoot } from './workspace.mjs';
import { resolveContainedPath } from './contained-path.mjs';
import { readWorldSnapshot } from '../adapters/node-world-projection.mjs';
import { createError } from '../../engine/service-error.mjs';
import { FILM_LAYER_LIMIT } from '../../engine/film-layers.mjs';
import { FILM_AUDIO_LIMIT } from '../../engine/film-audio-tracks.mjs';
import { MEDIA_KINDS } from '../../engine/media-format.mjs';

// Only an explicit handoff or review asks for media bytes. Opening a brief and
// querying a Lese catalog should not stream the entire project's video library.
const conflict = () => createError(409, 'Film media or sources changed.', {}, 'film_episode_conflict');
// Shots, credits, cues, picture clips, independent audio, overlays and a review MP4.
const verificationLimit = 256 + 512 + 512 + 512 + FILM_AUDIO_LIMIT + FILM_LAYER_LIMIT + 1;
const uuid = id => typeof id === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id);
async function verifyMedia(root, assets, ids, signal) {
  const store = resolveAssetRoot(root);
  const boundary = path.resolve(store) === path.resolve(root, 'assets') ? root : store;
  const index = new Map(assets.map(asset => [asset.id, asset]));
  for (const id of ids) {
    signal?.throwIfAborted();
    const asset = index.get(id);
    if (!asset) throw conflict();
    try {
      const location = await resolveContainedPath(boundary, path.join(store, asset.path));
      const actual = await fingerprint(location, { signal });
      if ('sha256:' + actual.sha256 !== asset.revision) throw conflict();
    } catch { signal?.throwIfAborted(); throw conflict(); }
  }
}

export function createFilmEpisodeService(root, { readSnapshot = readWorldSnapshot } = {}) {
  return async function filmEpisode(input, { signal } = {}) {
    const id = input?.episodeObjectId;
    const verify = input?.verifyAssetIds === undefined ? [] : input.verifyAssetIds;
    if (!input || typeof input !== 'object' || Object.keys(input).some(key => !['episodeObjectId', 'verifyAssetIds'].includes(key))
      || !Object.hasOwn(input, 'episodeObjectId') || !(id === null || uuid(id))
      || !Array.isArray(verify) || verify.length > verificationLimit || !verify.every(uuid) || (verify.length && id === null)) {
      throw createError(400, 'Invalid episode selection.', {}, 'film_episode_invalid');
    }
    signal?.throwIfAborted();
    const ids = new Set(verify);
    const { source, projection } = await readSnapshot(root, { signal });
    signal?.throwIfAborted();
    const names = new Map(projection.objects.map(item => [item.id, item.name]));
    const documents = [], assets = [];
    let selected;
    for (const entry of source.documents) {
      const { record, sourcePath, descriptor, sourceRevision } = entry;
      if (!record || !sourceRevision || record.sourcePath !== sourcePath) continue;
      const type = descriptor.documentType;
      if (!['document', 'character', 'location', 'prop', 'episode', 'scene'].includes(type)) continue;
      documents.push({ id: record.id, type, name: names.get(record.id) || sourcePath, sourcePath, revision: sourceRevision });
      if (record.id === id && type === 'episode') selected = entry;
    }
    for (const { record, availability } of source.assets) {
      if (!MEDIA_KINDS.includes(record.kind) || availability !== 'present-unverified' || !record.content?.sha256) continue;
      assets.push({ id: record.id, kind: record.kind, name: record.name, path: record.location.path,
        revision: 'sha256:' + record.content.sha256 });
    }
    if (id !== null && !selected) throw createError(404, 'Saved episode unavailable.', {}, 'film_episode_missing');
    const directory = { worldId: projection.world.id, revision: projection.world.revision, documents, assets,
      ...(selected ? { content: selected.content, sourceRevision: selected.sourceRevision } : {}) };
    if (Buffer.byteLength(JSON.stringify(directory)) > 8 * 1024 * 1024) {
      throw createError(413, 'Film directory is too large.', {}, 'film_episode_limit');
    }
    if (ids.size) {
      await verifyMedia(root, assets, ids, signal);
      const latest = await readSnapshot(root, { signal });
      signal?.throwIfAborted();
      if (latest.projection.world.id !== directory.worldId || latest.projection.world.revision !== directory.revision) throw conflict();
    }
    return directory;
  };
}
