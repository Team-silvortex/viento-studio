import '../adapters/node-studio-core.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createWorldQueryService } from '../adapters/node-world-projection.mjs';
import { createLeselangService } from '../lib/leselang-service.mjs';
import { createNodeLeselangRuntime } from '../lib/leselang-runtime.mjs';
import { createNodeOperationHost } from '../vendor/leselang/node/index.js';
import { behaviorFixture, fingerprint, sceneId, scriptId } from './helpers/world-behavior-create-fixture.mjs';
import { GODOT_ACTION_SCENE_RETRY_SCRIPT as retry } from '../../engine/godot-scene-retry-script.mjs';
import { GODOT_ACTION_SCENE_RESTART_SCRIPT as restart } from '../../engine/godot-scene-restart-script.mjs';
import { LESELANG_OPERATIONS, LESELANG_STATE_OPERATIONS, LESELANG_STATE_SCOPE as scope, captureLeselangRun } from '../../engine/leselang-control.mjs';
import { describeLeselangStateControl } from '../../engine/leselang-control-manifest.mjs';
import { setBehaviorStateValue, removeBehaviorStateValue, replaceBehaviorStateValues } from '../../engine/scene-behavior-state-values.mjs';

const worker = process.env.VIENTO_LESELANG_TEST_WORKER;
const native = { skip: typeof worker !== 'string' || !path.isAbsolute(worker)
  ? 'Set VIENTO_LESELANG_TEST_WORKER for real Rust VM state edit checks.' : false };
const parameters = '\uFEFF{\r\n  "action_name":"re\\u0073tart","other":-0, "state_values_json":"{\\u0022health\\u0022:1e2,\\"score\\":0}"\r\n}\n';
const wrongRevision = 'sha256:' + 'f'.repeat(64);
const diagnostic = code => error => error.errorCode === code || error.payload?.diagnostics?.some(item => item.code === code);
const setHealth = { key: 'health', value_type: 'number', value: '3' };

async function setup(t, script = restart, { grant, onRead, saved = false } = {}) {
  const f = await behaviorFixture(t);
  if (saved) await f.execute(f.input);
  const file = path.join(f.root, f.scriptPath);
  await fs.writeFile(file, script);
  const query = createWorldQueryService(f.root), view = await query({ command: 'world.inspect' });
  let reads = 0;
  const grants = [], writes = [];
  const service = createLeselangService({
    queryWorld: async input => {
      await onRead?.(++reads, file);
      return query(input);
    },
    executeWorldCommand: input => { writes.push(input); assert.fail('State editing cannot publish'); },
    canPropose: () => true,
    runtime: createNodeLeselangRuntime({ resolveTool: async () => ({ available: true, executable: worker, protocolVersion: 4 }),
      createHost: options => createNodeOperationHost({ ...options, grants: () => {
        const list = grant ?? options.grants(); grants.push(list); return list;
      } }) }),
  });
  t.after(() => service.dispose());
  function request(operation = 'set', args = setHealth) {
    const inputs = { source_object_id: scriptId, parameters, ...args }, keys = Object.keys(inputs);
    const source = 'fn main(' + keys.map(k => k + ': string').join(', ') + ') = studio.behavior.state_values.'
      + operation + '(' + keys.map(k => k + ': ' + k).join(', ') + ')';
    return { scope, expectedWorldId: view.worldId, expectedRevision: view.revision, source, arguments: inputs };
  }
  const run = async (...args) => {
    const out = await service.run(request(...args));
    assert.equal(out.status, 'verified'); assert.equal(out.scope, scope);
    assert.deepEqual(out.proposals, []); assert.equal(out.report.effects, 1);
    return out.report.result.value;
  };
  return { ...f, service, grants, writes, request, run, view };
}

test('behavior-state exposes four read-only operations and does not extend or weaken the global registry', () => {
  assert.equal(scope, 'behavior-state');
  assert.equal(LESELANG_OPERATIONS.length, 32);
  assert.deepEqual(LESELANG_STATE_OPERATIONS.map(op => [op.name, op.capability]),
    ['read', 'set', 'remove', 'replace'].map(name => ['studio.behavior.state_values.' + name, 'studio.world.read']));
  const catalog = describeLeselangStateControl();
  assert.deepEqual(catalog.operations.map(op => op.effect), ['read', 'pure', 'pure', 'pure']);
  assert.ok(catalog.operations.every(op => !op.available && op.unavailableReasons[0] === 'runtime_unavailable'));
  assert.equal(catalog.proposals.maxPerRun, 0);
});

for (const [label, script, saved] of [['restart before first save', restart, false], ['retry on a saved binding', '\uFEFF' + retry.replaceAll('\n','\r\n'), true]]) {
  test('real Rust VM preserves the form spellings for ' + label, native, async t => {
    const f = await setup(t, script, { saved });
    const before = await fingerprint(f.root), catalog = await f.service.catalog({ scope });
    assert.equal(catalog.scope, scope); assert.equal(catalog.canPropose, false);
    assert.deepEqual(catalog.operations, LESELANG_STATE_OPERATIONS);
    assert.ok(catalog.control.operations.every(op => op.available));
    assert.equal(await f.run('read', {}), '{"health":1e2,"score":0}');
    assert.equal(await f.run(), parameters.replace('1e2', '3'));
    assert.equal(await f.run('set', { ...setHealth, value: '100' }), parameters);
    const note = '旅程 · 🌄\nコンティニュー';
    assert.equal(await f.run('set', { key: 'scene.note', value_type: 'string', value: note }),
      setBehaviorStateValue(parameters, 'scene.note', 'string', note).content);
    assert.equal(await f.run('remove', { key: 'score' }), removeBehaviorStateValue(parameters, 'score').content);
    for (const values_json of ['{}','{"score":0,"health":3,"door_open":false}']) {
      assert.equal(await f.run('replace', { values_json }), replaceBehaviorStateValues(parameters, values_json).content);
    }
    assert.ok(f.grants.length && f.grants.every(g => g.length === 1 && g[0] === 'studio.world.read'));
    assert.deepEqual(f.writes, []); assert.deepEqual(await fingerprint(f.root), before);
  });
}

test('real VM rejects foreign and edited source, invalid values, oversized results, and proposal grants', native, async t => {
  const f = await setup(t), before = await fingerprint(f.root);
  for (const allowProposals of [true, false]) assert.throws(() => captureLeselangRun({ ...f.request(), allowProposals }));
  await assert.rejects(f.service.run({ ...f.request(), source: 'fn main() = studio.world.valid()', arguments: {} }), diagnostic('leselang_execution_failed'));
  await assert.rejects(f.run('read', { source_object_id: sceneId }), diagnostic('leselang_state_source_invalid'));
  const edited = await setup(t, retry + '\n# locally modified\n');
  await assert.rejects(edited.run(), diagnostic('leselang_state_source_invalid'));
  for (const args of [{ ...setHealth, key: 'bad key' }, { ...setHealth, value_type: 'boolean' },
    { ...setHealth, parameters: '{}' }, { ...setHealth, value: '1e15' }]) {
    await assert.rejects(f.run('set', args), diagnostic('scene_behavior_state_values_invalid'));
  }
  await assert.rejects(f.run('replace', { values_json: '{"x":0,"x":1}' }), diagnostic('scene_behavior_state_values_invalid'));
  await assert.rejects(f.run('set', { key: 'note', value_type: 'string', value: 'x'.repeat(4040) }), diagnostic('leselang_scalar_limit'));
  const denied = await setup(t, restart, { grant: [] });
  await assert.rejects(denied.run(), diagnostic('leselang_execution_failed'));
  assert.deepEqual([...f.writes, ...edited.writes, ...denied.writes], []);
  assert.deepEqual(await fingerprint(f.root), before);
});

test('real VM checks the saved World before and after execution and never returns a stale local result', native, async t => {
  const f = await setup(t);
  await assert.rejects(f.service.run({ ...f.request(), expectedRevision: wrongRevision }), diagnostic('leselang_world_changed'));
  const changed = await setup(t, restart, { onRead: async (count, file) => {
    if (count === 2) await fs.writeFile(file, retry);
  } });
  await assert.rejects(changed.run(), diagnostic('leselang_world_changed'));
  assert.equal(await fs.readFile(path.join(changed.root, changed.scriptPath), 'utf8'), retry);
  assert.deepEqual(changed.writes, []);
});

test('cancellation after a real callback suppresses the edit and releases its session', { ...native, timeout: 15000 }, async t => {
  const controller = new AbortController();
  const f = await setup(t, restart, { onRead: count => { if (count === 2) controller.abort(); } });
  const before = await fingerprint(f.root);
  await assert.rejects(f.service.run(f.request(), { signal: controller.signal }), diagnostic('leselang_cancelled'));
  assert.ok(f.grants.length);
  assert.equal(await f.run(), parameters.replace('1e2', '3'));
  assert.deepEqual(f.writes, []); assert.deepEqual(await fingerprint(f.root), before);
});

test('CLI exposes the same state scope and refuses stale revisions and proposals', native, async t => {
  const f = await setup(t), request = f.request(), file = path.join(f.root, 'state.lese');
  await fs.writeFile(file, request.source);
  const before = await fingerprint(f.root);
  const run = (...extra) => promisify(execFile)(process.execPath, [
    new URL('../leselang.mjs', import.meta.url).pathname, '--root', f.root, '--scope', scope, '--source', file,
    ...Object.entries(request.arguments).flatMap(([k, v]) => ['--arg', k + '=' + v]), ...extra,
  ], { env: { ...process.env, VIENTO_LESELANG_WORKER: worker } });
  const value = JSON.parse((await run('--expected-revision', f.view.revision)).stdout);
  assert.equal(value.scope, scope); assert.deepEqual(value.proposals, []);
  assert.equal(value.report.result.value, parameters.replace('1e2', '3'));
  await assert.rejects(run('--expected-revision', wrongRevision), /leselang_world_changed/);
  await assert.rejects(run('--allow-proposals'), /read-only/);
  assert.deepEqual(await fingerprint(f.root), before);
});
