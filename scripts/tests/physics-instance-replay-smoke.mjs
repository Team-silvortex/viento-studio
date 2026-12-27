// Real Chrome → HTTP workbench → frozen Godot build → native physics observation.
// Writes disposable author workspaces and a fresh evidence directory only.
import { browserSourceHashes } from './helpers/browser-module-inputs.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { serve } from './helpers.mjs';
import { runCommand } from '../lib/process.mjs';
import { buildHash } from '../adapters/node-build-snapshot.mjs';
import { scenePhysics2DCharacterMotionAuthor } from './helpers/scene-physics2d-character-motion-author-fixture.mjs';
import { validateProjectPhysics2DObservation } from '../../engine/project-physics2d-trace.mjs';
import { captureBuildSnapshot } from '../adapters/node-build-snapshot.mjs';
import { GODOT4_EXECUTION_ADAPTER } from '../backends/godot4-adapter.mjs';
import { getProjectPhysics2DReplayTargets } from '../../engine/project-physics2d-replay-contract.mjs';
import { readRegistry, registerWorkspace } from '../lib/workspace.mjs';
import { createProjectBuildService } from '../lib/project-build-service.mjs';
import { readPackageCatalog } from '../lib/resource-package-catalog.mjs';
import { planExport, writeExportZip } from '../lib/export-package.mjs';
import { unpackResourcePackage } from '../lib/resource-package-reader.mjs';
import { planPackageImport } from '../lib/resource-package-import.mjs';
import { applyPackageImport } from '../lib/resource-package-transaction.mjs';
import '../adapters/node-studio-core.mjs';
const appRoot=fileURLToPath(new URL('../../',import.meta.url)),tool=process.env.VIENTO_GODOT_BIN;
if(!tool||!path.isAbsolute(tool))throw Error('Set VIENTO_GODOT_BIN to an absolute executable.');
const evidenceRoot=path.join(appRoot,'docs/test-results/physics-instance-replay');
const output=path.resolve(process.env.VIENTO_PHYSICS_INSTANCE_REPLAY_OUTPUT||path.join(evidenceRoot,`browser-${Date.now()}`));
if(!output.startsWith(evidenceRoot+path.sep))throw Error('Use a fresh directory inside the physics-instance-replay evidence topic.');
await fs.mkdir(output,{recursive:true});if((await fs.readdir(output)).length)throw Error('Use a new empty evidence directory.');
const report={startedAt:new Date().toISOString(),steps:[],screenshots:[],jobs:[],errors:[],dialogs:[],layout:{},limitations:[
  'Real isolated Chrome/HTTP editor and native headless Godot; installed Tauri, Android and Bevy were not tested.',
  'Only finite character sweeps are observed; source edits remain an unsaved disposable draft.'
]};
const sources=['engine/project-physics2d-trace.mjs','engine/project-physics2d-replay-case.mjs','engine/project-physics2d-observation-selection.mjs',
  'engine/project-physics2d-input-replay.mjs','engine/project-physics2d-input-replay-edit.mjs','engine/project-physics2d-replay-contract.mjs',
  'engine/physics-replay-document.mjs','engine/physics-replay-case-document.mjs','engine/physics-replay-target-dependencies.mjs',
  'scripts/backends/godot4-adapter.mjs','scripts/backends/godot4-physics-input-replay.mjs','scripts/backends/godot4-physics-instance-input-replay-projection.mjs',
  'scripts/backends/godot4/physics-instance-input-replay-scene.gd','scripts/backends/godot4/physics-instance-input-replay-driver.gd',
  'scripts/adapters/node-project-build.mjs','scripts/lib/project-build-service.mjs','scripts/lib/physics-replay-documents.mjs','scripts/lib/physics-replay-case-documents.mjs',
  'scripts/lib/resource-package-catalog.mjs','scripts/lib/resource-package-reader.mjs','scripts/lib/resource-package-import.mjs','scripts/lib/resource-package-transaction.mjs','scripts/lib/export-package.mjs','web/modules/app-physics-replay-targets.js',
  'web/modules/app-project-build.js','web/modules/app-physics-replay-documents.js','web/modules/app-project-physics-observation.js',
  'web/project-build.css','web/i18n/en.js','web/i18n/ja.js','scripts/tests/helpers/scene-physics2d-character-motion-author-fixture.mjs','scripts/tests/physics-instance-replay-smoke.mjs'];
report.sources = await browserSourceHashes('build', sources, buildHash);
report.node={version:process.version,sha256:buildHash(await fs.readFile(process.execPath))};report.tool={sha256:buildHash(await fs.readFile(tool))};
const cleanups=[],fixture={after:callback=>cleanups.push(callback)};
const wait=async(check,label,budget=45000)=>{for(const deadline=Date.now()+budget;Date.now()<deadline;){if(await check())return;await delay(100);}throw Error('Timed out: '+label);};
async function authorTree(root){const hashes={};for(const entry of await fs.readdir(root,{recursive:true,withFileTypes:true})){if(!entry.isFile())continue;const file=path.join(entry.parentPath||entry.path,entry.name),name=path.relative(root,file);if(name==='workspace.json'||/^(documents|metadata|templates|assets)\//.test(name))hashes[name]=buildHash(await fs.readFile(file));}return hashes;}
let socket,captureFailure,dialogAccept=false;
try{
  const temporary=await fs.mkdtemp(path.join(os.tmpdir(),'viento-physics-instance-replay-browser-'));cleanups.push(()=>fs.rm(temporary,{recursive:true,force:true,maxRetries:20,retryDelay:100}));
  const f=await scenePhysics2DCharacterMotionAuthor(fixture,{obstacle:'wall'});
  const secondId='92929292-9292-4292-8292-000000000001',thirdId='92929292-9292-4292-8292-000000000002',noneId='92929292-9292-4292-8292-000000000003',nonphysicalId='92929292-9292-4292-8292-000000000004';
  const secondBody='92929292-9292-4292-8292-000000000005',thirdBody='92929292-9292-4292-8292-000000000006',noneBody='92929292-9292-4292-8292-000000000007';
  await f.edit('documents/scenes/demo.json',scene=>{const original=scene.actors[0];original.position=[100,178];
    scene.actors.push({...structuredClone(original),instanceId:secondId,position:[180,178]},{...structuredClone(original),instanceId:thirdId,position:[500,140]},
      {...structuredClone(original),instanceId:noneId,position:[600,140],controls:'none'},{...structuredClone(original),instanceId:nonphysicalId,position:[700,140]});});
  await f.edit(f.physicsPath,physics=>{const base=physics.bodies[0],third=structuredClone(base),none=structuredClone(base);delete third.characterMotion;delete none.characterMotion;
    physics.bodies.push({...structuredClone(base),id:secondBody,instanceId:secondId},{...third,id:thirdBody,instanceId:thirdId},{...none,id:noneBody,instanceId:noneId});});
  await f.edit('documents/projects/demo.json',value=>{value.sceneIds=[f.sceneIds[0]];});
  await f.edit(`metadata/documents/${f.assemblyId}.json`,value=>{value.relations=value.relations.filter(row=>row.targetId===f.sceneIds[0]);});
  await f.edit(`metadata/documents/${f.sceneIds[0]}.json`,value=>{value.relations=value.relations.filter(row=>!['behavior','audio','animation'].includes(row.kind));});
  const env={...process.env,VIENTO_APP_ROOT:appRoot,VIENTO_WORKSPACE_ROOT:f.author,VIENTO_GODOT_BIN:tool,VIENTO_EXECUTION_BACKEND:'org.viento.godot4',XDG_CACHE_HOME:path.join(temporary,'cache'),XDG_CONFIG_HOME:path.join(temporary,'config')};delete env.VIENTO_SESSION_TOKEN;delete env.VIENTO_PREFERENCES_PATH;
  const rebuilt=await runCommand(process.execPath,[path.join(appRoot,'scripts/ops/rebuild.mjs')],{cwd:appRoot,env});assert.equal(rebuilt.code,0,JSON.stringify(rebuilt));
  const initial=await authorTree(f.author),base=await serve(fixture,appRoot,env);report.fixture={assemblyId:f.assemblyId,physicsPath:f.physicsPath,instanceId:f.instanceId};
  const state=async()=>{const response=await fetch(`${base}/api/project-build`).then(value=>value.json());return response.data||response;};
  const profile=path.join(temporary,'chrome');await fs.mkdir(profile);
  const chrome=spawn(process.argv[2]||'/usr/bin/google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--no-first-run','--no-default-browser-check',`--user-data-dir=${profile}`,'--remote-debugging-port=0','--window-size=1440,1100','about:blank'],{stdio:'ignore'});
  cleanups.push(async()=>{if(chrome.exitCode===null&&chrome.signalCode===null){const exited=once(chrome,'exit');chrome.kill();await exited;}});
  let port;await wait(async()=>{try{port=(await fs.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];return Boolean(port);}catch{return false;}},'Chrome startup');
  const pages=await fetch(`http://127.0.0.1:${port}/json/list`).then(value=>value.json());socket=new WebSocket(pages.find(page=>page.type==='page').webSocketDebuggerUrl);await once(socket,'open');
  const pending=new Map();let sequence=0;
  const call=(method,params={})=>new Promise((resolve,reject)=>{const id=++sequence;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});
  socket.addEventListener('message',event=>{const value=JSON.parse(event.data);if(value.id){const request=pending.get(value.id);pending.delete(value.id);value.error?request?.reject(Error(value.error.message)):request?.resolve(value.result);}else if(value.method==='Runtime.exceptionThrown')report.errors.push(value.params.exceptionDetails);else if(value.method==='Page.javascriptDialogOpening'){report.dialogs.push(value.params.message);void call('Page.handleJavaScriptDialog',{accept:dialogAccept});}});
  const evaluate=async expression=>{const value=await call('Runtime.evaluate',{expression:`(async()=>(${expression}))()`,awaitPromise:true,returnByValue:true,userGesture:true});if(value.exceptionDetails)throw Error(JSON.stringify(value.exceptionDetails));return value.result.value;};
  const click=selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`),fill=(selector,value,event='change')=>evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.value=${JSON.stringify(value)};e.dispatchEvent(new Event(${JSON.stringify(event)},{bubbles:true}));})()`);
  const enabled=selector=>wait(()=>evaluate(`document.querySelector(${JSON.stringify(selector)})?.disabled===false`),selector+' enabled');
  const screenshot=async name=>{const image=await call('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(output,name),Buffer.from(image.data,'base64'));report.screenshots.push(name);};
  const panelVisible=()=>wait(()=>evaluate(`document.querySelector('#projectPhysicsObservationPanel')?.hidden===false`),'physics observation panel');
  captureFailure=async()=>{await screenshot('failure.png');report.pageFailure=await evaluate(`({text:document.body.innerText})`);};
  const perform=async(selector,kind)=>{const previous=(await state()).job?.id;await enabled(selector);await click(selector);let job;await wait(async()=>{job=(await state()).job;return job?.kind===kind&&job.id!==previous&&job.status!=='running';},kind+' completion',90000);report.jobs.push({kind:job.kind,id:job.id,status:job.status,buildId:job.buildId,snapshotId:job.snapshotId});assert.equal(job.status,'succeeded',JSON.stringify(job));return job;};
  await call('Runtime.enable');await call('Page.enable');report.browser=(await call('Browser.getVersion')).product;await call('Page.navigate',{url:`${base}/web/?mode=edit`});
  await wait(()=>evaluate(`document.readyState==='complete'&&(await import('/web/modules/app-state.js')).appState.editBackendAvailable&&document.querySelector('#projectBuildBtn')?.hidden===false`),'editor startup');
  const captured=await captureBuildSnapshot(f.author,f.assemblyId);assert.equal(captured.ok,true,JSON.stringify(captured.diagnostics));
  const targets=getProjectPhysics2DReplayTargets(captured.plan),targetIds=targets.map(row=>row.instanceId);assert.deepEqual(targetIds,[f.instanceId,secondId,thirdId]);
  assert.equal(new Set(targets.map(row=>row.objectId)).size,1);assert.equal(new Set(targets.map(row=>row.bodyId)).size,3);
  report.targets=targets;report.fixture={assemblyId:f.assemblyId,sceneId:f.sceneIds[0],physicsPath:f.physicsPath,noneId,nonphysicalId};
  await click('#projectBuildBtn');await enabled('#projectBuildScene');await fill('#projectBuildScene',f.assemblyId);await perform('#projectBuildPlan','plan');const built=await perform('#projectBuildGenerate','build');
  const buildDirectory=path.join(temporary,'cache/io.viento.studio/builds/editor',buildHash(path.resolve(f.author)).slice(0,24),'org.viento.godot4',built.id),projectDirectory=path.join(buildDirectory,'project');
  async function allHashes(root){const result={};for(const row of await fs.readdir(root,{recursive:true,withFileTypes:true})){if(!row.isFile())continue;const file=path.join(row.parentPath||row.path,row.name);result[path.relative(root,file)]=buildHash(await fs.readFile(file));}return result;}
  const frozen = await allHashes(projectDirectory);
  const backend = (await state()).backend, expected = GODOT4_EXECUTION_ADAPTER.descriptor;
  const build = JSON.parse(await fs.readFile(path.join(buildDirectory, 'build.json'), 'utf8'));
  assert.equal(build.buildId, built.buildId);
  assert.equal(build.snapshotId, captured.snapshotId);
  assert.equal(backend.id, 'org.viento.godot4');
  assert.equal(backend.version, expected.version);
  assert.ok(backend.capabilities.includes('physics.input-replay-instances2d'));
  assert.equal(build.backend.id, backend.id);
  assert.equal(build.backend.version, backend.version);
  report.backend = { id: backend.id, version: backend.version, protocolVersion: build.backend.protocolVersion };
  const originalV1={format:'viento-physics2d-input-replay',schemaVersion:1,fixedDelta:1/60,steps:Array.from({length:30},(_,i)=>({left:false,right:i<12,up:false,down:false,jump:i===6}))};
  const press=(instanceId,values={})=>({instanceId,left:false,right:false,up:false,down:false,jump:false,...values});
  const program={format:'viento-physics2d-input-replay',schemaVersion:2,fixedDelta:1/60,steps:Array.from({length:30},(_,i)=>({inputs:i<20?[press(f.instanceId,{right:true,jump:i===6}),press(secondId,{left:true,jump:i===12})]:[]}))};
  const raw=async()=>JSON.parse(await evaluate(`document.querySelector('#projectBuildPhysicsReplayProgram').value`));
  const effective=(step,id)=>step.inputs.find(row=>row.instanceId===id)||press(id);
  await evaluate(`document.querySelector('#projectBuildPhysicsReplayEditor').open=true`);await fill('#projectBuildPhysicsReplayProgram',JSON.stringify(originalV1,null,2),'input');
  await enabled('#projectBuildPhysicsReplayInstances');const beforeConvert=await evaluate(`document.querySelector('#projectBuildPhysicsReplayProgram').value`);dialogAccept=false;await click('#projectBuildPhysicsReplayInstances');await delay(100);
  assert.equal(await evaluate(`document.querySelector('#projectBuildPhysicsReplayProgram').value`),beforeConvert,'Cancelling conversion preserves the draft');
  dialogAccept=true;await click('#projectBuildPhysicsReplayInstances');await wait(async()=>{try{return (await raw()).schemaVersion===2}catch{return false}},'explicit v2 conversion');
  const converted=await raw();for(let i=0;i<30;i++)for(const id of targetIds){const {instanceId,...values}=effective(converted.steps[i],id);assert.deepEqual(values,originalV1.steps[i]);}
  await enabled('#projectBuildPhysicsReplayTarget');const targetOptions=await evaluate(`Array.from(document.querySelector('#projectBuildPhysicsReplayTarget').options,option=>({value:option.value,text:option.textContent,title:option.title}))`);
  assert.deepEqual(targetOptions.map(option=>option.value),targetIds);for(const [index,option] of targetOptions.entries()){assert.ok(option.text.startsWith(`${index+1}. `),JSON.stringify(option));assert.ok(option.text.includes(option.value),JSON.stringify(option));assert.equal(option.title,option.text);}report.targetOptions=targetOptions;
  await fill('#projectBuildPhysicsReplayTarget',thirdId);await fill('#projectBuildPhysicsRangeAction','left');await fill('#projectBuildPhysicsRangeStart','2','input');await fill('#projectBuildPhysicsRangeEnd','4','input');await click('#projectBuildPhysicsRangePress');
  const range=await raw();for(let i=1;i<=3;i++){assert.equal(effective(range.steps[i],thirdId).left,true);assert.equal(effective(converted.steps[i],thirdId).left,false);for(const id of [f.instanceId,secondId])assert.deepEqual(effective(range.steps[i],id),effective(converted.steps[i],id));}
  await click('#projectBuildPhysicsRangeRelease');const released=await raw();for(let i=1;i<=3;i++)assert.equal(effective(released.steps[i],thirdId).left,false);
  await fill('#projectBuildPhysicsReplayProgram',JSON.stringify(program,null,2),'input');await fill('#projectBuildPhysicsReplayTarget',secondId);
  const rawBeforeSelect=await evaluate(`document.querySelector('#projectBuildPhysicsReplayProgram').value`);await fill('#projectBuildPhysicsReplayTarget',f.instanceId);assert.equal(await evaluate(`document.querySelector('#projectBuildPhysicsReplayProgram').value`),rawBeforeSelect);
  await evaluate(`(()=>{const e=document.querySelector('#projectBuildPhysicsReplayTarget');window.__instanceSelector=e;e.focus()})()`);
  for(const language of ['zh-CN','en','ja']){await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});await evaluate(`(await import('/web/i18n/index.js')).applyLanguage(${JSON.stringify(language)})`);
    assert.equal(await evaluate(`document.querySelector('#projectBuildPhysicsReplayTarget')===window.__instanceSelector&&document.activeElement===window.__instanceSelector&&window.__instanceSelector.value===${JSON.stringify(f.instanceId)}`),true);
    await evaluate(`document.querySelector('#projectBuildPhysicsReplayTarget').scrollIntoView({block:'center'})`);const layout=await evaluate(`(()=>{const d=document.querySelector('#projectBuildDialog'),e=document.querySelector('#projectBuildPhysicsReplayTarget'),r=e.getBoundingClientRect();return{inside:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,noOverflow:d.scrollWidth<=d.clientWidth&&document.documentElement.scrollWidth<=innerWidth,text:e.selectedOptions[0].textContent};})()`);assert.equal(layout.inside,true,JSON.stringify(layout));assert.equal(layout.noOverflow,true,JSON.stringify(layout));assert.ok(layout.text);report.layout[language]=layout;await screenshot(`instance-replay-${language}-390.png`);}
  await evaluate(`(await import('/web/i18n/index.js')).applyLanguage('zh-CN')`);for(const [name,id,index] of [['second',secondId,2],['third',thirdId,3]]){await fill('#projectBuildPhysicsReplayTarget',id);const label=await evaluate(`document.querySelector('#projectBuildPhysicsReplayTarget').selectedOptions[0].textContent`);assert.ok(label.startsWith(`${index}. `));report.layout[name+'SameName']=label;await screenshot(`instance-replay-${name}-zh-390.png`);}
  await call('Emulation.clearDeviceMetricsOverride');report.steps.push('Explicit v1 conversion copies all five actions to each eligible frozen target; cancel preserves the v1 draft, range edits affect only the selected instance, and target selection retains text and focus in three languages.');
  await enabled('#projectBuildPhysicsDocumentRefresh');await click('#projectBuildPhysicsDocumentRefresh');await enabled('#projectBuildPhysicsDocumentSave');
  const replayPath='documents/physics-replays/instance-replay.json';await fill('#projectBuildPhysicsDocumentPath',replayPath,'input');await enabled('#projectBuildPhysicsDocumentSave');await click('#projectBuildPhysicsDocumentSave');
  let savedText;await wait(async()=>{try{savedText=await fs.readFile(path.join(f.author,replayPath),'utf8');return JSON.parse(savedText).replay?.schemaVersion===2}catch{return false}},'explicit replay save');
  assert.deepEqual(JSON.parse(savedText).replay,program);let savedRecord;await wait(async()=>{savedRecord=(await readRegistry(f.author)).documents.find(row=>row.sourcePath===replayPath);return Boolean(savedRecord)},'saved replay registration');
  const afterSave=await authorTree(f.author);assert.deepEqual(Object.keys(afterSave).filter(key=>!Object.hasOwn(initial,key)).sort(),[replayPath,`metadata/documents/${savedRecord.id}.json`].sort());for(const [name,hash]of Object.entries(initial))assert.equal(afterSave[name],hash,name);
  await enabled('#projectBuildPhysicsDocumentRefresh');await click('#projectBuildPhysicsDocumentRefresh');await wait(()=>evaluate(`Array.from(document.querySelector('#projectBuildPhysicsDocumentSelect').options).some(option=>option.value===${JSON.stringify(savedRecord.id)})`),'saved replay listed');await fill('#projectBuildPhysicsDocumentSelect',savedRecord.id);
  const altered=structuredClone(program);altered.steps[0].inputs=[];const changed=JSON.stringify(altered,null,2);await fill('#projectBuildPhysicsReplayProgram',changed,'input');dialogAccept=false;await enabled('#projectBuildPhysicsDocumentLoad');await click('#projectBuildPhysicsDocumentLoad');await delay(100);assert.equal(await evaluate(`document.querySelector('#projectBuildPhysicsReplayProgram').value`),changed);
  dialogAccept=true;await click('#projectBuildPhysicsDocumentLoad');await wait(async()=>{try{return JSON.stringify(await raw())===JSON.stringify(program)}catch{return false}},'saved v2 restored');assert.equal(await fs.readFile(path.join(f.author,replayPath),'utf8'),savedText);assert.deepEqual(await authorTree(f.author),afterSave);
  report.saved={id:savedRecord.id,path:replayPath,sha256:buildHash(Buffer.from(savedText))};report.steps.push('The v2 document is explicitly saved and reloaded byte-for-byte; rejecting a dirty replacement retains the draft and does not write.');
  const rejectionIds=['93939393-9393-4393-8393-939393939393',f.wallInstanceId,f.sensorInstanceId,noneId,nonphysicalId];report.rejections=[];
  for(const badId of rejectionIds){const bad=structuredClone(program);bad.steps[0].inputs.push(press(badId,{right:true}));const before=(await state()).job.id;
    const response=await fetch(`${base}/api/project-build`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'run',buildId:built.buildId,mode:'headless',physicsControlProgram:bad,physicsReplaySceneId:f.sceneIds[0]})});const body=await response.json();assert.ok(response.status>=400&&response.status<500,JSON.stringify(body));assert.equal(body.errorCode,'runtime_physics2d_input_target_invalid',JSON.stringify(body));assert.equal((await state()).job.id,before);report.rejections.push({target:badId,status:response.status,code:body.errorCode});}
  const badUI=structuredClone(program);badUI.steps[0].inputs.push(press(rejectionIds[0],{right:true}));await fill('#projectBuildPhysicsReplayProgram',JSON.stringify(badUI,null,2),'input');const beforeBadUI=(await state()).job.id;
  if(!await evaluate(`document.querySelector('#projectBuildPhysicsReplay').disabled`)){await click('#projectBuildPhysicsReplay');await delay(250);}assert.equal((await state()).job.id,beforeBadUI,'Unknown UI target must not start a run');
  assert.deepEqual(await allHashes(projectDirectory),frozen);
  await fill('#projectBuildPhysicsReplayProgram',JSON.stringify(program,null,2),'input');const v2=await perform('#projectBuildPhysicsReplay','run');assert.equal(v2.physicsControl.complete,true);assert.deepEqual(v2.physicsControl.program,program);
  const bodies=(await f.read(f.physicsPath)).bodies;function verify(job){const observed=validateProjectPhysics2DObservation(job.physics);assert.equal(observed.phase,'finished');assert.equal(observed.limited,false);assert.equal(observed.samples.length,120);
    const rows=id=>observed.samples.filter(row=>row.instanceId===id);const first=rows(f.instanceId),second=rows(secondId),third=rows(thirdId),none=rows(noneId);for(const group of [first,second,third,none])assert.deepEqual(group.map(row=>row.stepIndex),Array.from({length:30},(_,i)=>i+1));
    for(const[index,row]of observed.samples.entries()){assert.equal(row.sequence,index+1);assert.equal(row.sceneId,f.sceneIds[0]);assert.equal(row.visitIndex,1);assert.ok(Math.abs(row.deltaSeconds-1/60)<1e-6);assert.ok(Math.abs(row.timeSeconds-row.stepIndex/60)<1e-6);const body=bodies.find(body=>body.id===row.bodyId);assert.equal(body.instanceId,row.instanceId);assert.equal(row.objectId,targets[0].objectId);assert.equal(row.source.sourcePath,f.physicsPath);const bodyIndex=bodies.indexOf(body);assert.equal(row.source.propertyPath,`/bodies/${bodyIndex}`);assert.deepEqual(row.source,captured.plan.scenes[0].physics.locations.bodies[bodyIndex].declaration);}
    assert.ok(first.some(row=>row.requestedMotion[0]>0));assert.ok(second.some(row=>row.requestedMotion[0]<0));assert.ok(third.every(row=>row.requestedMotion.every(value=>value===0)&&row.displacement.every(value=>value===0)));assert.ok(none.every(row=>row.requestedMotion.every(value=>value===0)&&row.displacement.every(value=>value===0)));
    const firstJump=first.find(row=>row.requestedMotion[1]<-.5),secondJump=second.find(row=>row.requestedMotion[1]<-.5);assert.equal(firstJump?.stepIndex,7);assert.equal(secondJump?.stepIndex,13);
    const wallId='72727272-7272-4272-8272-000000000001',hitsWall=row=>row.contacts.some(contact=>contact.collider?.instanceId===wallId);const collision=first.find(hitsWall)||second.find(hitsWall);assert.ok(collision,'Real replay hits the authored wall');return{observed,first,second,third,none,firstJump,secondJump,collision};}
  assert.equal(v2.buildId, build.buildId);
  assert.equal(v2.snapshotId, build.snapshotId);
  const result=verify(v2);report.v2={jobId:v2.id,buildId:v2.buildId,snapshotId:v2.snapshotId,firstJump:result.firstJump,secondJump:result.secondJump,collision:result.collision,sampleCount:result.observed.samples.length,samples:result.observed.samples};assert.deepEqual(await allHashes(projectDirectory),frozen);
  const other=result.second.find(row=>row.stepIndex===13);const checks=[{instanceId:result.collision.instanceId,stepIndex:result.collision.stepIndex,positionAfter:{value:result.collision.positionAfter,tolerance:[.01,.01]}},{instanceId:secondId,stepIndex:other.stepIndex,positionAfter:{value:[9999,9999],tolerance:[0,0]}}];
  await fill('#projectBuildPhysicsCaseProgram',JSON.stringify({format:'viento-physics2d-replay-case',schemaVersion:1,program,checks},null,2),'input');const verified=await perform('#projectBuildPhysicsCaseRun','run');assert.equal(verified.physicsVerification.evaluation.status,'failed');assert.deepEqual(verified.physicsVerification.evaluation.checks.map(row=>row.passed),[true,false]);
  const evaluated=validateProjectPhysics2DObservation(verified.physics);await wait(()=>evaluate(`document.querySelectorAll('.build-physics-case-sample').length===2`),'case sample buttons');
  for(let i=0;i<checks.length;i++){const sample=evaluated.samples.find(row=>row.instanceId===checks[i].instanceId&&row.stepIndex===checks[i].stepIndex);await click(`#projectBuildPhysicsCaseChecks li:nth-child(${i+1}) .build-physics-case-sample`);await wait(()=>evaluate(`document.querySelector('#projectPhysicsObservationDetail').dataset.sequence===${JSON.stringify(String(sample.sequence))}`),'correct case sample');assert.equal(await evaluate(`document.querySelector('#projectPhysicsObservationInstance').value`),sample.instanceId);assert.equal(await evaluate(`document.querySelector('#projectPhysicsObservationStep').value`),`${sample.visitIndex}:${sample.sceneId}:${sample.stepIndex}`);assert.equal(await evaluate(`document.querySelector('#projectPhysicsObservationSample').value`),String(sample.sequence));}
  report.case={jobId:verified.id,checks:verified.physicsVerification.evaluation.checks};assert.deepEqual(await allHashes(projectDirectory),frozen);
  await fill('#projectBuildPhysicsReplayProgram',JSON.stringify(originalV1,null,2),'input');const legacy=await perform('#projectBuildPhysicsReplay','run');const legacySamples=validateProjectPhysics2DObservation(legacy.physics).samples;for(const id of targetIds)assert.ok(legacySamples.some(row=>row.instanceId===id&&row.requestedMotion[0]>0));report.legacy={jobId:legacy.id,program:legacy.physicsControl.program,samples:legacySamples};assert.deepEqual(await allHashes(projectDirectory),frozen);assert.deepEqual(await authorTree(f.author),afterSave);
  report.steps.push('A real fixed-step Godot v2 run independently directs shared-definition characters, detects staggered jump edges and wall collision, leaves omitted/non-controlled characters stationary, and preserves full observation identities and frozen project bytes. V1 still broadcasts to all three eligible instances.');
  const catalog=await readPackageCatalog(f.author),exportPlan=await planExport(f.author,{kind:'resources',revision:catalog.revision,ids:[savedRecord.id],includeDependencies:true}),zip=path.join(f.temporary,'instance-replay-package.zip');await writeExportZip(exportPlan,zip);
  const stage=path.join(f.temporary,'unpack');await fs.mkdir(stage);const pack=await unpackResourcePackage(zip,stage),transferred=new Set(pack.manifest.documents.map(row=>row.id));for(const id of [savedRecord.id,f.sceneIds[0],f.physicsId])assert.ok(transferred.has(id));
  const target=path.join(f.temporary,'migrated');await fs.mkdir(target);await fs.copyFile(path.join(f.author,'workspace.json'),path.join(target,'workspace.json'));await fs.cp(path.join(f.author,'templates'),path.join(target,'templates'),{recursive:true});await fs.mkdir(path.join(target,'documents'),{recursive:true});await registerWorkspace(target);
  const preview=await planPackageImport(target,pack);assert.deepEqual(preview.summary.conflicts,[]);assert.equal((await applyPackageImport(target,pack,preview.revision)).status,'imported');
  const service=createProjectBuildService(target,{tool,cacheRoot:path.join(temporary,'migration-cache')});cleanups.push(()=>service.close());const loaded=await service.command({action:'physics-replay-load',documentId:savedRecord.id});assert.equal(loaded.content,savedText);assert.deepEqual(loaded.definition,program);
  const assemblyCatalog=await service.command({action:'assembly-list'});const assembly=await service.command({action:'assembly-save',worldId:assemblyCatalog.worldId,baseRevision:assemblyCatalog.baseRevision,sourcePath:'documents/projects/restored.json',documentType:assemblyCatalog.defaults.documentType,content:JSON.stringify({format:'viento-project-assembly',schemaVersion:1,title:'Restored project',entrySceneId:f.sceneIds[0],sceneIds:[f.sceneIds[0]]})});
  const migratedBefore=await authorTree(target);await fs.rename(f.author,f.author+'-offline');await service.command({action:'build',targetId:assembly.id});let migrated;await wait(async()=>{migrated=await service.status();return migrated.job?.status!=='running'},'migrated build',90000);assert.equal(migrated.job.status,'succeeded',JSON.stringify(migrated.job.diagnostics));
  await service.command({action:'run',buildId:migrated.job.buildId,mode:'headless',physicsControlProgram:loaded.definition,physicsReplaySceneId:loaded.sceneId});await wait(async()=>{migrated=await service.status();return migrated.job?.status!=='running'},'migrated v2 replay',90000);assert.equal(migrated.job.status,'succeeded',JSON.stringify(migrated.job.diagnostics));assert.equal(migrated.job.physicsControl.complete,true);assert.deepEqual(migrated.job.physicsControl.program,program);
  const migratedView=validateProjectPhysics2DObservation(migrated.job.physics);assert.equal(migratedView.samples.length,120);for(const id of [f.instanceId,secondId,thirdId,noneId])assert.equal(migratedView.samples.filter(row=>row.instanceId===id).length,30);
  const ma=migratedView.samples.filter(row=>row.instanceId===f.instanceId),mb=migratedView.samples.filter(row=>row.instanceId===secondId),mc=migratedView.samples.filter(row=>row.instanceId===thirdId);assert.ok(ma.some(row=>row.requestedMotion[0]>0)&&mb.some(row=>row.requestedMotion[0]<0));assert.ok(mc.every(row=>row.displacement.every(value=>value===0)));assert.equal(ma.find(row=>row.requestedMotion[1]<-.5)?.stepIndex,7);assert.equal(mb.find(row=>row.requestedMotion[1]<-.5)?.stepIndex,13);
  assert.deepEqual(await authorTree(target),migratedBefore);assert.deepEqual(await authorTree(f.author+'-offline'),afterSave);report.migration={id:loaded.id,sceneId:loaded.sceneId,documentCount:transferred.size,packageBytes:(await fs.stat(zip)).size,packageSha256:buildHash(await fs.readFile(zip)),sampleCount:migratedView.samples.length,samples:migratedView.samples,originalOffline:true};
  report.authorSnapshot={before:initial,afterSave,after:await authorTree(f.author+'-offline')};report.frozenProject={files:Object.keys(frozen).length,sha256:buildHash(JSON.stringify(frozen)),unchanged:true};report.steps.push('The saved v2 replay and full dependency closure are imported into a separate workspace, explicitly attached to a new project assembly and rebuilt. With the original author workspace renamed offline, the restored replay again drives the same identities and staggered jumps; both workspaces remain byte-identical.');
  assert.deepEqual(report.errors,[]);for(const[file,expected]of Object.entries(report.sources))assert.equal(buildHash(await fs.readFile(path.join(appRoot,file))),expected,'Source changed during smoke: '+file);report.sourceSnapshotUnchanged=true;report.ok=true;
}catch(error){report.ok=false;report.failure=String(error.stack).replaceAll(appRoot,'<repository>').replaceAll(os.homedir(),'<home>').replaceAll(os.tmpdir(),'<tmp>');console.error(report.failure);process.exitCode=1;try{await captureFailure?.();}catch(failure){report.captureFailure=failure.message;}}
finally{socket?.close();for(const cleanup of cleanups.reverse())try{await cleanup();}catch(error){report.ok=false;report.errors.push({cleanup:error.message});process.exitCode=1;}report.finishedAt=new Date().toISOString();await fs.writeFile(path.join(output,'browser.json'),JSON.stringify(report,null,2).replaceAll(appRoot,'<repository>').replaceAll(os.homedir(),'<home>').replaceAll(os.tmpdir(),'<tmp>')+'\n');console.log(JSON.stringify({ok:report.ok,output:'<evidence>/'+path.basename(output),steps:report.steps,failure:report.failure},null,2));}
