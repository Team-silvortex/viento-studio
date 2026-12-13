import { editorHarness } from './editor-harness.mjs';
import { assertSpatialPorts, assertSourceInputBinding } from './helpers/editor-spatial-ports.mjs';
import '../adapters/node-studio-core.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import { assertSceneIsolation, editorSceneFixture } from './helpers/editor-scene-fixture.mjs';

const sample = JSON.parse(await fs.readFile(new URL('../../examples/scene3d/scene.json', import.meta.url), 'utf8'));
sample.name = '箱🦊\r\nSample'; sample.objects[0].name = '🦊 Object';
const original = '\ufeff' + JSON.stringify(sample, null, '\t').replaceAll('\n', '\r\n') + '\r\n \t', target = sample.objects[0].instanceId;

function fixture() {
  const h = editorSceneFixture(original);
  h.locate = (snapshot, options = {}) => h.context.locateScene3DSource(snapshot, { instanceId: target, ...options });
  return h;
}
const selection = h => [h.editor.selectionStart, h.editor.selectionEnd, h.editor.scrollTop, h.editor.focusCount];
const unchanged = h => {
  assert.equal(h.context.documentSession.baseline.content, original); assert.equal(h.context.documentSession.baseline.version, 'original-version');
  assert.equal(h.doc()._sourceCachedText, original); assert.equal(h.state.editHasUnsavedChanges, false);
};

test('actual navigation selects exact native UTF16 declaration while preserving source baseline cache and dirty state', async () => {
  const h = fixture(), snapshot = await h.source(), receipt = await h.locate(snapshot);
  assert.equal(receipt.located, true); assert.equal(Object.isFrozen(receipt), true); assert.equal(h.editor.focusCount, 0);
  assert.deepEqual(JSON.parse(h.editor.value.slice(h.editor.selectionStart, h.editor.selectionEnd)), sample.objects[0]);
  assert.equal(h.editor.scrollTop, Math.max(0, (h.editor.value.slice(0, h.editor.selectionStart).split('\n').length - 1) * 24 - 100));
  assert.equal(h.content(), original); unchanged(h); assert.equal(h.statuses.at(-1), '已定位草稿字段：/objects/0');
  assert.equal(receipt.focus(), true); assert.equal(h.editor.focusCount, 1); assert.equal(h.editor.scrollCount, 1); assert.equal(receipt.focus(), false);
});

test('unsaved source is navigated exactly without normalizing bytes or saving its original baseline', async () => {
  const h = fixture(), value = { ...sample, objects: [...sample.objects].reverse() }, dirty = JSON.stringify(value, null, 2) + '\n';
  h.setContent(dirty); h.state.editHasUnsavedChanges = true;
  const receipt = await h.locate(await h.source()); assert.equal(receipt.located, true);
  assert.deepEqual(JSON.parse(dirty.slice(h.editor.selectionStart, h.editor.selectionEnd)), sample.objects[0]); assert.equal(h.content(), dirty);
  assert.equal(h.context.documentSession.baseline.content, original); assert.equal(h.doc()._sourceCachedText, original); assert.equal(h.state.editHasUnsavedChanges, true);
});

test('stale bytes token path and caller-provided ranges are refused without moving the cursor', async () => {
  for (const change of ['bytes', 'token', 'path', 'range', 'identity', 'malformed']) {
    const h = fixture(), snapshot = await h.source(), before = selection(h); let identity = target;
    if (change === 'bytes') h.setContent(original + ' ');
    if (change === 'token') snapshot.token = 'old';
    if (change === 'path') snapshot.sourcePath = 'documents/other.json';
    if (change === 'range') snapshot.sourceRange = { start: 0, end: 1 };
    if (change === 'identity') identity = 'missing';
    if (change === 'malformed') { snapshot.content = '{}'; h.setContent('{}'); }
    assert.equal(await h.locate(snapshot, { instanceId: identity }), false, change); assert.deepEqual(selection(h), before); assert.equal(h.statuses.length, 0);
  }
});

test('cancel and all source owner replacements across actual readonly await leave selection untouched', async () => {
  for (const change of ['cancel', 'bytes', 'value', 'doc', 'load', 'epoch', 'request', 'baseline', 'version', 'busy', 'path', 'activePath', 'mode', 'editable', 'creating']) {
    const h = fixture(), snapshot = await h.source(), before = selection(h); let current = true;
    // Intervene in the same turn, before the real snapshot await can resume.
    const pending = h.locate(snapshot, { isCurrent: () => current });
    if (change === 'cancel') current = false;
    if (change === 'bytes') h.setContent(original + ' ');
    if (change === 'value') h.editor.value += ' ';
    if (change === 'doc') h.setDoc({ ...h.doc() });
    if (change === 'load') h.context.documentSession.token++;
    if (change === 'epoch') h.context.documentSession.epoch++;
    if (change === 'request') h.context.sourceNavigator.claim();
    if (change === 'baseline') h.context.documentSession.baseline.content += ' ';
    if (change === 'version') h.context.documentSession.baseline.version = 'reloaded';
    if (change === 'busy') h.setBusy(true);
    if (change === 'path') h.state.activeEditSource = 'documents/other.json';
    if (change === 'activePath') h.state.activeEditPath = 'other';
    if (change === 'mode') h.state.editInputMode = 'fields';
    if (change === 'editable') h.setEditable(false);
    if (change === 'creating') h.state.isCreating = true;
    assert.equal(await pending, false, change); assert.deepEqual(selection(h), before, change); assert.equal(h.statuses.length, 0);
  }
});

test('a new catalog generation invalidates old selections and pending focus even with identical source', async () => {
  const h = fixture(), snapshot = await h.source();
  const receipt = await h.locate(snapshot), before = selection(h);
  h.state.generation++;
  assert.equal(receipt.focus(), false);
  assert.equal(await h.locate(snapshot), false);
  assert.deepEqual(selection(h), before);
  assert.deepEqual(h.writes, []);
  assert.equal((await h.locate(await h.source())).located, true);
});

test('approval callbacks cannot change ownership at any of three gates and still authorize cursor movement', async () => {
  for (const boundary of [1, 2, 3]) {
    const h = fixture(), snapshot = await h.source(), before = selection(h); let approvals = 0;
    assert.equal(await h.locate(snapshot, { isCurrent: () => { if (++approvals === boundary) h.setContent(original + '\t'); return true; } }), false);
    assert.deepEqual(selection(h), before); assert.equal(h.statuses.length, 0);
  }
});

test('returned focus is valid after modal approval closes but cannot steal focus from a changed document session', async () => {
  const first = fixture(); let current = true;
  const receipt = await first.locate(await first.source(), { isCurrent: () => current }); current = false;
  assert.equal(receipt.focus(), true); assert.equal(first.editor.focusCount, 1);
  for (const change of ['bytes', 'doc', 'load', 'epoch', 'request', 'baseline', 'version', 'busy', 'path', 'activePath', 'mode']) {
    const h = fixture(), result = await h.locate(await h.source());
    if (change === 'bytes') h.setContent(original + ' ');
    if (change === 'doc') h.setDoc({ ...h.doc() });
    if (change === 'load') h.context.documentSession.token++;
    if (change === 'epoch') h.context.documentSession.epoch++;
    if (change === 'request') h.context.sourceNavigator.claim();
    if (change === 'baseline') h.context.documentSession.baseline.content += ' ';
    if (change === 'version') h.context.documentSession.baseline.version = 'reloaded';
    if (change === 'busy') h.setBusy(true);
    if (change === 'path') h.state.activeEditSource = 'documents/other.json';
    if (change === 'activePath') h.state.activeEditPath = 'other';
    if (change === 'mode') h.state.editInputMode = 'fields';
    assert.equal(result.focus(), false, change); assert.equal(h.editor.focusCount, 0);
  }
});

test('new source-navigation requests supersede waiting requests even when the source bytes are identical', async () => {
  const h = fixture(), snapshot = await h.source(); const older = h.locate(snapshot);
  const newer = h.locate(snapshot, { instanceId: sample.objects[1].instanceId });
  assert.equal(await older, false); const receipt = await newer; assert.equal(receipt.located, true);
  assert.deepEqual(JSON.parse(h.editor.value.slice(h.editor.selectionStart, h.editor.selectionEnd)), sample.objects[1]);
});

test('ineligible active editor never grants selection or source write capability', async () => {
  for (const change of [h => h.setEditable(false), h => h.setBusy(true), h => { h.state.activeEditPath = 'other'; }, h => { h.state.editInputMode = 'fields'; },
    h => { h.state.isCreating = true; }, h => { h.state.activeEditSource = 'documents/scene.md'; }]) {
    const h = fixture(), snapshot = await h.source(), before = selection(h); change(h);
    assert.equal(await h.source(), null);
    assert.equal(await h.locate(snapshot), false); assert.deepEqual(selection(h), before); assert.equal(h.content(), original);
  }
});

test('readonly snapshot remains strict three-field and runtime port adds only selection navigation', async () => {
  const h = fixture(); assert.deepEqual(Object.keys(await h.source()).sort(), ['content', 'sourcePath', 'token']);
  await assertSpatialPorts();
  await assertSceneIsolation();
});

test('ordinary source input refreshes independent views through the root without changing editor selection or granting write ports', async () => {
  await assertSourceInputBinding();
  const writes = [];
  const h = await editorHarness({ writeDoc: async request => writes.push(request) });
  h.source.value = 'Source';
  h.source.setSelectionRange(1, 4);
  const context = h.runtime;
  let dirty = 0, refresh = 0;
  context.refreshEditSessionDirtyState = () => { dirty++; };
  context.refreshMedia = () => { refresh++; };
  vm.runInContext('studioSystem = { refreshMedia };', context);
  h.state.isEditing = true;
  context.handleSourceInput(); assert.equal(dirty, 1); assert.equal(refresh, 1);
  h.state.isEditing = false;
  context.handleSourceInput(); assert.equal(dirty, 1); assert.equal(refresh, 1);
  h.state.isEditing = true;
  vm.runInContext('studioSystem = null;', context);
  context.handleSourceInput(); assert.equal(dirty, 2); assert.equal(refresh, 1);
  assert.equal(h.source.value, 'Source');
  assert.deepEqual([h.source.selectionStart, h.source.selectionEnd], [1, 4]);
  assert.deepEqual(writes, []);
  assert.doesNotMatch(context.handleSourceInput.toString(), /getSource|locateSource|applyDraft|saveEdit|setSourceEditorContent|setSelectionRange|fetch|WebGL/);
});

test('3D navigation respects intervening input and verifies ownership again after native focus', async () => {
  const h = fixture(), snapshot = await h.source(), before = selection(h);
  const pending = h.locate(snapshot); h.context.interaction++;
  assert.equal(await pending, false); assert.deepEqual(selection(h), before);
  const result = await h.locate(snapshot);
  h.context.document.querySelector = () => ({});
  assert.equal(result.focus(), false); assert.equal(h.editor.focusCount, 0);
  h.context.document.querySelector = () => null;
  h.editor.focus = () => { h.context.interaction++; h.editor.setSelectionRange(2, 3); };
  assert.equal(result.focus(), false);
  assert.deepEqual([h.editor.selectionStart, h.editor.selectionEnd], [2, 3]);
  assert.equal(result.focus(), false);
});
