import { GODOT_ACTION_SCENE_RESTART_SCRIPT as restartSource } from '../../engine/godot-scene-restart-script.mjs';
import { discoverGodotSceneRestartParameterContract as restartContract } from '../../engine/godot-scene-restart-parameters.mjs';
import { GODOT_ACTION_SCENE_RETRY_SCRIPT as retrySource } from '../../engine/godot-scene-retry-script.mjs';
import { discoverGodotSceneRetryParameterContract as retryContract } from '../../engine/godot-scene-retry-parameters.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createHash, webcrypto } from 'node:crypto';
import '../adapters/node-studio-core.mjs';
import { dialogHarness, flushDialogs } from './dialog-harness.mjs';
import { setupSceneBehaviorCreateMenu } from '../../web/modules/app-scene-behavior-create-menu.js';
import { discoverGodotProjectMenuParameterContract } from '../../engine/godot-project-menu-parameters.mjs';
import { GODOT_PROJECT_MENU_SCRIPT } from '../../engine/godot-project-menu-script.mjs';
import { createSceneBehaviorCreationDraft } from '../../engine/scene-behavior-create-plan.mjs';
import { applySceneBehaviorCreateParameterSources } from '../../engine/scene-behavior-create-parameters.mjs';
import { SCENE_BEHAVIOR_LIMITS } from '../../engine/scene-behaviors.mjs';
import en from '../../web/i18n/en.js';
import ja from '../../web/i18n/ja.js';

const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const revision = value => 'sha256:' + createHash('sha256').update(value).digest('hex');
const worldId = 'world:' + 'a'.repeat(64), copy = value => JSON.parse(JSON.stringify(value));
const scene = () => ({ objectId: id(1), sourcePath: 'documents/scenes/menu.json', sourceRevision: revision('scene') });
const origin = () => ({ worldId, baseRevision: revision('world'), scene: { ...scene(), objectRevision: revision('scene-record') } });
const contract = () => copy(discoverGodotProjectMenuParameterContract(GODOT_PROJECT_MENU_SCRIPT));
const named = (n, name, sourcePath) => ({ objectId: id(n), name, sourcePath, sourceRevision: revision(sourcePath) });
const menu = target => '[\r\n { "id":"start", "label":"开始 <b>", "command":"scene", "targetSceneId":' + JSON.stringify(target || id(2)).replace('"0', '"\\u0030') + ' },\r\n {"id":"resume","label":"继续","command":"finish"}\r\n]';
const parameters = target => '\uFEFF{\r\n "title":"Keep\\u0020title", "display_mode":"scene", "items_json" : ' + JSON.stringify(menu(target)) + ', "number":1e2,"zero":-0,"note":"😀\\r\\n\\u0061"\r\n}\r\n';
function directory(assemblyObjectId = null) {
  const assemblies = [named(20, 'Main <b>', 'documents/projects/main.json'), named(21, 'Practice', 'documents/projects/practice.json')];
  return { format: 'viento-scene-behavior-reference-directory', schemaVersion: 1, worldId, revision: revision('world'), scene: scene(),
    instances: [{ instanceId: id(8), ...named(11, 'Menu <b>', 'documents/definitions/menu.md') }], assemblies,
    selectedAssembly: assemblyObjectId ? { ...assemblies.find(row => row.objectId === assemblyObjectId), members: [{ ...scene(), name: 'Current' }, named(2, 'Game <b>', 'documents/scenes/game.json'), named(3, 'Retry <b>', 'documents/scenes/retry.json')], inputMap: null, actions: [] } : null };
}
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
const settle = async () => { for (let index = 0; index < 3; index++) { await flushDialogs(); await new Promise(resolve => setTimeout(resolve, 2)); } };
async function helperFixture(t, options = {}) {
  const h = await dialogHarness('app-scene-behavior-create'), container = h.document.createElement('section'), control = h.document.createElement('textarea'); h.document.body.append(control, container); control.value = 'parameters';
  const state = { available: true, current: true, pending: false, session: {}, catalog: {}, source: { objectId: id(9), sourcePath: 'documents/scripts/menu.txt', sourceRevision: revision('script'), parameterContract: contract() }, bindingId: id(40), instanceId: id(8),
    backendId: 'org.viento.godot4', language: 'gdscript', epoch: 1, readEpoch: 1, editEpoch: 1, origin: origin(), content: parameters(), controls: [control], ...options.context };
  let language = 'zh', reviewApproved = true; const reads = [], applied = [];
  const controller = setupSceneBehaviorCreateMenu({ container, getContext: () => state,
    ...(options.noPort ? {} : { getReferences: async request => { reads.push(copy(request)); return options.read ? options.read(request, reads.length) : directory(request.assemblyObjectId); } }),
    translate: (key, ...args) => (({ en, ja }[language]?.[key] || key).replace(/\{(\d+)\}/g, (_, n) => String(args[n] ?? ''))),
    onUse: (proposal, { isCurrent }) => { assert.equal(isCurrent(), true); applied.push(proposal); state.content = proposal.content; reviewApproved = false; controller.refresh(); } });
  t.after(() => controller.dispose());
  const el = suffix => container.querySelector('#sceneBehaviorCreateMenu' + suffix);
  const select = (suffix, value) => { el(suffix).value = value; el(suffix).dispatch(['NewId', 'NewLabel'].includes(suffix) ? 'input' : 'change'); };
  return { ...h, container, state, controller, reads, applied, el, select, control, approved: () => reviewApproved,
    async load() { el('Load').click(); await settle(); }, async assembly(value = id(20)) { select('Assembly', value); await settle(); },
    choose(target = id(3)) { select('Item', 'start'); select('Target', target); },
    async use(append = false) { el(append ? 'Append' : 'Use').click(); await settle(); }, language(value) { language = value; controller.refresh(); } };
}

test('first menu is exact-capability and official-contract gated and never reads or edits at mount', async t => {
  const modified = contract(); modified.parameters[0].defaultValue = 'custom';
  for (const options of [{ noPort: true }, { context: { available: false } }, { context: { available: 1 } }, { context: { current: false } }, { context: { backendId: 'org.viento.bevy-rust' } }, { context: { language: 'rust' } }, { context: { source: {} } }, { context: { source: { parameterContract: modified } } }]) {
    const h = await helperFixture(t, options); assert.equal(h.container.hidden, true); assert.equal(h.container.children.length, 0); assert.equal(h.reads.length, 0); assert.equal(h.applied.length, 0); assert.equal(h.approved(), true);
  }
});

test('a recognized mode and existing unique String items_json are required without repairing manual JSON', async t => {
  for (const content of ['{}', '{"items_json":"[]","display_mode":"overlay"}', '{"items_json":1,"display_mode":"scene"}', '{"items_json":"[]","display_mode":"scene","items_json":"[]"}', '{"items_json":"[]","display_mode":"scene","nested":{}}', '{"items_json":']) {
    const h = await helperFixture(t, { context: { content } }); assert.equal(h.el('Load').disabled, true); h.el('Load').dispatch('click'); await settle(); assert.equal(h.reads.length, 0); assert.equal(h.state.content, content); assert.equal(h.approved(), true);
  }
});

test('explicit reads show assembly and member names safely and never auto-select any field', async t => {
  const h = await helperFixture(t), before = h.state.content; await h.load(); assert.equal(h.el('Assembly').value, ''); assert.equal(h.el('Target').children.length, 1);
  await h.assembly(); assert.equal(h.el('Item').value, ''); assert.equal(h.el('Target').value, ''); assert.equal(h.el('Command').value, ''); assert.equal(h.el('NewId').value, ''); assert.equal(h.el('NewLabel').value, '');
  assert.deepEqual(h.el('Target').children.slice(1).map(row => row.value), [id(2), id(3)]); assert.match(h.el('Target').children[1].textContent, /Game <b>.*documents\/scenes\/game\.json/); assert.equal(h.container.querySelector('b'), null);
  assert.deepEqual(h.el('Item').children.slice(1).map(row => row.value), ['start']); assert.match(h.el('Source').textContent, /documents\/projects\/main\.json/);
  assert.equal(h.reads.length, 2); assert.equal(h.state.content, before); assert.equal(h.applied.length, 0); assert.equal(h.approved(), true);
});

test('target insertion rechecks the exact assembly and preserves every outer parameter token', async t => {
  const h = await helperFixture(t), before = h.state.content; await h.load(); await h.assembly(); h.choose(); await h.use();
  assert.deepEqual(h.reads, [{ sceneObjectId: id(1), assemblyObjectId: null }, { sceneObjectId: id(1), assemblyObjectId: id(20) }, { sceneObjectId: id(1), assemblyObjectId: id(20) }]);
  const inner = menu().replace(JSON.stringify(id(2)).replace('"0', '"\\u0030'), JSON.stringify(id(3)));
  assert.equal(h.state.content, before.replace(JSON.stringify(menu()), JSON.stringify(inner))); assert.equal(h.applied.length, 1); assert.equal(h.approved(), false);
});

test('semantic no-op retains escaped target spelling and approved review', async t => {
  const h = await helperFixture(t), before = h.state.content; await h.load(); await h.assembly(); h.choose(id(2)); await h.use(); assert.equal(h.reads.length, 3); assert.equal(h.state.content, before); assert.equal(h.applied.length, 0); assert.equal(h.approved(), true); assert.match(h.el('Status').textContent, /目标未变化/);
});

test('appends only an explicitly named scene or retry item, with empty retry overrides', async t => {
  for (const command of ['scene', 'retry']) {
    const h = await helperFixture(t); await h.load(); await h.assembly(); h.select('Target', id(3)); h.select('NewId', 'try_again'); h.select('NewLabel', '重新开始 <b>'); h.select('Command', command); await h.use(true);
    assert.equal(h.applied.length, 1); const outer = JSON.parse(h.state.content.replace(/^\uFEFF/, '')), items = JSON.parse(outer.items_json), last = items.at(-1);
    assert.deepEqual(last, { id: 'try_again', label: '重新开始 <b>', command, targetSceneId: id(3), ...(command === 'retry' ? { values: {} } : {}) }); assert.equal(items[0].id, 'start'); assert.equal(items[1].command, 'finish'); assert.equal(outer.number, 100); assert.equal(Object.is(outer.zero, -0), true);
  }
});

test('invalid full menu, forged item or target, self target and invalid command issue no insertion reads', async t => {
  for (const [suffix, value] of [['Item', 'resume'], ['Item', 'missing'], ['Target', id(1)], ['Target', id(99)], ['Command', 'initialize']]) {
    const h = await helperFixture(t), before = h.state.content; await h.load(); await h.assembly(); h.choose(); h.el(suffix).value = value; h.el(suffix === 'Command' ? 'Append' : 'Use').dispatch('click'); await settle(); assert.equal(h.reads.length, 2); assert.equal(h.state.content, before); assert.equal(h.applied.length, 0); assert.equal(h.approved(), true);
  }
  const content = parameters().replace(JSON.stringify(menu()), JSON.stringify('[{"id":"bad"}]')), h = await helperFixture(t, { context: { content } }); await h.load(); await h.assembly(); assert.equal(h.el('Use').disabled, true); assert.equal(h.el('Append').disabled, true); assert.equal(h.state.content, content);
});

test('fresh assembly dependency revisions, order, names and membership revoke insertion and preserve approval', async t => {
  for (const mutate of [raw => { raw.selectedAssembly.sourceRevision = revision('new assembly'); }, raw => { raw.selectedAssembly.members[1].sourceRevision = revision('new member'); }, raw => { raw.selectedAssembly.members.reverse(); }, raw => { raw.selectedAssembly.members[1].name = 'Renamed'; }, raw => { raw.selectedAssembly.members.pop(); }]) {
    const h = await helperFixture(t, { read: (request, count) => { const raw = directory(request.assemblyObjectId); if (count === 3) mutate(raw); return raw; } }), before = h.state.content;
    await h.load(); await h.assembly(); h.choose(); await h.use(); assert.equal(h.state.content, before); assert.equal(h.applied.length, 0); assert.equal(h.approved(), true); assert.equal(h.el('Use').disabled, true);
  }
});

test('changed creation world or scene requests parent refresh without adopting another origin', async t => {
  for (const mutate of [raw => { raw.worldId = 'world:' + 'b'.repeat(64); }, raw => { raw.revision = revision('world changed'); }, raw => { raw.scene.sourceRevision = revision('scene changed'); }, raw => { raw.scene.sourcePath = 'documents/scenes/other.json'; }]) {
    const h = await helperFixture(t, { read: request => { const raw = directory(request.assemblyObjectId); mutate(raw); return raw; } }), before = h.state.content; await h.load(); assert.match(h.el('Status').textContent, /创建窗口重新读取工程/); assert.equal(h.state.content, before); assert.equal(h.approved(), true);
  }
});

const ownerChanges = [h => { h.state.session = {}; }, h => { h.state.catalog = {}; }, h => { h.state.source = { ...h.state.source }; }, h => { h.state.source.sourceRevision = revision('other script'); }, h => { h.state.source.parameterContract = null; }, h => { h.state.bindingId = id(41); }, h => { h.state.instanceId = id(10); }, h => { h.state.backendId = 'org.viento.bevy-rust'; }, h => { h.state.language = 'rust'; }, h => { h.state.epoch++; }, h => { h.state.readEpoch++; }, h => { h.state.editEpoch++; }, h => { h.state.origin.scene.objectRevision = revision('new record'); }, h => { h.state.content += ' '; }, h => { h.control.value = 'replacement'; }, h => { h.control.remove(); }, h => { const next = h.document.createElement('textarea'); next.value = h.control.value; h.document.body.append(next); h.state.controls = [next]; }];
test('owner and source mutations permanently revoke late reads and detached controls', async t => {
  for (const change of ownerChanges) {
    const pending = deferred(), h = await helperFixture(t, { read: () => pending.promise }), old = h.el('Load'), before = h.state.content; old.click(); await settle(); change(h); const current = h.state.content; h.controller.refresh(); pending.resolve(directory()); await settle(); old.dispatch('click'); await settle(); assert.equal(h.reads.length, 1); assert.equal(h.state.content, current); assert.equal(h.applied.length, 0); assert.equal(h.approved(), true); if (current === before) assert.equal(h.state.content, before);
  }
});

test('owner mutations during fresh insertion reject the late result', async t => {
  for (const change of ownerChanges) {
    const pending = deferred(), h = await helperFixture(t, { read: (request, count) => count === 3 ? pending.promise : directory(request.assemblyObjectId) }); await h.load(); await h.assembly(); h.choose(); const old = h.el('Use'); old.click(); await settle(); change(h); const before = h.state.content; h.controller.refresh(); pending.resolve(directory(id(20))); await settle(); old.dispatch('click'); await settle(); assert.equal(h.reads.length, 3); assert.equal(h.state.content, before); assert.equal(h.applied.length, 0); assert.equal(h.approved(), true);
  }
});

test('observed ABA, pending review, capability withdrawal and resets cannot reacquire a late response', async t => {
  for (const action of ['content', 'source', 'pending', 'current', 'available', 'reset', 'dispose']) {
    const pending = deferred(), h = await helperFixture(t, { read: () => pending.promise }), old = h.el('Load'), before = h.state.content; old.click(); await settle();
    if (action === 'reset' || action === 'dispose') h.controller[action]();
    else { const key = action, original = h.state[key]; h.state[key] = key === 'pending' ? true : key === 'content' ? before + ' ' : key === 'source' ? { ...original } : false; h.controller.refresh(); h.state[key] = original; h.controller.refresh(); }
    pending.resolve(directory()); await settle(); if (action !== 'pending') old.dispatch('click'); await settle(); assert.equal(h.reads.length, 1); assert.equal(h.state.content, before); assert.equal(h.applied.length, 0); assert.equal(h.approved(), true);
  }
});

test('silent selector mutation, detached helper node and dispatched selector ABA cannot redirect insertion', async t => {
  for (const mutate of [h => { h.el('Target').value = id(2); }, h => { h.el('Item').value = 'resume'; }, h => { h.el('NewLabel').value = 'silently changed'; }, h => { h.el('Target').remove(); }, h => { h.select('Target', id(2)); h.select('Target', id(3)); }]) {
    const pending = deferred(), h = await helperFixture(t, { read: (request, count) => count === 3 ? pending.promise : directory(request.assemblyObjectId) }); await h.load(); await h.assembly(); h.choose(); h.el('Use').click(); await settle(); mutate(h); const before = h.state.content; pending.resolve(directory(id(20))); await settle(); assert.equal(h.state.content, before); assert.equal(h.applied.length, 0); assert.equal(h.approved(), true);
  }
});

test('read failures and invalid append IDs retain review and raw JSON, then allow retry', async t => {
  let fail = true; const h = await helperFixture(t, { read: (request, count) => { if (fail && count === 3) throw Error('offline'); return directory(request.assemblyObjectId); } }), before = h.state.content;
  await h.load(); await h.assembly(); h.choose(); await h.use(); assert.equal(h.state.content, before); assert.equal(h.approved(), true); fail = false; await h.load(); await h.assembly();
  h.select('Target', id(3)); h.select('NewId', 'start'); h.select('NewLabel', 'Duplicate'); h.select('Command', 'retry'); await h.use(true); assert.equal(h.state.content, before); assert.equal(h.approved(), true);
  h.select('NewId', 'again'); await h.use(true); assert.equal(h.applied.length, 1); assert.equal(h.approved(), false);
});

test('all three languages retain explicit choices, focused nodes and raw parameters', async t => {
  const h = await helperFixture(t), before = h.state.content; await h.load(); await h.assembly(); h.choose(); h.select('NewId', 'again'); h.select('NewLabel', 'Again'); h.select('Command', 'retry'); const focused = h.el('Target'); focused.focus();
  for (const language of ['en', 'ja', 'zh']) { h.language(language); assert.equal(h.el('Assembly').value, id(20)); assert.equal(h.el('Item').value, 'start'); assert.equal(h.el('Target').value, id(3)); assert.equal(h.el('Command').value, 'retry'); assert.equal(h.el('NewLabel').value, 'Again'); assert.equal(h.document.activeElement, focused); assert.equal(h.state.content, before); }
  assert.equal(h.approved(), true); assert.equal(h.reads.length, 2);
});

test('every fixed first-menu message has English and Japanese translations', async () => {
  const source = (await Promise.all(['app-scene-behavior-create-menu', 'app-project-menu-buttons', 'app-project-menu-order'].map(
    name => fs.readFile(new URL('../../web/modules/' + name + '.js', import.meta.url), 'utf8')))).join('\n');
  const keys = [...source.matchAll(/(?:translate\(|message\s*=\s*|hint\s*=\s*|changedOriginMessage\s*=\s*)'([^']+)'/g)].map(match => match[1]).filter(key => /[\u4e00-\u9fff]/.test(key));
  for (const key of keys) { assert.ok(en[key], 'en: ' + key); assert.ok(ja[key], 'ja: ' + key); }
});

function transport(value) { if (!value || typeof value !== 'object') return value; if (Array.isArray(value)) return Array.from(value, transport); return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, transport(entry)])); }
function creationCatalog() {
  return { format: 'viento-behavior-creation-context', schemaVersion: 1, worldId, baseRevision: revision('world'), documentRoot: 'documents', documentTypes: [{ id: 'document', label: 'Notes' }],
    scene: { ...origin().scene, instances: [8, 10].map(n => ({ instanceId: id(n), objectId: id(11), name: 'Menu' })) },
    sources: [{ objectId: id(9), sourcePath: 'documents/scripts/menu.txt', sourceRevision: revision('script'), name: 'Menu', parameterContract: contract() }, { objectId: id(12), sourcePath: 'documents/scripts/other.txt', sourceRevision: revision('other'), name: 'Other' }] };
}
function receipt(request, data) {
  const afterSourceRevision = revision(request.content), input = copy(request); delete input.mode;
  const relations = [...new Set([request.sceneObjectId, ...JSON.parse(request.content).bindings.map(row => row.implementation.sourceObjectId)])].sort().map(targetId => ({ kind: 'references', targetId, slot: '' }));
  return { status: request.mode === 'apply' ? 'applied' : 'preview', worldId: request.worldId, baseRevision: request.baseRevision, revision: revision('after'), proposal: { commands: [{ id: 'behavior.create', input }] }, object: { id: request.objectId, documentRefs: [{ sourcePath: request.sourcePath, sourceRevision: afterSourceRevision }] },
    changes: [{ kind: 'behavior.create', objectId: request.objectId, sourcePath: request.sourcePath, beforeText: null, beforeSourceRevision: null, afterText: request.content, afterSourceRevision, recordPath: `metadata/documents/${request.objectId}.json`, record: { id: request.objectId, sourcePath: request.sourcePath, documentType: request.documentType, relations } },
    { kind: 'relation.add', objectId: request.sceneObjectId, sourcePath: data.scene.sourcePath, targetObjectId: request.objectId, targetSourcePath: request.sourcePath, relation: { kind: 'behavior', targetId: request.objectId, slot: '' } }] };
}
async function parentFixture(t, options = {}) {
  let serial = 50; const data = creationCatalog(), reads = [], commands = [], intents = [], context = { editable: true, dirty: false, creating: false, busy: false, visible: true, session: 'build:1', sceneId: id(1), sourceToken: 'scene:1', referencesAvailable: options.available ?? true };
  if (options.actionContract) data.sources[0].parameterContract = copy(options.actionContract);
  const h = await dialogHarness('app-scene-behavior-create', { SCENE_BEHAVIOR_LIMITS, createSceneBehaviorCreationDraft: input => createSceneBehaviorCreationDraft(transport(input)), applySceneBehaviorCreateParameterSources: input => applySceneBehaviorCreateParameterSources(transport(input)), crypto: { subtle: webcrypto.subtle, randomUUID: () => id(++serial) }, t: (key, ...args) => key.replace(/\{(\d+)\}/g, (_, n) => String(args[n] ?? '')) });
  const controller = h.runtime.setupSceneBehaviorCreate({ getContext: () => context, inspect: async () => copy(data), command: async request => { commands.push(copy(request)); return options.command ? options.command(request, data) : receipt(request, data); }, requestScriptCreation: async intent => { intents.push(intent); return false; }, ...(options.noPort ? {} : { getReferences: async request => { reads.push(copy(request)); return options.read ? options.read(request, reads.length) : directory(request.assemblyObjectId); } }) });
  controller.setAvailable(true, ['behavior.create']); t.after(() => controller.dispose());
  const el = suffix => h.element('sceneBehaviorCreate' + suffix), menu = suffix => h.element('sceneBehaviorCreateMenu' + suffix), set = (suffix, value, event = 'input') => { el(suffix).value = value; el(suffix).dispatch(event); }, select = (suffix, value) => { menu(suffix).value = value; menu(suffix).dispatch(['NewId', 'NewLabel'].includes(suffix) ? 'input' : 'change'); };
  assert.equal(controller.open(context.sceneId), true); await settle(); set('Parameters', options.content ?? parameters());
  return { ...h, controller, context, data, el, menu, set, select, reads, commands, intents, async click(suffix) { el(suffix).click(); await settle(); }, async load() { menu('Load').click(); await settle(); select('Assembly', id(20)); await settle(); }, choose(target = id(3)) { select('Item', 'start'); select('Target', target); }, async use() { menu('Use').click(); await settle(); } };
}

test('actual parent reads, selection and no-op preserve review; effective fill revokes it and saves only after new review', async t => {
  const h = await parentFixture(t); await h.click('Check'); const reviewed = h.el('SourceText').textContent, before = h.el('Parameters').value; assert.equal(h.el('Save').disabled, false);
  await h.load(); h.choose(id(2)); await h.use(); assert.equal(h.el('Save').disabled, false); assert.equal(h.el('SourceText').textContent, reviewed); assert.equal(h.el('Parameters').value, before); assert.equal(h.commands.length, 1);
  h.choose(); await h.use(); assert.equal(h.el('Save').disabled, true); assert.equal(h.el('Review').hidden, true); assert.equal(h.commands.length, 1); await h.click('Check'); assert.equal(h.el('Save').disabled, false); const next = h.commands[1].content; assert.notEqual(next, reviewed); await h.click('Save'); assert.equal(h.commands[2].content, next); assert.equal(h.commands[2].mode, 'apply');
});

test('actual parent Check and Save invalidate pending helper reads before insertion without losing review', async t => {
  for (const action of ['Check', 'Save']) {
    const pending = deferred(), h = await parentFixture(t, { read: (request, count) => count === 3 ? pending.promise : directory(request.assemblyObjectId) }); await h.click('Check'); const reviewed = h.el('SourceText').textContent, before = h.el('Parameters').value;
    await h.load(); h.choose(); h.menu('Use').click(); await settle(); await h.click(action); pending.resolve(directory(id(20))); await settle(); assert.equal(h.el('Parameters').value, before); assert.equal(h.commands.length, 2); assert.equal(h.commands[1].content, reviewed); if (action === 'Check') assert.equal(h.el('Save').disabled, false);
  }
});

test('actual parent isolates the selected binding and retains sibling raw source and identities', async t => {
  const h = await parentFixture(t), first = h.el('BindingList').value, before = h.el('Parameters').value; await h.click('AddBinding'); const second = h.el('BindingList').value, sibling = '{"manual":"other","amount":1e2,"zero":-0}'; h.set('Parameters', sibling); h.set('BindingList', first, 'change');
  await h.load(); h.choose(); await h.use(); const changed = h.el('Parameters').value; assert.notEqual(changed, before); h.set('BindingList', second, 'change'); assert.equal(h.el('Parameters').value, sibling); await h.click('Check'); const source = h.commands[0].content; assert.match(source, /"amount":1e2/); assert.match(source, /"zero":-0/); assert.deepEqual(JSON.parse(source).bindings.map(row => row.bindingId), [first, second]);
});

test('actual parent field ABA, selected binding changes and suspend/resume revoke late helper results', async t => {
  for (const action of ['Parameters', 'Source', 'Instance', 'Profile', 'BindingList', 'suspend']) {
    const pending = deferred(), h = await parentFixture(t, { read: (request, count) => count === 3 ? pending.promise : directory(request.assemblyObjectId) });
    await h.click('AddBinding'); const second = h.el('BindingList').value; h.set('Parameters', parameters()); await h.load(); h.choose(); h.menu('Use').click(); await settle();
    if (action === 'suspend') { await h.click('NewScript'); const ticket = h.controller.suspendForScript(h.intents.at(-1)); assert.ok(ticket); h.context.session = 'returned'; h.context.sourceToken = 'returned'; assert.equal(await h.controller.resumeFromScript(ticket), true); }
    else { const previous = h.el(action).value; h.set(action, action === 'Parameters' ? previous + ' ' : action === 'Source' ? id(12) : action === 'Instance' ? id(8) : action === 'Profile' ? 'bevy-rust' : h.el('BindingList').children[0].value, action === 'Parameters' ? 'input' : 'change'); h.set(action, previous, action === 'Parameters' ? 'input' : 'change'); }
    const before = h.el('Parameters').value; pending.resolve(directory(id(20))); await settle(); assert.equal(h.el('Parameters').value, before); assert.equal(h.commands.length, 0); assert.equal(h.el('BindingList').value, second);
  }
});

const stateMenu = () => '[\r\n {"id":"again","label":"Retry","command":"retry","targetSceneId":"' + id(3) + '","values":{"score":0e0,"health":3}},\r\n {"id":"restart","label":"Restart","command":"restart","values":{"door_open":false,"note":"雪😀"}}\r\n]';
const stateParameters = () => parameters().replace(JSON.stringify(menu()), JSON.stringify(stateMenu()));
const stateSelect = (h, value) => { h.el('ValuesSelect').value = value; h.el('ValuesSelect').dispatch('change'); };
const stateInput = (h, suffix, value, event = 'input') => { h.el('Values' + suffix).value = value; h.el('Values' + suffix).dispatch(event); };
async function stateLoad(h, item = 'again') { await h.load(); await h.assembly(); stateSelect(h, item); h.el('ValuesLoad').click(); await settle(); }

test('first-menu typed retry and restart state values require explicit apply and preserve every outer token and semantic no-op review', async t => {
  for (const item of ['again', 'restart']) {
    const h = await helperFixture(t, { context: { content: stateParameters() } }), before = h.state.content; await stateLoad(h, item); assert.equal(h.applied.length, 0); assert.equal(h.approved(), true);
    h.el('ValuesApply').click(); await settle(); assert.equal(h.state.content, before); assert.equal(h.approved(), true); assert.match(h.el('Status').textContent, /状态值未变化/);
    h.el('ValuesAdd').click(); stateInput(h, 'Row2Key', 'author_note'); stateInput(h, 'Row2Type', 'string', 'change'); stateInput(h, 'Row2Value', '明示 😀 <b>'); assert.equal(h.state.content, before);
    h.el('ValuesApply').click(); await settle(); assert.equal(h.applied.length, 1); assert.equal(h.approved(), false); const after = JSON.parse(h.state.content.replace(/^\uFEFF/, '')), inner = JSON.parse(after.items_json);
    assert.equal(inner.find(row => row.id === item).values.author_note, '明示 😀 <b>'); assert.equal(h.state.content, before.replace(JSON.stringify(stateMenu()), JSON.stringify(after.items_json))); assert.match(h.state.content, /"number":1e2/); assert.match(h.state.content, /"zero":-0/);
  }
});

test('first-menu invalid state drafts survive refresh and issue no reads; explicit Clear then Apply removes only the selected overlay', async t => {
  const h = await helperFixture(t, { context: { content: stateParameters() } }), before = h.state.content; await stateLoad(h); stateInput(h, 'Row0Value', '1e-');
  for (const language of ['en', 'ja', 'zh']) { h.language(language); assert.equal(h.el('ValuesRow0Value').value, '1e-'); assert.equal(h.el('ValuesApply').disabled, true); }
  h.el('ValuesApply').dispatch('click'); await settle(); assert.equal(h.reads.length, 2); assert.equal(h.state.content, before); assert.equal(h.approved(), true);
  h.el('ValuesClear').click(); assert.equal(h.state.content, before); h.el('ValuesApply').click(); await settle(); const items = JSON.parse(JSON.parse(h.state.content.replace(/^\uFEFF/, '')).items_json); assert.deepEqual(items[0].values, {}); assert.deepEqual(items[1].values, { door_open: false, note: '雪😀' });
});

test('first-menu state fill rejects changed sources, pending review, typed-row ABA and detached controls during saved-directory revalidation', async t => {
  for (const mutate of [h => { h.state.pending = true; h.controller.refresh(); h.state.pending = false; h.controller.refresh(); }, h => { h.state.content += ' '; h.controller.refresh(); }, h => { stateInput(h, 'Row0Value', '4'); stateInput(h, 'Row0Value', '0'); }, h => h.el('ValuesRow0Value').remove(), h => h.controller.reset()]) {
    const pending = deferred(), h = await helperFixture(t, { context: { content: stateParameters() }, read: (request, count) => count === 3 ? pending.promise : directory(request.assemblyObjectId) }); await stateLoad(h); stateInput(h, 'Row1Value', '9'); h.el('ValuesApply').click(); await settle(); mutate(h); const before = h.state.content; pending.resolve(directory(id(20))); await settle(); assert.equal(h.state.content, before); assert.equal(h.applied.length, 0); assert.equal(h.approved(), true);
  }
});

test('actual first-create parent revokes review only after effective typed state insertion and ordinary Check and Save use that proposal', async t => {
  const h = await parentFixture(t); h.set('Parameters', stateParameters()); await h.click('Check'); const before = h.el('Parameters').value; await h.load();
  const value = suffix => h.element('sceneBehaviorCreateMenuValues' + suffix); value('Select').value = 'again'; value('Select').dispatch('change'); value('Load').click(); await settle(); assert.equal(h.el('Save').disabled, false);
  value('Row1Value').value = '5'; value('Row1Value').dispatch('input'); assert.equal(h.el('Parameters').value, before);
  assert.equal(h.el('Save').disabled, true); assert.equal(h.el('Review').hidden, false);
  value('Apply').click(); await settle(); assert.equal(h.el('Save').disabled, true); const changed = h.el('Parameters').value; assert.notEqual(changed, before);
  assert.equal(h.menu('Assembly').value, id(20)); assert.equal(h.menu('Order').value, 'again');
  assert.equal(h.menu('Order').children[1].textContent, '2. Restart · restart');
  h.menu('MoveDown').click(); await settle(); assert.equal(h.reads.length, 4);
  await h.click('Check'); assert.equal(h.el('Save').disabled, false); await h.click('Save');
  assert.equal(h.commands.at(-1).mode, 'apply');
  const items = JSON.parse(JSON.parse(h.commands.at(-1).content).bindings[0].parameters.items_json);
  assert.equal(items[1].id, 'again'); assert.equal(items[1].values.health, 5);
});

test('actual first-menu editor moves the exit button, requires review again, and saves that exact order', async t => {
  const h = await parentFixture(t); await h.click('Check'); await h.load();
  assert.deepEqual(h.menu('Order').children.map(option => option.value), ['start', 'resume']);
  assert.equal(h.menu('MoveUp').disabled, true); h.select('Order', 'resume');
  assert.equal(h.menu('MoveDown').disabled, true); assert.equal(h.el('Save').disabled, false);
  h.menu('MoveUp').click(); await settle();
  assert.equal(h.el('Save').disabled, true); assert.equal(h.commands.length, 1);
  assert.equal(h.menu('Assembly').value, id(20)); assert.equal(h.menu('Order').value, 'resume');
  assert.equal(h.menu('MoveUp').disabled, true); assert.equal(h.menu('MoveDown').disabled, false);
  assert.deepEqual(h.menu('Order').children.map(option => option.value), ['resume', 'start']);
  await h.click('Check'); await h.click('Save');
  assert.equal(h.commands.at(-1).mode, 'apply');
  const items = JSON.parse(JSON.parse(h.commands.at(-1).content).bindings[0].parameters.items_json);
  assert.deepEqual(items.map(item => item.command), ['finish', 'scene']);
});

test('fresh order keeps selection and unfinished navigation fields but protects unapplied values and stale review', async t => {
  const h = await helperFixture(t, { context: { content: stateParameters() } }); await stateLoad(h);
  h.select('Order', 'restart'); h.select('NewLabel', 'Draft label'); h.select('Command', 'retry');
  assert.equal(h.el('MoveUp').disabled, false); stateInput(h, 'Row1Value', '7');
  for (const suffix of ['Load', 'Assembly', 'Order', 'MoveUp', 'Append']) assert.equal(h.el(suffix).disabled, true, suffix);
  h.el('MoveUp').dispatch('click'); h.el('Load').dispatch('click'); h.language('ja'); await settle();
  assert.equal(h.el('ValuesRow1Value').value, '7'); assert.equal(h.reads.length, 2); assert.equal(h.approved(), true);
  h.el('ValuesDiscard').click(); h.el('MoveUp').click(); await settle();
  assert.equal(h.approved(), false); assert.equal(h.el('Order').value, 'restart'); assert.equal(h.el('NewLabel').value, 'Draft label');
  assert.equal(h.el('Command').value, 'retry'); h.el('MoveDown').click(); await settle();
  assert.equal(h.state.content, stateParameters()); assert.equal(h.reads.length, 4);
});

test('first-menu moves ignore stale membership, owner replacement, detached buttons and selection ABA', async t => {
  for (const mode of ['directory', 'owner', 'detached', 'selection']) {
    const wait = deferred(), h = await helperFixture(t, { read: (r, n) => n === 3 ? wait.promise : directory(r.assemblyObjectId) });
    await h.load(); await h.assembly(); h.el('MoveDown').click(); await settle();
    const raw = directory(id(20));
    if (mode === 'directory') raw.selectedAssembly.members[1].sourceRevision = revision('changed');
    if (mode === 'owner') { h.state.session = {}; h.controller.refresh(); }
    if (mode === 'detached') h.el('MoveDown').remove();
    if (mode === 'selection') { h.select('Order', 'resume'); h.select('Order', 'start'); }
    wait.resolve(raw); await settle(); assert.equal(h.applied.length, 0, mode); assert.equal(h.approved(), true);
  }
});

test('first paused menu reorders resume and finish without exposing or accepting scene navigation edits', async t => {
  const items = '[{"id":"exit","label":"Exit","command":"finish"},{"id":"back","label":"Back","command":"resume"}]';
  const content = JSON.stringify({ items_json: items, display_mode: 'paused' });
  const h = await helperFixture(t, { context: { content } }); await h.load(); await h.assembly();
  assert.equal(h.el('Target').disabled, true); assert.equal(h.el('Append').hidden, true);
  h.el('Append').dispatch('click'); h.el('Use').dispatch('click'); await settle(); assert.equal(h.reads.length, 2);
  h.el('MoveDown').click(); await settle(); assert.equal(h.applied.length, 1);
  assert.deepEqual(JSON.parse(JSON.parse(h.state.content).items_json).map(item => item.command), ['resume', 'finish']);
});

function draftButtonInput(h, suffix, value) {
  h.el(suffix).value = value;
  h.el(suffix).dispatch(suffix === 'Action' ? 'change' : 'input');
}
test('first scene menu renames one label, appends a restart and reviews its removal without rewriting adjacent text', async t => {
  const h = await helperFixture(t); await h.load(); await h.assembly();
  const use = async () => { assert.equal(h.el('UseButton').disabled, false); h.el('UseButton').click(); await settle(); };
  h.el('EditLabel').click(); assert.equal(h.el('Label').value, '开始 <b>');
  assert.equal(h.el('UseButton').disabled, true);
  for (const suffix of ['Load', 'Assembly', 'Order', 'MoveDown', 'Use', 'Append']) assert.equal(h.el(suffix).disabled, true, suffix);
  draftButtonInput(h, 'Label', '🚪 Gate <a>'); h.language('ja');
  assert.equal(h.el('Label').value, '🚪 Gate <a>'); assert.equal(h.el('UseButton').textContent, ja['填入按钮']);
  h.el('CancelButton').click(); await settle(); assert.equal(h.state.content, parameters());
  assert.equal(h.reads.length, 2); assert.equal(h.approved(), true);
  h.el('EditLabel').click(); draftButtonInput(h, 'Label', '🚪 Gate <a>'); await use();
  const renamed = parameters().replace('开始 <b>', '🚪 Gate <a>');
  assert.equal(h.state.content, renamed); assert.equal(h.approved(), false);
  assert.equal(h.el('Order').value, 'start');
  h.el('AddAction').click(); assert.deepEqual(h.el('Action').children.map(option => option.value), ['', 'finish', 'restart']);
  draftButtonInput(h, 'Action', 'restart'); draftButtonInput(h, 'Label', 'Try again');
  for (const bad of ['start', 'bad-name', '9', 'A', 'a'.repeat(49)]) {
    draftButtonInput(h, 'ActionId', bad);
    assert.equal(h.el('UseButton').disabled, true); h.el('UseButton').dispatch('click');
  }
  draftButtonInput(h, 'ActionId', 'retry_2'); await use(); assert.equal(h.el('Order').value, 'retry_2');
  const items = JSON.parse(JSON.parse(h.state.content.slice(1)).items_json);
  assert.deepEqual(items.at(-1), { id: 'retry_2', label: 'Try again', command: 'restart', values: {} });
  h.el('Remove').click(); assert.equal(h.applied.length, 2); h.el('CancelButton').click();
  assert.equal(h.el('Order').value, 'retry_2'); h.el('Remove').click(); await use();
  assert.equal(h.el('Order').value, 'resume'); assert.equal(h.state.content, renamed);
  assert.equal(h.applied.length, 3); assert.equal(h.reads.length, 5);
});

test('a fresh paused menu starts with only finish and can add resume without hand-authoring the list', async t => {
  const content = JSON.stringify({ items_json: '[{"id":"quit","command":"finish","label":"Exit"}]', display_mode: 'paused' });
  const h = await helperFixture(t, { context: { content } }); await h.load(); await h.assembly();
  assert.equal(h.el('Remove').disabled, true); h.el('Remove').dispatch('click');
  h.el('AddAction').click(); assert.deepEqual(h.el('Action').children.map(option => option.value), ['', 'resume', 'finish']);
  draftButtonInput(h, 'Action', 'resume'); draftButtonInput(h, 'ActionId', 'continue');
  for (const bad of ['', '\n', ' '.repeat(5), '🚪'.repeat(161)]) {
    draftButtonInput(h, 'Label', bad); assert.equal(h.el('UseButton').disabled, true);
  }
  draftButtonInput(h, 'Label', 'Continue'); h.el('UseButton').click(); await settle();
  assert.equal(h.el('Order').value, 'continue'); h.el('MoveUp').click(); await settle();
  assert.deepEqual(JSON.parse(JSON.parse(h.state.content).items_json).map(i => i.command), ['resume', 'finish']);
});

test('first-menu label recheck cannot apply after an ABA edit, detached control, changed assembly or replaced owner', async t => {
  for (const stale of ['label', 'owner', 'directory', 'detached']) {
    const wait = deferred(), h = await helperFixture(t, { read: (r, n) => n === 3 ? wait.promise : directory(r.assemblyObjectId) });
    await h.load(); await h.assembly();
    h.el('EditLabel').click(); draftButtonInput(h, 'Label', 'Start'); h.el('UseButton').click();
    h.el('UseButton').dispatch('click'); await settle(); assert.equal(h.reads.length, 3);
    const raw = directory(id(20));
    if (stale === 'directory') raw.selectedAssembly.members[1].sourceRevision = revision('changed');
    if (stale === 'owner') { h.state.session = {}; h.controller.refresh(); }
    if (stale === 'label') { draftButtonInput(h, 'Label', 'A'); draftButtonInput(h, 'Label', 'Start'); }
    if (stale === 'detached') h.el('UseButton').remove();
    wait.resolve(raw); await settle(); assert.equal(h.applied.length, 0, stale);
    assert.equal(h.state.content, parameters()); assert.equal(h.approved(), true);
  }
});

test('an unfinished menu form cannot be omitted by the parent review, save, reload or switch binding', async t => {
  const h = await parentFixture(t); await h.click('Check'); await h.load();
  const before = h.el('SourceText').textContent, parameters = h.el('Parameters').value;
  const binding = h.el('BindingList').value;
  h.menu('EditLabel').click(); h.menu('Label').value = 'Continue 🚀'; h.menu('Label').dispatch('input');
  for (const suffix of ['Save', 'Check', 'AddBinding', 'RemoveBinding', 'BindingList', 'Refresh', 'NewScript', 'Source', 'Instance', 'Parameters']) {
    assert.equal(h.el(suffix).disabled, true, suffix);
  }
  for (const suffix of ['Save', 'Check', 'Refresh', 'AddBinding', 'RemoveBinding']) h.el(suffix).dispatch('click');
  await settle(); assert.equal(h.commands.length, 1); assert.equal(h.el('BindingList').value, binding);
  assert.equal(h.el('Parameters').value, parameters); assert.equal(h.el('SourceText').textContent, before);
  assert.equal(h.menu('Label').value, 'Continue 🚀'); h.menu('CancelButton').click(); await settle();
  assert.equal(h.el('Save').disabled, false); assert.equal(h.el('SourceText').textContent, before);
  h.menu('EditLabel').click(); h.menu('Label').value = 'Play'; h.menu('Label').dispatch('input');
  h.menu('UseButton').click(); await settle();
  assert.equal(h.el('Save').disabled, true); assert.equal(h.el('Check').disabled, false);
  assert.equal(h.el('Review').hidden, true);
  await h.click('Check'); await h.click('Save');
  assert.equal(h.commands.length, 3); assert.equal(h.commands[2].mode, 'apply');
  assert.equal(JSON.parse(JSON.parse(h.commands[2].content).bindings[0].parameters.items_json)[0].label, 'Play');
});

const restartParameters = '\uFEFF{\r\n "action_name":"ui_accept","state_values_json":"{\\u0022health\\u0022:1e2,\\"score\\":-0}","note":"keep\\u0020me"\r\n}';
const firstState = (t, options) => parentFixture(t, { content: restartParameters, actionContract: restartContract(restartSource), ...options });

test('first restart settings keep a prior review visible, block leaving a row and restore Save on discard', async t => {
  const h = await firstState(t);
  assert.equal(h.el('StateValues').hidden, false);
  assert.equal(h.el('StateValuesRow0Key').value, 'health');
  assert.equal(h.el('StateValuesRow0Value').value, '100');
  await h.click('Check');
  const before = h.el('Parameters').value, reviewed = h.el('SourceText').textContent;
  assert.equal(h.el('Save').disabled, false);
  h.set('StateValuesRow0Value', '3');
  assert.equal(h.el('Review').hidden, false);
  assert.equal(h.el('StateValuesApply').disabled, false);
  for (const key of ['Source','Instance','Parameters','AddBinding','BindingList','Refresh','NewScript','Check','Save']) {
    assert.equal(h.el(key).disabled, true, key);
  }
  await h.click('Save'); assert.equal(h.commands.length, 1);
  await h.click('StateValuesDiscard');
  assert.equal(h.el('Save').disabled, false); assert.equal(h.el('SourceText').textContent, reviewed);
  assert.equal(h.el('Parameters').value, before);
  await h.click('Save');
  assert.equal(h.commands[1].content, reviewed);
});

test('first retry uses only confirmed typed changes and preserves script, target, sibling and lexical source', async t => {
  const content = restartParameters.replace('"action_name"', '"target_scene_id":"' + id(3) + '","action_name"');
  const h = await firstState(t, { content, actionContract: retryContract(retrySource) });
  assert.equal(h.el('StateValues').hidden, false);
  const primary = h.el('BindingList').value, rawSibling = '{"spare":"\\u2605","n":-0}';
  await h.click('AddBinding'); h.set('Parameters', rawSibling); h.set('BindingList', primary, 'change');
  await h.click('Check');
  assert.equal(h.el('Save').disabled, false);
  const field = h.el('StateValuesRows').querySelector('input');
  const health = field.id.slice('sceneBehaviorCreate'.length).replace(/Key$/, 'Value');
  h.set(health, '3'); await h.click('StateValuesApply');
  assert.equal(h.el('Save').disabled, true); assert.equal(h.el('Review').hidden, true);
  assert.equal(h.commands.length, 1);
  await h.click('Check'); assert.equal(h.el('Save').disabled, false);
  const updated = h.commands[1].content;
  assert.ok(updated.includes('"target_scene_id":"' + id(3) + '"'));
  assert.ok(updated.includes('health\\u0022:3'));
  assert.ok(updated.includes('keep\\u0020me')); assert.ok(updated.includes(rawSibling));
  assert.equal(updated, h.commands[0].content.replace('health\\u0022:1e2','health\\u0022:3'));
  await h.click('Save'); assert.equal(h.commands[2].mode, 'apply'); assert.equal(h.commands[2].content, updated);
});

test('first restart cannot insert duplicate keys, a partial number or a late table after source replacement', async t => {
  const h = await firstState(t); const before = h.el('Parameters').value;
  h.set('StateValuesRow0Value', '1e'); assert.equal(h.el('StateValuesApply').disabled, true);
  h.set('StateValuesRow0Value', '1e2'); h.set('StateValuesRow0Key', 'score');
  assert.equal(h.el('StateValuesApply').disabled, true);
  h.set('StateValuesRow0Key', 'health'); h.set('StateValuesRow0Value', '4');
  assert.equal(h.el('StateValuesApply').disabled, false);
  h.context.sourceToken = 'external';
  await h.click('StateValuesApply');
  assert.equal(h.el('Parameters').value, before);
  assert.equal(h.el('StateValuesRow0Value').value, '4'); assert.equal(h.el('StateValuesApply').disabled, true);
  assert.deepEqual(h.commands, []);
});

test('a custom script or an incompatible profile cannot activate a similarly named state field', async t => {
  const h = await firstState(t, { actionContract: contract() });
  assert.equal(h.el('StateValues').hidden, true);
  const actual = await firstState(t);
  actual.set('Profile', 'bevy-rust', 'change');
  assert.equal(actual.el('StateValues').hidden, true);
  actual.set('Profile', 'godot-gdscript', 'change');
  assert.equal(actual.el('StateValues').hidden, false);
  actual.set('Source', id(12), 'change');
  assert.equal(actual.el('StateValues').hidden, true);
});
