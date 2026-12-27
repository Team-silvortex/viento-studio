import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { EventEmitter, once } from 'node:events';
import { createServer, request as createHttpRequest } from 'node:http';
import { LESELANG_API_PATHS } from '../../engine/leselang-control.mjs';

// Import the real router with isolated test authentication configuration. Node
// runs each test file in its own process; restore the inherited environment now.
const settings = { DOC_API_TOKEN: 'leselang-http-test-token', DOC_API_WRITE_TOKEN: '',
  DOC_API_REQUIRE_WRITE_AUTH: '1', DOC_API_SECURITY_AUDIT: '0', DOC_API_RATE_LIMIT_MAX_REQUESTS: '1000' };
const previous = Object.fromEntries(Object.keys(settings).map(key => [key, process.env[key]]));
Object.assign(process.env, settings);
const { handleApiRequest } = await import('../lib/doc-server-routes.mjs?leselang-http-test');
for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
const auth = { authorization: 'Bearer leselang-http-test-token' };
const revision = `sha256:${'a'.repeat(64)}`;
const program = { source: 'fn main() = studio.world.valid()', arguments: {}, expectedWorldId: 'world:test', expectedRevision: revision };

function fixture() {
  const calls = [];
  const service = { leselangControl: {
    async catalog() { calls.push({ kind: 'catalog' }); return { supported: true, available: true, profile: 'lese.operations', operations: [], world: { id: 'world:test', revision } }; },
    async run(input, { signal } = {}) { calls.push({ kind: 'run', input, signal }); return { status: 'verified', world: { id: 'world:test', revision }, report: { result: { type: 'boolean', value: true }, effects: 1, fuel_remaining: 9990 }, proposals: [] }; },
    async apply(input, { signal } = {}) { calls.push({ kind: 'apply', input, signal }); return { status: 'applied', proposalId: input.proposalId, result: { status: 'applied' } }; },
  } };
  async function request(pathname, { method = 'GET', payload, body, chunks, headers = {}, remoteAddress = '127.0.0.1', host = '127.0.0.1:8123', localPort = 8123 } = {}) {
    const raw = body ?? (payload === undefined ? '' : JSON.stringify(payload));
    const request = Readable.from(chunks || (raw ? [Buffer.from(raw)] : []));
    request.method = method; request.url = pathname;
    request.headers = { host, ...(method === 'POST' ? { 'content-type': 'application/json' } : {}), ...headers };
    request.socket = { remoteAddress, localPort };
    const response = new EventEmitter(), outputHeaders = new Map(); let text = '';
    response.statusCode = 200; response.writableEnded = false; response.headersSent = false;
    response.setHeader = (key, value) => outputHeaders.set(key.toLowerCase(), value);
    response.getHeader = key => outputHeaders.get(key.toLowerCase());
    response.end = value => { text += value || ''; response.headersSent = true; response.writableEnded = true; response.emit('finish'); };
    const requestUrl = new URL(pathname, 'http://127.0.0.1:8123');
    const handled = await handleApiRequest({ pathname: requestUrl.pathname, requestUrl, request, response, service });
    request.destroy();
    return { handled, status: response.statusCode, headers: outputHeaders, body: text ? JSON.parse(text) : null };
  }
  return { service, calls, request };
}

test('saved action discovery forwards only the local Build access determined by the router', async () => {
  const f = fixture();
  f.service.queryWorld = async (query, access) => ({ query, access });
  const url = '/api/world?command=object.actions&objectId=chapter';
  for (const [options, local] of [[{}, true], [{ remoteAddress: '192.0.2.1' }, false], [{ headers: { origin: 'http://elsewhere.test' } }, false]]) {
    const response = await f.request(url, options);
    assert.equal(response.status, 200);
    assert.deepEqual(response.body.data, { query: { command: 'object.actions', objectId: 'chapter' }, access: { local } });
  }
  assert.equal((await f.request(url + '&objectId=other')).status, 400);
});

test('real API router exposes no-store local catalog and forwards exact run/apply bodies with cancellation signals', async () => {
  const f = fixture();
  const catalog = await f.request(LESELANG_API_PATHS.catalog);
  assert.equal(catalog.handled, true); assert.equal(catalog.status, 200);
  assert.equal(catalog.body.data.profile, 'lese.operations'); assert.match(catalog.headers.get('cache-control'), /no-store/);
  const run = await f.request(LESELANG_API_PATHS.run, { method: 'POST', payload: program, headers: auth });
  assert.equal(run.status, 200); assert.equal(run.body.data.status, 'verified');
  assert.deepEqual(f.calls[1].input, program); assert.ok(f.calls[1].signal instanceof AbortSignal);
  const proposalId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const apply = await f.request(LESELANG_API_PATHS.apply, { method: 'POST', payload: { proposalId }, headers: auth });
  assert.equal(apply.status, 200); assert.equal(apply.body.data.proposalId, proposalId);
  assert.deepEqual(f.calls[2].input, { proposalId }); assert.ok(f.calls[2].signal instanceof AbortSignal);
});

test('real API router rejects query strings, invalid JSON, wrong methods and non-JSON writes before dispatch', async () => {
  const f = fixture();
  for (const pathname of Object.values(LESELANG_API_PATHS)) {
    const post = pathname !== LESELANG_API_PATHS.catalog;
    assert.equal((await f.request(`${pathname}?root=/tmp`, { method: post ? 'POST' : 'GET', payload: post ? program : undefined, headers: auth })).status, 400);
    assert.equal((await f.request(pathname, { method: post ? 'GET' : 'POST', payload: program, headers: auth })).status, 405);
  }
  for (const pathname of [LESELANG_API_PATHS.run, LESELANG_API_PATHS.apply]) {
    assert.equal((await f.request(pathname, { method: 'POST', body: '{invalid', headers: auth })).status, 400);
    assert.equal((await f.request(pathname, { method: 'POST', payload: program, headers: { ...auth, 'content-type': 'text/plain' } })).status, 415);
    assert.equal((await f.request(pathname, { method: 'PUT', payload: program, headers: auth })).status, 405);
  }
  assert.deepEqual(f.calls, []);
});

test('real API router requires existing write authentication for both run and apply', async () => {
  const f = fixture();
  for (const pathname of [LESELANG_API_PATHS.run, LESELANG_API_PATHS.apply]) {
    assert.equal((await f.request(pathname, { method: 'POST', payload: program })).status, 401);
    assert.equal((await f.request(pathname, { method: 'POST', payload: program, headers: { authorization: 'Bearer wrong' } })).status, 403);
  }
  assert.deepEqual(f.calls, []);
  assert.equal((await f.request(LESELANG_API_PATHS.catalog)).status, 200);
});

test('every Leselang route checks real socket loopback, exact local Host and same Origin without trusting proxy headers', async () => {
  const f = fixture();
  for (const pathname of Object.values(LESELANG_API_PATHS)) {
    const options = { method: pathname === LESELANG_API_PATHS.catalog ? 'GET' : 'POST', payload: program, headers: auth };
    for (const forbidden of [
      { remoteAddress: '192.0.2.4' }, { remoteAddress: '192.0.2.4', headers: { ...auth, 'x-forwarded-for': '127.0.0.1' } },
      { host: 'example.invalid:8123' }, { host: '127.0.0.1:8124' }, { host: '127.0.0.1:8123.attacker.invalid' },
      { headers: { ...auth, origin: 'https://example.invalid' } }, { headers: { ...auth, origin: 'null' } },
      { headers: { ...auth, origin: 'http://127.0.0.1:8124' } }, { headers: { ...auth, origin: 'https://127.0.0.1:8123' } },
      { headers: { ...auth, 'sec-fetch-site': 'cross-site' } },
    ]) assert.equal((await f.request(pathname, { ...options, ...forbidden })).status, 403);
  }
  assert.deepEqual(f.calls, []);
  for (const [remoteAddress, host] of [['127.0.0.1', 'localhost:8123'], ['::1', '[::1]:8123'], ['::ffff:127.0.0.1', '127.0.0.1:8123']]) {
    assert.equal((await f.request(LESELANG_API_PATHS.catalog, { remoteAddress, host, headers: { origin: `http://${host}` } })).status, 200);
  }
});

test('real HTTP disconnect aborts an in-flight run and apply signal without dispatching again', async t => {
  const serverErrors = [], pending = new Set(); let enter, observe;
  let entered = new Promise(resolve => { enter = resolve; }), aborted = new Promise(resolve => { observe = resolve; });
  const stop = async (_, { signal }) => {
    enter(signal);
    await new Promise(resolve => signal.addEventListener('abort', () => { observe(signal); resolve(); }, { once: true }));
    const error = new Error('cancelled'); error.statusCode = 409; error.errorCode = 'leselang_cancelled'; throw error;
  };
  const service = { leselangControl: { catalog: async () => ({}), run: stop, apply: stop } };
  const server = createServer((request, response) => {
    const requestUrl = new URL(request.url, 'http://127.0.0.1');
    const task = handleApiRequest({ pathname: requestUrl.pathname, requestUrl, request, response, service }).catch(error => serverErrors.push(error));
    pending.add(task); task.finally(() => pending.delete(task));
  });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); await Promise.all(pending); });
  const base = `http://127.0.0.1:${server.address().port}`;
  for (const pathname of [LESELANG_API_PATHS.run, LESELANG_API_PATHS.apply]) {
    const controller = new AbortController();
    const response = fetch(base + pathname, { method: 'POST', headers: { ...auth, 'content-type': 'application/json', origin: base }, body: JSON.stringify(program), signal: controller.signal });
    const signal = await entered; assert.equal(signal.aborted, false);
    controller.abort(); await assert.rejects(response, error => error.name === 'AbortError');
    let timer;
    try { assert.equal(await Promise.race([aborted.then(signal => signal.aborted), new Promise(resolve => { timer = setTimeout(() => resolve(false), 2000); })]), true); }
    finally { clearTimeout(timer); }
    entered = new Promise(resolve => { enter = resolve; }); aborted = new Promise(resolve => { observe = resolve; });
  }
  assert.deepEqual(serverErrors, []);
});


test('Leselang JSON rejects invalid and truncated UTF-8 while preserving valid multibyte text across byte boundaries', async () => {
  const f = fixture();
  const prefix = Buffer.from('{"source":"fn main(input: string) = input","arguments":{"input":"');
  const suffix = Buffer.from('"},"expectedWorldId":"world:test","expectedRevision":"' + revision + '"}');
  for (const pathname of [LESELANG_API_PATHS.run, LESELANG_API_PATHS.apply]) {
    for (const bytes of [[255], [226, 130], [192, 175], [237, 160, 128]]) {
      const response = await f.request(pathname, { method: 'POST', headers: auth,
        body: Buffer.concat([prefix, Buffer.from(bytes), suffix]) });
      assert.equal(response.status, 400); assert.equal(response.body.errorCode, 'leselang_request_invalid');
    }
    const truncated = await f.request(pathname, { method: 'POST', headers: auth,
      body: Buffer.concat([prefix, Buffer.from([240, 159])]) });
    assert.equal(truncated.status, 400);
  }
  assert.deepEqual(f.calls, []);
  const payload = { ...program, arguments: { input: '中文😀 / 日本語' } };
  const bytes = Buffer.from(JSON.stringify(payload));
  const response = await f.request(LESELANG_API_PATHS.run, { method: 'POST', headers: auth,
    chunks: [...bytes].map(byte => Buffer.from([byte])) });
  assert.equal(response.status, 200); assert.deepEqual(f.calls[0].input, payload);
});

test('an incomplete real TCP request body settles on disconnect before any Leselang service callback', async t => {
  const serverErrors = []; let started, settled, calls = 0;
  let entered = new Promise(resolve => { started = resolve; }), completed = new Promise(resolve => { settled = resolve; });
  const service = { leselangControl: { catalog: async () => ({}), run: async () => { calls++; return {}; }, apply: async () => { calls++; return {}; } } };
  const server = createServer((request, response) => {
    const requestUrl = new URL(request.url, 'http://127.0.0.1');
    const task = handleApiRequest({ pathname: requestUrl.pathname, requestUrl, request, response, service });
    started(); task.then(() => settled(true), error => { serverErrors.push(error); settled(false); });
  });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  for (const pathname of [LESELANG_API_PATHS.run, LESELANG_API_PATHS.apply]) {
    const client = createHttpRequest(base + pathname, { method: 'POST', headers: { ...auth,
      'content-type': 'application/json', 'content-length': '10000', origin: base } });
    client.on('error', () => {}); client.write('{"source":"unfinished');
    await entered; client.destroy();
    let timer;
    try { assert.equal(await Promise.race([completed, new Promise(resolve => { timer = setTimeout(() => resolve(false), 2000); })]), true); }
    finally { clearTimeout(timer); }
    entered = new Promise(resolve => { started = resolve; }); completed = new Promise(resolve => { settled = resolve; });
  }
  assert.equal(calls, 0); assert.deepEqual(serverErrors, []);
});

test('real router preserves complete behavior creation review and unknown apply receipts without accepting replacement command authority', async () => {
  const f = fixture(), proposalId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const proposal = { id: proposalId, expiresAt: Date.now() + 300000, command: 'behavior.create', objectId: proposalId,
    sceneObjectId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', documentType: 'behavior', sourcePath: 'documents/behaviors/first.json',
    content: '{"bindings":[]}', baseRevision: revision, sceneObjectRevision: revision, sceneSourceRevision: revision,
    changes: [{ kind: 'behavior.create', afterText: '{"bindings":[]}', record: { id: proposalId } }, { kind: 'relation.add', targetObjectId: proposalId }] };
  f.service.leselangControl.run = async () => ({ status: 'verified', world: { id: 'world:test', revision },
    report: { profile: 'lese.operations', result: { type: 'string', value: proposalId }, effects: 1, fuel_remaining: 9990 }, proposals: [proposal] });
  const run = await f.request(LESELANG_API_PATHS.run, { method: 'POST', headers: auth, payload: program });
  assert.equal(run.status, 200); assert.deepEqual(run.body.data.proposals, [proposal]);
  let dispatches = 0;
  f.service.leselangControl.apply = async input => {
    const { captureLeselangApply } = await import('../../engine/leselang-control.mjs'); captureLeselangApply(input); dispatches++;
    const error = new Error('Application may have completed.'); error.statusCode = 409; error.errorCode = 'leselang_apply_unknown';
    error.payload = { proposalId, outcome: 'unknown' }; throw error;
  };
  const replace = await f.request(LESELANG_API_PATHS.apply, { method: 'POST', headers: auth, payload: { proposalId, content: '{}', command: 'behavior.create' } });
  assert.equal(replace.status, 400); assert.equal(dispatches, 0);
  const unknown = await f.request(LESELANG_API_PATHS.apply, { method: 'POST', headers: auth, payload: { proposalId } });
  assert.equal(unknown.status, 409); assert.equal(unknown.body.errorCode, 'leselang_apply_unknown'); assert.equal(unknown.body.outcome, 'unknown'); assert.equal(dispatches, 1);
});


for (const scope of ['object-actions', 'assembly-input', 'input-map-create', 'input-map', 'animation-create', 'menu-edit', 'behavior-state', 'film', 'film-motion']) test(`${scope} accepts only its bare catalog scope and authenticated runs`, async () => {
  const f = fixture();
  f.service.leselangControl.catalog = async options => { f.calls.push({ kind: 'catalog', options }); return { supported: true, scope }; };
  const catalog = await f.request(LESELANG_API_PATHS.catalog + '?scope=' + scope);
  assert.equal(catalog.status, 200); assert.deepEqual(f.calls[0].options, { scope });
  assert.match(catalog.headers.get('cache-control'), /no-store/);
  for (const suffix of ['&scope=host-task', '&root=/tmp', '&tool=x', '&gameId=bad']) {
    assert.equal((await f.request(LESELANG_API_PATHS.catalog + '?scope=' + scope + suffix)).status, 400);
  }
  const payload = { ...program, scope, source: scope === 'film'
    ? 'fn main(object: string) = studio.film.episode.summary(episode_object_id: object)'
    : scope === 'film-motion'
    ? 'fn main(object: string) = studio.film.keyframes.page(episode_object_id: object, cut_id: "", offset: 0)'
    : scope === 'animation-create'
    ? 'fn main(object: string) = studio.animation.creation.summary(scene_object_id: object)'
    : scope === 'assembly-input'
    ? 'fn main(object: string) = studio.assembly.input.summary(assembly_object_id: object)'
    : scope === 'input-map-create'
    ? 'fn main() = studio.input_map.creation.summary()'
    : scope === 'input-map'
    ? 'fn main(object: string) = studio.input_map.actions.page(object_id: object, offset: 0)'
    : scope === 'behavior-state'
    ? 'fn main(object: string) = studio.behavior.state_values.read(source_object_id: object, parameters: "{}")'
    : scope === 'menu-edit'
    ? 'fn main(object: string) = studio.behavior.creation.menu.recovery.page(scene_object_id: object, assembly_object_id: object, member_scene_id: object, offset: 0)'
    : 'fn main(object: string) = studio.object.actions(object_id: object)', arguments: scope === 'input-map-create' ? {} : { object: 'test' } };
  assert.equal((await f.request(LESELANG_API_PATHS.run, { method: 'POST', payload })).status, 401);
  assert.equal((await f.request(LESELANG_API_PATHS.run, { method: 'POST', payload, headers: auth })).status, 200);
  assert.deepEqual(f.calls[1].input, payload); assert.equal(f.calls.length, 2);
});

test('host-task catalog uses only its exact read scope and task runs retain their strict body', async () => {
  const f = fixture(), seen = [];
  f.service.leselangControl.catalog = async (options, { signal } = {}) => {
    seen.push({ options, signal }); return { supported: true, scope: 'host-task', available: true, operations: [], currentTask: null };
  };
  const catalog = await f.request(`${LESELANG_API_PATHS.catalog}?scope=host-task`);
  assert.equal(catalog.status, 200); assert.equal(catalog.body.data.scope, 'host-task');
  assert.deepEqual(seen[0].options, { scope: 'host-task' }); assert.ok(seen[0].signal instanceof AbortSignal);
  assert.match(catalog.headers.get('cache-control'), /no-store/);
  const task = { scope: 'host-task', source: 'fn main() = studio.task.current()', arguments: {}, expectedJobId: null };
  const result = await f.request(LESELANG_API_PATHS.run, { method: 'POST', payload: task, headers: auth });
  assert.equal(result.status, 200); assert.deepEqual(f.calls[0].input, task);
  for (const query of ['scope=world', 'scope=host-task&scope=host-task', 'scope=host-task&root=/tmp', 'scope=host-task&runtime=wasm']) {
    assert.equal((await f.request(`${LESELANG_API_PATHS.catalog}?${query}`)).status, 400);
  }
  for (const pathname of [LESELANG_API_PATHS.run, LESELANG_API_PATHS.apply]) {
    assert.equal((await f.request(`${pathname}?scope=host-task`, { method: 'POST', payload: task, headers: auth })).status, 400);
  }
  assert.equal(seen.length, 1); assert.equal(f.calls.length, 1);
});

test('durable progress catalog uses an explicit identity union and never accepts paths or mixed task selectors', async () => {
  const f = fixture(), identity = { gameId: '10000000-0000-4000-8000-000000000001', assemblyId: '10000000-0000-4000-8000-000000000002', slotId: 'main', contentVersion: 1 };
  f.service.leselangControl.catalog = async options => { f.calls.push({ kind: 'progress', options }); return { supported: true, available: false, scope: options.scope, progress: null }; };
  const query = new URLSearchParams({ scope: 'game-progress', ...identity });
  const result = await f.request(`${LESELANG_API_PATHS.catalog}?${query}`);
  assert.equal(result.status, 200); assert.match(result.headers.get('cache-control'), /no-store/);
  assert.deepEqual(f.calls, [{ kind: 'progress', options: { scope: 'game-progress', identity } }]);
  for (const suffix of ['&root=/tmp', '&profile=/tmp/save.json', '&scope=host-task', '&jobId=x', '&contentVersion=1']) {
    assert.equal((await f.request(`${LESELANG_API_PATHS.catalog}?${query}${suffix}`)).status, 400);
  }
  for (const version of ['0', '01', '1.0', '1e2', '-1', '1000000001', 'missing']) {
    const invalid = new URLSearchParams(query); invalid.set('contentVersion', version);
    assert.equal((await f.request(`${LESELANG_API_PATHS.catalog}?${invalid}`)).status, 400);
  }
  const missing = new URLSearchParams(query); missing.delete('assemblyId');
  assert.equal((await f.request(`${LESELANG_API_PATHS.catalog}?${missing}`)).status, 400);
  assert.equal(f.calls.length, 1, 'Invalid progress selectors never reach the trusted host');
});
