import test from 'node:test';
import assert from 'node:assert/strict';
import { runLeselang } from '../leselang.mjs';
import { createAssistantModels, assistantModelOptions } from '../../engine/assistant-models.mjs';
import { createPropertyDraftPort } from '../../engine/leselang-property-port.mjs';
import { createAssistantSession } from '../../engine/leselang-assistant-session.mjs';
import { native, worker, complete, observe, replace, propertyFixture, deferred } from './helpers/leselang-property-fixture.mjs';

const answer = 'fn main() = studio.assistant.reply(text: "Harbor")';
const goal = 'Name a town';
const args = ['assistant', '--goal', goal, '--allow-reply'];
function providers(run) {
  const model = (name, id, label) => ({ id, label, requestModel: (...values) => run(name + '/' + id, ...values) });
  return [
    { id: 'local', label: 'In house', models: [model('local', 'small', 'Small'), model('local', 'large', 'Large')] },
    { id: 'other', label: 'Other', models: [model('other', 'small', 'Small')] },
  ];
}

test('only stable, inert, unambiguous model choices leave the catalog', async () => {
  const list = providers(name => name);
  const c = createAssistantModels(list);
  assert.ok(Object.isFrozen(c.providers[0].models[0]) && Object.isFrozen(c.choices[0]));
  assert.deepEqual((await runLeselang(['assistant', '--list-models'], { modelProviders: list })).models, c.choices);
  assert.deepEqual(c.choices.map(m => m.key), ['local/small', 'local/large', 'other/small']);
  assert.deepEqual(c.providers[0].models[0], { id: 'small', label: 'Small' });
  assert.deepEqual(c.choices[2], { key: 'other/small', provider: 'Other', label: 'Small', destination: 'Other · Small' });
  list[0].models[0].requestModel = () => 'new route';
  assert.equal(c.resolve('local/small').requestModel(), 'local/small');
  for (const key of [undefined, '', 'Small', 'OTHER/small', 'local/missing', 'small', ['local/small']]) {
    assert.throws(() => c.resolve(key), TypeError);
  }
  const [one, two] = list;
  const [m] = one.models;
  let calls = 0;
  const trap = Object.defineProperty({ ...m }, 'label', { get() { calls++; } });
  for (const bad of [null, [], new Array(1), [one, one], [one, { ...two, label: ' In house' }],
    [{ ...one, id: 'site/path' }], [{ ...one, models: [] }], [{ ...two, key: 'value' }],
    ...[[trap], [m, m], [m, { ...m, id: 'two' }], [{ ...m, requestModel: null }], [{ ...m, endpoint: 'abc' }],
      [{ ...m, label: 'x\nz' }], [{ ...m, id: 'a b' }]].map(models => [{ ...one, models }])]) {
    assert.throws(() => createAssistantModels(bad), TypeError);
  }
  assert.throws(() => assistantModelOptions({ modelProviders: list, requestModel: () => {} }), TypeError);
  assert.equal(calls, 0);
});

test('a qualified CLI choice does not infer compile diagnostics or fall back to another driver', native, async t => {
  const old = process.env.VIENTO_LESELANG_WORKER;
  process.env.VIENTO_LESELANG_WORKER = worker;
  t.after(() => { if (old === undefined) delete process.env.VIENTO_LESELANG_WORKER; else process.env.VIENTO_LESELANG_WORKER = old; });
  const calls = [];
  const modelProviders = providers((name, card) => {
    calls.push(name);
    assert.doesNotMatch(JSON.stringify(card), /In house|other\/small|requestModel/);
    if (name === 'local/large') throw Error('Lost');
    return complete(calls.length === 1 ? answer.replace('"Harbor"', '42') : answer);
  });
  const select = (...opts) => runLeselang([...args, ...opts], { modelProviders });
  await assert.rejects(select());
  await assert.rejects(select('--model', 'small'));
  await assert.rejects(select('--model', 'other/small', '--card'));
  await assert.rejects(select('--model', 'other/small', '--model', 'local/small'));
  assert.deepEqual(calls, []);
  await assert.rejects(select('--model', 'other/small', '--allow-repair'), { errorCode: 'leselang_draft_unverified' });
  assert.deepEqual(calls, ['other/small']);
  const result = await select('--model', 'other/small');
  assert.equal(result.result.text, 'Harbor');
  await assert.rejects(select('--model', 'local/large', '--allow-repair'));
  assert.deepEqual(calls, ['other/small', 'other/small', 'local/large']);
});

test('changing models spends old proposals, pins observations and drops late replies in the native editor', native, async t => {
  const f = await propertyFixture(t);
  const calls = [], adopted = [], seen = deferred(), late = deferred();
  const modelCatalog = createAssistantModels(providers((name, card, { signal }) => {
    calls.push({ name, card });
    if (name === 'other/small') { seen.resolve(signal); return late.promise; }
    if (calls.length === 1) return complete(replace.replace('"125"', '125'));
    return complete(calls.length === 2 ? observe : replace);
  }));
  const port = createPropertyDraftPort({ modelCatalog, enabled: () => true,
    getContext: () => ({ available: true, editable: true, sourceToken: 'document' }),
    request: ({ action, ...body }, init) => f.service.run(body, init) });
  const s = createAssistantSession({ port, current: () => true,
    field: { target: f.target, original: '100', adopt: value => adopted.push(value) } });
  assert.equal(s.snapshot().modelKey, '');
  assert.equal(s.selectModel('small'), false);
  assert.ok(s.selectModel('local/small'));
  assert.ok(await s.send({ goal, allowObservation: true, allowRepair: true }));
  assert.deepEqual(calls.map(r => r.name), ['local/small', 'local/small', 'local/small']);
  assert.match(calls[1].card.messages.at(-1).content, /compileError/);
  assert.match(calls[2].card.messages.at(-1).content, /savedField/);
  assert.equal(s.snapshot().reviewId, 1);
  assert.ok(s.selectModel('other/small'));
  assert.equal(s.snapshot().turns[0].modelLabel, 'In house · Small');
  assert.equal(await s.take(1), false);
  const pending = s.send({ goal });
  const signal = await seen.promise;
  assert.equal(s.selectModel('local/large'), false);
  assert.ok(s.cancel());
  assert.ok(s.selectModel(''));
  assert.ok(signal.aborted);
  late.resolve(complete(replace));
  assert.equal(await pending, false);
  assert.deepEqual(JSON.parse(calls.at(-1).card.messages[1].content), { goal });
  assert.equal(s.snapshot().turns.at(-1).phase, 'cancelled');
  assert.equal(s.snapshot().reviewId, null);
  assert.deepEqual(adopted, []);
  assert.equal(await f.read(), f.original);
});
