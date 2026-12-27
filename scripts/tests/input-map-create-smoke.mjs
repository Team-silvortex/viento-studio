// Start from a disposable saved game. A second map is a separate document
// until the author explicitly reopens, reviews and saves the assembly.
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
import { LESELANG_INPUT_CREATE_SCOPE, LESELANG_INPUT_SCOPE } from '../../engine/leselang-control.mjs';
const sourceRoot = process.env.VIENTO_CREATE_MAP_SOURCE, destination = process.env.VIENTO_CREATE_MAP_OUTPUT;
assert.ok(sourceRoot && destination, 'Supply a temporary author-final folder and new evidence folder.');
const sample = await fs.realpath(sourceRoot);
const output = path.resolve(destination);
assert.ok(sample.startsWith('/tmp/') && output.startsWith('/tmp/') && !output.startsWith(sample + '/') && sample !== output);
assert.equal(await fs.realpath(path.dirname(output)), path.dirname(output));
for (const f of await fs.readdir(sample, { recursive: true, withFileTypes: true })) assert.ok(f.isFile() || f.isDirectory());
await fs.mkdir(output, { mode: 0o700 });
const sha = s => createHash('sha256').update(s).digest('hex');
const original = 'documents/inputs/keyboard.json', file = 'documents/inputs/alternate.json';
const game = 'documents/projects/game.json';
const initial = await fs.readFile(path.join(sample,original),'utf8');
const expected = initial.replace('"KeyR"','"KeyT"');
const actions = [{ name:'pause', keys:['KeyP'] },{ name:'restart_game', keys:['KeyT'] }];
assert.notEqual(initial, expected);
assert.deepEqual(inspectProjectInputMap(expected).actions, actions);
const assembly = await fs.readFile(path.join(sample,game),'utf8');
const model = JSON.parse(assembly), registry = await readRegistry(sample);
const gameId = registry.documents.find(d => d.sourcePath === game).id;
assert.equal(registry.documents.find(d => d.sourcePath === original).id, model.inputMapId);
assert.equal(registry.documents.some(d => d.sourcePath === file),false);
const summary = { format:'viento-input-map-creation-check', schemaVersion:1, ok:false, node:process.version,
  driverSha256:sha(await fs.readFile(fileURLToPath(import.meta.url))), startedAt:new Date().toISOString(),
  before:await fingerprint(sample), gameId, originalId:model.inputMapId, expected:sha(expected), paths:{} };

async function exercise(route) {
  const report = summary.paths[route] = { ok:false, errors:[], dialogs:[], saves:[], applies:[], posts:[], screenshots:[], steps:[] };
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(),'viento-new-input-')), author = path.join(temporary,'author');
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
    await wait(()=>evaluate('Boolean('+state+'.activePath)&&!'+state+'.isLoadingSource'),'first document opened');
    await settle(); await language('en');
    assert.deepEqual(report.before,summary.before);
    const mapRecord = async () => (await readRegistry(author)).documents.find(item => item.sourcePath === file);
    const openAssembly = async () => {
      await click('#projectBuildBtn'); await click('#projectBuildAssembly');
      await ready('#projectAssemblyCheck');
      if (await value('#projectAssemblyInputMap') !== model.inputMapId) {
        await fill('#projectAssemblyDocuments',gameId); await click('#projectAssemblyLoad');
        await wait(async()=>await value('#projectAssemblyInputMap')===model.inputMapId, 'saved input selection');
      }
      await ready('#projectAssemblyCheck');
      assert.equal(await value('#projectAssemblyName'),model.title);
      assert.equal(await value('#projectAssemblyEntry'),model.entrySceneId);
    };
    if (route === 'editor') {
      await openAssembly();
      await click('#projectAssemblyCreateInputMap'); await ready('#inputMapCheck');
      await fill('#inputMapPath',file,'input'); await fill('#inputMapType','document');
      for (const [index, row] of actions.entries()) {
        if (index) await click('#inputMapAddAction');
        await fill('#inputMapName',row.name,'input');
        await fill('#inputMapKeyChoice',row.keys[0]);
        await click('#inputMapReplaceKey');
        assert.equal(await value('#inputMapKeys'),row.keys[0]);
      }
      await click('#inputMapCheck'); await ready('#inputMapApply');
      assert.equal(await text('#inputMapAfter'), expected);
      await capture('form-create.png');
      await click('#inputMapApply');
      await wait(()=>evaluate(state+'.isCreating'), 'new map in source editor');
      assert.equal(await value(source), expected);
      assert.deepEqual(await authors(), report.before);
      await click('#docSaveBtn');
      await wait(()=>report.saves.length===1 && report.saves[0].finished,'new map Save response');
      await settle();
      assert.deepEqual(report.saves,[{ source:file, guarded:false, forced:false, create:true, status:200, finished:true }]);
      assert.deepEqual(report.applies,[]);
      await click('#assemblyInputMapReturn');
      await ready('#projectAssemblyCheck');
      step('Held the saved assembly, created an input map with two actions, saved and returned.');
    } else {
      // Finish the initial document switch before asking for a saved-World catalog.
      // A source that opens later invalidates the previous token by design.
      await openSource(model.inputMapId,original);
      await settle();
      assert.equal(await value(source),initial);
      await click(ui('Btn')); await ready(ui('Run'));
      await fill(ui('Scope'),LESELANG_INPUT_CREATE_SCOPE); await ready(ui('Run'));
      report.runs=[];
      const info = JSON.parse(await runExample('mapSetup',{}));
      assert.equal(info.documentRoot,'documents');
      assert.ok((await runExample('mapTypes',{})).map(v => JSON.parse(v)).some(t => t.id==='document'));
      const keys = await runExample('mapKeys',{});
      assert.ok(keys.includes('KeyP') && keys.includes('KeyT'));
      const input = { document_type:'document', source_path:file, actions_json:JSON.stringify(actions) };
      const preview = JSON.parse(await runExample('mapPreview',input));
      assert.equal(preview.sourceRevision,'sha256:'+sha(expected));
      assert.equal(preview.actionCount,2); assert.deepEqual(preview.sharedKeys,[]);
      assert.ok(await evaluate(el(ui('Apply'))+'.disabled'));
      await runExample('mapPropose',input); await ready(ui('Apply'));
      assert.equal(await text(ui('ProposalContent')),expected);
      const changes = JSON.parse(await text(ui('ProposalChanges')));
      assert.equal(changes.length,1); assert.equal(changes[0].kind,'object.create');
      assert.equal(changes[0].sourcePath,file); assert.equal(changes[0].afterText,expected);
      assert.deepEqual(changes[0].record.relations,[]); assert.deepEqual(changes[0].record.assetBindings,[]);
      report.proposal = changes[0];
      assert.equal(await evaluate('document.activeElement.id'),'leselangControlReviewTitle');
      await capture('lese-create.png');
      for (const lang of ['ja','zh-CN','en']) {
        await narrow(lang,ui('Apply'),'create');
        const reviewVisible = await evaluate('(()=>{const node='+el(ui('ReviewTitle'))+',rect=node.getBoundingClientRect(),'+
          'container=node.closest(".leselang-control-body").getBoundingClientRect();return rect.top>=container.top && rect.bottom<=container.bottom;})()');
        assert.ok(reviewVisible,'Review visible with ' + lang);
        assert.equal(await text(ui('ProposalContent')),expected);
        assert.equal(await evaluate(el(ui('Apply'))+'.disabled'),false);
      }
      await call('Emulation.clearDeviceMetricsOverride');
      assert.deepEqual(await authors(),report.before);
      await click(ui('Apply')); await idle(); await settle();
      assert.deepEqual(report.applies,[{fields:['proposalId'],status:200,finished:true}]);
      assert.deepEqual(report.saves,[]);
      assert.ok(await evaluate(el(ui('Apply'))+'.disabled'));
      await fill(ui('Scope'), LESELANG_INPUT_SCOPE); await ready(ui('Run'));
      const object_id = report.proposal.objectId;
      assert.deepEqual(await runExample('inputActions',{ object_id }), ['pause','restart_game']);
      assert.deepEqual(await runExample('inputKeys',{ object_id,action_name:'restart_game' }), ['KeyT']);
      assert.equal(report.applies.length,1);
      await click(ui('Close'));
      await settle();
      assert.equal(await value(source),initial);
      await openAssembly();
      step('Ran all five Lese examples, reviewed a new map in three languages and approved just that document.');
    }

    const record = await mapRecord();
    assert.ok(record && record.documentType==='document' && record.id!==model.inputMapId);
    if (report.proposal) assert.equal(record.id,report.proposal.objectId);
    report.newId = record.id;
    assert.equal(await fs.readFile(location,'utf8'),expected);
    report.beforeAttach = await authors();
    const recordPath = 'metadata/documents/'+record.id+'.json';
    assert.deepEqual(Object.keys(report.beforeAttach).filter(k => report.before[k]!==report.beforeAttach[k]).sort(),[file,recordPath]);
    for (const [name,digest] of Object.entries(report.before)) assert.equal(report.beforeAttach[name],digest,name);
    assert.equal(await value('#projectAssemblyInputMap'),model.inputMapId);
    assert.equal(await evaluate(el('#projectAssemblySave')+'.disabled'),true);
    await fill('#projectAssemblyInputMap',record.id);
    assert.equal(await value('#projectAssemblyInputMap'),record.id);
    await click('#projectAssemblyCheck');await ready('#projectAssemblySave');
    const checked = await text('#projectAssemblySource');
    assert.equal(checked,assembly.replace(model.inputMapId,record.id));
    assert.deepEqual(JSON.parse(checked),{...model,inputMapId:record.id});
    assert.deepEqual(await authors(),report.beforeAttach);
    await evaluate(el('#projectAssemblySource')+".scrollIntoView({block:'center'})");
    await capture(route+'-attach.png');
    await click('#projectAssemblySave');
    const writes = () => report.posts.filter(row => row.payload.action==='assembly-save');
    await wait(()=>writes().length===1&&writes()[0].finished,'assembly Save response');
    await wait(async()=> (await text('#projectAssemblyStatus')).startsWith('Assembly saved.'),'assembly save completed');
    assert.equal(writes()[0].status,200);
    assert.equal(writes()[0].payload.documentId,gameId);
    assert.equal(writes()[0].payload.expectedVersion,'sha256:'+sha(assembly));
    assert.equal(writes()[0].payload.content,checked);
    assert.equal(await fs.readFile(path.join(author,game),'utf8'),checked);
    assert.equal(await fs.readFile(path.join(author,original),'utf8'),initial);
    report.after = await authors();
    assert.deepEqual(Object.keys(report.after).sort(),Object.keys(report.beforeAttach).sort());
    assert.deepEqual(Object.keys(report.after).filter(k => report.beforeAttach[k]!==report.after[k]),[game]);
    await click('#projectAssemblyClose'); await ready('#projectBuildPlan');
    assert.equal(await value('#projectBuildScene'),gameId);
    await click('#projectBuildAssembly'); await ready('#projectAssemblyCheck');
    if (await value('#projectAssemblyInputMap')!==record.id) {
      await fill('#projectAssemblyDocuments',gameId); await click('#projectAssemblyLoad');
    }
    await wait(async()=>await value('#projectAssemblyInputMap')===record.id,'saved alternate map reloaded');
    assert.equal(await value('#projectAssemblyEntry'),model.entrySceneId);
    assert.deepEqual(await authors(),report.after);
    assert.ok(report.posts.every(row => ['assembly-list','assembly-load','assembly-input-inspect','assembly-save'].includes(row.payload.action)));
    assert.deepEqual(report.errors,[]); assert.ok(report.dialogs.every(x=>x.accept));
    step('Saved only the reviewed assembly reference. Reopened the same build target with the new map.');
    const dst = path.join(output,route+'-final');
    for (const name of Object.keys(report.after)) {
      const target = path.join(dst,name);
      assert.ok(target.startsWith(dst+'/'));
      await fs.mkdir(path.dirname(target),{recursive:true});
      await fs.copyFile(path.join(author,name),target);
    }
    assert.deepEqual(await fingerprint(dst),report.after);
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
  assert.notEqual(summary.paths.editor.newId,summary.paths.lese.newId);
  assert.equal(summary.paths.editor.after[file],summary.paths.lese.after[file]);
  assert.equal(summary.paths.editor.workerSha256,summary.paths.lese.workerSha256);
  summary.ok=true;
} finally {
  summary.after=await fingerprint(sample);
  if (JSON.stringify(summary.after)!==JSON.stringify(summary.before)) summary.ok=false;
  summary.finishedAt=new Date().toISOString();
  await fs.writeFile(path.join(output,'browser.json'),JSON.stringify(summary,null,2)+'\n');
  assert.deepEqual(summary.after,summary.before);
}
