import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { setupInputVM, fileName } from './helpers/input-edit-vm.mjs';
import { transactionHash as hash } from '../lib/world-transaction-state.mjs';
import { fingerprint } from './helpers/world-behavior-create-fixture.mjs';
import { planBindingChange } from '../../engine/input-map-bindings.mjs';
import { captureInputActionRequest, captureInputBindingRequest, validateInputBindingReview,
  validateInputBindingResult } from '../../engine/input-action-review.mjs';
import { LESELANG_INPUT_BINDING_SCOPE as scope, LESELANG_INPUT_BINDING_OPERATIONS as operations,
  LESELANG_INPUT_BINDING_CAPABILITY as keys, LESELANG_READ_CAPABILITY as read, LESELANG_INPUT_ACTION_CAPABILITY as action,
  LESELANG_INPUT_PROPOSE_CAPABILITY as rebind, LESELANG_INPUT_CREATE_CAPABILITY as create } from '../../engine/leselang-control.mjs';

const worker=process.env.VIENTO_LESELANG_TEST_WORKER;
const native={skip:!worker || !path.isAbsolute(worker) ? 'Set VIENTO_LESELANG_TEST_WORKER for input binding changes' : false};
const fails=code=>error=>error.errorCode===code || error.payload?.diagnostics?.some(d=>d.code===code);
const object_id='c011ec70-2026-4113-8113-000000000101',name={object_id,action_name:'pause'};
const edit={...name,key:'KeyT'},remove={...name,key:'KeyS'};
const before='\uFEFF{"actions":[\r\n  {"keys":["KeyP",  "Key\\u0053"], "name":"pa\\u0075se"},'
  + '\r\n  {"name":"save_checkpoint","keys":["KeyS"]}, {"name":"continue_checkpoint","keys":["KeyC"]} ],'
  + '\r\n  "format":"viento-input-map", "schemaVersion":1\r\n}\r\n';
const token=p=>({proposalId:p.id});
const setup=(t,options={})=>{
  options.source??=before;
  return setupInputVM(t,options,edit,scope);
};

for (const [op,args,expected] of [
  ['add',edit,before.replace('"Key\\u0053"','"Key\\u0053",  "KeyT"')],
  ['remove',remove,before.replace(',  "Key\\u0053"','')],
]) test('native VM inspects, previews and confirms one binding '+op+' without reformatting the source',native,async t=>{
  const f=await setup(t),baseline=await fingerprint(f.root);
  const catalog=await f.service.catalog({scope});
  assert.equal(catalog.available,true);assert.deepEqual(catalog.operations,operations);
  assert.deepEqual(catalog.control.operations.map(x=>x.effect),['read','pure','pure','propose','propose']);
  assert.deepEqual(catalog.control.operations.slice(3).map(x=>x.command),['input.key_add','input.key_remove']);
  const details=await f.inspect('inspect',name);
  assert.deepEqual(details.keys,['KeyP','KeyS']);assert.equal(details.canRemove,true);
  assert.equal(details.remainingKeySlots,14);assert.equal(details.index,0);
  assert.equal(details.sourceRevision,hash(before));assert.equal(details.baseRevision,f.view.revision);
  const preview=await f.inspect('preview_'+op,args);
  const plan=planBindingChange(before,op,name.action_name,args.key);
  assert.equal(plan.after,expected);assert.equal(preview.afterSourceRevision,hash(expected));
  assert.deepEqual(preview.beforeKeys,plan.beforeKeys);assert.deepEqual(preview.keys,plan.keys);
  assert.equal(preview.keyIndex,plan.keyIndex);assert.deepEqual(preview.sharedWith,plan.sharedWith);
  assert.equal(preview.checkpointOverlap,false);assert.deepEqual(f.grants.at(-1),[read]);
  const {proposals:[p]}=await f.run('propose_'+op,args);
  assert.deepEqual(f.grants.at(-1),[read,keys]);
  assert.equal(p.command,'input.key_'+op);assert.equal(p.sourcePath,fileName);
  assert.equal(p.beforeText,before);assert.equal(p.content,expected);
  validateInputBindingReview(p,catalog.world);
  for(const change of [{beforeKeys:[]},{keys:[]},{keyIndex:9},{operation:'rename'},{checkpointOverlap:true}]) {
    assert.throws(()=>validateInputBindingReview({...p,inputKeyChange:{...p.inputKeyChange,...change}},catalog.world));
  }
  const command=f.service.proposalApplyRequest(token(p));
  assert.deepEqual(command,{action:'input-key-'+op,worldId:f.view.worldId,baseRevision:f.view.revision,objectId:object_id,
    sourceRevision:hash(before),afterSourceRevision:hash(expected),actionName:name.action_name,key:args.key});
  assert.throws(()=>captureInputActionRequest(command));
  assert.throws(()=>captureInputBindingRequest({...command,action:'input-action-add'}));
  assert.deepEqual(f.sent,[]);assert.deepEqual(await fingerprint(f.root),baseline);
  const receipt=await f.service.apply(token(p));
  assert.equal(receipt.status,'applied');validateInputBindingResult(p,receipt.result);
  assert.equal(receipt.result.changes[0].kind,p.command);
  assert.deepEqual(f.sent,[command]);assert.deepEqual(f.writes,[fileName]);
  assert.deepEqual(await fingerprint(f.root),{...baseline,[fileName]:hash(expected)});
  assert.equal(await fs.readFile(f.file,'utf8'),expected);
  await assert.rejects(f.service.apply(token(p)),fails('leselang_proposal_missing'));
  assert.equal(f.sent.length,1);
});


test('a binding grant is separate from a rebind or creation grant and is checked again at application',native,async t=>{
  const noRead=await setup(t,{omitRead:true}),noWrite=await setup(t,{omitWrite:true});
  assert.equal((await noRead.service.catalog({scope})).available,false);
  await assert.rejects(noRead.run('inspect',name),fails('leselang_input_map_unavailable'));
  const catalog=await noWrite.service.catalog({scope});
  assert.ok(catalog.available && !catalog.canPropose);
  assert.deepEqual(catalog.control.operations.map(r=>r.available),[true,true,true,false,false]);
  assert.deepEqual((await noWrite.inspect('inspect',name)).keys,['KeyP','KeyS']);
  await assert.rejects(noWrite.run(),fails('leselang_execution_failed'));
  const options={},f=await setup(t,options);
  options.grant=[read,action,rebind,create,'studio.property.propose','studio.assembly.input.propose'];
  for(const [op,args] of [['propose_add',edit],['propose_remove',remove]]) {
    await assert.rejects(f.run(op,args),fails('leselang_execution_failed'));
  }
  options.grant=[keys];
  await assert.rejects(f.run('inspect',name),fails('leselang_execution_failed'));
  delete options.grant;
  await assert.rejects(f.run('propose_remove',remove,false),fails('leselang_execution_failed'));
  const req=f.request();
  await assert.rejects(f.service.run({...req,source:req.source.replace('.binding.','.action.')}),fails('leselang_execution_failed'));
  const [p]=(await f.run('propose_remove',remove)).proposals;
  options.allowed=false;
  await assert.rejects(f.service.apply(token(p)),fails('leselang_proposal_forbidden'));
  assert.deepEqual(f.sent,[]);assert.equal(await fs.readFile(f.file,'utf8'),before);
});

test('an occupied secondary key is disclosed and one remaining key cannot be removed',native,async t=>{
  const f=await setup(t);
  const checkpoint={...name,action_name:'continue_checkpoint'};
  const info=await f.inspect('inspect',checkpoint);
  assert.equal(info.canRemove,false);
  const conflict=await f.inspect('preview_add',{...checkpoint,key:'KeyP'});
  assert.deepEqual(conflict.sharedWith,['pause']);assert.ok(conflict.checkpointOverlap);
  for(const [op,args] of [['inspect',{...name,action_name:'missing'}],['preview_add',remove],
    ['preview_remove',{...checkpoint,key:'KeyC'}],['propose_remove',edit],['propose_add',remove],
    ['propose_add',{...name,key:'x'}],['propose_remove',{...checkpoint,key:'KeyC'}]]) {
    await assert.rejects(f.run(op,args),fails('leselang_input_binding_invalid'));
  }
  assert.deepEqual(f.sent,[]);assert.equal(await fs.readFile(f.file,'utf8'),before);
});

test('a cancelled read, an expired proposal or a later edit invalidates approval before dispatch',native,async t=>{
  let now=10;
  const options={now:()=>now},f=await setup(t,options);
  const controller=new AbortController();
  options.inspect=row=>{controller.abort();return row;};
  await assert.rejects(f.service.run(f.request('propose_remove',remove),{signal:controller.signal}),fails('leselang_cancelled'));
  delete options.inspect;
  const [expired]=(await f.run()).proposals;now=expired.expiresAt;
  await assert.rejects(f.service.apply(token(expired)),fails('leselang_proposal_expired'));
  const [p]=(await f.run('propose_remove',remove)).proposals;
  const newer=before.replace('KeyP','KeyQ');
  await fs.writeFile(f.file,newer);
  await assert.rejects(f.service.apply(token(p)),fails('leselang_world_changed'));
  await assert.rejects(f.service.apply(token(p)),fails('leselang_proposal_missing'));
  assert.equal(await fs.readFile(f.file,'utf8'),newer);
  assert.deepEqual(f.sent,[]);assert.deepEqual(f.writes,[]);
});

test('a second writer, withdrawn authority and cancellation are checked again under the lock',native,async t=>{
  for(const mode of ['layout','assembly','cancel','withdraw']) {
    const controller=new AbortController(),options={},f=await setup(t,options);
    const [p]=(await f.run('propose_remove',remove)).proposals;
    const other=path.join(f.root,'documents/projects/game.json'),original=await fs.readFile(other,'utf8');
    options.beforePublish=async file=>{
      if(mode==='layout')await fs.appendFile(file,' ');
      if(mode==='assembly')await fs.appendFile(other,' ');
      if(mode==='cancel')controller.abort();
      if(mode==='withdraw')options.allowed=false;
    };
    await assert.rejects(f.service.apply(token(p),{signal:controller.signal}),fails('leselang_apply_unknown'));
    await assert.rejects(f.service.apply(token(p)),fails('leselang_proposal_missing'));
    assert.equal(f.sent.length,1);assert.deepEqual(f.writes,[]);
    assert.equal(await fs.readFile(f.file,'utf8'),before+(mode==='layout'?' ':''));
    assert.equal(await fs.readFile(other,'utf8'),original+(mode==='assembly'?' ':''));
  }
});

test('a lost or inconsistent reply after saving a binding consumes the approval without retry',native,async t=>{
  for(const mode of ['lost','cancel','wrong-body','wrong-revision']) {
    const controller=new AbortController(),options={},f=await setup(t,options);
    const [p]=(await f.run()).proposals;
    options.receipt=value=>{
      if(mode==='lost')throw Error('lost response');
      if(mode==='cancel')controller.abort();
      if(mode==='wrong-body')value.content=before;
      if(mode==='wrong-revision')value.sourceRevision=hash(before);
      return value;
    };
    await assert.rejects(f.service.apply(token(p),{signal:controller.signal}),fails('leselang_apply_unknown'));
    await assert.rejects(f.service.apply(token(p)),fails('leselang_proposal_missing'));
    assert.equal(f.sent.length,1);assert.deepEqual(f.writes,[fileName]);
    assert.equal(await fs.readFile(f.file,'utf8'),p.content);
  }
});

test('the CLI gives a binding-specific intent to the host and cannot supply raw source or write directly',native,async t=>{
  const f=await setup(t),program=path.join(f.root,'key.lese');
  await fs.writeFile(program,f.request('propose_remove',remove).source);
  const baseline=await fingerprint(f.root);
  const run=(...args)=>promisify(execFile)(process.execPath,[
    fileURLToPath(new URL('../leselang.mjs',import.meta.url)),'--root',f.root,'--scope',scope,'--source',program,
    ...Object.entries(remove).flatMap(([k,v])=>['--arg',k+'='+v]),...args,
  ],{env:{...process.env,VIENTO_LESELANG_WORKER:worker}});
  await assert.rejects(run());
  await assert.rejects(run('--allow-proposals','--expected-revision',hash('previous')),/leselang_world_changed/);
  const report=JSON.parse((await run('--allow-proposals','--expected-revision',f.view.revision)).stdout);
  const [p]=report.proposals,cmd=p.applyRequest;
  assert.equal(p.publisher,'input-binding');assert.equal(cmd.action,'input-key-remove');
  assert.deepEqual(Object.keys(cmd).sort(),['action','actionName','afterSourceRevision','baseRevision','key','objectId','sourceRevision','worldId']);
  for(const patch of [{content:'any'},{path:fileName},{force:true},{key:'KeyP'},{actionName:'other'},
    {sourceRevision:hash('invalid')},{afterSourceRevision:hash('changed')},{action:'input-action-add'},{action:'input-key-add'}]) {
    await assert.rejects(f.publish({...cmd,...patch}));
  }
  assert.deepEqual(f.writes,[]);assert.deepEqual(await fingerprint(f.root),baseline);
});
