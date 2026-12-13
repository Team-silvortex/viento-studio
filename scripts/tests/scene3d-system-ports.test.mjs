import { assertSpatialPorts } from './helpers/editor-spatial-ports.mjs';
import { createStudioAssembly } from '../../web/modules/app-studio-assembly.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createSceneSource } from '../../engine/editor-scene-source.mjs';
import { exclude } from './helpers/module-boundaries.mjs';

const copy = value => JSON.parse(JSON.stringify(value));
function systemFixture({ legacy = false, settings } = {}) {
  const mounts = [], refreshes = [], bindings = {};
  for (const [name, setup] of Object.entries({ world: 'setupWorldBrowser', build: 'setupProjectBuild', media: 'setupMediaEditor', project: 'setupProjectSettings', export: 'setupExport' })) bindings[setup] = ports => { mounts.push({ name, ports }); return { refresh: () => refreshes.push(name), setAvailable() {} }; };
  const setupStudioSystem = createStudioAssembly({ ...bindings,
    setupSettings: async () => settings,
    ...(!legacy ? { setupScene3DPreview: ports => { mounts.push({ name: 'scene3d', ports }); return { refresh: () => refreshes.push('scene3d') }; } } : {}) });
  return { mounts, refreshes, setup: setupStudioSystem };
}
function sourceFixture() {
  const state = { isEditing: true, isCreating: false, editInputMode: 'source', activeEditSource: 'documents/scenes/boxes.json' };
  let content = '\ufeff{"format":"viento-scene3d"}\r\n', busy = false, editable = true;
  state.activeEditPath = 'scene';
  const doc = { path: state.activeEditPath, sourcePath: state.activeEditSource };
  const documentSession = { token: 3, epoch: 7, baseline: { content, version: 'initial' } };
  const source = createSceneSource({
    readEditor: () => ({
      document: doc, source: state.activeEditSource, editPath: state.activeEditPath, editing: state.isEditing,
      creating: state.isCreating, mode: state.editInputMode, canEdit: editable, busy,
      loadToken: documentSession.token, draftEpoch: documentSession.epoch, content,
      baseline: documentSession.baseline, dirty: content !== documentSession.baseline.content,
    }),
    digest() { assert.fail('preview must not request an authoring digest'); },
  });
  return {
    state, doc, documentSession, source: source.getScene3DSourceSnapshot, flags: source.scene3DSourceContext,
    setContent(value) { content = value; documentSession.epoch++; }, setSilentContent(value) { content = value; },
    setBusy(value) { busy = value; }, setEditable(value) { editable = value; },
  };
}

test('3D assembly is optional and absent read-only ports leave all seven legacy areas unchanged', async () => {
  const h = systemFixture(), system = await h.setup(); assert.equal(h.mounts.some(item => item.name === 'scene3d'), false);
  const snapshot = copy(system.snapshot()); assert.equal(snapshot.initializedModules.length, 7); assert.equal(snapshot.plan.modules.find(item => item.id === 'org.viento.scene3d').active, false);
});
test('injected 3D ports mount an independent eighth module with only their read-only callbacks', async () => {
  const h = systemFixture(), getContext = () => 'context', getSource = async () => 'source';
  const system = await h.setup({ ports: { scene3d: { getContext, getSource } } }), mount = h.mounts.find(item => item.name === 'scene3d');
  assert.equal(mount.ports.getContext, getContext); assert.equal(mount.ports.getSource, getSource); assert.deepEqual(Object.keys(mount.ports).sort(), ['getContext', 'getSource']); assert.equal(Object.isFrozen(mount.ports), true);
  assert.equal(copy(system.snapshot()).initializedModules.at(-1), 'org.viento.scene3d');
});
test('optional readonly source navigation mounts without authoring ports and is captured before settings await', async () => {
  let release;
  const h = systemFixture({ settings: new Promise(resolve => { release = resolve; }) });
  const locateSource = () => 'selection only', getSource = () => 'readonly';
  const ports = { scene3d: { getSource, locateSource } }, pending = h.setup({ ports });
  ports.scene3d.locateSource = () => 'replacement'; release(); const system = await pending;
  const mount = h.mounts.find(item => item.name === 'scene3d');
  assert.equal(mount.ports.locateSource, locateSource); assert.equal(mount.ports.getSource, getSource);
  assert.equal(Object.isFrozen(mount.ports), true); assert.deepEqual(Object.keys(mount.ports).sort(), ['getSource', 'locateSource']);
  assert.equal(Object.hasOwn(mount.ports, 'applyDraft'), false);
  assert.equal(copy(system.snapshot()).initializedModules.length, 8);
  assert.equal(JSON.stringify(copy(system.snapshot())).includes('selection only'), false);
});
test('scene3d feature false disables only the optional new view and no renderer is mounted', async () => {
  const h = systemFixture(), system = await h.setup({ features: { scene3d: false }, ports: { scene3d: { getContext() {} } } });
  assert.equal(h.mounts.some(item => item.name === 'scene3d'), false); assert.equal(copy(system.snapshot()).initializedModules.length, 7);
});
test('legacy assembly adapter without the new setup binding still starts base editing', async () => {
  const h = systemFixture({ legacy: true }), system = await h.setup({ ports: { scene3d: {} } }); assert.equal(copy(system.snapshot()).initializedModules.length, 7);
});
test('source refresh reaches independent optional view through the root without exposing its controller', async () => {
  const h = systemFixture(), system = await h.setup({ ports: { scene3d: {} } }); system.refreshMedia(); assert.deepEqual(h.refreshes, ['media', 'scene3d']);
  assert.deepEqual(Object.keys(system).sort(), ['refreshMedia', 'snapshot', 'updateCapabilities', 'updateProject']);
});
test('3D port authority is captured before language initialization awaits', async () => {
  let release; const ready = new Promise(resolve => { release = resolve; }), h = systemFixture({ settings: ready });
  const original = () => 'original', ports = { scene3d: { getSource: original } }, pending = h.setup({ ports }); ports.scene3d.getSource = () => 'replacement'; release(); await pending;
  assert.equal(h.mounts.find(item => item.name === 'scene3d').ports.getSource, original);
});
test('registered 3D capability does not grant write or backend host authority and snapshots contain no source', async () => {
  const h = systemFixture(), system = await h.setup({ ports: { scene3d: { getSource: () => 'private raw source' } } });
  system.updateCapabilities({ semanticProjection: false, projectBuild: false, scenePreview: false });
  const value = copy(system.snapshot()); assert.equal(value.hostCapabilities.projectBuild, false); assert.equal(value.plan.capabilities.find(item => item.capability === 'scene.preview.scene3d').active, true); assert.equal(JSON.stringify(value).includes('private raw source'), false);
});
test('runtime read-only source snapshot retains saved bytes including BOM and CRLF', async () => {
  const h = sourceFixture(), source = copy(await h.source()); assert.deepEqual(source, { content: '\ufeff{"format":"viento-scene3d"}\r\n', sourcePath: 'documents/scenes/boxes.json', token: '3:7:1' });
  assert.deepEqual(Object.keys(h.flags()).sort(), ['busy', 'creating', 'editable', 'sourceJSON', 'sourcePath', 'sourceToken']);
});
test('unsaved raw editing advances the preview token without applying or saving source', async () => {
  const h = sourceFixture(); h.setContent('not yet valid JSON'); assert.equal((await h.source()).content, 'not yet valid JSON'); assert.equal((await h.source()).token, '3:8:1');
  assert.equal(h.state.isEditing, true); assert.equal(h.state.activeEditSource, 'documents/scenes/boxes.json');
});
test('silent source byte mutation invalidates a captured readonly snapshot without advancing the ordinary draft epoch', async () => {
  const h = sourceFixture(), pending = h.source(); h.setSilentContent('{"name":"changed without input"}'); const captured = await pending, context = h.flags();
  assert.notEqual(captured.token, context.sourceToken); assert.equal(h.documentSession.epoch, 7); assert.equal((await h.source()).content, '{"name":"changed without input"}');
});
test('source ownership cache is cleared on leaving the source session and replaced on path navigation', async () => {
  const h = sourceFixture(), first = await h.source(); h.state.editInputMode = 'fields'; h.flags(); h.state.editInputMode = 'source'; const reopened = await h.source(); assert.notEqual(first.token, reopened.token);
  h.doc.sourcePath = h.state.activeEditSource = 'documents/scenes/other.json';
  assert.notEqual((await h.source()).token, reopened.token);
  assert.equal(h.documentSession.epoch, 7);
});
test('creation, block editing, nonJSON, busy or disabled author mode cannot supply a preview snapshot', async () => {
  for (const change of [h => { h.state.isCreating = true; }, h => { h.state.isEditing = false; }, h => { h.state.editInputMode = 'fields'; }, h => { h.state.activeEditSource = 'documents/scene.md'; }, h => h.setBusy(true), h => h.setEditable(false)]) {
    const h = sourceFixture(); change(h); assert.equal(await h.source(), null);
  }
});
test('preview becomes unavailable when the selection or registered source no longer matches', async () => {
  for (const change of [
    h => { h.state.activeEditPath = 'other'; },
    h => { h.doc.sourcePath = 'documents/scenes/other.json'; },
    h => { h.state.activeEditSource = 'documents/scenes/other.json'; },
  ]) {
    const h = sourceFixture(), initial = await h.source();
    assert.equal(h.flags().editable, true);
    change(h);
    assert.equal(h.flags().editable, false);
    assert.equal(await h.source(), null);
    assert.notEqual(h.flags().sourceToken, initial.token);
  }
});
test('the runtime read-only 3D source functions have no composition, World, HTTP or Save calls', async () => {
  await exclude('engine/editor-scene-source.mjs', /^(?!engine\/)|editor-scene-operations|editor-save|world-build|scene-composition/);
  const source = await fs.readFile(new URL('../../engine/editor-scene-source.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /fetch\s*\(|\.request\s*\(|applyScene|prepareScene|saveEdit|setBusy\s*\(/);
  await assertSpatialPorts();
});
