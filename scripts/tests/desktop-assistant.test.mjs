import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { createDesktopSession } from '../lib/desktop-session.mjs';
import { createDesktopAssistant } from '../lib/desktop-assistant.mjs';
import { assistantInput, assistantCard } from '../../engine/leselang-assistant-input.mjs';
import { LESELANG_VERSION } from '../lib/leselang-tool.mjs';
import { workloadInstructions, localWorkloadInstructions } from '../../engine/leselang-workload.mjs';
import { discussionInstructions } from '../../engine/leselang-assistant.mjs';
import { propertyInstructions } from '../../engine/leselang-property-harness.mjs';
import { captureStudioAssistantCard } from '../../engine/leselang-assistant-card.mjs';
import { complete, deferred } from './helpers/leselang-property-fixture.mjs';

const modelLabel = 'Synthetic local driver';
const text = 'fn main() = studio.assistant.reply(text: "Mist")';
test('discussion, property and template prompts target the bundled language without naming the external VM version', () => {
  for (const prompt of [discussionInstructions, propertyInstructions('string', false, true), workloadInstructions, localWorkloadInstructions]) {
    assert.ok(prompt.includes(`Lese ${LESELANG_VERSION} program`));
    assert.doesNotMatch(prompt, /Lese [0-9.]+ VM/);
  }
});

const card = assistantCard(discussionInstructions, assistantInput('Write one line.'));
const endpoint = '/__desktop/assistant/reply';
const options = { modelLabel, maxRequests: 5, requestModel: () => complete(text) };

async function desktop(t, driver, sessionOptions = {}) {
  const token = randomUUID();
  const session = createDesktopSession(token, sessionOptions);
  const assistant = driver && createDesktopAssistant(driver);
  const server = createServer(async (req, res) => {
    if (!await session(req, res, req.url, assistant)) { res.writeHead(404); res.end(); }
  });
  t.after(async () => {
    assistant?.close();
    const done = once(server, 'close');
    server.close(); server.closeAllConnections();
    await done;
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  const begin = await fetch(origin + '/__desktop/session/' + token, { redirect: 'manual' });
  assert.equal(begin.status, 302);
  const cookie = begin.headers.get('set-cookie').split(';')[0];
  const startup = await fetch(origin + '/web/app.js', { headers: { cookie } });
  const script = await startup.text();
  const binding = script.match(/desktopAssistant(?:Driver|Providers)\("([0-9a-f-]+)"/)?.[1];
  const send = (body = {}, { headers, signal } = {}) => fetch(origin + endpoint, { method: 'POST', signal,
    headers: { 'Content-Type': 'application/json', cookie, origin, ...headers },
    body: JSON.stringify({ binding, id: randomUUID(), card, ...body }) });
  return { origin, script, binding, send, assistant };
}

test('the host accepts only reconstructible discussion and field cards, including a single correction or observation', () => {
  const correction = { source: text, issue: { code: 'argument_type_mismatch', start: 2, end: 3, unit: 'utf8' } };
  const quote = { goal: 'Before', text: 'Earlier' };
  const good = [card, assistantCard(discussionInstructions, assistantInput('Another', quote), { correction })];
  for (const kind of ['number', 'boolean', 'string']) {
    const rules = propertyInstructions(kind, true, false), input = assistantInput('Edit', quote);
    good.push(assistantCard(rules, input, { observation: { kind, value: '1' } }),
      assistantCard(rules, input, { correction }), assistantCard(propertyInstructions(kind, true, true), input));
  }
  for (const c of good) assert.deepEqual(captureStudioAssistantCard(JSON.parse(JSON.stringify(c))), c);
  const observation = { kind: 'number', value: '10' }, goal = assistantInput('Edit');
  for (const bad of [{ ...card, extra: true }, { ...card, maxOutputBytes: 4096 }, { ...card, messages: card.messages.slice(1) },
    assistantCard('Any other system prompt', goal), assistantCard(discussionInstructions, '{"goal":"g","token":"example"}'),
    assistantCard(discussionInstructions, '{"goal":"g","goal":"other"}'), assistantCard(discussionInstructions, goal, { observation }),
    assistantCard(discussionInstructions, goal, { correction: { source: text, issue: { code: 'bad', end: 3 } } }),
    assistantCard(propertyInstructions('number', false, true), goal, { observation }),
    assistantCard(propertyInstructions('boolean', false, false), goal, { observation }),
    assistantCard(propertyInstructions('string', false, false), assistantInput('Edit', quote)),
    assistantCard(propertyInstructions('number', false, false), goal, { observation: { ...observation, revision: 'private' } })]) {
    assert.throws(() => captureStudioAssistantCard(bad), { errorCode: 'leselang_model_card_invalid' });
  }
  for (const bad of [{ maxRequests: 0 }, { maxRequests: Infinity }, { modelLabel: 'not\nvalid' }, { requestModel: null }]) {
    assert.throws(() => createDesktopAssistant({ ...options, ...bad }));
  }
});

test('ordinary sessions and previews provide no assistant route or startup override', async t => {
  for (const [driver, mode] of [[null, {}], [options, { desktop: false }], [options, { preview: true }]]) {
    const host = await desktop(t, driver, mode);
    assert.equal(host.binding, undefined);
    assert.equal((await host.send()).status, 404);
  }
});

test('private startup binds one driver and rejects foreign sessions, substituted cards and duplicate dispatch', async t => {
  let calls = 0;
  const host = await desktop(t, { ...options, maxRequests: 2, requestModel(request) {
    assert.deepEqual(request, card);
    calls++;
    return complete(text);
  } });
  assert.ok(host.binding && host.script.includes(modelLabel));
  assert.equal((await fetch(host.origin + '/web/app.js')).status, 401);
  for (const headers of [{ cookie: '' }, { origin: '' }, { origin: 'https://example.invalid' }, { 'content-type': 'text/plain' }]) {
    assert.ok([401, 403].includes((await host.send({}, { headers })).status));
  }
  const id = randomUUID();
  for (const body of [{ id: 'unexpected' }, { binding: randomUUID() }, { card: { ...card, url: 'other' } },
    { id, model: 'other' }, { id, card: { ...card, messages: [{ role: 'user', content: 'Any message' }] } }]) {
    assert.ok([400, 409].includes((await host.send(body)).status));
  }
  assert.equal(calls, 0);
  assert.deepEqual(await (await host.send({ id })).json(), complete(text));
  assert.equal((await host.send({ id })).status, 409);
  assert.equal((await host.send()).status, 200);
  assert.equal((await host.send()).status, 429);
  assert.equal(calls, 2);
});

test('desktop model choices share one dispatch ledger and total cap without exposing drivers', async t => {
  const calls = [];
  const modelProviders = ['Studio', 'Local'].map(label => ({
    id: label.toLowerCase(), label, models: [{ id: 'shared', label: 'Mini',
      requestModel(request) { calls.push(label); assert.deepEqual(request, card); return complete(text); } }],
  }));
  const host = await desktop(t, { modelProviders, maxRequests: 2 });
  assert.ok(host.binding && host.script.includes('desktopAssistantProviders'));
  assert.doesNotMatch(host.script, /requestModel|calls\.push/);
  const first = 'studio/shared', second = 'local/shared', id = randomUUID();
  for (const model of [undefined, null, '', 'shared', 'studio/unknown', first + '/other']) {
    assert.equal((await host.send({ id, model })).status, 400);
  }
  assert.deepEqual(calls, []);
  assert.equal((await host.send({ id, model: first })).status, 200);
  assert.equal((await host.send({ id, model: second })).status, 409);
  assert.equal((await host.send({ model: second })).status, 200);
  assert.equal((await host.send({ model: first })).status, 429);
  assert.deepEqual(calls, ['Studio', 'Local']);
});

test('denials retain only usage, unknown provider outcomes stay spent and cannot send raw errors to a browser', async t => {
  const refused = { finish: 'refused', usage: { inputTokens: 12, outputTokens: 4 } };
  let calls = 0;
  const host = await desktop(t, { ...options, maxRequests: 3, requestModel() {
    if (++calls === 1) return refused;
    if (calls === 2) throw Error('private provider details');
    return { finish: 'invalid', text: 'unexpected provider details' };
  } });
  assert.deepEqual(await (await host.send()).json(), refused);
  const id = randomUUID(), missing = await host.send({ id });
  assert.equal(missing.status, 502);
  assert.deepEqual(await missing.json(), {});
  assert.equal((await host.send({ id })).status, 409);
  const bad = await host.send();
  assert.equal(bad.status, 502);
  assert.deepEqual(await bad.json(), {});
  assert.equal((await host.send()).status, 429);
  assert.equal(calls, 3);
});

test('disconnect aborts the driver but retains its slot until it returns, closure invalidates further work', { timeout: 10000 }, async t => {
  const started = deferred(), stop = deferred(), release = deferred(), done = deferred();
  let calls = 0;
  const host = await desktop(t, { ...options, async requestModel(input, { signal }) {
    calls++;
    started.resolve();
    signal.addEventListener('abort', () => stop.resolve(), { once: true });
    await release.promise;
    done.resolve();
    return complete(text);
  } });
  const controller = new AbortController(), id = randomUUID();
  const task = host.send({ id }, { signal: controller.signal });
  await started.promise;
  controller.abort();
  await assert.rejects(task, { name: 'AbortError' });
  await stop.promise;
  assert.equal((await host.send()).status, 409);
  release.resolve();
  await done.promise;
  assert.equal((await host.send({ id })).status, 409);
  assert.equal((await host.send()).status, 200);
  host.assistant.close();
  assert.equal((await host.send()).status, 410);
  assert.equal(calls, 2);
});
