// Portable scalar edits for one first-behavior parameter fragment. Existing
// author validation owns admission; this module only edits original token ranges.
import { SCENE_BEHAVIOR_LIMITS } from './scene-behaviors.mjs';
import { applySceneBehaviorCreateParameterSources } from './scene-behavior-create-parameters.mjs';
import { parseJsonSource, locateJsonSource } from './json-source.mjs';

const invalid = () => { throw Object.assign(new TypeError('Expected bounded scalar behavior parameters and an explicit typed edit.'), {
  errorCode: 'scene_behavior_create_scalar_parameters_invalid',
}); };
const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const empty = `{"format":"viento-scene-behaviors","schemaVersion":1,"sceneObjectId":"${id}","bindings":[{"bindingId":"${id}","instanceId":"${id}","implementation":{"backendId":"org.viento.godot4","language":"gdscript","sourceObjectId":"${id}"},"parameters":{},"events":[]}]}`;
const full = (pattern, value) => typeof value === 'string' && pattern.exec(value)?.[0] === value;
const parameterName = value => full(/^[A-Za-z_][A-Za-z0-9_]{0,63}$/, value)
  && !['constructor', 'prototype', '__proto__'].includes(value);
const numberToken = value => full(/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/, value);
const whitespace = value => value === ' ' || value === '\t' || value === '\r' || value === '\n';
const pointer = name => '/' + name.replaceAll('~', '~0').replaceAll('/', '~1');
function record(input, fields) {
  if (!input || typeof input !== 'object' || Array.isArray(input)
    || ![Object.prototype, null].includes(Object.getPrototypeOf(input))) invalid();
  const descriptors = Object.getOwnPropertyDescriptors(input), keys = Reflect.ownKeys(descriptors);
  if (keys.length !== fields.length || keys.some(key => typeof key !== 'string' || !fields.includes(key))) invalid();
  const captured = {};
  for (const key of fields) {
    const descriptor = descriptors[key];
    if (!descriptor?.enumerable || !Object.hasOwn(descriptor, 'value')) invalid();
    Object.defineProperty(captured, key, { value: descriptor.value, enumerable: true });
  }
  return captured;
}
function capture(content) {
  if (typeof content !== 'string' || content.length > SCENE_BEHAVIOR_LIMITS.manifestBytes) invalid();
  // This existing fragment workflow delegates scalar/key/Unicode/UTF-8/number
  // and whole-manifest budgets to inspectSceneBehaviors, including duplicates.
  try { applySceneBehaviorCreateParameterSources({ content: empty, parameters: [content] }); }
  catch { invalid(); }
  const parsed = parseJsonSource(content), root = locateJsonSource(parsed, '');
  if (!parsed.ok || !root?.exact || root.encoding !== 'utf-16') invalid();
  const rows = Object.entries(parsed.value).map(([name, value]) => {
    if (!parameterName(name)) invalid();
    const range = locateJsonSource(parsed, pointer(name));
    if (!range?.exact || range.encoding !== 'utf-16') invalid();
    return { name, type: typeof value, value, range };
  }).sort((left, right) => left.range.start - right.range.start);
  // JSON syntax/decoded keys have already been validated. Derive only member
  // starts between indexed scalar tokens for comma-safe local deletion.
  let cursor = root.start + 1;
  for (const [index, row] of rows.entries()) {
    while (whitespace(content[cursor])) cursor++;
    if (index) {
      if (content[cursor++] !== ',') invalid();
      while (whitespace(content[cursor])) cursor++;
    }
    row.keyStart = cursor;
    if (content[cursor++] !== '"') invalid();
    while (cursor < row.range.start) {
      const character = content[cursor++];
      if (character === '\\') cursor++;
      else if (character === '"') break;
    }
    while (whitespace(content[cursor])) cursor++;
    if (content[cursor++] !== ':') invalid();
    while (whitespace(content[cursor])) cursor++;
    if (cursor !== row.range.start) invalid();
    cursor = row.range.end;
  }
  return { content, root, rows };
}
function typedValue(type, value) {
  if (typeof value !== 'string' || value.length > SCENE_BEHAVIOR_LIMITS.manifestBytes) invalid();
  if (type === 'string') return { value, token: JSON.stringify(value) };
  if (type === 'boolean') {
    if (value !== 'true' && value !== 'false') invalid();
    return { value: value === 'true', token: value };
  }
  if (type === 'number') {
    if (!numberToken(value)) invalid();
    const number = Number(value);
    if (!Number.isFinite(number) || Number.isInteger(number) && !Number.isSafeInteger(number)) invalid();
    return { value: number, token: value };
  }
  invalid();
}
const result = (content, changed, operation, name) => Object.freeze({ content, changed, operation, name });
export function inspectSceneBehaviorCreateScalarParameters(input) {
  const { content } = record(input, ['content']), source = capture(content);
  return Object.freeze({ parameters: Object.freeze(source.rows.map(row => Object.freeze({ name: row.name, type: row.type,
    value: row.type === 'string' ? row.value : source.content.slice(row.range.start, row.range.end) }))), limit: SCENE_BEHAVIOR_LIMITS.parameters });
}
export function proposeSceneBehaviorCreateScalarSet(input) {
  const { content, name, type, value } = record(input, ['content', 'name', 'type', 'value']);
  if (!parameterName(name)) invalid();
  const source = capture(content), next = typedValue(type, value);
  // Validate the proposed scalar through the same author contract even when
  // its decoded value will produce a semantic no-op.
  capture('{' + JSON.stringify(name) + ':' + next.token + '}');
  const row = source.rows.find(row => row.name === name);
  // JSON's scalar equality regards -0 and 0 as equal; preserve existing raw
  // spelling rather than spending bytes or revoking review for a no-op.
  if (row && row.type === type && row.value === next.value) return result(content, false, 'set', name);
  let candidate;
  if (row) candidate = content.slice(0, row.range.start) + next.token + content.slice(row.range.end);
  else {
    const last = source.rows.at(-1), at = last?.range.end ?? source.root.start + 1;
    const body = content.slice(source.root.start, source.root.end), multiline = /[\r\n]/.test(body);
    const eol = body.match(/\r\n|\r|\n/)?.[0] || '\n';
    const indent = source.rows.length ? content.slice(source.root.start + 1, source.rows[0].keyStart).match(/(?:\r\n|\r|\n)([\t ]*)$/)?.[1] ?? '  ' : '  ';
    const addition = (last ? ',' : '') + (multiline ? eol + indent : ' ') + JSON.stringify(name) + ': ' + next.token;
    candidate = content.slice(0, at) + addition + content.slice(at);
  }
  capture(candidate);
  return result(candidate, true, 'set', name);
}
export function proposeSceneBehaviorCreateScalarRemove(input) {
  const { content, name } = record(input, ['content', 'name']);
  if (!parameterName(name)) invalid();
  const source = capture(content), index = source.rows.findIndex(row => row.name === name);
  if (index < 0) return result(content, false, 'remove', name);
  const row = source.rows[index], previous = source.rows[index - 1], following = source.rows[index + 1];
  const start = previous ? previous.range.end : row.keyStart;
  const end = previous || !following ? row.range.end : following.keyStart;
  const candidate = content.slice(0, start) + content.slice(end);
  capture(candidate);
  return result(candidate, true, 'remove', name);
}
