import { createFilmDeliveryService } from './film-delivery-service.mjs';
import { createFilmRenderService } from './film-render-service.mjs';
import { createFilmEpisodeService } from './film-episode-service.mjs';

// One saved-episode reader per project. Control clients receive only reads,
// never the command, file lease, registration or package ports.
export function createFilmHost(root, { filmDeliveryEnabled, filmRenderEnabled } = {}) {
  const filmEpisode = createFilmEpisodeService(root);
  const filmDelivery = filmDeliveryEnabled ? createFilmDeliveryService(root, { filmEpisode }) : null;
  const filmRender = createFilmRenderService(root, { filmEpisode, enabled: filmRenderEnabled });
  return {
    services: { filmEpisode, filmDelivery, filmRender },
    controls: { filmEpisode, filmRenderStatus: filmRender.getStatus, canReadFilmRenderStatus: filmRender.available },
    capabilities: () => ({ filmRender: filmRender.available(), filmDelivery: Boolean(filmDelivery) }),
  };
}
