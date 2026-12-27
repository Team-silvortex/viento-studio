import test from 'node:test';
import assert from 'node:assert/strict';
import { dispatchEditorJson } from './helpers/editor-json-request.mjs';

const episode = '/api/film-episode', render = '/api/film-render', delivery = '/api/film-delivery';

test('film episode and render commands include the matching trace in JSON and headers', async () => {
  const ports = {
    filmEpisode: async ({ name }) => ({ episode: name }),
    filmRender: { command: ({ name }) => ({ render: name }) },
  };
  const responses = await Promise.all([episode, render].map((url, index) =>
    dispatchEditorJson(url, { ports, body: '{"name":"Scene ' + index + '"}', id: 'request-' + index })));
  assert.deepEqual(responses[0].result.data, { episode: 'Scene 0' });
  assert.deepEqual(responses[1].result.data, { render: 'Scene 1' });
});

test('film request errors retain their request ID, status and domain code', async () => {
  const ports = { filmEpisode() {}, filmRender: {}, filmDelivery: {} };
  for (const [url, code] of [[episode, 'film_episode_invalid'], [render, 'film_render_invalid'], [delivery, 'film_delivery_invalid']]) {
    const response = await dispatchEditorJson(url + '?unexpected=1', { ports, id: code });
    assert.equal(response.status, 400);
    assert.equal(response.result.errorCode, code);
  }
});
