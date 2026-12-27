import test from 'node:test';
import assert from 'node:assert/strict';
import { captureSceneBehaviorCreateReferences, listSceneBehaviorCreateStringParameters } from '../../engine/scene-behavior-create-references.mjs';
import { captureSceneBehaviorReferenceDirectory } from '../../engine/scene-behavior-reference-directory.mjs';
import { inspectSceneBehaviorCreateMenu as inspect, proposeSceneBehaviorCreateMenuTarget as target,
  proposeSceneBehaviorCreateMenuAppend as append, proposeSceneBehaviorCreateMenuButton as editButton,
  proposeReferencedMenuButton as editSavedButton, proposeSceneBehaviorCreateMenuMove as moveItem } from '../../engine/scene-behavior-create-menu.mjs';
import { parseJsonSource, locateJsonSource } from '../../engine/json-source.mjs';
import { proposeSceneBehaviorCreateMenuRecovery as recover } from '../../engine/project-menu-recovery.mjs';
import { PROJECT_MENU_DEFAULT_ITEMS } from '../../engine/project-menu.mjs';

const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const rev = n => 'sha256:' + n.repeat(64);
const scene = () => ({ objectId: id(1), sourcePath: 'documents/scenes/main.json', sourceRevision: rev('1') });
const origin = () => ({ worldId: 'world:' + 'a'.repeat(64), baseRevision: rev('a'), scene: { ...scene(), objectRevision: rev('b') } });
const named = (n, path, name) => ({ objectId: id(n), sourcePath: path, name, sourceRevision: rev('2') });
const assembly = () => named(3, 'documents/projects/demo.json', 'Project');
const raw = (selected = true) => ({ format: 'viento-scene-behavior-reference-directory', schemaVersion: 1,
  worldId: origin().worldId, revision: origin().baseRevision, scene: scene(),
  instances: [{ instanceId: id(4), ...named(2, 'documents/actor.md', 'Actor') }], assemblies: [assembly()],
  selectedAssembly: selected ? { ...assembly(), members: [{ ...scene(), name: 'Main' }, named(6, 'documents/scenes/next.json', 'Next'),
    named(7, 'documents/scenes/result.json', 'Result')], inputMap: null, actions: [] } : null });
const catalog = (selected = true) => captureSceneBehaviorCreateReferences(origin(), raw(selected));
const menu = () => ' \r\n[\r\n {"id":"go","label":"\\u5f00始 😀","command":"scene","\\u0074argetSceneId":"' + id(6) + '"},\r\n'
  + ' {"id":"retry","label":"Retry","command":"retry","targetSceneId":"' + id(6) + '","values":{"n":1.0,"tiny":1e-10,"zero":-0,"text":"\\u754c"}},\r\n'
  + ' {"id":"finish","label":"Exit","command":"finish"}\r\n] \t';
const content = (items = menu(), extra = {}) => JSON.stringify({ title: 'Menu', display_mode: 'scene', items_json: items, ...extra });
const context = (more = {}) => ({ content: content(), catalog: catalog(), origin: origin(), ...more });
const change = (more = {}) => ({ ...context(), itemId: 'go', targetSceneId: id(7), ...more });
const addition = (more = {}) => ({ ...context(), id: 'again', label: '再试行 😀', command: 'retry', targetSceneId: id(7), ...more });
const rejects = run => assert.throws(run, error => error instanceof TypeError);
const decoded = value => parseJsonSource(value).value;
const outer = value => locateJsonSource(parseJsonSource(value), '/items_json');

test('recovery uses a branded destination and patches only requested literals in the button', () => {
  const directory = raw(), player = { instanceId: id(9), name: 'Runner', healthKey: 'hp', maxHealth: 7, courseBindingId: id(8) };
  directory.selectedAssembly.members[1].recovery = [player];
  const catalog = captureSceneBehaviorCreateReferences(origin(), directory);
  const initial = menu().replace('"n":1.0', '"\\u0068p" : 1.0');
  const input = { content: content(initial), catalog, origin: origin(), itemId: 'retry', instanceId: id(9), health: true, checkpoint: true };
  const result = recover(input), revive = 'course.' + id(8) + '.revive';
  assert.equal(result.changed, true);
  const expected = initial.replace(' : 1.0', ' : 7').replace('"\\u754c"}', '"\\u754c","' + revive + '":true}');
  assert.equal(decoded(result.content).items_json, expected);
  assert.equal(recover({ ...input, content: result.content }).changed, false);
  assert.equal(decoded(recover({ ...input, checkpoint: false }).content).items_json, initial.replace(' : 1.0', ' : 7'));
  assert.equal(decoded(recover({ ...input, health: false }).content).items_json, expected.replace(' : 7', ' : 1.0'));
  for (const change of [{ itemId: 'go' }, { itemId: 'finish' }, { health: false, checkpoint: false }, { health: 1 },
    { instanceId: id(2) }, { content: content(initial.replaceAll(id(6), id(7))) }, { catalog: structuredClone(catalog) },
    { origin: { ...origin(), baseRevision: rev('8') } }, { extra: true }]) rejects(() => recover({ ...input, ...change }));
  let reads = 0;
  rejects(() => recover({ ...input, get instanceId() { reads++; return player.instanceId; } }));
  assert.equal(reads, 0);
});

test('restart resolves the current scene only and checks the complete state budget before returning a proposal', () => {
  const directory = raw();
  directory.selectedAssembly.members[0].recovery = [{ instanceId: id(4), name: 'Actor', healthKey: 'hp', maxHealth: 8, courseBindingId: null }];
  const catalog = captureSceneBehaviorCreateReferences(origin(), directory);
  const restart = values => content(JSON.stringify([{ id: 'restart', label: 'Start again', command: 'restart', values }]));
  const input = { content: restart({ flag: false }), catalog, origin: origin(), itemId: 'restart', instanceId: id(4), health: true, checkpoint: false };
  assert.deepEqual(JSON.parse(decoded(recover(input).content).items_json)[0].values, { flag: false, hp: 8 });
  rejects(() => recover({ ...input, checkpoint: true }));
  rejects(() => recover({ ...input, content: restart(Object.fromEntries(Array.from({ length: 16 }, (_, i) => ['v' + i, i]))) }));
  rejects(() => recover({ ...input, content: restart({ memo: 'a'.repeat(4092) }) }));
});

test('inspection uses selected branded saved membership and returns the existing frozen menu result', () => {
  const input = context(), before = input.content, result = inspect(input);
  assert.deepEqual(result.targets.map(row => [row.id, row.targetSceneId]), [['go', id(6)], ['retry', id(6)]]);
  assert.equal(result.canAppend, true); assert.equal(result.items[0].label, '开始 😀');
  assert.deepEqual(result.items[1].values, { n: 1, tiny: 1e-10, zero: -0, text: '界' });
  assert.ok(Object.isFrozen(result)); assert.ok(Object.isFrozen(result.items[1].values)); assert.ok(Object.isFrozen(result.targets[0]));
  assert.equal(input.content, before); assert.equal(Object.isFrozen(input), false);
});
test('target proposals change only the outer items_json token and preserve all nested author bytes around the target', () => {
  const items = menu(), nested = locateJsonSource(parseJsonSource(items), '/1/targetSceneId');
  const before = '\uFEFF{\r\n "title":"Menu 😀","probe":1e2,"zero":-0,\r\n "display_mode":"scene", "\\u0069tems_json" : '
    + JSON.stringify(items) + ',"note":"\\u754c"\r\n}\r\n';
  const nextItems = items.slice(0, nested.start) + JSON.stringify(id(7)) + items.slice(nested.end);
  const range = outer(before), result = target(change({ content: before, itemId: 'retry' }));
  assert.deepEqual(result, { content: before.slice(0, range.start) + JSON.stringify(nextItems) + before.slice(range.end), changed: true });
  assert.ok(Object.isFrozen(result)); assert.ok(result.content.includes('"\\u0069tems_json"'));
  assert.ok(decoded(result.content).items_json.includes('"n":1.0,"tiny":1e-10,"zero":-0,"text":"\\u754c"'));
  assert.equal(decoded(result.content).probe, 100); assert.ok(Object.is(decoded(result.content).zero, -0));
});
test('decoded target and outer escape spelling are retained by an exact no-op', () => {
  const before = content().replace('000000000006', '\\u003000000000006');
  const result = target(change({ content: before, targetSceneId: id(6) }));
  assert.deepEqual(result, { content: before, changed: false }); assert.ok(Object.isFrozen(result));
});
test('append preserves menu order, old values and whitespace and adds only explicit navigation with retry values {}', () => {
  const before = context(), items = decoded(before.content).items_json, range = locateJsonSource(parseJsonSource(items), '/2');
  for (const command of ['scene', 'retry']) {
    const result = append(addition({ ...before, command })), item = { id: 'again', label: '再试行 😀', command, targetSceneId: id(7), ...(command === 'retry' ? { values: {} } : {}) };
    const next = items.slice(0, range.end) + ',' + JSON.stringify(item) + items.slice(range.end);
    assert.equal(decoded(result.content).items_json, next); assert.equal(result.changed, true); assert.ok(Object.isFrozen(result));
    assert.deepEqual(inspect({ ...before, content: result.content }).items.slice(0, 3), inspect(before).items);
    assert.deepEqual(inspect({ ...before, content: result.content }).items.at(-1), item);
    assert.equal(Object.hasOwn(item, 'values'), command === 'retry');
  }
});
test('self, foreign, malformed or boxed targets cannot be inserted or used to repair an invalid old menu', () => {
  for (const targetSceneId of [id(1), id(99), id(7) + '\n', '', undefined, null, {}, new String(id(7))]) {
    rejects(() => target(change({ targetSceneId }))); rejects(() => append(addition({ targetSceneId })));
  }
  for (const items of ['[]', 'null', '{}', '[invalid]', menu().replace(id(6), id(99)), menu().replace(id(6), id(1)),
    '[{"id":"x","label":"Exit","command":"finish","\\u0063ommand":"finish"}]']) {
    const input = context({ content: content(items) }); rejects(() => inspect(input)); rejects(() => target({ ...change(), ...input })); rejects(() => append({ ...addition(), ...input }));
  }
});
test('an explicit selected assembly is required and unbranded or copied directories are never accepted', () => {
  const c = catalog();
  for (const forged of [null, {}, raw(), captureSceneBehaviorReferenceDirectory(raw(), id(1)), { ...c }, structuredClone(c), Object.create(c), catalog(false)]) {
    const input = context({ catalog: forged }); rejects(() => inspect(input)); rejects(() => target({ ...change(), ...input })); rejects(() => append({ ...addition(), ...input }));
  }
});
test('foreign worlds, source revisions and object revisions invalidate all proposal entry points', () => {
  for (const mutate of [o => o.worldId = 'world:' + 'b'.repeat(64), o => o.baseRevision = rev('e'), o => o.scene.objectId = id(99),
    o => o.scene.objectRevision = rev('e'), o => o.scene.sourcePath = 'documents/other.json', o => o.scene.sourceRevision = rev('e')]) {
    const changed = origin(); mutate(changed); const input = context({ origin: changed });
    rejects(() => inspect(input)); rejects(() => target({ ...change(), ...input })); rejects(() => append({ ...addition(), ...input }));
  }
});
test('compatible display mode and an existing String items_json are mandatory; ambiguous decoded names fail', () => {
  for (const source of ['{}', '{"display_mode":"scene"}', content(menu(), { display_mode: 'paused' }), content(menu(), { display_mode: false }),
    content(menu(), { items_json: 1 }), content(menu(), { items_json: false }), content(menu(), { items_json: [] }),
    content().replace('"display_mode":"scene"', '"display_mode":"scene","\\u0064isplay_mode":"scene"'),
    content().replace('"items_json":', '"\\u0069tems_json":"[]","items_json":')]) {
    const input = context({ content: source }); rejects(() => inspect(input)); rejects(() => target({ ...change(), ...input })); rejects(() => append({ ...addition(), ...input }));
  }
});
test('all outer parameters obey first-creation scalar, Unicode and reserved-name rules', () => {
  for (const extra of [{ count: {} }, { count: [] }, { count: null }, { broken: '\ud800' }, { ['__proto__']: '' }]) rejects(() => inspect(context({ content: content(menu(), extra) })));
  for (const source of ['', '[]', 'null', content() + ',', content().replace('"title":"Menu"', '"title":1e-')]) rejects(() => inspect(context({ content: source })));
});
test('all entry inputs have exact own enumerable data fields and do not execute getters or coercion', () => {
  let calls = 0;
  for (const [run, base] of [[inspect, context()], [target, change()], [append, addition()]]) {
    for (const key of Object.keys(base)) {
      const accessor = { ...base }; Object.defineProperty(accessor, key, { enumerable: true, get() { calls++; return base[key]; } }); rejects(() => run(accessor));
      const hidden = { ...base }; Object.defineProperty(hidden, key, { value: base[key], enumerable: false }); rejects(() => run(hidden));
      const missing = { ...base }; delete missing[key]; rejects(() => run(missing));
    }
    for (const key of ['extra', Symbol('hidden')]) { const extended = { ...base }; Object.defineProperty(extended, key, { value: true }); rejects(() => run(extended)); }
    for (const input of [undefined, null, [], 0, Object.assign(Object.create({ extra: true }), base)]) rejects(() => run(input));
    assert.doesNotThrow(() => run(Object.assign(Object.create(null), base)));
    const o = origin(); Object.defineProperty(o.scene, 'objectId', { enumerable: true, get() { calls++; return id(1); } }); rejects(() => run({ ...base, origin: o }));
  }
  const object = { toString() { calls++; return 'scene'; }, toJSON() { calls++; return 'scene'; } };
  for (const field of ['id', 'label', 'command', 'targetSceneId']) rejects(() => append(addition({ [field]: object })));
  rejects(() => inspect(context({ content: new String(content()) }))); assert.equal(calls, 0);
});
test('only a selected existing navigation item or new bounded scene/retry item is eligible', () => {
  for (const itemId of ['finish', 'missing', 'go\n', '', null, {}, new String('go')]) rejects(() => target(change({ itemId })));
  for (const command of ['finish', 'resume', 'restart', 'scene\n', '', null, {}]) rejects(() => append(addition({ command })));
  for (const nextId of ['go', '', 'Upper', 'a'.repeat(49), 'again\n', null, {}]) rejects(() => append(addition({ id: nextId })));
  for (const label of ['', 'x'.repeat(161), '\ud800', 'bad\n', null, {}]) rejects(() => append(addition({ label })));
});
test('the eighth item is allowed but a ninth is rejected with no source mutation', () => {
  const items = JSON.stringify(Array.from({ length: 7 }, (_, n) => ({ id: 'exit_' + n, label: 'Exit', command: 'finish' })));
  const original = content(items), result = append(addition({ content: original }));
  assert.equal(inspect(context({ content: result.content })).items.length, 8); assert.equal(inspect(context({ content: result.content })).canAppend, false);
  rejects(() => append(addition({ content: result.content, id: 'ninth' }))); assert.equal(decoded(original).items_json, items);
});
test('menu String length and Unicode UTF8 limits are not widened by first creation', () => {
  const items = PROJECT_MENU_DEFAULT_ITEMS + ' '.repeat(4096 - PROJECT_MENU_DEFAULT_ITEMS.length);
  assert.equal(inspect(context({ content: content(items) })).items.length, 1);
  rejects(() => append(addition({ content: content(items) })));
  rejects(() => inspect(context({ content: content(items + ' ') })));
  const dense = JSON.stringify([{ id: 'state_a', label: 'Restart', command: 'restart', values: { text: '界'.repeat(1200) } },
    { id: 'state_b', label: 'Restart', command: 'restart', values: { text: '界'.repeat(1200) } }]);
  const candidate = ',' + JSON.stringify({ id: 'again', label: '😀'.repeat(160), command: 'retry', targetSceneId: id(7), values: {} });
  const exact = dense + ' '.repeat(8192 - Buffer.byteLength(dense) - Buffer.byteLength(candidate));
  assert.ok(exact.length < 4096);
  assert.equal(Buffer.byteLength(decoded(append(addition({ content: content(exact), label: '😀'.repeat(160) })).content).items_json), 8192);
  rejects(() => append(addition({ content: content(exact + ' '), label: '😀'.repeat(160) })));
});
test('a valid near-budget outer fragment refuses growth without changing any scalar', () => {
  const fragment = n => content(PROJECT_MENU_DEFAULT_ITEMS, { ...Object.fromEntries(Array.from({ length: 7 }, (_, i) => ['manual_' + i, 'x'.repeat(4096)])), padding: 'p'.repeat(n) });
  let lo = 0, hi = 4096;
  while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); try { listSceneBehaviorCreateStringParameters(fragment(mid)); lo = mid; } catch { hi = mid - 1; } }
  const before = fragment(lo); assert.doesNotThrow(() => inspect(context({ content: before })));
  rejects(() => append(addition({ content: before }))); assert.equal(decoded(before).padding, 'p'.repeat(lo));
});
test('oversized outer text is rejected before JSON parsing or coercion', () => {
  const source = content() + ' '.repeat(32769), parse = JSON.parse; let large = 0;
  JSON.parse = function(value, ...args) { if (typeof value === 'string' && value.length > 32768) large++; return parse(value, ...args); };
  try { rejects(() => inspect(context({ content: source }))); } finally { JSON.parse = parse; }
  assert.equal(large, 0);
});

test('first-menu moves retain outer and inner token spellings, including escaped quotes, Unicode and CRLF', () => {
  const source = '\uFEFF' + content().replace('"items_json"', '"\\u0069tems_json"').replaceAll('\\"', '\\u0022')
    .replace('😀', '\\ud83d\\ude00').replace('Retry', '\\u0052etry').replace('Exit', '\\u0045xit');
  const input = { ...context({ content: source }), itemId: 'finish', direction: 'up' };
  const result = moveItem(input), reordered = decoded(result.content).items_json;
  assert.deepEqual(decoded(reordered).map(item => item.id), ['go', 'finish', 'retry']);
  assert.ok(reordered.includes('"tiny":1e-10,"zero":-0,"text":"\\u754c"'));
  assert.ok(Object.isFrozen(result)); assert.equal(result.changed, true);
  assert.equal(moveItem({ ...input, content: result.content, direction: 'down' }).content, source);
  rejects(() => moveItem({ ...input, catalog: catalog(false) }));
  rejects(() => moveItem({ ...input, origin: { ...origin(), baseRevision: rev('1') } }));
  rejects(() => moveItem({ ...input, index: 2 }));
});

test('first-menu paused order admits resume and finish without enabling navigation or state edits', () => {
  const items = '[{"id":"resume","command":"resume","label":"Resume"},{"id":"exit","command":"finish","label":"Exit"}]';
  const value = context({ content: content(items, { display_mode: 'paused' }) });
  assert.deepEqual(inspect(value).targets, []); assert.equal(inspect(value).canAppend, false);
  assert.equal(decoded(decoded(moveItem({ ...value, itemId: 'exit', direction: 'up' }).content).items_json)[0].id, 'exit');
  rejects(() => append({ ...addition(), ...value }));
});


test('menu actions preserve untouched inner and outer escapes across rows and saved fragments', () => {
  const encoded = menu().replace('"label":"Exit"', '"labe\\u006c":"Exit"');
  const before = '\uFEFF{\r\n "x":-0, "title":"🦊", "display_mode":"scene","items_json":'
    + JSON.stringify(encoded).replaceAll('\\"', '\\u0022') + ', "n":1.00e-1}\r\n';
  const rename = (text, label) => editButton('label', context({ content: text, itemId: 'finish', label }));
  const same = rename(before, 'Exit');
  assert.equal(same.changed, false);
  assert.equal(same.content, before);
  const next = rename(before, '回到 "主菜单" \\ 👋');
  const label = JSON.stringify(JSON.stringify('回到 "主菜单" \\ 👋')).slice(1, -1);
  assert.equal(next.content, before.replace('\\u0022Exit\\u0022', label));
  assert.equal(next.selectedId, 'finish');
  const directory = captureSceneBehaviorReferenceDirectory(raw(), origin().scene.objectId);
  assert.deepEqual(editSavedButton('label', { catalog: directory, content: before, itemId: 'finish', label: '回到 "主菜单" \\ 👋' }), next);
  const renamed = rename(before, 'Exit 2');
  const button = editButton('append', context({ content: renamed.content, itemId: 'reset', label: 'Restart', command: 'restart' }));
  assert.deepEqual(JSON.parse(decoded(button.content).items_json).at(-1), { id: 'reset', label: 'Restart', command: 'restart', values: {} });
  assert.equal(editButton('remove', context({ content: button.content, itemId: 'reset' })).content, renamed.content);
  for (const [itemId, selectedId] of [['go', 'retry'], ['retry', 'finish'], ['finish', 'retry']]) {
    const removed = editButton('remove', context({ content: before, itemId }));
    assert.equal(removed.selectedId, selectedId);
    assert.deepEqual(JSON.parse(decoded(removed.content).items_json), JSON.parse(encoded).filter(item => item.id !== itemId));
    assert.ok(removed.content.endsWith(', "n":1.00e-1}\r\n'));
  }
});

test('paused menus accept only local actions and retain one valid button', () => {
  const initial = content('[{"id":"finish","label":"Exit","command":"finish"}]', { display_mode: 'paused' });
  const resume = { itemId: 'resume', label: '继续', command: 'resume' };
  const withResume = editButton('append', context({ content: initial, ...resume }));
  assert.deepEqual(JSON.parse(decoded(withResume.content).items_json)[1], { id: 'resume', label: '继续', command: 'resume' });
  const finished = editButton('remove', context({ content: withResume.content, itemId: 'finish' }));
  assert.equal(finished.selectedId, 'resume');
  rejects(() => editButton('remove', context({ content: finished.content, itemId: 'resume' })));
  rejects(() => editButton('append', context({ ...resume })));
  for (const bad of [
    { itemId: 'finish' }, { itemId: 'BAD' }, { command: 'restart' }, { command: 'retry' }, { command: 'scene' },
    { command: 'unknown' }, { targetSceneId: id(6) }, { label: 'bad\nlabel' }, { label: 'x'.repeat(161) },
    { catalog: raw() }, { catalog: catalog(false) }, { origin: { ...origin(), baseRevision: rev('c') } },
  ]) rejects(() => editButton('append', context({ content: initial, ...resume, ...bad })));
  const full = content(JSON.stringify(Array.from({ length: 8 }, (_, n) => ({ id: 'a' + n, label: 'A', command: 'finish' }))));
  rejects(() => editButton('append', context({ content: full, ...resume, command: 'finish' })));
  rejects(() => editButton('remove', context({ itemId: 'absent' })));
  for (const label of ['', '   ', '\u3000', '\t']) {
    rejects(() => editButton('label', context({ itemId: 'finish', label })));
    rejects(() => editButton('append', context({ itemId: 'restart', command: 'restart', label })));
  }
  rejects(() => editButton('constructor', context({ itemId: 'finish' })));
  const accessor = context({ content: initial, ...resume });
  let reads = 0;
  Object.defineProperty(accessor, 'label', { get() { reads++; return 'new'; } });
  rejects(() => editButton('append', accessor));
  assert.equal(reads, 0);
});
