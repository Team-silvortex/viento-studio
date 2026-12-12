import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { LESELANG_OPERATIONS, LESELANG_ACTION_OPERATIONS, LESELANG_ACTION_SCOPE,
  captureLeselangCatalog, captureLeselangRun } from '../../engine/leselang-control.mjs';
import { describeLeselangActionControl } from '../../engine/leselang-control-manifest.mjs';
import { createBuildReviewRequest, createObjectActions } from '../../engine/object-actions.mjs';
import { createLeselangService } from '../lib/leselang-service.mjs';
import { createNodeLeselangRuntime } from '../lib/leselang-runtime.mjs';
import { createNodeOperationHost } from '../vendor/leselang/node/index.js';

const worker = process.env.VIENTO_LESELANG_TEST_WORKER;
const native = { skip: !worker || !path.isAbsolute(worker) ? 'Requires VIENTO_LESELANG_TEST_WORKER for the native Rust VM.' : false };
const scope = 'object-actions', objectId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const worldId = 'world:' + 'a'.repeat(64), revision = 'sha256:' + 'b'.repeat(64), sourceRevision = 'sha256:' + 'c'.repeat(64);
const source = 'fn main(object: string) = studio.object.actions(object_id: object)';
const input = { scope, source, arguments: { object: objectId }, expectedWorldId: worldId, expectedRevision: revision };
const review = { ...input, source: 'fn main(object: string) = studio.object.build_review(object_id: object)' };
const receipt = (targetKind = 'scene2d', build = 'missing') =>
  createObjectActions({ worldId, revision, objectId, sourceRevision, targetKind }, { share: true, archive: true, build });
const diagnostic = code => error => error.errorCode === code || error.payload?.diagnostics?.some(item => item.code === code);

function fixture(t, { lookup = () => receipt(), grants } = {}) {
  const reads = [], granted = [], writes = [];
  const view = { worldId, revision, objects: [{ id: objectId, documentRefs: [{ sourceRevision }] }] };
  const service = createLeselangService({
    queryWorld: query => { reads.push(query); return query.command === 'world.inspect' ? view : lookup(view); },
    canPropose: () => assert.fail('Discovery should never consult proposal policy.'),
    executeWorldCommand: command => writes.push(command),
    runtime: createNodeLeselangRuntime({ resolveTool: async () => ({ available: true, executable: worker, protocolVersion: 4 }),
      createHost: options => createNodeOperationHost({ ...options, grants: () => {
        const capabilities = options.grants(); granted.push(capabilities); return grants ?? capabilities;
      } }) }),
  });
  t.after(() => { service.dispose(); assert.deepEqual(writes, []); });
  return { service, reads, granted, view };
}

test('object-actions keeps the full World registry unchanged and only admits a pinned, read-only request', () => {
  assert.equal(createHash('sha256').update(JSON.stringify(LESELANG_OPERATIONS)).digest('hex'),
    '185428928c227cb706e2bb42ec762b8fb5ad51da827af6ef60ee17b4d7dcaba5');
  assert.equal(LESELANG_ACTION_SCOPE, scope);
  const names = ['studio.object.actions', 'studio.object.build_review'];
  assert.deepEqual(LESELANG_ACTION_OPERATIONS, names.map(name => ({
    name, parameters: { object_id: 'string' }, result: 'string', capability: 'studio.world.read' })));
  assert.deepEqual(captureLeselangCatalog({ scope }), { scope });
  assert.deepEqual(describeLeselangActionControl().operations, names.map(name => ({
    name, effect: 'read', available: false, unavailableReasons: ['runtime_unavailable'] })));
  const checked = captureLeselangRun(input);
  assert.equal(checked.scope, scope); assert.ok(Object.isFrozen(checked.arguments));
  for (const patch of [{ expectedJobId: null }, { expectedRevision: 'latest' }, { expectedWorldId: '' },
    { allowProposals: false }, { allowProposals: true }, { command: 'build.run' }, { tool: '/tmp/tool' }, { scope: 'host-task' }]) {
    assert.throws(() => captureLeselangRun({ ...input, ...patch }), { errorCode: 'leselang_request_invalid' });
  }
  let invoked = false;
  const raw = { ...input, get scope() { invoked = true; return scope; } };
  assert.throws(() => captureLeselangRun(raw)); assert.equal(invoked, false);
});

test('object-actions catalog and real Rust VM expose only the selected receipt with no proposals', native, async t => {
  for (const value of [receipt('document'), receipt(), receipt('project', 'unchecked')]) {
    const { service, reads, granted } = fixture(t, { lookup: () => value });
    const catalog = await service.catalog({ scope });
    assert.equal(catalog.scope, scope); assert.equal(catalog.canPropose, false);
    assert.deepEqual(catalog.operations, LESELANG_ACTION_OPERATIONS);
    assert.deepEqual(catalog.control, describeLeselangActionControl({ runtimeAvailable: true }));
    assert.deepEqual(catalog.world, { id: worldId, revision });
    const result = await service.run(input);
    assert.equal(result.status, 'verified'); assert.equal(result.scope, scope);
    assert.equal(result.report.effects, 1); assert.deepEqual(result.proposals, []);
    assert.deepEqual(JSON.parse(result.report.result.value), value);
    assert.deepEqual(reads, [{ command: 'world.inspect' }, { command: 'world.inspect' },
      { command: 'object.actions', objectId, expectedRevision: revision }, { command: 'world.inspect' }]);
    assert.ok(granted.length); for (const capabilities of granted) assert.deepEqual(capabilities, ['studio.world.read']);
  }
});

test('native build review returns the inspector plan request without starting a job or proposing a write', native, async t => {
  for (const value of [receipt('scene2d', 'missing'), receipt('project', 'unchecked')]) {
    const { service, reads, granted } = fixture(t, { lookup: () => value });
    const result = await service.run(review);
    assert.equal(result.status, 'verified'); assert.equal(result.scope, scope);
    assert.equal(result.report.effects, 1); assert.deepEqual(result.proposals, []);
    const request = JSON.parse(result.report.result.value);
    assert.deepEqual(request, { action: 'plan', targetId: objectId, selection: { worldId, revision, objectId, sourceRevision } });
    assert.deepEqual(request, createBuildReviewRequest(value));
    assert.deepEqual(reads, [{ command: 'world.inspect' }, { command: 'object.actions', objectId, expectedRevision: revision },
      { command: 'world.inspect' }]);
    assert.ok(granted.length); for (const capabilities of granted) assert.deepEqual(capabilities, ['studio.world.read']);
  }
});

test('native review rejects non-targets, blocked planning, altered identities, stale revisions and absent read grants', native, async t => {
  for (const value of [receipt('document'), receipt('scene2d', 'disabled'), receipt('project', 'local-only')]) {
    const { service } = fixture(t, { lookup: () => value });
    await assert.rejects(service.run(review), diagnostic('leselang_build_review_unavailable'));
  }
  const altered = fixture(t, { lookup: () => ({ ...receipt(), sourceRevision: revision }) });
  await assert.rejects(altered.service.run(review), diagnostic('leselang_object_actions_invalid'));
  const stale = fixture(t, { lookup(view) { view.revision = sourceRevision; return receipt(); } });
  await assert.rejects(stale.service.run({ ...review, expectedRevision: sourceRevision }), diagnostic('leselang_world_changed'));
  await assert.rejects(stale.service.run(review), diagnostic('leselang_world_changed'));
  const denied = fixture(t, { grants: [] });
  await assert.rejects(denied.service.run(review), diagnostic('leselang_execution_failed'));
  assert.deepEqual(denied.reads, [{ command: 'world.inspect' }]);
});

test('real Rust VM rejects unavailable sources, other scopes and missing grants before discovery', native, async t => {
  const denied = fixture(t, { grants: [] });
  await assert.rejects(denied.service.run(input), diagnostic('leselang_execution_failed'));
  const f = fixture(t);
  await assert.rejects(f.service.run({ ...input, source: 'fn main() = studio.world.valid()', arguments: {} }),
    diagnostic('leselang_execution_failed'));
  await assert.rejects(f.service.run({ ...input, arguments: { object: 'missing' } }), diagnostic('leselang_object_missing'));
  f.view.objects[0].documentRefs[0].sourceRevision = null;
  await assert.rejects(f.service.run(input), diagnostic('leselang_source_unavailable'));
  assert.ok([...denied.reads, ...f.reads].every(row => row.command === 'world.inspect'));
});

test('real Rust VM refuses mismatched identities and invalid action rows without exposing host details', native, async t => {
  let invoked = false;
  for (const mutate of [
    value => { value.worldId = 'world:other'; }, value => { value.revision = sourceRevision; },
    value => { value.objectId = 'other'; }, value => { value.sourceRevision = revision; },
    value => { value.authoring.reverse(); }, value => { value.authoring[0].command = 'build.run'; },
    value => { value.authoring[0].reason = 'unknown'; }, value => { value.authoring[0].run = true; },
    value => { value.actions.at(-1).status = 'available'; }, value => { value.tool = '/private/host'; },
    value => Object.defineProperty(value.actions[0], 'id', { get() { invoked = true; return 'document.html'; } }),
  ]) {
    const raw = structuredClone(receipt()); mutate(raw);
    const { service } = fixture(t, { lookup: () => raw });
    await assert.rejects(service.run(input), diagnostic('leselang_object_actions_invalid'));
  }
  assert.equal(invoked, false);
});

test('saved World identity is checked before execution and after the real Rust VM returns', native, async t => {
  const f = fixture(t, { lookup(view) { view.revision = sourceRevision; return receipt(); } });
  await assert.rejects(f.service.run({ ...input, expectedRevision: sourceRevision }), diagnostic('leselang_world_changed'));
  assert.deepEqual(f.reads, [{ command: 'world.inspect' }]);
  await assert.rejects(f.service.run(input), diagnostic('leselang_world_changed'));
  assert.equal(f.reads.at(-1).command, 'world.inspect');
});

for (const request of [input, review]) test('cancelling a pending Rust VM ' + (request === input ? 'action read' : 'review')
  + ' discards its late receipt', { ...native, timeout: 15000 }, async t => {
  const gate = () => { let resolve; return { promise: new Promise(done => { resolve = done; }), resolve }; };
  const entered = gate(), release = gate(), controller = new AbortController();
  const f = fixture(t, { lookup() { entered.resolve(); return release.promise; } });
  t.after(() => release.resolve(receipt()));
  const rejected = assert.rejects(f.service.run(request, { signal: controller.signal }), diagnostic('leselang_cancelled'));
  await entered.promise; controller.abort(); await rejected;
  release.resolve(receipt());
  assert.deepEqual(f.reads.map(row => row.command), ['world.inspect', 'object.actions']);
});

test('native Lese CLI returns exactly the ordinary saved scene directory and rejects stale or write options', native, async t => {
  const { createWorldQueryService } = await import('../adapters/node-world-projection.mjs');
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-objects-lese-')), root = path.join(base, 'workspace');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  await fs.cp(new URL('../../examples/scene2d/', import.meta.url), root, { recursive: true });
  const scenePath = path.join(root, 'documents/scenes/demo.json'), before = await fs.readFile(scenePath);
  const program = path.join(base, 'read.lese'); await fs.writeFile(program, source);
  const run = async (...args) => {
    const { stdout } = await promisify(execFile)(process.execPath, [fileURLToPath(new URL('../leselang.mjs', import.meta.url)),
      '--scope', scope, '--root', root, ...args], { env: { ...process.env, VIENTO_LESELANG_WORKER: worker } });
    return JSON.parse(stdout);
  };
  const expected = await createWorldQueryService(root)({ command: 'object.actions', objectId });
  assert.equal(expected.authoring.length, 7);
  assert.ok(expected.authoring.every(row => row.reason === null));
  assert.equal(expected.targetKind, 'scene2d');
  const catalog = await run('--catalog');
  assert.deepEqual(catalog.operations, LESELANG_ACTION_OPERATIONS); assert.equal(catalog.world.revision, expected.revision);
  const args = ['--source', program, '--arg', 'object=' + objectId];
  const result = await run(...args, '--expected-revision', expected.revision);
  assert.equal(result.status, 'verified'); assert.deepEqual(JSON.parse(result.report.result.value), expected);
  assert.deepEqual(result.proposals, []);
  await assert.rejects(run(...args, '--expected-revision', revision), error => JSON.parse(error.stderr).errorCode === 'leselang_world_changed');
  await assert.rejects(run(...args, '--allow-proposals'), error => JSON.parse(error.stderr).error.includes('read-only'));
  await fs.writeFile(program, review.source);
  if (expected.actions.some(row => row.id === 'build.plan' && row.status === 'available')) {
    const plan = await run(...args, '--expected-revision', expected.revision);
    assert.equal(plan.status, 'verified');
    assert.deepEqual(JSON.parse(plan.report.result.value), createBuildReviewRequest(expected));
    assert.deepEqual(plan.proposals, []);
  } else {
    await assert.rejects(run(...args), error => JSON.parse(error.stderr).diagnostics?.some(
      item => item.code === 'leselang_build_review_unavailable'));
  }
  assert.deepEqual(await fs.readFile(scenePath), before);
});
