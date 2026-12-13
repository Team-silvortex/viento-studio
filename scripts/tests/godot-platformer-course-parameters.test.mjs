import test from 'node:test';
import assert from 'node:assert/strict';
import { GODOT_PLATFORMER_COURSE_DEFAULTS as defaults, GODOT_PLATFORMER_COURSE_SCRIPT as source } from '../../engine/godot-platformer-course-script.mjs';
import { hasGodotPlatformerCourseParameterDeclaration as has, discoverGodotPlatformerCourseParameterContract as discover } from '../../engine/godot-platformer-course-parameters.mjs';
import { hasScriptParameterDeclaration, requiresScriptParameterCore, discoverScriptParameterContract } from '../../engine/script-parameter-discovery.mjs';
import { proposeSceneBehaviorCreateParameters } from '../../engine/scene-behavior-create-parameters.mjs';
import { reviewScriptParameterRows } from '../../engine/script-parameter-interface.mjs';
import { listScriptStarters, prepareScriptDraft, prepareScriptDraftApply } from '../../engine/script-authoring.mjs';

const starterId = 'godot-platformer-course';
const expected = { checkpoint_x: 292, checkpoint_y: 420, spawn_x: 300, spawn_y: 398, fall_y: 580,
  finish_x: 760, finish_y: 292, zone_width: 88, zone_height: 136, target_scene_id: '' };
const rows = Object.entries(expected).map(([name, defaultValue]) => ({ name, type: typeof defaultValue, defaultValue, referenceKind: '' }));

test('course starter prepares ordinary GDScript with matching numeric and optional scene defaults', () => {
  const starter = listScriptStarters().find(row => row.id === starterId);
  assert.equal(starter.content, source);
  assert.deepEqual(defaults, expected);
  const declarations = [...source.matchAll(/^@export var (\w+): (\w+) = (.+)$/gm)];
  assert.deepEqual(declarations.map(([, name, type, value]) => [name, type, JSON.parse(value)]),
    rows.map(row => [row.name, row.type === 'number' ? 'float' : 'String', row.defaultValue]));
  assert.ok(Object.isFrozen(defaults));
  assert.ok(source.endsWith('\n') && Buffer.byteLength(source) < 65536);
  const context = { sourceToken: 'scene:1', documentRoot: 'documents', documentTypes: [{ id: 'note', label: 'Note' }] };
  const input = { starterId, documentType: 'note', sourcePath: 'documents/scripts/course.txt' };
  const draft = prepareScriptDraft(context, input);
  assert.deepEqual(prepareScriptDraftApply(context, draft), { ...input, backendId: 'org.viento.godot4', languageId: 'gdscript', content: source });
  assert.throws(() => prepareScriptDraftApply({ ...context, sourceToken: 'scene:2' }, draft), { errorCode: 'script_authoring_conflict' });
});

test('course discovery recognizes only complete official source with optional BOM and uniform line endings', () => {
  for (const text of [source, source.replaceAll('\n', '\r\n')].flatMap(s => [s, '\uFEFF' + s])) {
    assert.equal(has(text), true);
    assert.equal(hasScriptParameterDeclaration(text), true);
    assert.equal(requiresScriptParameterCore(text), false);
    const contract = discover(text);
    assert.deepEqual(contract, { format: 'viento-script-parameters', schemaVersion: 1,
      backendId: 'org.viento.godot4', language: 'gdscript', status: 'ready', parameters: rows });
    assert.deepEqual(discoverScriptParameterContract(text), contract);
    assert.ok(Object.isFrozen(contract) && Object.isFrozen(contract.parameters) && contract.parameters.every(Object.isFrozen));
  }
  const spoof = { toString() { throw Error('unexpected coercion'); } };
  for (const text of [source + '# custom\n', source.slice(0, -1), source.replace('fall_y', 'fall_limit'),
    source.replace('\n', '\r\n'), '\uFEFF\uFEFF' + source, '@export var spawn_x: float = 300', null, spoof]) {
    assert.equal(has(text), false);
    assert.equal(hasScriptParameterDeclaration(text), false);
    assert.equal(discover(text), null);
    assert.equal(discoverScriptParameterContract(text), null);
  }
});

test('course parameter review preserves authored coordinates, warns on wrong types and fills only missing fields', () => {
  const contract = discover(source);
  const form = parameters => ({ backendId: contract.backendId, language: contract.language, parameters });
  const parameters = [{ name: 'spawn_x', type: 'number', value: '-12.50' }, { name: 'spawn_y', type: 'string', value: '12' },
    { name: 'target_scene_id', type: 'string', value: '' }];
  const before = structuredClone(parameters);
  const review = reviewScriptParameterRows(contract, form(parameters));
  assert.equal(review.canAddMissing, true);
  assert.deepEqual(review.typeMismatches, [{ index: 1, name: 'spawn_y', expectedType: 'number', actualType: 'string' }]);
  assert.deepEqual(review.missing, rows.filter(row => !parameters.some(item => item.name === row.name)));
  assert.deepEqual(parameters, before);
  assert.equal(reviewScriptParameterRows(contract, form([...parameters, parameters[0]])).canAddMissing, false);
});

test('first binding fill preserves encoded source, chosen spawn and destination, then becomes a no-op', () => {
  const target = 'bb05bdaf-2ecc-4a37-be04-711c13d68d90';
  const prefix = '\uFEFF{\r\n  "spawn_x": -12.50,\r\n  "target_scene_id": "' + target + '"';
  const input = { backendId: 'org.viento.godot4', language: 'gdscript',
    contract: discoverScriptParameterContract(source), content: prefix + '\r\n}\r\n' };
  const result = proposeSceneBehaviorCreateParameters(input);
  assert.equal(result.added.length, 8);
  assert.ok(result.content.startsWith(prefix + ',\r\n  "checkpoint_x"'));
  assert.ok(result.content.endsWith('\r\n}\r\n'));
  assert.deepEqual(JSON.parse(result.content.slice(1)), { ...expected, spawn_x: -12.5, target_scene_id: target });
  assert.deepEqual(proposeSceneBehaviorCreateParameters({ ...input, content: result.content }), { content: result.content, added: [] });
});
