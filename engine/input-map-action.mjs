// A one-action edit is independent of the editor and of its publisher.
// Names are author data. Only the two checkpoint diagnostics prescribe one.
import { PROJECT_INPUT_MAP_KEYS, isProjectInputActionName, inspectProjectInputMap } from './project-input-map.mjs';
import { parseJsonSource, locateJsonSource } from './json-source.mjs';
import { renderInputMap, otherInputActions } from './input-map-source.mjs';
import { CHECKPOINT_INPUT_ACTIONS } from './checkpoint-input.mjs';

const reserved = new Map([['save_checkpoint','KeyS'], ['continue_checkpoint','KeyC']]);
const actionByCode = new Map([
  ['build_input_checkpoint_save_missing', 'save_checkpoint'],
  ['build_input_checkpoint_continue_missing', 'continue_checkpoint'],
]);
const invalid = () => { throw Object.assign(new Error('Cannot add this action to the input map.'), { errorCode:'input_map_action_invalid' }); };

export function planInputAction(content, actionName, key) {
  const { actions } = inspectProjectInputMap(content);
  if (!isProjectInputActionName(actionName) || !PROJECT_INPUT_MAP_KEYS.includes(key)
    || actions.length >= 64 || actions.some(row => row.name === actionName)) invalid();
  const after = renderInputMap([...actions, { name:actionName, keys:[key] }], content);
  const sharedWith = otherInputActions(actions, -1, key);
  const checkpointOverlap = sharedWith.length > 0 && [actionName, ...sharedWith].some(name => CHECKPOINT_INPUT_ACTIONS.includes(name));
  return Object.freeze({ actionName, key, index:actions.length, after, sharedWith, checkpointOverlap });
}

// Prefer a familiar key, then an unused project key. Never remove or
// reassign an existing shortcut to make room for the new action.
export function suggestInputAction(content, actionName) {
  const { actions } = inspectProjectInputMap(content);
  if (!isProjectInputActionName(actionName)) invalid();
  const unavailable = reason => Object.freeze({ actionName, key:null, reason });
  if (actions.some(row => row.name === actionName)) return unavailable('already_present');
  if (actions.length >= 64) return unavailable('map_full');
  const used = new Set(actions.flatMap(row => row.keys));
  const preferred = reserved.get(actionName);
  const key = preferred && !used.has(preferred) ? preferred : PROJECT_INPUT_MAP_KEYS.find(item => !used.has(item));
  if (!key) return unavailable('no_free_key');
  try { planInputAction(content, actionName, key); }
  catch { return unavailable('map_full'); }
  return Object.freeze({ actionName, key, reason:null });
}

export function matchesInputRange(content, diagnostic) {
  const expected = locateJsonSource(parseJsonSource(content), diagnostic.propertyPath);
  return Boolean(expected && Object.keys(expected).every(k => expected[k] === diagnostic.sourceRange?.[k]));
}

export function suggestMissingInput(diagnostic, content) {
  const name = actionByCode.get(diagnostic?.code);
  if (!name || diagnostic.kind !== 'plan' || diagnostic.severity !== 'warning'
    || diagnostic.propertyPath !== '/actions' || diagnostic.sourceRange?.exact !== true) return null;
  if (!matchesInputRange(content, diagnostic)) return null;
  const hint = suggestInputAction(content, name);
  return hint.key ? hint : null;
}
