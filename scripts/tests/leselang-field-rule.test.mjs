import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { runLeselang } from '../leselang.mjs';
import { native, useCliWorker, code, complete, propertyFixture, deferred } from './helpers/leselang-property-fixture.mjs';
import { createDocumentFieldDraft } from '../../engine/fields.mjs';
import { bindWorkloadFields } from '../../engine/workload-fields.mjs';
import { createAssistantSession } from '../../engine/leselang-assistant-session.mjs';
import { createDraftPort } from '../../engine/leselang-property-port.mjs';
import { FIELD_RULE_LIMIT, createFieldRule } from '../../engine/leselang-field-rule.mjs';
import { WORKLOAD_SCOPE, workloadOperations, createWorkloadHarness, workloadInspection } from '../../engine/leselang-workload.mjs';

const file = fileURLToPath(new URL('./fixtures/leselang-field-label.lese', import.meta.url));
const source = await fs.readFile(file, 'utf8');
const original = '\uFEFF{\r\n  "code":"", "title":"晨雾", "label":"",\r\n  "label":"untouched", "nested":[]\r\n}\r\n';
const local = { goal: 'Create the label only if empty', localInputs: true };
const ports = { canFill: () => true, canBindInputs: () => true };
const verified = { scope: WORKLOAD_SCOPE, status: 'verified', localInputs: true };
const next = () => delay(0);

function desk() {
  const parse = text => createDocumentFieldDraft(text, 'object.json');
  const model = parse(original);
  const draft = { values: model.fields.map(f => f.value), adopted: [], revision: 0, current: true, readable: true };
  function capture(indices) {
    const revision = draft.revision;
    return bindWorkloadFields({ source: original, model, values: draft.values, readFields: parse,
      current: () => revision === draft.revision && draft.current,
      verifySource: signal => draft.read ? draft.read(signal) : draft.readable,
      adopt(plan) {
        draft.adopted.push(plan.candidate);
        if (draft.lostReceipt) throw Error('unknown');
        for (const { index, value } of plan.changes) draft.values[index] = value;
        draft.revision++;
        return true;
      },
    }).select(indices);
  }
  draft.capture = capture;
  const initial = capture([2, 0, 1]);
  draft.binding = { source, fields: initial.fields, indices: initial.indices };
  return draft;
}
function link(t, d, options = {}) {
  const visited = [], events = [];
  function control(command) {
    if (command.step === 'inspect') return { scope: command.scope, status: 'ready', localInputs: true,
      operations: workloadOperations(command.kinds, true) };
    visited.push(command.arguments);
    return { ...verified, action: 'fill', values: ['H-03', command.arguments.f2, 'Suggested'] };
  }
  const rule = createFieldRule({ binding: d.binding, capture: d.capture, current: () => d.current,
    control, delayMs: 0, notify: event => events.push(event), ...options });
  t.after(() => rule.stop());
  async function phase(phase) {
    for (let until = Date.now() + 5000; Date.now() < until; await delay(5)) {
      const state = rule.snapshot();
      if (state.phase === phase) return state;
      if (['failed', 'stopped', 'limit'].includes(state.phase)) break;
    }
    assert.fail('Expected ' + phase + ', got ' + JSON.stringify(rule.snapshot()));
  }
  function edit(i, value, composing = false) {
    d.values[i] = value;
    d.revision++;
    rule.changed(composing);
  }
  return { rule, visited, events, phase, edit };
}
function session(d, service, options = {}) {
  const cards = [];
  const port = createDraftPort({ enabled: () => true, canBindInputs: ports.canBindInputs,
    getContext: () => ({ sourceToken: 'mount', available: true, editable: true }),
    request: ({ action, ...body }, init) => service.run(body, init),
    requestModel: card => { cards.push(card); return complete(source); }, ...options,
  }, createWorkloadHarness);
  return { cards, thread: createAssistantSession({ port, workload: d.capture([0, 1, 2]), current: () => d.current }) };
}

test('one offline answer becomes an explicit local rule, keeps handwritten text and only hands off fresh values', native, async t => {
  const f = await propertyFixture(t, { ports }), d = desk();
  const { cards, thread } = session(d, f.service);
  assert.ok(await thread.send(local));
  const { turns, reviewId, ruleId } = thread.snapshot();
  assert.equal(turns[0].phase, 'keep');
  assert.equal(turns[0].text, 'Waiting for the code and title');
  assert.equal(reviewId, null);
  assert.equal(await thread.take(ruleId), false);
  assert.equal(thread.takeRule(ruleId + 1), null);
  const binding = thread.takeRule(ruleId);
  assert.deepEqual(binding, d.binding);
  assert.ok(Object.isFrozen(binding) && Object.isFrozen(binding.indices) && Object.isFrozen(binding.fields));
  assert.equal(thread.takeRule(ruleId), null);
  thread.dispose();
  const { rule, phase, edit } = link(t, d, { binding, control: f.service.run });
  rule.check();
  assert.match((await phase('keep')).note, /Waiting/);
  edit(0, 'H-03');
  edit(3, 'Author note');
  const a = await phase('review');
  assert.deepEqual(a.values, ['H-03', '晨雾', 'H-03 · 晨雾']);
  edit(2, 'Handwritten');
  assert.equal(await rule.take(a.id), false);
  assert.match((await phase('keep')).note, /handwritten/);
  edit(2, '');
  const b = await phase('review');
  assert.deepEqual(d.adopted, []);
  assert.equal(await rule.take(a.id), false);
  assert.ok(await rule.take(b.id));
  assert.equal(await rule.take(b.id), false);
  assert.deepEqual(d.adopted, [original.replace('code":""', 'code":"H-03"').replace('label":""', 'label":"H-03 · 晨雾"')
    .replace('untouched', 'Author note')]);
  await next();
  assert.equal(rule.snapshot().phase, 'applied');
  rule.check();
  assert.match((await phase('keep')).note, /up to date/);
  assert.equal(cards.length, 1);
  assert.doesNotMatch(JSON.stringify([cards, binding]), /晨雾|untouched|Handwritten|Author note/);
  assert.deepEqual(f.calls, []);
  assert.equal(await f.read(), f.original);
});

test('keep is local only, requires one authentic receipt and a plain bounded note', native, async t => {
  const f = await propertyFixture(t, { ports });
  const inspect = { scope: WORKLOAD_SCOPE, step: 'inspect', allowDraft: true, kinds: ['string'] };
  const localInspect = { ...inspect, localInputs: true };
  assert.deepEqual((await f.service.run(inspect)).operations.map(op => op.name), ['studio.workload.fill']);
  assert.deepEqual((await f.service.run(localInspect)).operations.map(op => op.name), ['studio.workload.fill', 'studio.workload.keep']);
  const op = 'studio.workload.keep(note: "hold")';
  await assert.rejects(f.service.run({ ...inspect, step: 'check', source: 'fn main() = ' + op }));
  const run = expr => f.service.run({ ...localInspect, step: 'check', arguments: { f1: 'secret' },
    source: 'fn main(f1: string) = ' + expr });
  assert.deepEqual(await run(op), { ...verified, action: 'keep', note: 'hold' });
  for (const text of ['', ' ', '雪'.repeat(171), 'a\nb', '![photo](assets/a.png)']) {
    await assert.rejects(run('studio.workload.keep(note: ' + JSON.stringify(text) + ')'));
  }
  for (const expr of ['"receipt"', 'concat(left: ' + op + ', right: "tamper")',
    'bind(a: ' + op + ', body: studio.workload.fill(f1: a))']) await assert.rejects(run(expr));
  const d = desk(), workload = d.capture([0]);
  for (const bad of [{ action: 'keep', values: ['v'], note: 'no' }, { action: 'keep' },
    { action: 'fill', values: ['v'], note: 'no' }, { action: 'keep', note: 'a\nb' }]) {
    const visit = workloadInspection({ workload, localInputs: true, allowDraft: true, control: () => ({ ...verified, ...bad }) });
    await assert.rejects(visit.check(source, {}));
  }
  assert.equal(workload.adopt(['v']), false);
  assert.deepEqual(f.calls, []);
});

test('CLI reports the same keep or review, binds the exact revision and never writes', native, async t => {
  const f = await propertyFixture(t);
  useCliWorker(t);
  const pathName = path.join(f.root, 'label.json');
  const args = ['workload', '--draft', pathName, '--fields', '0,1,2', '--goal', local.goal, '--allow-draft', '--local-inputs'];
  await fs.writeFile(pathName, original);
  const card = await runLeselang([...args, '--card']);
  const run = revision => runLeselang([...args, '--expected-revision', revision, '--reply', file]);
  assert.equal((await run(card.revision)).result.phase, 'keep');
  assert.equal(await fs.readFile(pathName, 'utf8'), original);
  const next = original.replace('code":""', 'code":"T4"');
  await fs.writeFile(pathName, next);
  await assert.rejects(run(card.revision), code('leselang_handoff_stale'));
  const updated = await run((await runLeselang([...args, '--card'])).revision);
  assert.deepEqual(updated.result.values, ['T4', '晨雾', 'T4 · 晨雾']);
  assert.equal(await fs.readFile(pathName, 'utf8'), next);
});

test('only a live author grant and the last local turn can arm a rule, including an unchanged result', native, async t => {
  const f = await propertyFixture(t, { ports });
  const d = desk();
  d.values[0] = 'C1';
  let allow = true;
  const { thread } = session(d, f.service, { canBindInputs: () => allow });
  assert.ok(await thread.send(local));
  assert.equal(thread.snapshot().ruleId, thread.snapshot().reviewId);
  allow = false;
  assert.equal(thread.refresh(), false);
  allow = true;
  assert.equal(thread.takeRule(1), null);
  assert.equal(await thread.take(1), false);
  const same = 'fn main(f1: string, f2: string, f3: string) = studio.workload.fill(f1: f1, f2: f2, f3: f3)';
  d.values[2] = 'As written';
  const replies = { keys: ['fixture'], choices: [{ key: 'fixture' }], resolve: () => ({ requestModel: () => complete(same) }) };
  const other = session(d, f.service, { requestModel: undefined, modelCatalog: replies }).thread;
  assert.ok(other.selectModel('fixture'));
  assert.ok(await other.send(local));
  assert.equal(other.snapshot().ruleId, 1);
  assert.equal(other.snapshot().reviewId, null);
  assert.ok(other.selectModel(''));
  assert.ok(other.selectModel('fixture'));
  assert.equal(other.takeRule(1), null);
  assert.ok(await other.send(local));
  assert.equal(other.revise(2), true);
  assert.equal(other.takeRule(2), null);
  assert.ok(await other.send(local));
  const { rule, phase } = link(t, d, { binding: other.takeRule(3), control: f.service.run });
  rule.check();
  await phase('unchanged');
  assert.equal(await rule.take(0), false);
  assert.deepEqual(d.adopted, []);
});

test('composition waits, bursts coalesce and an older check cannot replace a later edit even after ABA', async t => {
  const d = desk(), blocked = deferred(), started = deferred();
  const calls = [];
  const { rule, phase, edit, events } = link(t, d, { async control(c) {
    if (c.step === 'inspect') return { scope: c.scope, status: 'ready', localInputs: true, operations: workloadOperations(c.kinds, true) };
    calls.push(c.arguments);
    if (calls.length === 1) { started.resolve(); await blocked.promise; }
    return { ...verified, action: 'fill', values: ['S', c.arguments.f2, 'Suggested'] };
  } });
  edit(1, 'Ch', true);
  assert.equal(rule.check(), false);
  await next();
  assert.equal(rule.snapshot().phase, 'composing');
  assert.deepEqual(calls, []);
  edit(1, '晨');
  await started.promise;
  edit(1, '晨雾');
  await next();
  edit(1, '晨');
  edit(0, 'final');
  await next();
  assert.equal(calls.length, 1);
  blocked.resolve();
  const preview = await phase('review');
  assert.equal(calls.length, 2);
  assert.equal(calls[1].f1, 'final');
  assert.equal(events.filter(e => e.phase === 'review').length, 1);
  edit(1, '草', true);
  assert.equal(await rule.take(preview.id), false);
  rule.stop();
  edit(1, 'after stop');
  await next();
  assert.equal(rule.snapshot().phase, 'stopped');
  assert.equal(calls.length, 2);
  assert.deepEqual(d.adopted, []);
});

test('when a source or grant changes, a stale review cannot be restored by editing again', async t => {
  for (const loss of ['source', 'permission', 'revision', 'unknown']) {
    const d = desk();
    const { rule, phase, edit, visited } = link(t, d);
    rule.check();
    const preview = await phase('review');
    if (loss === 'source') d.readable = false;
    if (loss === 'permission') d.current = false;
    if (loss === 'revision') d.revision++;
    if (loss === 'unknown') d.lostReceipt = true;
    assert.equal(await rule.take(preview.id), false);
    const state = rule.snapshot();
    if (loss === 'permission') assert.equal(state.phase, 'stopped');
    else {
      assert.equal(state.code, { source: 'leselang_workload_source_changed', revision: 'leselang_handoff_stale',
        unknown: 'leselang_assistant_handoff' }[loss]);
      assert.equal(state.retryable, false);
    }
    d.current = d.readable = true;
    edit(0, 'C1');
    assert.equal(rule.check(), false);
    assert.equal(await rule.take(preview.id), false);
    await next();
    assert.equal(visited.length, 1);
    assert.equal(d.adopted.length, loss === 'unknown' ? 1 : 0);
  }
});

test('editing or stopping during the final readback invalidates the answer before any handoff', native, async t => {
  const f = await propertyFixture(t, { ports });
  for (const stop of [true, false]) {
    const d = desk(), gate = deferred(), blocked = deferred();
    d.values[0] = 'C1';
    const { rule, edit, phase } = link(t, d, { control: f.service.run });
    rule.check();
    const preview = await phase('review');
    d.read = async signal => { gate.resolve(signal); await blocked.promise; return true; };
    const taking = rule.take(preview.id);
    const signal = await gate.promise;
    assert.equal(await rule.take(preview.id), false);
    if (stop) { rule.stop(); assert.ok(signal.aborted); }
    else edit(2, 'Handwritten');
    blocked.resolve();
    assert.equal(await taking, false);
    await phase(stop ? 'stopped' : 'keep');
    assert.deepEqual(d.adopted, []);
  }
  assert.deepEqual(f.calls, []);
});

test('field identity, invalid drafts and the per-binding run limit are checked before VM dispatch', async t => {
  const d = desk();
  let invalid = true;
  const { rule, phase, visited } = link(t, d, { capture: indices => invalid ? null : d.capture(indices) });
  rule.check();
  assert.equal((await phase('failed')).code, 'leselang_rule_invalid');
  assert.deepEqual(visited, []);
  invalid = false;
  for (let i = 0; i < FIELD_RULE_LIMIT; i++) {
    assert.ok(rule.check());
    await phase('review');
  }
  rule.changed();
  assert.equal(rule.snapshot().phase, 'limit');
  assert.equal(visited.length, FIELD_RULE_LIMIT);
  const swapped = link(t, d, { capture: () => d.capture([0, 1, 3]) });
  swapped.rule.check();
  assert.equal((await swapped.phase('failed')).code, 'leselang_handoff_stale');
  assert.deepEqual(swapped.visited, []);
  assert.deepEqual(d.adopted, []);
});

test('a missing local worker pauses live checks until explicit retry with the latest draft', async t => {
  const d = desk(), requests = [];
  const { rule, phase, edit } = link(t, d, { control(command) {
    requests.push(command);
    if (requests.length === 1) throw Object.assign(Error('Unavailable'), { errorCode: 'leselang_worker_unavailable' });
    if (command.step === 'inspect') return { scope: command.scope, status: 'ready', localInputs: true,
      operations: workloadOperations(command.kinds, true) };
    return { ...verified, action: 'keep', note: 'Checked after retry' };
  } });
  rule.check();
  assert.equal((await phase('failed')).retryable, true);
  edit(1, 'Under revision');
  edit(1, '手', true);
  assert.equal(rule.check(), false);
  edit(1, '手写草稿');
  await next();
  assert.equal(requests.length, 1);
  assert.equal(rule.snapshot().code, 'leselang_worker_unavailable');
  assert.equal(rule.check(), true);
  assert.equal((await phase('keep')).runs, 1);
  assert.deepEqual(requests.map(c => c.step), ['inspect', 'inspect', 'check']);
  assert.equal(requests[2].arguments.f2, '手写草稿');
  assert.deepEqual(d.adopted, []);
});

test('a timed-out worker cannot publish, even when a newer edit is queued and cancellation drains late', async t => {
  const d = desk(), begun = deferred(), blocked = deferred();
  const { rule, phase, edit, visited } = link(t, d, { timeoutMs: 30 });
  d.read = async signal => { begun.resolve(signal); await blocked.promise; return true; };
  rule.check();
  const signal = await begun.promise;
  edit(0, 'C1');
  const expired = await phase('failed');
  assert.equal(expired.code, 'leselang_rule_timeout');
  assert.ok(signal.aborted);
  blocked.resolve();
  await next();
  assert.equal(rule.check(), false);
  assert.equal(rule.snapshot(), expired);
  assert.deepEqual(visited, []);
});
