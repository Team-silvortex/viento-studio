import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { LESELANG_OPERATIONS, LESELANG_TASK_OPERATIONS } from '../../engine/leselang-control.mjs';
import { describeLeselangControl } from '../../engine/leselang-control-manifest.mjs';
import { projectCapabilityPlan } from '../../engine/project-capabilities.mjs';
import { createLeselangService } from '../lib/leselang-service.mjs';
import { createNodeLeselangRuntime } from '../lib/leselang-runtime.mjs';
import { createNodeOperationHost } from '../vendor/leselang/node/index.js';

const worker = process.env.VIENTO_LESELANG_TEST_WORKER;
const available = typeof worker === 'string' && path.isAbsolute(worker)
  && await fs.access(worker, fs.constants.X_OK).then(() => true, () => false);
const native = { skip: !available ? 'Requires VIENTO_LESELANG_TEST_WORKER for the actual Rust compiler/VM.' : false };
const hash = value => createHash('sha256').update(value).digest('hex');
const revision = letter => `sha256:${letter.repeat(64)}`;
const projectId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const view = () => ({ worldId: 'world:project-capabilities', revision: revision('a'), world: { projectId }, objects: [], diagnostics: [] });
const profile = (required = [], optional = []) => ({ format: 'viento-studio-profile', schemaVersion: 1,
  required: required.map(capability => ({ capability, apiVersion: 1 })), optional: optional.map(capability => ({ capability, apiVersion: 1 })) });
const receipt = (workspace = {}) => ({ format: 'viento-project-capabilities', schemaVersion: 1,
  worldId: 'world:project-capabilities', revision: revision('a'), projectId,
  scope: 'registered-studio-requirements', hostAvailabilityVerified: false, ...projectCapabilityPlan(workspace) });
const request = (world, source = 'fn main() = studio.project.capabilities.summary()', arguments_ = {}) => ({
  source, arguments: arguments_, expectedWorldId: world.worldId, expectedRevision: world.revision,
});
const single = (world, capability) => request(world,
  'fn main(cap: string) = studio.project.capability.summary(capability: cap)', { cap: capability });
const diagnostic = code => error => error.errorCode === code || error.payload?.diagnostics?.some(item => item.code === code);
const gate = () => { let resolve; return { promise: new Promise(done => { resolve = done; }), resolve }; };
async function controlled(t, { directory = receipt(), current = view(), grants } = {}) {
  const reads = [], writes = [], grantLists = [];
  const service = createLeselangService({
    queryWorld: async query => { reads.push(structuredClone(query));
      return query.command === 'project.capabilities' ? typeof directory === 'function' ? directory(query) : directory : structuredClone(current); },
    executeWorldCommand: command => { writes.push(command); assert.fail('Capability inspection owns no author command.'); },
    canPropose: () => false,
    runtime: createNodeLeselangRuntime({ resolveTool: async () => ({ available: true, executable: worker, protocolVersion: 4 }),
      createHost: options => createNodeOperationHost({ ...options, grants: () => {
        const granted = grants === undefined ? options.grants() : grants; grantLists.push(granted); return granted;
      } }) }),
  });
  t.after(() => service.dispose());
  return { service, reads, writes, grantLists, current };
}
const parse = result => { assert.equal(result.status, 'verified'); assert.deepEqual(result.proposals, []); return JSON.parse(result.report.result.value); };
const identity = value => Object.fromEntries(['worldId', 'revision', 'projectId', 'scope', 'hostAvailabilityVerified', 'profileState'].map(key => [key, value[key]]));
async function fingerprints(root) {
  const result = {};
  for (const entry of await fs.readdir(root, { recursive: true, withFileTypes: true })) if (entry.isFile()) {
    const file = path.join(entry.parentPath || entry.path, entry.name); result[path.relative(root, file)] = hash(await fs.readFile(file));
  }
  return result;
}

test('three project capability reads append to all 23 previous signatures and preserve independent task operations', () => {
  assert.equal(LESELANG_OPERATIONS.length, 32);
  assert.equal(hash(JSON.stringify(LESELANG_OPERATIONS.slice(0, 23))), '233c56583f963f4845060b3ea5d2fd0c8cf8b9a69fdd3003de89f51729587745');
  assert.equal(hash(JSON.stringify(LESELANG_TASK_OPERATIONS.slice(0, 3))), 'f287f90fc8b14aa224630a2a8d99bdf22da4b2667da7cdc42a19b8ed42f3c0db');
  assert.deepEqual(LESELANG_OPERATIONS.slice(23, 26), [
    { name: 'studio.project.capabilities.summary', parameters: {}, result: 'string', capability: 'studio.world.read' },
    { name: 'studio.project.capabilities.page', parameters: { offset: 'integer' }, result: 'string_list', capability: 'studio.world.read' },
    { name: 'studio.project.capability.summary', parameters: { capability: 'string' }, result: 'string', capability: 'studio.world.read' },
  ]);
  const manifest = describeLeselangControl({ runtimeAvailable: true, canPropose: false });
  for (const { name } of LESELANG_OPERATIONS.slice(23, 26)) assert.deepEqual(manifest.operations.find(row => row.name === name),
    { name, effect: 'read', available: true, unavailableReasons: [] });
});

test('real Rust VM queries the same saved-World port with only World read and reports registered scope explicitly', native, async t => {
  const value = receipt(), f = await controlled(t, { directory: value });
  const summary = parse(await f.service.run(request(f.current)));
  assert.deepEqual(summary, { ...identity(value), satisfied: true, moduleCount: 24,
    registeredCapabilityCount: 46, requestedCapabilityCount: 0, availableDirectoryCount: 46, diagnosticCount: 0 });
  assert.deepEqual(f.reads, [{ command: 'world.inspect' }, { command: 'project.capabilities', expectedRevision: f.current.revision }, { command: 'world.inspect' }]);
  assert.deepEqual(f.writes, []); assert.ok(f.grantLists.length > 0);
  assert.ok(f.grantLists.every(list => list.length === 1 && list[0] === 'studio.world.read'));
});

test('real Rust VM returns complete provider and unknown-request diagnostics without asserting host availability', native, async t => {
  const value = receipt({ studioProfile: profile(['document.edit', 'robotics.motion'], ['behavior.rust']) }), f = await controlled(t, { directory: value });
  const known = parse(await f.service.run(single(f.current, 'document.edit')));
  assert.deepEqual(known, { ...identity(value), capability: 'document.edit', registered: true,
    provider: { moduleId: 'org.viento.document', apiVersion: 1, domain: 'authoring', active: true },
    requests: value.plan.requests.filter(row => row.capability === 'document.edit'), diagnostics: [] });
  for (const cap of ['robotics.motion', 'behavior.rust']) {
    const missing = parse(await f.service.run(single(f.current, cap)));
    assert.equal(missing.registered, false); assert.equal(missing.provider, null); assert.equal(missing.hostAvailabilityVerified, false);
    assert.deepEqual(missing.requests, value.plan.requests.filter(row => row.capability === cap));
    assert.deepEqual(missing.diagnostics, value.plan.diagnostics.filter(row => row.capability === cap));
    assert.equal(missing.requests[0].status, 'missing');
  }
  const summary = parse(await f.service.run(request(f.current))); assert.equal(summary.satisfied, false);
  assert.equal(summary.registeredCapabilityCount, 46); assert.equal(summary.requestedCapabilityCount, 3);
  assert.equal(summary.availableDirectoryCount, 48); assert.deepEqual(f.writes, []);
});

test('real Rust VM discovers every maximum-size profile requirement in stable 16-entry pages and exact u64 offsets', native, async t => {
  const required = Array.from({ length: 128 }, (_, i) => `required.cap${String(i).padStart(3, '0')}`),
    optional = Array.from({ length: 128 }, (_, i) => `optional.cap${String(i).padStart(3, '0')}`),
    value = receipt({ studioProfile: profile(required, optional) }), f = await controlled(t, { directory: value }),
    expected = [...new Set([...value.plan.capabilities.map(row => row.capability), ...required, ...optional])].sort(), actual = [];
  for (let offset = 0; offset < expected.length; offset += 16) {
    const result = await f.service.run(request(f.current, `fn main() = studio.project.capabilities.page(offset: ${offset})`));
    assert.equal(result.status, 'verified'); assert.ok(result.report.result.value.length <= 16);
    assert.ok(Buffer.byteLength(result.report.result.value.join('')) <= 4096); actual.push(...result.report.result.value);
  }
  assert.deepEqual(actual, expected); assert.equal(actual.length, 302);
  const empty = await f.service.run(request(f.current, 'fn main() = studio.project.capabilities.page(offset: 18446744073709551615)'));
  assert.deepEqual(empty.report.result.value, []); assert.deepEqual(f.writes, []);
});

test('real Rust VM preserves absent versus explicitly invalid/null profiles without exposing malformed declarations', native, async t => {
  for (const [workspace, state] of [[{}, 'absent'], [{ studioProfile: null }, 'invalid'],
    [{ studioProfile: { ...profile(), schemaVersion: 7, secret: 'must not escape' } }, 'invalid'], [{ studioProfile: profile() }, 'valid']]) {
    const f = await controlled(t, { directory: receipt(workspace) }), summary = parse(await f.service.run(request(f.current)));
    assert.equal(summary.profileState, state); assert.equal(summary.satisfied, state !== 'invalid');
    assert.equal(summary.diagnosticCount, state === 'invalid' ? 1 : 0); assert.doesNotMatch(JSON.stringify(summary), /secret|escape/);
  }
});

test('real Rust VM coalesces multiple capability callbacks only inside one run and recaptures each subsequent run', native, async t => {
  const f = await controlled(t);
  const input = request(f.current, 'fn main() = bind(first: studio.project.capabilities.summary(), body: studio.project.capability.summary(capability: "document.edit"))');
  const selected = parse(await f.service.run(input)); assert.equal(selected.capability, 'document.edit');
  assert.equal(f.reads.filter(row => row.command === 'project.capabilities').length, 1);
  parse(await f.service.run(request(f.current)));
  assert.equal(f.reads.filter(row => row.command === 'project.capabilities').length, 2); assert.deepEqual(f.writes, []);
});

test('real Rust VM refuses absent grants and unknown directory IDs without proposals or author writes', native, async t => {
  const denied = await controlled(t, { grants: [] });
  await assert.rejects(denied.service.run(request(denied.current)), diagnostic('leselang_execution_failed'));
  assert.equal(denied.reads.filter(row => row.command === 'project.capabilities').length, 0);
  const f = await controlled(t);
  await assert.rejects(f.service.run(single(f.current, 'unrequested.unknown')), diagnostic('leselang_capability_missing'));
  assert.deepEqual(f.writes, []);
});

test('real Rust VM rejects stale entry revisions and fresh-World changes after a successful capability callback', native, async t => {
  const f = await controlled(t), old = request(f.current); old.expectedRevision = revision('b');
  await assert.rejects(f.service.run(old), diagnostic('leselang_world_changed'));
  assert.equal(f.reads.filter(row => row.command === 'project.capabilities').length, 0);
  const changed = view(), g = await controlled(t, { current: changed, directory: () => { changed.revision = revision('c'); return receipt(); } });
  await assert.rejects(g.service.run(request(changed)), diagnostic('leselang_world_changed')); assert.deepEqual(g.writes, []);
});

test('real Rust VM rejects forged identities, provider claims, request plans and oversized or executable receipts', native, async t => {
  const mutations = [value => { value.worldId = 'world:other'; }, value => { value.projectId = 'another-project'; },
    value => { value.revision = revision('b'); }, value => { value.hostAvailabilityVerified = true; }, value => { value.scope = 'host-execution'; },
    value => { value.plan.capabilities[0].active = false; }, value => { value.plan.satisfied = false; },
    value => { value.plan.capabilities[0].moduleId = 'forged.module'; }, value => { value.extra = 'untrusted'; },
    value => { value.projectId = 'x'.repeat(8193); }, value => { value.plan.diagnostics.push({ code: 'fake', severity: 'error' }); }];
  for (const mutate of mutations) {
    const value = structuredClone(receipt()); mutate(value); const f = await controlled(t, { directory: value });
    await assert.rejects(f.service.run(request(f.current)), diagnostic('leselang_project_capabilities_invalid')); assert.deepEqual(f.writes, []);
  }
  let invoked = 0; const value = structuredClone(receipt());
  Object.defineProperty(value.plan.capabilities[0], 'active', { enumerable: true, get() { invoked++; return true; } });
  const f = await controlled(t, { directory: value });
  await assert.rejects(f.service.run(request(f.current)), diagnostic('leselang_project_capabilities_invalid')); assert.equal(invoked, 0);
  const absentProject = view(); delete absentProject.world.projectId;
  const missing = await controlled(t, { current: absentProject });
  await assert.rejects(missing.service.run(request(missing.current)), diagnostic('leselang_project_capabilities_invalid'));
});

test('real Rust VM cancellation retires a held capability receipt without publishing or continuing World reads', { ...native, timeout: 15000 }, async t => {
  const entered = gate(), release = gate();
  const f = await controlled(t, { directory: async () => { entered.resolve(); await release.promise; return receipt(); } });
  t.after(() => release.resolve()); const controller = new AbortController();
  const running = f.service.run(request(f.current), { signal: controller.signal }), rejected = assert.rejects(running, diagnostic('leselang_cancelled'));
  await entered.promise; controller.abort(); await rejected;
  const count = f.reads.length; release.resolve(); await delay(20);
  assert.equal(f.reads.length, count); assert.deepEqual(f.writes, []);
});

test('real Rust VM shares ordinary saved project capability results and preserves every author byte', native, async t => {
  const { createWorldQueryService } = await import('../adapters/node-world-projection.mjs');
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-lese-project-capabilities-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  await fs.cp(new URL('../../examples/scene2d/', import.meta.url), root, { recursive: true });
  const manifestFile = path.join(root, 'workspace.json'), manifest = JSON.parse(await fs.readFile(manifestFile, 'utf8'));
  manifest.studioProfile = profile(['document.edit', 'robotics.future'], ['behavior.rust']);
  await fs.writeFile(manifestFile, JSON.stringify(manifest, null, 2).replaceAll('\n', '\r\n') + '\r\n');
  const query = createWorldQueryService(root), current = await query({ command: 'world.inspect' }), before = await fingerprints(root), writes = [];
  const service = createLeselangService({ queryWorld: query,
    executeWorldCommand: command => { writes.push(command); assert.fail('Read-only inspection wrote author data.'); }, canPropose: () => false,
    runtime: createNodeLeselangRuntime({ resolveTool: async () => ({ available: true, executable: worker, protocolVersion: 4 }) }) });
  t.after(() => service.dispose());
  const direct = await query({ command: 'project.capabilities', expectedRevision: current.revision }), summary = parse(await service.run(request(current)));
  assert.deepEqual(identity(summary), identity(direct)); assert.equal(summary.satisfied, direct.plan.satisfied);
  const selected = parse(await service.run(single(current, 'robotics.future')));
  assert.deepEqual(selected.requests, direct.plan.requests.filter(row => row.capability === 'robotics.future'));
  assert.deepEqual(selected.diagnostics, direct.plan.diagnostics.filter(row => row.capability === 'robotics.future'));
  assert.deepEqual(await fingerprints(root), before); assert.deepEqual(writes, []);
});
