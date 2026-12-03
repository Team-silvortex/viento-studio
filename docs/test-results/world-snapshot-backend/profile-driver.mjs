// Bounded saved-read profile. This measures one legal authoring fixture, not
// whole-project capacity, rendering throughput, cold storage or installed Tauri.
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';

const appRoot='/home/chiharukiryu/cdev/viento-studio';
const load=relative=>import(pathToFileURL(path.join(appRoot,relative)));
const {readWorldSnapshot,createWorldQueryService}=await load('scripts/adapters/node-world-projection.mjs');
const {createSceneBehaviorCreationService}=await load('scripts/lib/scene-behavior-creation-service.mjs');
const {createSceneBehaviorReferenceDirectoryService}=await load('scripts/lib/scene-behavior-reference-directory-service.mjs');
const {createStudioWorldReadServices}=await load('scripts/lib/studio-world-read-services.mjs');
const output='/tmp/viento-world-snapshot-backend/read-profile.json';
const root=await fs.mkdtemp(path.join(os.tmpdir(),'viento-world-read-profile-'));
const sceneObjectId='c011ec70-2026-4113-8113-000000000031',assemblyObjectId='c011ec70-2026-4113-8113-000000000100';
const hash=data=>createHash('sha256').update(data).digest('hex');
async function tree(folder){const result={};for(const entry of await fs.readdir(folder,{recursive:true,withFileTypes:true}))if(entry.isFile()){
 const file=path.join(entry.parentPath,entry.name);result[path.relative(folder,file)]=hash(await fs.readFile(file));}return result;}
let captures=0;
const capture=async value=>{captures++;return readWorldSnapshot(value);};
const work=services=>Promise.all([services.queryWorld({command:'world.inspect'}),
 services.behaviorCreation.inspect({sceneObjectId}),services.behaviorReferences.inspect({sceneObjectId,assemblyObjectId})]);
try{
 await fs.cp(path.join(appRoot,'examples/topdown-collect'),root,{recursive:true});
 const recordPath=path.join(root,'metadata/documents',sceneObjectId+'.json');
 const record=JSON.parse(await fs.readFile(recordPath,'utf8'));record.relations=record.relations.filter(row=>row.kind!=='behavior');
 await fs.writeFile(recordPath,JSON.stringify(record,null,2)+'\n');
 const before=await tree(root),unshared={queryWorld:createWorldQueryService(root,{readSnapshot:capture}),
  behaviorCreation:createSceneBehaviorCreationService(root,{readSnapshot:capture}),
  behaviorReferences:createSceneBehaviorReferenceDirectoryService({PROJECT_ROOT:root,readSnapshot:capture})};
 const shared=createStudioWorldReadServices(root,{capture});
 const expected=await work(unshared);await work(shared); // Explicit warm-up.
 const trials=[];
 for(let round=0;round<6;round++)for(const mode of round%2?['shared','unshared']:['unshared','shared']){
  captures=0;const memoryBefore=process.memoryUsage(),started=performance.now();
  const result=await work(mode==='shared'?shared:unshared),durationMs=performance.now()-started,memoryAfter=process.memoryUsage();
  assert.deepEqual(result,expected);assert.equal(captures,mode==='shared'?1:3);
  trials.push({round,mode,durationMs,captures,memoryBefore,memoryAfter});
 }
 const after=await tree(root);assert.deepEqual(after,before);
 const summary=Object.fromEntries(['unshared','shared'].map(mode=>{
  const rows=trials.filter(row=>row.mode===mode),times=rows.map(row=>row.durationMs).sort((a,b)=>a-b);
  return[mode,{trials:rows.length,totalCaptures:rows.reduce((n,row)=>n+row.captures,0),medianMs:(times[2]+times[3])/2,minMs:times[0],maxMs:times.at(-1)}];
 }));
 const report={status:'passed',completedAt:new Date().toISOString(),node:process.version,
  task:'Concurrent World inspection + first-behavior creation context + selected member directory',
  fixture:'Copied topdown-collect, main behavior relation removed only in temporary fixture before baseline capture',
  warmup:'One unshared and one shared task; six measured alternating-order pairs; OS cache not controlled',
  summary,trials,authorFiles:before,authorFilesUnchanged:true,resultsEqual:true,
  processMaximumRssKiB:process.resourceUsage().maxRSS,
  limitations:['One small legal fixture; no capacity or responsiveness guarantee.','RSS/heap values are phase snapshots; process maximum RSS spans both modes, not separate mode peaks.','All snapshots retain the original full hash/inventory/fence validation.','No installed host, UI timing, cold-disk, GPU or standalone acceptance.']};
 await fs.writeFile(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,summary,unchangedAuthorFiles:Object.keys(before).length}));
}finally{await fs.rm(root,{recursive:true,force:true});}
