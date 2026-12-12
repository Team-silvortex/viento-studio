// Real native-VM controls share the first-behavior scalar domain. These are
// parameter-fragment transforms, never author publication or runtime execution.
import '../adapters/node-studio-core.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { LESELANG_OPERATIONS, LESELANG_TASK_OPERATIONS } from '../../engine/leselang-control.mjs';
import { describeLeselangControl } from '../../engine/leselang-control-manifest.mjs';
import { proposeSceneBehaviorCreateScalarSet, proposeSceneBehaviorCreateScalarRemove } from '../../engine/scene-behavior-create-scalar-parameters.mjs';
import { createLeselangService } from '../lib/leselang-service.mjs';
import { createNodeLeselangRuntime } from '../lib/leselang-runtime.mjs';
import { createNodeOperationHost } from '../vendor/leselang/node/index.js';
import { createWorldQueryService } from '../adapters/node-world-projection.mjs';
import { createSceneBehaviorCreationService } from '../lib/scene-behavior-creation-service.mjs';
import { behaviorFixture, fingerprint, sceneId } from './helpers/world-behavior-create-fixture.mjs';

const worker = process.env.VIENTO_LESELANG_TEST_WORKER;
const available = typeof worker === 'string' && path.isAbsolute(worker)
  && await fs.access(worker, fs.constants.X_OK).then(() => true, () => false);
const native = { skip: !available ? 'Set VIENTO_LESELANG_TEST_WORKER for the actual Rust compiler and VM.' : false };
const setName = 'studio.behavior.creation.parameters.set', removeName = 'studio.behavior.creation.parameters.remove';
const hash = value => createHash('sha256').update(value).digest('hex');
const changedRevision = `sha256:${'e'.repeat(64)}`;
const diagnostic = code => error => error.errorCode === code || error.payload?.diagnostics?.some(row => row.code === code);
const invalid = diagnostic('scene_behavior_create_scalar_parameters_invalid');
const decode = value => JSON.parse(value.replace(/^\uFEFF/, ''));
const fragment = () => '\uFEFF{\r\n "text":"\\u754c", "rate":1e2, "zero":-0, "ready":false, "items_json":"[]"\r\n}\r\n';
const setSource = 'fn main(scene_object_id: string, parameters: string, parameter: string, value_type: string, value: string) = '
  + setName + '(scene_object_id: scene_object_id, parameters: parameters, parameter: parameter, value_type: value_type, value: value)';
const removeSource = 'fn main(scene_object_id: string, parameters: string, parameter: string) = '
  + removeName + '(scene_object_id: scene_object_id, parameters: parameters, parameter: parameter)';
const gate = () => { let resolve; return { promise: new Promise(done => { resolve = done; }), resolve }; };
async function fixture(t, options = {}) {
  const f = await behaviorFixture(t);
  if (options.existingBehavior) await f.execute(f.input);
  const query = createWorldQueryService(f.root), creation = createSceneBehaviorCreationService(f.root);
  const view = await query({ command: 'world.inspect' }), reads = { world: 0, creation: 0 }, commands = [], grants = [];
  const service = createLeselangService({
    queryWorld: async payload => { const value = await query(payload); reads.world++; return options.query ? options.query(value, reads.world) : value; },
    executeWorldCommand: command => { commands.push(command); assert.fail('Pure scalar parameters cannot dispatch an author command.'); },
    inspectBehaviorCreation: options.noCreation ? undefined : async payload => {
      reads.creation++; const raw = await creation.inspect(payload);
      return options.creation ? options.creation(structuredClone(raw)) : raw;
    },
    canPropose: () => false,
    runtime: createNodeLeselangRuntime({ resolveTool: async () => ({ available: true, executable: worker, protocolVersion: 4 }),
      createHost: options_ => createNodeOperationHost({ ...options_, grants: () => {
        const list = typeof options.grants === 'function' ? options.grants(options_) : options.grants ?? options_.grants();
        grants.push([...list]); return list;
      } }) }),
  });
  t.after(() => service.dispose());
  const request = (content = fragment(), name = 'text', type = 'string', value = '新規 😀') => ({
    source: setSource, arguments: { scene_object_id: sceneId, parameters: content, parameter: name, value_type: type, value },
    expectedWorldId: view.worldId, expectedRevision: view.revision, allowProposals: false,
  });
  const removeRequest = (content = fragment(), name = 'text') => ({ ...request(), source: removeSource,
    arguments: { scene_object_id: sceneId, parameters: content, parameter: name } });
  async function run(input) { const result = await service.run(input); assert.equal(result.status, 'verified');
    assert.deepEqual(result.proposals, []); assert.equal(result.report.profile, 'lese.operations'); return result.report.result.value; }
  return { ...f, service, view, reads, commands, grants, request, removeRequest, run,
    set: (...args) => run(request(...args)), remove: (...args) => run(removeRequest(...args)) };
}

test('two scalar pure operations append to all 27 signatures and preserve task grants and both publishers', () => {
  assert.equal(LESELANG_OPERATIONS.length, 32);
  assert.equal(hash(JSON.stringify(LESELANG_OPERATIONS.slice(0, 27))), '6e4435e1ad509406fa301b88b2e5ab473ddb03eb75971582c535df8c72fd3ffc');
  assert.equal(hash(JSON.stringify(LESELANG_TASK_OPERATIONS.slice(0, 3))), 'f287f90fc8b14aa224630a2a8d99bdf22da4b2667da7cdc42a19b8ed42f3c0db');
  assert.deepEqual(LESELANG_OPERATIONS.slice(27, 29), [
    { name: setName, parameters: { scene_object_id: 'string', parameters: 'string', parameter: 'string', value_type: 'string', value: 'string' }, result: 'string', capability: 'studio.world.read' },
    { name: removeName, parameters: { scene_object_id: 'string', parameters: 'string', parameter: 'string' }, result: 'string', capability: 'studio.world.read' },
  ]);
  const ready = describeLeselangControl({ runtimeAvailable: true, behaviorCreationAvailable: true });
  assert.deepEqual(ready.operations.slice(27, 29), [setName, removeName].map(name => ({ name, effect: 'pure', available: true, unavailableReasons: [] })));
  assert.deepEqual(ready.operations.filter(row => row.command).map(row => row.command), ['property.set', 'behavior.create', 'physics2d.create']);
  assert.deepEqual(['read', 'pure', 'propose'].map(effect => ready.operations.filter(row => row.effect === effect).length), [23, 6, 3]);
  const unavailable = describeLeselangControl({ runtimeAvailable: true, canPropose: true });
  for (const row of unavailable.operations.slice(27, 29)) assert.deepEqual(row.unavailableReasons, ['behavior_creation_unavailable']);
});

test('real Rust VM adds and updates text, booleans and numbers through the exact shared scalar domain without writing', native, async t => {
  const f = await fixture(t), before = await fingerprint(f.root); let content = fragment();
  for (const [name, type, value] of [['text', 'string', '文字 "引用"\r\n😀'], ['ready', 'boolean', 'true'], ['new_text', 'string', ''],
    ['rate', 'number', '-0'], ['score', 'number', '1e-3'], ['ready', 'string', 'false']]) {
    const next = await f.set(content, name, type, value);
    assert.equal(next, proposeSceneBehaviorCreateScalarSet({ content, name, type, value }).content); content = next;
  }
  assert.equal(decode(content).text, '文字 "引用"\r\n😀'); assert.equal(decode(content).ready, 'false');
  assert.equal(decode(content).new_text, ''); assert.ok(Object.is(decode(content).rate, -0));
  assert.ok(content.includes('"rate":-0')); assert.ok(content.includes('1e-3'));
  assert.ok(content.startsWith('\uFEFF{\r\n')); assert.ok(content.endsWith('\r\n}\r\n'));
  assert.ok(content.includes('"zero":-0')); assert.ok(content.includes('"items_json":"[]"'));
  assert.ok(f.grants.length); assert.ok(f.grants.every(list => list.length === 1 && list[0] === 'studio.world.read'));
  assert.deepEqual(f.commands, []); assert.deepEqual(await fingerprint(f.root), before);
});

test('real Rust VM semantic no-ops preserve escaped strings, exponent and negative-zero source spelling', native, async t => {
  const f = await fixture(t), before = await fingerprint(f.root), content = fragment();
  for (const [name, type, value] of [['text', 'string', '界'], ['rate', 'number', '100.0'], ['zero', 'number', '0'], ['ready', 'boolean', 'false']]) {
    assert.equal(await f.set(content, name, type, value), content);
  }
  assert.equal(await f.remove(content, 'absent'), content);
  assert.deepEqual(f.commands, []); assert.deepEqual(await fingerprint(f.root), before);
});

test('real Rust VM removes first, middle, last and sole parameters while preserving siblings and exterior bytes', native, async t => {
  const f = await fixture(t), before = await fingerprint(f.root);
  for (const name of ['text', 'rate', 'items_json']) {
    const content = fragment(), next = await f.remove(content, name);
    assert.equal(next, proposeSceneBehaviorCreateScalarRemove({ content, name }).content);
    assert.equal(Object.hasOwn(decode(next), name), false);
    for (const [key, value] of Object.entries(decode(content))) if (key !== name) assert.deepEqual(decode(next)[key], value);
    assert.ok(next.startsWith('\uFEFF{\r\n')); assert.ok(next.endsWith('\r\n}\r\n'));
  }
  const sole = '\uFEFF{\r\n "only" : 1e2 \r\n}\r\n';
  assert.deepEqual(decode(await f.remove(sole, 'only')), {});
  assert.deepEqual(f.commands, []); assert.deepEqual(await fingerprint(f.root), before);
});

test('real Rust VM accepts complete finite numeric tokens and rejects unsafe or malformed typed values', native, async t => {
  const f = await fixture(t), before = await fingerprint(f.root);
  for (const value of ['0', '-0', '1.25', '-2.5e-3', '9007199254740991']) {
    const next = await f.set('{}', 'number', 'number', value);
    assert.ok(next.includes(value)); assert.equal(decode(next).number, Number(value));
  }
  for (const value of ['NaN', 'Infinity', '01', '1.', '1e309', '9007199254740992', '1e20', ' 1', '1\n', '1 trailing']) {
    await assert.rejects(f.set('{}', 'number', 'number', value), invalid);
  }
  for (const value of ['TRUE', '0', ' false ']) await assert.rejects(f.set('{}', 'ready', 'boolean', value), invalid);
  await assert.rejects(f.set('{}', 'ready', 'json', 'true'), invalid);
  assert.deepEqual(f.commands, []); assert.deepEqual(await fingerprint(f.root), before);
});

test('real Rust VM rejects malformed fragments, decoded duplicate keys, invalid names and nested values without publication', native, async t => {
  const f = await fixture(t), before = await fingerprint(f.root);
  for (const content of ['null', '[]', '{bad}', '{"x":1,"x":2}', '{"x":1,"\\u0078":2}', '{"x":null}',
    '{"x":[]}', '{"x":{"nested":true}}', '{"x":9007199254740992}', '{"x":"\\ud800"}']) {
    await assert.rejects(f.set(content, 'value', 'string', 'safe'), invalid);
    await assert.rejects(f.remove(content, 'x'), invalid);
  }
  for (const name of ['', 'constructor', '__proto__', 'not a name']) await assert.rejects(f.set('{}', name, 'string', 'safe'), invalid);
  assert.deepEqual(f.commands, []); assert.deepEqual(await fingerprint(f.root), before);
});

test('real Rust VM enforces 32 names while allowing existing replacement and removal before adding another', native, async t => {
  const f = await fixture(t), before = await fingerprint(f.root), content = JSON.stringify(Object.fromEntries(Array.from({ length: 32 }, (_, i) => ['k' + i, i])));
  assert.equal(Object.keys(decode(await f.set(content, 'k0', 'number', '5'))).length, 32);
  await assert.rejects(f.set(content, 'extra', 'boolean', 'true'), invalid);
  const removed = await f.remove(content, 'k0'), next = await f.set(removed, 'extra', 'boolean', 'false');
  assert.equal(Object.keys(decode(next)).length, 32); assert.equal(decode(next).extra, false);
  assert.deepEqual(f.commands, []); assert.deepEqual(await fingerprint(f.root), before);
});

test('real Rust VM uses read authority and creation readiness independently of proposal, references and animation ports', native, async t => {
  const denied = await fixture(t, { grants: [] }), beforeDenied = await fingerprint(denied.root);
  await assert.rejects(denied.set(), diagnostic('leselang_execution_failed')); assert.equal(denied.reads.creation, 0);
  assert.deepEqual(denied.commands, []); assert.deepEqual(await fingerprint(denied.root), beforeDenied);
  const missing = await fixture(t, { noCreation: true }), beforeMissing = await fingerprint(missing.root);
  for (const input of [missing.request(), missing.removeRequest()]) await assert.rejects(missing.service.run(input), diagnostic('leselang_domain_unavailable'));
  assert.deepEqual(missing.commands, []); assert.deepEqual(await fingerprint(missing.root), beforeMissing);
  const existing = await fixture(t, { existingBehavior: true }), beforeExisting = await fingerprint(existing.root);
  await assert.rejects(existing.set(), diagnostic('world_behavior_invalid'));
  assert.deepEqual(existing.commands, []); assert.deepEqual(await fingerprint(existing.root), beforeExisting);
});

test('real Rust VM rejects entry/final World changes and forged saved-scene provenance', native, async t => {
  const entry = await fixture(t), stale = entry.request(); stale.expectedRevision = changedRevision;
  await assert.rejects(entry.service.run(stale), diagnostic('leselang_world_changed')); assert.equal(entry.reads.creation, 0);
  const final = await fixture(t, { query: (value, count) => count === 2 ? { ...value, revision: changedRevision } : value });
  await assert.rejects(final.set(), diagnostic('leselang_world_changed')); assert.equal(final.reads.creation, 1);
  for (const mutate of [raw => { raw.baseRevision = changedRevision; }, raw => { raw.scene.sourceRevision = changedRevision; }, raw => { raw.scene.objectRevision = changedRevision; }]) {
    const forged = await fixture(t, { creation: raw => { mutate(raw); return raw; } }), before = await fingerprint(forged.root);
    await assert.rejects(forged.set(), diagnostic('leselang_world_changed'));
    assert.deepEqual(forged.commands, []); assert.deepEqual(await fingerprint(forged.root), before);
  }
  assert.deepEqual(entry.commands, []); assert.deepEqual(final.commands, []);
});

test('real Rust VM coalesces creation reads only in one run and still rechecks saved World on completion', native, async t => {
  const f = await fixture(t), input = f.request();
  input.source = setSource.replace('= ' + setName, '= bind(first: studio.behavior.creation.summary(scene_object_id: scene_object_id), body: ' + setName) + ')';
  const result = await f.service.run(input); assert.equal(result.status, 'verified'); assert.equal(result.report.effects, 2);
  assert.equal(f.reads.creation, 1); assert.equal(f.reads.world, 2);
  await f.set(); assert.equal(f.reads.creation, 2); assert.equal(f.reads.world, 4); assert.deepEqual(f.commands, []);
});

test('real Rust VM cancellation retires a held creation read and revoked read grants cannot return edited parameters', { ...native, timeout: 15000 }, async t => {
  const entered = gate(), release = gate(); let hold = true; t.after(() => release.resolve());
  const f = await fixture(t, { creation: async raw => { if (hold) { entered.resolve(); await release.promise; } return raw; } });
  const before = await fingerprint(f.root), controller = new AbortController();
  const pending = f.service.run(f.request(), { signal: controller.signal }), rejected = assert.rejects(pending, diagnostic('leselang_cancelled'));
  await entered.promise; controller.abort(); await rejected; const reads = f.reads.world; release.resolve(); hold = false; await delay(20);
  assert.equal(f.reads.world, reads); assert.deepEqual(f.commands, []); assert.deepEqual(await fingerprint(f.root), before);
  assert.equal(typeof await f.set(), 'string');
  let revoked = false;
  const other = await fixture(t, { creation: raw => { revoked = true; return raw; }, grants: host => revoked ? [] : host.grants() });
  await assert.rejects(other.set(), diagnostic('leselang_execution_failed')); assert.deepEqual(other.commands, []);
});

test('real Rust VM accepts exact complete scalar bounds and rejects outer overflow without truncating or poisoning the next run', native, async t => {
  const f = await fixture(t), before = await fingerprint(f.root), content = JSON.stringify({ pad: 'x'.repeat(4086) });
  assert.equal(Buffer.byteLength(content), 4096); assert.equal(await f.remove(content, 'absent'), content);
  await assert.rejects(f.set(content, 'extra', 'number', '0'), diagnostic('leselang_scalar_limit'));
  await assert.rejects(f.set('{}', 'text', 'string', 'x'.repeat(4097)), diagnostic('leselang_request_invalid'));
  assert.equal(decode(await f.set('{}', 'ready', 'boolean', 'false')).ready, false);
  assert.deepEqual(f.commands, []); assert.deepEqual(await fingerprint(f.root), before);
});

test('real Rust CLI uses the same scalar pure operation without requesting proposal authority', native, async t => {
  const f = await fixture(t), input = f.request('{}', 'note', 'string', '英語・日本語・中文 😀');
  const file = path.join(f.root, 'scalar-parameters.lese'); await fs.writeFile(file, input.source);
  const before = await fingerprint(f.root), args = [new URL('../leselang.mjs', import.meta.url).pathname, '--root', f.root, '--source', file];
  for (const [name, value] of Object.entries(input.arguments)) args.push('--arg', name + '=' + value);
  const { stdout } = await promisify(execFile)(process.execPath, args, { env: { ...process.env, VIENTO_LESELANG_WORKER: worker } });
  const result = JSON.parse(stdout); assert.equal(result.status, 'verified'); assert.deepEqual(result.proposals, []);
  assert.equal(decode(result.report.result.value).note, input.arguments.value); assert.deepEqual(await fingerprint(f.root), before);
});
