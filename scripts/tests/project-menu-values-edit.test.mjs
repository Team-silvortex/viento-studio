import test from 'node:test';
import assert from 'node:assert/strict';
import { editProjectMenuItemValues as edit } from '../../engine/project-menu-item-edit.mjs';
import { proposeSceneBehaviorCreateMenuValues as propose } from '../../engine/scene-behavior-create-menu.mjs';
import { parseProjectMenuItems } from '../../engine/project-menu.mjs';
import { parseJsonSource, locateJsonSource } from '../../engine/json-source.mjs';
import { captureSceneBehaviorCreateReferences } from '../../engine/scene-behavior-create-references.mjs';

const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const rev = n => 'sha256:' + n.repeat(64);
const options = () => ({ sceneIds: [id(1), id(2), id(3)], currentSceneId: id(1) });
const change = (more = {}) => ({ ...options(), itemId: 'retry', valuesJson: '{"score":0,"health":3,"door_open":false}', ...more });
const raw = () => ' \r\n[\r\n {"id":"retry","label":"Try 😀","command":"retry","targetSceneId":"' + id(2) + '","\\u0076alues" : {"n":1.0,"zero":-0,"word":"\\u754c"}},\r\n'
  + ' { "id" : "restart", "label":"Again", "command":"restart", "values":{"other":1e0,"text":"\\u754c"}},\r\n'
  + ' {"id":"go","label":"Next","command":"scene","targetSceneId":"' + id(3) + '"},\r\n'
  + ' {"id":"finish","label":"Exit","command":"finish"}\r\n] \t';
const locate = (text, pointer) => locateJsonSource(parseJsonSource(text), pointer);
const invalid = (run, reason) => assert.throws(run, error => error instanceof TypeError
  && error.errorCode === 'project_menu_item_edit_invalid' && (!reason || error.reason === reason));
const scene = () => ({ objectId: id(1), sourcePath: 'documents/scenes/main.json', sourceRevision: rev('1') });
const origin = () => ({ worldId: 'world:' + 'a'.repeat(64), baseRevision: rev('a'), scene: { ...scene(), objectRevision: rev('b') } });
const named = (n, name) => ({ objectId: id(n), sourcePath: `documents/scenes/${n}.json`, sourceRevision: rev('2'), name });
const assembly = () => ({ objectId: id(4), sourcePath: 'documents/projects/game.json', sourceRevision: rev('3'), name: 'Game' });
const directory = selected => ({ format: 'viento-scene-behavior-reference-directory', schemaVersion: 1,
  worldId: origin().worldId, revision: origin().baseRevision, scene: scene(), instances: [{ instanceId: id(5), ...named(6, 'Actor') }],
  assemblies: [assembly()], selectedAssembly: selected ? { ...assembly(), members: [{ ...scene(), name: 'Menu' }, named(2, 'Game'), named(3, 'Result')], inputMap: null, actions: [] } : null });
const catalog = (selected = true) => captureSceneBehaviorCreateReferences(origin(), directory(selected));
const parameters = items => '\ufeff{\r\n "ti\\u0074le":"Menu 😀", "probe":1e2, "zero":-0,\r\n "display_mode":"scene", "items_\\u006ason" : '
  + JSON.stringify(items) + ', "note":"\\u754c"\r\n}\r\n';
const envelope = (more = {}) => ({ content: parameters(raw()), catalog: catalog(), origin: origin(), itemId: 'retry', valuesJson: change().valuesJson, ...more });

test('retry replacement changes exactly one decoded values token and preserves all siblings and lexical source', () => {
  const before = raw(), input = change(), captured = structuredClone(input), range = locate(before, '/0/values');
  assert.ok(range.exact); const result = edit(before, input);
  assert.equal(result, before.slice(0, range.start) + input.valuesJson + before.slice(range.end));
  assert.ok(result.includes('"\\u0076alues"')); assert.ok(result.includes('"other":1e0,"text":"\\u754c"'));
  assert.deepEqual(parseProjectMenuItems(result, options())[0].values, { score: 0, health: 3, door_open: false });
  assert.deepEqual(input, captured); assert.equal(Object.isFrozen(input), false);
});

test('scene-mode restart overlays are editable without a scene-navigation target', () => {
  const before = raw(), valuesJson = '{"score":0,"health":3,"door_open":false,"empty":""}', range = locate(before, '/1/values');
  const result = edit(before, change({ itemId: 'restart', valuesJson }));
  assert.equal(result, before.slice(0, range.start) + valuesJson + before.slice(range.end));
  assert.equal(Object.hasOwn(parseProjectMenuItems(result, options())[1], 'targetSceneId'), false);
  for (const itemId of ['go', 'finish', 'missing', '', 'retry\n', new String('retry')]) invalid(() => edit(before, change({ itemId })), 'item');
});

test('a missing values property is inserted only when the explicit overlay changes semantics', () => {
  for (const command of ['retry', 'restart']) {
    const before = '[\r\n { "id":"retry", "label":"Again", "command":"' + command + '"'
      + (command === 'retry' ? ', "targetSceneId":"' + id(2) + '"' : '') + '\r\n }\r\n]';
    assert.equal(edit(before, change({ valuesJson: ' \r\n{}\t' })), before, 'missing and empty overlay are the same no-op');
    const range = locate(before, '/0'), end = range.end - 1, valuesJson = '{"score":0}';
    assert.equal(edit(before, change({ valuesJson: ' \r\n' + valuesJson + '\t' })), before.slice(0, end) + ',"values":' + valuesJson + before.slice(end));
  }
});

test('semantic no-ops preserve original numeric, escaped value/key spelling and key order', () => {
  const before = raw();
  for (const valuesJson of ['{"word":"界","n":1e0,"zero":0}', '{"zero":-0.0,"n":1,"\\u0077ord":"\\u754c"}',
    '{' + ' '.repeat(4500) + '"word":"界","zero":0,"n":1}']) {
    assert.equal(edit(before, change({ valuesJson })), before);
    const source = parameters(before), result = propose(envelope({ content: source, valuesJson }));
    assert.deepEqual(result, { content: source, changed: false }); assert.ok(Object.isFrozen(result));
  }
});

test('false zero empty text and finite fractional numbers remain distinct primitive values', () => {
  const valuesJson = '{"zero":0,"negative":-0.25,"flag":false,"empty":"","word":"界😀"}';
  const checked = parseProjectMenuItems(edit(raw(), change({ valuesJson })), options())[0].values;
  assert.deepEqual(checked, { zero: 0, negative: -0.25, flag: false, empty: '', word: '界😀' });
  const before = edit(raw(), change({ valuesJson: '{"flag":false}' }));
  assert.notEqual(edit(before, change({ valuesJson: '{"flag":0}' })), before);
  assert.notEqual(edit(before, change({ valuesJson: '{"flag":"false"}' })), before);
});

test('malformed or ambiguous JSON and unsupported scalar or key values reject without repairing the old menu', () => {
  const sources = ['[]','null','false','0','"text"','{','{"score":0,"\\u0073core":1}',
    '{"x":null}','{"x":[]}','{"x":{}}','{"x":1e309}','{"x":1000000001}',
    '{"x":-1000000001}','{"constructor":1}','{"prototype":1}','{"__proto__":1}',
    '{"1score":0}','{"bad/key":0}','{"x":"\\u0000"}','{"x":"\\n"}','{"x":"\\ud800"}','{"x":"\\udc00"}'];
  for (const valuesJson of sources) invalid(() => edit(raw(), change({ valuesJson })));
  for (const before of ['[]',raw().replace('"command":"retry"','"command":"retry","\\u0063ommand":"retry"'), raw().replace(id(2),id(99))]) {
    invalid(() => edit(before, change()));
  }
});

test('existing overlay budgets admit sixteen keys and exact UTF-8 scalar payload limit, rejecting overflow', () => {
  const values = Object.fromEntries(Array.from({ length: 16 }, (_, n) => ['key' + n, n % 2 === 0]));
  assert.equal(Object.keys(parseProjectMenuItems(edit(raw(), change({ valuesJson: JSON.stringify(values) })), options())[0].values).length, 16);
  invalid(() => edit(raw(), change({ valuesJson: JSON.stringify({ ...values, extra: 0 }) })));
  const near = '{"v":' + JSON.stringify('界'.repeat(1365)) + '}';
  assert.equal(new TextEncoder().encode('界'.repeat(1365)).length + 1, 4096);
  assert.equal(parseProjectMenuItems(edit(raw(), change({ valuesJson: near })), options())[0].values.v.length, 1365);
  invalid(() => edit(raw(), change({ valuesJson: '{"v":' + JSON.stringify('界'.repeat(1366)) + '}' })));
  invalid(() => edit(raw(), change({ valuesJson: ' '.repeat(8193) + '{}' })), 'values');
  invalid(() => edit(raw(), change({ valuesJson: '界'.repeat(3000) })), 'values');
});

test('candidate menu and enclosing ordinary String budgets are retained independently of overlay payload', () => {
  invalid(() => edit(raw(), change({ valuesJson: JSON.stringify({ v: 'a'.repeat(3980) }) })), 'limit');
  const items = Array.from({ length: 8 }, (_, index) => ({ id: index === 0 ? 'retry' : 'exit' + index,
    label: '界'.repeat(160), command: index === 0 ? 'retry' : 'finish', ...(index === 0 ? { targetSceneId: id(2) } : {}) }));
  const before = JSON.stringify(items); assert.equal(parseProjectMenuItems(before, options()).length, 8);
  invalid(() => edit(before, change({ valuesJson: JSON.stringify({ v: '界'.repeat(1365) }) })));
});

test('data-only input capture rejects executable fields serializers custom objects and sparse contexts without invocation', () => {
  let called = 0;
  for (const key of ['itemId','valuesJson','sceneIds','currentSceneId']) {
    const input = change(); Object.defineProperty(input, key, { enumerable: true, get() { called++; return change()[key]; } });
    invalid(() => edit(raw(), input), 'fields');
  }
  const evil = { toString() { called++; return '{}'; }, toJSON() { called++; return '{}'; } };
  for (const valuesJson of [undefined,null,[],evil,new String('{}')]) invalid(() => edit(raw(), change({ valuesJson })), 'values');
  const input = change(); input.toJSON = () => { called++; return change(); }; invalid(() => edit(raw(), input), 'fields');
  const sparse = options().sceneIds; delete sparse[1]; invalid(() => edit(raw(), change({ sceneIds: sparse })), 'context');
  invalid(() => edit(raw(), Object.assign(Object.create({}), change())), 'fields');
  assert.equal(called, 0);
});

test('first-create envelope changes only the selected outer String token, preserving BOM CRLF and unrelated scalar lexemes', () => {
  const before = parameters(raw()), range = locate(before, '/items_json'), input = envelope({ content: before }), next = edit(raw(), change());
  const result = propose(input);
  assert.deepEqual(result, { content: before.slice(0, range.start) + JSON.stringify(next) + before.slice(range.end), changed: true });
  assert.ok(Object.isFrozen(result)); assert.ok(result.content.startsWith('\ufeff{\r\n'));
  assert.ok(result.content.includes('"probe":1e2')); assert.ok(result.content.includes('"zero":-0'));
  assert.ok(result.content.includes('"items_\\u006ason"')); assert.equal(input.content, before);
});

test('first-create proposals require branded saved assembly/scene provenance and reject paused or stale sources', () => {
  const c = catalog();
  for (const value of [null,{},directory(true),structuredClone(c),{...c},catalog(false)]) {
    assert.throws(() => propose(envelope({ catalog: value })));
  }
  const stale = origin(); stale.baseRevision = rev('f'); assert.throws(() => propose(envelope({ origin: stale })));
  const foreign = origin(); foreign.scene.sourceRevision = rev('f'); assert.throws(() => propose(envelope({ origin: foreign })));
  assert.throws(() => propose(envelope({ content: parameters(raw()).replace('"display_mode":"scene"','"display_mode":"paused"') })));
  const restart = propose(envelope({ itemId: 'restart' })); assert.equal(restart.changed, true);
  assert.equal(parseJsonSource(restart.content).value.title, 'Menu 😀');
});

test('first-create envelope accessors and oversized nested parameter output fail without invoking user hooks', () => {
  let invoked = 0;
  for (const key of ['content','catalog','origin','itemId','valuesJson']) {
    const input = envelope(); Object.defineProperty(input,key,{enumerable:true,get(){invoked++;return envelope()[key];}});
    assert.throws(() => propose(input));
  }
  const input = envelope(); Object.defineProperty(input,Symbol('hidden'),{enumerable:true,value:0}); assert.throws(() => propose(input));
  assert.equal(invoked,0);
  assert.throws(() => propose(envelope({ valuesJson: JSON.stringify({ v: 'a'.repeat(3980) }) })));
});
