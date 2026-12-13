import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import { editorHarness } from './editor-harness.mjs';
import { LESELANG_API_PATHS, LESELANG_MENU_SCOPE, LESELANG_FILM_SCOPE } from '../../engine/leselang-control.mjs';

const stop = new Error('captured independent Studio module ports');
async function fixture() {
  let detection = { available: true, source: 'capabilities', payload: { leselangControl: true } }, ports;
  const requests = [];
  const h = await editorHarness({
    detectEditBackendAvailability: async () => detection,
    setupStudioSystem: async options => { ports = options.ports; throw stop; },
    requestLeselangControl: async (...args) => { requests.push(args); return { status: 'verified' }; },
    writeDoc: async () => assert.fail('Control transport cannot use ordinary document Save.'),
  });
  h.begin('A saved source without game scripting.\n');
  await h.runtime.detectEditBackend(); await assert.rejects(h.runtime.initApp(), error => error === stop);
  h.state.editHasUnsavedChanges = false;
  return { ...h, requests, ports, async detect(available, capability) {
    detection = { available, source: 'capabilities', payload: { leselangControl: capability } };
    await h.runtime.detectEditBackend();
  } };
}

test('control runtime requires a live strict boolean capability before any transport, including after grant loss', async () => {
  const h = await fixture();
  for (const [available, capability, expected] of [[true, false, false], [true, undefined, false], [true, 'true', false], [false, true, false], [true, true, true]]) {
    await h.detect(available, capability);
    assert.equal(h.ports.leselang.getContext().available, expected);
    const before = h.requests.length;
    if (expected) assert.deepEqual(await h.ports.leselang.request({ action: 'catalog' }), { status: 'verified' });
    else assert.throws(() => h.ports.leselang.request({ action: 'catalog' }), error => error.errorCode === 'leselang_editor_unavailable');
    assert.equal(h.requests.length, before + Number(expected));
  }
});

test('control owns its busy state without invalidating its source; it blocks sibling editing and rejects dirty or changed editor state', async () => {
  const h = await fixture(), port = h.ports.leselang;
  const owner = port.getContext().sourceToken;
  port.setBusy(true);
  assert.equal(h.runtime.isEditorBusy(), true); assert.equal(port.getContext().busy, false);
  assert.equal(port.getContext().sourceToken, owner);
  const controller = new AbortController();
  await port.request({ action: 'run' }, { signal: controller.signal });
  assert.equal(h.requests[0][1].signal, controller.signal);
  port.setBusy(false); assert.equal(h.runtime.isEditorBusy(), false);
  for (const field of ['editHasUnsavedChanges', 'isCreating', 'isSaving', 'isMutatingWorld', 'isLoadingSource']) {
    h.state[field] = true;
    assert.throws(() => port.request({ action: 'run' }), error => error.errorCode === 'leselang_editor_unavailable');
    h.state[field] = false;
  }
  h.state.mode = 'browse';
  assert.throws(() => port.request({ action: 'apply' }), error => error.errorCode === 'leselang_editor_unavailable');
  await port.request({ action: 'run' });
  assert.notEqual(port.getContext().sourceToken, owner);
});

test('the real control HTTP transport uses fixed routes, bearer headers and caller cancellation without leaking action into the body', async () => {
  const source = (await fs.readFile(new URL('../../web/modules/app-doc-service.js', import.meta.url), 'utf8'))
    .replace(/^import[\s\S]*?from ['"][^'"]+['"];\n/gm, '').replaceAll('export ', '');
  const calls = [], storage = { getItem: () => ' control-token ' };
  const context = vm.createContext({ LESELANG_API_PATHS, LESELANG_MENU_SCOPE, LESELANG_FILM_SCOPE, window: { localStorage: storage }, localStorage: storage,
    fetchJsonApiRequest: async (...args) => { calls.push(args); return { payload: { received: true } }; } });
  vm.runInContext(source, context);
  const signal = new AbortController().signal;
  for (const action of ['catalog', 'run', 'apply']) {
    const payload = action === 'catalog' ? {} : action === 'run' ? { source: 'fn main() = studio.world.summary()', arguments: {} } : { proposalId: 'opaque-id' };
    assert.equal((await context.requestLeselangControl({ action, ...payload }, { signal })).received, true);
    const [url, options, timeout] = calls.at(-1);
    assert.equal(url, LESELANG_API_PATHS[action]); assert.equal(timeout, 45000); assert.equal(options.signal, signal);
    assert.equal(options.headers.Authorization, 'Bearer control-token');
    if (action === 'catalog') { assert.equal(options.method, undefined); assert.equal(options.body, undefined); }
    else { assert.equal(options.method, 'POST'); assert.equal(options.headers['Content-Type'], 'application/json'); assert.deepEqual(JSON.parse(options.body), payload); }
  }
  await assert.rejects(context.requestLeselangControl({ action: 'constructor' }), /Unknown Leselang action/);
  await context.requestLeselangControl({ action: 'catalog', scope: 'menu-edit' }, { signal });
  const [url, options] = calls.at(-1);
  assert.equal(url, '/api/leselang?scope=menu-edit');
  assert.equal(options.signal, signal); assert.equal(options.headers.Authorization, 'Bearer control-token');
  assert.equal(options.method, undefined); assert.equal(options.body, undefined);
  for (const payload of [{ scope: 'other' }, { scope: 'menu-edit', root: '/tmp' }, { allowProposals: true }]) {
    await assert.rejects(context.requestLeselangControl({ action: 'catalog', ...payload }), /Unknown Leselang catalog scope/);
  }
  await context.requestLeselangControl({ action: 'catalog', scope: 'film' }, { signal });
  assert.equal(calls.at(-1)[0], '/api/leselang?scope=film');
  assert.equal(calls.at(-1)[1].signal, signal);
  assert.equal(calls.length, 5);
});
