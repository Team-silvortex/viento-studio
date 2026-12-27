// Source-preserving menu edit proposals only. The caller owns saved directory
// identities, current form rows, review, ordinary Save and runtime admission.
import { parseProjectMenuItems, projectMenuTextValid, PROJECT_MENU_LIMITS } from './project-menu.mjs';
import { parseJsonSource, locateJsonSource } from './json-source.mjs';
import { canonicalJson } from './canonical-json.mjs';

export const PROJECT_MENU_ITEM_EDIT_LIMITS = Object.freeze({ parameterCharacters: 4096 });
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const ID = /^[a-z][a-z0-9_]{0,47}$/;
const full = (pattern, value) => typeof value === 'string' && pattern.exec(value)?.[0] === value;
const invalid = (reason, detail) => {
  throw Object.assign(new TypeError('Expected a valid menu and an explicit, available item edit.'), {
    errorCode: 'project_menu_item_edit_invalid', reason, ...(detail ? { detail } : {}),
  });
};
function record(input, fields) {
  if (!input || typeof input !== 'object' || Array.isArray(input)
    || ![Object.prototype, null].includes(Object.getPrototypeOf(input))) invalid('fields');
  const descriptors = Object.getOwnPropertyDescriptors(input), keys = Reflect.ownKeys(descriptors);
  if (keys.length !== fields.length || keys.some(key => typeof key !== 'string' || !fields.includes(key))) invalid('fields');
  const output = {};
  for (const key of fields) {
    const descriptor = descriptors[key];
    if (!descriptor?.enumerable || !Object.hasOwn(descriptor, 'value')) invalid('fields');
    Object.defineProperty(output, key, { value: descriptor.value, enumerable: true });
  }
  return output;
}
function context(input) {
  const { sceneIds, currentSceneId } = input;
  if (!full(UUID, currentSceneId) || !Array.isArray(sceneIds)
    || ![Array.prototype, null].includes(Object.getPrototypeOf(sceneIds))) invalid('context');
  const descriptors = Object.getOwnPropertyDescriptors(sceneIds), size = descriptors.length?.value;
  if (!Number.isSafeInteger(size) || size < 1 || size > 32 || Reflect.ownKeys(descriptors).length !== size + 1) invalid('context');
  const ids = [];
  for (let index = 0; index < size; index++) {
    const descriptor = descriptors[index];
    if (!descriptor?.enumerable || !Object.hasOwn(descriptor, 'value') || !full(UUID, descriptor.value) || ids.includes(descriptor.value)) invalid('context');
    ids.push(descriptor.value);
  }
  if (!ids.includes(currentSceneId)) invalid('context');
  return { sceneIds: ids, currentSceneId, displayMode: 'scene' };
}
function parse(content, options) {
  if (typeof content !== 'string') invalid('input');
  try { return parseProjectMenuItems(content, options); }
  catch (error) {
    if (error?.errorCode !== 'build_project_menu_configuration_invalid') throw error;
    const failure = Object.assign(new TypeError('The complete menu must be valid before proposing a target edit.'), {
      errorCode: 'project_menu_item_edit_invalid', reason: 'menu', menuReason: error.reason,
    });
    throw failure;
  }
}
function target(value, options) {
  if (!full(UUID, value) || value === options.currentSceneId || !options.sceneIds.includes(value)) invalid('target');
  return value;
}
function result(content, options) {
  // The menu's byte budget is independent of its enclosing ordinary String
  // parameter. A convenience proposal must satisfy both existing contracts.
  if (content.length > PROJECT_MENU_ITEM_EDIT_LIMITS.parameterCharacters) invalid('limit', 'parameter_characters');
  parse(content, options);
  return content;
}
function location(content, pointer) {
  const parsed = parseJsonSource(content), range = locateJsonSource(parsed, pointer);
  if (!parsed.ok || !range?.exact || range.encoding !== 'utf-16') invalid('menu');
  return range;
}

/** Paused menus have no navigation targets. */
export function inspectProjectMenuTargets(itemsJson, input, displayMode = 'scene') {
  const options = context(record(input, ['sceneIds', 'currentSceneId'])), items = parse(itemsJson, { ...options, displayMode });
  const targets = items.flatMap((item, index) => ['scene', 'retry'].includes(item.command)
    ? [Object.freeze({ id: item.id, label: item.label, command: item.command, targetSceneId: item.targetSceneId, index })] : []);
  return Object.freeze({ items, targets: Object.freeze(targets), canAppend: displayMode === 'scene' && items.length < PROJECT_MENU_LIMITS.items });
}


const buttonFields = Object.freeze({
  label: Object.freeze(['itemId', 'label']),
  append: Object.freeze(['itemId', 'label', 'command']),
  remove: Object.freeze(['itemId']),
});

export function projectMenuButtonFields(action) {
  if (typeof action !== 'string' || !Object.hasOwn(buttonFields, action)) invalid('action');
  return buttonFields[action];
}

// Commands without a destination. A restart begins with an empty overlay,
// editable through the existing typed state editor. Navigation still requires
// an explicit member selected in the navigation editor.
export const projectMenuButtonLabelValid = label => projectMenuTextValid(label) && label.trim().length > 0;
export const projectMenuButtonIdValid = id => full(ID, id);

export function projectMenuButtonCommands(mode) {
  if (mode === 'paused') return Object.freeze(['resume', 'finish']);
  if (mode === 'scene') return Object.freeze(['finish', 'restart']);
  invalid('mode');
}

/** A single UTF-16 splice, also usable inside the outer parameter String. */
export function projectMenuButtonEditPlan(itemsJson, action, input, displayMode = 'scene') {
  const value = record(input, [...projectMenuButtonFields(action), 'sceneIds', 'currentSceneId']);
  const options = { ...context(value), displayMode }, items = parse(itemsJson, options);
  const { itemId, label, command } = value;
  if (!projectMenuButtonIdValid(itemId) || (action !== 'remove' && !projectMenuButtonLabelValid(label))) invalid('item');
  const index = items.findIndex(item => item.id === itemId);
  function replace(start, end, insert, selectedId = itemId) {
    const next = itemsJson.slice(0, start) + insert + itemsJson.slice(end);
    return Object.freeze({ itemsJson: result(next, options), start, end, insert, selectedId });
  }
  if (action === 'append') {
    if (items.length >= PROJECT_MENU_LIMITS.items) invalid('limit', 'items');
    if (index !== -1 || !projectMenuButtonCommands(displayMode).includes(command)) invalid('item');
    const { end } = location(itemsJson, '/' + (items.length - 1));
    const item = { id: itemId, label, command, ...(command === 'restart' ? { values: {} } : {}) };
    return replace(end, end, ',' + JSON.stringify(item));
  }
  if (index < 0) invalid('item');
  if (action === 'label') {
    if (items[index].label === label) return replace(0, 0, '');
    const { start, end } = location(itemsJson, '/' + index + '/label');
    return replace(start, end, JSON.stringify(label));
  }
  if (items.length === 1) invalid('last_item');
  const current = location(itemsJson, '/' + index);
  // Remove the selected token and one adjoining separator. The other items
  // retain their exact original spelling, including escaped IDs and values.
  if (index + 1 < items.length) {
    return replace(current.start, location(itemsJson, '/' + (index + 1)).start, '', items[index + 1].id);
  }
  return replace(location(itemsJson, '/' + (index - 1)).end, current.end, '', items[index - 1].id);
}

// Expose the exact pair of UTF-16 ranges as well as the validated result so
// first creation can lift the same operation through its enclosing JSON String.
export function projectMenuItemMovePlan(itemsJson, input, displayMode = 'scene') {
  const value = record(input, ['itemId', 'direction', 'sceneIds', 'currentSceneId']);
  const options = { ...context(value), displayMode }, items = parse(itemsJson, options);
  if (!full(ID, value.itemId)) invalid('item');
  if (!['up', 'down'].includes(value.direction)) invalid('direction');
  const index = items.findIndex(item => item.id === value.itemId);
  if (index < 0) invalid('item');
  const first = value.direction === 'up' ? index - 1 : index;
  if (first < 0 || first + 1 >= items.length) invalid('boundary');
  const left = location(itemsJson, '/' + first), right = location(itemsJson, '/' + (first + 1));
  const next = itemsJson.slice(0, left.start) + itemsJson.slice(right.start, right.end)
    + itemsJson.slice(left.end, right.start) + itemsJson.slice(left.start, left.end) + itemsJson.slice(right.end);
  return Object.freeze({ itemsJson: result(next, options), offsets: Object.freeze([left.start, left.end, right.start, right.end]) });
}

/** Move by stable ID without reprinting either item or its separator. */
export function moveProjectMenuItem(itemsJson, input, displayMode = 'scene') {
  return projectMenuItemMovePlan(itemsJson, input, displayMode).itemsJson;
}

/** Replace only the selected existing target String token, retaining all other bytes. */
export function editProjectMenuItemTarget(itemsJson, input) {
  const value = record(input, ['itemId', 'targetSceneId', 'sceneIds', 'currentSceneId']), options = context(value);
  const nextTarget = target(value.targetSceneId, options), items = parse(itemsJson, options);
  if (!full(ID, value.itemId)) invalid('item');
  const index = items.findIndex(item => item.id === value.itemId), item = items[index];
  if (!item || !['scene', 'retry'].includes(item.command)) invalid('item');
  if (item.targetSceneId === nextTarget) return result(itemsJson, options);
  const range = location(itemsJson, `/${index}/targetSceneId`);
  return result(itemsJson.slice(0, range.start) + JSON.stringify(nextTarget) + itemsJson.slice(range.end), options);
}

/** Append one explicitly configured navigation item; never initialize gameplay state. */
export function appendProjectMenuNavigationItem(itemsJson, input) {
  const value = record(input, ['id', 'label', 'command', 'targetSceneId', 'sceneIds', 'currentSceneId']), options = context(value);
  const nextTarget = target(value.targetSceneId, options), items = parse(itemsJson, options);
  if (items.length >= PROJECT_MENU_LIMITS.items) invalid('limit', 'items');
  if (!full(ID, value.id) || items.some(item => item.id === value.id) || !projectMenuTextValid(value.label)
    || !['scene', 'retry'].includes(value.command)) invalid('item');
  // Every serialized field has already been captured as a primitive. Only the
  // new item is serialized; old keys, escapes, numbers and whitespace stay raw.
  const item = { id: value.id, label: value.label, command: value.command, targetSceneId: nextTarget,
    ...(value.command === 'retry' ? { values: {} } : {}) };
  const range = location(itemsJson, `/${items.length - 1}`), addition = ',' + JSON.stringify(item);
  return result(itemsJson.slice(0, range.end) + addition + itemsJson.slice(range.end), options);
}

/** Replace only one retry/restart overlay. Equal scalar values retain every
 * original literal and key spelling, including an omitted empty overlay. */
export function editProjectMenuItemValues(itemsJson, input) {
  const value = record(input, ['itemId', 'valuesJson', 'sceneIds', 'currentSceneId']), options = context(value);
  const items = parse(itemsJson, options);
  if (!full(ID, value.itemId)) invalid('item');
  const index = items.findIndex(item => item.id === value.itemId), item = items[index];
  if (!item || !['retry', 'restart'].includes(item.command)) invalid('item');
  // Bound the lexical input before scanning it. The complete result below must
  // also satisfy the existing menu bytes, scalar overlay and String budgets.
  if (typeof value.valuesJson !== 'string' || value.valuesJson.length > PROJECT_MENU_LIMITS.bytes
    || new TextEncoder().encode(value.valuesJson).length > PROJECT_MENU_LIMITS.bytes) invalid('values');
  const parsed = parseJsonSource(value.valuesJson);
  if (!parsed.ok || !parsed.value || typeof parsed.value !== 'object' || Array.isArray(parsed.value)) invalid('values');
  const supplied = locateJsonSource(parsed, '');
  if (!supplied?.exact || supplied.encoding !== 'utf-16') invalid('values');
  const token = value.valuesJson.slice(supplied.start, supplied.end);
  let candidate;
  if (Object.hasOwn(item, 'values')) {
    const range = location(itemsJson, `/${index}/values`);
    candidate = itemsJson.slice(0, range.start) + token + itemsJson.slice(range.end);
  } else {
    const range = location(itemsJson, `/${index}`), end = range.end - 1;
    if (itemsJson[end] !== '}') invalid('menu');
    candidate = itemsJson.slice(0, end) + ',"values":' + token + itemsJson.slice(end);
  }
  // Parsing the whole candidate uses the same strict key/scalar/byte rules as
  // runtime admission. Equality is independent of key order and JSON spelling;
  // a no-op does not spend the String budget on text that will not be published.
  const next = parse(candidate, options)[index].values || {};
  return canonicalJson(item.values || {}) === canonicalJson(next) ? result(itemsJson, options) : result(candidate, options);
}
