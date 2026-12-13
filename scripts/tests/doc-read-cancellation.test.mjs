import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { deferred } from './editor-harness.mjs';
import { loadDocTransport } from './doc-transport-harness.mjs';
import { configureRequestTransport, fetchJsonApiRequest, fetchTextApiRequest, withCacheBust } from '../../web/modules/app-services.js';

const candidates = ['/api/index', '/data/index.json'];
const reads = {
  detectEditBackendAvailability: { capabilitiesUrl: '/api/capabilities', healthUrl: '/api/health' },
  readDocSource: { docApiUrl: '/api/doc', pathValue: 'documents/原文.md' },
  loadTemplateContent: { templatePath: 'templates/角色.md' },
  loadDocIndexPayload: { indexUrlCandidates: candidates },
};

async function client(t, request) {
  const transport = vm.createContext({
    window: {}, APP_REQUEST_LABELS: {}, fetchJsonApiRequest, fetchTextApiRequest, withCacheBust,
  });
  await loadDocTransport(transport);
  configureRequestTransport(request);
  t.after(() => configureRequestTransport(null));
  return transport;
}

test('cancelled editor reads never dispatch, even with a transport that ignores abort', async t => {
  let calls = 0;
  const api = await client(t, () => { calls++; return Response.json({}); });
  const signal = AbortSignal.abort();
  for (const [method, options] of Object.entries(reads)) {
    await assert.rejects(api[method]({ ...options, signal }), error => error === signal.reason);
  }
  assert.equal(calls, 0);
});

for (const [method, options] of Object.entries(reads)) {
  test(method + ' cancels while consuming the body and never retries a superseded read', async t => {
    const reading = deferred();
    let calls = 0;
    const api = await client(t, (_url, { signal }) => {
      calls++;
      const consume = () => new Promise((_, reject) => {
        signal.addEventListener('abort', () => reject(new Error('body interrupted')), { once: true });
        reading.resolve(signal);
      });
      return { ok: true, body: {}, text: consume, arrayBuffer: consume };
    });
    const controller = new AbortController();
    const pending = api[method]({ ...options, signal: controller.signal, requestTimeoutMs: 500 });
    const linked = await reading.promise;
    controller.abort(new Error('new selection'));
    await assert.rejects(pending, error => error === controller.signal.reason);
    assert.equal(linked.reason, controller.signal.reason);
    assert.equal(calls, 1);
  });

  test(method + ' discards a successful response that arrives after cancellation', async t => {
    const reply = deferred();
    const api = await client(t, () => reply.promise);
    const controller = new AbortController();
    const pending = api[method]({ ...options, signal: controller.signal });
    controller.abort();
    reply.resolve(Response.json({ stale: true }));
    await assert.rejects(pending, error => error === controller.signal.reason);
  });
}

test('an endpoint timeout still allows index fallback while the caller remains active', async t => {
  const api = await client(t, (url, { signal }) => {
    if (url === candidates[0]) return new Promise((_, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    });
    return Response.json({ docs: [] });
  });
  const { signal } = new AbortController();
  const result = await api.loadDocIndexPayload({ indexUrlCandidates: candidates, requestTimeoutMs: 20, signal });
  assert.equal(signal.aborted, false);
  assert.equal(result.lastError.name, 'TimeoutError');
  assert.deepEqual(Array.from(result.attempts, item => [item.url, item.ok]), [[candidates[0], false], [candidates[1], true]]);
  assert.deepEqual(result.payload, { docs: [] });
});
