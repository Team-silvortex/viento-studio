import test from 'node:test';
import assert from 'node:assert/strict';
import { listScriptStarters } from '../../engine/script-authoring.mjs';
import { GODOT_CHECKPOINT_PROGRESS_SCRIPT as source } from '../../engine/godot-checkpoint-progress-script.mjs';
import { hasScriptParameterDeclaration, requiresScriptParameterCore, discoverScriptParameterContract } from '../../engine/script-parameter-discovery.mjs';

test('the checkpoint starter declares a single string and retains the exact reviewed script', () => {
  assert.equal(listScriptStarters().find(row => row.id === 'godot-checkpoint-progress').content, source);
  assert.ok(source.endsWith('\n') && Buffer.byteLength(source) <= 65536);
  assert.deepEqual(source.match(/^@export .+$/gm), ['@export var course_binding_id: String = ""']);
  assert.doesNotMatch(source, /FileAccess|HTTPRequest|user:\/\/|OS\.get_environment|KEY_[CS]\b/);
  for (const text of [source, source.replaceAll('\n', '\r\n')].flatMap(s => [s, '\uFEFF' + s])) {
    assert.equal(hasScriptParameterDeclaration(text), true);
    assert.equal(requiresScriptParameterCore(text), false);
    const contract = discoverScriptParameterContract(text);
    assert.deepEqual(contract, { format: 'viento-script-parameters', schemaVersion: 1,
      backendId: 'org.viento.godot4', language: 'gdscript', status: 'ready',
      parameters: [{ name: 'course_binding_id', type: 'string', defaultValue: '', referenceKind: '' }] });
    assert.ok(Object.isFrozen(contract.parameters[0]));
  }
});

test('changed, partial or oversized scripts do not inherit official checkpoint advice', () => {
  for (const text of [null, 7, source.slice(0,-1), source + '# copy', source.replace('String = ""', 'int = 0'),
    source.replace('\n', '\r\n'), source.repeat(10), '\uFEFF\uFEFF' + source]) {
    assert.equal(hasScriptParameterDeclaration(text), false);
    assert.equal(discoverScriptParameterContract(text), null);
  }
});
