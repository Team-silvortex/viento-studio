import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createWorldQueryService } from '../../adapters/node-world-projection.mjs';
import { createWorldCommandService } from '../../adapters/node-world-commands.mjs';
import { createLeselangService } from '../../lib/leselang-service.mjs';
import { createNodeLeselangRuntime } from '../../lib/leselang-runtime.mjs';
import { LESELANG_SOURCE_REVISION, LESELANG_PROTOCOL_VERSION } from '../../lib/leselang-tool.mjs';
import { propertyTarget, PROPERTY_DRAFT_SCOPE } from '../../../engine/leselang-property-draft.mjs';

export const worker = process.env.VIENTO_LESELANG_TEST_WORKER;
export const native = { skip: worker && path.isAbsolute(worker)
  && await fs.access(worker, fs.constants.X_OK).then(() => true, () => false)
  ? false : 'The independently built Leselang worker v4 is unavailable.' };
// In-process CLI tests must exercise the same binary as the native fixture,
// including on hosts with an empty or differently pinned tool cache.
export function useCliWorker(t) {
  const previous = process.env.VIENTO_LESELANG_WORKER;
  process.env.VIENTO_LESELANG_WORKER = worker;
  t.after(() => {
    if (previous === undefined) delete process.env.VIENTO_LESELANG_WORKER;
    else process.env.VIENTO_LESELANG_WORKER = previous;
  });
}
export const replace = 'fn main() = studio.draft.replace(value: "125")';
export const observe = 'fn main() = studio.draft.observe()';
export const complete = text => ({ finish: 'complete', text });
export const code = expected => error => error.errorCode === expected;
export function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

export async function propertyFixture(t, overrides = {}) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-lese-property-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const seed = JSON.parse(await fs.readFile(new URL('../fixtures/predecessor/v3.json', import.meta.url)));
  for (const [name, content] of Object.entries(seed.files)) {
    const file = path.join(root, name);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, content);
  }
  const query = createWorldQueryService(root), execute = createWorldCommandService(root);
  const view = await query({ command: 'world.inspect' });
  const object = view.objects.find(row => row.documentRefs[0].sourcePath === seed.sourcePath);
  const binding = object.propertyBindings.find(row => object.properties[row.propertyPath.split('/').pop()].label === '生命');
  const target = propertyTarget({ id: view.worldId, revision: view.revision }, object, binding);
  const calls = [], file = path.join(root, seed.sourcePath), original = seed.files[seed.sourcePath];
  let granted = true;
  const runtime = createNodeLeselangRuntime({ resolveTool: async () => ({ available: true, executable: worker,
    protocolVersion: LESELANG_PROTOCOL_VERSION, sourceRevision: LESELANG_SOURCE_REVISION }) });
  const service = createLeselangService({ queryWorld: query, runtime, canPropose: () => granted,
    executeWorldCommand(command) {
      calls.push(structuredClone(command));
      return overrides.preview ? overrides.preview(command, execute) : execute(command);
    }, ...overrides.ports });
  t.after(() => service.dispose());
  const inspect = { scope: PROPERTY_DRAFT_SCOPE, step: 'inspect', target, allowDraft: true };
  const check = (source = replace) => ({ ...inspect, step: 'check', source });
  return { root, file, original, service, inspect, check, query, execute, target, calls, revoke() { granted = false; },
    task: { goal: 'Increase the selected number by 25.', target, allowDraft: true, control: service.run },
    read: () => fs.readFile(file, 'utf8'),
    edit: (next = '109') => fs.writeFile(file, original.replace('生命：100', '生命：' + next)) };
}
