// Mutate only the ordered list of physical keys on one existing action.
// Content, editor state and publication authority stay with the host.
import { inspectProjectInputMap, isProjectInputActionName, PROJECT_INPUT_MAP_KEYS } from './project-input-map.mjs';
import { renderInputMap, otherInputActions } from './input-map-source.mjs';
import { matchesInputRange } from './input-map-action.mjs';
import { CHECKPOINT_INPUT_ACTIONS, checkpointConflictBinding } from './checkpoint-input.mjs';

const invalid = () => { throw Object.assign(new TypeError('Invalid key list change.'), { errorCode:'input_binding_invalid' }); };
const warnings = new Map([
  ['build_input_checkpoint_save_shared','save_checkpoint'],
  ['build_input_checkpoint_continue_shared','continue_checkpoint'],
]);

export function changedInputKeys(keys, operation, key) {
  if (!Array.isArray(keys) || !keys.length || keys.length > 16 || !PROJECT_INPUT_MAP_KEYS.includes(key)
    || Array.from(keys).some(k => !PROJECT_INPUT_MAP_KEYS.includes(k)) || new Set(keys).size !== keys.length) invalid();
  const index = keys.indexOf(key);
  if (operation === 'add' && index < 0 && keys.length < 16) return Object.freeze([...keys,key]);
  if (operation === 'remove' && index >= 0 && keys.length > 1) return Object.freeze(keys.filter(k => k !== key));
  invalid();
}

export function planBindingChange(content, operation, actionName, key) {
  if (!isProjectInputActionName(actionName)) invalid();
  const { actions } = inspectProjectInputMap(content);
  const index = actions.findIndex(row => row.name === actionName);
  if (index < 0) invalid();
  const beforeKeys = actions[index].keys, keys = changedInputKeys(beforeKeys,operation,key);
  const keyIndex = operation === 'add' ? beforeKeys.length : beforeKeys.indexOf(key);
  const next = actions.map((row,i) => i === index ? { name:actionName,keys } : row);
  const after = renderInputMap(next,content);
  const sharedWith = otherInputActions(actions,index,key);
  const remaining = operation === 'add' ? [...sharedWith,actionName] : sharedWith;
  const checkpointOverlap = remaining.length > 1 && remaining.some(name => CHECKPOINT_INPUT_ACTIONS.includes(name));
  return Object.freeze({ operation,actionName,key,index,keyIndex,beforeKeys,keys,after,sharedWith,checkpointOverlap });
}

// Only suggest releasing an additional assignment. The primary binding
// remains intact. Never remove a sole binding or touch unrelated actions.
export function suggestBindingRemoval(diagnostic, content) {
  const name = warnings.get(diagnostic?.code);
  if (!name || diagnostic.kind !== 'plan' || diagnostic.severity !== 'warning'
    || diagnostic.sourceRange?.exact !== true || !matchesInputRange(content,diagnostic)) return null;
  const conflict = checkpointConflictBinding(inspectProjectInputMap(content).actions,name);
  if (!conflict || conflict.keyIndex < 1 || conflict.propertyPath !== diagnostic.propertyPath) return null;
  return Object.freeze({ actionName:conflict.actionName,key:conflict.key,checkpointAction:name });
}
