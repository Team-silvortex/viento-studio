import assert from 'node:assert/strict';
import test from 'node:test';
import { parseJsonSource, locateJsonSource } from '../../engine/json-source.mjs';
import { inspectProjectInputMap, PROJECT_INPUT_MAP_KEYS, PROJECT_INPUT_MAP_FILE_MAX_BYTES } from '../../engine/project-input-map.mjs';
import { changedInputKeys, planBindingChange, suggestBindingRemoval } from '../../engine/input-map-bindings.mjs';
import { createEditorInputMap } from '../../engine/editor-input-map.mjs';

const source = '\ufeff{\r\n  "actions":[ {"keys":["KeyP",  "Key\\u0053",\r\n   "KeyQ",\t"KeyT"],"name":"m\\u0065nu"},'
  + '\n {"name":"save_checkpoint","keys":["KeyS"]} ],\r\n  "format":"viento-input-map","schemaVersion":1}\r\n';
const simple = keys => JSON.stringify({ format:'viento-input-map',schemaVersion:1,actions:[{name:'menu',keys}] });

test('one removal changes one exact token and separator, preserving all other spellings and mixed line endings', () => {
  const a = ['KeyP','KeyS','KeyQ','KeyT'];
  const changes = ['"KeyP",  ', ',  "Key\\u0053"', ',\r\n   "KeyQ"', ',\t"KeyT"'];
  for (const [i,key] of a.entries()) {
    const edit = planBindingChange(source,'remove','menu',key);
    assert.equal(edit.keyIndex,i);
    assert.deepEqual(edit.beforeKeys,a);
    assert.deepEqual(edit.keys,a.filter(v=>v!==key));
    assert.deepEqual(edit.sharedWith,i===1?['save_checkpoint']:[]);
    assert.equal(edit.checkpointOverlap,false);
    assert.equal(edit.after,source.replace(changes[i],''));
    assert.deepEqual(inspectProjectInputMap(edit.after).actions[0].keys,edit.keys);
  }
  const added = planBindingChange(source,'add','menu','KeyU');
  assert.equal(added.after,source.replace('"KeyT"','"KeyT",\t"KeyU"'));
  assert.equal(added.keyIndex,4);
  assert.deepEqual(added.keys,[...a,'KeyU']);
  assert.equal(planBindingChange(added.after,'remove','menu','KeyU').after,source);
});

test('binding edits preserve order at all 1–16 key lengths and never leave an empty action', () => {
  for(let n=1;n<=16;n++) {
    const keys=PROJECT_INPUT_MAP_KEYS.slice(0,n), raw=simple(keys);
    for (const key of keys) {
      assert.throws(()=>changedInputKeys(keys,'add',key));
      if (n===1) assert.throws(()=>planBindingChange(raw,'remove','menu',key));
      else assert.equal(planBindingChange(raw,'remove','menu',key).after,simple(keys.filter(k=>k!==key)));
    }
    if(n<16) assert.equal(planBindingChange(raw,'add','menu','Space').after,simple([...keys,'Space']));
    else assert.throws(()=>planBindingChange(raw,'add','menu','Space'));
  }
  const max = source+' '.repeat(PROJECT_INPUT_MAP_FILE_MAX_BYTES-Buffer.byteLength(source));
  assert.equal(Buffer.byteLength(max),32768);
  assert.throws(()=>planBindingChange(max,'add','menu','Enter'));
  assert.ok(planBindingChange(max,'remove','menu','KeyS').after.length<max.length);
  for(const [op,name,key] of [['rename','menu','KeyP'],['remove','menu','KeyN'],['add','other','KeyP'],['add','menu','S']]) {
    assert.throws(()=>planBindingChange(source,op,name,key));
  }
  assert.throws(()=>changedInputKeys(['KeyP','KeyP'],'remove','KeyP'));
  assert.throws(()=>changedInputKeys(new Array(1),'add','KeyP'));
});

test('a remaining competing owner is visible even on removal', () => {
  const extended = source.replace('"actions":[','"actions":[{"name":"extra","keys":["KeyS"]},');
  const edit = planBindingChange(extended,'remove','menu','KeyS');
  assert.equal(edit.checkpointOverlap,true);
  assert.deepEqual(edit.sharedWith,['extra','save_checkpoint']);
  const ordinary = planBindingChange(edit.after,'add','extra','KeyP');
  assert.equal(ordinary.checkpointOverlap,false);
  assert.deepEqual(ordinary.sharedWith,['menu']);
  assert.equal(planBindingChange(ordinary.after,'add','save_checkpoint','KeyP').checkpointOverlap,true);
});

test('a warning can free a matching additional binding but never silently drop a primary or sole key', () => {
  function issue(content,index) {
    const propertyPath='/actions/0/keys/'+index;
    return { code:'build_input_checkpoint_save_shared',propertyPath,sourcePath:'documents/map.json',sourceRevision:'original',
      kind:'plan',severity:'warning',sourceRange:locateJsonSource(parseJsonSource(content),propertyPath) };
  }
  const diagnostic=issue(source,1),expected={ actionName:'menu',key:'KeyS',checkpointAction:'save_checkpoint' };
  assert.deepEqual(suggestBindingRemoval(diagnostic,source),expected);
  for(const keys of [['KeyS'],['KeyS','KeyP']]) {
    const primary = source.replace(/\["KeyP"[\s\S]*?"KeyT"\]/,JSON.stringify(keys));
    assert.equal(suggestBindingRemoval(issue(primary,0),primary),null);
  }
  for(const patch of [{ code:'build_input_checkpoint_continue_shared' },{ sourceRange:null },{ kind:'run' },
    { severity:'error' },{ sourceRange:{...diagnostic.sourceRange,end:0} },issue(source,0)]) {
    assert.equal(suggestBindingRemoval({...diagnostic,...patch},source),null);
  }
  const row={document:{path:'id',sourcePath:diagnostic.sourcePath},editPath:'id',editing:true,canEdit:true,mode:'source',
    source:diagnostic.sourcePath,content:source,baseline:{content:source,version:diagnostic.sourceRevision}};
  const editor=createEditorInputMap({ readEditor:()=>row,creationContext:()=>({editable:false}) });
  assert.deepEqual(editor.suggestRemoval(diagnostic),{...expected,path:diagnostic.sourcePath,token:editor.getContext().token});
  assert.equal(editor.suggestMissing(diagnostic),null);
  assert.equal(editor.suggestRemoval({...diagnostic,sourceRevision:'stale'}),null);
  row.dirty=true;
  assert.equal(editor.suggestRemoval(diagnostic),null);
});
