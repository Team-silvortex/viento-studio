// Carry a disposable blank-game author root through two independent editor
// paths. Only the temporary copy used for the conflict is edited externally.
import '../adapters/node-studio-core.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { inputMapControls } from './helpers/input-map-controls.mjs';
import { openBuildEditor, wait } from './helpers/world-build-browser.mjs';
import { readRegistry } from '../lib/workspace.mjs';
import { fingerprint } from './helpers/world-behavior-create-fixture.mjs';
import { inspectProjectInputMap } from '../../engine/project-input-map.mjs';
import { LESELANG_INPUT_SCOPE } from '../../engine/leselang-control.mjs';

const sourceRoot = process.env.VIENTO_REBIND_SOURCE, destination = process.env.VIENTO_REBIND_OUTPUT;
assert.ok(sourceRoot && destination, 'Supply a temporary author-final folder and new evidence folder.');
const sample = await fs.realpath(sourceRoot);
const output = path.resolve(destination);
assert.ok(sample.startsWith('/tmp/') && output.startsWith('/tmp/') && !output.startsWith(sample + '/') && sample !== output);
assert.equal(await fs.realpath(path.dirname(output)), path.dirname(output));
for (const f of await fs.readdir(sample, { recursive: true, withFileTypes: true })) assert.ok(f.isFile() || f.isDirectory());
await fs.mkdir(output, { mode: 0o700 });
const sha = s => createHash('sha256').update(s).digest('hex');
const file = 'documents/inputs/keyboard.json';
const initial = await fs.readFile(path.join(sample,file),'utf8');
const actions = inspectProjectInputMap(initial).actions;
const index = actions.findIndex(item => item.name === 'restart_game');
assert.ok(index >= 0); assert.deepEqual(actions[index].keys,['KeyR']);
assert.deepEqual(actions.filter(item=>item.keys.includes('KeyP')).map(item=>item.name),['pause']);
assert.ok(!actions.some(item=>item.keys.includes('KeyT')));
const expected = initial.replace('"KeyR"','"KeyT"');
assert.notEqual(initial,expected);
assert.equal(inspectProjectInputMap(expected).actions[index].keys[0],'KeyT');
const { id } = (await readRegistry(sample)).documents.find(d=>d.sourcePath===file);
const summary = { format:'viento-input-rebind-check', schemaVersion:1, ok:false, node:process.version,
  driverSha256:sha(await fs.readFile(fileURLToPath(import.meta.url))), startedAt:new Date().toISOString(),
  before:await fingerprint(sample), objectId:id, source:sha(initial), result:sha(expected), paths:{} };

async function exercise(route) {
  const report = summary.paths[route] = { ok:false, errors:[], dialogs:[], saves:[], applies:[], posts:[], screenshots:[], steps:[] };
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(),'viento-input-review-')), author = path.join(temporary,'author');
  const cleanups = [], fixture = { after(fn) { cleanups.push(fn); } };
  const location = path.join(author,file), step = message => { report.steps.push(message); console.log(route,message); };
  let page;
  try {
    await fs.cp(sample,author,{recursive:true});
    page = await openBuildEditor({ fixture,temporary,author,output,report,confirmDialog({type,message}) {
      const accept = type === 'confirm' && message === 'Loading an example replaces your current source and arguments draft. Continue?';
      report.dialogs.push({type,message,accept}); return accept;
    } });
    const { evaluate,ready,click,capture,authors,call } = page;
    const { el, state, language, text, value, fill, settle, source, openSource, narrow, ui, idle, runExample } = inputMapControls(page, report);
    const openMap = async () => {
      await openSource(id, file);
      await click('#inputMapBtn');await fill('#inputMapActions',String(index));
      assert.equal(await value('#inputMapName'),'restart_game');
    };
    async function keepGame() {
      assert.equal(await fs.readFile(location,'utf8'),expected);
      report.after = await authors();
      assert.deepEqual(Object.keys(report.before).sort(),Object.keys(report.after).sort());
      assert.deepEqual(Object.keys(report.after).filter(k=>report.after[k]!==report.before[k]),[file]);
      const dst = path.join(output,route+'-final');
      for (const name of Object.keys(report.after)) {
        const target = path.join(dst,name);
        assert.ok(target.startsWith(dst+'/'));
        await fs.mkdir(path.dirname(target),{recursive:true});
        await fs.copyFile(path.join(author,name),target);
      }
      assert.deepEqual(await fingerprint(dst),report.after);
    }
    // Opening the console before the initial document has loaded invalidates
    // its saved-World token. Confirm the actual map in the source editor first.
    await openMap(); await settle(); await language('en');
    assert.equal(await value(source),initial);
    if (route==='editor') {
      assert.ok(await evaluate(el('#inputMapRemoveKey')+'.disabled'));
      await fill('#inputMapKeyChoice','KeyP');
      assert.match(await text('#inputMapKeyUsage'),/pause/);
      for (const lang of ['ja','zh-CN','en']) {
        await narrow(lang,'#inputMapReplaceKey','replace');
        assert.match(await text('#inputMapKeyUsage'),/pause/);
        assert.equal(await value('#inputMapKeys'),'KeyR');
      }
      await call('Emulation.clearDeviceMetricsOverride');
      await fill('#inputMapKeyChoice','KeyT');
      await click('#inputMapReplaceKey');assert.equal(await value('#inputMapKeys'),'KeyT');
      assert.equal(await evaluate('document.activeElement.id'),'inputMapKeys');
      await click('#inputMapCheck');await ready('#inputMapApply');
      assert.equal(await text('#inputMapBefore'),initial);assert.equal(await text('#inputMapAfter'),expected);
      await evaluate(el('#inputMapReview')+".scrollIntoView({block:'center'})");await capture('editor-review.png');
      assert.deepEqual(await authors(),report.before);
      await click('#inputMapApply');assert.equal(await value(source),expected);
      assert.deepEqual(await authors(),report.before);
      await click('#docSaveBtn');
      await wait(()=>report.saves.length===1&&report.saves[0].finished,'ordinary Save response');
      await settle();
      assert.deepEqual(report.saves,[{source:'docs-standard/'+file,guarded:true,forced:false,status:200,finished:true}]);
      assert.deepEqual(report.applies,[]);await keepGame();
      await openMap();assert.equal(await value('#inputMapKeys'),'KeyT');await click('#inputMapClose');
      step('Shared-key warning in three languages, one replacement, full review, ordinary guarded Save and reopen.');
    } else {
      await click('#inputMapClose');
      await click(ui('Btn'));await ready(ui('Run'));await fill(ui('Scope'),LESELANG_INPUT_SCOPE);await ready(ui('Run'));
      report.runs=[];
      const run = (example,args) => runExample(example,{object_id:id,...args});
      assert.deepEqual(await run('inputActions',{}),actions.map(row=>row.name));
      assert.deepEqual(await run('inputKeys',{action_name:'restart_game'}),['KeyR']);
      assert.deepEqual(await run('inputUses',{key:'KeyP'}),['pause']);
      const change = {action_name:'restart_game',old_key:'KeyR',new_key:'KeyT'};
      const preview = JSON.parse(await run('inputPreview',change));
      assert.equal(preview.afterSourceRevision,'sha256:'+sha(expected));
      assert.equal(preview.sourceRange.propertyPath,'/actions/'+index+'/keys/0');
      assert.ok(await evaluate(el(ui('Apply'))+'.disabled'));
      await run('inputPropose',change);await ready(ui('Apply'));
      report.proposal=await text(ui('Proposal'));
      for (const part of ['restart_game','KeyR','KeyT',file,preview.sourceRange.propertyPath]) assert.ok(report.proposal.includes(part),part);
      await evaluate(el(ui('Proposal'))+".scrollIntoView({block:'center'})");await capture('lese-review.png');
      assert.deepEqual(await authors(),report.before);
      await click(ui('Apply'));await idle();await settle();
      assert.deepEqual(report.applies,[{fields:['proposalId'],status:200,finished:true}]);
      assert.deepEqual(report.saves,[]);await keepGame();
      assert.ok(await evaluate(el(ui('Apply'))+'.disabled'));
      step('Ran all five typed examples, then applied one reviewed command. Saved bytes match the editor.');
      await click(ui('Refresh'));await ready(ui('Run'));
      assert.deepEqual(await run('inputKeys',{action_name:'restart_game'}),['KeyT']);
      await run('inputPropose',{...change,old_key:'KeyT',new_key:'KeyP'});await ready(ui('Apply'));
      assert.match(await text(ui('Proposal')),/pause/);
      const external=expected.replace('"KeyT"','"KeyY"');
      await fs.writeFile(location,external);await click(ui('Apply'));await idle();
      assert.equal(report.applies.length,2);assert.equal(report.applies[1].status,409);
      assert.ok(await evaluate(el(ui('Apply'))+'.disabled && '+el(ui('Review'))+'.hidden'));
      assert.equal(await fs.readFile(location,'utf8'),external);
      report.conflict={expected:sha(expected),external:sha(external),kept:sha(await fs.readFile(location)),
        status:await text(ui('Status')),diagnostic:await text(ui('Diagnostic'))};
      assert.match(report.conflict.status, /project changed.*not saved/i);
      await capture('lese-conflict.png');
      step('A later approved change conflicted with an external edit. The other key survived and the proposal was retired.');
    }
    assert.deepEqual(report.posts,[]);assert.deepEqual(report.errors,[]);assert.ok(report.dialogs.every(x=>x.accept));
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
  assert.deepEqual(summary.paths.editor.after,summary.paths.lese.after);
  assert.equal(summary.paths.editor.workerSha256,summary.paths.lese.workerSha256);
  summary.ok=true;
} finally {
  summary.after=await fingerprint(sample);
  if (JSON.stringify(summary.after)!==JSON.stringify(summary.before)) summary.ok=false;
  summary.finishedAt=new Date().toISOString();
  await fs.writeFile(path.join(output,'browser.json'),JSON.stringify(summary,null,2)+'\n');
  assert.deepEqual(summary.after,summary.before);
}
