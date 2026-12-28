import test from 'node:test';
import assert from 'node:assert/strict';
import { createOpenAIResponsesDriver } from '../adapters/node-openai-responses.mjs';
import { createPropertyHarness } from '../../engine/leselang-property-harness.mjs';
import { createPropertyDraftPort } from '../../engine/leselang-property-port.mjs';
import { code, deferred, native, observe, propertyFixture, replace } from './helpers/leselang-property-fixture.mjs';
import { exclude } from './helpers/module-boundaries.mjs';

const model = 'gpt-example', readApiKey = () => 'test-only';
const messages = [
  { role: 'system', content: 'Return a short Lese program.' },
  { role: 'user', content: '{"goal":"Add 25."}' },
  { role: 'user', content: '{"savedField":{"kind":"number","value":"100"}}' },
];
const card = { output: 'lese', maxOutputBytes: 512, messages };
const answer = (text = replace) => ({ type: 'message', status: 'completed', role: 'assistant',
  phase: 'final_answer', content: [{ type: 'output_text', text }] });
const response = (text = replace) => ({ object: 'response', status: 'completed', model, error: null,
  incomplete_details: null, output: [{ type: 'reasoning', summary: [] }, answer(text)],
  usage: { input_tokens: 25, output_tokens: 13 } });
const driver = (fetchImpl, options) => createOpenAIResponsesDriver({ model, readApiKey, fetchImpl, ...options });
const signal = new AbortController().signal;
const rejected = /^Error: No complete OpenAI text response\.$/;

test('the Responses adapter belongs to the host and remains absent from default entry points', async () => {
  for (const entry of ['web/app.js', 'scripts/doc-site-server.mjs', 'scripts/leselang.mjs',
    'engine/leselang-model-port.mjs', 'engine/leselang-harness.mjs']) {
    await exclude(entry, /openai-responses/);
  }
  await exclude('scripts/adapters/node-openai-responses.mjs', /^(?:web|scripts)\//);
  const valid = { enabled: () => true, getContext: () => ({}), request() {} };
  for (const modelLabel of ['', '  ', 17, 'x'.repeat(121), 'line\nbreak', 'line\u2028break', 'wrong\u202eorder']) {
    assert.throws(() => createPropertyDraftPort({ ...valid, requestModel() {}, modelLabel }), TypeError);
  }
  assert.throws(() => createPropertyDraftPort({ ...valid, modelLabel: 'Unbound' }), TypeError);
  for (const options of [{ model: '' }, { model: 'other/endpoint' }, { readApiKey: null }, { maxOutputTokens: 15 },
    { maxOutputTokens: 8193 }, { maxOutputTokens: 24.5 }, { fetchImpl: null }]) assert.throws(() => driver(async () => {}, options));
});

test('one card sends ordered messages only and returns one plain program with usage', async () => {
  const progress = [], requests = [];
  const request = driver(async (url, init) => {
    requests.push({ url, init });
    return Response.json({ ...response(), model: model + '-2026-01-01', store: false, service_tier: 'default' });
  });
  const reply = await request(card, { signal, onProgress: stage => progress.push(stage) });
  assert.deepEqual(reply, { text: replace, finish: 'complete', usage: { inputTokens: 25, outputTokens: 13 } });
  assert.deepEqual(progress, ['connecting', 'requesting', 'receiving']);
  assert.equal(requests.length, 1);
  const [{ url, init }] = requests;
  assert.equal(url, 'https://api.openai.com/v1/responses');
  assert.equal(init.method, 'POST');
  assert.equal(init.signal, signal);
  assert.equal(init.redirect, 'error');
  assert.equal(init.credentials, 'omit');
  assert.equal(init.headers.Authorization, 'Bearer test-only');
  assert.deepEqual(JSON.parse(init.body), { model, input: messages, store: false, stream: false, service_tier: 'default',
    reasoning: { effort: 'low' }, max_output_tokens: 1536 });
  assert.ok(!JSON.stringify(reply).includes('test-only'));
});

test('no output is executable after a refusal, a tool, an ambiguous finish, a wrong model or bad usage', async () => {
  for (const alter of [
    d => { d.status = 'incomplete'; }, d => { d.error = { message: 'private' }; },
    d => { d.incomplete_details = { reason: 'max_output_tokens' }; }, d => { d.model += '-other'; },
    d => { d.store = true; }, d => { d.service_tier = 'fast'; },
    d => { d.output[0].status = 'incomplete'; }, d => { d.output[0].type = 'function_call'; },
    d => { d.output.push(answer()); }, d => { d.output = []; }, d => { d.output[1].role = 'user'; },
    d => { d.output[1].status = 'in_progress'; }, d => { d.output[1].phase = 'commentary'; },
    d => { d.output[1].content.push({ type: 'refusal' }); }, d => { d.output[1].content[0].type = 'refusal'; },
    d => { d.output[1].content[0].text = '橋'.repeat(171); }, d => { d.output[1].content[0].text = ' '; },
    d => { delete d.usage; }, d => { d.usage.output_tokens = 1537; }, d => { d.usage.input_tokens = -1; },
  ]) {
    const data = response(); alter(data);
    const stop = await driver(() => Response.json(data))(card, { signal });
    assert.ok(['invalid', 'incomplete', 'refused'].includes(stop.finish));
    assert.ok(!Object.hasOwn(stop, 'text'));
    assert.doesNotMatch(JSON.stringify(stop), /private|fn main/);
    if (data.model !== model || !data.usage || data.usage.output_tokens > 1536 || data.usage.input_tokens < 0) {
      assert.deepEqual(stop, { finish: 'invalid' });
    }
  }
});

test('a bounded transport stops on invalid UTF-8, duplicate keys, a broken stream, redirect or HTTP failure', async () => {
  const headers = { 'Content-Type': 'application/json' };
  const bytes = JSON.stringify(response());
  const raw = body => new Response(body, { headers });
  let cancelled = 0;
  for (const fail of [
    () => new Response(bytes), () => raw('{"status":"failed",' + bytes.slice(1)),
    () => raw(bytes + 'junk'), () => raw(Buffer.concat([Buffer.from(bytes), Buffer.from([0xff])])),
    () => raw(new ReadableStream({ pull(c) { c.enqueue(new Uint8Array(65536)); }, cancel() { cancelled++; } })),
    () => raw(new ReadableStream({ start(c) { c.enqueue(Buffer.from(bytes)); }, pull(c) { c.error(Error('private body')); } })),
  ]) {
    let attempts = 0;
    assert.deepEqual(await driver(() => { attempts++; return fail(); })(card, { signal }), { finish: 'invalid' });
    assert.equal(attempts, 1);
  }
  assert.equal(cancelled, 1);
  for (const fail of [() => Response.redirect('https://example.invalid/'), () => new Response(bytes, { status: 503 }),
    () => { throw Error('private headers'); }]) await assert.rejects(driver(fail)(card, { signal }), rejected);
});

test('terminal replies keep safe counts without provider details or executable text', async () => {
  for (const [status, finish] of [[401, 'denied'], [403, 'denied'], [429, 'limited']]) {
    const request = driver(() => Response.json({ ...response(), error: 'private' }, { status }));
    assert.deepEqual(await request(card, { signal }), { finish });
  }
  for (const finish of ['incomplete', 'refused', 'invalid']) {
    const data = response();
    if (finish === 'incomplete') data.status = 'incomplete';
    if (finish === 'refused') data.output[1].content = [{ type: 'refusal', refusal: 'private' }];
    if (finish === 'invalid') data.output.push(answer());
    const stop = await driver(() => Response.json(data))(card, { signal });
    assert.deepEqual(stop, { finish, usage: { inputTokens: 25, outputTokens: 13 } });
  }
});

test('validation, cancellation and credential errors stop before a request and disclose no host text', async () => {
  let reads = 0, attempts = 0;
  const stop = new AbortController(), gate = deferred(), entered = deferred();
  const fetchImpl = () => { attempts++; return Response.json(response()); };
  const request = driver(fetchImpl, { readApiKey: async () => { reads++; entered.resolve(); return gate.promise; } });
  await assert.rejects(request({ ...card, target: 'private' }, { signal }), code('leselang_model_card_invalid'));
  await assert.rejects(request(card, { signal: AbortSignal.abort() }), { name: 'AbortError' });
  assert.equal(reads, 0);
  const pending = request(card, { signal: stop.signal });
  await entered.promise;
  stop.abort(); gate.resolve('test-only');
  await assert.rejects(pending, { name: 'AbortError' });
  for (const get of [() => '', () => 'two\nlines', () => { throw Error('private keyring information'); }]) {
    assert.deepEqual(await driver(fetchImpl, { readApiKey: get })(card, { signal }), { finish: 'denied' });
  }
  assert.equal(attempts, 0);
});

test('the native visit receives readback then one corrected program without exposing the binding or saving', native, async t => {
  const f = await propertyFixture(t), sent = [];
  const malformed = 'fn main() = studio.draft.replace(value: 125)';
  const programs = [observe, malformed, replace];
  const request = driver((url, { body }) => {
    sent.push(JSON.parse(body).input);
    return Response.json(response(programs.shift()));
  });
  const task = createPropertyHarness({ ...f.task, request, allowObservation: true, allowRepair: true });
  assert.equal((await task.run()).phase, 'review');
  assert.equal(await task.take(), '125');
  await assert.rejects(task.take(), code('leselang_handoff_stale'));
  assert.equal(sent.length, 3);
  assert.deepEqual(JSON.parse(sent[1].at(-1).content).savedField, { kind: 'number', value: '100' });
  assert.equal(sent[2].at(-2).content, malformed);
  assert.equal(JSON.parse(sent[2].at(-1).content).compileError.code, 'argument_type_mismatch');
  assert.doesNotMatch(JSON.stringify(sent[2]), /savedField/);
  assert.doesNotMatch(JSON.stringify(sent), /traveler|world:|sha256:|field-1|test-only/);
  assert.equal(task.events.filter(e => e.usage).length, 3);
  assert.deepEqual(f.calls.map(c => c.mode), ['preview']);
  assert.equal(await f.read(), f.original);
});

test('a cancelled request cannot send a late program for checking or start another turn', native, async t => {
  const f = await propertyFixture(t), gate = deferred(), entered = deferred();
  const request = driver((url, { signal }) => { entered.resolve(signal); return gate.promise; });
  const task = createPropertyHarness({ ...f.task, request, allowRepair: true });
  const pending = task.run();
  const upstream = await entered.promise;
  task.cancel();
  assert.ok(upstream.aborted);
  gate.resolve(Response.json(response()));
  await assert.rejects(pending, code('leselang_cancelled'));
  assert.equal(task.result, null);
  assert.deepEqual(f.calls, []);
  assert.equal(await f.read(), f.original);
});
