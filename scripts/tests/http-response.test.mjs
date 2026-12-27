import test from 'node:test';
import assert from 'node:assert/strict';
import { dispatchEditorJson } from './helpers/editor-json-request.mjs';
import { sendApiResponse, sendApiError } from '../lib/doc-server.mjs';
import { exclude } from './helpers/module-boundaries.mjs';

test('a frozen service response still carries the trace of its own HTTP request', async () => {
  const data = Object.freeze({ ok: true, data: Object.freeze({ revision: 3 }) });
  const reply = await dispatchEditorJson('/api/world', {
    method: 'GET', id: 'current', ports: { queryWorld: () => data },
  });
  assert.equal(reply.status, 200);
  assert.deepEqual(reply.result, { ...data, requestId: 'current' });
  assert.equal(Object.hasOwn(data, 'requestId'), false);
});

test('concurrent requests do not store their IDs in a reused application result', async () => {
  const shared = { ok: true, data: { selected: 'scene' } };
  const ports = { queryWorld: async () => shared };
  const replies = await Promise.all(['first', 'second'].map(id => dispatchEditorJson('/api/world', { method: 'GET', id, ports })));
  assert.deepEqual(replies.map(r => r.result.requestId), ['first', 'second']);
  assert.deepEqual(shared, { ok: true, data: { selected: 'scene' } });
});

test('JSON envelopes preserve explicit application IDs, scalar values and error metadata', () => {
  const response = {
    headers: new Map(),
    setHeader(key, value) { this.headers.set(key, value); },
    end(data) { this.body = JSON.parse(data); },
  };
  const data = Object.freeze({ ok: true, data: false, requestId: 'explicit' });
  sendApiResponse(response, data, ' host ');
  assert.equal(response.headers.get('X-Request-Id'), 'host');
  assert.deepEqual(response.body, data);
  for (const item of [0, false, '', null, ['雨']]) {
    sendApiResponse(response, item, ' host ');
    assert.deepEqual(response.body, { ok: true, data: item, requestId: 'host' });
  }
  const failure = Object.freeze({ errorCode: 'draft_changed', requestId: 'prior', revision: 5 });
  sendApiError(response, 409, 'Revision changed', failure, ' now ');
  assert.equal(response.statusCode, 409);
  assert.equal(response.headers.get('X-Request-Id'), 'now');
  assert.deepEqual(response.body, { ok: false, error: 'Revision changed', errorCode: 'draft_changed', requestId: 'now', revision: 5 });
  assert.equal(failure.requestId, 'prior');
});

test('importing the HTTP router never opens a workspace, creates readers or starts a build service', async () => {
  await exclude('scripts/lib/doc-server-routes.mjs',
    /^scripts\/(?:adapters\/|backends\/|lib\/(?:paths|workspace|doc-server|doc-api-service|editor-inspection-host|project-build-service)\.mjs$)/);
});
