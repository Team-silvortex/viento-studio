// Earlier restart/pause/reference pilots intentionally begin before the public
// game's menu, pause and restart authoring. Project only their disposable copy
// back to that explicit gameplay-only setup. Never changes the live example,
// historical evidence, generated output or runtime capability admission.
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { GODOT_PROJECT_MENU_SCRIPT } from '../../../engine/godot-project-menu-script.mjs';
import { GODOT_ACTION_PROJECT_PAUSE_SCRIPT } from '../../../engine/godot-project-pause-script.mjs';
import { GODOT_ACTION_SCENE_RESTART_SCRIPT } from '../../../engine/godot-scene-restart-script.mjs';

const id = n => `c011ec70-2026-4113-8113-${String(n).padStart(12, '0')}`;
const added = [
  { id: id(116), path: 'documents/scripts/menu.txt', source: GODOT_PROJECT_MENU_SCRIPT },
  { id: id(117), path: 'documents/scripts/pause.txt', source: GODOT_ACTION_PROJECT_PAUSE_SCRIPT },
  { id: id(118), path: 'documents/scripts/restart.txt', source: GODOT_ACTION_SCENE_RESTART_SCRIPT },
];
const fail = () => { throw new TypeError('Expected the current registered topdown example in an isolated temporary author copy.'); };
export async function prepareTopdownGameplayFixture(author) {
  const root = await fs.realpath(author), temporary = await fs.realpath(os.tmpdir());
  if (!root.startsWith(temporary + path.sep)) fail();
  const read = async name => JSON.parse(await fs.readFile(path.join(root, name), 'utf8'));
  const write = (name, value) => fs.writeFile(path.join(root, name), JSON.stringify(value, null, 2) + '\n');
  if ((await read('workspace.json')).id !== id(1)) fail();
  // Require exact known registrations and sources before removing any fixture
  // data. A future author change must be reviewed, not silently normalized.
  for (const row of added) {
    const record = await read(`metadata/documents/${row.id}.json`);
    if (record.id !== row.id || record.sourcePath !== row.path || record.documentType !== 'script'
      || await fs.readFile(path.join(root, row.path), 'utf8') !== row.source) fail();
  }
  const ids = new Set(added.map(row => row.id)), values = { score: 0, health: 3, door_open: false };
  const records = [];
  for (const [name, number] of [['start', 40], ['level', 41], ['win', 42], ['fail', 43]]) {
    const manifestPath = `documents/behaviors/${name}.json`, manifest = await read(manifestPath);
    if (name === 'level') {
      const controls = manifest.bindings.filter(row => ids.has(row.implementation.sourceObjectId));
      if (controls.length !== 3 || controls.some(row => row.instanceId !== id(301))) fail();
      manifest.bindings = manifest.bindings.filter(row => !ids.has(row.implementation.sourceObjectId));
      if (manifest.bindings.length !== 11) fail();
    } else {
      if (manifest.bindings.length !== 1 || manifest.bindings[0].implementation.sourceObjectId !== id(name === 'start' ? 121 : 116)) fail();
      const binding = manifest.bindings[0];
      binding.implementation.sourceObjectId = id(113);
      binding.parameters = { action_name: 'start_retry', target_scene_id: id(31), state_values_json: JSON.stringify(values) };
    }
    const recordPath = `metadata/documents/${id(number)}.json`, record = await read(recordPath);
    record.relations = record.relations.filter(row => !ids.has(row.targetId) && row.targetId !== id(121));
    records.push([manifestPath, manifest], [recordPath, record]);
  }
  const input = await read('documents/inputs/keyboard.json');
  input.actions = input.actions.filter(row => !['pause', 'restart_game', 'save_checkpoint'].includes(row.name));
  if (input.actions.length !== 1 || input.actions[0].name !== 'start_retry') fail();
  for (const [name, value] of records) await write(name, value);
  await write('documents/inputs/keyboard.json', input);
  for (const name of ['start', 'level', 'win', 'fail']) {
    const hudPath = `documents/hud/${name}.json`, hud = await read(hudPath);
    const controls = hud.elements.find(row => row.content?.kind === 'literal' && (name === 'level'
      ? row.content.text.includes('Arrows: move') : row.content.text.includes('Click a button')));
    if (!controls) fail();
    controls.content.text = name === 'level' ? 'Arrows: move | Collect 3 crystals | Red zone hurts on entry'
      : name === 'start' ? 'Enter / Space: start | Esc: end preview' : 'Enter / Space: new attempt | Esc: end preview';
    if (name !== 'level') controls.fontSize = 24;
    await write(hudPath, hud);
  }
  for (const row of added) {
    await fs.rm(path.join(root, row.path));
    await fs.rm(path.join(root, `metadata/documents/${row.id}.json`));
  }
  return Object.freeze({ kind: 'explicit-disposable-gameplay-only-author-fixture', removedControllerIds: [...ids],
    titleAndResultInput: 'ordinary-retry-binding', levelBindings: 11, levelSources: 5,
    actions: ['start_retry'], runtimeOrGeneratedChanges: false });
}
