import test from 'node:test';
import assert from 'node:assert/strict';
import { GODOT_CHARACTER_HEALTH_DEFAULTS as defaults, GODOT_CHARACTER_HEALTH_SCRIPT as source } from '../../engine/godot-character-health-script.mjs';
import { hasScriptParameterDeclaration, requiresScriptParameterCore, discoverScriptParameterContract } from '../../engine/script-parameter-discovery.mjs';
import { proposeSceneBehaviorCreateParameters } from '../../engine/scene-behavior-create-parameters.mjs';
import { reviewScriptParameterRows } from '../../engine/script-parameter-interface.mjs';
import { listScriptStarters } from '../../engine/script-authoring.mjs';

const expected = { health_key: 'health', max_health: 3, damage: 1, damage_event: 'hazard.entered',
  hurt_event: 'health.hurt', depleted_event: 'health.depleted' };
const rows = Object.entries(expected).map(([name, defaultValue]) =>
  ({ name, type: typeof defaultValue, defaultValue, referenceKind: '' }));

test('the health starter exposes the same integer and string defaults in Godot, Studio and the worker contract', () => {
  const starter = listScriptStarters().find(row => row.id === 'godot-character-health');
  assert.equal(starter.content, source);
  assert.deepEqual(defaults, expected);
  assert.ok(Object.isFrozen(defaults));
  assert.ok(source.endsWith('\n') && Buffer.byteLength(source) <= 65536);
  const declarations = [...source.matchAll(/^@export var (\w+): (\w+) = (.+)$/gm)];
  assert.deepEqual(declarations.map(([, name, type, value]) => [name, type, JSON.parse(value)]),
    rows.map(row => [row.name, row.type === 'number' ? 'int' : 'String', row.defaultValue]));
  for (const text of [source, source.replaceAll('\n', '\r\n')].flatMap(s => [s, '\uFEFF' + s])) {
    assert.equal(hasScriptParameterDeclaration(text), true);
    assert.equal(requiresScriptParameterCore(text), false);
    const contract = discoverScriptParameterContract(text);
    assert.deepEqual(contract, { format: 'viento-script-parameters', schemaVersion: 1,
      backendId: 'org.viento.godot4', language: 'gdscript', status: 'ready', parameters: rows });
    assert.ok(Object.isFrozen(contract) && Object.isFrozen(contract.parameters) && contract.parameters.every(Object.isFrozen));
  }
});

test('health defaults are unavailable for a partial, edited or mixed-ending declaration', () => {
  const spoof = { toString() { throw Error('unexpected coercion'); } };
  for (const text of [source + '# custom\n', source.slice(0, -1), source.replace('max_health', 'capacity'),
    source.replace('\n', '\r\n'), '\uFEFF\uFEFF' + source, '@export var damage: int = 1', null, spoof]) {
    assert.equal(hasScriptParameterDeclaration(text), false);
    assert.equal(discoverScriptParameterContract(text), null);
  }
});

test('review reports a mistyped amount and never overrides an existing health key or event', () => {
  const contract = discoverScriptParameterContract(source);
  const form = parameters => ({ backendId: contract.backendId, language: contract.language, parameters });
  const parameters = [{ name: 'health_key', type: 'string', value: 'hero.hp' },
    { name: 'damage', type: 'string', value: '2' }, { name: 'hurt_event', type: 'string', value: 'runner.hit' }];
  const before = structuredClone(parameters);
  const review = reviewScriptParameterRows(contract, form(parameters));
  assert.deepEqual(review.typeMismatches, [{ index: 1, name: 'damage', expectedType: 'number', actualType: 'string' }]);
  assert.deepEqual(review.missing.map(row => row.name), ['max_health', 'damage_event', 'depleted_event']);
  assert.deepEqual(parameters, before);
  assert.equal(reviewScriptParameterRows(contract, form([...parameters, parameters[0]])).canAddMissing, false);
});

test('first binding fill preserves encoded event names, authored damage and state key, then becomes a no-op', () => {
  const prefix = '\uFEFF{\r\n  "health_key": "hero.hp",\r\n  "damage": 2.0,\r\n  "hurt_event": "runner.\\u0068it"';
  const input = { backendId: 'org.viento.godot4', language: 'gdscript',
    contract: discoverScriptParameterContract(source), content: prefix + '\r\n}\r\n' };
  const result = proposeSceneBehaviorCreateParameters(input);
  assert.equal(result.added.length, 3);
  assert.ok(result.content.startsWith(prefix + ',\r\n  "max_health"'));
  assert.ok(result.content.endsWith('\r\n}\r\n'));
  assert.deepEqual(JSON.parse(result.content.slice(1)), { ...expected, health_key: 'hero.hp', damage: 2, hurt_event: 'runner.hit' });
  assert.deepEqual(proposeSceneBehaviorCreateParameters({ ...input, content: result.content }), { content: result.content, added: [] });
});
