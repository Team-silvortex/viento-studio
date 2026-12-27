import test from 'node:test';
import assert from 'node:assert/strict';
import { GODOT_CHECKPOINT_PROGRESS_SCRIPT } from '../../engine/godot-checkpoint-progress-script.mjs';
import { inspectProjectInputActionReferences, isInputActionWarning } from '../../engine/project-input-action-diagnostics.mjs';
import { checkpointInputMapping } from '../../engine/checkpoint-input.mjs';

function fixture(content = GODOT_CHECKPOINT_PROGRESS_SCRIPT, count = 1) {
  const manifest = { objectId: 'b', sourcePath: 'documents/b.json', sourceRevision: 'v' };
  const sources = [{ objectId: 'src', content }];
  const bindings = Array.from({ length: count }, (_, i) => ({ instanceId: 'i' + i, bindingId: 'b' + i,
    parameters: { course_binding_id: 'course' }, implementation: { sourceObjectId:'src' } }));
  const scenes = [{ scene: { objectId: 'scene' }, behaviors: { backendId: 'org.viento.godot4', language: 'gdscript', manifest, sources, bindings } }];
  const text = JSON.stringify({ bindings }, null, 2);
  const documents = [{ ...manifest, record: { id: 'b' }, content: text }];
  return { inspect: actions => inspectProjectInputActionReferences(scenes, actions ? { actions } : null, documents), text, scenes };
}
const save = { name: 'save_checkpoint', keys: ['KeyS', 'KeyK'] };
const resume = { name: 'continue_checkpoint', keys: ['KeyC'] };
const pause = { name: 'pause', keys: ['KeyP', 'KeyK'] };

test('official checkpoint advice covers missing and shared keys, including a secondary key, without changing source or arbitrary scripts', () => {
  for (const source of [GODOT_CHECKPOINT_PROGRESS_SCRIPT, '\uFEFF' + GODOT_CHECKPOINT_PROGRESS_SCRIPT.replaceAll('\n', '\r\n')]) {
    const { inspect, text } = fixture(source);
    assert.deepEqual(inspect([save, resume]), []);
    const none = inspect(null);
    assert.deepEqual(none.map(x => x.code), ['build_input_checkpoint_save_missing', 'build_input_checkpoint_continue_missing']);
    assert.ok(none.every(row => isInputActionWarning(row) && row.severity === 'warning'));
    const [row] = inspect([save, resume, pause]);
    assert.equal(row.code, 'build_input_checkpoint_save_shared');
    assert.equal(row.bindingId, 'b0'); assert.equal(row.parameter, save.name);
    assert.equal(row.propertyPath, '/bindings/0/implementation/sourceObjectId');
    assert.equal(row.sourceRange.exact, true);
    assert.equal(text.slice(row.sourceRange.start, row.sourceRange.end), '"src"');
    assert.equal(checkpointInputMapping([save, resume, pause], save.name).status, 'shared');
    assert.equal(inspect([save, resume, { ...pause, keys: ['KeyC'] }])[0].code, 'build_input_checkpoint_continue_shared');
    assert.deepEqual(inspect([save, { ...resume, keys: save.keys }]).map(v => v.parameter), [save.name, resume.name]);
    assert.deepEqual(inspect([resume]).map(v => v.parameter), [save.name]);
  }
  assert.deepEqual(fixture(GODOT_CHECKPOINT_PROGRESS_SCRIPT + '\n# user edit').inspect(null), []);
  const other = fixture(); other.scenes[0].behaviors.backendId = 'org.viento.bevy';
  assert.deepEqual(other.inspect(null), []);
});

test('checkpoint rules do not forbid ordinary shared actions and retain an exact omission count', () => {
  const { inspect } = fixture(undefined, 140);
  const other = { name:'menu', keys:['KeyP'] };
  assert.deepEqual(inspect([save, resume, other, { ...pause, keys:['KeyP'] }]), []);
  const warnings = inspect(null);
  assert.equal(warnings.length, 256);
  assert.ok(warnings.slice(0, 255).every(isInputActionWarning));
  assert.equal(warnings.at(-1).code, 'build_input_action_unmapped_limit');
  assert.equal(warnings.at(-1).omittedCount, 25);
  assert.equal(isInputActionWarning(warnings.at(-1)), false);
});


test('a linked map selects the competing secondary key or the missing action list without losing binding identity', () => {
  const { scenes } = fixture();
  for (const actions of [[save,resume,pause],[resume]]) {
    const content='\uFEFF'+JSON.stringify({format:'viento-input-map',schemaVersion:1,actions},null,2).replaceAll('\n','\r\n');
    const doc={record:{id:'layout'},sourcePath:'documents/inputs/checkpoint.json',sourceRevision:'revision',content};
    const rows=inspectProjectInputActionReferences(scenes,{actions},[doc],doc);
    assert.equal(rows.length,1);
    const [row] = rows;
    assert.equal(row.sceneId,'scene'); assert.equal(row.instanceId,'i0'); assert.equal(row.bindingId,'b0');
    assert.equal(row.sourcePath,doc.sourcePath); assert.equal(row.objectId,'layout');
    assert.equal(row.sourceRevision,'revision'); assert.equal(row.parameter,save.name);
    const { start,end,exact }=row.sourceRange;
    assert.equal(exact,true);
    if (actions.includes(save)) {
      assert.equal(row.propertyPath,'/actions/2/keys/1');
      assert.equal(content.slice(start,end),'"KeyK"');
    } else {
      assert.equal(row.propertyPath,'/actions');
      assert.deepEqual(JSON.parse(content.slice(start,end)),actions);
    }
    const [other] = inspectProjectInputActionReferences(scenes,{actions},[doc],{...doc,sourceRevision:'foreign'});
    assert.equal(other.objectId,'b'); assert.equal(other.sourceRange,undefined);
  }
});
