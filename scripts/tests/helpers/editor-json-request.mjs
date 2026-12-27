// Exercise the real adapter with in-memory request streams. Each dispatch
// carries its own service instance, trace and response.
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { handleApiRequest } from '../../lib/doc-server-routes.mjs';

export async function dispatchEditorJson(url, { method = 'POST', body = '{}', headers, ports = {}, id = 'trace-1' } = {}) {
  const requestUrl = new URL(url, 'http://127.0.0.1:4173');
  const request = Object.assign(Readable.from(method === 'GET' ? [] : [Buffer.from(body)]), {
    method, socket: { remoteAddress: '127.0.0.1', localPort: 4173 },
    headers: { host: requestUrl.host, 'content-type': 'application/json', ...headers },
  });
  const response = Object.assign(new EventEmitter(), {
    headers: new Headers(),
    removeHeader(key) { this.headers.delete(key); },
    setHeader(key, value) { this.headers.set(key, value); },
    end(text) { this.writableEnded = true; this.text = text; },
  });
  const events = [];
  const service = {
    ...ports,
    startRequest(path, verb) { events.push([path, verb]); return { requestId: id }; },
    finishRequest(trace, status) { events.push([trace.requestId, status]); },
  };
  assert.equal(await handleApiRequest({ pathname: requestUrl.pathname, requestUrl, request, response, service }), true);
  const result = JSON.parse(response.text);
  assert.deepEqual(events, [[requestUrl.pathname, method], [id, response.statusCode]]);
  assert.equal(response.headers.get('X-Request-Id'), id);
  assert.equal(result.requestId, id);
  assert.match(response.headers.get('Cache-Control'), /no-store/);
  return { result, status: response.statusCode, headers: response.headers };
}
