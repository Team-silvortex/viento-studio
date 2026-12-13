// A run binds every result to one saved episode source and World revision.
// No path, unsaved editor buffer or publication port crosses this boundary.
import { createHash } from 'node:crypto';
import { prepareFilmHandoff } from '../../engine/film-handoff.mjs';
import { createFilmPlayback, filmPlaybackFrame } from '../../engine/film-playback.mjs';
import { createFilmCut, editFilmCut, filmCutTimeline, inspectFilmCut, nextFilmCut, projectFilmCues } from '../../engine/film-timeline.mjs';
import { inspectFilmEpisode, moveFilmShot, readFilmEpisode } from '../../engine/film-episode.mjs';
import { LESELANG_LIMITS, leselangError, leselangJson, leselangObject, leselangPage, leselangText } from '../../engine/leselang-control.mjs';

export function createLeselangFilmHandlers({ filmEpisode, view, signal }) {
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
  return {
    ...timelineHandlers(read, signal),
    'studio.film.episodes.page': async ({ offset }) => leselangPage(await read(null), offset),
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

// IDs in historical cuts remain readable after the plan changes. Only the
// latest cut is editable, and re-deriving a cut always uses the saved plan.
function timelineHandlers(read, signal) {
  const missing = () => { throw leselangError('leselang_directory_entry_missing', 'Select a saved cut and clip.', 404); };
  const select = (entry, id = '') => {
    const cuts = entry.episode.cuts || [];
    return (id === '' ? cuts.at(-1) : cuts.find(cut => cut.id === id)) ?? missing();
  };
  async function plan(entry) {
    if (entry.issues.length) return null;
    entry.handoff ??= prepareFilmHandoff(entry.content, entry.directory);
    const handoff = await entry.handoff;
    signal.throwIfAborted();
    return handoff;
  }
  function inspect(entry, cut, handoff) {
    return handoff ? inspectFilmCut(cut, handoff, entry.directory) : entry.issues;
  }
  function describe(entry, cut, handoff, preview) {
    const { id, parentId, rate, planFingerprint } = cut;
    const issues = inspect(entry, cut, handoff);
    const { totalFrames, clips } = filmCutTimeline(cut);
    const planStatus = !handoff ? 'blocked' : handoff.fingerprint !== planFingerprint ? 'stale' : 'current';
    const cues = planStatus === 'current' ? projectFilmCues(cut, entry.episode.cues) : null;
    const summary = { id, parentId, rate, planFingerprint, planStatus, sourceRevision: entry.sourceRevision,
      totalFrames, clipCount: clips.length, issueCount: issues.length, firstIssue: issues[0],
      cueSpanCount: cues?.spans.length, omittedCueCount: cues?.omittedCueIds.length };
    if (!preview) return leselangJson({ ...summary, active: entry.episode.cuts.at(-1).id === id });
    // Return the exact affected range, never a truncated episode or cut.
    const start = preview.type === 'create' ? 0 : clips.findIndex(row => row.id === preview.clipId);
    return leselangJson({ ...summary, preview: true, clips: clips.slice(start, start + (preview.type === 'split' ? 2 : 1)) });
  }
  // A saved frame is only a query. Keep the latest projection in this run
  // so frame and audio reads share timing without starting a media player.
  async function locate({ episode_object_id: id, cut_id, frame }) {
    const entry = await read(id), cut = select(entry, cut_id);
    if (entry.playback?.cut !== cut) {
      const handoff = await plan(entry);
      if (!handoff) throw leselangError('leselang_film_plan_invalid', 'Resolve the episode diagnostics before looking up frames.', 422);
      const issues = inspect(entry, cut, handoff);
      if (issues.some(issue => issue.code === 'stale')) {
        throw leselangError('leselang_film_cut_stale', 'The plan changed. Generate a new cut first.', 409);
      }
      if (issues.length) throw leselangError('leselang_film_cut_invalid', 'Check the saved clip references before looking up frames.', 422);
      entry.playback = { cut, plan: createFilmPlayback(cut, entry.episode.cues) };
    }
    const playback = entry.playback.plan;
    return { cutId: cut.id, sourceRevision: entry.sourceRevision, rate: cut.rate, totalFrames: playback.totalFrames,
      ...filmPlaybackFrame(playback, Number(frame)) };
  }
  async function preview(id, command) {
    const entry = await read(id);
    const handoff = await plan(entry);
    if (!handoff) throw leselangError('leselang_film_plan_invalid', 'Resolve the episode diagnostics before editing.', 422);
    if (command.type === 'create') {
      const cut = createFilmCut(handoff, entry.directory, command.rate, entry.episode.cuts?.at(-1));
      return describe(entry, cut, handoff, command);
    }
    const parent = select(entry);
    if (parent.planFingerprint !== handoff.fingerprint) {
      throw leselangError('leselang_film_cut_stale', 'The plan changed. Generate a new cut first.', 409);
    }
    const cut = nextFilmCut(editFilmCut(parent, command, entry.directory), parent);
    return describe(entry, cut, handoff, command);
  }
  return {
    'studio.film.cuts.page': async ({ episode_object_id: id, offset }) =>
      leselangPage(((await read(id)).episode.cuts || []).map(cut => cut.id), offset),
    'studio.film.cut.summary': async ({ episode_object_id: id, cut_id }) => {
      const entry = await read(id);
      return describe(entry, select(entry, cut_id), await plan(entry));
    },
    'studio.film.cut.diagnostics': async ({ episode_object_id: id, cut_id, offset }) => {
      const entry = await read(id);
      const issues = inspect(entry, select(entry, cut_id), await plan(entry));
      return leselangPage(issues.map(({ code, path }) => leselangJson({ code, path })), offset);
    },
    'studio.film.clips.page': async ({ episode_object_id: id, cut_id, offset }) =>
      leselangPage(select(await read(id), cut_id).clips.map(clip => clip.id), offset),
    'studio.film.clip.summary': async ({ episode_object_id: id, cut_id, clip_id }) => {
      const cut = select(await read(id), cut_id);
      const clip = filmCutTimeline(cut).clips.find(row => row.id === clip_id) ?? missing();
      return leselangJson({ cutId: cut.id, clip });
    },
    'studio.film.cut.create': ({ episode_object_id: id, numerator, denominator }) =>
      preview(id, { type: 'create', rate: { numerator: Number(numerator), denominator: Number(denominator) } }),
    'studio.film.clip.trim': ({ episode_object_id: id, clip_id: clipId, source_in, source_out }) =>
      preview(id, { type: 'trim', clipId, sourceIn: Number(source_in), sourceOut: Number(source_out) }),
    'studio.film.clip.move': ({ episode_object_id: id, clip_id: clipId, direction }) =>
      preview(id, { type: 'move', clipId, direction }),
    'studio.film.clip.replace': ({ episode_object_id: id, clip_id: clipId, asset_id: assetId }) =>
      preview(id, { type: 'replace', clipId, assetId }),
    'studio.film.clip.split': ({ episode_object_id: id, clip_id: clipId, at }) =>
      preview(id, { type: 'split', clipId, at: Number(at) }),
    'studio.film.cut.frame': async args => {
      const { audio, ...position } = await locate(args);
      return leselangJson({ ...position, audioCount: audio.length });
    },
    'studio.film.cut.audio.page': async args =>
      leselangPage((await locate(args)).audio.map(leselangJson), args.offset),
  };
}
