import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { runLeselang } from '../leselang.mjs';
import { native, useCliWorker, code, complete, propertyFixture, deferred } from './helpers/leselang-property-fixture.mjs';
import { createDocumentFieldDraft } from '../../engine/fields.mjs';
import { bindWorkloadFields } from '../../engine/workload-fields.mjs';
import { assistantCard } from '../../engine/leselang-assistant-input.mjs';
import { captureStudioAssistantCard } from '../../engine/leselang-assistant-card.mjs';
import { WORKLOAD_SCOPE, captureWorkloadCommand, workloadInstructions, workloadInput,
  workloadOperations, createWorkloadHarness, workloadVisit } from '../../engine/leselang-workload.mjs';

const templates = JSON.parse(await fs.readFile(new URL('../lib/project-templates.json', import.meta.url))).templates;
const goal = 'Northern coast';
const program = values => 'fn main() = studio.workload.fill('
  + values.map((v, i) => 'f' + (i + 1) + ': ' + JSON.stringify(v)).join(', ') + ')';
const inspect = { scope: WORKLOAD_SCOPE, step: 'inspect', kinds: ['string', 'number', 'boolean'], allowDraft: true };
const check = source => ({ ...inspect, step: 'check', source });
const valid = ['Cape', '7', 'true'];
const options = { ports: { canFill: () => true } };
const stale = code('leselang_handoff_stale');
function fields(source, name = 'example.json', descriptor, overrides = {}) {
  const parse = content => createDocumentFieldDraft(content, name, descriptor);
  const model = parse(source), saved = [];
  const draft = bindWorkloadFields({ source, model, readFields: parse, values: model.fields.map(f => f.value),
    current: () => true, adopt(plan) { saved.push(plan.candidate); return true; }, ...overrides });
  return { draft, saved, model, parse };
}
const mixed = '\uFEFF{\r\n  "a":"private text", "n":2, "visible":false,\r\n  "a":"keep", "other":[]\r\n}\r\n';

test('template selection preserves order, duplicate keys, unsaved values, BOM, CRLF and omitted nodes', async () => {
  const { draft, saved } = fields(mixed, 'example.json', {}, { values: ['private text', '2', 'false', 'my draft'] });
  const scope = draft.select([2, 0, 1]);
  assert.deepEqual(scope.original, ['private text', '2', 'false']);
  assert.deepEqual(scope.fields.map(f => [f.slot, f.label]), [['f1', 'a'], ['f2', 'n'], ['f3', 'visible']]);
  assert.equal(scope.adopt(valid), false);
  await scope.inspect();
  const preview = await scope.preview(valid);
  assert.equal(preview.candidate, mixed.replace('private text', 'Cape').replace(':2', ':7').replace('false', 'true').replace('keep', 'my draft'));
  assert.equal(scope.adopt(['Other', '7', 'true']), false);
  assert.deepEqual(saved, []);
  assert.equal(scope.adopt(valid), true);
  assert.equal(scope.adopt(valid), false);
  assert.deepEqual(saved, [preview.candidate]);
  assert.equal(scope.current(), false);
  for (const bad of [[], [0, 0], [0, false], [null], [-1], [8], ['1'], new Array(2)]) assert.throws(() => draft.select(bad));
  const media = fields('{"type":"image","src":"asset.png","name":"test"}').draft;
  assert.equal(media.choices[1].available, false);
  assert.throws(() => media.select([1]));
  assert.throws(() => fields('{"n\\nkey":1}').draft.select([0]));
  assert.throws(() => fields('[0,1,2,3,4,5,6,7,8]').draft.select([0,1,2,3,4,5,6,7,8]));
});

test('saved and unsaved inline media stay with the media editor', async () => {
  for (const media of ['![photo](assets/a.png)', '!video[scene](assets/b.mp4)', '!audio[cue](assets/c.wav)']) {
    const source = '# Story\nName: Dawn\nCue: Sound ' + media + '\n';
    const { draft } = fields(source, 'scene.md');
    assert.deepEqual(draft.choices.map(f => f.available), [true, false]);
    assert.throws(() => draft.select([1]), code('leselang_workload_selection'));
    const dirty = fields(source, 'scene.md', {}, { values: [media, 'Sound ' + media] }).draft;
    assert.equal(dirty.choices[0].available, false);
    await assert.rejects(draft.select([0]).preview(['New ' + media]), code('leselang_workload_selection'));
  }
});

test('a temporary parse limit withdraws any older proposal and remains distinguishable from a layout change', async () => {
  const limited = Object.assign(Error('Too many requests'), { code: 'rate_limited' });
  let available = true;
  const { draft, saved } = fields(mixed, 'example.json', {}, { readFields(content) {
    if (!available) throw limited;
    return createDocumentFieldDraft(content, 'example.json');
  } });
  const selected = draft.select([0, 1, 2]);
  await selected.preview(valid);
  available = false;
  await assert.rejects(selected.preview(valid), error => error === limited);
  assert.equal(selected.adopt(valid), false);
  assert.deepEqual(saved, []);
  available = true;
  await selected.inspect();
  await selected.preview(valid);
  assert.equal(selected.adopt(valid), true);
  assert.equal(saved.length, 1);
});

test('reparse checks every value and the complete layout before releasing a proposal', async () => {
  const { draft, saved } = fields(mixed);
  const scope = draft.select([0, 1, 2]);
  for (const bad of [['x'], [...valid, 'extra'], ['x', '05', 'true'], ['x', '1e999', 'true'],
    ['x', '7', 'yes'], ['x', 7, 'true'], ['x\nz', '7', 'true'], [' ', '7', 'false'], ['a'.repeat(4097), '7', 'true']]) {
    await assert.rejects(scope.preview(bad));
  }
  const switched = fields(mixed, 'example.json', {}, { readFields(content) {
    const parsed = createDocumentFieldDraft(content, 'file.json');
    parsed.fields[3].group = 'Changed';
    return parsed;
  } }).draft.select([0]);
  await assert.rejects(switched.inspect(), stale);
  await assert.rejects(switched.preview(['different']), code('leselang_workload_structure'));
  assert.deepEqual(saved, []);
  const yaml = fields('name: "old"  # comment\r\nempty: []\r\ncount: 4\r\n', 'f.yaml').draft.select([0]);
  assert.equal((await yaml.preview(['x: y'])).candidate, 'name: "x: y"  # comment\r\nempty: []\r\ncount: 4\r\n');
});

test('a workload card can disclose only selected names, kinds, groups and the goal', () => {
  const { fields: slots } = fields(mixed).draft.select([1, 2]);
  const input = workloadInput(goal, slots);
  const card = assistantCard(workloadInstructions, input);
  const correction = { source: 'fn main() = 2', issue: { code: 'parse_error' } };
  for (const item of [card, assistantCard(workloadInstructions, input, { correction })]) {
    assert.deepEqual(captureStudioAssistantCard(structuredClone(item)), item);
  }
  assert.doesNotMatch(input, /"value"|private|keep|other|file|path/);
  for (const bad of [[], [{ ...slots[0], value: 'secret' }], [slots[1]], [{ ...slots[0], kind: 'image' }],
    [{ ...slots[0], group: 'x'.repeat(257) }], [{ ...slots[0], label: 'x\ny' }]]) {
    assert.throws(() => workloadInput(goal, bad));
  }
  for (const bad of [assistantCard(workloadInstructions, input, { observation: { value: 'x' } }),
    assistantCard(workloadInstructions, JSON.stringify({ goal, fields: slots, quote: 'x' })),
    assistantCard(workloadInstructions, JSON.stringify({ goal, fields: [{ ...slots[0], value: 'private' }] }))]) {
    assert.throws(() => captureStudioAssistantCard(bad), code('leselang_model_card_invalid'));
  }
});

test('isolated template registry requires its own permission, exact arity, values and a real Rust receipt', native, async t => {
  const f = await propertyFixture(t);
  await assert.rejects(f.service.run(inspect), code('leselang_workload_forbidden'));
  const allowed = await propertyFixture(t, options);
  const run = allowed.service.run;
  assert.deepEqual((await run(inspect)).operations, workloadOperations(inspect.kinds));
  for (const bad of [{ ...inspect, target: f.target }, { ...inspect, source: 'x' }, { ...inspect, step: 'check' },
    { ...inspect, kinds: ['unknown'] }, { ...inspect, kinds: [] }, { ...inspect, kinds: Array(9).fill('string') },
    { ...inspect, allowDraft: false }, { ...inspect, allowObservation: true }]) {
    assert.throws(() => captureWorkloadCommand(bad));
    await assert.rejects(run(bad));
  }
  for (const bad of [program(['A']), program([...valid, 'extra']), program(['X', 'a', 'true']),
    program(['X', '2', 'False']), 'fn main() = "receipt"', 'fn main() = studio.draft.observe()',
    'fn main() = studio.assistant.reply(text: "x")']) await assert.rejects(run(check(bad)));
  assert.deepEqual(await run(check(program(valid))), { scope: WORKLOAD_SCOPE, status: 'verified', action: 'fill', values: valid });
  assert.deepEqual(allowed.calls, []);
  assert.equal(await allowed.read(), allowed.original);
});

test('one Lese visit drives game, film and software templates without domain-specific programs', native, async t => {
  const f = await propertyFixture(t, options);
  for (const [id, name, words] of [['oc-game', 'character.md', ['澪', '摆渡人', '灯塔']],
    ['oc-film', 'shot.md', ['1', '港口', '中景', '平视', '跟拍', '4s']],
    ['software-design', 'verification.yaml', ['保存验证', '角色表', '草稿可重开']]]) {
    const pkg = templates.find(p => p.packageId === 'org.viento.' + id);
    const source = pkg.templates[name], descriptor = pkg.documentTypes.find(d => d.template === name);
    const { draft, saved, parse } = fields(source, name, descriptor);
    const workload = draft.select(draft.choices.map(item => item.index));
    const cards = [];
    const task = createWorkloadHarness({ goal, workload, control: f.service.run, allowDraft: true, allowRepair: true,
      request(card) {
        cards.push(captureStudioAssistantCard(card));
        return complete(cards.length === 1 ? program(words).replace(JSON.stringify(words[0]), '42') : program(words));
      } });
    const review = await task.run();
    assert.deepEqual(review.values, words);
    assert.equal(cards.length, 2);
    assert.equal(JSON.parse(cards[1].messages.at(-1).content).compileError.code, 'argument_type_mismatch');
    assert.deepEqual(JSON.parse(cards[0].messages[1].content), { goal, fields: workload.fields });
    assert.deepEqual(saved, []);
    assert.equal(workload.adopt(await task.take()), true);
    await assert.rejects(task.take(), stale);
    assert.deepEqual(parse(saved[0]).fields.map(field => field.value), words);
    if (name === 'verification.yaml') assert.match(saved[0], /前提: \[\]\n步骤: \[\]/);
  }
  assert.deepEqual(f.calls, []);
});

test('lost ownership, permission changes, cancelled reads and late outcomes retire the complete batch', native, async t => {
  let permitted = true, current = true;
  const f = await propertyFixture(t, { ports: { canFill: () => permitted } });
  const { draft, saved } = fields(mixed, 'example.json', {}, { current: () => current });
  const base = { goal, workload: draft.select([0, 1, 2]), control: f.service.run, allowDraft: true,
    request: () => complete(program(valid)) };
  for (const invalid of [{ allowObservation: true }, { quote: {} }, { allowDraft: false }, { target: f.target }]) {
    assert.throws(() => createWorkloadHarness({ ...base, ...invalid }));
  }
  const expected = { scope: WORKLOAD_SCOPE, status: 'verified', action: 'fill', values: valid };
  for (const raw of [{ ...expected, values: ['x'] }, { ...expected, values: [...valid, 'x'] },
    { ...expected, values: ['x', 'no', 'true'] }, { ...expected, action: 'save' }, { ...expected, grant: true }]) {
    await assert.rejects(workloadVisit({ ...base, control: () => raw }).check(program(valid), {}));
  }
  const task = createWorkloadHarness(base);
  await task.run();
  permitted = false;
  await assert.rejects(task.take(), code('leselang_workload_forbidden'));
  permitted = true;
  await assert.rejects(task.take(), stale);
  const next = createWorkloadHarness(base);
  await next.run();
  current = false;
  await assert.rejects(next.take(), stale);
  current = true;
  await assert.rejects(next.take(), stale);
  const ready = deferred(), reply = deferred();
  const cancelled = createWorkloadHarness({ ...base, request() { ready.resolve(); return reply.promise; } });
  const pending = cancelled.run();
  await ready.promise;
  cancelled.cancel();
  reply.resolve(complete(program(valid)));
  await assert.rejects(pending, code('leselang_cancelled'));
  assert.equal(cancelled.result, null);
  assert.deepEqual(saved, []);
});

test('a CLI draft revision binds the parser and exact source and never publishes a reply', native, async t => {
  const f = await propertyFixture(t);
  useCliWorker(t);
  const file = path.join(f.root, 'test.json'), reply = path.join(f.root, 'reply.lese');
  await fs.writeFile(file, mixed);
  await fs.writeFile(reply, program(valid));
  const args = ['workload', '--draft', file];
  const list = await runLeselang([...args, '--list-fields']);
  assert.equal(list.fields.length, 4);
  assert.doesNotMatch(JSON.stringify(list), /private text|keep/);
  const prepare = [...args, '--fields', '2,0,1', '--goal', goal, '--allow-draft'];
  const card = await runLeselang([...prepare, '--card']);
  assert.equal(card.revision, list.revision);
  assert.doesNotMatch(JSON.stringify(card.card), /test.json|private text|sha256/);
  const choose = [...prepare, '--expected-revision', card.revision];
  const review = await runLeselang([...choose, '--reply', reply]);
  assert.equal(review.status, 'verified');
  assert.deepEqual(review.result.values, valid);
  assert.equal(await fs.readFile(file, 'utf8'), mixed);
  for (const bad of [['--reply', reply], ['--card', '--apply'], ['--card', '--fields', '0'], ['--card', '--allow-observation']]) {
    await assert.rejects(runLeselang([...prepare, ...bad]));
  }
  const atRoot = await runLeselang(['workload', '--root', f.root, '--draft', f.file, '--list-fields']);
  assert.ok(atRoot.fields.some(field => field.label === '生命'));
  let sends = 0;
  const run = () => runLeselang([...choose, '--model', 'synthetic/test'], { modelProviders: [
    { id: 'synthetic', label: 'Synthetic', models: [{ id: 'test', label: 'Test', async requestModel() {
      sends++; await fs.writeFile(file, mixed.slice(1)); return complete(program(valid));
    } }] }] });
  await assert.rejects(run(), stale);
  await assert.rejects(run(), stale);
  assert.equal(sends, 1);
  assert.equal(await fs.readFile(file, 'utf8'), mixed.slice(1));
});

const localRule = 'fn main(f1: string, f2: string) = studio.workload.fill(f1: f1, f2: concat(left: f1, right: concat(left: " · ", right: f2)))';
const bound = { ...inspect, kinds: ['string', 'string'], localInputs: true };
const args = { f1: 'S-07', f2: '北岸渡口' };
const bind = { ...bound, step: 'check', source: localRule, arguments: args };

test('parameter binding needs a separate grant, exact slot names, trusted verification and bounded local data', native, async t => {
  const f = await propertyFixture(t, options);
  await assert.rejects(f.service.run(bound), code('leselang_workload_forbidden'));
  await assert.rejects(f.service.run(bind), code('leselang_workload_forbidden'));
  for (const bad of [{ ...bound, arguments: args }, { ...bind, localInputs: false },
    { ...bind, arguments: { ...args, path: 'abc' } }, { ...bind, arguments: { f1: 'x' } },
    { ...bind, arguments: { ...args, f2: 3 } }, { ...bind, arguments: { ...args, f2: 'a'.repeat(4097) } }]) {
    assert.throws(() => captureWorkloadCommand(bad));
  }
  const many = Array.from({ length: 5 }, (_, i) => ['f' + (i + 1), 'v'.repeat(3500)]);
  assert.throws(() => captureWorkloadCommand({ ...bind, kinds: many.map(() => 'string'), arguments: Object.fromEntries(many) }),
    code('leselang_workload_inputs'));
  let allowed = true;
  const host = await propertyFixture(t, { ports: { canBindInputs: () => allowed, canFill: () => true } });
  const ok = await host.service.run(bind);
  assert.deepEqual(ok, { scope: WORKLOAD_SCOPE, status: 'verified', localInputs: true, action: 'fill', values: ['S-07', 'S-07 · 北岸渡口'] });
  const { localInputs, arguments: params, ...plain } = bind;
  await assert.rejects(host.service.run({ ...plain, arguments: params }));
  await assert.rejects(host.service.run(plain));
  allowed = false;
  await assert.rejects(host.service.run(bind), code('leselang_workload_forbidden'));
  assert.deepEqual(host.calls, []);
});

test('a local rule and compile correction see only descriptors, while a fresh VM combines each author draft', native, async t => {
  let granted = true;
  const f = await propertyFixture(t, { ports: { canFill: () => true, canBindInputs: () => granted } });
  const cards = [], visits = [];
  for (const [id, scene] of [['S-07', '北岸渡口'], ['S-08', '堤防 "A"']]) {
    const { draft, saved } = fields(JSON.stringify({ shot: id, scene, private: 'untouched' }));
    const workload = draft.select([0, 1]);
    const request = card => {
      cards.push(captureStudioAssistantCard(card));
      return complete(cards.length === 1 ? localRule.replace('f1: f1', 'f1: 4') : localRule);
    };
    const task = createWorkloadHarness({ goal, workload, request, localInputs: true, allowDraft: true, allowRepair: true,
      control: (body, options) => { visits.push(body); return f.service.run(body, options); } });
    const result = await task.run();
    assert.equal(result.source, localRule);
    assert.deepEqual(result.values, [id, id + ' · ' + scene]);
    assert.equal(workload.adopt(await task.take()), true);
    assert.deepEqual(JSON.parse(saved[0]), { shot: id, scene: id + ' · ' + scene, private: 'untouched' });
  }
  assert.equal(cards.length, 3);
  assert.deepEqual(cards[0], cards[2]);
  assert.match(cards[1].messages.at(-1).content, /argument_type_mismatch/);
  assert.doesNotMatch(JSON.stringify(cards), /S-0|北岸渡口|堤防|private|untouched|sha256|documentId/);
  for (const visit of visits) {
    assert.equal(visit.localInputs, true);
    assert.equal(Object.hasOwn(visit, 'arguments'), visit.step === 'check');
  }
  const workload = fields('{"shot":"1","scene":"Port"}').draft.select([0, 1]);
  const task = createWorkloadHarness({ goal, workload, request() { granted = false; return complete(localRule); },
    control: f.service.run, allowDraft: true, localInputs: true, allowRepair: true });
  await assert.rejects(task.run(), code('leselang_workload_forbidden'));
  assert.equal(task.result, null);
  assert.equal(task.events.filter(e => e.phase === 'correcting').length, 0);
});

test('an adopted suggestion is impossible after cancelling an in-flight local readback', native, async t => {
  const f = await propertyFixture(t, options), ready = deferred(), resume = deferred();
  let pause = false;
  const { draft, saved } = fields(mixed, 'example.json', {}, {
    async verifySource(signal) {
      if (pause) { ready.resolve(signal); await resume.promise; }
      return true;
    },
  });
  const task = createWorkloadHarness({ goal, workload: draft.select([0, 1, 2]), control: f.service.run,
    allowDraft: true, request: () => complete(program(valid)) });
  await task.run();
  pause = true;
  const take = task.take(), signal = await ready.promise;
  task.cancel();
  assert.ok(signal.aborted);
  resume.resolve();
  await assert.rejects(take);
  await assert.rejects(task.take(), stale);
  assert.deepEqual(saved, []);
});

test('CLI replay recomputes from local inputs without a provider or authority to write', native, async t => {
  const f = await propertyFixture(t);
  useCliWorker(t);
  const draft = path.join(f.root, 'scene.json'), rule = path.join(f.root, 'rule.lese');
  await fs.writeFile(rule, localRule);
  const base = ['workload', '--draft', draft, '--fields', '0,1', '--allow-draft', '--goal', goal];
  for (const [id, place] of [['X-3', '岭南'], ['X-4', '雪原']]) {
    const document = JSON.stringify({ id, place });
    await fs.writeFile(draft, document);
    const request = await runLeselang([...base, '--local-inputs', '--card']);
    assert.doesNotMatch(JSON.stringify(request.card), /X-3|X-4|岭南|雪原/);
    const check = [...base, '--expected-revision', request.revision, '--reply', rule];
    await assert.rejects(runLeselang(check));
    const result = await runLeselang([...check, '--local-inputs']);
    assert.deepEqual(result.result.values, [id, id + ' · ' + place]);
    assert.equal(await fs.readFile(draft, 'utf8'), document);
  }
});
