// Use only the editor's script dialog, typed drafts and named reference pickers.
// The native worker computes independent read-only edits at the same revision.
import assert from 'node:assert/strict';
import { listScriptStarters } from '../../../engine/script-authoring.mjs';
import { GODOT_CHARACTER_HEALTH_DEFAULTS as healthDefaults } from '../../../engine/godot-character-health-script.mjs';
import { GODOT_PLATFORMER_COURSE_DEFAULTS as courseDefaults } from '../../../engine/godot-platformer-course-script.mjs';

export async function createBehaviors(ports, { scene, loss, assembly, player, spikes, track, clip }) {
  const { click, fill, ready, wait, evaluate, authors, read, saved, savedIdle, leaveEditor,
    selectScene, closeBuild, capture, commandFor, lese, report } = ports;
  const scripts = {}, starters = listScriptStarters();
  const el = selector => 'document.querySelector(' + JSON.stringify(selector) + ')';
  const value = selector => evaluate(el(selector) + '.value');
  const editor = "(await import('/web/modules/app-state.js')).appState";
  const changes = (before, after) => [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter(path => before[path] !== after[path]).sort();
  const meta = id => 'metadata/documents/' + id + '.json';
  for (const [name, starter] of Object.entries({
    course: 'platformer-course', health: 'character-health', sensor: 'physics-sensor',
    sound: 'project-event-audio', reaction: 'project-animation-event', navigation: 'event-scene-switch', menu: 'project-menu',
  })) {
    const file = 'documents/scripts/' + name + '.txt', id = 'godot-' + starter;
    const before = await authors(), expected = starters.find(row => row.id === id).content;
    await click('#scriptCreateBtn');
    await fill('#scriptCreateStarter', id);
    await fill('#scriptCreateType', 'document');
    await fill('#scriptCreatePath', file);
    await click('#scriptCreateApply');
    await wait(() => evaluate(editor + '.isCreating && !' + el('#scriptCreateDialog') + '.open'), 'script draft ' + name);
    assert.equal(await value('#docSourceEditor'), expected);
    assert.deepEqual(await authors(), before);
    await click('#docSaveBtn');
    const script = await saved(file);
    await savedIdle();
    assert.equal(await read(file), expected);
    assert.deepEqual(changes(before, await authors()), [file, meta(script.id)].sort());
    scripts[name] = script.id;
    await leaveEditor();
  }
  report.checks.push('Seven official Godot scripts were saved individually from New script. Every TXT matched its starter exactly.');

  const form = '#sceneBehaviorCreate', scalar = form + 'Scalars';
  const params = () => value(form + 'Parameters');
  const parsed = async () => JSON.parse(await params());
  const result = {};
  report.parameterChecks = [];
  let current;
  const verify = async (source, args, scope) => {
    const vm = await lese({ ...(scope ? { scope } : {}), expectedWorldId: current.worldId, expectedRevision: current.revision, source, arguments: args });
    assert.deepEqual(await parsed(), vm);
    report.parameterChecks.push({ sceneId: current.sceneId, operation: source.split(' = ')[1].split('(')[0], field: args.field || 'items_json' });
  };
  async function parameter(name, item, reference) {
    const before = await params(), type = typeof item;
    if (!reference) {
      if (Object.hasOwn(JSON.parse(before), name)) {
        await fill(scalar + 'Select', name);
        await click(scalar + 'Load');
        assert.equal(await value(scalar + 'Type'), type);
      } else {
        await click(scalar + 'New');
        await fill(scalar + 'Name', name);
        await fill(scalar + 'Type', type);
      }
      await fill(scalar + 'Value', item);
      await click(scalar + 'Use');
    } else {
      const media = reference === 'Audio' || reference === 'Animation';
      const picker = form + (media ? reference : 'References');
      await click(picker + 'Load');
      if (reference === 'scene') await fill(picker + 'Assembly', assembly.id);
      if (!media) await fill(picker + 'Kind', reference);
      await fill(picker + 'Parameter', name);
      await fill(picker + (media ? reference === 'Audio' ? 'Track' : 'Clip' : 'Choice'), item);
      await click(picker + 'Use');
    }
    await wait(async () => (await parsed())[name] === item, 'set ' + name);
    await verify('fn main(scene: string, parameters: string, field: string, kind: string, value: string) = '
      + 'studio.behavior.creation.parameters.set(scene_object_id: scene, parameters: parameters, parameter: field, value_type: kind, value: value)',
    { scene: current.sceneId, parameters: before, field: name, kind: type, value: String(item) });
  }

  async function bind(target, name, specs) {
    const file = 'documents/behaviors/' + name + '.json', before = await authors();
    const command = await commandFor(assembly.id, assembly.sourcePath, 'project');
    current = { ...command.selection, sceneId: target.id };
    await selectScene(target);
    await click('#projectBuildCreateBehavior');
    await fill(form + 'Type', 'document');
    await fill(form + 'Path', file);
    const expected = [];
    for (const [key, instance, defaults, fields] of specs) {
      if (expected.length) await click(form + 'AddBinding');
      await fill(form + 'Source', scripts[key]);
      await fill(form + 'Instance', instance);
      assert.deepEqual(await parsed(), {});
      if (defaults) {
        await click(form + 'AddMissingParameters');
        if (defaults !== true) assert.deepEqual(await parsed(), defaults);
      }
      for (const [field, item, picker] of fields) await parameter(field, item, picker);
      if (key === 'menu') await retry();
      expected.push(await parsed());
    }
    await click(form + 'Check');
    await ready(form + 'Save');
    const reviewed = await evaluate(el(form + 'SourceText') + '.textContent');
    const declaration = JSON.parse(reviewed);
    assert.equal(declaration.sceneObjectId, target.id);
    assert.deepEqual(declaration.bindings.map(row => row.parameters), expected);
    assert.deepEqual(await authors(), before);
    await evaluate(el(form + 'SourceText') + '.scrollIntoView({block:"center",behavior:"instant"})');
    await capture(name + '-bindings.png');
    await click(form + 'Save');
    await ready(form + 'Open');
    const record = await saved(file);
    const after = await authors();
    assert.deepEqual(changes(before, after), [file, meta(record.id), meta(target.id)].sort());
    assert.equal(await read(file), reviewed);
    for (const [index, [key, instance]] of specs.entries()) {
      const binding = declaration.bindings[index];
      assert.equal(binding.instanceId, instance);
      assert.equal(binding.implementation.sourceObjectId, scripts[key]);
      result[key] = binding;
    }
    await click(form + 'Close');
    await wait(() => evaluate('!' + el(form + 'Dialog') + '.open'), 'saved behaviors closed');
    await closeBuild();
    report.checks.push('Saved ' + file + ' with ' + specs.length + (specs.length === 1 ? ' reviewed binding.' : ' reviewed bindings.')
      + ' Native Lese matched every typed edit and named reference.');
  }

  async function retry() {
    const picker = form + 'Menu', values = picker + 'Values';
    const load = async () => {
      await click(picker + 'Load');
      await fill(picker + 'Assembly', assembly.id);
      await ready(picker + 'Target');
    };
    const items = async () => JSON.parse((await parsed()).items_json);
    await load();
    await fill(picker + 'NewId', 'retry');
    await fill(picker + 'NewLabel', 'Try again');
    await fill(picker + 'Command', 'retry');
    await fill(picker + 'Target', scene.id);
    const before = await params();
    await click(picker + 'Append');
    await wait(async () => (await items()).some(item => item.id === 'retry'), 'named retry target');
    await verify('fn main(scene: string, assembly: string, parameters: string, target: string) = '
      + 'studio.behavior.creation.menu.append(scene_object_id: scene, assembly_object_id: assembly, parameters: parameters, '
      + 'item_id: "retry", label: "Try again", command: "retry", target_scene_id: target)',
    { scene: loss.id, assembly: assembly.id, parameters: before, target: scene.id });
    await load();
    await fill(values + 'Select', 'retry');
    await click(values + 'Load');
    const raw = await params();
    await fill(values + 'RecoveryActor', player);
    assert.equal(await value(values + 'RecoveryMode'), 'both');
    await click(values + 'RecoveryUse');
    assert.equal(await params(), raw);
    assert.equal(await evaluate(el(picker + 'Order') + '.disabled'), true);
    await evaluate(el(values + 'RecoveryUse') + '.scrollIntoView({block:"center",behavior:"instant"})');
    await capture('recovery.png');
    await click(values + 'Apply');
    await wait(async () => (await items()).find(item => item.id === 'retry').values?.health === 2, 'named recovery');
    await verify('fn main(scene: string, assembly: string, parameters: string, player: string) = '
      + 'studio.behavior.creation.menu.recover(scene_object_id: scene, assembly_object_id: assembly, parameters: parameters, '
      + 'item_id: "retry", instance_id: player, mode: "both")',
    { scene: loss.id, assembly: assembly.id, parameters: raw, player }, 'menu-edit');

    await ready(picker + 'MoveUp');
    assert.equal(await value(picker + 'Assembly'), assembly.id);
    assert.equal(await value(picker + 'Order'), 'retry');
    const original = await params(), [finish, retryItem] = await items();
    assert.deepEqual(retryItem, { id: 'retry', label: 'Try again', command: 'retry', targetSceneId: scene.id,
      values: { health: result.health.parameters.max_health, ['course.' + result.course.bindingId + '.revive']: true } });
    assert.equal(await evaluate(el(picker + 'MoveDown') + '.disabled'), true);
    await click(picker + 'MoveUp');
    await wait(async () => (await items())[0].id === 'retry', 'retry first');
    assert.deepEqual(await items(), [retryItem, finish]);
    await verify('fn main(scene: string, assembly: string, parameters: string) = '
      + 'studio.behavior.creation.menu.move(scene_object_id: scene, assembly_object_id: assembly, parameters: parameters, '
      + 'item_id: "retry", direction: "up")',
    { scene: loss.id, assembly: assembly.id, parameters: original }, 'menu-edit');
    await ready(picker + 'MoveDown');
    assert.equal(await value(picker + 'Order'), 'retry');
    assert.equal(await evaluate(el(picker + 'MoveUp') + '.disabled'), true);
    await evaluate(el(picker + 'Order') + '.scrollIntoView({block:"center",behavior:"instant"})');
    await capture('button-order.png');
    report.checks.push('Staged both recovery values by character and moved Try again above Exit without reloading or typing JSON. Native Lese matched both parameter drafts.');
  }

  await bind(scene, 'course', [
    ['course', player, courseDefaults, [['spawn_x', 296]]],
    ['health', player, healthDefaults, [['max_health', 2]]],
    ['sensor', spikes, null, [['entered_event', healthDefaults.damage_event], ['exited_event', '']]],
    ['sound', player, null, [['event_name', healthDefaults.hurt_event], ['track_id', ''], ['instance_id', ''],
      ['track_id', track, 'Audio'], ['instance_id', player, 'instance']]],
    ['reaction', player, null, [['event_name', healthDefaults.hurt_event], ['clip_id', ''], ['clip_id', clip, 'Animation']]],
    ['navigation', player, null, [['event_name', healthDefaults.depleted_event], ['target_scene_id', ''], ['payload_filter', ''],
      ['target_scene_id', loss.id, 'scene'], ['payload_filter', player, 'instance']]],
  ]);
  const menuActor = JSON.parse(await read(loss.sourcePath)).actors[0].instanceId;
  await bind(loss, 'retry', [['menu', menuActor, true, [['title', 'Out of health']]]]);
  return result;
}
