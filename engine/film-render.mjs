// Freeze only the active saved cut. Both renderers and control clients
// derive this plan from the document, never from an uploaded timeline.
import { readFilmEpisode } from './film-episode.mjs';
import { prepareCurrentFilmHandoff } from './film-handoff.mjs';
import { createFilmPlayback, filmPlaybackFrame } from './film-playback.mjs';
import { createError } from './service-error.mjs';

import { FILM_RENDER_LIMITS } from './film-contract.mjs';
export { FILM_RENDER_PATH, FILM_RENDER_LIMITS } from './film-contract.mjs';

function limit() {
  throw createError(413, 'The cut exceeds the local movie export limits.', {}, 'film_render_limit');
}

export async function prepareFilmRender(directory) {
  const { content, worldId, revision, sourceRevision } = directory;
  let cut, timeline;
  const limits = FILM_RENDER_LIMITS;
  try {
    const episode = readFilmEpisode(content);
    cut = episode.cuts?.at(-1);
    if (cut) {
      // Avoid projecting every repeated cue of an overlong sequence.
      const frames = cut.clips.reduce((sum, clip) => sum + clip.sourceOut - clip.sourceIn, 0);
      if (frames * cut.rate.denominator > limits.seconds * cut.rate.numerator) limit();
      timeline = await prepareCurrentFilmHandoff(episode, directory);
    }
  } catch (error) {
    if (error.reason === 'issues' || error.reason === 'cut') {
      throw createError(409, 'Recheck the episode and its sources.', {}, 'film_render_conflict');
    }
    if (error.errorCode !== 'film_episode_invalid') throw error;
  }
  if (!timeline) throw createError(400, 'Select a saved timeline.', {}, 'film_render_invalid');
  const { width, height, cues } = timeline.episode;
  const { totalFrames } = timeline.timing;
  const { numerator, denominator } = cut.rate;
  const durationSeconds = totalFrames * denominator / numerator;
  const assetIds = timeline.references.filter(item => item.kind).map(item => item.id);
  if (width % 2 || height % 2 || Math.max(width, height) > limits.dimension || width * height > limits.pixels
    || assetIds.length > limits.assets) limit();
  const playback = createFilmPlayback(cut, cues);
  if (playback.audio.length > limits.audioSpans
    || playback.audio.reduce((sum, span) => sum + span.endSeconds - span.startSeconds, 0) > limits.audioSeconds) limit();
  const summary = { cutId: cut.id, fingerprint: timeline.fingerprint, width, height, rate: playback.rate,
    totalFrames, durationSeconds, assetIds, sourceRevision, worldId, revision };
  return { timeline, playback, summary };
}

// Strip repeated author text and audio lists from the frame stream. The
// drawing adapter gets sampled rectangles, never a second animation clock.
export function filmRenderFrame(playback, frame) {
  const { index, sourceFrame, transition, layers } = filmPlaybackFrame(playback, frame);
  return { index, sourceFrame,
    ...(transition && { transition: { kind: transition.kind, progress: transition.progress, sourceFrame: transition.sourceFrame } }),
    layers: (layers || []).map(({ id, x, y, width, height, opacity, sourceFrame }) =>
      ({ id, x, y, width, height, opacity, sourceFrame })) };
}
