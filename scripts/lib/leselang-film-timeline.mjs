import { projectFilmLayers } from '../../engine/film-layers.mjs';
import { prepareFilmStoryboard } from '../../engine/film-handoff.mjs';
import { createFilmPlayback, filmPlaybackFrame } from '../../engine/film-playback.mjs';
import { filmCutTimeline, inspectFilmCut, projectFilmCues } from '../../engine/film-timeline.mjs';
import { leselangError, leselangJson, leselangPage } from '../../engine/leselang-control.mjs';

// Escaped text can exceed the VM budget even when the input fits. Never
// present a partial subtitle as the authored text or block subsequent rows.
export function layerJson(layer, index, wrap) {
  try { return leselangJson(wrap({ index, ...layer })); }
  catch (error) {
    if (error.errorCode !== 'leselang_scalar_limit' || layer.text === undefined) throw error;
    const { text, ...rest } = layer;
    return leselangJson(wrap({ index, ...rest, textOmitted: true, textLength: text.length }));
  }
}

// IDs in historical cuts remain readable after the plan changes. Only the
// latest cut is editable, and re-deriving a cut always uses the saved plan.
export function createFilmTimeline(read, signal) {
  const missing = () => { throw leselangError('leselang_directory_entry_missing', 'Select a saved cut, clip or layer.', 404); };
  const select = (entry, id = '') => {
    const cuts = entry.episode.cuts || [];
    return (id === '' ? cuts.at(-1) : cuts.find(cut => cut.id === id)) ?? missing();
  };
  async function plan(entry) {
    if (entry.issues.length) return null;
    entry.handoff ??= prepareFilmStoryboard(entry.episode, entry.directory);
    const handoff = await entry.handoff;
    signal.throwIfAborted();
    return handoff;
  }
  function inspect(entry, cut, handoff) {
    return handoff ? inspectFilmCut(cut, handoff, entry.directory) : entry.issues;
  }
  function summarize(entry, cut, handoff) {
    const { id, parentId, rate, planFingerprint } = cut;
    const issues = inspect(entry, cut, handoff);
    const { totalFrames, clips } = filmCutTimeline(cut);
    const planStatus = !handoff ? 'blocked' : handoff.fingerprint !== planFingerprint ? 'stale' : 'current';
    const cues = planStatus === 'current' ? projectFilmCues(cut, entry.episode.cues) : null;
    const summary = { id, parentId, rate, planFingerprint, planStatus, sourceRevision: entry.sourceRevision,
      totalFrames, clipCount: clips.length, audioClipCount: (cut.audioTracks || []).reduce((n, track) => n + track.clips.length, 0),
      layerCount: cut.layers?.length ?? 0, keyframeCount: cut.keyframes?.length ?? 0,
      transitionCount: cut.transitions?.length ?? 0, issueCount: issues.length, firstIssue: issues[0],
      cueSpanCount: cues?.spans.length, omittedCueCount: cues?.omittedCueIds.length };
    return { summary, clips };
  }
  // Resolve timing and mix only against the plan and sources the cut was built from.
  function requireCurrent(entry, cut, handoff) {
    if (!handoff) throw leselangError('leselang_film_plan_invalid', 'Resolve the episode diagnostics first.', 422);
    const issues = inspect(entry, cut, handoff);
    if (issues.some(issue => issue.code === 'stale')) {
      throw leselangError('leselang_film_cut_stale', 'The plan changed. Generate a new cut first.', 409);
    }
    if (issues.length) throw leselangError('leselang_film_cut_invalid', 'Check the saved cut references first.', 422);
  }
  // A saved frame is only a query. Keep the latest projection in this run
  // so frame and audio reads share timing without starting a media player.
  async function locate({ episode_object_id: id, cut_id, frame }) {
    const entry = await read(id), cut = select(entry, cut_id);
    if (entry.playback?.cut !== cut) {
      requireCurrent(entry, cut, await plan(entry));
      entry.playback = { cut, plan: createFilmPlayback(cut, entry.episode.cues) };
    }
    const playback = entry.playback.plan;
    return { cutId: cut.id, sourceRevision: entry.sourceRevision, rate: cut.rate, totalFrames: playback.totalFrames,
      ...filmPlaybackFrame(playback, Number(frame)) };
  }
  const handlers = {
    'studio.film.cuts.page': async ({ episode_object_id: id, offset }) =>
      leselangPage(((await read(id)).episode.cuts || []).map(cut => cut.id), offset),
    'studio.film.cut.summary': async ({ episode_object_id: id, cut_id }) => {
      const entry = await read(id);
      const cut = select(entry, cut_id);
      const { summary } = summarize(entry, cut, await plan(entry));
      return leselangJson({ ...summary, active: entry.episode.cuts.at(-1).id === cut.id });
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
    'studio.film.cut.frame': async args => {
      const { audio, layers = [], ...position } = await locate(args);
      return leselangJson({ ...position, audioCount: audio.length,
        layerCount: layers.length, layerIds: layers.map(layer => layer.id) });
    },
    'studio.film.layers.page': async ({ episode_object_id: id, cut_id, offset }) => {
      const entry = await read(id), cut = select(entry, cut_id);
      const rows = projectFilmLayers(cut, filmCutTimeline(cut).totalFrames);
      return leselangPage(rows, offset, (row, index) => layerJson(row, index, layer =>
        ({ cutId: cut.id, sourceRevision: entry.sourceRevision, ...layer })));
    },
  };
  return { handlers, read, select, missing, plan, summarize, requireCurrent, locate };
}
