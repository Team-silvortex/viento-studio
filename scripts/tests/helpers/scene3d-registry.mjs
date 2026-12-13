import assert from 'node:assert/strict';
import { createStudioModuleRegistry } from '../../../engine/studio-modules.mjs';

// The standard smoke workspace enables the full Studio registry. Startup
// order is host-owned. The plan and capability ownership come from the catalog.
export function assertScene3DRegistry(system) {
  const expected = createStudioModuleRegistry().plan();
  const active = expected.modules.filter(item => item.active).map(item => item.id);
  assert.deepEqual([...system.initializedModules].sort(), active.sort());
  assert.deepEqual(system.plan.modules, expected.modules);
  assert.deepEqual(system.plan.capabilities, expected.capabilities);
}
