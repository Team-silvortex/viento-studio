import { createStudioAssembly } from '../../web/modules/app-studio-assembly.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { sceneAuthoringHost } from '../../engine/scene-authoring-availability.mjs';

const copy = value => JSON.parse(JSON.stringify(value));
const id = name => `org.viento.${name}`;
const profile = (required = [], optional = []) => ({ format: 'viento-studio-profile', schemaVersion: 1,
  required: required.map(capability => typeof capability === 'string' ? { capability, apiVersion: 1 } : capability),
  optional: optional.map(capability => typeof capability === 'string' ? { capability, apiVersion: 1 } : capability) });
function deferred() { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }

// Use real registration and availability logic with explicit view doubles.
function fixture(options = {}) {
  const events = [], calls = new Map(), worldAvailability = [], buildAvailability = [], exports = [], mediaRefreshes = [];
  const controllers = {
    world: { setAvailable(...args) { worldAvailability.push(copy(args)); options.worldAvailable?.(...args); } },
    build: { setAvailable(...args) { buildAvailability.push(copy(args)); options.buildAvailable?.(...args); } },
    project: undefined,
    export: { exportAsset(...args) { assert.equal(this, controllers.export); exports.push(args); return options.exportResult ?? 'exported'; } },
    media: { refresh() { mediaRefreshes.push('refresh'); } },
  };
  const factories = {};
  for (const [name, binding] of Object.entries({ world: 'setupWorldBrowser', build: 'setupProjectBuild', project: 'setupProjectSettings',
    export: 'setupExport', media: 'setupMediaEditor', leselang: 'setupLeselangControl' })) factories[binding] = injected => {
    events.push(name); calls.set(name, [...(calls.get(name) || []), injected]);
    return Object.hasOwn(options.controllers || {}, name) ? options.controllers[name] : controllers[name];
  };
  const setupStudioSystem = createStudioAssembly({
    async setupSettings(injected) { events.push('settings-start'); calls.set('settings', [injected]);
      if (options.settingsReady) await options.settingsReady; events.push('settings-complete'); },
    ...factories, ...options.factories,
  });
  return { events, calls, controllers, worldAvailability, buildAvailability, exports, mediaRefreshes,
    setup: setupStudioSystem, snapshot: system => copy(system.snapshot()) };
}

test('settings finish before localized areas mount, with the document authority already host-owned', async () => {
  const gate = deferred(), h = fixture({ settingsReady: gate.promise }), settings = { storageKey: 'studio-language' };
  const pending = h.setup({ settings });
  assert.deepEqual(h.events, ['settings-start']); assert.equal(h.calls.get('settings')[0], settings);
  gate.resolve(); const system = await pending;
  assert.deepEqual(h.events, ['settings-start', 'settings-complete', 'world', 'build', 'project', 'export', 'media']);
  assert.deepEqual(h.snapshot(system).initializedModules, ['document', 'settings', 'world', 'build', 'project', 'export', 'media'].map(id));
});

test('a failed language initialization does not partly mount domain views', async () => {
  const gate = deferred(), h = fixture({ settingsReady: gate.promise }), pending = h.setup();
  gate.reject(new Error('Language store unavailable'));
  await assert.rejects(pending, /Language store unavailable/);
  assert.deepEqual(h.events, ['settings-start']);
});

test('each area receives only its own frozen options and unchanged author callbacks', async () => {
  const h = fixture(), ports = {};
  for (const name of ['world', 'build', 'project', 'export', 'media']) ports[name] = { marker: name, getContext: () => ({ sourceOwner: name }) };
  await h.setup({ ports });
  for (const name of Object.keys(ports)) {
    const received = h.calls.get(name)[0];
    assert.equal(received.marker, name); assert.equal(received.getContext, ports[name].getContext); assert.equal(Object.isFrozen(received), true);
    assert.equal(Object.hasOwn(received, 'controllers'), false); assert.equal(Object.hasOwn(received, 'world'), false);
  }
});

test('port configuration is captured before awaiting settings and caller mutation cannot replace source authority', async () => {
  const gate = deferred(), h = fixture({ settingsReady: gate.promise }), original = () => 'original-authority';
  const ports = { build: { applyCompositionDraft: original }, media: { getContext: original } }, pending = h.setup({ ports });
  ports.build.applyCompositionDraft = () => 'replacement'; ports.media = { getContext: () => 'replacement' };
  gate.resolve(); await pending;
  assert.equal(h.calls.get('build')[0].applyCompositionDraft, original); assert.equal(h.calls.get('media')[0].getContext, original);
});

test('the public system surface and snapshots never expose controllers, functions or source text', async () => {
  const h = fixture(), privateSource = 'secret unsaved author content';
  const system = await h.setup({ ports: { build: { getCompositionSource: () => privateSource } } });
  assert.deepEqual(Object.keys(system).sort(), ['refreshMedia', 'snapshot', 'updateCapabilities', 'updateProject']);
  assert.equal(Object.isFrozen(system), true); assert.equal(system.destroy, undefined); assert.equal(system.dispose, undefined);
  const snapshot = h.snapshot(system);
  assert.equal(snapshot.lifecycle, 'boot-only'); assert.equal(snapshot.hotReload, false);
  assert.equal(JSON.stringify(snapshot).includes(privateSource), false); assert.equal(Object.hasOwn(snapshot, 'controllers'), false);
});

test('editor activity only refreshes access in the mounted build view, without renewing capabilities', async () => {
  const calls = [];
  const h = fixture();
  h.controllers.build.refresh = () => calls.push('build');
  h.controllers.build.refreshEditorAccess = () => calls.push('access');
  const system = await h.setup({ ports: { build: {} } });
  const grants = h.buildAvailability.length;
  system.refreshMedia();
  assert.deepEqual(calls, ['access']);
  assert.equal(h.calls.get('build').length, 1);
  assert.equal(h.buildAvailability.length, grants);
});

test('World can request only the optional document review from the mounted exporter', async () => {
  const opened = [];
  for (const mode of ['enabled', 'disabled', 'missing']) {
    let review;
    const world = { setAvailable() {}, setDocumentExport(handler) { review = handler; } };
    const provider = { exportDocument(request) { assert.equal(this, provider); opened.push(request); } };
    const h = fixture({ controllers: { world, export: mode === 'missing' ? {} : provider } });
    await h.setup({ features: { export: mode !== 'disabled' } });
    if (mode === 'enabled') {
      assert.notEqual(review, provider.exportDocument);
      review('saved request');
    } else assert.equal(review, undefined);
  }
  assert.deepEqual(opened, ['saved request']);
});

test('media receives the declared export provider rather than a caller-supplied sibling override', async () => {
  const h = fixture({ exportResult: { saved: true } }); let forgedCalls = 0;
  await h.setup({ ports: { media: { exportAsset() { forgedCalls++; } } } });
  const media = h.calls.get('media')[0], result = media.exportAsset('asset-id', { format: 'original' });
  assert.deepEqual(result, { saved: true }); assert.deepEqual(h.exports, [['asset-id', { format: 'original' }]]); assert.equal(forgedCalls, 0);
  assert.notEqual(media.exportAsset, h.controllers.export.exportAsset);
});

test('disabling export leaves reference editing active and gives media no phantom export provider', async () => {
  const h = fixture(), inserted = [], insertText = value => inserted.push(value);
  const system = await h.setup({ features: { export: false }, ports: { media: { insertText, exportAsset() { assert.fail('Undeclared provider'); } } } });
  assert.equal(h.calls.has('export'), false); assert.equal(h.calls.has('media'), true);
  const media = h.calls.get('media')[0]; assert.equal(Object.hasOwn(media, 'exportAsset'), false); media.insertText('![portrait](resource:uuid)');
  assert.deepEqual(inserted, ['![portrait](resource:uuid)']);
  const snapshot = h.snapshot(system); assert.equal(snapshot.plan.modules.find(module => module.id === id('export')).active, false);
  assert.equal(snapshot.plan.capabilities.find(item => item.capability === 'resource.reference').active, true);
});

test('an exporter without an asset provider does not disable or invent the optional media service', async () => {
  const h = fixture({ controllers: { export: {} } }); await h.setup();
  assert.equal(h.calls.has('media'), true); assert.equal(Object.hasOwn(h.calls.get('media')[0], 'exportAsset'), false);
});

test('disabling project settings does not disable the document, world or build modules', async () => {
  const h = fixture(), system = await h.setup({ features: { project: false } }), snapshot = h.snapshot(system);
  assert.equal(h.calls.has('project'), false); assert.equal(h.calls.has('world'), true); assert.equal(h.calls.has('build'), true);
  assert.equal(snapshot.plan.modules.find(module => module.id === id('document')).active, true);
  assert.equal(snapshot.plan.modules.find(module => module.id === id('project')).reason, 'disabled');
});

test('disabling media leaves package exporting available and refresh performs no hidden media setup', async () => {
  const h = fixture(), system = await h.setup({ features: { media: false } });
  system.refreshMedia(); assert.equal(h.calls.has('media'), false); assert.equal(h.calls.has('export'), true); assert.deepEqual(h.mediaRefreshes, []);
  assert.equal(h.snapshot(system).plan.capabilities.find(item => item.capability === 'resource.package').active, true);
});

test('all legacy optional features may be disabled while base source and execution views stay assembled', async () => {
  const h = fixture(), system = await h.setup({ features: { project: false, export: false, media: false } });
  assert.deepEqual(h.snapshot(system).initializedModules, ['document', 'settings', 'world', 'build'].map(id));
  assert.equal(h.snapshot(system).plan.modules.filter(module => module.active).length, 4);
});

test('module assembly does not grant host World writes, execution or preview availability', async () => {
  const h = fixture(), system = await h.setup(); system.updateProject({ studioProfile: profile(['world.commands', 'backend.execution']) });
  assert.equal(h.snapshot(system).plan.satisfied, true);
  assert.deepEqual(h.worldAvailability.at(-1), [false, []]); assert.deepEqual(h.buildAvailability.at(-1), [false, [], { scenePreview: false, sceneAnimationPreview: false, sceneBehaviorDirectory: false }]);
});

test('World access, execution and scene preview are independent host capabilities', async () => {
  const h = fixture(), system = await h.setup();
  system.updateCapabilities({ semanticProjection: true, semanticCommands: ['scene.create'], projectBuild: false, scenePreview: true });
  assert.deepEqual(h.worldAvailability.at(-1), [true, ['scene.create']]);
  assert.deepEqual(h.buildAvailability.at(-1), [false, ['scene.create'], { scenePreview: true, sceneAnimationPreview: false, sceneBehaviorDirectory: false }]);
  system.updateCapabilities({ semanticProjection: false, semanticCommands: [], projectBuild: true, scenePreview: false });
  assert.deepEqual(h.worldAvailability.at(-1), [false, []]); assert.deepEqual(h.buildAvailability.at(-1), [true, [], { scenePreview: false, sceneAnimationPreview: false, sceneBehaviorDirectory: false }]);
});

test('host capability refresh fails closed for non-booleans and revokes previous grants', async () => {
  const h = fixture(), system = await h.setup();
  system.updateCapabilities({ semanticProjection: true, semanticCommands: ['scene.update'], projectBuild: true, scenePreview: true });
  system.updateCapabilities({ semanticProjection: 'true', semanticCommands: 'scene.update', projectBuild: 1, scenePreview: 'yes' });
  assert.deepEqual(h.snapshot(system).hostCapabilities, { leselangControl: false, semanticProjection: false, semanticCommands: [], projectBuild: false, scenePreview: false, sceneAnimationPreview: false, sceneBehaviorDirectory: false });
  assert.deepEqual(h.worldAvailability.at(-1), [false, []]); assert.deepEqual(h.buildAvailability.at(-1), [false, [], { scenePreview: false, sceneAnimationPreview: false, sceneBehaviorDirectory: false }]);
});

test('World keeps its own launcher and per-command authoring offers when Build is not mounted', async () => {
  const shared = {}, observed = [];
  const h = fixture({ factories: { setupSceneAuthorTools: () => shared },
    controllers: { world: { setSceneAuthoring(rows) { observed.push(rows); } } } });
  const system = await h.setup({ features: { build: false } });
  const host = { ...sceneAuthoringHost(), projectBuild: false, sceneAnimationCreation: false };
  system.updateCapabilities(host);
  host.sceneAnimationCreation = true;
  system.updateProject({ studioProfile: profile(['scene.authoring.animation-creation']) });
  assert.equal(h.calls.has('build'), false);
  assert.equal(h.calls.get('world')[0].sceneAuthorTools, shared);
  assert.equal(h.snapshot(system).plan.satisfied, true);
  assert.equal(h.snapshot(system).plan.requests[0].moduleId, id('world'));
  assert.deepEqual(copy(observed.at(-1)).filter(row => row.reason), [{ command: 'animation.create', reason: 'service-unavailable' }]);
  system.updateCapabilities(host);
  assert.ok(observed.at(-1).every(row => row.reason === null));
  observed.at(-1)[0].reason = 'forged';
  assert.equal(h.snapshot(system).hostCapabilities.sceneAuthoring[0].reason, null);
});

test('World and Build share dialogs but cannot enable a missing inspection service', async () => {
  const shared = {}, h = fixture({ factories: { setupSceneAuthorTools: () => shared } });
  const system = await h.setup();
  system.updateCapabilities({ ...sceneAuthoringHost(), projectBuild: true, sceneBehaviorCreation: false });
  assert.equal(h.calls.get('world')[0].sceneAuthorTools, h.calls.get('build')[0].sceneAuthorTools);
  assert.equal(h.buildAvailability.at(-1)[1].includes('behavior.create'), false);
  assert.equal(h.buildAvailability.at(-1)[1].includes('physics2d.create'), true);
});

test('command arrays are isolated from the caller and every receiving area', async () => {
  const h = fixture({ worldAvailable(_available, commands) { commands.push('world-only-mutation'); } });
  const system = await h.setup(), commands = ['scene.create', null, 'scene.update', 17];
  system.updateCapabilities({ semanticProjection: true, semanticCommands: commands, projectBuild: true, scenePreview: true });
  assert.deepEqual(h.buildAvailability.at(-1)[1], ['scene.create', 'scene.update']);
  assert.deepEqual(commands, ['scene.create', null, 'scene.update', 17]);
  assert.deepEqual(h.snapshot(system).hostCapabilities.semanticCommands, ['scene.create', 'scene.update']);
});

test('snapshot mutation cannot change future module plans or capability delivery', async () => {
  const h = fixture(), system = await h.setup();
  system.updateCapabilities({ semanticProjection: true, semanticCommands: ['scene.update'] });
  const snapshot = system.snapshot(); snapshot.hostCapabilities.semanticCommands.push('fake'); snapshot.plan.modules[0].active = false;
  snapshot.initializedModules.length = 0;
  system.updateProject({ studioProfile: profile(['document.edit']) });
  assert.deepEqual(h.worldAvailability.at(-1), [true, ['scene.update']]);
  assert.equal(h.snapshot(system).plan.modules[0].active, true); assert.equal(h.snapshot(system).initializedModules.length, 7);
});

test('a future required 3D request reports the missing capability without unmounting current authoring', async () => {
  const h = fixture(), system = await h.setup(); system.updateProject({ studioProfile: profile(['scene.representation.scene4d', 'document.edit']) });
  const snapshot = h.snapshot(system);
  assert.equal(snapshot.plan.satisfied, false); assert.equal(snapshot.plan.requests[0].status, 'missing');
  assert.equal(snapshot.plan.requests[1].status, 'supported'); assert.equal(snapshot.plan.modules.filter(module => module.id !== 'org.viento.scene-composition-create' && module.id !== id('scripts') && module.id !== id('scene3d') && module.id !== 'org.viento.scene3d-transforms' && module.id !== 'org.viento.scene3d-objects' && module.id !== 'org.viento.scene3d-environment' && module.id !== 'org.viento.scene3d-properties' && module.id !== 'org.viento.scene3d-translation' && module.id !== 'org.viento.scene3d-alignment' && module.id !== 'org.viento.scene3d-distribution' && module.id !== 'org.viento.scene3d-copy' && module.id !== 'org.viento.scene3d-removal' && module.id !== 'org.viento.scene-behaviors' && module.id !== 'org.viento.scene-audio' && module.id !== 'org.viento.scene-animation' && module.id !== 'org.viento.scene-physics2d' && module.id !== 'org.viento.leselang-control').every(module => module.active), true);
  assert.equal(snapshot.plan.capabilities.find(item => item.capability === 'scene.authoring.composition2d').active, true);
  assert.equal(h.calls.get('build').length, 1);
});

test('optional missing or unsupported capabilities remain diagnostics and never imply Rust author compilation', async () => {
  const h = fixture(), system = await h.setup(); system.updateProject({ studioProfile: profile(['document.read'], ['behavior.rust', { capability: 'language.json', apiVersion: 2 }]) });
  const snapshot = h.snapshot(system);
  assert.equal(snapshot.plan.satisfied, true); assert.deepEqual(snapshot.plan.requests.map(request => request.status), ['supported', 'missing', 'version_unsupported']);
  assert.deepEqual(snapshot.plan.diagnostics.map(item => item.severity), ['warning', 'warning']);
  assert.equal(snapshot.plan.capabilities.some(item => item.capability === 'behavior.rust'), false);
});

test('a disabled requested module is inactive while its independent sibling still supports author resources', async () => {
  const h = fixture(), system = await h.setup({ features: { export: false } });
  system.updateProject({ studioProfile: profile(['resource.package', 'resource.reference']) });
  const snapshot = h.snapshot(system);
  assert.equal(snapshot.plan.satisfied, false); assert.deepEqual(snapshot.plan.requests.map(request => request.status), ['inactive', 'supported']);
  assert.equal(snapshot.plan.modules.find(module => module.id === id('media')).active, true); assert.equal(h.calls.has('media'), true);
});

test('malformed project profiles report a local diagnostic and preserve the already mounted editor', async () => {
  const h = fixture(), system = await h.setup(); const mounted = [...h.events];
  system.updateProject({ studioProfile: { format: 'unknown-profile', schemaVersion: 7 } });
  const snapshot = h.snapshot(system);
  assert.equal(snapshot.plan.satisfied, false); assert.equal(snapshot.plan.diagnostics[0].code, 'studio_profile_invalid');
  assert.equal(snapshot.plan.modules.find(module => module.id === 'org.viento.scene3d-translation').active, false);
  assert.equal(snapshot.plan.modules.find(module => module.id === 'org.viento.scene3d-alignment').active, false);
  assert.equal(snapshot.plan.modules.filter(module => module.id !== 'org.viento.scene-composition-create' && module.id !== id('scripts') && module.id !== id('scene3d') && module.id !== 'org.viento.scene3d-transforms' && module.id !== 'org.viento.scene3d-objects' && module.id !== 'org.viento.scene3d-environment' && module.id !== 'org.viento.scene3d-properties' && module.id !== 'org.viento.scene3d-translation' && module.id !== 'org.viento.scene3d-alignment' && module.id !== 'org.viento.scene3d-distribution' && module.id !== 'org.viento.scene3d-copy' && module.id !== 'org.viento.scene3d-removal' && module.id !== 'org.viento.scene-behaviors' && module.id !== 'org.viento.scene-audio' && module.id !== 'org.viento.scene-animation' && module.id !== 'org.viento.scene-physics2d' && module.id !== 'org.viento.leselang-control').every(module => module.active), true); assert.deepEqual(h.events, mounted);
});

test('an explicitly null profile is invalid while an absent profile remains legacy, without rewriting author data', async () => {
  const h = fixture(), system = await h.setup(), workspace = { studioProfile: null, title: 'Author project' }, before = copy(workspace);
  system.updateProject(workspace);
  assert.equal(h.snapshot(system).plan.satisfied, false);
  assert.equal(h.snapshot(system).plan.diagnostics[0].code, 'studio_profile_invalid'); assert.deepEqual(workspace, before);
  assert.equal(h.snapshot(system).plan.modules.filter(module => module.id !== 'org.viento.scene-composition-create' && module.id !== id('scripts') && module.id !== id('scene3d') && module.id !== 'org.viento.scene3d-transforms' && module.id !== 'org.viento.scene3d-objects' && module.id !== 'org.viento.scene3d-environment' && module.id !== 'org.viento.scene3d-properties' && module.id !== 'org.viento.scene3d-translation' && module.id !== 'org.viento.scene3d-alignment' && module.id !== 'org.viento.scene3d-distribution' && module.id !== 'org.viento.scene3d-copy' && module.id !== 'org.viento.scene3d-removal' && module.id !== 'org.viento.scene-behaviors' && module.id !== 'org.viento.scene-audio' && module.id !== 'org.viento.scene-animation' && module.id !== 'org.viento.scene-physics2d' && module.id !== 'org.viento.leselang-control').every(module => module.active), true);
  system.updateProject({ title: 'Legacy project' });
  assert.equal(h.snapshot(system).plan.satisfied, true); assert.deepEqual(h.snapshot(system).plan.diagnostics, []);
});

test('a future profile schema preserves authored requests and assembled modules with a local invalid diagnostic', async () => {
  const h = fixture(), system = await h.setup(), workspace = { studioProfile: { ...profile(['scene.representation.scene4d']), schemaVersion: 2 } };
  const before = copy(workspace), initialized = h.snapshot(system).initializedModules;
  system.updateProject(workspace);
  const snapshot = h.snapshot(system);
  assert.equal(snapshot.plan.diagnostics[0].code, 'studio_profile_invalid');
  assert.equal(snapshot.plan.modules.find(module => module.id === 'org.viento.scene3d-translation').active, false);
  assert.equal(snapshot.plan.modules.find(module => module.id === 'org.viento.scene3d-alignment').active, false); assert.deepEqual(workspace, before);
  assert.deepEqual(snapshot.initializedModules, initialized); assert.equal(snapshot.plan.modules.filter(module => module.id !== 'org.viento.scene-composition-create' && module.id !== id('scripts') && module.id !== id('scene3d') && module.id !== 'org.viento.scene3d-transforms' && module.id !== 'org.viento.scene3d-objects' && module.id !== 'org.viento.scene3d-environment' && module.id !== 'org.viento.scene3d-properties' && module.id !== 'org.viento.scene3d-translation' && module.id !== 'org.viento.scene3d-alignment' && module.id !== 'org.viento.scene3d-distribution' && module.id !== 'org.viento.scene3d-copy' && module.id !== 'org.viento.scene3d-removal' && module.id !== 'org.viento.scene-behaviors' && module.id !== 'org.viento.scene-audio' && module.id !== 'org.viento.scene-animation' && module.id !== 'org.viento.scene-physics2d' && module.id !== 'org.viento.leselang-control').every(module => module.active), true);
});

test('moving between additive profiles and a legacy project changes only plan diagnostics', async () => {
  const h = fixture(), system = await h.setup(), initial = [...h.events];
  system.updateProject({ studioProfile: profile(['scene.representation.scene4d']) });
  system.updateProject({ studioProfile: profile(['project.templates', 'language.markdown']) });
  system.updateProject({ title: 'Legacy author workspace' });
  const snapshot = h.snapshot(system);
  assert.equal(snapshot.plan.satisfied, true); assert.deepEqual(snapshot.plan.requests, []); assert.deepEqual(snapshot.plan.diagnostics, []);
  assert.deepEqual(h.events, initial); assert.equal(snapshot.lifecycle, 'boot-only');
});

test('refresh affects only the mounted media controller and does not remount any functional area', async () => {
  const h = fixture(), system = await h.setup(), initial = [...h.events];
  system.refreshMedia(); system.refreshMedia(); system.updateCapabilities({}); system.updateProject({});
  assert.deepEqual(h.mediaRefreshes, ['refresh', 'refresh']); assert.deepEqual(h.events, initial);
});

test('assembly and metadata refresh preserve injected source callbacks without invoking ordinary Save', async () => {
  const h = fixture(); let invoked = 0; const sourceCallback = () => { invoked++; };
  const ports = { build: { applyCompositionDraft: sourceCallback, applySceneDraft: sourceCallback },
    world: { applied: sourceCallback }, project: { applied: sourceCallback }, export: { applied: sourceCallback },
    media: { replaceSource: sourceCallback, insertText: sourceCallback, changed: sourceCallback } };
  const system = await h.setup({ ports }); system.updateCapabilities({ semanticProjection: true, projectBuild: true, scenePreview: true });
  system.updateProject({ studioProfile: profile(['document.edit', 'resource.reference']) });
  assert.equal(invoked, 0); assert.equal(h.calls.get('build')[0].applySceneDraft, sourceCallback);
  assert.equal(h.calls.get('media')[0].replaceSource, sourceCallback);
});

test('settings fallback is used once and the explicit runtime settings remain authoritative', async () => {
  const fallback = { preferredLanguage: 'ja' }, h = fixture(); await h.setup({ ports: { settings: fallback } });
  assert.equal(h.calls.get('settings')[0], fallback);
  const explicit = { preferredLanguage: 'en' }, other = fixture(), system = await other.setup({ settings: explicit, ports: { settings: fallback } });
  system.updateProject({}); system.updateCapabilities({}); assert.equal(other.calls.get('settings')[0], explicit);
  assert.equal(other.calls.get('settings').length, 1);
});


test('behavior directory reads are an explicit host grant independent of relationship writes', async () => {
  const h = fixture(), system = await h.setup();
  system.updateCapabilities({ projectBuild: true, sceneBehaviorDirectory: true });
  assert.deepEqual(h.buildAvailability.at(-1), [true, [], { scenePreview: false, sceneAnimationPreview: false, sceneBehaviorDirectory: true }]);
  assert.equal(h.snapshot(system).hostCapabilities.sceneBehaviorDirectory, true);
  system.updateCapabilities({ projectBuild: true, sceneBehaviorDirectory: 'true', semanticCommands: ['relation.add'] });
  assert.deepEqual(h.buildAvailability.at(-1), [true, ['relation.add'], { scenePreview: false, sceneAnimationPreview: false, sceneBehaviorDirectory: false }]);
});

test('saved scene animation preview requires both its module and explicit host grants without granting writes', async () => {
  for (const [ports,features,expected] of [[{}, {}, false],[{sceneAnimation:{}}, {}, true],[{sceneAnimation:{}}, {sceneAnimation:false}, false]]) {
    const h=fixture({ factories: { setupSceneAnimation: () => ({}) } }),system=await h.setup({ports,features});system.updateCapabilities({scenePreview:true,sceneAnimationPreview:true});
    assert.equal(h.buildAvailability.at(-1)[2].sceneAnimationPreview,expected);assert.equal(h.buildAvailability.at(-1)[0],false);assert.deepEqual(h.buildAvailability.at(-1)[1],[]);
    system.updateCapabilities({scenePreview:false,sceneAnimationPreview:true});assert.equal(h.buildAvailability.at(-1)[2].sceneAnimationPreview,false);
    system.updateCapabilities({scenePreview:true,sceneAnimationPreview:'true'});assert.equal(h.buildAvailability.at(-1)[2].sceneAnimationPreview,false);
    assert.equal(h.snapshot(system).plan.modules.length,24);assert.equal(h.snapshot(system).plan.capabilities.length,46);
  }
});


test('Leselang mounts through independent frozen ports and live module plus host grants without receiving a World sibling controller', async () => {
  let refreshes = 0;
  const h = fixture({ controllers: { leselang: { refresh() { refreshes++; } } } });
  const context = { available: true, sourceToken: 'saved:1', dirty: false }, request = () => {};
  const system = await h.setup({ ports: { leselang: { getContext: () => context, request } } });
  const received = h.calls.get('leselang')[0];
  assert.equal(Object.isFrozen(received), true); assert.equal(received.request, request);
  assert.equal(Object.hasOwn(received, 'world'), false); assert.equal(received.getContext().available, false);
  for (const [grant, expected] of [[true, true], ['true', false], [undefined, false], [false, false], [true, true]]) {
    system.updateCapabilities({ leselangControl: grant });
    assert.equal(received.getContext().available, expected);
  }
  context.available = false; assert.equal(received.getContext().available, false);
  const count = refreshes; system.refreshMedia(); assert.equal(refreshes, count + 1);
  assert.equal(h.calls.get('leselang').length, 1);
  const disabled = fixture(), base = await disabled.setup({ features: { leselang: false }, ports: { leselang: { request } } });
  assert.equal(disabled.calls.has('leselang'), false);
  assert.equal(base.snapshot().plan.modules.find(item => item.id === 'org.viento.leselang-control').active, false);
  assert.equal(disabled.calls.has('world'), true);
});


test('assembly input-map return is composed only through declared local ports and never exposes sibling controllers', async () => {
  let inputPorts, navigation, buildPorts; const calls = [], ticket = Object.freeze({});
  const input = { openCreate(request) { calls.push(['create', request]); return true; }, refresh() {} };
  const build = { setAvailable() {}, suspendAssemblyForInputMap() { calls.push(['suspend']); return ticket; },
    resumeAssemblyFromInputMap(received, request) { calls.push(['resume', received, request]); return true; },
    discardAssemblyInputMap(received) { calls.push(['discard', received]); return true; } };
  const getContext = () => ({ workspaceId: 'fixture' }), h = fixture({ controllers: { build }, factories: {
    setupInputMap(ports) { inputPorts = ports; return input; },
    setupAssemblyInputMapReturn(ports) { navigation = ports; return { request() { calls.push(['request']); return true; }, refresh() {} }; },
  } });
  await h.setup({ ports: { inputMap: { marker: 'input', getContext, assemblyReturn: { getContext } }, build: { requestInputMapCreation() { assert.fail('Untrusted sibling callback'); } } } });
  buildPorts = h.calls.get('build')[0]; assert.equal(inputPorts.getContext, getContext); assert.equal(Object.hasOwn(inputPorts, 'assemblyReturn'), false);
  assert.equal(buildPorts.requestInputMapCreation(), true); assert.equal(navigation.openInputMap({ marker: 'explicit' }), true);
  assert.equal(navigation.suspendAssembly(), ticket); assert.equal(navigation.resumeAssembly(ticket, { marker: 'guard' }), true); assert.equal(navigation.discardAssembly(ticket), true);
  assert.deepEqual(calls.map(row => row[0]), ['request', 'create', 'suspend', 'resume', 'discard']);
  assert.equal(Object.hasOwn(inputPorts, 'build'), false); assert.equal(Object.hasOwn(navigation, 'controllers'), false);
});

test('without the input-map return host the build receives no caller-forged navigation callback', async () => {
  const h = fixture(); await h.setup({ ports: { build: { requestInputMapCreation() { assert.fail('Undeclared navigation'); } } } });
  assert.equal(Object.hasOwn(h.calls.get('build')[0], 'requestInputMapCreation'), false);
});

test('World receives a review port only while the local Build module and host are enabled', async () => {
  let port, opened;
  const world = { setBuildReview(value) { port = value; } };
  const build = { openReview(value) { assert.equal(this, build); opened = value; return true; } };
  const h = fixture({ controllers: { world, build } });
  const system = await h.setup();
  system.updateCapabilities({ semanticProjection: true, projectBuild: true });
  const selection = { objectId: 'scene' };
  assert.equal(port(selection), true); assert.equal(opened, selection);
  system.updateCapabilities({ semanticProjection: true, projectBuild: false });
  assert.equal(port, null);
  const disabled = await fixture({ controllers: { world, build } }).setup({ features: { build: false } });
  disabled.updateCapabilities({ semanticProjection: true, projectBuild: true });
  assert.equal(port, null);
});

test('property suggestions require both Studio features, a host grant and a live clean editable source', async () => {
  const context = { available: true, editable: true, sourceToken: 'document:1' };
  const control = { getContext: () => context, request: () => {} };
  const h = fixture(), system = await h.setup({ ports: { leselang: control } });
  const port = h.calls.get('world')[0].propertyDraft;
  assert.equal(port.mode, 'manual');
  assert.ok(Object.isFrozen(port));
  const all = { semanticProjection: true, semanticCommands: ['property.set'], leselangControl: true, leselangPropertyDraft: true };
  assert.equal(port.available(), false);
  for (const key of Object.keys(all)) {
    const partial = { ...all }; delete partial[key];
    system.updateCapabilities(partial);
    assert.equal(port.available(), false);
  }
  system.updateCapabilities(all);
  assert.equal(port.available(), true);
  for (const [key, value] of Object.entries({ available: false, editable: false, dirty: true, creating: true, busy: true, sourceToken: null })) {
    const previous = context[key];
    context[key] = value;
    assert.equal(port.available(), false);
    context[key] = previous;
  }
  const disabled = fixture();
  await disabled.setup({ features: { leselang: false }, ports: { leselang: control } });
  assert.ok(!disabled.calls.get('world')[0].propertyDraft);
});

test('Studio exposes only the selected field port and rechecks editor ownership before a delayed provider reply', async () => {
  const gate = deferred(), entered = deferred(), calls = [];
  const context = { available: true, editable: true, sourceToken: 'document:1' };
  const control = { getContext: () => context,
    request: async command => {
      calls.push(command);
      const { propertyDraftOperations } = await import('../../engine/leselang-property-draft.mjs');
      return { status: 'ready', target: command.target, scope: command.scope, kind: 'string',
        operations: propertyDraftOperations(false) };
    },
    modelLabel: 'Example · Local',
    requestModel(card, options) { entered.resolve({ card, options }); return gate.promise; } };
  const h = fixture();
  const system = await h.setup({ ports: { leselang: control } });
  system.updateCapabilities({ semanticProjection: true, semanticCommands: ['property.set'], leselangControl: true, leselangPropertyDraft: true });
  const world = h.calls.get('world')[0], consolePorts = h.calls.get('leselang')[0], port = world.propertyDraft;
  assert.ok(!world.request && !world.requestModel && !consolePorts.requestModel);
  assert.equal(consolePorts.modelLabel, undefined);
  assert.deepEqual(Object.keys(port).sort(), ['available', 'create', 'mode', 'modelLabel']);
  assert.equal(port.modelLabel, 'Example · Local');
  assert.equal(port.mode, 'model');
  const rev = 'sha256:' + '0'.repeat(64);
  const target = { worldId: 'private-world', objectId: 'private-object', baseRevision: rev,
    sourceRevision: rev, objectRevision: rev, propertyPath: '/properties/field-0' };
  const task = port.create({ target, goal: 'Shorten the title.', current: () => true });
  const pending = task.run();
  const { card, options } = await entered.promise;
  assert.doesNotMatch(JSON.stringify(card), /private-|field-0|sha256/);
  assert.deepEqual(Object.keys(options).sort(), ['onProgress', 'signal']);
  context.sourceToken = 'document:2';
  gate.resolve({ finish: 'complete', text: 'fn main() = studio.draft.replace(value: "Short")' });
  await assert.rejects(pending, { errorCode: 'leselang_handoff_stale' });
  assert.deepEqual(calls.map(c => [c.action, c.scope, c.step]), [['run', 'property-draft', 'inspect']]);
});

test('the assistant waits for the project, keeps discussion separate and delegates field picking to the mounted World', async () => {
  let assistant, ready = false, picks = 0, consoleRequests = 0;
  const attachField = () => {};
  const setupStudioAssistant = ports => { assistant = ports; return { refresh() {}, attachField }; };
  const h = fixture({ factories: { setupStudioAssistant } });
  const context = { available: true, dirty: true, editable: true, sourceToken: 'document' };
  const talk = { getContext: () => ({ available: true, sourceToken: 3 }), request() {} };
  const leselang = { getContext: () => context, request() { consoleRequests++; }, discussion: talk };
  const system = await h.setup({ ports: { leselang, world: { isProjectReady: () => ready } } });
  h.controllers.world.canChooseAssistantField = () => !context.dirty;
  h.controllers.world.chooseAssistantField = back => { picks++; back(); return true; };
  const grants = { semanticProjection: true, semanticCommands: ['property.set'], leselangControl: true,
    leselangAssistant: true, leselangPropertyDraft: true };
  system.updateCapabilities(grants);
  assert.equal(assistant.discussion.enabled(), false);
  ready = true;
  system.updateProject({ id: 'first' });
  const world = h.calls.get('world')[0], consolePorts = h.calls.get('leselang')[0];
  assert.equal(assistant.discussion.available(), true);
  assert.equal(assistant.discussion.owner(), 3);
  assert.equal(world.propertyDraft.available(), false);
  assert.equal(world.attachAssistant, attachField);
  assert.equal(assistant.canPick(), false);
  assert.ok(!world.discussion && !world.requestModel && !consolePorts.discussion && !consolePorts.requestModel);
  context.dirty = false;
  assert.equal(world.propertyDraft.available(), true);
  assert.equal(assistant.canPick(), true);
  let returned = 0;
  assert.equal(assistant.pick(() => { returned++; }), true);
  assert.equal(picks, 1);
  assert.equal(returned, 1);
  system.updateCapabilities({ ...grants, leselangAssistant: false });
  assert.equal(assistant.discussion.available(), false);
  assert.equal(world.propertyDraft.available(), true);
  assert.equal(consoleRequests, 0);
  const hidden = fixture({ factories: { setupStudioAssistant() { assert.fail('Disabled module must not mount'); } } });
  await hidden.setup({ features: { leselang: false }, ports: { leselang } });
});

test('the picker and template visit receive independent capabilities without exposing host code', async () => {
  const { createAssistantModels } = await import('../../engine/assistant-models.mjs');
  const modelCatalog = createAssistantModels([{ id: 'demo', label: 'Offline', models: [
    { id: 'small', label: 'Small', requestModel() { assert.fail('Driver called during boot'); } }] }]);
  let assistant;
  const h = fixture({ factories: { setupStudioAssistant(ports) { assistant = ports; return { refresh() {} }; } } });
  const capture = () => {};
  const fields = { getContext: () => ({ available: true, editable: true, localInputs: true, sourceToken: 'one' }), request() {}, capture };
  const leselang = { ...fields, workload: fields, modelCatalog };
  delete leselang.capture;
  const system = await h.setup({ ports: { leselang } });
  const grants = { leselangControl: true, leselangAssistant: true, leselangWorkload: true };
  system.updateCapabilities(grants);
  assert.equal(assistant.template.available(), true);
  assert.equal(assistant.captureWorkload, capture);
  assert.equal(assistant.template.canBindInputs(), false);
  system.updateCapabilities({ ...grants, leselangWorkloadInputs: true });
  assert.equal(assistant.template.canBindInputs(), true);
  for (const port of [h.calls.get('world')[0], h.calls.get('leselang')[0], assistant.discussion, assistant.template]) {
    for (const key of ['requestModel', 'modelCatalog', 'workload', 'resolve', 'captureWorkload']) assert.equal(port[key], undefined);
  }
  assert.equal(assistant.template.models, modelCatalog.choices);
  assert.equal(assistant.discussion.mode, 'manual');
  system.updateCapabilities({ ...grants, leselangWorkload: false });
  assert.equal(assistant.template.available(), false);
  assert.equal(assistant.discussion.available(), true);
});
