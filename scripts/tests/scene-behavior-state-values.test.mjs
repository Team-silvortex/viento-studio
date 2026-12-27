import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectBehaviorStateValues as inspect, setBehaviorStateValue as set, removeBehaviorStateValue as remove,
  replaceBehaviorStateValues as replace, behaviorStateScalar } from '../../engine/scene-behavior-state-values.mjs';
import { parseProjectSceneRetryStateValues as parse } from '../../engine/project-scene-retry-diagnostics.mjs';

const content = values => JSON.stringify({ action_name: 'again', state_values_json: values });
const original = '{\r\n  "sc\\u006fre" : -0, "lore": "春🌸\\r\\n\\\\", "health" : 1e2, "gate.open":false\r\n}';
const outer = text => '\uFEFF{\r\n "note":"keep\\u0020me", "extra":1.2e-2,"state_valu\\u0065s_json":'
  + JSON.stringify(text).replaceAll('\\"', '\\u0022').replace('春', '\\u6625') + ', "action_name":"retry"\r\n}\n';
const raw = outer(original);
const invalid = fn => assert.throws(fn, { errorCode: 'scene_behavior_state_values_invalid' });

test('read follows source order, retains scalar types, and leaves the admitted source alone', () => {
  const v = inspect(raw);
  assert.equal(v.valuesJson, original);
  assert.deepEqual(Object.keys(v.values), ['score', 'lore', 'health', 'gate.open']);
  assert.deepEqual(v.values, { score: -0, lore: '春🌸\r\n\\', health: 100, 'gate.open': false });
  assert.ok(Object.isFrozen(v) && Object.isFrozen(v.values));
});

test('one assignment splices just the nested token, even through a doubly escaped outer string', () => {
  const edited = set(raw, 'health', 'number', '3');
  assert.equal(edited.changed, true);
  assert.equal(edited.content, raw.replace('1e2', '3'));
  assert.equal(edited.valuesJson, original.replace('1e2', '3'));
  const text = '秋🕊️\ntext "quoted" \\ \t';
  assert.equal(inspect(set(edited.content, 'lore', 'string', text).content).values.lore, text);
  assert.equal(inspect(set(raw, 'gate.open', 'string', 'false').content).values['gate.open'], 'false');
});

test('decoded no-ops retain all bytes including order, escapes, negative zero and exponent spelling', () => {
  for (const attempt of [set(raw, 'score', 'number', '0'), set(raw, 'health', 'number', '100.0'),
    set(raw, 'gate.open', 'boolean', 'false'), set(raw, 'lore', 'string', '春🌸\r\n\\'), remove(raw, 'absent'),
    replace(raw, JSON.stringify({ 'gate.open': false, health: 100, lore: '春🌸\r\n\\', score: 0 }))]) {
    assert.deepEqual(attempt, { content: raw, valuesJson: original, changed: false });
  }
});

test('drop first, middle, last, multiple or all entries without damaging sibling tokens', () => {
  for (const key of Object.keys(inspect(raw).values)) {
    const next = remove(raw, key), expected = { ...inspect(raw).values };
    delete expected[key];
    assert.deepEqual(inspect(next.content).values, expected);
    assert.equal(next.content.includes('keep\\u0020me'), true);
    if (key !== 'health') assert.ok(next.content.includes('1e2'));
  }
  const next = replace(raw, '{"health":100,"new-value":true,"label":"日本語"}');
  assert.match(next.content, /1e2/);
  assert.deepEqual(inspect(next.content).values, { health: 100, 'new-value': true, label: '日本語' });
  assert.deepEqual(parse(replace(raw, '{}').valuesJson), {});
  assert.equal(replace(content(' { } '), '{}').changed, false);
  assert.deepEqual(inspect(remove(content('{"a":1}'), 'a').content).values, {});
});

test('admitted keys, Unicode and typed values use the actual 16-key game contract', () => {
  let draft = content('{}');
  for (let i = 0; i < 16; i++) draft = set(draft, 'k.' + i, 'number', String(i)).content;
  assert.equal(Object.keys(inspect(draft).values).length, 16);
  invalid(() => set(draft, 'next', 'boolean', 'true'));
  assert.equal(inspect(set(draft, 'k.2', 'number', '-1e9').content).values['k.2'], -1e9);
  assert.equal(inspect(set(content('{}'), 'z'.repeat(64), 'string', '').content).values['z'.repeat(64)], '');
  for (const key of [null, '1a', 'a\n', 'x'.repeat(65), 'constructor', '__proto__', 'prototype', '空格']) {
    invalid(() => set(raw, key, 'string', 'no'));
    invalid(() => remove(raw, key));
  }
  let invoked = false;
  invalid(() => set(raw, { toString() { invoked = true; } }, 'number', '42'));
  assert.equal(invoked, false);
  for (const value of ['NaN','1e999','1e10','010','0.','+1','1\n',' 3','0,"other":1',true]) invalid(() => set(raw, 'n', 'number', value));
  for (const value of ['','True',true,'0',' false']) invalid(() => set(raw, 'n', 'boolean', value));
  invalid(() => behaviorStateScalar('n', 'object', '{}'));
  for (const value of ['\ud800', '中'.repeat(1366), '"'.repeat(2050)]) invalid(() => set(raw, 'n', 'string', value));
});

test('malformed, duplicated or missing values require author repair, even for explicit clear', () => {
  for (const parameters of ['{}', '[]', null, '{"state_values_json":0}', '{"state_values_json":"{}", "state_values_\\u006ason":"{}"}',
    '{"a":1,"a":2,"state_values_json":"{}"}', '{"nested":{},"state_values_json":"{}"}']) {
    invalid(() => inspect(parameters));
    invalid(() => replace(parameters, '{}'));
  }
  for (const values of ['null', '[]', '{}\n{}', '{"a":1,"\\u0061":0}', '{"a":false,"a":1}', '\uFEFF{}',
    '{"v":null}', '{"v":[]}', '{"v":{}}','{"v":1e500}', '{"v":"\\udc00"}', '{"__proto__":1}', '{"z":"' + '中'.repeat(1363) + '"}']) {
    invalid(() => inspect(content(values)));
    invalid(() => replace(raw, values));
    invalid(() => replace(content(values), '{}'));
  }
});

test('UTF-8 budget includes the actual preserved punctuation and JSON escaping', () => {
  const exact = content('{"a":"' + 'x'.repeat(4088) + '"}');
  assert.equal(Buffer.byteLength(inspect(exact).valuesJson), 4096);
  assert.equal(set(exact, 'a', 'string', '中'.repeat(1362) + 'xx').changed, true);
  invalid(() => set(exact, 'a', 'string', '中'.repeat(1362) + 'xxx'));
  invalid(() => set(exact, 'b', 'boolean', 'false'));
  const next = replace(exact, '{"b":false}');
  assert.deepEqual(inspect(next.content).values, { b: false });
});
