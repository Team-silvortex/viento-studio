import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectSceneBehaviorCreateScalarParameters as inspect, proposeSceneBehaviorCreateScalarSet as set,
  proposeSceneBehaviorCreateScalarRemove as remove } from '../../engine/scene-behavior-create-scalar-parameters.mjs';
import { applySceneBehaviorCreateParameterSources } from '../../engine/scene-behavior-create-parameters.mjs';
import { parseJsonSource, locateJsonSource } from '../../engine/json-source.mjs';
import { SCENE_BEHAVIOR_LIMITS } from '../../engine/scene-behaviors.mjs';

const invalid = error => error?.errorCode === 'scene_behavior_create_scalar_parameters_invalid';
const parse = content => JSON.parse(content.replace(/^\uFEFF/, ''));
const token = (content, name) => { const range = locateJsonSource(parseJsonSource(content), '/' + name); assert.equal(range?.exact, true); return content.slice(range.start, range.end); };
const edit = (content, name, type, value) => set({ content, name, type, value });
const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const empty = JSON.stringify({ format: 'viento-scene-behaviors', schemaVersion: 1, sceneObjectId: id,
  bindings: [{ bindingId: id, instanceId: id, implementation: { backendId: 'org.viento.godot4', language: 'gdscript', sourceObjectId: id }, parameters: {}, events: [] }] });
const admitted = content => applySceneBehaviorCreateParameterSources({ content: empty, parameters: [content] });
const raw = '\uFEFF{\r\n\t"sc\\u006fre" : -0,\r\n\t"rate":1e+2, "enabled":false,\r\n\t"text":"\\u754c / 🎮"\r\n}\r\n';

test('inspection retains source order, decoded text and exact number lexemes in deeply frozen rows', () => {
  const result = inspect({ content: raw });
  assert.deepEqual(result, { parameters: [{ name: 'score', type: 'number', value: '-0' }, { name: 'rate', type: 'number', value: '1e+2' },
    { name: 'enabled', type: 'boolean', value: 'false' }, { name: 'text', type: 'string', value: '界 / 🎮' }], limit: 32 });
  assert.ok(Object.isFrozen(result)); assert.ok(Object.isFrozen(result.parameters)); assert.ok(result.parameters.every(Object.isFrozen));
  assert.throws(() => { result.parameters[0].value = '9'; }, TypeError); assert.equal(inspect({ content: '{}' }).parameters.length, 0);
});

test('replacement patches only the selected value token and preserves escaped key, BOM CRLF and every sibling literal', () => {
  const result = edit(raw, 'score', 'number', '-2.50e+1');
  assert.deepEqual(result, { content: raw.replace(' : -0,', ' : -2.50e+1,'), changed: true, operation: 'set', name: 'score' });
  assert.ok(Object.isFrozen(result)); assert.equal(parse(result.content).score, -25);
  for (const name of ['rate', 'enabled', 'text']) assert.equal(token(result.content, name), token(raw, name));
  assert.equal(token(edit(raw, 'text', 'string', '新しい\r\n"text" 🎮').content, 'rate'), '1e+2');
});

test('semantic no-ops retain all original bytes including numeric -0, exponent spelling and Unicode escapes', () => {
  for (const [name, type, value] of [['score', 'number', '0'], ['score', 'number', '-0.0'], ['rate', 'number', '100'],
    ['rate', 'number', '1E2'], ['enabled', 'boolean', 'false'], ['text', 'string', '界 / 🎮']]) {
    assert.deepEqual(edit(raw, name, type, value), { content: raw, changed: false, operation: 'set', name });
  }
});

test('same printed text with a different type is a real change and strings are decoded text rather than JSON source', () => {
  const text = edit('{"x":1,"sibling":-0}', 'x', 'string', '1'); assert.equal(parse(text.content).x, '1'); assert.equal(text.changed, true);
  const numeric = edit(text.content, 'x', 'number', '1e0'); assert.equal(token(numeric.content, 'x'), '1e0'); assert.equal(numeric.changed, true);
  const boolean = edit('{"x":"true"}', 'x', 'boolean', 'true'); assert.equal(parse(boolean.content).x, true);
  const quoted = edit('{}', 'x', 'string', '"literal quotes"'); assert.equal(parse(quoted.content).x, '"literal quotes"');
});

test('append preserves all prior tokens and source suffix while using current line endings and indentation', () => {
  const appended = edit(raw, 'count', 'number', '-0');
  assert.ok(appended.content.includes('\r\n\t"count": -0')); assert.ok(appended.content.endsWith('\r\n}\r\n'));
  assert.ok(Object.is(parse(appended.content).count, -0)); assert.equal(inspect({ content: appended.content }).parameters.at(-1).value, '-0');
  for (const name of ['score', 'rate', 'enabled', 'text']) assert.equal(token(appended.content, name), token(raw, name));
  for (const source of ['{}', ' { } ', '\uFEFF{\r\n}\r\n', '{\n  }', '{\r}']) {
    const result = edit(source, 'ready', 'boolean', 'false'); assert.equal(parse(result.content).ready, false); assert.equal(result.changed, true); admitted(result.content);
  }
});

test('removing first middle last or only entries keeps comma boundaries valid and leaves every other token untouched', () => {
  const source = '\uFEFF{\r\n "a":1e2 , "b" : "comma, quote\\\"",\r\n "c":-0, "d":false\r\n}\r\n';
  for (const name of ['a', 'b', 'c', 'd']) {
    const result = remove({ content: source, name }); assert.equal(result.operation, 'remove'); assert.equal(result.name, name); assert.equal(result.changed, true);
    const expected = parse(source); delete expected[name]; assert.deepEqual(parse(result.content), expected);
    for (const other of Object.keys(expected)) assert.equal(token(result.content, other), token(source, other));
    assert.ok(result.content.startsWith('\uFEFF{\r\n ')); assert.ok(result.content.endsWith('\r\n}\r\n')); admitted(result.content);
  }
  const only = remove({ content: '\uFEFF{\r\n\t"x\\u005fvalue" : -0\r\n}\r\n', name: 'x_value' });
  assert.deepEqual(parse(only.content), {}); assert.ok(only.content.startsWith('\uFEFF{\r\n\t')); assert.ok(only.content.endsWith('\r\n}\r\n'));
});

test('a missing removal is a frozen exact no-op but still requires a valid fragment and requested name', () => {
  assert.deepEqual(remove({ content: raw, name: 'missing' }), { content: raw, changed: false, operation: 'remove', name: 'missing' });
  assert.ok(Object.isFrozen(remove({ content: raw, name: 'missing' })));
  assert.throws(() => remove({ content: '{"bad":null}', name: 'missing' }), invalid);
  assert.throws(() => remove({ content: '{}', name: 'constructor' }), invalid);
});

test('number inputs require complete JSON tokens, finite values and safe integers without coercion', () => {
  for (const value of ['0', '-0', '1e2', '-2.5', '1E-9', '9007199254740991', '-9007199254740991', '1e-400']) {
    const result = edit('{}', 'value', 'number', value); assert.equal(token(result.content, 'value'), value); admitted(result.content);
  }
  for (const value of ['', ' ', '\n1', '1\n', '+1', '01', '-01', '.5', '1.', '1e', '--1', 'NaN', 'Infinity', '1e309', '-1e309', '9007199254740992', '-9007199254740992', '1_000', 'true', 1, null]) {
    assert.throws(() => edit('{}', 'value', 'number', value), invalid, String(value));
  }
});

test('boolean values are exact true or false text and unsupported types cannot infer or coerce a value', () => {
  for (const value of ['true', 'false']) assert.equal(parse(edit('{}', 'x', 'boolean', value).content).x, value === 'true');
  for (const value of ['', 'True', 'FALSE', '1', '0', ' true', 'false\n', true, false, null]) assert.throws(() => edit('{}', 'x', 'boolean', value), invalid);
  for (const type of ['integer', 'null', 'array', 'object', '', null, 1, new String('string')]) assert.throws(() => edit('{}', 'x', type, '1'), invalid);
});

test('full identifier admission rejects reserved malformed and trailing ASCII or Unicode line separators in requests and fragments', () => {
  for (const name of ['', '1score', 'score-value', ' score', 'score ', 'constructor', 'prototype', '__proto__', 'a'.repeat(65), '日本語',
    'score\n', 'score\r', 'score\r\n', 'score\u2028', 'score\u2029', 'score\0']) {
    assert.throws(() => edit('{}', name, 'number', '1'), invalid);
    assert.throws(() => remove({ content: '{}', name }), invalid);
    assert.throws(() => inspect({ content: '{' + JSON.stringify(name) + ':1}' }), invalid);
  }
  assert.equal(inspect({ content: edit('{}', '_score2', 'number', '0').content }).parameters[0].name, '_score2');
  assert.equal(inspect({ content: edit('{}', 'a'.repeat(64), 'number', '0').content }).parameters[0].name.length, 64);
});

test('existing fragment authority rejects decoded duplicate keys, unfinished syntax, nonobject roots and nested or nonfinite values', () => {
  for (const content of ['', '{', '{"x":1,}', '{"x":1,"\\u0078":2}', '{"x":{}}', '{"x":[]}', '{"x":null}', '{"x":1e999}',
    '{"x":9007199254740992}', '{"x":"\\ud800"}', '[]', 'null', '1', '"text"', '{"x":true} trailing']) {
    assert.throws(() => inspect({ content }), invalid, content);
    assert.throws(() => edit(content, 'other', 'boolean', 'false'), invalid, content);
    assert.throws(() => remove({ content, name: 'missing' }), invalid, content);
  }
});

test('every request uses strict own-data fields and rejects getters without invoking them', () => {
  let invoked = 0;
  for (const [fn, input] of [[inspect, { content: '{}' }], [set, { content: '{}', name: 'x', type: 'number', value: '1' }], [remove, { content: '{}', name: 'x' }]]) {
    for (const key of Object.keys(input)) {
      const accessor = { ...input }; Object.defineProperty(accessor, key, { enumerable: true, get() { invoked++; return input[key]; } });
      assert.throws(() => fn(accessor), invalid);
      const hidden = { ...input }; Object.defineProperty(hidden, key, { value: input[key], enumerable: false }); assert.throws(() => fn(hidden), invalid);
      const missing = { ...input }; delete missing[key]; assert.throws(() => fn(missing), invalid);
    }
    assert.throws(() => fn({ ...input, extra: true }), invalid);
    assert.throws(() => fn({ ...input, [Symbol('extra')]: true }), invalid);
    assert.throws(() => fn(Object.assign(Object.create({ inherited: true }), input)), invalid);
    assert.throws(() => fn(Object.create(input)), invalid);
    assert.throws(() => fn({ ...input, toJSON() { invoked++; return input; } }), invalid);
    assert.throws(() => fn(null), invalid); assert.throws(() => fn([]), invalid);
    const clean = Object.assign(Object.create(null), input); assert.doesNotThrow(() => fn(clean));
  }
  for (const [key, value] of [['content', { toString() { invoked++; return '{}'; } }], ['name', { toString() { invoked++; return 'x'; } }], ['value', { toString() { invoked++; return '1'; } }]]) {
    assert.throws(() => set({ content: '{}', name: 'x', type: 'number', value: '1', [key]: value }), invalid);
  }
  assert.equal(invoked, 0);
});

test('32-parameter authority permits replacement and no-op, rejects a33rd entry and frees a slot after removal', () => {
  const content = JSON.stringify(Object.fromEntries(Array.from({ length: SCENE_BEHAVIOR_LIMITS.parameters }, (_, index) => ['v' + index, index])));
  assert.equal(inspect({ content }).parameters.length, 32);
  assert.equal(edit(content, 'v0', 'number', '0e0').changed, false);
  assert.equal(parse(edit(content, 'v0', 'string', 'text').content).v0, 'text');
  assert.throws(() => edit(content, 'new_value', 'number', '1'), invalid);
  const removed = remove({ content, name: 'v7' }), appended = edit(removed.content, 'new_value', 'number', '1');
  assert.equal(inspect({ content: appended.content }).parameters.length, 32); assert.equal(parse(appended.content).new_value, 1);
});

test('string Unicode and full UTF8 author budgets are shared with ordinary fragment publication', () => {
  const accepted = edit('{}', 'text', 'string', '界'.repeat(4096)); assert.equal(parse(accepted.content).text.length, 4096); admitted(accepted.content);
  for (const value of ['a'.repeat(4097), '\ud800', '\udfff']) assert.throws(() => edit('{}', 'text', 'string', value), invalid);
  const content = JSON.stringify(Object.fromEntries(Array.from({ length: 5 }, (_, i) => ['v' + i, '界'.repeat(2100)])));
  assert.ok(content.length < SCENE_BEHAVIOR_LIMITS.manifestBytes); assert.ok(Buffer.byteLength(content) < SCENE_BEHAVIOR_LIMITS.manifestBytes);
  admitted(content); assert.equal(inspect({ content }).parameters.length, 5);
  assert.throws(() => edit(content, 'growth', 'string', '界'.repeat(500)), invalid);
  assert.throws(() => inspect({ content: '{"x":"' + 'a'.repeat(32768) + '"}' }), invalid);
});

test('all deletion positions and successive typed updates retain independently validated publication fragments', () => {
  const source = '\uFEFF{\n "first":1.00e+1,"second":false,"third":"\\u0061","fourth":-0\n}';
  for (const order of [['first', 'second', 'third', 'fourth'], ['fourth', 'third', 'second', 'first'], ['second', 'fourth', 'first', 'third']]) {
    let current = source;
    for (const name of order) { current = remove({ content: current, name }).content; admitted(current); }
    assert.deepEqual(parse(current), {});
    current = edit(current, 'score', 'number', '1e2').content;
    current = edit(current, 'ready', 'boolean', 'true').content;
    current = edit(current, 'caption', 'string', '庭院 🎮').content;
    const published = JSON.parse(admitted(current).content.replace(/^\uFEFF/, ''));
    assert.deepEqual(published.bindings[0].parameters, { score: 100, ready: true, caption: '庭院 🎮' });
    assert.equal(token(current, 'score'), '1e2');
  }
});
