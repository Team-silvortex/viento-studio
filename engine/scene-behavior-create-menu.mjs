// Source-bound menu proposals for one first-behavior parameter fragment. Saved
// reference capture owns membership; ordinary behavior creation owns publication.
import { sceneBehaviorCreateReferencesMatchOrigin, listSceneBehaviorCreateStringParameters } from './scene-behavior-create-references.mjs';
import { inspectProjectMenuTargets, projectMenuItemMovePlan, editProjectMenuItemTarget, appendProjectMenuNavigationItem, editProjectMenuItemValues } from './project-menu-item-edit.mjs';
import { parseJsonSource, locateJsonSource } from './json-source.mjs';

const invalid = () => { throw Object.assign(new TypeError('Expected first-behavior scene menu parameters and an explicit saved assembly.'), {
  errorCode: 'scene_behavior_create_menu_invalid',
}); };
function record(input, keys) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || ![Object.prototype, null].includes(Object.getPrototypeOf(input))) invalid();
  const descriptors = Object.getOwnPropertyDescriptors(input), names = Reflect.ownKeys(descriptors);
  if (names.length !== keys.length || names.some(key => typeof key !== 'string' || !keys.includes(key))
    || keys.some(key => !descriptors[key]?.enumerable || !Object.hasOwn(descriptors[key], 'value'))) invalid();
  return Object.fromEntries(keys.map(key => [key, descriptors[key].value]));
}
function capture({ content, catalog, origin }, allowPaused = false) {
  if (!sceneBehaviorCreateReferencesMatchOrigin(catalog, origin) || !catalog.selectedAssembly) invalid();
  const members = catalog.selectedAssembly.members, scene = catalog.scene;
  if (!members.some(member => ['objectId', 'sourcePath', 'sourceRevision'].every(key => member[key] === scene[key]))) invalid();
  // The shared first-creation authority checks every scalar, duplicate decoded
  // key, Unicode value and enclosing byte budget before menu-specific parsing.
  const strings = listSceneBehaviorCreateStringParameters(content);
  const displayMode = strings.find(row => row.name === 'display_mode')?.value;
  if (displayMode !== 'scene' && !(allowPaused && displayMode === 'paused')) invalid();
  const items = strings.find(row => row.name === 'items_json');
  if (!items) invalid();
  return { displayMode, itemsJson: items.value, options: { sceneIds: members.map(member => member.objectId), currentSceneId: scene.objectId } };
}
function proposal(content, before, after) {
  if (after === before) return Object.freeze({ content, changed: false });
  const parsed = parseJsonSource(content), location = locateJsonSource(parsed, '/items_json');
  if (!parsed.ok || !location?.exact || location.encoding !== 'utf-16') invalid();
  const next = content.slice(0, location.start) + JSON.stringify(after) + content.slice(location.end);
  listSceneBehaviorCreateStringParameters(next);
  return Object.freeze({ content: next, changed: true });
}
export function inspectSceneBehaviorCreateMenu(input) {
  const value = record(input, ['content', 'catalog', 'origin']), { itemsJson, options, displayMode } = capture(value, true);
  return inspectProjectMenuTargets(itemsJson, options, displayMode);
}
export function proposeSceneBehaviorCreateMenuMove(input) {
  const value = record(input, ['content', 'catalog', 'origin', 'itemId', 'direction']);
  const { itemsJson, options, displayMode } = capture(value, true), { content, itemId, direction } = value;
  const plan = projectMenuItemMovePlan(itemsJson, { ...options, itemId, direction }, displayMode);
  const range = locateJsonSource(parseJsonSource(content), '/items_json');
  if (!range?.exact || range.encoding !== 'utf-16') invalid();
  // Each JSON escape in this already-validated string decodes to one UTF-16
  // code unit. Preserve alternative outer spellings (e.g. \u0022 vs \").
  let cursor = range.start + 1, decoded = 0;
  const [a, b, c, d] = plan.offsets.map(offset => {
    while (decoded < offset) {
      cursor += content[cursor] !== '\\' ? 1 : content[cursor + 1] === 'u' ? 6 : 2;
      decoded++;
    }
    return cursor;
  });
  const next = content.slice(0, a) + content.slice(c, d) + content.slice(b, c) + content.slice(a, b) + content.slice(d);
  if (listSceneBehaviorCreateStringParameters(next).find(row => row.name === 'items_json')?.value !== plan.itemsJson) invalid();
  return Object.freeze({ content: next, changed: true });
}
export function proposeSceneBehaviorCreateMenuTarget(input) {
  const value = record(input, ['content', 'catalog', 'origin', 'itemId', 'targetSceneId']), { itemsJson, options } = capture(value);
  const next = editProjectMenuItemTarget(itemsJson, { itemId: value.itemId, targetSceneId: value.targetSceneId, ...options });
  return proposal(value.content, itemsJson, next);
}
export function proposeSceneBehaviorCreateMenuAppend(input) {
  const value = record(input, ['content', 'catalog', 'origin', 'id', 'label', 'command', 'targetSceneId']), { itemsJson, options } = capture(value);
  const next = appendProjectMenuNavigationItem(itemsJson, { id: value.id, label: value.label, command: value.command, targetSceneId: value.targetSceneId, ...options });
  return proposal(value.content, itemsJson, next);
}

export function proposeSceneBehaviorCreateMenuValues(input) {
  const value = record(input, ['content', 'catalog', 'origin', 'itemId', 'valuesJson']), { itemsJson, options } = capture(value);
  const next = editProjectMenuItemValues(itemsJson, { itemId: value.itemId, valuesJson: value.valuesJson, ...options });
  return proposal(value.content, itemsJson, next);
}
