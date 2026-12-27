// Release one secondary key from a saved checkpoint diagnostic. Reopen
// each surface's own result and add a second continue key to that layout.
import '../adapters/node-studio-core.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { transactionHash as version } from '../lib/world-transaction-state.mjs';
import { readRegistry } from '../lib/workspace.mjs';
import { openBuildEditor, wait } from './helpers/world-build-browser.mjs';
import { fingerprint, json } from './helpers/world-behavior-create-fixture.mjs';
import { inputMapControls } from './helpers/input-map-controls.mjs';
import { LESELANG_INPUT_BINDING_SCOPE } from '../../engine/leselang-control.mjs';
import { planBindingChange } from '../../engine/input-map-bindings.mjs';

const sample=await fs.realpath(process.env.VIENTO_CHECKPOINT_INPUT_SOURCE);
const output=path.resolve(process.env.VIENTO_CHECKPOINT_BINDING_OUTPUT);
assert.ok(sample.startsWith('/tmp/') && output.startsWith('/tmp/') && !output.startsWith(sample+'/') && sample!==output);
assert.equal(await fs.realpath(path.dirname(output)),path.dirname(output));
for (const f of await fs.readdir(sample,{recursive:true,withFileTypes:true})) assert.ok(f.isFile() || f.isDirectory());
const game='documents/projects/crossing.json', map='documents/inputs/checkpoint.json';
const {documents}=await readRegistry(sample);
const gameId=documents.find(row=>row.sourcePath===game).id, mapId=documents.find(row=>row.sourcePath===map).id;
const full=JSON.parse(await fs.readFile(path.join(sample,map),'utf8'));
assert.deepEqual(full.actions,[{name:'save_checkpoint',keys:['KeyS']},{name:'continue_checkpoint',keys:['KeyC']}]);
const result={format:'viento-checkpoint-binding-check',schemaVersion:1,ok:false,node:process.version,
  driverVersion:version(await fs.readFile(fileURLToPath(import.meta.url))),startedAt:new Date().toISOString(),
  before:await fingerprint(sample),gameId,mapId,cases:{}};
await fs.mkdir(output,{mode:0o700});

const shared = json({ ...full,actions:[...full.actions,{name:'pause',keys:['KeyP','KeyS']}] });

async function exercise(route,operation) {
  const removing=operation==='remove', action=removing?'pause':'continue_checkpoint',key=removing?'KeyS':'KeyT';
  const base=removing?sample:path.join(output,'remove-'+route+'-final');
  const before=removing?shared:await fs.readFile(path.join(base,map),'utf8');
  const plan=planBindingChange(before,operation,action,key),expected=plan.after;
  const prefix=operation+'-'+route;
  const report=result.cases[prefix]={ok:false,action,key,errors:[],dialogs:[],posts:[],saves:[],applies:[],runs:[],screenshots:[]};
  const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'viento-binding-')),author=path.join(tmp,'author');
  const cleanups=[],fixture={after:fn=>cleanups.push(fn)};
  let page;
  try {
    await fs.cp(base,author,{recursive:true});
    assert.deepEqual(await fingerprint(author),removing?result.before:result.cases['remove-'+route].snapshot);
    const file=path.join(author,map);
    if(removing)await fs.writeFile(file,before);
    page=await openBuildEditor({fixture,temporary:tmp,author,output,report,confirmDialog({type,message}){
      const accept=type==='confirm' && ['Loading an example replaces your current source and arguments draft. Continue?',
        'Discard unapplied input map changes?'].includes(message);
      report.dialogs.push({type,message,accept});return accept;
    }});
    const {select,review,click,evaluate,capture,ready,authors,state,lese,commandFor,call}=page;
    const {el,state:appState,value,text,openSource,language,settle,source,runExample,fill,ui,idle,narrow}=inputMapControls(page,report);
    const task=(job,program,args={})=>lese({scope:'host-task',source:program,expectedJobId:job.id,arguments:{job:job.id,...args}});
    await wait(()=>evaluate('Boolean('+appState+'.activePath)&&!'+appState+'.isLoadingSource'),'first document opened');
    await settle();await language('en');
    let first,job;
    if(removing) {
      await click('#worldBrowserBtn');first=await select(gameId,game,'project');
      await click(review);await ready('.project-problem-source');job=(await state()).job;
      assert.deepEqual(job.selection,first.selection);
      assert.deepEqual(job.diagnostics.map(d=>d.code),['build_input_checkpoint_save_shared']);
      report.issue=job.diagnostics[0];
      assert.equal(report.issue.propertyPath,'/actions/2/keys/1');
      assert.equal(report.issue.sourcePath,map);assert.equal(report.issue.sourceRevision,version(before));
      const read=await task(job,'fn main(job: string) = studio.task.diagnostic(job_id: job, index: 0)');
      for (const k of ['code','sourcePath','propertyPath','sourceRevision','sourceRange']) assert.deepEqual(read[k],report.issue[k]);
      await click('.project-problem-source');await ready('#sourceDiagnosticPanel[data-status="exact"]');
      await ready('#sourceReviewFreeInput');
      assert.equal(await text('#sourceReviewFreeInput'),'Remove secondary key KeyS from pause');
      assert.equal(await evaluate(el('#sourceReviewAddInput')+'.checkVisibility()'),false);
    } else {
      await openSource(mapId,map);
    }
    assert.equal(await value(source),before);
    await capture(prefix+'-entry.png');
    if (route==='editor') {
      if(removing) {
        await click('#sourceReviewFreeInput');await ready('#inputMapCheck');
        await click('#inputMapClose');await ready('#sourceReviewFreeInput');
        assert.equal(report.dialogs.at(-1).message,'Discard unapplied input map changes?');
        assert.equal(await value(source),before);assert.deepEqual(await authors(),report.before);
        assert.equal(report.saves.length+report.applies.length,0);
        await click('#sourceReviewFreeInput');await ready('#inputMapCheck');
      } else {
        await click('#inputMapBtn');await fill('#inputMapActions','1');
        await fill('#inputMapKeyChoice','KeyT');await click('#inputMapAddKey');
      }
      assert.equal(await value('#inputMapName'),action);
      assert.deepEqual(await evaluate('Array.from('+el('#inputMapKeys')+'.options).map(k=>k.value)'),plan.keys);
      assert.equal(await evaluate(el('#inputMapCheckpointWarning')+'.hidden'),true);
      assert.equal(await value('#inputMapKeyChoice'),key);
      assert.equal(await evaluate(el('#inputMapPath')+'.checkVisibility()'),false);
      assert.equal(await evaluate(el('#inputMapType')+'.checkVisibility()'),false);
      assert.ok(await evaluate(el('#inputMapApply')+'.disabled'));
      await capture(prefix+'-prefilled.png');
      await click('#inputMapCheck');await ready('#inputMapApply');
      assert.equal(await evaluate('document.activeElement.id'),'inputMapReviewTitle');
      assert.ok(await evaluate(el('#inputMapReviewTitle')+'.checkVisibility()'));
      assert.ok(await evaluate(el('#inputMapBefore')+'.getBoundingClientRect().right<='+el('#inputMapAfter')+'.getBoundingClientRect().left'));
      assert.equal(await text('#inputMapBefore'),before);assert.equal(await text('#inputMapAfter'),expected);
      await capture(prefix+'-draft.png');
      for (const lang of ['zh-CN','ja','en']) {
        await narrow(lang,'#inputMapApply',prefix);
        assert.equal(await text('#inputMapSourcePath'),map);
        assert.equal(await evaluate(el('#inputMapPath')+'.checkVisibility()'),false);
        assert.equal(await text('#inputMapAfter'),expected);
        assert.equal(await evaluate(el('#inputMapApply')+'.disabled'),false);
      }
      await call('Emulation.clearDeviceMetricsOverride');
      assert.deepEqual(await authors(),report.before);await click('#inputMapApply');
      assert.equal(await value(source),expected);assert.deepEqual(await authors(),report.before);
      if(removing)assert.ok(await evaluate(el('#sourceReviewReturn')+'.disabled'));
      const save=()=>click('#docSaveBtn');
      if(removing)await save();
      else await page.duringIndexReply(save,async()=>{
        await wait(()=>report.saves[0]?.finished,'guarded save response');
        const world=el('#worldBrowserBtn');
        const busy=await evaluate('({ saving:'+appState+'.isSaving, rebuilding:'+appState+'.isRebuilding, disabled:'+world+'.disabled })');
        await evaluate(world+'.click()');
        report.duringIndex={ ...busy,opened:await evaluate(el('#worldBrowserDialog')+'.open') };
        await capture(prefix+'-index.png');
        assert.ok(busy.saving || busy.rebuilding);
        assert.equal(report.duringIndex.opened,false,JSON.stringify(report.duringIndex));
        assert.equal(busy.disabled,true);
      });
      await wait(()=>report.saves[0]?.finished,'guarded save');
      assert.deepEqual(report.saves.map(row=>[row.guarded,row.forced,row.status]),[[true,false,200]]);
      assert.deepEqual(report.applies,[]);
    } else {
      await click(ui('Btn'));await ready(ui('Run'));await fill(ui('Scope'),LESELANG_INPUT_BINDING_SCOPE);await ready(ui('Run'));
      const target={object_id:mapId,action_name:action}, edit={...target,key};
      const details=JSON.parse(await runExample('bindingInspect',target));
      assert.deepEqual(details.keys,plan.beforeKeys);assert.equal(details.sourceRevision,version(before));
      const preview=JSON.parse(await runExample(removing?'bindingRemovePreview':'bindingAddPreview',edit));
      assert.deepEqual(preview.beforeKeys,plan.beforeKeys);assert.deepEqual(preview.keys,plan.keys);
      assert.deepEqual(preview.sharedWith,removing?['save_checkpoint']:[]);
      assert.equal(preview.checkpointOverlap,false);
      assert.equal(preview.afterSourceRevision,version(expected));assert.ok(await evaluate(el(ui('Apply'))+'.disabled'));
      await runExample(removing?'bindingRemove':'bindingAdd',edit);await ready(ui('Apply'));
      assert.equal(await text(ui('ProposalContent')),before);assert.equal(await text(ui('ProposalChanges')),expected);
      assert.ok((await text(ui('Proposal'))).includes(action));
      await capture(prefix+'-draft.png');
      for (const lang of ['zh-CN','ja','en']) {
        await narrow(lang,ui('Apply'),prefix);
        assert.equal(await text(ui('ProposalChanges')),expected);
        assert.equal(await evaluate(el(ui('Apply'))+'.disabled'),false);
      }
      await call('Emulation.clearDeviceMetricsOverride');
      assert.deepEqual(await authors(),report.before);
      await click(ui('Apply'));await idle();await settle();
      assert.deepEqual(report.applies,[{fields:['proposalId'],status:200,finished:true}]);
      assert.deepEqual(report.saves,[]);
      assert.ok(await evaluate(el(ui('Apply'))+'.disabled'));
      await click(ui('Close'));await settle();
      if(removing)assert.equal(await value(source),expected);
    }
    assert.equal(await fs.readFile(file,'utf8'),expected);
    report.after=await authors();assert.deepEqual(report.after,{...report.before,[map]:version(expected)});
    if(removing) {
      await ready('#sourceReviewReturn');
      assert.equal(await evaluate(el('#sourceReviewFreeInput')+'.checkVisibility()'),false);
      const second=await commandFor(gameId,game,'project');
      await click('#sourceReviewReturn');await ready('#projectBuildReviewContinue');
      const {job:clean}=await state();assert.equal(clean.targetId,gameId);assert.equal(clean.previousPlanJobId,job.id);
      assert.deepEqual(clean.diagnostics,[]);assert.deepEqual(report.posts.map(row=>row.payload),[first,second]);
      report.changes=await task(clean,'fn main(job: string, prior: string) = studio.task.diagnostic_changes(job_id: job, previous_job_id: prior)',{prior:job.id});
      assert.deepEqual(report.changes.resolved,[0]);assert.equal(report.changes.currentCount,0);
    } else {
      await ready('#worldBrowserBtn');
      if(route==='editor') {
        assert.equal(await evaluate(el('#worldBrowserDialog')+'.open'),false);
        assert.equal(await evaluate(el('#worldBrowserBtn')+".getAttribute('aria-busy')"),'false');
      }
      await click('#worldBrowserBtn');
      const selection=await select(gameId,game,'project');
      await click(review);await ready('#projectBuildReviewContinue');
      const verified=(await state()).job;
      assert.equal(verified.status,'succeeded');assert.equal(verified.targetId,gameId);assert.deepEqual(verified.diagnostics,[]);
      assert.deepEqual(verified.selection,selection.selection);assert.deepEqual(report.posts.map(r=>r.payload),[selection]);
    }
    assert.deepEqual(await authors(),report.after);
    assert.equal(version(await fs.readFile(path.join(author,'.viento/workspace.json'))),result.before['.viento/workspace.json']);
    assert.deepEqual(report.errors,[]);assert.ok(report.dialogs.every(row=>row.accept));
    const saved=path.join(output,prefix+'-final');
    await fs.cp(sample,saved,{recursive:true});
    await fs.copyFile(file,path.join(saved,map));
    report.snapshot=await fingerprint(saved);
    assert.deepEqual(report.snapshot,{...result.before,[map]:version(expected)});
    await capture(prefix+'-rechecked.png');report.ok=true;
    console.log(prefix,action,key,'one change confirmed. No remaining warnings.');
  } catch(error) {
    report.failure=String(error.stack||error);
    if(page){await page.capture(prefix+'-failure.png').catch(()=>{});
      report.visible=await page.evaluate('document.body.innerText.slice(-1900)').catch(()=>'');}
    throw error;
  } finally {
    for(const close of cleanups.reverse())await close();
    await fs.rm(tmp,{recursive:true,force:true,maxRetries:5,retryDelay:100});
  }
}
try {
  for(const op of ['remove','add']) {
    for (const route of ['lese','editor']) await exercise(route,op);
    assert.deepEqual(result.cases[op+'-editor'].snapshot,result.cases[op+'-lese'].snapshot);
  }
  result.ok=true;
} finally {
  result.finishedAt=new Date().toISOString();result.after=await fingerprint(sample);
  if(JSON.stringify(result.before)!==JSON.stringify(result.after))result.ok=false;
  await fs.writeFile(path.join(output,'bindings.json'),json(result));
  assert.deepEqual(result.after,result.before);
}
