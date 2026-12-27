import '../adapters/node-studio-core.mjs';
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
import { planInputAction } from '../../engine/input-map-action.mjs';
import { validateInputActionResult, validateInputActionReview } from '../../engine/input-action-review.mjs';
import { LESELANG_INPUT_ACTION_SCOPE as scope, LESELANG_INPUT_ACTION_OPERATIONS as operations,
  LESELANG_INPUT_ACTION_CAPABILITY as add, LESELANG_READ_CAPABILITY as read,
  LESELANG_INPUT_PROPOSE_CAPABILITY as rebind, LESELANG_INPUT_CREATE_CAPABILITY as create } from '../../engine/leselang-control.mjs';

const worker=process.env.VIENTO_LESELANG_TEST_WORKER;
const native={skip:!worker || !path.isAbsolute(worker) ? 'Set VIENTO_LESELANG_TEST_WORKER for input actions' : false};
const fails=code=>error=>error.errorCode===code || error.payload?.diagnostics?.some(d=>d.code===code);
const object_id='c011ec70-2026-4113-8113-000000000101';
const name={ object_id, action_name:'continue_checkpoint' }, edit={ ...name, key:'KeyC' };
const token=p=>({proposalId:p.id});

const setup=(t,options={})=>setupInputVM(t,options,edit,scope);

test('native VM suggests, previews and appends exactly one action with the ordinary form bytes',native,async t=>{
  const f=await setup(t), baseline=await fingerprint(f.root);
  const catalog=await f.service.catalog({scope});
  assert.equal(catalog.available,true);assert.deepEqual(catalog.operations,operations);
  assert.deepEqual(catalog.control.operations.map(x=>x.effect),['read','pure','propose']);
  const hint=await f.inspect('suggest',name);
  assert.deepEqual(hint,{objectId:object_id,sourceRevision:hash(f.before),actionName:name.action_name,key:'KeyC',reason:null});
  const preview=await f.inspect('preview',edit);
  const expected=planInputAction(f.before,edit.action_name,edit.key).after;
  assert.equal(preview.afterSourceRevision,hash(expected));assert.equal(preview.sharedActionCount,0);
  assert.deepEqual(f.grants.at(-1),[read]);
  const {proposals:[p]}=await f.run();
  assert.deepEqual(f.grants.at(-1),[read,add]);
  assert.equal(p.command,'input.action_add');assert.equal(p.sourcePath,fileName);
  assert.equal(p.beforeText,f.before);assert.equal(p.content,expected);
  validateInputActionReview(p,catalog.world);
  const command=f.service.proposalApplyRequest(token(p));
  assert.deepEqual(command,{action:'input-action-add',worldId:f.view.worldId,baseRevision:f.view.revision,objectId:object_id,
    sourceRevision:hash(f.before),afterSourceRevision:hash(expected),actionName:edit.action_name,key:edit.key});
  assert.deepEqual(f.sent,[]);assert.deepEqual(await fingerprint(f.root),baseline);
  const receipt=await f.service.apply(token(p));
  assert.equal(receipt.status,'applied');validateInputActionResult(p,receipt.result);
  assert.deepEqual(f.sent,[command]);assert.deepEqual(f.writes,[fileName]);
  assert.deepEqual(await fingerprint(f.root),{...baseline,[fileName]:hash(expected)});
  assert.equal(await fs.readFile(f.file,'utf8'),expected);
  await assert.rejects(f.service.apply(token(p)),fails('leselang_proposal_missing'));
  assert.equal(f.sent.length,1);
});


test('action suggestions and additions require separate capabilities and vanish when their host is missing',native,async t=>{
  const missing=await setup(t,{omitRead:true});
  const denied=await missing.service.catalog({scope});
  assert.ok(!denied.available && !denied.canPropose);
  assert.ok(denied.control.operations.every(row=>!row.available && row.unavailableReasons.includes('saved_input_map_unavailable')));
  await assert.rejects(missing.run('suggest',name,false),fails('leselang_input_map_unavailable'));
  const inspectOnly=await setup(t,{omitWrite:true});
  const catalog=await inspectOnly.service.catalog({scope});
  assert.ok(catalog.available && !catalog.canPropose);
  assert.deepEqual(catalog.control.operations.map(row=>row.available),[true,true,false]);
  assert.equal((await inspectOnly.inspect('suggest',name)).key,'KeyC');
  await assert.rejects(inspectOnly.run(),fails('leselang_execution_failed'));
  const opts={}, f=await setup(t,opts);
  opts.grant=[read,create,rebind,'studio.property.propose','studio.assembly.input.propose'];
  await assert.rejects(f.run(),fails('leselang_execution_failed'));
  opts.grant=[add];
  await assert.rejects(f.run('suggest',name,false),fails('leselang_execution_failed'));
  delete opts.grant;
  await assert.rejects(f.run('propose_add',edit,false),fails('leselang_execution_failed'));
  for (const source of ['fn main() = studio.world.summary()', 'fn main() = studio.input_map.creation.summary()']) {
    await assert.rejects(f.service.run({...f.request(),arguments:{},source}),fails('leselang_execution_failed'));
  }
  const [p]=(await f.run()).proposals;
  opts.allowed=false;
  await assert.rejects(f.service.apply(token(p)),fails('leselang_proposal_forbidden'));
  assert.deepEqual(f.sent,[]);assert.equal(await fs.readFile(f.file,'utf8'),f.before);
});

test('native action planning distinguishes duplicates, an occupied checkpoint key and an invalid map',native,async t=>{
  const opts={}, f=await setup(t,opts);
  const existing=await f.inspect('suggest',{...name,action_name:'save_checkpoint'});
  assert.equal(existing.reason,'already_present');assert.equal(existing.key,null);
  const clash=await f.inspect('preview',{...edit,key:'KeyS'});
  assert.equal(clash.checkpointOverlap,true);assert.deepEqual(clash.sharedWith,['save_checkpoint']);
  for (const patch of [{action_name:'pause'},{action_name:'ui_up'},{action_name:'not valid'},{key:'Z'},{key:''}]) {
    await assert.rejects(f.run('propose_add',{...edit,...patch}),fails('leselang_input_action_invalid'));
  }
  await assert.rejects(f.run('preview',{...edit,object_id:'c011ec70-2026-4113-8113-000000000100'}),fails('leselang_input_map_invalid'));
  opts.inspect=info=>({...info,content:info.content+' '});
  await assert.rejects(f.run(),fails('leselang_world_changed'));
  assert.deepEqual(f.sent,[]);assert.equal(await fs.readFile(f.file,'utf8'),f.before);
});

test('a changed source or expired grant blocks dispatch and cancelled reads leave the service usable',native,async t=>{
  let now=10;
  const opts={now:()=>now}, f=await setup(t,opts);
  const abort=new AbortController();
  opts.inspect=row=>{abort.abort();return row;};
  await assert.rejects(f.service.run(f.request(),{signal:abort.signal}),fails('leselang_cancelled'));
  delete opts.inspect;
  const [expired]=(await f.run()).proposals;now=expired.expiresAt;
  await assert.rejects(f.service.apply(token(expired)),fails('leselang_proposal_expired'));
  const [p]=(await f.run()).proposals;
  await fs.appendFile(f.file,' ');
  await assert.rejects(f.service.apply(token(p)),fails('leselang_world_changed'));
  await assert.rejects(f.service.apply(token(p)),fails('leselang_proposal_missing'));
  assert.equal(await fs.readFile(f.file,'utf8'),f.before+' ');
  assert.deepEqual(f.sent,[]);assert.deepEqual(f.writes,[]);
});

test('the document lock rechecks the World, effective authority, cancellation and source before a single publication',native,async t=>{
  for (const phase of ['other','source','cancel','deny','expire']) {
    const controller=new AbortController();let now=10;
    const opts={now:()=>now}, f=await setup(t,opts);
    const [p]=(await f.run()).proposals;
    const other=path.join(f.root,'documents/projects/game.json');
    const initial=await fs.readFile(other,'utf8');
    opts.beforePublish=async file=>{
      if (phase==='source') await fs.appendFile(file,' ');
      if (phase==='other') await fs.appendFile(other,' ');
      if (phase==='cancel') controller.abort();
      if (phase==='deny') opts.allowed=false;
      if (phase==='expire') now=p.expiresAt;
    };
    await assert.rejects(f.service.apply(token(p),{signal:controller.signal}),fails('leselang_apply_unknown'));
    await assert.rejects(f.service.apply(token(p)),fails('leselang_proposal_missing'));
    assert.equal(f.sent.length,1);assert.deepEqual(f.writes,[]);
    assert.equal(await fs.readFile(f.file,'utf8'),f.before+(phase==='source'?' ':''));
    assert.equal(await fs.readFile(other,'utf8'),initial+(phase==='other'?' ':''));
  }
});

test('a saved but lost, cancelled or inconsistent reply is unconfirmed and cannot replay',native,async t=>{
  for (const mode of ['lost','cancel','path','content','version','identity','revision']) {
    const controller=new AbortController(),opts={};
    const f=await setup(t,opts), [p]=(await f.run()).proposals;
    opts.receipt=value=>{
      if (mode==='lost') throw Error('connection lost');
      if (mode==='cancel') controller.abort();
      if (mode==='path') value.sourcePath='documents/wrong.json';
      if (mode==='content') value.content+=' ';
      if (mode==='version') value.sourceRevision=hash('other');
      if (mode==='identity') value.worldId='another';
      if (mode==='revision') value.revision=value.baseRevision;
      return value;
    };
    await assert.rejects(f.service.apply(token(p),{signal:controller.signal}),fails('leselang_apply_unknown'));
    await assert.rejects(f.service.apply(token(p)),fails('leselang_proposal_missing'));
    assert.equal(f.sent.length,1);assert.deepEqual(f.writes,[fileName]);assert.equal(await fs.readFile(f.file,'utf8'),p.content);
  }
});

test('CLI emits an intent-only request with no path, force, content or World command and never applies it',native,async t=>{
  const f=await setup(t), request=f.request(), program=path.join(f.root,'add.lese');
  await fs.writeFile(program,request.source);
  const before=await fingerprint(f.root);
  const run=(...args)=>promisify(execFile)(process.execPath,[
    fileURLToPath(new URL('../leselang.mjs',import.meta.url)),'--root',f.root,'--scope',scope,'--source',program,
    ...Object.entries(edit).flatMap(([k,v])=>['--arg',k+'='+v]),...args,
  ],{env:{...process.env,VIENTO_LESELANG_WORKER:worker}});
  await assert.rejects(run());
  await assert.rejects(run('--allow-proposals','--expected-revision',hash('older')),/leselang_world_changed/);
  const report=JSON.parse((await run('--allow-proposals','--expected-revision',f.view.revision)).stdout);
  const [p]=report.proposals, cmd=p.applyRequest;
  assert.equal(p.publisher,'input-action');assert.equal(cmd.action,'input-action-add');
  assert.deepEqual(Object.keys(cmd).sort(),['action','actionName','afterSourceRevision','baseRevision','key','objectId','sourceRevision','worldId']);
  for(const patch of [{content:'any'},{path:fileName},{force:true},{key:'KeyP'},{actionName:'other'},{sourceRevision:hash('invalid')},
    {afterSourceRevision:hash('changed')},{action:'other'},{worldId:'world:'+'f'.repeat(64)}]) {
    await assert.rejects(f.publish({...cmd,...patch}));
  }
  assert.deepEqual(await fingerprint(f.root),before);
  assert.equal((await f.publish(cmd)).content,p.content);
  await assert.rejects(f.publish(cmd));
  assert.deepEqual(f.writes,[fileName]);
});
