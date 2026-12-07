import test from 'node:test';
import assert from 'node:assert/strict';
import { describeLeselangControl, LESELANG_OPERATION_POLICIES } from '../../engine/leselang-control-manifest.mjs';
import { LESELANG_OPERATIONS, captureLeselangRun } from '../../engine/leselang-control.mjs';
import { createOperationRegistry } from '../vendor/leselang/operations/index.js';

const ready = { runtimeAvailable: true, canPropose: true, behaviorCreationAvailable: true, animationDirectoryAvailable: true, behaviorReferencesAvailable: true, physics2DCreationAvailable: true };
const operation = (manifest, name) => manifest.operations.find(item => item.name === name);

test('control discovery distinguishes reads, pure transforms and proposals without changing SDK signatures', () => {
  const manifest = describeLeselangControl(ready);
  const counts = manifest.operations.reduce((groups, item) => { (groups[item.effect] ||= []).push(item); return groups; }, {});
  assert.equal(counts.read.length, 23); assert.equal(counts.pure.length, 6); assert.equal(counts.propose.length, 3);
  assert.equal(manifest.coverage, 'incremental'); assert.equal(manifest.snapshot, 'saved-world');
  assert.ok(manifest.operations.every(item => item.available && item.unavailableReasons.length === 0));
  assert.deepEqual(manifest.operations.filter(item => item.command).map(item => item.command), ['property.set', 'behavior.create', 'physics2d.create']);
  const registry = createOperationRegistry(LESELANG_OPERATIONS.map(item => ({ ...item, handle: () => undefined })));
  assert.deepEqual(JSON.parse(JSON.stringify(registry.describe())), LESELANG_OPERATIONS);
  assert.ok(LESELANG_OPERATION_POLICIES.every(item => Object.isFrozen(item) && Object.isFrozen(item.requirements)));
});

test('missing host domains disable exactly the affected operations while saved-World reads remain available', () => {
  const manifest = describeLeselangControl({ runtimeAvailable: true, canPropose: true });
  assert.equal(operation(manifest, 'studio.world.summary').available, true);
  assert.equal(operation(manifest, 'studio.property.propose_set').available, true);
  assert.deepEqual(operation(manifest, 'studio.behavior.propose_create').unavailableReasons, ['behavior_creation_unavailable']);
  for (const name of ['studio.behavior.creation.parameters.set', 'studio.behavior.creation.parameters.remove']) {
    assert.deepEqual(operation(manifest, name).unavailableReasons, ['behavior_creation_unavailable']);
    const scalarReady = describeLeselangControl({ runtimeAvailable: true, behaviorCreationAvailable: true });
    assert.deepEqual(operation(scalarReady, name), { name, effect: 'pure', available: true, unavailableReasons: [] });
  }
  assert.deepEqual(operation(manifest, 'studio.animation.clips.page').unavailableReasons, ['animation_directory_unavailable']);
  assert.deepEqual(operation(manifest, 'studio.behavior.creation.animation.fill').unavailableReasons,
    ['behavior_creation_unavailable', 'animation_directory_unavailable']);
  assert.deepEqual(operation(manifest, 'studio.behavior.creation.menu.append').unavailableReasons,
    ['behavior_creation_unavailable', 'behavior_references_unavailable']);
  const referencesOnly = describeLeselangControl({ runtimeAvailable: true, behaviorReferencesAvailable: true });
  assert.deepEqual(operation(referencesOnly, 'studio.behavior.creation.menu.members.page').unavailableReasons, ['behavior_creation_unavailable']);
  const menuReady = describeLeselangControl({ runtimeAvailable: true, behaviorCreationAvailable: true, behaviorReferencesAvailable: true });
  assert.equal(operation(menuReady, 'studio.behavior.creation.menu.set_target').available, true);
  assert.equal(operation(menuReady, 'studio.behavior.creation.animation.fill').available, false);
  const animationOnly = describeLeselangControl({ runtimeAvailable: true, animationDirectoryAvailable: true });
  assert.equal(operation(animationOnly, 'studio.animation.clip.summary').available, true);
  assert.equal(operation(animationOnly, 'studio.behavior.creation.animation.fill').available, false);
});

test('discovery never grants authority or advertises in-program application, and fails closed for truthy flags', () => {
  const manifest = describeLeselangControl({ ...ready, canPropose: false });
  assert.ok(manifest.operations.filter(item => item.effect !== 'propose').every(item => item.available));
  assert.ok(manifest.operations.filter(item => item.effect === 'propose').every(item => !item.available
    && item.unavailableReasons.includes('proposal_policy_denied')));
  assert.deepEqual(manifest.proposals, { requestOptIn: true, maxPerRun: 1, programApply: false });
  assert.deepEqual(manifest.apply, { action: 'apply', input: 'proposalId', explicit: true, singleDispatch: true,
    unknownOutcome: 'refresh-before-next-action' });
  for (const options of [{}, { runtimeAvailable: 1 }, { ...ready, runtimeAvailable: 'true' }]) {
    assert.ok(describeLeselangControl(options).operations.every(item => !item.available && item.unavailableReasons.includes('runtime_unavailable')));
  }
  assert.equal(manifest.operations.some(item => /apply/.test(item.name)), false);
  manifest.operations[0].available = false; manifest.operations[0].unavailableReasons.push('caller-change');
  assert.equal(describeLeselangControl(ready).operations[0].available, true);
});


test('program requests cannot select a runtime, executable or publication policy', () => {
  const input = { source: 'fn main() = studio.world.summary()', arguments: {}, expectedWorldId: 'world:test',
    expectedRevision: `sha256:${'a'.repeat(64)}` };
  for (const extra of [{ runtime: 'wasm' }, { executable: '/tmp/worker' }, { apply: true }, { command: 'scene.update' }]) {
    assert.throws(() => captureLeselangRun({ ...input, ...extra }), { errorCode: 'leselang_request_invalid' });
  }
});
