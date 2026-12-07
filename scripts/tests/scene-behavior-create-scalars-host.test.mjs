import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
import { dialogHarness, flushDialogs } from './dialog-harness.mjs';
import { setupSceneBehaviorCreateScalars } from '../../web/modules/app-scene-behavior-create-scalars.js';
import { createSceneBehaviorCreationDraft } from '../../engine/scene-behavior-create-plan.mjs';
import { SCENE_BEHAVIOR_LIMITS } from '../../engine/scene-behaviors.mjs';
import { applySceneBehaviorCreateParameterSources } from '../../engine/scene-behavior-create-parameters.mjs';

const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const revision = value => 'sha256:' + createHash('sha256').update(value).digest('hex');
const copy = value => JSON.parse(JSON.stringify(value));
const settle = async () => { for (let i = 0; i < 3; i++) { await flushDialogs(); await new Promise(done => setTimeout(done, 2)); } };
function receipt(request, catalog) {
  const input = copy(request); delete input.mode;
  const sourceRevision = revision(request.content), relations = [...new Set([request.sceneObjectId,
    ...JSON.parse(request.content).bindings.map(row => row.implementation.sourceObjectId)])].sort().map(targetId => ({ kind: 'references', targetId, slot: '' }));
  return { status: request.mode === 'apply' ? 'applied' : 'preview', worldId: request.worldId, baseRevision: request.baseRevision, revision: revision('after'),
    proposal: { commands: [{ id: 'behavior.create', input }] }, object: { id: request.objectId, documentRefs: [{ sourcePath: request.sourcePath, sourceRevision }] },
    changes: [{ kind: 'behavior.create', objectId: request.objectId, sourcePath: request.sourcePath, beforeText: null, beforeSourceRevision: null, afterText: request.content,
      afterSourceRevision: sourceRevision, recordPath: `metadata/documents/${request.objectId}.json`, record: { id: request.objectId, sourcePath: request.sourcePath, documentType: request.documentType, relations } },
    { kind: 'relation.add', objectId: request.sceneObjectId, sourcePath: catalog.scene.sourcePath, targetObjectId: request.objectId, targetSourcePath: request.sourcePath,
      relation: { kind: 'behavior', targetId: request.objectId, slot: '' } }] };
}
async function fixture(t) {
  const catalog = { format: 'viento-behavior-creation-context', schemaVersion: 1, worldId: 'typed-host-world', baseRevision: revision('world'), documentRoot: 'documents',
    documentTypes: [{ id: 'document', label: 'General document' }], scene: { objectId: id(1), objectRevision: revision('record'), sourcePath: 'documents/scenes/game.json', sourceRevision: revision('scene'),
      instances: [2, 3].map(n => ({ instanceId: id(n), objectId: id(4), name: 'Actor ' + n })) },
    sources: [{ objectId: id(9), name: 'Custom zone', sourcePath: 'documents/scripts/zone.txt', sourceRevision: revision('script') }] };
  const context = { editable: true, dirty: false, creating: false, busy: false, visible: true, session: 'build:1', sceneId: id(1), sourceToken: 'scene:1' };
  let serial = 50, languageChanged = () => {}, scalar;
  const commands = [], reads = [], applied = [], scriptIntents = [];
  const h = await dialogHarness('app-scene-behavior-create', { SCENE_BEHAVIOR_LIMITS,
    setupSceneBehaviorCreateScalars: options => { scalar = setupSceneBehaviorCreateScalars(options); return scalar; },
    createSceneBehaviorCreationDraft: input => createSceneBehaviorCreationDraft(copy(input)),
    applySceneBehaviorCreateParameterSources: input => applySceneBehaviorCreateParameterSources(copy(input)),
    crypto: { subtle: webcrypto.subtle, randomUUID: () => id(++serial) },
    onLanguageChange: callback => { languageChanged = callback; return () => {}; },
  });
  const controller = h.runtime.setupSceneBehaviorCreate({ getContext: () => context,
    inspect: async request => { reads.push(copy(request)); return catalog; },
    command: async request => { commands.push(copy(request)); return receipt(request, catalog); }, applied: async value => applied.push(value),
    requestScriptCreation: async intent => { scriptIntents.push(intent); return false; } });
  controller.setAvailable(true, ['behavior.create']); t.after(() => controller.dispose());
  const el = suffix => h.element('sceneBehaviorCreate' + suffix), se = suffix => h.element('sceneBehaviorCreateScalars' + suffix);
  const set = (suffix, value, event = 'input') => { el(suffix).value = value; el(suffix).dispatch(event); };
  const typed = (suffix, value, event = 'input') => { se(suffix).value = value; se(suffix).dispatch(event); };
  const click = async suffix => { el(suffix).click(); await settle(); };
  const scalarClick = async suffix => { se(suffix).click(); await settle(); };
  assert.equal(controller.open(context.sceneId), true); await settle();
  return { ...h, controller, context, catalog, commands, reads, applied, scriptIntents, el, se, set, typed, click, scalarClick, scalar: () => scalar,
    language() { languageChanged(); }, async newParameter(name, type, value) { await scalarClick('New'); typed('Name', name); typed('Type', type, 'change'); typed('Value', value, type === 'boolean' ? 'change' : 'input'); } };
}

test('real parent blocks review, Save, refresh and script navigation while typed input is not filled', async t => {
  const h = await fixture(t); await h.click('Check'); assert.equal(h.commands.length, 1); assert.equal(h.el('Save').disabled, false);
  await h.newParameter('player_instance_id', 'string', id(2));
  assert.equal(h.el('Parameters').value, '{}'); assert.equal(h.el('Dialog').dataset.dirty, 'true');
  for (const suffix of ['Check', 'Save', 'Refresh', 'NewScript']) { assert.equal(h.el(suffix).disabled, true, suffix); h.el(suffix).dispatch('click'); }
  await settle(); assert.equal(h.commands.length, 1); assert.equal(h.reads.length, 1); assert.equal(h.scriptIntents.length, 0);
  await h.scalarClick('Discard'); assert.equal(h.el('Save').disabled, false, 'old raw approval remains valid'); assert.equal(h.el('Parameters').value, '{}');
});

test('real parent receives filled parameters, retires review, and saves only a newly reviewed full manifest', async t => {
  const h = await fixture(t); await h.click('Check'); await h.newParameter('player_instance_id', 'string', id(2)); await h.scalarClick('Use');
  assert.equal(h.scalar().isDirty(), false); assert.deepEqual(JSON.parse(h.el('Parameters').value), { player_instance_id: id(2) });
  assert.equal(h.el('Save').disabled, true); assert.equal(h.el('Check').disabled, false); assert.equal(h.commands.length, 1);
  await h.click('Check'); assert.equal(h.commands.length, 2); assert.deepEqual(JSON.parse(h.commands[1].content).bindings[0].parameters, { player_instance_id: id(2) });
  const reviewed = h.commands[1].content; await h.click('Save'); assert.equal(h.commands.length, 3); assert.equal(h.commands[2].mode, 'apply'); assert.equal(h.commands[2].content, reviewed);
  assert.equal(h.applied.length, 1); assert.equal(h.el('Dialog').dataset.dirty, 'false');
});

test('real binding switches retain separate unfinished scalar drafts and prevent saving another binding alone', async t => {
  const h = await fixture(t), firstBinding = h.el('BindingList').value;
  await h.newParameter('kind', 'string', 'collect'); const oldUse = h.se('Use');
  await h.click('AddBinding'); const secondBinding = h.el('BindingList').value; assert.notEqual(secondBinding, firstBinding); assert.equal(h.se('Form').hidden, true);
  await h.newParameter('score_goal', 'number', '1'); await h.scalarClick('Use'); assert.deepEqual(JSON.parse(h.el('Parameters').value), { score_goal: 1 });
  assert.equal(h.scalar().isDirty(), true); assert.equal(h.el('Check').disabled, true); assert.match(h.se('Status').textContent, /其他绑定/);
  oldUse.dispatch('click'); await settle(); assert.deepEqual(JSON.parse(h.el('Parameters').value), { score_goal: 1 });
  h.set('BindingList', firstBinding, 'change'); assert.equal(h.se('Name').value, 'kind'); assert.equal(h.se('Value').value, 'collect'); await h.scalarClick('Use');
  assert.equal(h.scalar().isDirty(), false); assert.equal(h.el('Check').disabled, false); await h.click('Check');
  assert.deepEqual(JSON.parse(h.commands[0].content).bindings.map(row => row.parameters), [{ kind: 'collect' }, { score_goal: 1 }]);
});

test('real parent close confirmation protects unfinished input, then explicit cancellation resets all drafts', async t => {
  const h = await fixture(t); await h.newParameter('amount', 'number', '1e-'); const raw = h.el('Parameters').value;
  let confirms = 0; h.runtime.window.confirm = () => { confirms++; return false; }; h.el('Close').click(); assert.equal(confirms, 1);
  assert.equal(h.el('Dialog').open, true); assert.equal(h.se('Value').value, '1e-'); assert.equal(h.el('Parameters').value, raw);
  h.runtime.window.confirm = () => { confirms++; return true; }; h.el('Close').click(); await settle(); assert.equal(h.el('Dialog').open, false); assert.equal(confirms, 2); assert.equal(h.scalar().isDirty(), false);
  assert.equal(h.controller.open(h.context.sceneId), true); await settle(); assert.equal(h.se('Form').hidden, true); assert.equal(h.el('Parameters').value, '{}'); assert.equal(h.commands.length, 0);
});

test('real raw editor changes revoke scalar apply until discard while language changes retain input and identity', async t => {
  const h = await fixture(t); await h.newParameter('amount', 'number', '1e-'); const input = h.se('Value'); h.language();
  assert.equal(h.se('Value'), input); assert.equal(input.value, '1e-'); h.set('Parameters', '{"manual":true}');
  assert.equal(h.se('Value').value, '1e-'); assert.equal(h.se('Use').disabled, true); assert.equal(h.el('Check').disabled, true);
  await h.scalarClick('Discard'); assert.equal(h.el('Parameters').value, '{"manual":true}'); await h.click('Check');
  assert.deepEqual(JSON.parse(h.commands[0].content).bindings[0].parameters, { manual: true });
});


test('deleting a binding with an unfinished form can explicitly discard orphaned typed drafts and continue review', async t => {
  const h = await fixture(t); await h.click('AddBinding'); await h.newParameter('deleted_binding', 'number', '1e-');
  await h.click('RemoveBinding'); assert.equal(h.se('Form').hidden, true); assert.equal(h.scalar().isDirty(), true); assert.equal(h.el('Check').disabled, true);
  const raw = h.el('Parameters').value; await h.scalarClick('DiscardAll'); assert.equal(h.scalar().isDirty(), false); assert.equal(h.el('Parameters').value, raw);
  assert.equal(h.el('Check').disabled, false); await h.click('Check'); assert.equal(h.commands.length, 1); assert.equal(JSON.parse(h.commands[0].content).bindings.length, 1);
});
