// Restore a missing action from a real saved plan warning on a temporary
// Sky Crossing import. The ordinary map form and Lese must agree byte-for-byte.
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
import { LESELANG_INPUT_ACTION_SCOPE } from '../../engine/leselang-control.mjs';
import { planInputAction } from '../../engine/input-map-action.mjs';

const sample=await fs.realpath(process.env.VIENTO_CHECKPOINT_INPUT_SOURCE);
const output=path.resolve(process.env.VIENTO_CHECKPOINT_ACTION_OUTPUT);
assert.ok(sample.startsWith('/tmp/') && output.startsWith('/tmp/') && !output.startsWith(sample+'/') && sample!==output);
assert.equal(await fs.realpath(path.dirname(output)),path.dirname(output));
for (const f of await fs.readdir(sample,{recursive:true,withFileTypes:true})) assert.ok(f.isFile() || f.isDirectory());
const game='documents/projects/crossing.json', map='documents/inputs/checkpoint.json';
const {documents}=await readRegistry(sample);
const gameId=documents.find(row=>row.sourcePath===game).id, mapId=documents.find(row=>row.sourcePath===map).id;
const full=JSON.parse(await fs.readFile(path.join(sample,map),'utf8'));
assert.deepEqual(full.actions,[{name:'save_checkpoint',keys:['KeyS']},{name:'continue_checkpoint',keys:['KeyC']}]);
const result={format:'viento-checkpoint-action-check',schemaVersion:1,ok:false,node:process.version,
  driverVersion:version(await fs.readFile(fileURLToPath(import.meta.url))),startedAt:new Date().toISOString(),
  before:await fingerprint(sample),gameId,mapId,cases:{}};
await fs.mkdir(output,{mode:0o700});

async function exercise(route,missing) {
  const {name:action,keys:[usual]}=full.actions[missing];
  const competing=missing===1, key=competing?'KeyA':usual;
  const actions=full.actions.filter(row=>row.name!==action);
  if (competing) actions.push({name:'menu',keys:['KeyP',usual]});
  const before=json({...full,actions}), expected=planInputAction(before,action,key).after;
  const prefix=(missing?'continue':'save')+'-'+route;
  const report=result.cases[prefix]={ok:false,action,key,errors:[],dialogs:[],posts:[],saves:[],applies:[],runs:[],screenshots:[]};
  const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'viento-missing-key-')),author=path.join(tmp,'author');
  const cleanups=[],fixture={after:fn=>cleanups.push(fn)};
  let page;
  try {
    await fs.cp(sample,author,{recursive:true});assert.deepEqual(await fingerprint(author),result.before);
    const file=path.join(author,map);await fs.writeFile(file,before);
    page=await openBuildEditor({fixture,temporary:tmp,author,output,report,confirmDialog({type,message}){
      const accept=type==='confirm' && ['Loading an example replaces your current source and arguments draft. Continue?',
        'Discard unapplied input map changes?'].includes(message);
      report.dialogs.push({type,message,accept});return accept;
    }});
    const {select,review,click,evaluate,capture,ready,authors,state,lese,commandFor,call}=page;
    const {el,state:appState,value,text,language,settle,source,runExample,fill,ui,idle,narrow}=inputMapControls(page,report);
    const task=(job,program,args={})=>lese({scope:'host-task',source:program,expectedJobId:job.id,arguments:{job:job.id,...args}});
    await wait(()=>evaluate('Boolean('+appState+'.activePath)&&!'+appState+'.isLoadingSource'),'first document opened');
    await settle();await language('en');await click('#worldBrowserBtn');
    const first=await select(gameId,game,'project');await click(review);await ready('.project-problem-source');
    const {job}=await state();
    assert.deepEqual(job.selection,first.selection);assert.equal(job.status,'succeeded');
    const code=missing?'build_input_checkpoint_continue_missing':'build_input_checkpoint_save_missing';
    assert.deepEqual(job.diagnostics.map(d=>d.code),[code]);
    const [issue]=job.diagnostics;report.issue=issue;
    assert.equal(issue.propertyPath,'/actions');assert.equal(issue.sourcePath,map);assert.equal(issue.sourceRevision,version(before));
    const read=await task(job,'fn main(job: string) = studio.task.diagnostic(job_id: job, index: 0)');
    for(const k of ['code','sourcePath','propertyPath','sourceRevision','sourceRange'])assert.deepEqual(read[k],issue[k]);
    await click('.project-problem-source');await ready('#sourceDiagnosticPanel[data-status="exact"]');
    await ready('#sourceReviewAddInput');
    assert.equal(await value(source),before);
    assert.equal(await text('#sourceReviewAddInput'),'Add '+action+' ('+key+')');
    await capture(prefix+'-entry.png');
    if (route==='editor') {
      await click('#sourceReviewAddInput');await ready('#inputMapCheck');
      await click('#inputMapClose');await ready('#sourceReviewAddInput');
      assert.equal(report.dialogs.at(-1).message,'Discard unapplied input map changes?');
      assert.equal(await value(source),before);assert.deepEqual(await authors(),report.before);
      assert.equal(report.saves.length+report.applies.length,0);
      await click('#sourceReviewAddInput');await ready('#inputMapCheck');
      assert.equal(await value('#inputMapName'),action);assert.equal(await value('#inputMapKeys'),key);
      assert.equal(await value('#inputMapKeyChoice'),key);
      assert.equal(await text('#inputMapSourcePath'),map);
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
      assert.ok(await evaluate(el('#sourceReviewReturn')+'.disabled'));
      await click('#docSaveBtn');await wait(()=>report.saves[0]?.finished,'guarded save');
      assert.deepEqual(report.saves.map(row=>[row.guarded,row.forced,row.status]),[[true,false,200]]);
      assert.deepEqual(report.applies,[]);
    } else {
      await click(ui('Btn'));await ready(ui('Run'));await fill(ui('Scope'),LESELANG_INPUT_ACTION_SCOPE);await ready(ui('Run'));
      const target={object_id:mapId,action_name:action}, edit={...target,key};
      const hint=JSON.parse(await runExample('actionSuggest',target));
      assert.equal(hint.key,key);assert.equal(hint.reason,null);
      const preview=JSON.parse(await runExample('actionPreview',edit));
      assert.equal(preview.sourceRevision,version(before));assert.equal(preview.afterSourceRevision,version(expected));
      assert.equal(preview.sharedActionCount,0);assert.ok(await evaluate(el(ui('Apply'))+'.disabled'));
      await runExample('actionPropose',edit);await ready(ui('Apply'));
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
      assert.equal(await value(source),expected);
    }
    await ready('#sourceReviewReturn');
    assert.equal(await evaluate(el('#sourceReviewAddInput')+'.checkVisibility()'),false);
    assert.equal(await fs.readFile(file,'utf8'),expected);
    report.after=await authors();assert.deepEqual(report.after,{...report.before,[map]:version(expected)});
    const second=await commandFor(gameId,game,'project');
    await click('#sourceReviewReturn');await ready('#projectBuildReviewContinue');
    const {job:clean}=await state();assert.equal(clean.targetId,gameId);assert.equal(clean.previousPlanJobId,job.id);
    assert.deepEqual(clean.diagnostics,[]);assert.deepEqual(report.posts.map(row=>row.payload),[first,second]);
    report.changes=await task(clean,'fn main(job: string, prior: string) = studio.task.diagnostic_changes(job_id: job, previous_job_id: prior)',{prior:job.id});
    assert.deepEqual(report.changes.resolved,[0]);assert.equal(report.changes.currentCount,0);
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
  for(const missing of [0,1]) {
    for(const route of ['lese','editor']) await exercise(route,missing);
    const id=missing?'continue-':'save-';
    assert.deepEqual(result.cases[id+'lese'].after,result.cases[id+'editor'].after);
  }
  result.ok=true;
} finally {
  result.finishedAt=new Date().toISOString();result.after=await fingerprint(sample);
  if(JSON.stringify(result.before)!==JSON.stringify(result.after))result.ok=false;
  await fs.writeFile(path.join(output,'actions.json'),json(result));
  assert.deepEqual(result.after,result.before);
}
