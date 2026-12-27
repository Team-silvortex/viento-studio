import assert from 'node:assert/strict';
import { PROJECT_MENU_DEFAULT_ITEMS } from '../../../engine/project-menu.mjs';
import { LESELANG_MENU_SCOPE } from '../../../engine/leselang-control.mjs';

// The author only touches the starter defaults and the typed controls. Compare
// every intermediate fragment with a fresh, zero-write native VM execution.
export async function fillFirstMenuButtons({ sceneId, assemblyId, params, vmRun, enabled, click, fill, value,
  wait, call, evaluate, screenshot, report, exerciseRemoval = false }) {
  const prefix = '#sceneBehaviorCreateMenu';
  const ui = suffix => prefix + suffix;
  const items = async () => JSON.parse(JSON.parse(await params()).items_json);
  const original = await params();
  const { display_mode: mode, items_json: manual } = JSON.parse(original);
  assert.ok(['scene', 'paused'].includes(mode));
  assert.equal(manual, undefined);
  await enabled('#sceneBehaviorCreateAddMissingParameters');
  await click('#sceneBehaviorCreateAddMissingParameters');
  await wait(async () => JSON.parse(await params()).items_json === PROJECT_MENU_DEFAULT_ITEMS, 'load the official starter button');
  const seeded = await vmRun('fn main(scene: string, parameters: string, value: string) = studio.behavior.creation.parameters.set(scene_object_id: scene, parameters: parameters, parameter: "items_json", value_type: "string", value: value)',
    { scene: sceneId, parameters: original, value: PROJECT_MENU_DEFAULT_ITEMS });
  assert.equal(await params(), seeded);
  const evidence = { sceneId, mode, operations: [], layouts: {} };
  (report.buttonEditing ??= []).push(evidence);
  await enabled(ui('Load')); await click(ui('Load')); await enabled(ui('Assembly'));
  await fill(ui('Assembly'), assemblyId, 'change'); await enabled(ui('EditLabel'));
  assert.equal(await value(ui('Order')), 'finish');
  async function commit(op, inputs, control = 'UseButton') {
    const before = await params();
    const fields = { scene_object_id: sceneId, assembly_object_id: assemblyId, parameters: before, ...inputs };
    await enabled(ui(control)); await click(ui(control));
    await wait(async () => await params() !== before, 'apply menu draft ' + op);
    const names = Object.keys(fields);
    const program = 'fn main(' + names.map(key => key + ': string').join(', ') + ') = studio.behavior.menu.' + op
      + '(' + names.map(key => key + ': ' + key).join(', ') + ')';
    const fragment = await vmRun(program, fields, LESELANG_MENU_SCOPE);
    assert.equal(await params(), fragment, op + ' produced different editor and VM bytes');
    evidence.operations.push({ op, selected: await value(ui('Order')), items: await items() });
  }
  await click(ui('EditLabel'));
  await enabled(ui('Label')); await fill(ui('Label'), 'Abandoned label');
  assert.equal(await evaluate("document.querySelector('#sceneBehaviorCreateCheck').disabled"), true);
  assert.equal(await evaluate("document.querySelector('#sceneBehaviorCreateParameters').disabled"), true);
  await click(ui('CancelButton')); assert.equal(await params(), seeded);
  await enabled('#sceneBehaviorCreateCheck');
  await enabled(ui('EditLabel')); await click(ui('EditLabel'));
  await fill(ui('Label'), 'Exit preview');
  await commit('set_label', { item_id: 'finish', label: 'Exit preview' });
  const renamed = await params();
  if (exerciseRemoval || mode === 'paused') {
    await enabled(ui('AddAction')); await click(ui('AddAction'));
    const item_id = mode === 'paused' ? 'resume' : 'draft_restart';
    const command = mode === 'paused' ? 'resume' : 'restart';
    const label = mode === 'paused' ? 'Resume game' : 'Temporary restart';
    await enabled(ui('Action')); await fill(ui('Action'), command, 'change');
    await fill(ui('ActionId'), 'finish'); await fill(ui('Label'), label);
    assert.equal(await evaluate("document.querySelector('#sceneBehaviorCreateMenuUseButton').disabled"), true);
    await fill(ui('ActionId'), item_id);
    if (mode === 'paused') {
      for (const lang of ['en', 'ja', 'zh-CN']) {
        await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
        await evaluate("(await import('/web/i18n/index.js')).applyLanguage(" + JSON.stringify(lang) + ")");
        await evaluate("document.querySelector('#sceneBehaviorCreateMenuActionId').scrollIntoView({block:'center'})");
        const measured = await evaluate(`(() => {
          const dialog = document.querySelector('#sceneBehaviorCreateDialog');
          const button = document.querySelector('#sceneBehaviorCreateMenuUseButton');
          const bounds = button.getBoundingClientRect();
          return { page: document.documentElement.scrollWidth, width: innerWidth, client: dialog.clientWidth, scroll: dialog.scrollWidth,
            enabled: !button.disabled && bounds.width > 0, visible: bounds.left >= 0 && bounds.right <= innerWidth && bounds.top >= 0 && bounds.bottom <= innerHeight };
        })()`);
        assert.equal(await evaluate("document.querySelector('#sceneBehaviorCreateCheck').disabled"), true);
        assert.equal(await evaluate("document.querySelector('#sceneBehaviorCreateBindingList').disabled"), true);
        evidence.layouts[lang] = measured;
        await screenshot('full-menu-buttons-' + lang + '-390.png');
        assert.ok(measured.page <= 391 && measured.scroll <= measured.client + 1 && measured.enabled && measured.visible, JSON.stringify(measured));
        assert.equal(await value(ui('Label')), label); assert.equal(await value(ui('ActionId')), item_id); assert.equal(await value(ui('Action')), command);
      }
      await call('Emulation.clearDeviceMetricsOverride');
      await evaluate("(await import('/web/i18n/index.js')).applyLanguage('en')");
    }
    await commit('append_action', { item_id, label, command });
    assert.equal(await value(ui('Order')), item_id);
    if (exerciseRemoval) {
      await enabled(ui('Remove')); await click(ui('Remove')); await click(ui('CancelButton'));
      assert.equal((await items()).at(-1).id, item_id);
      await click(ui('Remove')); await commit('remove', { item_id });
      assert.equal(await params(), renamed);
    } else {
      await commit('move', { item_id, direction: 'up' }, 'MoveUp');
      assert.deepEqual((await items()).map(row => row.command), ['resume', 'finish']);
    }
  }
}
