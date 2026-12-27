import '../adapters/node-studio-core.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import { createWorldCommandService } from '../adapters/node-world-commands.mjs';
import { createStudioWorldReadServices } from '../lib/studio-world-read-services.mjs';
import { createLeselangService } from '../lib/leselang-service.mjs';
import { createNodeLeselangRuntime } from '../lib/leselang-runtime.mjs';
import { createNodeOperationHost } from '../vendor/leselang/node/index.js';
import { fingerprint } from './helpers/world-behavior-create-fixture.mjs';
import { inspectProjectInputMap } from '../../engine/project-input-map.mjs';
import { reviewInputMap } from '../../engine/editor-input-map.mjs';
import { validateInputKeyResult, validateInputKeyReview } from '../../engine/input-map-review.mjs';
import { LESELANG_OPERATIONS, LESELANG_INPUT_SCOPE as scope, LESELANG_INPUT_OPERATIONS as operations,
  LESELANG_INPUT_PROPOSE_CAPABILITY as proposeGrant, LESELANG_READ_CAPABILITY as readGrant,
  captureLeselangCatalog, captureLeselangRun } from '../../engine/leselang-control.mjs';

const worker = process.env.VIENTO_LESELANG_TEST_WORKER;
const native = { skip: typeof worker !== 'string' || !path.isAbsolute(worker)
  ? 'Set VIENTO_LESELANG_TEST_WORKER for native keyboard mapping checks.' : false };
const revision = value => 'sha256:' + createHash('sha256').update(value).digest('hex');
const diagnostic = code => e => e.errorCode === code || e.payload?.diagnostics?.some(d => d.code === code);
const location = 'documents/inputs/keyboard.json';
const source = '\uFEFF{\r\n  "format":"viento-input-map", "schemaVersion":1e0,\r\n' +
  '  "act\\u0069ons": [ {"keys": ["Space", "\\u004beyR"], "name":"restart_game"},\r\n' +
  '    {"name":"other","keys":["KeyT"]} ]\r\n}\r\n';
const expected = source.replace('"\\u004beyR"', '"KeyT"');
const replacement = { action_name: 'restart_game', old_key: 'KeyR', new_key: 'KeyT' };
const propose = 'propose_rebind';
const token = entry => ({ proposalId: entry.id });

async function setup(t, opts = {}) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-input-rebind-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  await fs.cp(new URL('../../examples/topdown-collect/', import.meta.url), root, { recursive: true });
  const file = path.join(root, location);
  await fs.writeFile(file, opts.source ?? source);
  const { queryWorld, inspectInputMap } = createStudioWorldReadServices(root);
  const execute = createWorldCommandService(root);
  const observed = await queryWorld({command:'world.inspect'});
  const object = observed.objects.find(o => o.documentRefs[0]?.sourcePath === location);
  const view = { id: observed.worldId, revision: observed.revision };
  const grants = [], commands = [], saved = [];
  let snapshots = 0;
  const service = createLeselangService({
    async queryWorld(request) {
      await opts.onRead?.(++snapshots, file);
      const result = await queryWorld(request);
      return opts.view ? opts.view(structuredClone(result),object.id) : result;
    },
    inspectInputMap: opts.missing ? undefined : async id => {
      saved.push(id);
      const result = await inspectInputMap(id);
      return opts.inspect ? opts.inspect(result,file) : result;
    },
    async executeWorldCommand(command) {
      commands.push(structuredClone(command));
      const result = await execute(command);
      return opts.command ? opts.command(command, result, file) : result;
    },
    canPropose: () => opts.allowed !== false,
    runtime: createNodeLeselangRuntime({ resolveTool: async () => ({ available: true, executable: worker, protocolVersion: 4 }),
      createHost: options => createNodeOperationHost({ ...options, grants: () => {
        const list = opts.grant ?? options.grants(); grants.push(list); return list;
      } }) }),
  });
  t.after(() => service.dispose());
  const request = (operation = propose, extra = replacement, allowProposals = operation === propose) => {
    const args = { object_id: object.id, ...extra };
    const keys = Object.keys(args), call = keys.map(k => k + ': ' + k);
    if (operation.endsWith('.page')) call.push('offset: 0');
    const program = 'fn main(' + keys.map(k => k + ': string').join(', ') + ') = studio.input_map.' + operation + '(' + call.join(', ') + ')';
    return { scope, expectedWorldId: view.id, expectedRevision: view.revision, source: program, arguments: args, allowProposals };
  };
  const run = (...args) => service.run(request(...args));
  async function read(...args) {
    const result = await run(...args);
    assert.equal(result.status,'verified');assert.equal(result.scope,scope);assert.deepEqual(result.proposals,[]);
    return result.report.result.value;
  }
  return { root, file, service, request, run, read, commands, grants, saved, view, object, queryWorld, execute };
}

test('input-map is an isolated catalog, explicit grant and five typed operations', async t => {
  assert.equal(LESELANG_OPERATIONS.length,32);
  assert.deepEqual(operations.map(o => o.capability), [readGrant,readGrant,readGrant,readGrant,proposeGrant]);
  assert.deepEqual(captureLeselangCatalog({scope}), {scope});
  assert.throws(() => captureLeselangCatalog({scope, path:'source'}));
  const f = await setup(t, {missing:true});
  const cat = await f.service.catalog({scope});
  assert.equal(cat.canPropose,false);assert.equal(cat.available,false);
  assert.ok(cat.control.operations.every(o=>o.unavailableReasons.includes('saved_input_map_unavailable')));
  assert.equal(captureLeselangRun(f.request()).allowProposals,true);
  assert.throws(() => captureLeselangRun({...f.request(),allowProposals:1}));
  assert.throws(() => captureLeselangRun({...f.request(),propertyPath:'other'}));
});

test('real VM discovers keys and shared actions, reviews the same exact key as Studio and applies it once', native, async t => {
  const f = await setup(t), before = await fingerprint(f.root);
  const catalog = await f.service.catalog({scope});
  assert.equal(catalog.canPropose,true);
  assert.deepEqual(catalog.control.operations.map(o=>o.effect),['read','read','read','pure','propose']);
  assert.equal(catalog.control.operations.at(-1).command,'property.set');
  assert.deepEqual(await f.read('actions.page',{}),['restart_game','other']);
  assert.deepEqual(await f.read('keys',{action_name:'restart_game'}),['Space','KeyR']);
  assert.deepEqual(await f.read('uses.page',{key:'KeyT'}),['other']);
  const preview = JSON.parse(await f.read('preview_rebind'));
  assert.deepEqual(preview.sharedWith,['other']);assert.equal(preview.sharedActionCount,1);assert.equal(preview.mapped,true);
  assert.equal(preview.sourceRange.propertyPath,'/actions/0/keys/1');
  assert.equal(preview.afterSourceRevision,revision(expected));
  const rows = structuredClone(inspectProjectInputMap(source).actions);rows[0].keys[1]='KeyT';
  assert.equal(reviewInputMap({mode:'edit',content:source},{actions:rows}).after, expected);
  assert.ok(f.grants.every(g=>g.length===1 && g[0]===readGrant));assert.deepEqual(f.commands,[]);
  const run = await f.run(), [p] = run.proposals;
  assert.equal(run.proposals.length,1);assert.equal(run.report.result.value,p.id);
  assert.deepEqual(f.grants.at(-1),[readGrant,proposeGrant]);
  assert.equal(p.command,'property.set');assert.equal(p.inputBinding.actionName,'restart_game');
  assert.deepEqual(p.inputBinding.sharedWith,['other']);assert.deepEqual(p.inputBinding.sourceRange,preview.sourceRange);
  assert.equal(p.beforeValue,'KeyR');assert.equal(p.afterValue,'KeyT');assert.equal(p.sourceRevision,revision(source));
  assert.equal(f.commands.length,1);assert.equal(f.commands[0].mode,'preview');
  validateInputKeyReview(p,f.view);
  assert.deepEqual(await fingerprint(f.root),before);
  await assert.rejects(f.service.apply({...token(p),new_key:'KeyU'}),diagnostic('leselang_request_invalid'));
  const reply = await f.service.apply(token(p));
  assert.equal(reply.status,'applied');validateInputKeyResult(p,reply.result,'applied');
  assert.equal(await fs.readFile(f.file,'utf8'),expected);
  assert.equal((await f.queryWorld({command:'world.inspect'})).revision,p.inputBinding.revision);
  const after = await fingerprint(f.root);
  assert.deepEqual(Object.keys(after).sort(),Object.keys(before).sort());
  assert.deepEqual(Object.keys(after).filter(k=>before[k]!==after[k]),[location]);
  await assert.rejects(f.service.apply(token(p)),diagnostic('leselang_proposal_missing'));
  assert.equal(f.commands.length,2);assert.equal(f.commands[1].mode,'apply');
});

test('real VM denies missing read access, missing proposal opt-in, wrong scope and withdrawn authority',native,async t=>{
  for(const opts of [{grant:[]},{allowed:false},{}]){
    const f=await setup(t,opts),before=await fingerprint(f.root);
    if(opts.grant) await assert.rejects(f.run('keys',{action_name:'restart_game'}),diagnostic('leselang_execution_failed'));
    else await assert.rejects(f.run(propose,replacement,opts.allowed===false),diagnostic('leselang_execution_failed'));
    assert.deepEqual(f.saved,[]);assert.deepEqual(f.commands,[]);assert.deepEqual(await fingerprint(f.root),before);
  }
  const opts={},f=await setup(t,opts);
  await assert.rejects(f.service.run({...f.request(),source:'fn main() = studio.world.summary()',arguments:{}}),diagnostic('leselang_execution_failed'));
  const [p]=(await f.run()).proposals;opts.allowed=false;
  await assert.rejects(f.service.apply(token(p)),diagnostic('leselang_proposal_forbidden'));
  assert.equal(f.commands.length,1);assert.equal(await fs.readFile(f.file,'utf8'),source);
});

test('invalid action names, missing or repeated keys, unrelated objects and ambiguous sources yield no proposal',native,async t=>{
  const f=await setup(t);
  for(const delta of [{old_key:'KeyS'},{new_key:'Space'},{new_key:'KeyR'},{new_key:'Escape'},{action_name:'other'}]){
    await assert.rejects(f.run(propose,{...replacement,...delta}),diagnostic('leselang_input_binding_invalid'));
  }
  const scene=(await f.queryWorld({command:'world.inspect'})).objects.find(o=>o.documentRefs[0]?.sourcePath.includes('/scenes/'));
  await assert.rejects(f.run(propose,{...replacement,object_id:scene.id}),diagnostic('leselang_input_map_invalid'));
  const duplicate=await setup(t,{source:source.replace('"format"', '"format":0,"format"')});
  await assert.rejects(duplicate.run(),diagnostic('leselang_input_map_invalid'));
  const missing=await setup(t,{view:(view,id)=>{view.objects.find(o=>o.id===id).propertyBindings=[];return view;}});
  assert.equal(JSON.parse(await missing.read('preview_rebind')).mapped,false);
  await assert.rejects(missing.run(),diagnostic('leselang_input_field_unavailable'));
  assert.ok([f,duplicate,missing].every(row=>!row.commands.length));
});

test('stale World, external edits during planning and edits after review preserve the independent bytes', native,async t=>{
  const f=await setup(t);
  await assert.rejects(f.service.run({...f.request(),expectedRevision:revision('another')}),diagnostic('leselang_world_changed'));
  assert.equal(f.saved.length,0);
  const stale=await setup(t,{inspect:result=>({...result,content:expected})});
  await assert.rejects(stale.run(),diagnostic('leselang_world_changed'));assert.equal(stale.commands.length,0);
  const changed=await setup(t,{onRead:async(n,file)=>{if(n===2)await fs.writeFile(file,expected);}});
  await assert.rejects(changed.run(),diagnostic('leselang_world_changed'));
  assert.deepEqual(changed.commands.map(c=>c.mode),['preview']);
  const [p]=(await f.run()).proposals;
  const external=source.replace('"Space"','"Enter"');await fs.writeFile(f.file,external);
  await assert.rejects(f.service.apply(token(p)),diagnostic('leselang_world_changed'));
  await assert.rejects(f.service.apply(token(p)),diagnostic('leselang_proposal_missing'));
  assert.equal(await fs.readFile(f.file,'utf8'),external);assert.equal(f.commands.length,1);
});

test('cancelled inspection, completed preview and pre-dispatch cancellation never write or lock the next session',native,async t=>{
  for(const phase of ['inspect','preview','apply']){
    const controller=new AbortController();
    const f=await setup(t,{inspect:result=>{if(phase==='inspect')controller.abort();return result;},
      command:(command,result)=>{if(phase==='preview')controller.abort();return result;}});
    if(phase==='apply'){
      const [p]=(await f.run()).proposals;controller.abort();
      await assert.rejects(f.service.apply(token(p),{signal:controller.signal}),diagnostic('leselang_cancelled'));
    }else await assert.rejects(f.service.run(f.request(),{signal:controller.signal}),diagnostic('leselang_cancelled'));
    assert.deepEqual(await f.read('keys',{action_name:'restart_game'}),['Space','KeyR']);
    assert.equal(await fs.readFile(f.file,'utf8'),source);
    assert.ok(f.commands.every(c=>c.mode==='preview'));
  }
});

test('a mismatched preview is rejected before publication and a lost or contradictory receipt consumes the approved ID',native,async t=>{
  const wrong=await setup(t,{command:(cmd,result)=>({...result,change:{...result.change,afterText:'"KeyU"'}})});
  await assert.rejects(wrong.run(),diagnostic('leselang_preview_invalid'));
  assert.equal(await fs.readFile(wrong.file,'utf8'),source);
  for(const failure of ['lost','changed','cancelled']){
    const controller=new AbortController();
    const f=await setup(t,{command:(cmd,result)=>{
      if(cmd.mode==='preview')return result;
      if(failure==='lost')throw Error('Reply lost after save');
      if(failure==='cancelled')controller.abort();
      return failure==='changed'?{...result,change:{...result.change,afterSourceRevision:revision('different')}}:result;
    }});
    const [p]=(await f.run()).proposals;
    await assert.rejects(f.service.apply(token(p),{signal:controller.signal}),diagnostic('leselang_apply_unknown'));
    await assert.rejects(f.service.apply(token(p)),diagnostic('leselang_proposal_missing'));
    assert.equal(await fs.readFile(f.file,'utf8'),expected);assert.equal(f.commands.length,2);
  }
});

test('CLI exports the reviewed single property request, without applying or extending the ordinary World registry',native,async t=>{
  const f=await setup(t), request=f.request(), program=path.join(f.root,'rebind.lese');
  await fs.writeFile(program,request.source);
  const run=(...args)=>promisify(execFile)(process.execPath,[
    fileURLToPath(new URL('../leselang.mjs',import.meta.url)),'--root',f.root,'--scope',scope,'--source',program,
    ...Object.entries(request.arguments).flatMap(([k,v])=>['--arg',k+'='+v]),...args,
  ],{env:{...process.env,VIENTO_LESELANG_WORKER:worker}});
  await assert.rejects(run('--allow-proposals','--expected-revision',revision('old')),/leselang_world_changed/);
  await assert.rejects(run());
  const result=JSON.parse((await run('--allow-proposals','--expected-revision',f.view.revision)).stdout);
  const [p]=result.proposals, cmd=p.applyRequest;
  assert.equal(cmd.command,'property.set');assert.equal(cmd.mode,'apply');assert.equal(cmd.propertyPath,p.propertyPath);
  assert.equal(cmd.value,'KeyT');assert.equal(cmd.sourceRevision,revision(source));
  assert.equal(await fs.readFile(f.file,'utf8'),source);
  const applied=await f.execute(cmd);validateInputKeyResult(p,applied,'applied');
  assert.equal(await fs.readFile(f.file,'utf8'),expected);
  await assert.rejects(f.execute(cmd),diagnostic('world_revision_conflict'));
});
