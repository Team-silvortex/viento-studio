// Local state_values_json edits for a retry or restart starter. The caller
// establishes the current script and binding. This module has no write port.
import { inspectSceneBehaviorCreateScalarParameters } from './scene-behavior-create-scalar-parameters.mjs';
import { projectSharedStateKey, projectSharedStateScalar } from './project-shared-state.mjs';
import { parseProjectSceneRetryStateValues, PROJECT_SCENE_RETRY_LIMITS } from './project-scene-retry-diagnostics.mjs';
import { scalarObjectSource, planScalarInsert, planScalarRemoval, jsonStringOffsets } from './json-scalar-source.mjs';

const name = 'state_values_json';
const invalid = (reason = 'parameters') => { throw Object.assign(new TypeError(
  'Expected a retry or restart parameter fragment and up to 16 bounded state values.'), {
  errorCode: 'scene_behavior_state_values_invalid', reason,
}); };

function checked(text) {
  // The build validator owns duplicate keys, valid Unicode, numeric and UTF-8
  // limits. Keep the original property order in the form and in insertions.
  try { parseProjectSceneRetryStateValues(text); }
  catch (error) { invalid(error?.reason || 'values'); }
  return Object.freeze(JSON.parse(text));
}

export function inspectBehaviorStateValues(content) {
  let field;
  try { field = inspectSceneBehaviorCreateScalarParameters({ content }).parameters.find(row => row.name === name); }
  catch { invalid(); }
  if (field?.type !== 'string') invalid('parameter');
  return Object.freeze({ valuesJson: field.value, values: checked(field.value) });
}

export function behaviorStateScalar(key, type, text) {
  if (!projectSharedStateKey(key)) invalid('key');
  if (typeof text !== 'string' || text.length > PROJECT_SCENE_RETRY_LIMITS.bytes) invalid('value');
  let value;
  if (type === 'boolean' && (text === 'true' || text === 'false')) value = text === 'true';
  else if (type === 'number' && /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(text)) value = Number(text);
  else if (type === 'string') value = text;
  else invalid('type');
  try { return projectSharedStateScalar(value).value; } catch { invalid('value'); }
}

function project(original, current, next) {
  let content = original, text = current.valuesJson;
  const read = () => scalarObjectSource(text, projectSharedStateKey, invalid);
  // Each splice is mirrored in the containing parameter String so escaped
  // keys, emoji, whitespace and the untouched numeric tokens stay byte-exact.
  function splice({ start, end, insert }) {
    const [a, b] = jsonStringOffsets(content, '/' + name, [start, end], invalid);
    content = content.slice(0, a) + JSON.stringify(insert).slice(1, -1) + content.slice(b);
    text = text.slice(0, start) + insert + text.slice(end);
  }
  const keys = Object.keys(current.values);
  for (let index = keys.length - 1; index >= 0; index--) {
    if (!Object.hasOwn(next, keys[index])) splice(planScalarRemoval(read(), index));
  }
  for (const [key, value] of Object.entries(next)) {
    if (current.values[key] === value && Object.hasOwn(current.values, key)) continue;
    const source = read(), row = source.rows.find(entry => entry.name === key), insert = JSON.stringify(value);
    splice(row ? { start: row.range.start, end: row.range.end, insert } : planScalarInsert(source, key, insert));
  }
  const after = inspectBehaviorStateValues(content);
  if (after.valuesJson !== text || Object.keys(after.values).length !== Object.keys(next).length
    || Object.entries(next).some(([key, value]) => !Object.hasOwn(after.values, key) || after.values[key] !== value)) invalid();
  return Object.freeze({ content, changed: original !== content, valuesJson: text });
}

export function replaceBehaviorStateValues(content, valuesJson) {
  return project(content, inspectBehaviorStateValues(content), checked(valuesJson));
}

export function setBehaviorStateValue(content, key, type, text) {
  const current = inspectBehaviorStateValues(content);
  const value = behaviorStateScalar(key, type, text);
  return project(content, current, { ...current.values, [key]: value });
}

export function removeBehaviorStateValue(content, key) {
  if (!projectSharedStateKey(key)) invalid('key');
  const current = inspectBehaviorStateValues(content), next = { ...current.values };
  delete next[key];
  return project(content, current, next);
}
