import test from 'node:test';
import assert from 'node:assert/strict';
import { createDiscussionPort, createPropertyDraftPort } from '../../engine/leselang-property-port.mjs';
import { createAssistantSession, ASSISTANT_HISTORY_LIMIT } from '../../engine/leselang-assistant-session.mjs';
import { propertyFixture, native, observe, replace, complete, deferred } from './helpers/leselang-property-fixture.mjs';

const program = 'fn main() = studio.assistant.reply(text: "A quiet ferry.")';
const first = Object.freeze({ goal: 'Write a scene.' });
const usage = { inputTokens: 12, outputTokens: 8 };
const last = s => s.snapshot().turns.at(-1);

function setup(f, { field = false, driver, notify, adopt, intercept } = {}) {
  const adopted = [], cards = [], controls = [];
  const context = { available: true, editable: field, sourceToken: 'owner' };
  const options = {
    enabled: () => context.enabled !== false,
    getContext: () => context,
    request({ action, ...body }, init) {
      assert.equal(action, 'run');
      controls.push(body);
      return intercept ? intercept(body, init) : f.service.run(body, init);
    },
    requestModel: driver && ((card, init) => { cards.push(card); return driver(card, init); }),
  };
  const port = (field ? createPropertyDraftPort : createDiscussionPort)(options);
  const s = createAssistantSession({ port, current: () => context.current !== false, notify,
    field: field ? { target: f.target, original: '100', adopt: adopt ?? (v => adopted.push(v)) } : undefined });
  return { s, port, context, cards, controls, adopted };
}
const fixture = t => propertyFixture(t, { ports: { canReply: () => true } });

test('a manual conversation admits only one pasted reply, keeps errors editable and discards grants on close', native, async t => {
  const f = await fixture(t);
  const wait = deferred();
  const { s } = setup(f, { notify: state => { if (state.card) wait.resolve(state.card); } });
  assert.equal(s.submit(program), false);
  for (const bad of [{}, { goal: ' ' }, { goal: '雪'.repeat(683) }, { ...first, allowObservation: true },
    { ...first, allowRepair: 1 }, { ...first, quoteId: 1 }]) assert.equal(await s.send(bad), false);
  const pending = s.send(first);
  const card = await wait.promise;
  assert.equal(await s.send(first), false);
  assert.deepEqual(JSON.parse(card.messages[1].content), first);
  assert.ok(Object.isFrozen(card) && Object.isFrozen(s.snapshot().turns));
  assert.equal(s.submit('  '), false);
  assert.equal(s.submit('雪'.repeat(2731)), false);
  assert.ok(s.submit(program));
  assert.equal(s.submit(program), false);
  assert.equal(await pending, true);
  assert.equal(last(s).phase, 'answer');
  assert.equal(last(s).text, 'A quiet ferry.');
  assert.equal(last(s).sent, 0);
  assert.equal(s.snapshot().card, null);
  s.close();
  assert.equal(last(s).source, program);
  const invalid = 'fn main() = studio.assistant.reply(text: 42)';
  const other = setup(f, { notify(state) { if (state.card) other.s.submit(invalid); } });
  assert.equal(await other.s.send(first), false);
  assert.equal(last(other.s).phase, 'failed');
  assert.equal(last(other.s).pasted, invalid);
  assert.equal(await other.s.send({ ...first, quoteId: last(other.s).id }), false);
  s.clear();
  assert.deepEqual(s.snapshot().turns, []);
  assert.equal(await s.send({ ...first, quoteId: 1 }), false);
});

test('only the selected exchange is sent, bounded local history never donates a previous permission', native, async t => {
  const f = await fixture(t);
  const { s, controls, cards } = setup(f, { driver: () => ({ ...complete(program), usage }) });
  assert.equal(await s.send({ ...first, allowRepair: true }), true);
  assert.equal(await s.send({ goal: 'A separate idea' }), true);
  assert.deepEqual(JSON.parse(cards[1].messages[1].content), { goal: 'A separate idea' });
  const goal = 'Expand';
  assert.ok(await s.send({ goal, quoteId: 1 }));
  assert.deepEqual(JSON.parse(cards[2].messages[1].content), { goal, quote: { ...first, text: 'A quiet ferry.' } });
  assert.equal(cards[2].messages.length, 2);
  assert.equal(last(s).allowRepair, false);
  assert.equal(last(s).quoted, true);
  assert.deepEqual([last(s).sent, last(s).reported, last(s).input, last(s).output], [1, 1, 12, 8]);
  assert.ok(controls.every(c => c.scope === 'assistant-reply' && c.allowReply && !('target' in c)));
  for (let i = 3; i <= ASSISTANT_HISTORY_LIMIT; ++i) assert.ok(await s.send({ goal: String(i) }));
  assert.equal(s.snapshot().turns.length, ASSISTANT_HISTORY_LIMIT);
  assert.equal(s.snapshot().dropped, 1);
  assert.equal(await s.send({ goal, quoteId: 1 }), false);
  s.dispose();
  assert.equal(s.snapshot().turns.length, 0);
  assert.equal(await s.send(first), false);
});

test('close, stop, disposal and editor turnover discard a late completion without erasing the next turn', native, async t => {
  const f = await fixture(t);
  for (const reason of ['close', 'cancel', 'clear', 'dispose', 'sourceToken', 'dirty', 'current', 'enabled']) {
    const gate = deferred(), entered = deferred();
    let held = true;
    const { s, controls, context } = setup(f, { driver(card, { signal }) {
      if (!held) return complete(program);
      entered.resolve(signal);
      return gate.promise;
    } });
    const prior = s.send(first);
    const signal = await entered.promise;
    if (typeof s[reason] === 'function') s[reason]();
    else {
      context[reason] = reason === 'sourceToken' ? 'other' : reason === 'dirty';
      assert.equal(s.refresh(), false);
    }
    assert.equal(signal.aborted, true);
    assert.equal(await prior, false);
    assert.equal(controls.length, 1);
    if (['close', 'cancel'].includes(reason)) {
      assert.equal(last(s).phase, 'cancelled');
      assert.deepEqual([last(s).sent, last(s).reported], [1, 0]);
    }
    if (!s.snapshot().retired) {
      held = false;
      assert.ok(await s.send({ goal: 'New message' }));
    }
    const stable = s.snapshot();
    gate.resolve({ ...complete(program), usage });
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(s.snapshot(), stable);
    if (stable.retired) assert.equal(await s.send(first), false);
  }
});

test('a quoted field suggestion grants no read, no text or operation beyond the chosen pair reaches the adapter', native, async t => {
  const f = await fixture(t);
  const replies = [observe, replace, replace];
  const { s, cards, adopted } = setup(f, { field: true, driver: () => ({ ...complete(replies.shift()), usage }) });
  assert.ok(await s.send({ goal: 'Add 25', allowObservation: true }));
  const old = s.snapshot().reviewId;
  assert.deepEqual([last(s).sent, last(s).reported, last(s).input, last(s).output], [2, 2, 24, 16]);
  assert.equal(JSON.parse(cards[1].messages[2].content).savedField.value, '100');
  assert.ok(await s.send({ goal: 'Refine', quoteId: old }));
  const fresh = s.snapshot().reviewId;
  assert.notEqual(old, fresh);
  assert.equal(cards[2].messages.length, 2);
  assert.deepEqual(JSON.parse(cards[2].messages[1].content), { goal: 'Refine', quote: { goal: 'Add 25', text: '125' } });
  assert.doesNotMatch(JSON.stringify(cards[2]), /100|sha256|worldId|traveler|observe|field-1/);
  assert.equal(await s.take(old), false);
  assert.deepEqual(adopted, []);
  const a = s.take(fresh), b = s.take(fresh);
  assert.deepEqual(await Promise.all([a, b]), [true, false]);
  assert.deepEqual(adopted, ['125']);
  assert.equal(s.snapshot().retired, true);
  assert.equal(await s.take(fresh), false);
  assert.ok(f.calls.every(c => c.mode === 'preview'));
  assert.equal(await f.read(), f.original);
});

test('a dismissed, stale, superseded or uncertain field handoff is spent, even when reinspection finishes late', native, async t => {
  for (const reason of ['close', 'external', 'new-turn', 'read-in-flight', 'callback']) {
    const f = await fixture(t);
    const entered = deferred(), gate = deferred();
    let delay = false, count = 0;
    const { s } = setup(f, { field: true, driver: () => complete(replace), adopt() { count++; throw Error('private'); },
      async intercept(body, init) {
        const response = await f.service.run(body, init);
        if (delay) { entered.resolve(); await gate.promise; }
        return response;
      },
    });
    assert.ok(await s.send({ goal: 'Change the number.' }));
    const id = s.snapshot().reviewId;
    if (reason === 'close') s.close();
    if (reason === 'external') await f.edit();
    if (reason === 'new-turn') assert.ok(await s.send(first));
    if (reason === 'read-in-flight') delay = true;
    const result = s.take(id);
    if (delay) { await entered.promise; s.cancel(); gate.resolve(); }
    assert.equal(await result, false);
    assert.equal(await s.take(id), false);
    assert.equal(count, Number(reason === 'callback'));
    if (reason === 'external') assert.equal(last(s).code, 'leselang_world_changed');
    if (reason === 'callback') assert.equal(last(s).code, 'leselang_assistant_handoff');
    assert.doesNotMatch(JSON.stringify(s.snapshot()), /private/);
    assert.ok(f.calls.every(c => c.mode === 'preview'));
    assert.equal(await f.read(), reason === 'external' ? f.original.replace('生命：100', '生命：109') : f.original);
  }
});

test('unknown provider failures never echo response bodies or acquire another turn', native, async t => {
  const f = await fixture(t);
  const { s, cards } = setup(f, { driver() { throw Error('private remote text'); } });
  assert.equal(await s.send({ ...first, allowRepair: true }), false);
  assert.equal(last(s).phase, 'failed');
  assert.equal(last(s).sent, 1);
  assert.equal(last(s).reported, 0);
  assert.equal(cards.length, 1);
  assert.doesNotMatch(JSON.stringify(s.snapshot()), /private/);
});
