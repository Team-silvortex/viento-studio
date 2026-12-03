import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {captureProjectJobOutput as capture, validateProjectJobOutput as validate, PROJECT_JOB_OUTPUT_LIMITS as limits} from '/home/chiharukiryu/cdev/viento-studio/engine/project-job-output.mjs';
const id='11111111-1111-4111-8111-111111111111';
const req=(extra={})=>({jobId:id,logAfter:0,eventAfter:0,...extra});
const fixture=(logs='',events=[],droppedLogs=0,droppedEvents=0)=>({id,backendId:'org.viento.godot4',kind:'run',status:'running',phase:'running',logs,events,retention:{logs:{unit:'utf16-code-units',limit:32768,total:droppedLogs+logs.length,retained:logs.length,dropped:droppedLogs},events:{unit:'records',limit:128,total:droppedEvents+events.length,retained:events.length,dropped:droppedEvents}}});
const bytes=value=>Buffer.byteLength(JSON.stringify(value));
const hashes=async()=>Object.fromEntries(await Promise.all(['engine/project-job-output.mjs','scripts/lib/project-build-service.mjs','scripts/lib/doc-server-routes.mjs','scripts/lib/doc-server.mjs'].map(async p=>[p,crypto.createHash('sha256').update(await fs.readFile('/home/chiharukiryu/cdev/viento-studio/'+p)).digest('hex')])));
const before=await hashes(),observations=[];
for(const dropped of [0,8,9,98,99,998,999]){
 const job=fixture('',[{event:'raw',text:''}],0,dropped),query=req({logLimit:0});
 const fixed=bytes(capture(job,query));
 job.events[0].text='a'.repeat(limits.bytes-fixed);
 const frame=capture(job,query);assert.equal(bytes(frame),limits.bytes);validate(frame,query);
 const wire={ok:true,data:frame,requestId:'11111111-1111-4111-8111-111111111111'};
 observations.push({kind:'exactBoundary',eventAfterDropped:dropped,dtoBytes:bytes(frame),wireBodyBytes:bytes(wire),wrapperBytes:bytes(wire)-bytes(frame)});
 job.events[0].text+='a';assert.throws(()=>capture(job,query),{errorCode:'project_job_output_limit'});
}
let pages=0;
for(const logs of ['a😀b🦊c','\u0000中\\\"😀\ud800q','abcdef']) for(const dropped of [0,1,100,9007199254740800]){
 const job=fixture(logs,[{event:'one',nested:Object.fromEntries([['__proto__',['x',null,true]]])},{event:'two',text:'\u0000中😀'}],dropped,9);
 for(let after=dropped;after<=dropped+logs.length;after++)for(const limit of [0,2,3,4,256,32768]){
   const q=req({logAfter:after,eventAfter:8,logLimit:limit,eventLimit:1});const result=capture(job,q);assert.ok(bytes(result)<=limits.bytes);assert.equal(JSON.stringify(validate(result,q)),JSON.stringify(result));if(!limit){assert.equal(result.logs.from,after);assert.equal(result.logs.next,after);assert.equal(result.logs.gap,0);}pages++;
 }
}
let callbacks=0;const hostile={event:'no'};Object.defineProperty(hostile,'x',{enumerable:true,get(){callbacks++;throw Error('getter invoked')}});
assert.throws(()=>capture(fixture('',[hostile]),req()),{errorCode:'project_job_output_invalid'});
const serialized={event:'no',toJSON(){callbacks++;throw Error('serializer invoked')}};assert.throws(()=>capture(fixture('',[serialized]),req()),{errorCode:'project_job_output_invalid'});
assert.equal(callbacks,0);
const blocked=fixture();for(const key of ['logs','events'])Object.defineProperty(blocked,key,{enumerable:true,get(){callbacks++;throw Error('raw getter invoked')}});
const disabled=capture(blocked,req({logLimit:0,eventLimit:0}));assert.equal(disabled.logs.next,0);assert.equal(callbacks,0);
const prefixJob=fixture('',Array.from({length:10},(_,i)=>({event:'entry',index:i,text:'中'.repeat(60000)})));let offset=0,recovered=[];
while(offset<10){const q=req({logLimit:0,eventAfter:offset});const page=capture(prefixJob,q);validate(page,q);assert.ok(page.events.next>offset);recovered.push(...page.events.items.map(x=>x.index));offset=page.events.next;}
assert.deepEqual(recovered,Array.from({length:10},(_,i)=>i));
const after=await hashes();assert.deepEqual(after,before);
const report={kind:'read-only-independent-host-probes',sourceBefore:before,sourceAfter:after,observations,pagesRoundTripped:pages,unsafeCallbacks:callbacks,prefixEntriesRecovered:recovered,limitations:['HTTP wrapper is measured by exactly reproducing the current sendApiResponse JSON shape, not by opening an additional server.','These probes validate portable output DTO bounds; they do not claim a whole HTTP wire cap or process-memory cap.','No repository files or execution-service state were mutated.']};
await fs.writeFile('/tmp/viento-job-output/review-host-probes.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({pages,exactBoundaries:observations.length,wire:observations[0],callbacks,recovered},null,2));
