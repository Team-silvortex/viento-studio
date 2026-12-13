// Wire names and hard limits shared by the host, control clients and UI.
// This module must stay independent of the production model and codecs.
export const FILM_EPISODE_PATH = '/api/film-episode';
export const FILM_RENDER_PATH = '/api/film-render';
export const FILM_RENDER_LIMITS = Object.freeze({
  seconds: 120, pixels: 3840 * 2160, dimension: 4096, assets: 128,
  audioSpans: 512, audioSeconds: 1200, assetBytes: 512 * 1024 ** 2, outputBytes: 256 * 1024 ** 2,
});
export const FILM_DELIVERY_PATH = '/api/film-delivery';
export const FILM_DELIVERY_MAX_BYTES = 272 * 1024 ** 2;
