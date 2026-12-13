import test from 'node:test';
import assert from 'node:assert/strict';
import { dialogHarness, flushDialogs } from './dialog-harness.mjs';
import { deferred } from './editor-harness.mjs';
import { PROJECT_BUILD_API_PATH } from '../../engine/project-build-contract.mjs';

const sceneId = '00000000-0000-4000-8000-000000000001';
const scene = () => ({ id: sceneId, title: 'Scene', sourcePath: 'documents/scenes/main.json' });
const backend = { format: 'viento-execution-backend', schemaVersion: 1, id: 'org.viento.godot4', version: '0.2.0', label: 'Godot 4', platforms: ['linux'],
  plans: [{ kind: 'scene2d', schemaVersion: 1, runtimeProtocolVersion: 1 }], capabilities: ['scene2d', 'input.arrows'],
  execution: { build: true, headlessLogic: true, windowPreview: true, windowCapture: true, offscreenRender: false, embeddedViewport: false, gpuCompute: false }, extensions: [] };
const status = (scenes = []) => ({ supported: true, available: true, platform: 'linux', backend, scenes, assemblyDocuments: true, job: null, latestBuild: null });
async function fixture(options = {}) {
  let state = status(options.scenes), assemblyPorts, reads = 0;
  const calls = [], ticket = Object.freeze({}), context = { editable: true, dirty: false, creating: false, busy: false, nonWorldBusy: false, path: 'documents/note.md', sceneDraftToken: 'source:1' };
  const h = await dialogHarness('app-project-build', { PROJECT_BUILD_API_PATH,
    fetchJsonApiRequest: async () => { const count = ++reads; return options.read ? options.read(count, state) : { payload: state }; },
    setupProjectAssembly(ports) { assemblyPorts = ports; return { open(id) { calls.push(['open', id]); }, openForScene() {}, setAvailable() {}, refresh() {}, isBusy: () => false,
      suspendForInputMap() { calls.push(['suspend']); return ticket; },
      async resumeFromInputMap(received, request) { assert.equal(received, ticket); calls.push(['resume']); assert.equal(request.isCurrent(), true); return options.resume ? options.resume(request, ports) : true; },
      discardSuspended() { return true; } }; },
  });
  const controller = h.runtime.setupProjectBuild({ getContext: () => context, setBusy: value => { context.busy = value; }, requestInputMapCreation: options.requestInputMapCreation });
  controller.setAvailable(true); h.element('projectBuildBtn').click(); await flushDialogs(); await flushDialogs();
  return { ...h, controller, calls, context, ports: assemblyPorts, setState(value) { state = value; } };
}

test('empty-project assembly entry can suspend and return without requiring an unrelated selected build target', async () => {
  const h = await fixture(); assert.equal(h.element('projectBuildAssembly').disabled, false); h.element('projectBuildAssembly').click(); assert.deepEqual(h.calls, [['open', '']]);
  const capsule = h.controller.suspendAssemblyForInputMap(); assert.ok(capsule); assert.equal(h.element('projectBuildDialog').open, false);
  assert.equal(await h.controller.resumeAssemblyFromInputMap(capsule, { isCurrent: () => true }), true); assert.deepEqual(h.calls, [['open', ''], ['suspend'], ['resume']]);
  assert.equal(h.element('projectBuildDialog').open, true); assert.equal(await h.controller.resumeAssemblyFromInputMap(capsule, { isCurrent: () => true }), false);
});

test('a missing nonempty selected target rejects return, closes the build modal and retains a retryable capsule', async () => {
  const h = await fixture({ scenes: [scene()] }), capsule = h.controller.suspendAssemblyForInputMap(); assert.ok(capsule); h.setState(status());
  assert.equal(await h.controller.resumeAssemblyFromInputMap(capsule, { isCurrent: () => true }), false); assert.equal(h.element('projectBuildDialog').open, false); assert.equal(h.calls.some(row => row[0] === 'resume'), false);
  h.setState(status([scene()])); assert.equal(await h.controller.resumeAssemblyFromInputMap(capsule, { isCurrent: () => true }), true); assert.equal(h.calls.filter(row => row[0] === 'resume').length, 1);
});

test('late source ownership during fresh build refresh cannot open assembly and permits a new explicit attempt', async () => {
  const gate = deferred(), h = await fixture({ scenes: [scene()], read: (count, state) => count === 2 ? gate.promise : { payload: state } }), capsule = h.controller.suspendAssemblyForInputMap();
  let current = true; const returning = h.controller.resumeAssemblyFromInputMap(capsule, { isCurrent: () => current }); await flushDialogs(); current = false; gate.resolve({ payload: status([scene()]) });
  assert.equal(await returning, false); assert.equal(h.calls.some(row => row[0] === 'resume'), false); assert.equal(h.element('projectBuildDialog').open, false);
  assert.equal(await h.controller.resumeAssemblyFromInputMap(capsule, { isCurrent: () => true }), true);
});

test('late child-directory rejection closes the build modal and does not consume the suspended capsule', async () => {
  const gate = deferred(); let attempts = 0, current = true;
  const h = await fixture({ scenes: [scene()], resume: async request => { if (++attempts === 1) { await gate.promise; return request.isCurrent(); } return true; } }), capsule = h.controller.suspendAssemblyForInputMap();
  const returning = h.controller.resumeAssemblyFromInputMap(capsule, { isCurrent: () => current }); await flushDialogs(); current = false; gate.resolve();
  assert.equal(await returning, false); assert.equal(h.element('projectBuildDialog').open, false); assert.equal(await h.controller.resumeAssemblyFromInputMap(capsule, { isCurrent: () => true }), true); assert.equal(attempts, 2);
});

test('owned assembly busy state keeps the declared source token and allows its fresh directory result', async () => {
  const h = await fixture({ scenes: [scene()], resume: async (request, ports) => { ports.setBusy(true); try { assert.equal(ports.getContext().busy, false); assert.equal(ports.getContext().sourceToken, 'source:1'); assert.equal(request.isCurrent(), true); return true; } finally { ports.setBusy(false); } } });
  const capsule = h.controller.suspendAssemblyForInputMap(); assert.equal(await h.controller.resumeAssemblyFromInputMap(capsule, { isCurrent: () => h.context.nonWorldBusy === false && h.context.sceneDraftToken === 'source:1' }), true); assert.equal(h.context.busy, false);
});

test('assembly receives a declared continuation function only; absent or invalid values preserve the old four-key port contract', async () => {
  const oldKeys = ['applied', 'getContext', 'request', 'setBusy'];
  for (const requestInputMapCreation of [undefined, false, 'forged']) { const h = await fixture({ requestInputMapCreation }); assert.deepEqual(Object.keys(h.ports).sort(), oldKeys); }
  const callback = () => true, h = await fixture({ requestInputMapCreation: callback }); assert.equal(h.ports.requestInputMapCreation, callback); assert.deepEqual(Object.keys(h.ports).sort(), [...oldKeys, 'requestInputMapCreation'].sort());
});

test('return rejects replaced, frozen or unreadable targets before opening the retained assembly', async () => {
  const h = await fixture({ scenes: [scene()] });
  const capsule = h.controller.suspendAssemblyForInputMap();
  for (const next of [
    status([{ ...scene(), sourcePath: 'documents/scenes/moved.json' }]),
    status([{ ...scene(), kind: 'project' }]),
    status([{ ...scene(), frozenOnly: true }]),
    { ...status([scene()]), assemblyDocuments: false },
    { ...status([scene()]), catalogDiagnostic: { code: 'build_catalog_unavailable' } },
  ]) {
    h.setState(next);
    assert.equal(await h.controller.resumeAssemblyFromInputMap(capsule), false);
    assert.equal(h.element('projectBuildDialog').open, false);
  }
  assert.equal(h.calls.some(row => row[0] === 'resume'), false);
  h.setState(status([scene()]));
  assert.equal(await h.controller.resumeAssemblyFromInputMap(capsule), true);
});

test('the assembly directory cannot return to a different selected build target', async () => {
  const other = { ...scene(), id: sceneId.slice(0, -1) + '2', sourcePath: 'documents/scenes/other.json' };
  const started = deferred(), gate = deferred();
  const h = await fixture({ scenes: [scene(), other], resume: async request => {
    started.resolve(request);
    await gate.promise;
    return request.isCurrent();
  } });
  const capsule = h.controller.suspendAssemblyForInputMap();
  const returning = h.controller.resumeAssemblyFromInputMap(capsule);
  const request = await started.promise;
  assert.equal(await h.controller.resumeAssemblyFromInputMap(capsule), false);
  assert.equal(h.controller.discardAssemblyInputMap(capsule), false);
  const picker = h.element('projectBuildScene');
  picker.value = other.id; picker.dispatch('change');
  assert.equal(request.isCurrent(), false);
  picker.value = sceneId; picker.dispatch('change');
  assert.equal(request.isCurrent(), false);
  gate.resolve();
  assert.equal(await returning, false);
  assert.equal(await h.controller.resumeAssemblyFromInputMap(capsule), true);
  assert.equal(picker.value, sceneId);
  assert.equal(request.isCurrent(), false);
});

test('a committed child return consumes the ticket even if the outer context changes before notification', async () => {
  let current = true;
  const h = await fixture({ scenes: [scene()], resume: request => {
    assert.equal(request.isCurrent(), true);
    current = false;
    return true;
  } });
  const capsule = h.controller.suspendAssemblyForInputMap();
  assert.equal(await h.controller.resumeAssemblyFromInputMap(capsule, { isCurrent: () => current }), true);
  h.element('projectBuildClose').click();
  assert.equal(await h.controller.resumeAssemblyFromInputMap(capsule), false);
  assert.equal(h.controller.discardAssemblyInputMap(capsule), false);
  assert.deepEqual(h.calls, [['suspend'], ['resume']]);
});
