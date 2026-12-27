import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPropertyHarness } from '../../engine/leselang-property-harness.mjs';
import { collectLeseReply } from '../../engine/leselang-model-port.mjs';
import { propertyDraftOperations } from '../../engine/leselang-property-draft.mjs';
import { code, complete, native, observe, propertyFixture, replace, deferred } from './helpers/leselang-property-fixture.mjs';

function driver(replies, cards = []) {
  return (card, { signal }) => {
    assert.ok(!signal.aborted);
    cards.push(card);
    return complete(replies[cards.length - 1]);
  };
}

test('an invalid goal, selection or grant cannot start the driver', async t => {
  const f = await propertyFixture(t);
  let calls = 0;
  for (const item of [{ allowDraft: false }, { allowDraft: 'true' }, { target: { ...f.target, draft: true } },
    { goal: '' }, { goal: '雨'.repeat(690) }, { allowObservation: 1 }, { allowRepair: 'yes' }]) {
    assert.throws(() => createPropertyHarness({ ...f.task, request() { calls++; }, ...item }));
  }
  const task = createPropertyHarness({ ...f.task, request() { calls++; }, control: async command => ({
    status: 'ready', scope: command.scope, target: command.target, kind: 'number', operations: propertyDraftOperations(true),
  }) });
  await assert.rejects(task.run(), code('leselang_draft_unverified'));
  assert.equal(calls, 0);
});

test('an out-of-scope or unsolicited response cannot become a draft or a second model turn', async t => {
  const f = await propertyFixture(t);
  for (const bad of [{ action: 'observe', value: 'other' }, { action: 'apply' }, { target: { ...f.target, objectId: 'other' } },
    { status: 'applied' }, { scope: 'world' }, { kind: 'string' }, { proposalId: 'id' }, { preview: {} }]) {
    const cards = [];
    const task = createPropertyHarness({ ...f.task, request: driver([replace], cards),
      control: async ({ target, scope, step }) => step === 'inspect'
        ? { scope, target, kind: 'number', status: 'ready', operations: propertyDraftOperations(false) }
        : { scope, target, kind: 'number', status: 'verified', action: 'replace', value: '125', ...bad } });
    await assert.rejects(task.run());
    await assert.rejects(task.take(), code('leselang_handoff_stale'));
    assert.equal(cards.length, 1);
    assert.equal(task.result, null);
  }
});

test('native two-turn harness sends one approved observation and no source identities to the driver', native, async t => {
  const f = await propertyFixture(t), cards = [];
  const task = createPropertyHarness({ ...f.task, allowObservation: true, request: driver([observe, replace], cards) });
  const outcome = await task.run();
  assert.deepEqual(task.events.map(e => e.phase),
    ['preparing', 'requesting', 'checking', 'observed', 'preparing', 'requesting', 'checking', 'review']);
  assert.equal(cards.length, 2);
  for (const card of cards) {
    assert.deepEqual(Object.keys(card).sort(), ['maxOutputBytes', 'messages', 'output']);
    assert.equal(card.output, 'lese');
    assert.ok(Object.isFrozen(card) && Object.isFrozen(card.messages) && card.messages.every(Object.isFrozen));
    assert.doesNotMatch(JSON.stringify(card), /traveler|sha256|world:|aaaa-4aaa|field-1|生命|姓名|125/);
    assert.ok(!JSON.stringify(card).includes(f.root));
  }
  assert.doesNotMatch(JSON.stringify(cards[0]), /100/);
  assert.match(cards[0].messages[0].content, /studio\.draft\.observe/);
  assert.doesNotMatch(cards[1].messages[0].content, /studio\.draft\.observe/);
  assert.deepEqual(JSON.parse(cards[1].messages.at(-1).content), { savedField: { value: '100', kind: 'number' } });
  assert.equal(outcome.phase, 'review');
  assert.deepEqual(outcome.target, f.target);
  assert.equal(outcome.source, replace);
  assert.equal(outcome.value, '125');
  assert.equal(await task.take(), '125');
  await assert.rejects(task.take(), code('leselang_handoff_stale'));
  assert.deepEqual(f.calls.map(c => c.mode), ['preview']);
  assert.equal(await f.read(), f.original);
});

test('native stream and non-stream adapters yield identical reviews without exposing the final receipt to a driver', native, async t => {
  const f = await propertyFixture(t);
  const regular = createPropertyHarness({ ...f.task, request: driver([replace]) });
  const stream = createPropertyHarness({ ...f.task, request: ({ maxOutputBytes }, { signal }) => collectLeseReply([
    { delta: replace.slice(0, 5) }, { delta: replace.slice(5) }, { finish: 'complete' }], { maxOutputBytes, signal }) });
  assert.deepEqual(await regular.run(), await stream.run());
  assert.equal(await f.read(), f.original);
  assert.equal(f.calls.length, 2);
});

test('native compiler can offer one bounded correction before dispatch, with no host diagnostic or project data', native, async t => {
  const f = await propertyFixture(t), cards = [];
  const wrong = 'fn main() = studio.draft.replace(value: 125)';
  const task = createPropertyHarness({ ...f.task, allowRepair: true, request: driver([wrong, replace], cards) });
  assert.equal((await task.run()).value, '125');
  assert.equal(cards.length, 2);
  const detail = JSON.parse(cards[1].messages.at(-1).content).compileError;
  assert.equal(detail.code, 'argument_type_mismatch');
  assert.equal(detail.unit, 'utf8');
  assert.deepEqual(Object.keys(detail).sort(), ['code', 'end', 'start', 'unit']);
  assert.equal(cards[1].messages.at(-2).content, wrong);
  assert.doesNotMatch(JSON.stringify(cards[1]), /sha256|field-1|traveler/);
  assert.equal(f.calls.length, 1);
  const finalCards = [];
  const refused = createPropertyHarness({ ...f.task, allowRepair: true, request: driver([
    'fn main() = bind(x: studio.draft.replace(value: "125"), body: "unconfirmed")', replace], finalCards) });
  await assert.rejects(refused.run(), code('leselang_draft_unverified'));
  assert.equal(finalCards.length, 1);
  assert.equal(f.calls.length, 1);
});

test('native ask and unsupported are terminal with no apply, observation or repair loop', native, async t => {
  const f = await propertyFixture(t);
  for (const phase of ['ask', 'unsupported']) {
    const cards = [], source = 'fn main() = studio.draft.' + phase + '(note: "Which value?")';
    const task = createPropertyHarness({ ...f.task, request: driver([source], cards), allowObservation: true, allowRepair: true });
    assert.deepEqual(await task.run(), { phase, note: 'Which value?', source });
    await assert.rejects(task.take(), code('leselang_handoff_stale'));
    assert.equal(cards.length, 1);
  }
  assert.equal(f.calls.length, 0);
});

test('native revalidation blocks a stale request, observation or takeover and preserves the external edit', native, async t => {
  for (const stage of ['before', 'request', 'observe', 'review']) {
    const f = await propertyFixture(t);
    let calls = 0;
    if (stage === 'before') await f.edit();
    const task = createPropertyHarness({ ...f.task, allowObservation: true, allowRepair: true,
      control: async (...args) => {
        const response = await f.service.run(...args);
        if (response.action === 'observe') await f.edit();
        return response;
      },
      async request() {
        calls++;
        if (stage === 'request') await f.edit();
        return complete(stage === 'observe' ? observe : replace);
      } });
    if (stage === 'review') {
      await task.run();
      await f.edit();
      await assert.rejects(task.take(), code('leselang_world_changed'));
      await assert.rejects(task.take(), code('leselang_handoff_stale'));
    } else await assert.rejects(task.run(), code('leselang_world_changed'));
    assert.equal(calls, stage === 'before' ? 0 : 1);
    assert.equal(f.calls.length, stage === 'review' ? 1 : 0);
    assert.match(await f.read(), /生命：109/);
  }
});

test('native cancellation during a provider call suppresses late completions and changes of editor ownership', native, async t => {
  for (const stage of ['cancel', 'change', 'deny']) {
    const f = await propertyFixture(t), entered = deferred(), release = deferred();
    let current = true;
    const task = createPropertyHarness({ ...f.task, current: () => current, request: async (_, { signal, onProgress }) => {
      entered.resolve({ signal, onProgress });
      return release.promise;
    } });
    const running = task.run();
    const port = await entered.promise;
    if (stage === 'cancel') task.cancel();
    if (stage === 'deny') f.revoke();
    if (stage === 'change') current = false;
    if (stage !== 'cancel') release.resolve(complete(replace));
    await assert.rejects(running, code(({ cancel: 'leselang_cancelled', change: 'leselang_handoff_stale',
      deny: 'leselang_proposal_forbidden' })[stage]));
    if (stage === 'cancel') {
      assert.ok(port.signal.aborted);
      release.resolve(complete(replace));
    }
    const events = task.events;
    port.onProgress('receiving');
    assert.deepEqual(task.events, events);
    assert.deepEqual(f.calls, []);
    assert.equal(await f.read(), f.original);
    assert.equal(task.result, null);
  }
});

test('one approved observation is excluded from the correction card, even when both grants are used', native, async t => {
  const f = await propertyFixture(t);
  const wrong = 'fn main() = studio.draft.replace(value: 125)';
  for (const replies of [[observe, wrong, replace], [wrong, observe, replace]]) {
    const cards = [];
    const task = createPropertyHarness({ ...f.task, allowObservation: true, allowRepair: true, request: driver(replies, cards) });
    assert.equal((await task.run()).value, '125');
    assert.equal(cards.length, 3);
    assert.equal(cards.filter(row => JSON.stringify(row).includes('savedField')).length, 1);
    const repair = cards.find(row => JSON.stringify(row).includes('compileError'));
    assert.doesNotMatch(JSON.stringify(repair), /savedField|100|field-1|sha256/);
    assert.equal(repair.messages.at(-2).content, wrong);
  }
  assert.deepEqual(f.calls.map(row => row.mode), ['preview', 'preview']);
  assert.equal(await f.read(), f.original);
});

test('an editor grant lost during adoption cannot be revived by a later return to the same selection', native, async t => {
  const f = await propertyFixture(t);
  const entered = deferred(), release = deferred();
  let current = true, steps = 0;
  const task = createPropertyHarness({ ...f.task, current: () => current, request: driver([replace]),
    async control(...args) {
      const reply = await f.service.run(...args);
      if (++steps === 3) { entered.resolve(); await release.promise; }
      return reply;
    } });
  await task.run();
  const take = task.take();
  await entered.promise;
  current = false;
  release.resolve();
  await assert.rejects(take, code('leselang_handoff_stale'));
  current = true;
  assert.equal(task.result, null);
  await assert.rejects(task.take(), code('leselang_handoff_stale'));
  assert.equal(await f.read(), f.original);
});
