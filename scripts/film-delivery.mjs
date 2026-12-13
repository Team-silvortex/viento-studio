import { prepareFilmDelivery } from '../engine/film-delivery.mjs';
import { createFilmDeliveryService, deliveryRequest } from './lib/film-delivery-service.mjs';
import { createFilmEpisodeService } from './lib/film-episode-service.mjs';
import { filmOutputOptions, runFilmOutputCli } from './lib/film-output-cli.mjs';

export async function runFilmDeliveryCommand(argv, { signal } = {}) {
  const { root, episodeObjectId, output, publish } = await filmOutputOptions('delivery', argv, signal);
  const filmEpisode = createFilmEpisodeService(root);
  const service = createFilmDeliveryService(root, { filmEpisode });
  try {
    const source = await filmEpisode({ episodeObjectId }, { signal });
    const request = deliveryRequest(episodeObjectId, source, await prepareFilmDelivery(source));
    const report = await publish(send => service.download(request, send, { signal }));
    return { ok: true, episodeObjectId, ...report, output };
  } finally { await service.close(); }
}

await runFilmOutputCli(import.meta.url, 'delivery', runFilmDeliveryCommand);
