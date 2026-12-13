import test from 'node:test';
import assert from 'node:assert/strict';
import { STUDIO_MODULE_IDS, STUDIO_MODULES } from '../../engine/studio-modules.mjs';
import { createStudioComposition } from '../../engine/studio-composition.mjs';
import { createStudioAssembly } from '../../web/modules/app-studio-assembly.js';
import { exclude } from './helpers/module-boundaries.mjs';

const base = { setupSettings() {}, setupWorldBrowser() { return {}; } };
const request = capability => ({ studioProfile: { format: 'viento-studio-profile', schemaVersion: 1,
  required: [{ capability, apiVersion: 1 }], optional: [] } });

test('declarations, port names and dependency order agree without importing a browser view', async () => {
  await exclude('engine/studio-composition.mjs', /^(?!engine\/)/);
  await exclude('web/modules/app-studio-assembly.js', /^(?!engine\/)/);
  const names = Object.keys(STUDIO_MODULE_IDS), ids = Object.values(STUDIO_MODULE_IDS);
  assert.deepEqual(ids, STUDIO_MODULES.map(module => module.id));
  assert.equal(new Set(ids).size, ids.length);
  const plan = createStudioComposition({ implementations: names, connectedPorts: names });
  for (const name of names) assert.ok(plan.active(name), name);
  assert.equal(plan.leselangAvailable(), false);
});

test('the full adapter mounts every declared module once and always after its dependencies', async () => {
  const calls = [], bindings = new Proxy({}, { get(_, name) { return () => { calls.push(name); return {}; }; } });
  const system = await createStudioAssembly(bindings)({ ports: Object.fromEntries(Object.keys(STUDIO_MODULE_IDS).map(name => [name, {}])) });
  const { initializedModules } = system.snapshot();
  assert.equal(initializedModules.length, STUDIO_MODULES.length);
  for (const { id, dependencies } of STUDIO_MODULES) {
    const index = initializedModules.indexOf(id);
    assert.notEqual(index, -1);
    for (const dependency of dependencies) assert.ok(initializedModules.indexOf(dependency.id) < index);
  }
  const before = [...calls];
  system.updateProject(request('scene.preview.animation'));
  system.updateCapabilities({ scenePreview: true, sceneAnimationPreview: true });
  system.refreshMedia();
  assert.deepEqual(calls, before);
  assert.equal(new Set(calls).size, calls.length);
});

test('a missing implementation cannot advertise animation preview, even with a port and host grant', async () => {
  const observed = [];
  const setup = createStudioAssembly({ ...base, setupProjectBuild: () => ({
    setAvailable(_enabled, _commands, options) { observed.push(options); },
  }) });
  const system = await setup({ ports: { sceneAnimation: {} } });
  system.updateCapabilities({ scenePreview: true, sceneAnimationPreview: true });
  const snapshot = system.updateProject(request('scene.preview.animation'));
  assert.equal(snapshot.plan.requests[0].status, 'inactive');
  assert.equal(snapshot.plan.satisfied, false);
  assert.equal(observed.at(-1).scenePreview, true);
  assert.equal(observed.at(-1).sceneAnimationPreview, false);
  assert.ok(!snapshot.initializedModules.includes(STUDIO_MODULE_IDS.sceneAnimation));
});

test('missing required implementations fail before language preferences or panels start', async () => {
  let calls = 0;
  const setup = createStudioAssembly({ setupSettings() { calls++; } });
  await assert.rejects(setup(), /world/);
  assert.equal(calls, 0);
});

test('partial startup unwinds even nested script tools once in reverse order and keeps the original error', async () => {
  const closed = [], failure = new Error('Cannot attach World');
  const make = name => () => ({ async dispose() {
    closed.push(name);
    if (name === 'usage') throw new Error('Cannot remove usage panel');
  } });
  const shared = make('shared')();
  const setup = createStudioAssembly({
    setupSettings: make('settings'), setupInputMap: make('map'), setupScriptCreate: make('script'),
    setupAnimationStateScriptEdit: make('table'), setupScriptUsage: make('usage'),
    setupSceneAudio: () => shared, setupSceneAnimation: () => shared,
    setupWorldBrowser() { throw failure; },
  });
  await assert.rejects(setup({ ports: { inputMap: {}, scripts: { usage: {}, editStateTable: {} },
    sceneAudio: {}, sceneAnimation: {} } }), error => error === failure);
  assert.deepEqual(closed, ['shared', 'usage', 'table', 'script', 'map', 'settings']);
});

test('an exception in a nested script factory releases creation before the module can finish mounting', async () => {
  const disposed = [];
  const setup = createStudioAssembly({ ...base,
    setupScriptCreate: () => ({ dispose() { disposed.push('creation'); } }),
    setupAnimationStateScriptEdit() { throw new Error('No table mount'); },
  });
  await assert.rejects(setup({ ports: { scripts: { editStateTable: {} } } }), /No table mount/);
  assert.deepEqual(disposed, ['creation']);
});

test('capture nested authority before settings resolve without freezing caller-owned services', async () => {
  const { promise, resolve } = Promise.withResolvers();
  const read = () => 'original', replacement = () => 'changed', observed = [];
  const setup = createStudioAssembly({ ...base, setupSettings: () => promise, setupProjectBuild: () => ({}),
    setupInputMap: () => ({}), setupScriptCreate: () => ({}),
    setupAssemblyInputMapReturn: ports => { observed.push(ports.getContext); },
    setupSceneScriptReturn: ports => { observed.push(ports.inspect); },
    setupAnimationStateScriptEdit: ports => { observed.push(ports.getSource); },
    setupScriptUsage: ports => { observed.push(ports.getSource); },
  });
  const ports = { inputMap: { assemblyReturn: { getContext: read } },
    scripts: { sceneReturn: { host: {}, inspect: read }, editStateTable: { getSource: read }, usage: { getSource: read } } };
  const pending = setup({ ports });
  ports.scripts.usage.getSource = replacement;
  ports.scripts.editStateTable.getSource = replacement;
  ports.scripts.sceneReturn.inspect = replacement;
  ports.inputMap.assemblyReturn.getContext = replacement;
  resolve();
  await pending;
  assert.deepEqual(observed, [read, read, read, read]);
});

test('revoking offers inside a callback cannot re-enable a later panel or the Lese console', async () => {
  let revoke = true, context, system;
  const delivered = [];
  const setup = createStudioAssembly({ ...base,
    setupLeselangControl(ports) { context = ports.getContext; },
    setupWorldBrowser: () => ({ setAvailable() {
      if (!revoke) return;
      revoke = false;
      system.updateCapabilities(null);
    } }),
    setupProjectBuild: () => ({ setAvailable(enabled) { delivered.push(enabled); } }),
  });
  system = await setup({ ports: { leselang: { getContext: () => ({ available: true }) } } });
  const result = system.updateCapabilities({ projectBuild: true, leselangControl: true });
  assert.deepEqual(delivered, [false]);
  assert.equal(result.hostCapabilities.projectBuild, false);
  assert.equal(context().available, false);
});
