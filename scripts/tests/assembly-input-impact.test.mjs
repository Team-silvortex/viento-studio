import test from 'node:test';
import assert from 'node:assert/strict';
import { captureInputImpactRequest, inputImpactRequest, reviewInputImpact } from '../../engine/assembly-input-impact.mjs';
import { PROJECT_INPUT_MAP_KEYS } from '../../engine/project-input-map.mjs';
import { leselangJson, leselangPage, LESELANG_LIMITS } from '../../engine/leselang-control.mjs';

const id = n => String(n).repeat(8)+'-1111-4111-8111-111111111111';
const sha = n => 'sha256:'+String(n).repeat(64);
const assembly = { worldId:'world:'+'a'.repeat(64), baseRevision:sha(1), id:id(1), version:sha(2) };
const identity = n => ({ id:id(n), version:sha(n), path:'documents/inputs/'+n+'.json' });
const action = (name,...keys) => ({name,keys});
const save = 'save_checkpoint', resume = 'continue_checkpoint';
const ordinary = [action(save,'KeyS'),action(resume,'KeyC')];
const uses = { unexaminedBindings:7, checkpointBindings:1, references:[[save,1],[resume,1]] };
function comparison(a,b,usage=uses) {
  const previous = a ? identity(2) : null, next = b ? identity(3) : null;
  const request = inputImpactRequest(assembly,next?.id ?? null);
  const data = structuredClone({request,previous:a && {...previous,actions:a},next:b && {...next,actions:b},usage});
  return {request,data,read:()=>reviewInputImpact(data,request,{previous,next})};
}

test('secondary keys disable both checkpoint shortcuts and report the owner even if the saved keys did not change',()=>{
  const shared = [...ordinary,action('pause','KeyP','KeyS'),action('jump','KeyS')];
  const forward = comparison(ordinary,shared).read();
  assert.deepEqual(forward.summary,{rowCount:3, changeCount:3, removedCount:0, changedReferences:1,
    unexaminedBindings:7, checkpointBindings:1, checkpoint:'blocked'});
  assert.deepEqual(forward.changes[0],{name:save,before:['KeyS'],after:['KeyS'],previousStatus:'ready',status:'shared',
    references:1,exclusive:true,changed:true,sharedKeys:[{key:'KeyS',action:'pause',additional:1}]});
  const same = comparison(shared,shared).read();
  assert.equal(same.summary.changeCount,0); assert.equal(same.summary.rowCount,1);
  assert.equal(same.changes[0].changed,false); assert.equal(same.changes[0].status,'shared');
  const repaired = comparison(shared,ordinary).read();
  assert.equal(repaired.summary.checkpoint,'ready');
  assert.equal(repaired.summary.removedCount,2);
  const cleared = comparison(shared,null).read();
  assert.equal(cleared.summary.checkpoint,'blocked');
  assert.equal(cleared.summary.changedReferences,2);
  assert.deepEqual(cleared.changes.slice(0,2).map(x=>x.name),[save,resume]);
  const restored = comparison(null,ordinary).read();
  assert.equal(restored.summary.checkpoint,'ready'); assert.equal(restored.summary.changedReferences,2);
  assert.equal(restored.changes[0].previousStatus,'missing');
});

test('checkpoint warnings require proven use and incomplete plans never claim zero references',()=>{
  const shared = [...ordinary,action('pause','KeyS')];
  const unknown = comparison(ordinary,shared,null).read();
  assert.equal(unknown.summary.checkpoint,'unavailable');
  assert.equal(unknown.summary.changedReferences,null); assert.equal(unknown.summary.unexaminedBindings,null);
  assert.equal(unknown.changes[0].references,null);
  const noUse = comparison(ordinary,shared,{...uses,checkpointBindings:0,references:[]}).read();
  assert.equal(noUse.summary.checkpoint,'not-used');
  assert.deepEqual(noUse.changes.map(row=>row.name),['pause']);
  const missing = comparison([action('one','KeyA')],[action('two','KeyB')]).read();
  assert.equal(missing.summary.checkpoint,'blocked');
  assert.deepEqual(missing.changes.map(r=>r.name),[save,resume,'one','two']);
  assert.equal(missing.summary.rowCount,4); assert.equal(missing.summary.removedCount,1);
  assert.equal(missing.summary.changeCount,2);
});

test('review binds both maps and the entire saved assembly request, refusing malformed or partial proof',()=>{
  const sample = () => comparison(ordinary,[...ordinary,action('jump','Space')]);
  const {request} = sample();
  assert.ok(Object.isFrozen(request));
  for (const patch of [{inputMapId:assembly.id},{action:'assembly-save'},{worldId:'abc'},{baseRevision:''},{extra:true},
    {expectedVersion:'sha256:1'},{documentId:1},{inputMapId:undefined}]) {
    assert.throws(()=>captureInputImpactRequest({...request,...patch}));
  }
  let calls=0;
  for (const spoil of [
    r=>{r.request.expectedVersion=sha(8);},r=>{r.request.worldId='world:'+'d'.repeat(64);},r=>{r.next=null;},
    r=>{r.next.path=r.previous.path;},r=>{r.previous.version=sha(7);},r=>{r.previous.id=r.next.id;},
    r=>{r.next.actions[1].keys=['NotAKey'];},r=>{r.next.actions[1].keys=['KeyC','KeyC'];},
    r=>{r.usage.references.push([save,1]);},r=>{r.usage.references.push(['absent',1]);},
    r=>{r.usage.references[0][1]=-1;},r=>{r.usage.references.pop();},r=>{r.usage.checkpointBindings=2;},
    r=>{r.usage.unexaminedBindings=0.5;},r=>{r.usage.checkpointBindings=1_000_001;},
    r=>{r.usage.references[1][1]=0;},r=>{r.usage.references[1].push('extra');},r=>{r.summary={};},
    r=>{r.next.actions[0].other=true;},r=>{Object.defineProperty(r,'usage',{get(){calls++;return null;}});},
  ]) {
    const {data,read}=sample(); spoil(data); assert.throws(read);
  }
  assert.equal(calls,0);
});

test('maximum legal changes and key collisions page losslessly in the Lese scalar budget',()=>{
  const keys = PROJECT_INPUT_MAP_KEYS.slice(0,16);
  const actions = (prefix,count)=>Array.from({length:count},(_,i)=>action((prefix+i).padEnd(64,'x'),...keys));
  const first = actions('from',64);
  const pageAll = rows => {
    const all=[];
    while (all.length<rows.length) {
      const page=leselangPage(rows,BigInt(all.length),leselangJson);
      assert.ok(page.length>0);
      assert.ok(page.reduce((n,row)=>n+Buffer.byteLength(row),0)<=LESELANG_LIMITS.scalarBytes);
      all.push(...page.map(row=>JSON.parse(row)));
    }
    assert.deepEqual(leselangPage(rows,BigInt(all.length),leselangJson),[]);
    assert.deepEqual(all,rows);
  };
  const missing = comparison(first,actions('to',64)).read();
  assert.equal(missing.changes.length,130); pageAll(missing.changes);
  const crowded=comparison(first,[...actions('to',62),action(save,...keys),action(resume,...keys)]).read();
  assert.equal(crowded.changes.length,128);
  for (const row of crowded.changes.slice(0,2)) {
    assert.equal(row.sharedKeys.length,16);
    assert.ok(row.sharedKeys.every(key=>key.additional===62 && key.action==='to0'.padEnd(64,'x')));
  }
  pageAll(crowded.changes);
});
