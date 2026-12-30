import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runLeselang } from '../leselang.mjs';
import { ASSISTANT_SCOPE, ASSISTANT_OPERATIONS, captureAssistantCommand, discussionVisit,
  createDiscussionHarness } from '../../engine/leselang-assistant.mjs';
import { assistantInput } from '../../engine/leselang-assistant-input.mjs';
import { exclude } from './helpers/module-boundaries.mjs';
import { propertyFixture, worker, native, complete, code } from './helpers/leselang-property-fixture.mjs';

const inspect = { scope: ASSISTANT_SCOPE, step: 'inspect', allowReply: true };
const text = '暮れの渡し場。🌧️ <b>渡口</b>';
const goal = '构思一个开场。';
const source = 'fn main() = studio.assistant.reply(text: "' + text + '")';
const check = (s = source) => ({ ...inspect, step: 'check', source: s });
const ready = { scope: ASSISTANT_SCOPE, status: 'ready', operations: ASSISTANT_OPERATIONS };
const verified = { scope: ASSISTANT_SCOPE, status: 'verified', action: 'answer', text };
const invalid = code('leselang_request_invalid');
const task = (f, request, options) => createDiscussionHarness({ goal, allowReply: true, control: f.service.run, request, ...options });

test('discussion has one pure operation and a strictly bounded plain quote, independent of field and publisher ports', async () => {
  await exclude('engine/leselang-assistant.mjs',
    /^(?!engine\/(?:leselang-(?:model-port|values|version|harness|assistant-input)|canonical-json|plain-data|service-error)\.mjs$)/);
  await exclude('engine/leselang-assistant-session.mjs',
    /^(?!engine\/(?:leselang-(?:values|assistant-input|property-draft)|plain-data|service-error)\.mjs$)/);
  assert.deepEqual(ASSISTANT_OPERATIONS.map(op => op.name), ['studio.assistant.reply']);
  assert.deepEqual(captureAssistantCommand(check()), check());
  for (const bad of [{ ...inspect, source }, { ...inspect, target: {} }, { ...inspect, allowObservation: false },
    { ...inspect, step: 'check' }, { ...check(), source: '雪'.repeat(2731) }, { ...inspect, step: 'apply' },
    { ...inspect, allowReply: 'true' }, { ...inspect, get allowReply() { assert.fail(); } }]) {
    assert.throws(() => captureAssistantCommand(bad), invalid);
  }
  assert.throws(() => captureAssistantCommand({ ...inspect, allowReply: false }), code('leselang_reply_forbidden'));
  const quote = { goal: '   行き先は？', text: ' \n ' };
  assert.deepEqual(JSON.parse(assistantInput(goal, quote)), { goal, quote });
  for (const bad of [null, [], { text }, { ...quote, source }, { ...quote, grant: true },
    { ...quote, text: '\u0000' }, { ...quote, text: '雪'.repeat(1366) }, { ...quote, goal: '  ' },
    { ...quote, get text() { assert.fail(); } }]) assert.throws(() => assistantInput(goal, bad), invalid);
  assert.throws(() => assistantInput('雨'.repeat(683)), invalid);
  assert.throws(() => discussionVisit({ goal, control() {} }), code('leselang_reply_forbidden'));
  for (const extra of [{ target: {} }, { allowObservation: true }]) {
    assert.throws(() => createDiscussionHarness({ goal, allowReply: true, control() {}, request() {}, ...extra }), invalid);
  }
});

test('the host can deny a reply independently of drafts, including cancellation and malformed receipts', async t => {
  const f = await propertyFixture(t);
  await assert.rejects(f.service.run(inspect), code('leselang_reply_forbidden'));
  await assert.rejects(task(f, () => assert.fail()).run(), code('leselang_reply_forbidden'));
  await assert.rejects(f.service.run(inspect, { signal: AbortSignal.abort() }), code('leselang_cancelled'));
  for (const forged of [{ ...ready, operations: [...ASSISTANT_OPERATIONS, {}] }, { ...ready, target: f.target }]) {
    await assert.rejects(discussionVisit({ goal, allowReply: true, control: () => forged }).prepare({}), code('leselang_draft_unverified'));
  }
  for (const forged of [{ ...verified, action: 'review' }, { ...verified, text: ' ' }, { ...verified, apply: {} },
    { ...verified, scope: 'property-draft' }]) {
    await assert.rejects(discussionVisit({ goal, allowReply: true, control: () => forged }).check(source, {}), code('leselang_draft_unverified'));
  }
  assert.deepEqual(f.calls, []);
});

test('native discussion seals one reply, never calls a World service, and cannot yield an apply ID', native, async t => {
  let permitted = true;
  const f = await propertyFixture(t, { ports: { canReply: () => permitted, canPropose: () => false,
    queryWorld: assert.fail, executeWorldCommand: assert.fail } });
  assert.deepEqual(await f.service.run(inspect), ready);
  assert.deepEqual(await f.service.run(check()), verified);
  await assert.rejects(f.service.apply(verified), invalid);
  for (const expression of ['studio.world.summary()', 'studio.draft.observe()', 'studio.draft.replace(value: "10")',
    'studio.assistant.reply(text: 1)']) {
    await assert.rejects(f.service.run(check('fn main() = ' + expression)), code('leselang_execution_failed'));
  }
  for (const expression of ['"invented"', 'studio.assistant.reply(text: " ")', 'studio.assistant.reply(text: "' + 'a'.repeat(4097) + '")',
    'bind(x: studio.assistant.reply(text: "a"), body: "invented")',
    'bind(x: studio.assistant.reply(text: "a"), body: studio.assistant.reply(text: "b"))']) {
    await assert.rejects(f.service.run(check('fn main() = ' + expression)), code('leselang_draft_unverified'));
  }
  await assert.rejects(task(f, () => { permitted = false; return complete(source); }).run(), code('leselang_reply_forbidden'));
  assert.equal(await f.read(), f.original);
});

test('native discussion honors one pre-dispatch repair and never repairs an already attempted operation', native, async t => {
  const f = await propertyFixture(t, { ports: { canReply: () => true } });
  const bad = 'fn main() = studio.assistant.reply(text: 42)', cards = [];
  const quote = { goal: 'First', text: 'Harbor' };
  const reply = await task(f, card => { cards.push(card); return complete(cards.length === 1 ? bad : source); },
    { allowRepair: true, quote }).run();
  assert.deepEqual(reply, { phase: 'answer', text, source });
  assert.equal(cards.length, 2);
  assert.deepEqual(JSON.parse(cards[0].messages[1].content), { goal, quote });
  assert.equal(cards[1].messages[2].content, bad);
  assert.equal(JSON.parse(cards[1].messages[3].content).compileError.code, 'argument_type_mismatch');
  assert.doesNotMatch(JSON.stringify(cards), /sha256|worldId|field-1|traveler/);
  for (const [value, allowRepair, expected] of [[bad, false, 1], [bad, true, 2], ['fn main() = studio.assistant.reply(text: "")', true, 1]]) {
    let calls = 0;
    await assert.rejects(task(f, () => { calls++; return complete(value); }, { allowRepair }).run());
    assert.equal(calls, expected);
  }
});

test('assistant CLI cannot take a project, provider, field grant, second goal or an apply mode', async () => {
  const args = ['assistant', '--goal', goal, '--allow-reply'];
  for (const flags of [[], ['--card', '--root', '.'], ['--card', '--allow-observation'], ['--card', '--allow-draft'],
    ['--card', '--goal', 'two'], ['--card', '--provider', 'remote'], ['--apply'], ['--card', '--reply', 'reply.lese'],
    ['--reply', 'one', '--reply', 'two'], ['--card', '--quote', 'a', '--quote', 'b']]) await assert.rejects(runLeselang([...args, ...flags]));
  await assert.rejects(runLeselang([...args.slice(0, -1), '--card']), /Usage/);
  await assert.rejects(runLeselang([...args, '--card'], { requestModel: assert.fail }), /Usage/);
  await assert.rejects(runLeselang([...args, '--card'], { signal: AbortSignal.abort() }), code('leselang_cancelled'));
});

test('native CLI prints a usable card, verifies the reply and shares one explicit quote with either scope', native, async t => {
  const f = await propertyFixture(t), args = ['assistant', '--goal', goal, '--allow-reply'];
  const script = fileURLToPath(new URL('../leselang.mjs', import.meta.url));
  const cli = async argv => JSON.parse((await promisify(execFile)(process.execPath, [script, ...argv],
    { env: { ...process.env, VIENTO_LESELANG_WORKER: worker } })).stdout);
  const reply = path.join(f.root, 'response.lese'), pair = path.join(f.root, 'pair.json');
  const quote = { goal: 'One', text: 'Reply' };
  await fs.writeFile(reply, source);
  await fs.writeFile(pair, JSON.stringify(quote));
  const first = await cli([...args, '--card']);
  assert.deepEqual(Object.keys(first).sort(), ['card', 'status']);
  assert.deepEqual(JSON.parse(first.card.messages[1].content), { goal });
  const answer = await cli([...args, '--quote', pair, '--reply', reply]);
  assert.deepEqual(answer.result, { phase: 'answer', text, source });
  const selected = ['harness', '--allow-draft', '--root', f.root, '--object', f.target.objectId,
    '--property', f.target.propertyPath, '--goal', goal];
  for (const flags of [args, selected]) {
    const card = await cli([...flags, '--quote', pair, '--card']);
    assert.deepEqual(JSON.parse(card.card.messages[1].content), { goal, quote });
  }
  await fs.writeFile(pair, '{"goal":"One","text":"a","text":"b"}');
  await assert.rejects(runLeselang([...args, '--quote', pair, '--card']), /unambiguous/);
  assert.equal(await f.read(), f.original);
});
