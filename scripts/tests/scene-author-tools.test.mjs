import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';
import { dialogHarness, flushDialogs } from './dialog-harness.mjs';
import { createSceneBehaviorCreationDraft } from '../../engine/scene-behavior-create-plan.mjs';
import { SCENE_BEHAVIOR_LIMITS } from '../../engine/scene-behaviors.mjs';

const sceneId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const hash = digit => 'sha256:' + digit.repeat(64);
const catalog = () => ({
  format: 'viento-behavior-creation-context', schemaVersion: 1, worldId: 'world', baseRevision: hash('1'), documentRoot: 'documents',
  documentTypes: [{ id: 'behavior', label: 'Behavior' }],
  scene: { objectId: sceneId, objectRevision: hash('2'), sourcePath: 'documents/scenes/stage.json', sourceRevision: hash('3'),
    instances: [{ instanceId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', objectId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', name: 'Lead' }] },
  sources: [{ objectId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', sourcePath: 'documents/scripts/entry.txt', sourceRevision: hash('4'), name: 'Entry' }],
});
const behaviorSource = (await fs.readFile(new URL('../../web/modules/app-scene-behavior-create.js', import.meta.url), 'utf8'))
  .replace(/^import[^\n]+\n/gm, '').replaceAll('export ', '');

function context() {
  return { editable: true, dirty: false, creating: false, busy: false, nonWorldBusy: false, visible: true,
    session: '1', sceneId, sourceToken: 'first' };
}

for (const first of ['world', 'build']) {
  test('the shared behavior dialog keeps script suspension with Build when ' + first + ' connects first', async () => {
    const h = await dialogHarness('app-project-build', { SCENE_BEHAVIOR_LIMITS, crypto: webcrypto,
      createSceneBehaviorCreationDraft: input => createSceneBehaviorCreationDraft(JSON.parse(JSON.stringify(input))),
      inspectSceneBehaviorCreation: async () => catalog(),
    });
    vm.runInContext('(() => {' + behaviorSource + '\nglobalThis.setupSceneBehaviorCreate = setupSceneBehaviorCreate; })()', h.runtime);
    const tools = h.runtime.setupSceneAuthorTools(), entrances = {}, busy = [], calls = [];
    const buildContext = context();
    let ticket;
    for (const name of first === 'world' ? ['world', 'build'] : ['build', 'world']) {
      const state = name === 'build' ? buildContext : context();
      entrances[name] = tools.connect({
        getContext: () => state, setBusy: value => { state.busy = value; busy.push([name, value]); },
        ...(name === 'build' ? { requestScriptCreation: intent => {
          calls.push(intent); ticket = entrances.build.suspendForScript(intent); return Boolean(ticket);
        } } : {}),
      });
      entrances[name].setAvailable(['behavior.create']);
    }
    const { world, build } = entrances;
    assert.equal(h.document.querySelectorAll('#sceneBehaviorCreateDialog').length, 1);
    assert.equal(world.open('behavior.create', sceneId), true);
    await flushDialogs();
    assert.equal(h.element('sceneBehaviorCreateNewScript').hidden, true);
    h.element('sceneBehaviorCreateNewScript').dispatch('click');
    assert.equal(calls.length, 0);
    assert.equal(build.open('behavior.create', sceneId), false);
    build.setAvailable([]);
    assert.equal(h.element('sceneBehaviorCreateFields').disabled, false);
    h.element('sceneBehaviorCreateClose').click(); await flushDialogs();
    assert.equal(build.open('behavior.create', sceneId), false);
    build.setAvailable(['behavior.create']);
    assert.equal(build.open('behavior.create', sceneId), true); await flushDialogs();
    const path = h.element('sceneBehaviorCreatePath');
    path.value = 'documents/behaviors/keep-me.json'; path.dispatch('input');
    const create = h.element('sceneBehaviorCreateNewScript');
    assert.equal(create.hidden, false); assert.equal(create.disabled, false);
    create.click(); await flushDialogs();
    assert.equal(calls.length, 1); assert.ok(ticket);
    assert.equal(world.open('behavior.create', sceneId), false);
    assert.equal(world.discardSuspended(ticket), false);
    buildContext.session = '2'; buildContext.sourceToken = 'second';
    assert.equal(await build.resumeFromScript(ticket, { savedScript: null }), true);
    assert.equal(path.value, 'documents/behaviors/keep-me.json');
    h.element('sceneBehaviorCreateClose').click(); await flushDialogs();
    assert.equal(world.open('behavior.create', sceneId), true); await flushDialogs();
    assert.equal(create.hidden, true);
    assert.deepEqual(busy.filter(([, active]) => active).map(([name]) => name), ['world', 'build', 'build', 'world']);
  });
}

test('camera and HUD requests follow the active launcher and never share its busy state or refresh callback', async () => {
  const events = [], state = { world: context(), build: context() };
  let opened;
  function editor(ports) {
    return { setAvailable() {}, async open(id) {
      opened = ports;
      await ports.inspect(id);
      return true;
    } };
  }
  const h = await dialogHarness('app-project-build', {
    setupSceneCamera2D: editor, setupSceneHUD2D: editor, requestSceneAuthorDocument: input => events.push(['world', input.action]),
  });
  const tools = h.runtime.setupSceneAuthorTools();
  const [world, build] = ['world', 'build'].map(name => {
    const launcher = tools.connect({
      getContext: () => state[name], setBusy: value => { state[name].busy = value; },
      applied: (result, command, id) => events.push([name, command, id]),
      ...(name === 'build' ? { requestDocument: input => events.push([name, input.action]) } : {}),
    });
    launcher.setAvailable(['camera2d.create', 'hud2d.create']);
    return launcher;
  });
  for (const command of ['camera2d.create', 'hud2d.create']) {
    assert.equal(await build.open(command, sceneId), true);
    opened.setBusy(true);
    assert.equal(state.build.busy, true); assert.equal(state.world.busy, false); assert.equal(opened.getContext().busy, false);
    assert.equal(world.open(command, sceneId), false);
    opened.setBusy(false);
    assert.equal(await world.open(command, sceneId), true);
    await opened.applied({});
  }
  assert.deepEqual(events, [['build', 'camera2d-inspect'], ['world', 'camera2d-inspect'], ['world', 'camera2d.create', sceneId],
    ['build', 'hud2d-inspect'], ['world', 'hud2d-inspect'], ['world', 'hud2d.create', sceneId]]);
});
