import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createLeselangService } from '/home/chiharukiryu/cdev/viento-studio/scripts/lib/leselang-service.mjs';
import { createNodeLeselangRuntime } from '/home/chiharukiryu/cdev/viento-studio/scripts/lib/leselang-runtime.mjs';
import { createNodeOperationHost } from '/home/chiharukiryu/cdev/viento-studio/scripts/vendor/leselang/node/index.js';
import { projectCapabilityPlan } from '/home/chiharukiryu/cdev/viento-studio/engine/project-capabilities.mjs';
import { LESELANG_OPERATIONS, LESELANG_TASK_OPERATIONS } from '/home/chiharukiryu/cdev/viento-studio/engine/leselang-control.mjs';
const root='/home/chiharukiryu/cdev/viento-studio/', worker='/tmp/viento-leselang-prepared-worker/leselang-agent-worker';
const files=['engine/leselang-control.mjs','engine/leselang-control-manifest.mjs','scripts/lib/leselang-service.mjs','scripts/tests/leselang-project-capabilities.test.mjs','engine/project-capabilities.mjs','scripts/lib/leselang-runtime.mjs'];
const hash=value=>createHash('sha256').update(value).digest('hex');
const sourceHashes=async()=>Object.fromEntries(await Promise.all(files.map(async name=>[name,hash(await fs.readFile(root+name))])));
const sourceBefore=await sourceHashes(), logs=[], calls=[], writes=[];
const long=(prefix,i)=>prefix+'.'+'x'.repeat(192-prefix.length-1-3)+String(i).padStart(3,'0');
const profile={format:'viento-studio-profile',schemaVersion:1,required:Array.from({length:128},(_,i)=>({capability:long('required',i),apiVersion:1})),optional:Array.from({length:128},(_,i)=>({capability:long('optional',i),apiVersion:65535}))};
const worldId='world:'+ 'w'.repeat(194), revision='sha256:'+'a'.repeat(64), projectId='p'.repeat(200);
const value={format:'viento-project-capabilities',schemaVersion:1,worldId,revision,projectId,scope:'registered-studio-requirements',hostAvailabilityVerified:false,...projectCapabilityPlan({studioProfile:profile})};
const current={worldId,revision,world:{projectId},objects:[],diagnostics:[]};
const service=createLeselangService({queryWorld:async query=>{calls.push(structuredClone(query));return query.command==='project.capabilities'?value:current;},executeWorldCommand:command=>{writes.push(command);throw Error('Unexpected publisher');},canPropose:()=>false,runtime:createNodeLeselangRuntime({resolveTool:async()=>({available:true,executable:worker,protocolVersion:4}),createHost:createNodeOperationHost})});
const run=async(source,args={})=>service.run({source,arguments:args,expectedWorldId:worldId,expectedRevision:revision});
try{
 const summary=await run('fn main() = studio.project.capabilities.summary()');assert.equal(summary.status,'verified');const data=JSON.parse(summary.report.result.value);assert.equal(data.availableDirectoryCount,302);assert.equal(data.hostAvailabilityVerified,false);logs.push({probe:'complete summary at maximum admitted identity lengths',bytes:Buffer.byteLength(summary.report.result.value),count:data.availableDirectoryCount});
 const expected=[...new Set([...value.plan.capabilities.map(row=>row.capability),...value.plan.requests.map(row=>row.capability)])].sort(),offset=expected.findIndex(id=>id.startsWith('optional.'));
 const page=await run(`fn main() = studio.project.capabilities.page(offset: ${offset})`);assert.deepEqual(page.report.result.value,expected.slice(offset,offset+16));assert.equal(page.report.result.value.length,16);assert.ok(page.report.result.value.every(id=>id.length===192));assert.ok(Buffer.byteLength(JSON.stringify(page.report.result.value))<4096);logs.push({probe:'16 exact maximum-length 192-byte capability IDs',offset,bytes:Buffer.byteLength(JSON.stringify(page.report.result.value)),length:page.report.result.value.length});
 const cap=profile.optional[0].capability,entry=await run('fn main(cap: string) = studio.project.capability.summary(capability: cap)',{cap});const one=JSON.parse(entry.report.result.value);assert.equal(one.capability,cap);assert.deepEqual(one.requests,value.plan.requests.filter(row=>row.capability===cap));assert.deepEqual(one.diagnostics,value.plan.diagnostics.filter(row=>row.capability===cap));assert.ok(Buffer.byteLength(entry.report.result.value)<=4096);assert.deepEqual(writes,[]);logs.push({probe:'unshortened single unknown optional capability diagnostic with apiVersion 65535',bytes:Buffer.byteLength(entry.report.result.value),diagnosticCount:one.diagnostics.length});
 const sourceAfter=await sourceHashes();assert.deepEqual(sourceAfter,sourceBefore);console.log(JSON.stringify({status:'passed',workerSha256:hash(await fs.readFile(worker)),probes:logs,calls:calls.length,writes:writes.length,originalWorldPrefixSha256:hash(JSON.stringify(LESELANG_OPERATIONS.slice(0,23))),taskOperationsSha256:hash(JSON.stringify(LESELANG_TASK_OPERATIONS)),sourceBefore,sourceAfter},null,2));
}finally{service.dispose();}
