import assert from 'node:assert/strict';
import { createLeselangService } from '../../lib/leselang-service.mjs';
import { createNodeLeselangRuntime } from '../../lib/leselang-runtime.mjs';
import { createNodeOperationHost } from '../../vendor/leselang/node/index.js';

const worker = process.env.VIENTO_LESELANG_TEST_WORKER;

export function previewProgressVM(t, options = {}) {
  const grants = [], commands = [], world = [];
  const runtime = createNodeLeselangRuntime({ resolveTool: async () => ({ available: true, executable: worker, protocolVersion: 4 }),
    createHost(settings) {
      grants.push(settings.grants());
      const host = createNodeOperationHost(settings);
      return { execute: (...args) => host.execute(...args), close: () => host.close(),
        async verify(...args) { const ok = await host.verify(...args); await options.afterVerify?.(); return ok; } };
    } });
  const service = createLeselangService({ runtime, observePreviewTransfer: options.transfer,
    observePreviewRecovery: options.recovery, timeoutMs: 4000,
    queryWorld: async request => { world.push(request); assert.fail('unexpected author read'); },
    executeWorldCommand: async request => { commands.push(request); assert.fail('unexpected author command'); } });
  t.after(() => { service.dispose(); assert.deepEqual(commands, []); assert.deepEqual(world, []); });
  return { service, grants };
}
