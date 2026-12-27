import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { runLeselang } from '../leselang.mjs';
import { propertyFixture, worker, native, observe, replace, complete, code } from './helpers/leselang-property-fixture.mjs';

const command = fileURLToPath(new URL('../leselang.mjs', import.meta.url));
const shell = async (...args) => JSON.parse((await promisify(execFile)(process.execPath, [command, ...args],
  { env: { ...process.env, VIENTO_LESELANG_WORKER: worker } })).stdout);
const selection = f => ['harness', '--root', f.root, '--object', f.target.objectId,
  '--property', f.target.propertyPath, '--goal', f.task.goal, '--allow-draft'];
const pinned = f => [...selection(f), '--expected-revision', f.target.baseRevision];

test('the harness CLI separates explicit selection, replay, embedding and ordinary control', async t => {
  const f = await propertyFixture(t);
  for (const args of [
    [], ['--reply', 'file.lese'], ['--card', '--reply', 'file.lese'], ['--card', '--card'], ['--card', '--root', f.root],
    ['--card', '--apply'], ['--card', '--provider', 'remote'], ['--allow-proposals'], ['--card', '--scope', 'world'],
    ['--card', '--arg', 'target=other'], ['--card', '--source', 'source.lese'],
  ]) await assert.rejects(runLeselang([...selection(f), ...args]));
  await assert.rejects(runLeselang([...pinned(f), '--reply', 'one', '--reply', 'two']), /Usage/);
  await assert.rejects(runLeselang([...selection(f).slice(0, -1), '--card']), /Usage/);
  await assert.rejects(runLeselang([...selection(f), '--card'], { requestModel: () => {} }), /Usage/);
  await assert.rejects(runLeselang([...selection(f), '--card'], { signal: AbortSignal.abort() }), code('leselang_cancelled'));
  const requests = [];
  await f.edit();
  await assert.rejects(runLeselang(pinned(f), { requestModel: card => requests.push(card) }), code('leselang_world_changed'));
  assert.deepEqual(requests, []);
});

test('native CLI prints a scoped card, replays the two turns without publishing and rejects a stale replay', native, async t => {
  const f = await propertyFixture(t);
  const card = await shell(...selection(f), '--allow-observation', '--card');
  assert.equal(card.status, 'ready');
  assert.deepEqual(card.target, f.target);
  assert.doesNotMatch(JSON.stringify(card.card), /生命|field-1|100|sha256|traveler/);
  assert.match(card.card.messages[0].content, /studio\.draft\.observe/);
  const first = path.join(f.root, 'first.lese'), second = path.join(f.root, 'second.lese');
  await fs.writeFile(first, observe);
  await fs.writeFile(second, replace);
  const argv = [...pinned(f), '--allow-observation', '--reply', first, '--reply', second];
  const review = await shell(...argv);
  assert.equal(review.status, 'verified');
  assert.equal(review.result.phase, 'review');
  assert.equal(review.result.value, '125');
  assert.ok(!JSON.stringify(review).includes('applyRequest'));
  assert.equal(await f.read(), f.original);
  await assert.rejects(shell(...pinned(f), '--allow-observation', '--reply', second, '--reply', first), /before all/);
  await assert.rejects(shell(...pinned(f), '--allow-observation', '--reply', first), /leselang_model_reply_invalid/);
  await f.edit();
  await assert.rejects(shell(...argv), /leselang_world_changed/);
  assert.match(await f.read(), /生命：109/);
});

test('native embedded CLI accepts an injected provider only through the trusted function argument', native, async t => {
  const f = await propertyFixture(t);
  const old = process.env.VIENTO_LESELANG_WORKER;
  process.env.VIENTO_LESELANG_WORKER = worker;
  t.after(() => { if (old === undefined) delete process.env.VIENTO_LESELANG_WORKER; else process.env.VIENTO_LESELANG_WORKER = old; });
  const requests = [];
  const reply = await runLeselang(pinned(f), { requestModel: (card, ports) => {
    requests.push({ card, names: Object.keys(ports).sort() });
    return complete(replace);
  } });
  assert.equal(requests.length, 1);
  assert.deepEqual(requests[0].names, ['onProgress', 'signal']);
  assert.doesNotMatch(JSON.stringify(requests), /field-1|sha256|生命|100/);
  assert.equal(reply.result.value, '125');
  assert.equal(await f.read(), f.original);
});
