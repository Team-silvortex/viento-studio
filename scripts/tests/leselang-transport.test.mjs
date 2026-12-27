import test from 'node:test';
import assert from 'node:assert/strict';
import { docTransportHarness } from './doc-transport-harness.mjs';
import { editorHarness } from './editor-harness.mjs';
import { LESELANG_PREVIEW_TRANSFER_SCOPE, LESELANG_PREVIEW_RECOVERY_SCOPE } from '../../engine/leselang-progress-control.mjs';
import { LESELANG_API_PATHS, isLeselangProposalScope, LESELANG_STATE_SCOPE, LESELANG_MENU_SCOPE, isLeselangFilmScope } from '../../engine/leselang-control.mjs';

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
  const { calls, transport } = await docTransportHarness({
    LESELANG_API_PATHS, isLeselangProposalScope, LESELANG_STATE_SCOPE, LESELANG_MENU_SCOPE, LESELANG_PREVIEW_TRANSFER_SCOPE, LESELANG_PREVIEW_RECOVERY_SCOPE, isLeselangFilmScope, payload: { received: true }, getToken: () => ' control-token ',
  });
  const signal = new AbortController().signal;
  for (const action of ['catalog', 'run', 'apply']) {
    const payload = action === 'catalog' ? {} : action === 'run' ? { source: 'fn main() = studio.world.summary()', arguments: {} } : { proposalId: 'opaque-id' };
    assert.equal((await transport.requestLeselangControl({ action, ...payload }, { signal })).received, true);
    const [url, options, timeout] = calls.at(-1);
    assert.equal(url, LESELANG_API_PATHS[action]); assert.equal(timeout, 45000); assert.equal(options.signal, signal);
    assert.equal(options.headers.Authorization, 'Bearer control-token');
    if (action === 'catalog') { assert.equal(options.method, undefined); assert.equal(options.body, undefined); }
    else { assert.equal(options.method, 'POST'); assert.equal(options.headers['Content-Type'], 'application/json'); assert.deepEqual(JSON.parse(options.body), payload); }
  }
  await assert.rejects(transport.requestLeselangControl({ action: 'constructor' }), /Unknown Leselang action/);
  await transport.requestLeselangControl({ action: 'catalog', scope: 'menu-edit' }, { signal });
  const [url, options] = calls.at(-1);
  assert.equal(url, '/api/leselang?scope=menu-edit');
  assert.equal(options.signal, signal); assert.equal(options.headers.Authorization, 'Bearer control-token');
  assert.equal(options.method, undefined); assert.equal(options.body, undefined);
  for (const payload of [{ scope: 'other' }, { scope: 'preview-transfer', expectedReviewId: 'private' }, { scope: 'preview-recovery', expectedReviewId: 'private' }, { scope: 'menu-edit', root: '/tmp' }, { scope: 'behavior-state', root: '/tmp' }, { scope: 'animation-create', allowProposals: true }, { scope: 'input-map-create', allowProposals: true }, { scope: 'input-map', root: '/tmp' }, { allowProposals: true }]) {
    await assert.rejects(transport.requestLeselangControl({ action: 'catalog', ...payload }), /Unknown Leselang catalog scope/);
  }
  const readScopes = ['assembly-input', 'input-map-create', 'input-map', 'animation-create', 'behavior-state', 'film', 'film-motion', 'preview-transfer', 'preview-recovery'];
  assert.equal(calls.length, 4, 'invalid catalog requests never reach the transport');
  for (const scope of readScopes) {
    await transport.requestLeselangControl({ action: 'catalog', scope }, { signal });
    assert.equal(calls.at(-1)[0], '/api/leselang?scope=' + scope);
    assert.equal(calls.at(-1)[1].signal, signal);
  }
  assert.equal(calls.length, 4 + readScopes.length);
});
