import path from 'node:path';
import { prepareFilmRender } from '../engine/film-render.mjs';
import { createError } from '../engine/service-error.mjs';
import { createFilmEpisodeService } from './lib/film-episode-service.mjs';
import { createFilmRenderService } from './lib/film-render-service.mjs';
import { filmOutputOptions, runFilmOutputCli } from './lib/film-output-cli.mjs';

export async function runFilmRenderCommand(argv, { signal } = {}) {
  const { root, episodeObjectId, output, publish } = await filmOutputOptions('render', argv, signal);
  const filmEpisode = createFilmEpisodeService(root);
  const service = createFilmRenderService(root, { filmEpisode });
  try {
    if (!service.available()) throw createError(503, 'Local rendering is unavailable.', {}, 'film_render_unavailable');
    const directory = await filmEpisode({ episodeObjectId }, { signal });
    const { summary } = await prepareFilmRender(directory);
    signal?.throwIfAborted();
    const { jobId } = await service.command({ action: 'start', episodeObjectId, expectedWorldId: summary.worldId,
      expectedRevision: summary.revision, sourceRevision: summary.sourceRevision, cutId: summary.cutId, fingerprint: summary.fingerprint });
    const cancel = () => { void service.command({ action: 'cancel', jobId }).catch(() => {}); };
    signal?.addEventListener('abort', cancel, { once: true });
    if (signal?.aborted) cancel();
    try {
      const report = await service.wait(jobId);
      if (report.status !== 'completed') return { ok: false, ...report };
      await publish(send => service.download(jobId, send));
      return { ok: true, ...report, fileName: path.basename(output), output };
    } finally { signal?.removeEventListener('abort', cancel); }
  } finally { await service.close(); }
}

await runFilmOutputCli(import.meta.url, 'render', runFilmRenderCommand);
