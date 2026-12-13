import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioModuleRegistry } from '../../engine/studio-modules.mjs';
import { assertScene3DRegistry } from './helpers/scene3d-registry.mjs';

function standardHost() {
  const plan = structuredClone(createStudioModuleRegistry().plan());
  return { plan, initializedModules: plan.modules.filter(row => row.active).map(row => row.id).reverse() };
}

test('3D smoke accepts the registered module set independent of host initialization order', () => {
  const system = standardHost();
  const before = structuredClone(system);
  assertScene3DRegistry(system);
  assert.deepEqual(system, before);
});

test('3D smoke rejects missing, duplicate and inactive modules despite matching collection lengths', () => {
  for (const mutate of [
    system => { system.initializedModules[0] = 'org.viento.unregistered'; },
    system => { system.initializedModules[0] = system.initializedModules[1]; },
    system => { system.plan.modules[0].active = false; },
  ]) {
    const system = standardHost();
    mutate(system);
    assert.throws(() => assertScene3DRegistry(system), assert.AssertionError);
  }
});

test('3D smoke rejects altered capability ownership, version and status', () => {
  for (const change of [{ moduleId: 'org.viento.document' }, { apiVersion: 999 }, { active: false }]) {
    const system = standardHost();
    const preview = system.plan.capabilities.find(item => item.capability === 'scene.preview.scene3d');
    Object.assign(preview, change);
    assert.throws(() => assertScene3DRegistry(system), assert.AssertionError);
  }
});
