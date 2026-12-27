// Two disposable projects take the same route through the assembly editor
// and the Lese console. A final external edit exercises refusal separately.
import '../adapters/node-studio-core.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { openBuildEditor, wait } from './helpers/world-build-browser.mjs';
import { readRegistry } from '../lib/workspace.mjs';
import { fingerprint } from './helpers/world-behavior-create-fixture.mjs';
import { inputMapControls } from './helpers/input-map-controls.mjs';
import { inspectProjectInputMap } from '../../engine/project-input-map.mjs';
import { LESELANG_ASSEMBLY_INPUT_SCOPE } from '../../engine/leselang-control.mjs';
const sourceRoot = process.env.VIENTO_ASSEMBLY_INPUT_SOURCE, destination = process.env.VIENTO_ASSEMBLY_INPUT_OUTPUT;
assert.ok(sourceRoot && destination, 'Supply a temporary author-final folder and new evidence folder.');
const sample = await fs.realpath(sourceRoot);
const output = path.resolve(destination);
assert.ok(sample.startsWith('/tmp/') && output.startsWith('/tmp/') && !output.startsWith(sample + '/') && sample !== output);
assert.equal(await fs.realpath(path.dirname(output)), path.dirname(output));
for (const f of await fs.readdir(sample, { recursive: true, withFileTypes: true })) assert.ok(f.isFile() || f.isDirectory());
await fs.mkdir(output, { mode: 0o700 });
const sha = s => createHash('sha256').update(s).digest('hex');
const scenario = process.env.VIENTO_ASSEMBLY_INPUT_SCENARIO || 'courtyard';
assert.ok(['courtyard','checkpoint'].includes(scenario));
const checkpoint = scenario === 'checkpoint';
const original = checkpoint ? 'documents/inputs/shared.json' : 'documents/inputs/keyboard.json';
const file = checkpoint ? 'documents/inputs/checkpoint.json' : 'documents/inputs/alternate.json';
const game = checkpoint ? 'documents/projects/crossing.json' : 'documents/projects/game.json';
const initial = await fs.readFile(path.join(sample,original),'utf8');
const alternate = await fs.readFile(path.join(sample,file),'utf8');
assert.notEqual(initial, alternate);
assert.deepEqual(inspectProjectInputMap(alternate).actions, checkpoint ?
  [{ name:'save_checkpoint', keys:['KeyS'] },{ name:'continue_checkpoint', keys:['KeyC'] }] :
  [{ name:'pause', keys:['KeyP'] },{ name:'restart_game', keys:['KeyT'] }]);
const assembly = await fs.readFile(path.join(sample,game),'utf8');
const model = JSON.parse(assembly), registry = await readRegistry(sample);
const gameId = registry.documents.find(d => d.sourcePath === game).id;
const firstId = registry.documents.find(d => d.sourcePath === original).id;
const secondId = registry.documents.find(d => d.sourcePath === file).id;
assert.equal(model.inputMapId, secondId);
assert.notEqual(firstId,secondId);
const summary = { format:'viento-assembly-input-check', schemaVersion:2, scenario, ok:false, node:process.version,
  driverSha256:sha(await fs.readFile(fileURLToPath(import.meta.url))), startedAt:new Date().toISOString(),
  before:await fingerprint(sample), gameId, firstId, secondId, paths:{} };

async function exercise(route) {
  const report = summary.paths[route] = { ok:false, errors:[], dialogs:[], saves:[], applies:[], posts:[], screenshots:[], steps:[] };
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(),'viento-assembly-input-')), author = path.join(temporary,'author');
  const cleanups = [], fixture = { after(fn) { cleanups.push(fn); } };
  const location = path.join(author,game), step = message => { report.steps.push(message); console.log(route,message); };
  let page;
  try {
    await fs.cp(sample,author,{recursive:true});
    page = await openBuildEditor({ fixture,temporary,author,output,report,confirmDialog({type,message}) {
      const accept = type === 'confirm' && message === 'Loading an example replaces your current source and arguments draft. Continue?';
      report.dialogs.push({type,message,accept}); return accept;
    } });
    const { evaluate,ready,click,capture,call } = page;
    // Imported projects also carry a workspace identity. Keep it in all
    // round-trip comparisons, separately from generated editor state.
    const authors = async () => {
      const files = await page.authors();
      const name = '.viento/workspace.json';
      if (summary.before[name]) files[name] = 'sha256:'+sha(await fs.readFile(path.join(author,name)));
      return files;
    };
    report.before = await authors();
    const { el, state, language, text, value, fill, settle, source, openSource, narrow, ui, idle, runExample } = inputMapControls(page, report);
    await wait(()=>evaluate('Boolean('+state+'.activePath)&&!'+state+'.isLoadingSource'),'first document opened');
    await settle(); await language('en');
    assert.deepEqual(report.before,summary.before);
    const target = { assembly_object_id:gameId };
    const attachments = [firstId,null,secondId], originalSource = await fs.readFile(location,'utf8');
    const selected = current => JSON.parse(current).inputMapId ?? null;
    const read = () => fs.readFile(location,'utf8');
    const writes = () => report.posts.filter(row => row.payload.action==='assembly-save');
    const openAssembly = async () => {
      await click('#projectBuildBtn'); await click('#projectBuildAssembly'); await ready('#projectAssemblyCheck');
      if (await value('#projectAssemblyName')!==model.title) {
        await fill('#projectAssemblyDocuments',gameId); await click('#projectAssemblyLoad');
      }
      await wait(async()=> await value('#projectAssemblyName')===model.title,'saved assembly loaded');
      await ready('#projectAssemblyCheck');
      assert.equal(await value('#projectAssemblyEntry'),model.entrySceneId);
      assert.equal(await value('#projectAssemblyInputMap'),secondId);
    };
    const openConsole = async () => {
      await openSource(gameId,game); await settle();
      assert.equal(await value(source),await read());
      await click(ui('Btn')); await ready(ui('Run'));
      if (await value(ui('Scope'))!==LESELANG_ASSEMBLY_INPUT_SCOPE) {
        await fill(ui('Scope'),LESELANG_ASSEMBLY_INPUT_SCOPE); await ready(ui('Run'));
      }
    };
    report.runs=[]; report.edits=[]; report.comparisons=[];
    const inspect = async (selector,index) => {
      assert.equal(await evaluate(el(selector)+'.hidden'),false);
      const description=await text(selector);
      assert.match(description,/Key changes/);
      if (checkpoint) {
        assert.match(description,index===2?/separate checkpoint keys/:/both be unavailable/);
        assert.match(description,/save_checkpoint/);
        if (index===0) assert.match(description,/KeyS is also bound to pause\./);
      } else {
        assert.match(description,/restart_game/);
        if (index===0) assert.match(description,/KeyT → KeyR/);
      }
      report.comparisons.push(description);
      await evaluate(el(selector)+".scrollIntoView({block:'center'})");
    };
    if (route==='editor') await openAssembly();
    else {
      await openConsole();
      const list=(await runExample('assemblyList',{})).map(row=>JSON.parse(row));
      assert.ok(list.some(row=>row.id===gameId && row.path===game));
      const maps=(await runExample('assemblyMaps',{})).map(row=>JSON.parse(row));
      assert.deepEqual(maps.map(v=>v.id).sort(),[firstId,secondId].sort());
    }

    for (const [index,next] of attachments.entries()) {
      const before=await read(), previous=selected(before), baseline=await authors();
      const expected={...model,schemaVersion:next ? 2 : 1};
      if (next) expected.inputMapId=next; else delete expected.inputMapId;
      let reviewed;
      if (route==='editor') {
        assert.equal(await value('#projectAssemblyInputMap'),previous || '');
        await fill('#projectAssemblyInputMap',next || '');
        await click('#projectAssemblyCheck'); await ready('#projectAssemblySave');
        reviewed=await text('#projectAssemblySource');
        assert.deepEqual(JSON.parse(reviewed),expected);
        assert.deepEqual(await authors(),baseline);
        await inspect('#projectAssemblyInputImpact',index);
        const checks=report.posts.filter(row=>row.payload.action==='assembly-input-inspect');
        assert.equal(checks.length,index+1);
        assert.equal(checks[index].payload.inputMapId,next);
        assert.equal(checks[index].status,200);
        assert.equal(checks[index].payload.expectedVersion,'sha256:'+sha(before));
        await capture('form-'+index+'.png');
        await click('#projectAssemblySave');
        await wait(()=>writes().length===index+1&&writes()[index].finished,'assembly Save response');
        await wait(async()=> (await text('#projectAssemblyStatus')).startsWith('Assembly saved.'),'assembly save completed');
        const sent=writes()[index];
        assert.equal(sent.status,200);
        assert.equal(sent.payload.expectedVersion,'sha256:'+sha(before));
        assert.equal(sent.payload.documentId,gameId); assert.equal(sent.payload.content,reviewed);
      } else {
        const status=JSON.parse(await runExample('assemblyMap',target));
        assert.equal(status.inputMap?.id ?? null,previous); assert.equal(status.version,'sha256:'+sha(before));
        const args=next ? {...target,input_map_id:next} : target;
        const preview=JSON.parse(await runExample(next?'assemblyPreview':'assemblyUnlinkPreview',args));
        assert.equal(preview.previous?.id ?? null,previous); assert.equal(preview.next?.id ?? null,next);
        const rows=(await runExample(next?'assemblyChanges':'assemblyUnlinkChanges',args)).map(row=>JSON.parse(row));
        assert.equal(rows.length,preview.impact.rowCount);
        assert.equal(rows.filter(row=>row.changed).length,preview.impact.changeCount);
        assert.equal(rows.reduce((n,row)=>n+(row.changed?row.references:0),0),preview.impact.changedReferences);
        assert.equal(preview.impact.checkpoint,checkpoint?(index===2?'ready':'blocked'):'not-used');
        if (checkpoint) {
          const save=rows.find(row=>row.name==='save_checkpoint');
          assert.equal(save.references,1);
          assert.equal(save.status,['shared','missing','ready'][index]);
          if (index===0) {
            assert.deepEqual(save.before,save.after);
            assert.deepEqual(save.sharedKeys,[{key:'KeyS',action:'pause',additional:0}]);
          }
        } else assert.equal(rows.find(row=>row.name==='restart_game').references,1);
        assert.ok(await evaluate(el(ui('Apply'))+'.disabled'));
        await runExample(next?'assemblyPropose':'assemblyUnlink',args);
        await ready(ui('Apply'));
        assert.equal(await text(ui('ProposalContent')),before);
        reviewed=await text(ui('ProposalChanges'));
        assert.deepEqual(JSON.parse(reviewed),expected);assert.equal('sha256:'+sha(reviewed),preview.afterSourceRevision);
        assert.equal(await evaluate('document.activeElement.id'),'leselangControlReviewTitle');
        await inspect(ui('InputImpact'),index);
        await capture('lese-'+index+'.png');
        if (!next) {
          for (const lang of ['ja','zh-CN','en']) {
            await narrow(lang,ui('Apply'),'unlink');
            assert.equal(await text(ui('ProposalContent')),before);
            assert.equal(await text(ui('ProposalChanges')),reviewed);
            assert.equal(await evaluate(el(ui('Apply'))+'.disabled'),false);
          }
          await call('Emulation.clearDeviceMetricsOverride');
        }
        assert.deepEqual(await authors(),baseline);
        await click(ui('Apply')); await idle(); await settle();
        assert.equal(report.applies.length,index+1);
        assert.deepEqual(report.applies[index],{fields:['proposalId'],status:200,finished:true});
        assert.ok(await evaluate(el(ui('Apply'))+'.disabled'));
        await click(ui('Close')); await settle(); await openConsole();
      }
      assert.equal(await read(),reviewed);
      if (index===0) assert.equal(reviewed,originalSource.replace(secondId,firstId));
      const current=await authors();
      assert.deepEqual(Object.keys(current).sort(),Object.keys(baseline).sort());
      assert.deepEqual(Object.keys(current).filter(k=>current[k]!==baseline[k]),[game]);
      assert.equal(selected(reviewed),next);
      report.edits.push({previous,next,before:sha(before),after:sha(reviewed)});
      step(['Selected original layout','Unlinked both layouts','Restored alternate layout'][index]);
    }

    if (route==='editor') {
      assert.deepEqual(report.applies,[]);
      await click('#projectAssemblyClose'); await ready('#projectBuildPlan');
      assert.equal(await value('#projectBuildScene'),gameId);
      await click('#projectBuildAssembly'); await ready('#projectAssemblyCheck');
      await wait(async()=> await value('#projectAssemblyInputMap')===secondId,'final layout reloaded');
    } else {
      const last=JSON.parse(await runExample('assemblyMap',target));
      assert.equal(last.inputMap.id,secondId);
      assert.deepEqual(report.posts,[]);
    }
    assert.equal(await read(),originalSource);
    assert.deepEqual(report.saves,[]);
    report.after=await authors();
    assert.deepEqual(report.after,report.before);
    const dst = path.join(output,route+'-final');
    for (const name of Object.keys(report.after)) {
      const target = path.join(dst,name);
      assert.ok(target.startsWith(dst+'/'));
      await fs.mkdir(path.dirname(target),{recursive:true});
      await fs.copyFile(path.join(author,name),target);
    }
    assert.deepEqual(await fingerprint(dst),report.after);
    if (route==='lese') {
      await runExample('assemblyPropose',{...target,input_map_id:firstId});await ready(ui('Apply'));
      const related=path.join(author,original), external=initial.replace(checkpoint?'"KeyS"':'"KeyR"','"KeyY"');
      assert.notEqual(initial,external);
      await fs.writeFile(related,external);
      await click(ui('Apply'));await idle();
      assert.deepEqual(report.applies.at(-1),{fields:['proposalId'],status:409,finished:true});
      assert.equal(report.applies.length,4);assert.ok(await evaluate(el(ui('Apply'))+'.disabled'));
      assert.equal(await read(),originalSource);
      assert.equal(await fs.readFile(related,'utf8'),external);
      report.conflict={original:sha(initial),external:sha(external),kept:sha(await fs.readFile(related)),
        status:await text(ui('Status')),diagnostic:await text(ui('Diagnostic'))};
      assert.match(report.conflict.status,/project changed.*not saved/i);
      await capture('lese-conflict.png');
      step('A concurrent edit of the target map preserved the assembly and retired the stale proposal.');
    }
    assert.deepEqual(report.errors,[]); assert.ok(report.dialogs.every(x=>x.accept));
    report.ok=true;
  } catch(error) {
    report.failure=String(error?.stack||error);
    if(page){
      await page.capture(route+'-failure.png').catch(()=>{});
      report.visible=await page.evaluate('document.body.innerText.slice(-1800)').catch(()=>'');
    }
    throw error;
  } finally {
    for (const fn of cleanups.reverse()) await fn();
    await fs.rm(temporary,{recursive:true,force:true,maxRetries:12,retryDelay:80});
  }
}
try {
  await exercise('editor');await exercise('lese');
  assert.deepEqual(summary.paths.editor.edits,summary.paths.lese.edits);
  assert.deepEqual(summary.paths.editor.comparisons,summary.paths.lese.comparisons);
  assert.equal(summary.paths.editor.workerSha256,summary.paths.lese.workerSha256);
  summary.ok=true;
} finally {
  summary.after=await fingerprint(sample);
  if (JSON.stringify(summary.after)!==JSON.stringify(summary.before)) summary.ok=false;
  summary.finishedAt=new Date().toISOString();
  await fs.writeFile(path.join(output,'browser.json'),JSON.stringify(summary,null,2)+'\n');
  assert.deepEqual(summary.after,summary.before);
}
