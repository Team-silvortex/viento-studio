import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import { fieldStudyPlan, runFieldStudy } from './leselang-field-study.mjs';
import { native, worker, complete, observe, code } from './helpers/leselang-property-fixture.mjs';

const { cases, fields } = JSON.parse(await fs.readFile(new URL('./fixtures/leselang-field-study.json', import.meta.url), 'utf8'));
const ids = cases.map(row => row.id);
const replace = value => complete('fn main() = studio.draft.replace(value: ' + JSON.stringify(value) + ')');

function useWorker(t) {
  const previous = process.env.VIENTO_LESELANG_WORKER;
  process.env.VIENTO_LESELANG_WORKER = worker;
  t.after(() => {
    if (previous === undefined) delete process.env.VIENTO_LESELANG_WORKER;
    else process.env.VIENTO_LESELANG_WORKER = previous;
  });
}

test('the study requires explicit cases and a driver, with a bounded plan before any request', async () => {
  for (const list of [[], null, new Array(1), 'set', ['set', 'set'], ['other']]) assert.throws(() => fieldStudyPlan(list));
  const plan = fieldStudyPlan(ids);
  assert.equal(plan.length, 43);
  assert.equal(plan.reduce((n, row) => n + row.maxCalls, 0), 2 * cases.length + cases.filter(c => c.allowObservation).length);
  assert.deepEqual(plan.map(row => row.kind), cases.map(row => typeof fields[row.field]));
  assert.doesNotMatch(JSON.stringify(plan), /expected|sourcePath|青岚渡口/);
  await assert.rejects(runFieldStudy({ ids }), TypeError);
  await assert.rejects(runFieldStudy({ ids, signal: AbortSignal.abort(), requestModel: assert.fail }), { name: 'AbortError' });
});

test('every reference reply goes through the embedded CLI and Rust VM on a disposable workspace', native, async t => {
  useWorker(t);
  const byGoal = new Map(cases.map(row => [row.goal, row]));
  const results = await runFieldStudy({ ids, requestModel({ messages }) {
    const scenario = byGoal.get(JSON.parse(messages[1].content).goal);
    assert.ok(scenario);
    if (scenario.allowObservation && messages.length === 2) return complete(observe);
    if (scenario.allowObservation) {
      const actual = JSON.parse(messages[2].content).savedField;
      assert.equal(actual.value, String(fields[scenario.field]));
      assert.equal(actual.kind, typeof fields[scenario.field]);
    }
    if (scenario.phase === 'ask') return complete('fn main() = studio.draft.ask(note: "Which value?")');
    if (scenario.phase !== 'review') return complete('fn main() = studio.draft.unsupported(note: "Outside this field.")');
    return replace(scenario.check === 'narration' ? '薄雾中最后一班船靠岸。' : scenario.expected);
  } });
  assert.deepEqual(results.map(row => row.id), ids);
  for (const row of results) {
    assert.equal(row.meetsGoal, true, row.id);
    assert.equal(row.corrected, false);
    assert.equal(row.cards.length, row.observed ? 2 : 1);
    assert.ok(row.cards.every(hash => /^[a-f0-9]{64}$/.test(hash)));
  }
  assert.doesNotMatch(JSON.stringify(results), /青岚渡口|薄雾|studio\.draft|sourcePath|sha256:|propertyPath/);
});

test('an incompatible switch literal is blocked even if the driver ignores the card', native, async t => {
  useWorker(t);
  const cards = [];
  await assert.rejects(runFieldStudy({ ids: ['wrong-kind'], requestModel(card) {
    cards.push(card);
    return replace('Foggy Harbor');
  } }), code('world_property_value_invalid'));
  assert.equal(cards.length, 1);
  assert.match(cards[0].messages[0].content, /A switch accepts only the strings "true" and "false".*unsupported/);
  assert.doesNotMatch(JSON.stringify(cards), /savedField|显示路牌|draft\.observe/);
});

test('a valid but wrong proposal fails the goal, and an incomplete turn stops the rest of the study', native, async t => {
  useWorker(t);
  const [row] = await runFieldStudy({ ids: ['set'], requestModel: () => ({
    ...replace('41'), usage: { inputTokens: 50, outputTokens: 20 },
  }) });
  assert.equal(row.phase, 'review');
  assert.equal(row.meetsGoal, false);
  assert.deepEqual(row.usage, [{ inputTokens: 50, outputTokens: 20 }]);
  let calls = 0;
  await assert.rejects(runFieldStudy({ ids: ['set', 'suffix'], requestModel() {
    calls++;
    return { finish: 'incomplete' };
  } }), code('leselang_model_incomplete'));
  assert.equal(calls, 1);
  const controller = new AbortController();
  await assert.rejects(runFieldStudy({ ids: ['switch', 'set'], signal: controller.signal, requestModel() {
    calls++;
    controller.abort();
    return complete(observe);
  } }), code('leselang_cancelled'));
  assert.equal(calls, 2);
});
