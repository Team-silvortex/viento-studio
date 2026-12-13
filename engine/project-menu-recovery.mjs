// Resolve a button against the saved assembly, never against the menu actor.
// The resulting values are an ordinary retry/restart overlay. No runtime or
// publication port is needed to preview a recovery action.
import { inspectSceneBehaviorCreateMenu, proposeSceneBehaviorCreateMenuValues } from './scene-behavior-create-menu.mjs';
import { listSceneBehaviorCreateStringParameters } from './scene-behavior-create-references.mjs';
import { parseJsonSource, locateJsonSource } from './json-source.mjs';
import { PROJECT_MENU_LIMITS } from './project-menu.mjs';
import { projectSharedStateKey, projectSharedStateScalar } from './project-shared-state.mjs';

function invalid(reason) {
  throw Object.assign(new TypeError('Choose a saved character and compatible menu recovery settings.'),
    { errorCode: 'project_menu_recovery_invalid', reason });
}

export function recoveryMember(item, members, sceneId) {
  const id = item?.command === 'retry' ? item.targetSceneId : item?.command === 'restart' ? sceneId : null;
  return id ? members?.find(member => member.objectId === id) : undefined;
}

// Both the local row editor and Lese start from already validated menu data.
// Bound the entire overlay before the editor touches any of its draft rows.
export function mergeMenuRecoveryValues(item, members, sceneId, values, { instanceId, health, checkpoint }) {
  if (typeof health !== 'boolean' || typeof checkpoint !== 'boolean' || !(health || checkpoint)) invalid('mode');
  const member = recoveryMember(item, members, sceneId);
  const actor = member?.recovery?.find(row => row.instanceId === instanceId);
  if (!actor) invalid('instance');
  if (health && (!actor.healthKey || !Number.isInteger(actor.maxHealth) || actor.maxHealth < 1 || actor.maxHealth > 1000000)) invalid('health');
  if (checkpoint && !actor.courseBindingId) invalid('checkpoint');
  const revive = actor.courseBindingId && 'course.' + actor.courseBindingId + '.revive';
  if (actor.healthKey && actor.healthKey === revive) invalid('collision');
  const next = { ...values };
  if (health) next[actor.healthKey] = actor.maxHealth;
  if (checkpoint) next[revive] = true;
  if (Object.keys(next).length > PROJECT_MENU_LIMITS.valueKeys) invalid('keys');
  let bytes = 0;
  for (const [key, value] of Object.entries(next)) {
    if (!projectSharedStateKey(key)) invalid('key');
    bytes += key.length + projectSharedStateScalar(value).bytes;
  }
  if (bytes > PROJECT_MENU_LIMITS.valueBytes) invalid('bytes');
  return Object.freeze(next);
}

// Preserve the original key spelling, scalar literals and whitespace when
// updating or extending the overlay. A deliberate deletion uses the ordinary
// full replacement path. The caller validates the resulting complete menu.
export function menuValuesSource(itemsJson, itemId, next) {
  const fallback = JSON.stringify(next);
  if (typeof itemsJson !== 'string' || itemsJson.length > PROJECT_MENU_LIMITS.bytes) return fallback;
  const parsed = parseJsonSource(itemsJson);
  if (!parsed.ok || !Array.isArray(parsed.value)) invalid('source');
  const index = parsed.value.findIndex(item => item?.id === itemId);
  const prior = parsed.value[index]?.values;
  if (!prior || Object.keys(prior).some(key => !Object.hasOwn(next, key))) return fallback;
  const pointer = '/' + index + '/values';
  const locate = suffix => {
    const range = locateJsonSource(parsed, pointer + suffix);
    if (!range?.exact || range.encoding !== 'utf-16') invalid('source');
    return range;
  };
  const range = locate(''), changes = [], append = [];
  let text = itemsJson.slice(range.start, range.end);
  for (const [key, value] of Object.entries(next)) {
    if (!Object.hasOwn(prior, key)) append.push(JSON.stringify(key) + ':' + JSON.stringify(value));
    else if (value !== prior[key]) changes.push({ ...locate('/' + key), value });
  }
  for (const change of changes.sort((a, b) => b.start - a.start)) {
    text = text.slice(0, change.start - range.start) + JSON.stringify(change.value) + text.slice(change.end - range.start);
  }
  if (append.length) text = text.slice(0, -1) + (Object.keys(prior).length ? ',' : '') + append.join(',') + '}';
  return text;
}

export function proposeSceneBehaviorCreateMenuRecovery(input) {
  const keys = ['content', 'catalog', 'origin', 'itemId', 'instanceId', 'health', 'checkpoint'];
  if (!input || typeof input !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(input))) invalid('input');
  const fields = Object.getOwnPropertyDescriptors(input);
  if (Reflect.ownKeys(fields).length !== keys.length || keys.some(key => !fields[key]?.enumerable || !Object.hasOwn(fields[key], 'value'))) invalid('input');
  const { content, catalog, origin, itemId, instanceId, health, checkpoint } = Object.fromEntries(keys.map(key => [key, fields[key].value]));
  const menu = inspectSceneBehaviorCreateMenu({ content, catalog, origin });
  const item = menu.items.find(row => row.id === itemId);
  const next = mergeMenuRecoveryValues(item, catalog.selectedAssembly.members, catalog.scene.objectId, item?.values,
    { instanceId, health, checkpoint });
  const itemsJson = listSceneBehaviorCreateStringParameters(content).find(row => row.name === 'items_json').value;
  return proposeSceneBehaviorCreateMenuValues({ content, catalog, origin, itemId, valuesJson: menuValuesSource(itemsJson, itemId, next) });
}
