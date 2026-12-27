// Contract checks without a process, workspace, network or desktop. Keep
// capability drift visible before running the full native VM and editor gates.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as op from '../../engine/leselang-operations.mjs';
import { LESELANG_WORLD_SCOPES, leselangWorldScope, isLeselangConsoleScope } from '../../engine/leselang-scopes.mjs';
import { captureLeselangCatalog, captureLeselangRun, isLeselangWorldReadScope, isLeselangProposalScope,
  leselangWorldReadOperations, leselangProposalProfile } from '../../engine/leselang-control.mjs';
import { createLeselangWorldScopes } from '../lib/leselang-world-scopes.mjs';
import { exclude } from './helpers/module-boundaries.mjs';

const never = () => assert.fail('registration must not execute a domain operation');
const documents = { list: never, load: never, inspectInputs: never, save: never };
const ports = { allowed: () => true, inspectInputMap: never, inspectInputMapCreation: never,
  inspectAnimationCreation: never, inspectAnimationDirectory: never, inspectPhysics2DCreation: never,
  inspectBehaviorCreation: never, inspectBehaviorReferences: never, queryWorld: never,
  filmEpisode: never, filmRenderStatus: never, canReadFilmRenderStatus: () => true,
  assemblyReader: documents, assemblyDocuments: documents, publishInputBinding: never, publishInputAction: never };
const view = { worldId: 'fixture', revision: 'sha256:' + 'a'.repeat(64), objects: [],
  world: { projectId: 'a888bdb6-b827-4ecf-b6d9-bdcf918cd05f' } };
const execution = { id: 'test.worker', profile: op.LESELANG_PROFILE, available: true, protocolVersion: 4 };
const all = [leselangWorldScope(undefined), ...LESELANG_WORLD_SCOPES];

test('all saved-World scopes match their strict ABI, dispatch, permissions, policy order and request shape', () => {
  const resolve = createLeselangWorldScopes(ports);
  assert.equal(new Set(all.map(p => p.scope)).size, all.length);
  for (const profile of all) {
    const { scope, access, operations } = profile;
    assert.ok(Object.isFrozen(profile) && Object.isFrozen(operations));
    assert.ok(operations.length > 0 && operations.length <= 32);
    assert.equal(leselangWorldScope(scope), profile);
    const name = scope ?? 'world', named = scope === undefined ? {} : { scope };
    assert.equal(isLeselangConsoleScope(name), profile.console);
    assert.equal(isLeselangWorldReadScope(scope), access === 'read');
    assert.equal(isLeselangProposalScope(scope), access === 'proposal');
    assert.equal(leselangWorldReadOperations(scope), access === 'read' ? operations : undefined);
    assert.equal(leselangProposalProfile(scope), profile.proposal);
    assert.deepEqual(captureLeselangCatalog(named), named);
    const run = { ...named, expectedWorldId: view.worldId, expectedRevision: view.revision,
      source: 'fn main() = true', arguments: Object.create(null), allowProposals: false };
    if (access === 'read') {
      assert.throws(() => captureLeselangRun(run), { errorCode: 'leselang_request_invalid' });
      delete run.allowProposals;
    }
    assert.deepEqual(captureLeselangRun(run), run);
    const binding = resolve(scope, view), catalog = binding.catalog(execution), handlers = binding.handlers({});
    assert.equal(catalog.canPropose, access !== 'read');
    assert.equal(catalog.available, true);
    assert.equal(catalog.scope, scope);
    assert.equal(catalog.control.scope, scope);
    assert.deepEqual(catalog.operations, operations);
    const names = operations.map(item => item.name);
    assert.equal(new Set(names).size, names.length, name);
    assert.deepEqual(Object.keys(handlers).sort(), [...names].sort(), name);
    assert.deepEqual(catalog.control.operations.map(item => item.name), names, name);
    const denied = createLeselangWorldScopes({ ...ports, allowed: () => false })(scope, view).catalog(execution);
    const offline = binding.catalog({ ...execution, available: false });
    for (const [index, item] of operations.entries()) {
      assert.ok(Object.isFrozen(item) && Object.isFrozen(item.parameters));
      assert.equal(typeof handlers[item.name], 'function', item.name);
      const descriptor = catalog.control.operations[index];
      const writes = descriptor.effect === 'propose';
      assert.equal(item.capability !== op.LESELANG_READ_CAPABILITY, writes, item.name);
      if (writes && scope) assert.equal(item.capability, profile.proposal.capability);
      if (writes) assert.equal(denied.control.operations[index].available, false);
      assert.equal(offline.control.operations[index].available, false);
    }
  }
});

test('host ports, saved IDs and mutable grants never fall back to an unrelated registry', () => {
  let enabled = true;
  const bind = createLeselangWorldScopes({ ...ports, allowed: () => enabled });
  const prior = bind(op.LESELANG_INPUT_ACTION_SCOPE, view);
  assert.equal(prior.canPropose(), true);
  enabled = false;
  assert.equal(prior.canPropose(), false);
  assert.equal(prior.catalog(execution).canPropose, false);
  for (const [scope, capability] of [[op.LESELANG_INPUT_ACTION_SCOPE, 'publishInputAction'],
    [op.LESELANG_INPUT_BINDING_SCOPE, 'publishInputBinding'], [op.LESELANG_ANIMATION_SCOPE, 'inspectAnimationCreation']]) {
    const bound = createLeselangWorldScopes({ ...ports, [capability]: undefined })(scope, view);
    assert.equal(bound.catalog(execution).available, true);
    assert.equal(bound.canPropose(), false);
  }
  for (const [scope, capability, errorCode] of [
    [op.LESELANG_INPUT_SCOPE, 'inspectInputMap', 'leselang_input_map_unavailable'],
    [op.LESELANG_INPUT_CREATE_SCOPE, 'inspectInputMapCreation', 'leselang_input_creation_unavailable'],
    [op.LESELANG_ASSEMBLY_INPUT_SCOPE, 'assemblyDocuments', 'leselang_assembly_unavailable'],
    [op.LESELANG_PROFILE_DRAFT_SCOPE, 'assemblyReader', 'leselang_assembly_unavailable'],
  ]) {
    const bound = createLeselangWorldScopes({ ...ports, [capability]: undefined })(scope, view);
    assert.equal(bound.catalog(execution).available, false);
    assert.equal(bound.canPropose(), false);
    assert.throws(() => bound.handlers({}), { errorCode });
  }
  assert.equal(bind(op.LESELANG_PROFILE_DRAFT_SCOPE, { ...view, world: {} }).catalog(execution).available, false);
  for (const name of ['world', null, 'host-task', 'game-progress', 'toString', '__proto__', {}]) {
    assert.throws(() => bind(name, view), { errorCode: 'leselang_request_invalid' });
  }
  for (const name of [undefined, op.LESELANG_ACTION_SCOPE, op.LESELANG_TASK_SCOPE, 'game-progress', '__proto__']) {
    assert.equal(isLeselangConsoleScope(name), false);
  }
});

test('control contracts remain portable and domain handlers have no VM, UI or storage ownership', async () => {
  for (const name of ['operations', 'scopes', 'control', 'control-session', 'control-manifest']) {
    await exclude('engine/leselang-' + name + '.mjs', /^(?:web\/|scripts\/|node:)/);
  }
  for (const name of ['scene-queries', 'scene-handlers', 'world-objects', 'world-scopes']) {
    await exclude('scripts/lib/leselang-' + name + '.mjs',
      /^(?:web\/|scripts\/(?:vendor\/leselang|adapters\/|lib\/leselang-(?:service|runtime)\.mjs)|node:(?:fs|child_process|http))/);
  }
});
