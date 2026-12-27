import '../../adapters/node-studio-core.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createStudioWorldReadServices } from '../../lib/studio-world-read-services.mjs';
import { createLeselangService } from '../../lib/leselang-service.mjs';
import { createNodeLeselangRuntime } from '../../lib/leselang-runtime.mjs';
import { createNodeOperationHost } from '../../vendor/leselang/node/index.js';
import { createInputActionPublisher, createInputBindingPublisher } from '../../lib/input-action-publisher.mjs';

import { LESELANG_INPUT_ACTION_SCOPE, LESELANG_INPUT_BINDING_SCOPE } from '../../../engine/leselang-control.mjs';

const worker=process.env.VIENTO_LESELANG_TEST_WORKER;
export const fileName='documents/inputs/keyboard.json';

export async function setupInputVM(t,options,edit,scope) {
  const binding=scope===LESELANG_INPUT_BINDING_SCOPE;
  if(!binding && scope!==LESELANG_INPUT_ACTION_SCOPE) throw Error('Unknown edit scope');
  const registry=binding?'binding':'action';
  const publisher=binding?createInputBindingPublisher:createInputActionPublisher;
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'viento-input-edit-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  await fs.cp(new URL('../../../examples/topdown-collect/',import.meta.url),root,{recursive:true});
  const file=path.join(root,fileName), source=await fs.readFile(file,'utf8');
  const before=options.source ?? '\uFEFF'+source.replaceAll('\r\n','\n').replaceAll('\n','\r\n').replace('"pause"','"pa\\u0075se"');
  await fs.writeFile(file,before);
  const {queryWorld,inspectInputMap}=createStudioWorldReadServices(root);
  const writes=[],grants=[],sent=[];
  const publish=publisher(root,{onWrite:path=>writes.push(path),beforePublish:()=>options.beforePublish?.(file)});
  const service=createLeselangService({queryWorld,executeWorldCommand(){throw Error('Input changes use a guarded document save');},
    inspectInputMap:options.omitRead?undefined:async id=>{
      const info=await inspectInputMap(id);return options.inspect?options.inspect(info):info;
    },
    [binding?'publishInputBinding':'publishInputAction']:options.omitWrite?undefined:async(request,guard)=>{
      sent.push(structuredClone(request));const result=await publish(request,guard);
      return options.receipt?options.receipt(result):result;
    },
    now:options.now,canPropose:()=>options.allowed!==false,
    runtime:createNodeLeselangRuntime({resolveTool:async()=>({available:true,executable:worker,protocolVersion:4}),
      createHost:opts=>createNodeOperationHost({...opts,grants:()=>{
        const list=options.grant??opts.grants();grants.push(list);return list;
      }})}),
  });
  t.after(()=>service.dispose());
  const view=await queryWorld({command:'world.inspect'});
  const request=(operation='propose_add',args=edit,allowProposals=operation.startsWith('propose_'))=>{
    const keys=Object.keys(args);
    return {scope,expectedWorldId:view.worldId,expectedRevision:view.revision,arguments:args,allowProposals,
      source:'fn main('+keys.map(k=>k+': string').join(', ')+') = studio.input_map.'+registry+'.'+operation+'('+keys.map(k=>k+': '+k).join(', ')+')'};
  };
  const run=(...args)=>service.run(request(...args));
  async function inspect(...args) {
    const v=await run(...args);assert.equal(v.status,'verified');assert.equal(v.report.effects,1);assert.deepEqual(v.proposals,[]);
    return JSON.parse(v.report.result.value);
  }
  return {root,file,before,writes,grants,sent,service,view,run,inspect,request,publish};
}
