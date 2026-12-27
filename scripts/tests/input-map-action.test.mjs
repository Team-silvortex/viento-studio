import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { inspectProjectInputMap, PROJECT_INPUT_MAP_KEYS, PROJECT_INPUT_MAP_FILE_MAX_BYTES } from '../../engine/project-input-map.mjs';
import { parseJsonSource, locateJsonSource } from '../../engine/json-source.mjs';
import { planInputAction, suggestInputAction, suggestMissingInput } from '../../engine/input-map-action.mjs';
import { createEditorInputMap } from '../../engine/editor-input-map.mjs';
import { captureInputActionRequest, prepareInputActionReview, validateInputActionReview,
  inputActionResult, validateInputActionResult } from '../../engine/input-action-review.mjs';

const text = '\ufeff{"actions": [\r\n  {"keys" : ["Key\\u0041", "KeyB"],"name":"w\\u0061lk"}\r\n],\r\n"schemaVersion":1, "format":"viento-input-map"}\r\n';
const hash = v => 'sha256:' + createHash('sha256').update(v).digest('hex');
const sourcePath = 'documents/controls.json', sourceRevision = hash(text);
const actions = rows => JSON.stringify({ format:'viento-input-map', schemaVersion:1, actions:rows });
const issue = { code:'build_input_checkpoint_save_missing', kind:'plan', severity:'warning', propertyPath:'/actions',
  sourcePath, sourceRevision, sourceRange:locateJsonSource(parseJsonSource(text), '/actions') };

test('one fresh action preserves original field order, spelling, escapes, BOM and CRLF', () => {
  const next = planInputAction(text, 'save_checkpoint', 'KeyS');
  const split = text.indexOf('}\r\n]') + 1;
  const insertion = ',\r\n  {\r\n    "name": "save_checkpoint",\r\n    "keys": [\r\n      "KeyS"\r\n    ]\r\n  }';
  assert.equal(next.after, text.slice(0, split) + insertion + text.slice(split));
  assert.equal(next.index, 1);
  assert.deepEqual(inspectProjectInputMap(next.after).actions, [
    { name:'walk', keys:['KeyA','KeyB'] }, { name:'save_checkpoint', keys:['KeyS'] },
  ]);
  assert.equal(suggestInputAction(text, 'save_checkpoint').key, 'KeyS');
  assert.equal(suggestInputAction(text, 'dash').key, 'KeyC');
  assert.equal(suggestInputAction(next.after, 'save_checkpoint').reason, 'already_present');
  for (const name of ['ui_jump', 'Jump', 'walk ', '', '_', 'x'.repeat(65), null]) {
    assert.throws(() => suggestInputAction(text, name));
    assert.throws(() => planInputAction(text, name, 'KeyB'));
  }
  assert.throws(() => planInputAction(text, 'walk', 'KeyC'));
  assert.throws(() => planInputAction(text, 'jump', 'C'));
  assert.throws(() => planInputAction(text.replace('1,', '1,"schemaVersion":1,'), 'jump', 'KeyC'));
});

test('every key in every action participates in availability, including secondary keys', () => {
  const map = actions([{ name:'menu', keys:['KeyB','KeyC'] },{ name:'pause', keys:['KeyC'] }]);
  assert.equal(suggestInputAction(map, 'continue_checkpoint').key, 'KeyA');
  const plan = planInputAction(map, 'continue_checkpoint', 'KeyC');
  assert.deepEqual(plan.sharedWith, ['menu','pause']);
  assert.ok(plan.checkpointOverlap);
  assert.equal(planInputAction(map, 'jump', 'KeyC').checkpointOverlap, false);
  assert.equal(planInputAction(plan.after, 'jump', 'KeyC').checkpointOverlap, true);
  const all = actions([0,16,32].map((i, j) => ({ name:'control_' + j, keys:PROJECT_INPUT_MAP_KEYS.slice(i,i+16) })));
  assert.deepEqual(suggestInputAction(all,'jump'), { actionName:'jump',key:null,reason:'no_free_key' });
  assert.deepEqual(planInputAction(all,'jump','Tab').sharedWith, ['control_2']);
});

test('a 64-action or byte-full layout offers no append, including at a multibyte BOM', () => {
  const max = PROJECT_INPUT_MAP_FILE_MAX_BYTES;
  const full = actions(Array.from({ length:64 }, (_,i) => ({ name:'a'+i,keys:['KeyA'] })));
  const small = planInputAction(text, 'save_checkpoint', 'KeyS');
  const exact = text + ' '.repeat(max - Buffer.byteLength(small.after));
  assert.equal(Buffer.byteLength(planInputAction(exact,'save_checkpoint','KeyS').after), max);
  for (const source of [full, exact+' ']) {
    assert.equal(suggestInputAction(source,'save_checkpoint').reason, 'map_full');
    assert.throws(() => planInputAction(source,'save_checkpoint','KeyS'));
  }
});


test('only an exact warning over the saved actions array can prefill a draft', () => {
  const hint = suggestMissingInput(issue, text);
  assert.deepEqual(hint, { actionName:'save_checkpoint', key:'KeyS', reason:null });
  assert.equal(suggestMissingInput({ ...issue, code:'build_input_checkpoint_continue_missing' }, text).key,'KeyC');
  for (const change of [{ kind:'runtime' }, { severity:'error' }, { propertyPath:'' }, { sourceRange:null },
    { code:'build_input_checkpoint_overlap' }, ...[{ start:0 }, { end:1 }, { exact:false },
      { propertyPath:'/actions/0' }, { encoding:'bytes' }].map(c => ({ sourceRange:{ ...issue.sourceRange,...c } }))]) {
    assert.equal(suggestMissingInput({ ...issue, ...change }, text), null);
  }
  assert.equal(suggestMissingInput(issue, text.replace('[',' [ ')), null);
});

test('the editor offers a draft only for its current registered source, revision and stable editor identity', () => {
  const row = { document:{ path:'id',sourcePath }, editPath:'id', source:sourcePath, content:text, mode:'source', canEdit:true,
    baseline:{ content:text,version:sourceRevision }, editing:true };
  const host = { readEditor:() => row, creationContext:() => ({ editable:false }) };
  const editor = createEditorInputMap(host);
  const { token } = editor.getContext();
  assert.deepEqual(editor.suggestMissing(issue), { token,path:sourcePath,actionName:'save_checkpoint',key:'KeyS' });
  for (const patch of [{ dirty:true },{ busy:true },{ content:' '+text },{ canEdit:false },{ mode:'form' },{ source:'other.json' },
    { baseline:{ ...row.baseline,version:hash('stale') } },{ baseline:{ ...row.baseline,content:'other' } }]) {
    const changed = createEditorInputMap({ ...host, readEditor:() => ({ ...row,...patch }) });
    assert.equal(changed.suggestMissing(issue), null);
  }
  for (const patch of [{ sourceRevision:hash('stale') },{ sourcePath:'other.json' }]) {
    assert.equal(editor.suggestMissing({ ...issue,...patch }), null);
  }
  let calls = 0;
  const swapped = createEditorInputMap({ ...host, readEditor:() => ({ ...row, loadToken:++calls }) });
  assert.equal(swapped.suggestMissing(issue), null);
  row.draftEpoch = 1;
  assert.notEqual(editor.suggestMissing(issue).token, token);
});

test('the one-action review verifies source bytes, overlaps, request shape and a single matching receipt', () => {
  const worldId = 'world:' + 'a'.repeat(64), objectId = randomUUID(), baseRevision = hash('world');
  const world = { id:worldId, revision:baseRevision };
  const plan = planInputAction(text, 'save_checkpoint', 'KeyB');
  const saved = { worldId, objectId, sourcePath, baseRevision, sourceRevision, content:text };
  const { command, review } = prepareInputActionReview(saved, plan, hash(plan.after));
  assert.deepEqual({ ...captureInputActionRequest(command) }, command);
  for (const patch of [{ sourcePath },{ content:text },{ force:true },{ action:'rebind' },{ key:'B' },{ actionName:'ui_cancel' },
    { afterSourceRevision:sourceRevision }]) assert.throws(() => captureInputActionRequest({ ...command, ...patch }));
  const receipt = inputActionResult(review, { ...saved, sourceRevision:hash(plan.after),content:plan.after,revision:hash('new') });
  validateInputActionResult(review, receipt);
  for (const patch of [{ beforeText:text.slice(1) },{ content:plan.after.replace('KeyB','KeyC') },
    { content:plan.after+' ' }, { command:'property.set' }, ...[{ sharedWith:[] },{ checkpointOverlap:false },
      { index:0 },{ key:'KeyZ' },{ actionName:'pause' },{ extra:true }].map(c => ({ inputAction:{ ...review.inputAction, ...c } }))]) {
    assert.throws(() => validateInputActionReview({ ...review,...patch }, world));
  }
  const [change] = receipt.changes;
  for (const patch of [{ status:'failed' },{ revision:baseRevision },{ worldId:'world:'+'b'.repeat(64) },{ changes:[] },
    { changes:[change,change] }, ...[{ sourcePath:'another.json' },{ afterSourceRevision:sourceRevision },{ beforeText:text+' ' },
      { afterText:plan.after+' ' }, { kind:'property.set' }].map(c => ({ changes:[{ ...change, ...c }] }))]) {
    assert.throws(() => validateInputActionResult(review, { ...receipt,...patch }));
  }
});
