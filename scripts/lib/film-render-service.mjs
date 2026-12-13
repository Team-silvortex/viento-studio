import { createFilmEpisodeService } from './film-episode-service.mjs';
import { filmRenderAvailable, renderFilmMovie } from './film-render-ffmpeg.mjs';
import { createFilmRenderJobs } from './film-render-jobs.mjs';

export { stopFilmRenderServices } from './film-render-jobs.mjs';

// The local CLI and editor share this binding. Other hosts can supply their
// own adapter directly to createFilmRenderJobs without loading FFmpeg.
export function createFilmRenderService(root, {
  filmEpisode = createFilmEpisodeService(root), render = renderFilmMovie,
  enabled = process.env.VIENTO_DISABLE_FILM_RENDER !== '1', available = filmRenderAvailable, ttlMs,
} = {}) {
  return createFilmRenderJobs(root, { filmEpisode, render, available, enabled, ttlMs });
}
