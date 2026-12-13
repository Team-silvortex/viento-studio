import test from 'node:test';
import assert from 'node:assert/strict';
import { dependencies, exclude } from './helpers/module-boundaries.mjs';
import { createFilmHost } from '../lib/film-host.mjs';

test('film endpoint metadata is a leaf and neither HTTP transport loads the production model', async () => {
  assert.deepEqual(await dependencies('engine/film-contract.mjs'), []);
  for (const entry of ['web/modules/app-film-service.js', 'web/modules/app-doc-service.js',
    'scripts/lib/film-http-routes.mjs', 'scripts/lib/doc-server-routes.mjs']) {
    await exclude(entry, /^engine\/film-(?!contract\.mjs$)|^scripts\/lib\/film-.*(?:service|jobs|ffmpeg|host)\.mjs$/);
  }
  await exclude('web/modules/app-film-service.js', /app-doc-service\.js$/);
  await exclude('web/modules/app-doc-service.js', /app-film-service\.js$/);
  await exclude('scripts/lib/film-http-routes.mjs', /doc-server-routes\.mjs$/);
});

test('an approved movie can be delivered without a renderer, and rendering needs no ZIP service', async () => {
  await exclude('scripts/film-delivery.mjs', /\/film-render(?:-|\.)/);
  await exclude('scripts/film-render.mjs', /\/film-delivery(?:-|\.)/);
  await exclude('scripts/lib/film-render-jobs.mjs', /film-render-(?:service|ffmpeg)|^node:child_process$/);
});

test('film control and editor actions have no host job, package, storage or presentation dependency', async () => {
  await exclude('scripts/lib/leselang-film-service.mjs', /^(?:web\/|scripts\/(?!lib\/leselang-film-)|node:(?!crypto$))/);
  await exclude('engine/film-editor.mjs', /^(?!engine\/)|^engine\/film-render/);
});

test('a disabled local adapter does not grant Lese access to host commands or turn off independent delivery', async t => {
  const host = createFilmHost('.', { filmDeliveryEnabled: true, filmRenderEnabled: false });
  t.after(() => Promise.all([host.services.filmDelivery.close(), host.services.filmRender.close()]));
  assert.deepEqual(host.capabilities(), { filmRender: false, filmDelivery: true });
  assert.deepEqual(Object.keys(host.controls).sort(), ['canReadFilmRenderStatus', 'filmEpisode', 'filmRenderStatus']);
  assert.equal(host.controls.filmEpisode, host.services.filmEpisode);
  assert.equal(host.controls.canReadFilmRenderStatus(), false);
});
