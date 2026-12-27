import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectProjectInputMap, PROJECT_INPUT_MAP_KEYS, PROJECT_INPUT_MAP_FILE_MAX_BYTES } from '../../engine/project-input-map.mjs';
import { renderInputMap, planInputKeyReplacement, replaceInputKey, otherInputActions } from '../../engine/input-map-source.mjs';
import { reviewInputMap } from '../../engine/editor-input-map.mjs';

const first = '{ "k\\u0065ys" : [ "\\u004beyA",\t"ArrowLeft" ], "name":"m\\u006fve" }';
const second = '{"name":"other","keys":["KeyW"]}';
const third = '{"keys":["KeyW","KeyS"], "name":"last"}';
const doc = (body = [first, second, third].join(',\r\n\t\t')) =>
  '\uFEFF{\r\n  "actions" : [\r\n\t\t' + body + '\r\n  ], "schemaVersion":1e0,"forma\\u0074":"viento-input-map"\r\n}\r\n';
const raw = doc();
const actions = inspectProjectInputMap(raw).actions;
const edit = (content, rows) => reviewInputMap({ mode: 'edit', content }, { actions: rows }).after;

test('one saved rebind replaces exactly one token, keeps its slot, and names other actions using the key', () => {
  const plan = planInputKeyReplacement(raw, { action: 'move', from: 'KeyA', to: 'KeyW' });
  assert.equal(plan.after, raw.replace('"\\u004beyA"', '"KeyW"'));
  assert.deepEqual(plan.keys, ['KeyW', 'ArrowLeft']);
  assert.deepEqual(plan.sharedWith, ['other', 'last']);
  assert.equal(plan.sourceRange.propertyPath, '/actions/0/keys/0');
  assert.equal(raw.slice(plan.sourceRange.start, plan.sourceRange.end), '"\\u004beyA"');
  assert.equal(edit(raw, inspectProjectInputMap(plan.after).actions), plan.after);
  assert.ok([plan, plan.keys, plan.sharedWith, plan.sourceRange].every(Object.isFrozen));
  assert.equal(edit(raw, actions), raw);
  assert.deepEqual(actions[0].keys, ['KeyA', 'ArrowLeft']);
});

test('removing, inserting and moving rows preserves surviving source tokens, BOM and line endings', () => {
  for (const indices of [[2,0,1],[1,0],[2],[0,2],[1],[0],[2,1]]) {
    const after = edit(raw, indices.map(n => actions[n]));
    assert.equal(after, doc(indices.map(i => [first, second, third][i]).join(',\r\n\t\t')));
  }
  const added = { name: 'confirm', keys: ['Enter','Space'] };
  const text = edit(raw, [actions[0], added, ...actions.slice(1)]);
  assert.ok(text.includes(first) && text.includes(second) && text.includes(third));
  assert.ok(!text.replaceAll('\r\n', '').includes('\n'));
  assert.equal(edit(text, actions), raw);
  assert.equal(edit(raw, [{name:'strafe',keys:['KeyA']}, ...actions.slice(1)]),
    raw.replace('m\\u006fve', 'strafe').replace(',\t"ArrowLeft"', ''));
  assert.equal(edit(raw, [{name:'move',keys:['ArrowLeft','KeyA']}, ...actions.slice(1)]),
    raw.replace('"\\u004beyA",\t"ArrowLeft"', '"ArrowLeft",\t"\\u004beyA"'));
  assert.equal(edit(doc(first), [actions[0], added]).includes(first), true);
});

test('replacement works with one or sixteen keys and permits sharing across actions', () => {
  for (const length of [1, 16]) {
    const keys = PROJECT_INPUT_MAP_KEYS.slice(0, length);
    const text = renderInputMap([{name:'jump',keys}]);
    for (const from of keys) {
      const plan = planInputKeyReplacement(text,{action:'jump',from,to:'Enter'});
      assert.equal(plan.after, text.replace(JSON.stringify(from), '"Enter"'));
      assert.equal(plan.keys.length, length);
    }
  }
  assert.deepEqual(otherInputActions(actions, 2, 'KeyW'), ['other']);
  assert.throws(() => replaceInputKey(['Space', 'KeyA'], 'KeyA', 'Space'));
});

test('invalid or missing bindings, repeated source keys, oversized changes and bad edits produce no draft', () => {
  for (const [action,from,to] of [['unknown','KeyA','KeyW'],['move','KeyW','KeyY'],['move','KeyA','KeyA'],
    ['move','KeyA','ArrowLeft'],['move','KeyA','Escape'],['move',1,'KeyA'],['move','KeyA',null]]) {
    assert.throws(() => planInputKeyReplacement(raw, {action,from,to}), {errorCode:'input_map_edit_invalid'});
  }
  const single = doc(second);
  for (const input of ['', raw.replace('"actions"', '"actions":[], "a\\u0063tions"'), doc(second+','+second)]) {
    assert.throws(() => edit(input, actions));
  }
  const full = single + ' '.repeat(PROJECT_INPUT_MAP_FILE_MAX_BYTES - Buffer.byteLength(single));
  assert.equal(edit(full, [actions[1]]), full);
  assert.throws(() => planInputKeyReplacement(full, { action:'other',from:'KeyW',to:'ArrowRight' }));
  assert.throws(() => edit(full, [...actions]));
  for (const name of ['ui_cancel', 'Jump', 'jump a']) assert.throws(() => renderInputMap([{name,keys:['KeyA']}]));
  const malicious = { name:'move', get keys() { assert.fail('never evaluate an accessor'); } };
  assert.throws(() => edit(raw,[malicious]), {errorCode:'build_input_map_invalid'});
});

test('mixed changes round-trip the validated action model and remain stable on a second review', () => {
  for (let i=1; i<=64; i++) {
    const rows = Array.from({length:i}, (_, n) => ({
      name: 'run_' + n, keys: PROJECT_INPUT_MAP_KEYS.slice(n%17, n%17+1+n%16),
    }));
    const original = renderInputMap(rows);
    const next = [...rows.slice(i%4), ...rows.slice(0,i%4)].map((row,n) => ({
      name: n%3 ? row.name : 'step_' + n, keys: n%2 ? row.keys : [...row.keys].reverse(),
    }));
    const after = edit(original, next);
    assert.deepEqual(inspectProjectInputMap(after).actions, next);
    assert.equal(edit(after, next), after);
  }
});
