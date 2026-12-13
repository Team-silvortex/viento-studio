// A run binds every result to one saved episode source and World revision.
// No path, unsaved editor buffer or publication port crosses this boundary.
import { createHash } from 'node:crypto';
import { inspectFilmEpisode, moveFilmShot, readFilmEpisode } from '../../engine/film-episode.mjs';
import { LESELANG_LIMITS, LESELANG_FILM_SCOPE, LESELANG_FILM_MOTION_SCOPE, isLeselangFilmScope,
  leselangError, leselangJson, leselangObject, leselangPage, leselangText } from '../../engine/leselang-control.mjs';
import { createFilmTimeline } from './leselang-film-timeline.mjs';
import { filmEditHandlers } from './leselang-film-edit.mjs';
import { filmMotionHandlers } from './leselang-film-motion.mjs';
import { renderHandlers, deliveryHandlers } from './leselang-film-output.mjs';

export function createLeselangFilmHandlers({ scope, filmEpisode, filmRenderStatus, view, signal }) {
  if (scope !== undefined && !isLeselangFilmScope(scope)) {
    throw leselangError('leselang_request_invalid', 'Select a Film control scope.');
  }
  const conflict = () => { throw leselangError('leselang_world_changed', 'Saved Film sources changed. Reload and run again.', 409); };
  const cache = new Map();
  async function capture(id) {
    if (!filmEpisode) throw leselangError('leselang_domain_unavailable', 'Film episode inspection is unavailable.', 422);
    if (id !== null) leselangObject(view, id);
    const raw = await filmEpisode({ episodeObjectId: id }, { signal });
    signal.throwIfAborted();
    if (raw?.worldId !== view.worldId || raw.revision !== view.revision
      || !Array.isArray(raw.documents) || !Array.isArray(raw.assets)) conflict();
    const entries = raw.documents.filter(doc => doc.type === 'episode');
    for (const doc of entries) {
      const object = leselangObject(view, doc.id);
      if (object.typeRef !== 'io.viento.document/episode' || object.documentRefs?.[0]?.sourceRevision !== doc.revision) conflict();
    }
    if (id === null) return entries.map(doc => doc.id);
    if (!entries.some(doc => doc.id === id && doc.revision === raw.sourceRevision)
      || typeof raw.content !== 'string'
      || raw.sourceRevision !== 'sha256:' + createHash('sha256').update(raw.content).digest('hex')) conflict();
    const episode = readFilmEpisode(raw.content);
    const { totalMs, issues } = inspectFilmEpisode(episode, raw);
    return { episode, sourceRevision: raw.sourceRevision, content: raw.content, totalMs, issues, directory: raw };
  }
  const read = id => {
    if (!cache.has(id)) cache.set(id, capture(id));
    return cache.get(id);
  };
  // The VM always chooses one registry. Direct callers can still inspect
  // both families together against a single saved snapshot.
  const { handlers: queries, ...timeline } = createFilmTimeline(read, signal);
  const handlers = {
    'studio.film.episodes.page': async ({ offset }) => leselangPage(await read(null), offset),
    ...queries,
  };
  if (scope === LESELANG_FILM_SCOPE || scope === undefined) {
    Object.assign(handlers, episodeHandlers(read), filmEditHandlers(timeline));
  }
  if (scope === LESELANG_FILM_MOTION_SCOPE || scope === undefined) {
    Object.assign(handlers, filmMotionHandlers(timeline), renderHandlers(read, filmRenderStatus, signal),
      deliveryHandlers(read, signal));
  }
  return handlers;
}

function episodeHandlers(read) {
  return {
    'studio.film.episode.summary': async ({ episode_object_id: id }) => {
      const { episode, sourceRevision, totalMs, issues } = await read(id);
      const { episodeId, version, title, language, width, height, budgetMs, noVoice, noMusic } = episode;
      return leselangJson({ objectId: id, sourceRevision, episodeId, version, title, language, width, height,
        budgetMs, totalMs, noVoice, noMusic, shotCount: episode.shots.length, cueCount: episode.cues.length,
        assetCount: episode.assets.length, reviewCount: episode.reviews.length, issueCount: issues.length,
        cutCount: episode.cuts?.length || 0, activeCutId: episode.cuts?.at(-1)?.id || '' });
    },
    'studio.film.episode.diagnostics': async ({ episode_object_id: id, offset }) =>
      leselangPage((await read(id)).issues.map(({ code, path }) => leselangJson({ code, path })), offset),
    'studio.film.shots.page': async ({ episode_object_id: id, offset }) =>
      leselangPage((await read(id)).episode.shots.map(shot => shot.id), offset),
    'studio.film.shot.summary': async ({ episode_object_id: id, shot_id }) => {
      const { episode } = await read(id);
      const index = episode.shots.findIndex(shot => shot.id === shot_id);
      if (!shot_id || index < 0 || episode.shots.findLastIndex(shot => shot.id === shot_id) !== index) {
        throw leselangError('leselang_directory_entry_missing', 'Select one unambiguous saved shot ID.', 404);
      }
      return leselangJson({ index, shot: episode.shots[index], cues: episode.cues.filter(cue => cue.shotId === shot_id) });
    },
    'studio.film.shot.move': async ({ episode_object_id: id, shot_id, direction }) => {
      const { content } = await read(id);
      const moved = moveFilmShot(content, shot_id, direction);
      try { return leselangText(moved, LESELANG_LIMITS.scalarBytes); }
      catch { throw leselangError('leselang_scalar_limit', 'The complete episode draft exceeds the 4096-byte operation budget.', 413); }
    },
  };
}
