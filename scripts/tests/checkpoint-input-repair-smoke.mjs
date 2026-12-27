// Use an isolated Sky Crossing layout with KeyS on two actions. The
// authored repair is one literal replacement on the secondary action.
import '../adapters/node-studio-core.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { readRegistry } from '../lib/workspace.mjs';
import { openBuildEditor, wait } from './helpers/world-build-browser.mjs';
import { fingerprint, json } from './helpers/world-behavior-create-fixture.mjs';
import { inputMapControls } from './helpers/input-map-controls.mjs';
import { LESELANG_INPUT_SCOPE } from '../../engine/leselang-control.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const sample = await fs.realpath(process.env.VIENTO_CHECKPOINT_INPUT_SAMPLE);
const output = path.resolve(process.env.VIENTO_CHECKPOINT_REPAIR_OUTPUT);
assert.ok(sample.startsWith('/tmp/') && output.startsWith('/tmp/') && !output.startsWith(sample+'/') && sample!==output);
assert.equal(await fs.realpath(path.dirname(output)),path.dirname(output));
for (const entry of await fs.readdir(sample,{recursive:true,withFileTypes:true})) assert.ok(entry.isFile() || entry.isDirectory());
const game = 'documents/projects/crossing.json', map = 'documents/inputs/shared.json';
const { documents } = await readRegistry(sample);
const gameId = documents.find(row=>row.sourcePath===game).id;
const mapId = documents.find(row=>row.sourcePath===map).id;
const raw = await fs.readFile(path.join(sample,map),'utf8');
const oldKey = '"KeyS"', newKey = '"KeyT"', at = raw.lastIndexOf(oldKey);
assert.ok(at>raw.indexOf('"pause"') && raw.indexOf(oldKey)!==at);
const expected = raw.slice(0,at)+newKey+raw.slice(at+oldKey.length);
const result = { format:'viento-checkpoint-input-repair',schemaVersion:1,ok:false,node:process.version,
  driverSha256:hash(await fs.readFile(fileURLToPath(import.meta.url))),startedAt:new Date().toISOString(),
  gameId,mapId,before:await fingerprint(sample),routes:{} };
await fs.mkdir(output,{mode:0o700});

async function exercise(route) {
  const temporary=await fs.mkdtemp(path.join(os.tmpdir(),'viento-checkpoint-repair-'));
  const author=path.join(temporary,'author'), location=path.join(author,map);
  const report=result.routes[route]={ok:false,errors:[],dialogs:[],posts:[],saves:[],applies:[],runs:[],screenshots:[]};
  const cleanups=[], fixture={after:fn=>cleanups.push(fn)};
  let page;
  try {
    await fs.cp(sample,author,{recursive:true});
    assert.deepEqual(await fingerprint(author),result.before);
    const file=path.join(author,game), assembly=await fs.readFile(file,'utf8');
    const linked=assembly.replace(JSON.parse(assembly).inputMapId,mapId);
    assert.notEqual(linked,assembly);
    await fs.writeFile(file,linked);
    page=await openBuildEditor({fixture,temporary,author,output,report,confirmDialog({type,message}){
      const accept=type==='confirm' && message==='Loading an example replaces your current source and arguments draft. Continue?';
      report.dialogs.push({type,message,accept});return accept;
    }});
    const { select,click,review,ready,state,lese,evaluate,call,authors,commandFor,capture }=page;
    const { el,language,fill,text,ui,settle,idle,runExample,state:appState }=inputMapControls(page,report);
    const task=(job,source,args={})=>lese({scope:'host-task',expectedJobId:job.id,arguments:{job:job.id,...args},source});
    await wait(()=>evaluate('Boolean('+appState+'.activePath)&&!'+appState+'.isLoadingSource'),'first document opened');
    await settle();await language('en');await click('#worldBrowserBtn');
    const first=await select(gameId,game,'project');
    await click(review);await ready('.project-problem-source');
    const { job }=await state();
    assert.deepEqual(job.selection,first.selection);
    assert.equal(job.status,'succeeded',json(job.diagnostics));
    assert.deepEqual(job.diagnostics.map(row=>row.code),['build_input_checkpoint_save_shared']);
    const [issue]=job.diagnostics;
    assert.equal(issue.severity,'warning');assert.equal(issue.sourcePath,map);
    assert.equal(issue.propertyPath,'/actions/2/keys/1');assert.equal(issue.sourceRevision,'sha256:'+hash(raw));
    assert.equal(issue.sourceRange.exact,true);
    assert.equal(issue.sourceRange.start,at);assert.equal(issue.sourceRange.end,at+oldKey.length);
    report.issue=issue;
    const native=await task(job,'fn main(job: string) = studio.task.diagnostic(job_id: job, index: 0)');
    for (const key of ['code','severity','sourcePath','propertyPath','sourceRange','sourceRevision']) assert.deepEqual(native[key],issue[key]);
    report.verifiedDiagnostic=native;
    await capture(route+'-warning.png');await click('.project-problem-source');
    await ready('#sourceDiagnosticPanel[data-status="exact"]');
    await wait(()=>evaluate("(()=>{const e=document.querySelector('#docSourceEditor');return document.activeElement===e"
      +" && e.selectionStart==="+at+" && e.selectionEnd==="+(at+oldKey.length)+"})()"),'secondary shortcut selected');
    await capture(route+'-selection.png');
    assert.deepEqual(await authors(),report.before);
    if (route==='editor') {
      await call('Input.insertText',{text:newKey});
      assert.equal(await evaluate(el('#sourceReviewReturn')+'.disabled'),true);
      await click('#docSaveBtn');
      await wait(()=>report.saves[0]?.finished,'guarded save');
      assert.deepEqual(report.saves.map(s=>[s.guarded,s.forced,s.status]),[[true,false,200]]);
      assert.deepEqual(report.applies,[]);
    } else {
      await click(ui('Btn'));await ready(ui('Run'));await fill(ui('Scope'),LESELANG_INPUT_SCOPE);await ready(ui('Run'));
      const run=(name,args)=>runExample(name,{object_id:mapId,...args});
      assert.deepEqual(await run('inputUses',{key:'KeyS'}),['save_checkpoint','pause']);
      const change={action_name:'pause',old_key:'KeyS',new_key:'KeyT'};
      const preview=JSON.parse(await run('inputPreview',change));
      assert.equal(preview.afterSourceRevision,'sha256:'+hash(expected));
      assert.equal(preview.sourceRange.propertyPath,issue.propertyPath);
      assert.ok(await evaluate(el(ui('Apply'))+'.disabled'));
      await run('inputPropose',change);await ready(ui('Apply'));
      assert.ok((await text(ui('Proposal'))).includes(issue.propertyPath));
      assert.deepEqual(await authors(),report.before);
      await capture(route+'-proposal.png');
      if (route==='later') {
        const external=expected.replace('"KeyT"','"KeyY"');
        assert.notEqual(external,expected);
        await page.duringAppliedReply(()=>click(ui('Apply')),async()=>{
          assert.equal(await fs.readFile(location,'utf8'),expected);
          await fs.writeFile(location,external);
        });
        await idle();await settle();
        assert.deepEqual(report.applies,[{fields:['proposalId'],status:200,finished:true}]);
        assert.deepEqual(report.saves,[]);
        assert.ok(await evaluate(el(ui('Apply'))+'.disabled'));
        report.conflict={status:await text(ui('Status')),diagnostic:await text(ui('Diagnostic')),
          before:hash(raw),committed:hash(expected),external:hash(external)};
        assert.match(report.conflict.status,/saved.*refresh.*(again|reapply)/i);
        assert.match(report.conflict.diagnostic,/source or editing session changed/i);
        await capture('later-retained.png');
        await click(ui('Close'));await settle();
        assert.equal(await evaluate(el('#docSourceEditor')+'.value'),raw);
        assert.equal(await evaluate(el('#sourceReviewReturn')+'.checkVisibility()'),false);
        assert.equal(await fs.readFile(location,'utf8'),external);
        report.after=await authors();
        assert.deepEqual(report.after,{...report.before,[map]:'sha256:'+hash(external)});
        assert.deepEqual(report.posts.map(p=>p.payload),[first]);
        assert.deepEqual(report.errors,[]);assert.ok(report.dialogs.every(row=>row.accept));
        report.ok=true;
        console.log(route,'Kept the editor text and later disk edit separate, with a single committed apply.');
        return;
      }
      await click(ui('Apply'));await idle();await settle();
      assert.deepEqual(report.applies,[{fields:['proposalId'],status:200,finished:true}]);
      assert.deepEqual(report.saves,[]);
      await click(ui('Close'));await settle();
    }
    assert.equal(await fs.readFile(location,'utf8'),expected);
    assert.equal(await fs.readFile(file,'utf8'),linked);
    report.after=await authors();
    assert.deepEqual(report.after,{...report.before,[map]:'sha256:'+hash(expected)});
    await ready('#sourceReviewReturn');
    const second=await commandFor(gameId,game,'project');
    assert.notEqual(first.selection.revision,second.selection.revision);
    await click('#sourceReviewReturn');await ready('#projectBuildReviewContinue');
    const { job:clean }=await state();
    assert.equal(clean.status,'succeeded',json(clean.diagnostics));
    assert.equal(clean.previousPlanJobId,job.id);assert.equal(clean.targetId,gameId);
    assert.deepEqual(report.posts.map(p=>p.payload),[first,second]);assert.deepEqual(clean.diagnostics,[]);
    report.changes=await task(clean,'fn main(job: string, prior: string) = studio.task.diagnostic_changes(job_id: job, previous_job_id: prior)',{prior:job.id});
    assert.deepEqual(report.changes.resolved,[0]);assert.equal(report.changes.currentCount,0);
    assert.deepEqual(await authors(),report.after);
    assert.equal('sha256:'+hash(await fs.readFile(path.join(author,'.viento/workspace.json'))),result.before['.viento/workspace.json']);
    await capture(route+'-rechecked.png');
    assert.deepEqual(report.errors,[]);assert.ok(report.dialogs.every(row=>row.accept));
    report.ok=true;
    console.log(route,'Reviewed the warning, repaired the second shortcut and resolved it on the original assembly.');
  } catch (error) {
    report.failure=String(error.stack||error);
    if (page) {
      await page.capture(route+'-failure.png').catch(()=>{});
      report.visible=await page.evaluate('document.body.innerText.slice(-1600)').catch(()=>'');
    }
    throw error;
  } finally {
    for (const cleanup of cleanups.reverse()) await cleanup();
    await fs.rm(temporary,{recursive:true,force:true,maxRetries:5,retryDelay:100});
  }
}
try {
  await exercise('editor');await exercise('lese');await exercise('later');
  assert.deepEqual(result.routes.editor.after,result.routes.lese.after);
  assert.equal(result.routes.editor.workerSha256,result.routes.lese.workerSha256);
  result.ok=true;
} finally {
  result.after=await fingerprint(sample);result.finishedAt=new Date().toISOString();
  if (JSON.stringify(result.before)!==JSON.stringify(result.after)) result.ok=false;
  await fs.writeFile(path.join(output,'repair.json'),json(result));
  assert.deepEqual(result.after,result.before);
}
