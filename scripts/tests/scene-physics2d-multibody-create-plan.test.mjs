import '../adapters/node-studio-core.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createScenePhysics2DCreationDraft, createScenePhysics2DCreationBodiesDraft } from '../../engine/scene-physics2d-create-plan.mjs';
import { inspectScenePhysics2D } from '../../engine/scene-physics2d-core.mjs';
const id = n => `${n.toString(16).padStart(8,'0')}-1111-4111-8111-111111111111`;
const body = (n = 1, kind = 'character') => ({ bodyId:id(1000+n), instanceId:id(2000+n), kind,
  shape:{kind:'box',size:[32,40]}, offset:[0,-8], layer:1, mask:1 });
const input = () => ({ sceneObjectId:id(1), bodies:[body(), {...body(2,'sensor'),shape:{kind:'circle',radius:24},layer:2}] });
function rejected(raw) { const value=createScenePhysics2DCreationBodiesDraft(raw);
  assert.equal(value.ok,false);assert.equal(value.content,null);assert.equal(value.diagnostics[0].code,'build_physics_invalid');assert.ok(Object.isFrozen(value.diagnostics[0])); }

test('one aggregate preview preserves two complete allocated bodies and delegates schema admission to Rust', () => {
  const raw=input(),before=structuredClone(raw),result=createScenePhysics2DCreationBodiesDraft(raw);
  assert.equal(result.ok,true);assert.ok(Object.isFrozen(result));assert.deepEqual(raw,before);
  const document=inspectScenePhysics2D(JSON.parse(result.content)).document;
  assert.equal(document.sceneObjectId,raw.sceneObjectId);assert.equal(document.schemaVersion,1);
  assert.deepEqual(document.bodies,raw.bodies.map(({bodyId,...rest})=>({id:bodyId,...rest})));
  raw.bodies[1].shape.radius=99;assert.equal(JSON.parse(result.content).bodies[1].shape.radius,24);
});

test('single body convenience produces exactly the aggregate source and keeps explicit stop at schema 1', () => {
  for(const collisionResponse of [undefined,'stop','slide']){
    const row={...body(),...(collisionResponse?{collisionResponse}:{})};
    const single=createScenePhysics2DCreationDraft({sceneObjectId:id(1),...row});
    const plural=createScenePhysics2DCreationBodiesDraft({sceneObjectId:id(1),bodies:[row]});
    assert.deepEqual(single,plural);assert.equal(single.ok,true);assert.equal(JSON.parse(single.content).schemaVersion,collisionResponse==='slide'?2:1);
  }
});

test('one sliding character selects schema 2 for the complete mixed body declaration', () => {
  const raw=input();raw.bodies[0].collisionResponse='slide';const result=createScenePhysics2DCreationBodiesDraft(raw);
  assert.equal(result.ok,true);const document=JSON.parse(result.content);assert.equal(document.schemaVersion,2);
  assert.equal(document.bodies[0].collisionResponse,'slide');assert.equal(Object.hasOwn(document.bodies[1],'collisionResponse'),false);
});

test('aggregate admits the native 128 body bound and rejects empty or oversized collections', () => {
  const raw={sceneObjectId:id(1),bodies:Array.from({length:128},(_,n)=>body(n))};
  const result=createScenePhysics2DCreationBodiesDraft(raw);assert.equal(result.ok,true);assert.equal(JSON.parse(result.content).bodies.length,128);
  rejected({...raw,bodies:[]});rejected({...raw,bodies:[...raw.bodies,body(128)]});
});

test('duplicate body or target identities and invalid inactive rows invalidate the whole draft', () => {
  for(const edit of [r=>{r.bodies[1].bodyId=r.bodies[0].bodyId;},r=>{r.bodies[1].instanceId=r.bodies[0].instanceId;},
    r=>{r.bodies[1].mask=-1;},r=>{r.bodies[1].shape.radius=0;},r=>{r.bodies[1].offset[0]=Infinity;},
    r=>{r.bodies[1].collisionResponse='stop';},r=>{r.bodies[0].collisionResponse='other';},r=>{r.sceneObjectId='invalid';},
    r=>{r.bodies[0].kind='dynamic';},r=>{r.bodies[1].bodyId='invalid';}]){const raw=input();edit(raw);rejected(raw);}
});

test('aggregate capture rejects sparse decorated inherited and accessor arrays without invoking them', () => {
  let calls=0;const cases=[];
  const getter=input();Object.defineProperty(getter.bodies,'1',{enumerable:true,get(){calls++;return body(2);}});cases.push(getter);
  const top=input();Object.defineProperty(top,'bodies',{enumerable:true,get(){calls++;return [];}});cases.push(top);
  const row=input();Object.defineProperty(row.bodies[1],'kind',{enumerable:true,get(){calls++;return 'sensor';}});cases.push(row);
  const shape=input();Object.defineProperty(shape.bodies[1].shape,'radius',{enumerable:true,get(){calls++;return 24;}});cases.push(shape);
  const sparse=input();delete sparse.bodies[0];cases.push(sparse);
  cases.push({...input(),bodies:Object.assign(input().bodies,{extra:true})});
  const inherited=input();Object.setPrototypeOf(inherited.bodies,Object.create(Array.prototype));cases.push(inherited);
  const named=input();Object.defineProperty(named.bodies,'extra',{value:1});cases.push(named);
  const serialized=input();serialized.bodies[1].toJSON=()=>{calls++;return body(2);};cases.push(serialized);
  for(const raw of cases)rejected(raw);assert.equal(calls,0);
});

test('aggregate rejects extra fields and global serializers before serialization', () => {
  rejected({...input(),schemaVersion:1});const raw=input();raw.bodies[0].extra=true;rejected(raw);
  let calls=0;Object.defineProperty(Array.prototype,'toJSON',{configurable:true,value(){calls++;return [];}});
  try{rejected(input());assert.equal(calls,0);}finally{delete Array.prototype.toJSON;}
});
