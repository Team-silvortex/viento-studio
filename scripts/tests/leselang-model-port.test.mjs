import test from 'node:test';
import assert from 'node:assert/strict';
import { dependencies, exclude } from './helpers/module-boundaries.mjs';
import { captureLeseCard, captureLeseReply, collectLeseReply, requestLeseReply } from '../../engine/leselang-model-port.mjs';
import { createLeseHarness } from '../../engine/leselang-harness.mjs';
import { leselangTextIssue, leselangText } from '../../engine/leselang-values.mjs';
import { DRAFT_LIMITS } from '../../engine/leselang-property-draft.mjs';

const card = Object.freeze({ output: 'lese', maxOutputBytes: 128, messages: Object.freeze([Object.freeze({ role: 'user', content: 'Ask for a value.' })]) });
const source = 'fn main() = studio.draft.ask(note: "雪🚉")';
const complete = Object.freeze({ text: source, finish: 'complete' });
const usage = Object.freeze({ inputTokens: 17, outputTokens: 15 });
const invalid = { errorCode: 'leselang_model_reply_invalid' };

test('editor input and host validation agree at the UTF-8 limits without changing the text', () => {
  for (const bytes of [DRAFT_LIMITS.goalBytes, DRAFT_LIMITS.sourceBytes]) {
    const full = '🚉'.repeat(bytes / 4);
    assert.equal(leselangTextIssue(full, bytes), null);
    assert.equal(leselangText(full, bytes), full);
    for (const [text, reason] of [
      [full + 'a', 'too-long'], ['星'.repeat(Math.ceil(bytes / 3)), 'too-long'],
      ['\uD800', 'invalid'], ['\uDC00', 'invalid'], ['bad\0tail', 'invalid'], [null, 'invalid'],
    ]) {
      assert.equal(leselangTextIssue(text, bytes), reason);
      assert.throws(() => leselangText(text, bytes), { errorCode: 'leselang_request_invalid' });
    }
  }
  assert.equal(leselangTextIssue('  '), null);
  assert.equal(leselangTextIssue('  ', 10, { nonempty: true }), 'empty');
});
const compile = () => Object.assign(Error('private host diagnostic'), { errorCode: 'leselang_execution_failed',
  payload: { dispatched: false, diagnostics: [{ phase: 'compile', code: 'argument_type_mismatch', span: { start: 19, end: 24 }, message: 'private input' }] } });

test('model reply capture requires one ordinary final text and bounded usage without executing accessors', () => {
  let read = false;
  const raw = { ...complete, usage: { ...usage } }, result = captureLeseReply(raw, 128);
  assert.deepEqual(result, raw);
  raw.usage.inputTokens = 4;
  assert.equal(result.usage.inputTokens, 17);
  assert.ok(Object.isFrozen(result) && Object.isFrozen(result.usage));
  for (const reply of [
    source, {}, { text: source }, { ...complete, finish: 'limit' }, { ...complete, toolCalls: [] },
    { ...complete, text: '' }, { ...complete, text: ' ' }, { ...complete, text: '\uD801' }, { ...complete, text: '\0' },
    { ...complete, text: '雨'.repeat(43) }, { ...complete, get text() { read = true; } },
    { ...complete, [Symbol()]: true }, { ...complete, usage: { ...usage, cost: 1 } },
    { ...complete, usage: { ...usage, inputTokens: -2 } }, { ...complete, usage: { ...usage, outputTokens: 2.1 } },
  ]) assert.throws(() => captureLeseReply(reply, 128), invalid);
  assert.equal(read, false);
});

test('stream adapter handles Unicode boundaries, requires EOF and rejects partial and contradictory completions', async () => {
  const index = source.indexOf('🚉') + 1, options = { maxOutputBytes: 128 };
  const deltas = [{ delta: source.slice(0, index) }, { delta: source.slice(index) }];
  const end = { finish: 'complete', usage };
  assert.deepEqual(await collectLeseReply([...deltas, end], options), { ...complete, usage });
  for (const events of [[], deltas, [end], [...deltas, end, end], [...deltas, end, { delta: 'late' }],
    [{ delta: source, finish: 'complete' }], [{ delta: '' }, end], [{ delta: '\ud800' }, end],
    [{ delta: 'x'.repeat(129) }, end], [{ delta: '雪'.repeat(43) }, end],
    [...deltas, { finish: 'limit' }], [...deltas, { finish: 'complete', tool: 1 }]]) {
    await assert.rejects(collectLeseReply(events, options), invalid);
  }
  async function* interrupted() { yield { delta: source }; yield end; throw Error('lost tail'); }
  await assert.rejects(collectLeseReply(interrupted(), options), /lost tail/);
  await assert.rejects(collectLeseReply(deltas, { ...options, signal: AbortSignal.abort() }), { errorCode: 'leselang_cancelled' });
});

test('a timeout closes the model port even if its adapter keeps running or responds later', async () => {
  const controller = new AbortController(), progress = [];
  let release, late;
  const pending = requestLeseReply((_, { signal, onProgress }) => new Promise(resolve => {
    release = resolve;
    late = { signal, onProgress };
    onProgress('connecting');
    onProgress('private');
  }), card, { signal: controller.signal, timeoutMs: 20, progress: step => progress.push(step) });
  await assert.rejects(pending, { errorCode: 'leselang_model_timeout' });
  assert.equal(late.signal.aborted, true);
  late.onProgress('receiving');
  release(complete);
  assert.deepEqual(progress, ['connecting']);
});

function fake(options = {}) {
  const trace = [];
  const visit = {
    async prepare(context) { trace.push(['prepare', context]); return card; },
    async check(text) { trace.push(['check', text]); return Object.freeze({ phase: 'review' }); },
    ...options.visit,
  };
  const task = createLeseHarness({ request: () => complete, ...options, visit });
  return { task, trace };
}

test('a text-free terminal receipt records usage once and cannot enter checking or correction', async () => {
  for (const finish of ['incomplete', 'refused', 'invalid', 'limited', 'denied']) {
    const errorCode = finish === 'invalid' ? invalid.errorCode : 'leselang_model_' + finish;
    const { task, trace } = fake({ allowRepair: true, allowObservation: true, request: () => ({ finish, usage }) });
    await assert.rejects(task.run(), { errorCode });
    assert.deepEqual(trace.map(r => r[0]), ['prepare']);
    assert.deepEqual(task.events.filter(e => e.usage), [{ phase: 'failed', round: 1, usage }]);
    assert.ok(Object.isFrozen(task.events.at(-1).usage));
    assert.equal(task.result, null);
  }
});

test('only a validated terminal receipt can report usage on failure', async () => {
  let accessed = false;
  const stop = { finish: 'denied', usage };
  for (const reply of [
    { ...stop, text: source }, { ...stop, detail: 'private' }, { ...stop, get text() { accessed = true; } },
    { ...stop, usage: { ...usage, outputTokens: -1 } }, { ...stop, finish: 'unknown' },
  ]) {
    const { task } = fake({ request: () => reply });
    await assert.rejects(task.run(), invalid);
    assert.equal(task.events.some(e => e.usage), false);
  }
  assert.equal(accessed, false);
  const { task } = fake({ request() { throw Object.assign(Error('private'), { payload: { usage } }); } });
  await assert.rejects(task.run(), { errorCode: 'leselang_model_unavailable' });
  assert.equal(task.events.some(e => e.usage), false);
});

test('a task is single-use and records only bounded phase, progress and usage information', async () => {
  const { task, trace } = fake({ request(input, { onProgress }) {
    assert.deepEqual(input, card);
    assert.notEqual(input, card);
    for (let i = 0; i < 200; i++) { onProgress('requesting'); onProgress('private'); }
    return { ...complete, usage };
  }, onEvent() { throw Error('unmounted'); } });
  assert.equal(task.phase, 'idle');
  const first = task.run();
  await assert.rejects(task.run(), { errorCode: 'leselang_task_spent' });
  assert.deepEqual(await first, { phase: 'review' });
  assert.deepEqual(trace.map(r => r[0]), ['prepare', 'check']);
  assert.deepEqual(task.events.map(e => e.phase), ['preparing', 'requesting', 'requesting', 'checking', 'review']);
  assert.deepEqual(task.events[3].usage, usage);
  assert.ok(Object.isFrozen(task.events) && task.events.every(Object.isFrozen));
  assert.doesNotMatch(JSON.stringify(task.events), /private|fn main/);
  await assert.rejects(task.run(), { errorCode: 'leselang_task_spent' });
});

test('only one explicitly granted compiler repair is possible, even with observation budget left', async () => {
  for (const allowRepair of [false, true]) {
    const { task, trace } = fake({ allowRepair, allowObservation: true, visit: { check() { throw compile(); } } });
    await assert.rejects(task.run(), { errorCode: 'leselang_execution_failed' });
    assert.equal(trace.length, allowRepair ? 2 : 1);
    if (allowRepair) assert.deepEqual(trace[1][1].correction, { source, issue: {
      code: 'argument_type_mismatch', start: 19, end: 24, unit: 'utf8' } });
    assert.doesNotMatch(JSON.stringify(task.events), /private|fn main/);
    assert.equal(task.phase, 'failed');
  }
});

test('model and transport failures, unconfirmed visits and invalid finals never spend another call', async () => {
  for (const type of ['failure', 'partial', 'lost', 'unconfirmed', 'domain']) {
    let calls = 0, checks = 0;
    const { task } = fake({ allowRepair: true, allowObservation: true, request() {
      calls++;
      if (type === 'failure') throw Object.assign(compile(), { message: 'provider confidential' });
      return type === 'partial' ? { ...complete, finish: 'partial' } : complete;
    }, visit: { check() {
      checks++;
      const code = type === 'lost' ? 'transport' : type === 'unconfirmed' ? 'leselang_draft_unverified' : 'world_property_value_invalid';
      throw Object.assign(Error('rejected'), { errorCode: code });
    } } });
    await assert.rejects(task.run(), error => !error.message.includes('confidential'));
    assert.equal(calls, 1);
    assert.equal(checks, ['failure', 'partial'].includes(type) ? 0 : 1);
    assert.equal(task.result, null);
  }
});

test('a pre-aborted request, pause at a phase boundary or a manual takeover stops the next step', async () => {
  for (const phase of ['before', 'preparing', 'requesting', 'checking']) {
    const controller = new AbortController();
    let calls = 0;
    if (phase === 'before') controller.abort();
    const { task, trace } = fake({ signal: controller.signal, request() { calls++; return complete; },
      onEvent: event => { if (event.phase === phase) controller.abort(); } });
    await assert.rejects(task.run(), { errorCode: 'leselang_cancelled' });
    assert.equal(trace.some(row => row[0] === 'check'), false);
    assert.equal(calls, phase === 'checking' ? 1 : 0);
    assert.equal(task.phase, 'cancelled');
  }
  let current = true;
  const { task, trace } = fake({ current: () => current, request() { current = false; return complete; } });
  await assert.rejects(task.run(), { errorCode: 'leselang_handoff_stale' });
  assert.equal(trace.length, 1);
  assert.equal(task.phase, 'stale');
});

test('the portable driver and harness never import Studio operations, views or host adapters', async () => {
  // Generation prompts may share a version literal, never a transitive host dependency.
  assert.deepEqual(await dependencies('engine/leselang-version.mjs'), []);
  const transport = /^(?!engine\/(?:leselang-(?:model-port|values)|plain-data|service-error)\.mjs$)/;
  await exclude('engine/leselang-harness.mjs', transport);
  await exclude('engine/leselang-property-port.mjs',
    /^(?!engine\/(?:leselang-(?:model-port|values|version|harness|assistant|assistant-input|property-harness|property-draft)|canonical-json|plain-data|service-error)\.mjs$)/);
});

test('outbound cards copy bounded data and reject accidental extra fields before any adapter call', async () => {
  let calls = 0;
  const row = { role: 'user', content: 'Goal' };
  const messages = [row];
  const copy = captureLeseCard({ ...card, messages });
  row.content = 'newer';
  assert.equal(copy.messages[0].content, 'Goal');
  assert.ok(Object.isFrozen(copy) && Object.isFrozen(copy.messages) && Object.isFrozen(copy.messages[0]));
  const access = Object.defineProperty([], 0, { get() { calls++; return row; }, enumerable: true });
  const invalidCard = { errorCode: 'leselang_model_card_invalid' };
  for (const input of [
    { ...card, command: 'publish' }, { ...card, target: {} }, { ...card, messages: [] },
    { ...card, messages: access }, { ...card, messages: new Array(3) }, { ...card, messages: Array(9).fill(row) },
    { ...card, messages: [{ ...row, context: 'private' }] }, { ...card, messages: [{ ...row, role: 'tool' }] },
    { ...card, messages: [row, { ...row, content: '雨'.repeat(21845) }] },
    { ...card, messages: [{ ...row, get content() { calls++; return 'private'; } }] },
    { ...card, output: 'command' }, { ...card, maxOutputBytes: 0 }, { ...card, maxOutputBytes: Infinity },
  ]) {
    const { task } = fake({ request() { calls++; return complete; }, visit: { prepare() { return input; } } });
    await assert.rejects(task.run(), invalidCard);
  }
  for (const limit of [undefined, 0, -1, Infinity, 32769]) assert.throws(() => captureLeseReply(complete, limit), invalid);
  assert.equal(calls, 0);
});

test('ownership is checked at the actual driver call and cannot be regained for a finished draft', async () => {
  let current = true, calls = 0;
  const first = fake({ current: () => current, request() { calls++; return complete; },
    onEvent({ phase }) { if (phase === 'requesting') queueMicrotask(() => { current = false; }); } });
  await assert.rejects(first.task.run(), { errorCode: 'leselang_handoff_stale' });
  assert.equal(calls, 0);
  current = true;
  const second = fake({ current: () => current });
  await second.task.run();
  assert.ok(second.task.result);
  current = false;
  assert.equal(second.task.result, null);
  current = true;
  assert.equal(second.task.phase, 'stale');
  assert.equal(second.task.result, null);
});

test('a compiler-shaped error cannot grant another call without an explicit pre-dispatch receipt', async () => {
  for (const alter of [
    p => { delete p.dispatched; }, p => { p.dispatched = true; }, p => { p.dispatched = 0; },
    p => { p.outcome = 'unknown'; }, p => { p.errorCode = 'leselang_apply_unknown'; },
    p => { p.diagnostics.push({ phase: 'execute' }); },
  ]) {
    const problem = compile();
    alter(problem.payload);
    const { task, trace } = fake({ allowRepair: true, visit: { check() { throw problem; } } });
    await assert.rejects(task.run(), { errorCode: 'leselang_execution_failed' });
    assert.equal(trace.length, 1);
    assert.equal(task.events.some(row => row.phase === 'correcting'), false);
  }
});
