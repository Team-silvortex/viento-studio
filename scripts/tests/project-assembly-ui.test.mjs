import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dialogHarness, flushDialogs } from './dialog-harness.mjs';
import { deferred } from './editor-harness.mjs';
import en from '../../web/i18n/en.js';
import ja from '../../web/i18n/ja.js';
const id = n => `${String(n).padStart(8,'0')}-1111-4111-8111-111111111111`, sha = value => 'sha256:' + createHash('sha256').update(value).digest('hex');
const copy = value => JSON.parse(JSON.stringify(value));
async function settle() { for(let i=0;i<3;i++){await flushDialogs();await new Promise(resolve=>setTimeout(resolve,2));} }
async function harness(options={}) {
 const context={editable:true,dirty:false,creating:false,busy:false,visible:true,session:'one',sourceToken:'one',sceneId:id(1),...options.context},calls=[],applied=[],busy=[],languages=[];let catalog={worldId:'world:'+'a'.repeat(64),baseRevision:sha('base'),scenes:[1,2].map(n=>({id:id(n),title:'Scene '+n,path:`documents/scenes/${n}.json`,version:sha('scene'+n)})),documents:[],defaults:{documentsPath:'documents',documentType:'document',documentTypes:[{id:'document',label:'文档'}]}},documents=new Map(),saveGate=null;
 const h=await dialogHarness('app-project-assembly',{onLanguageChange:fn=>languages.push(fn)});
 if(options.t)h.runtime.t=options.t;
 const persist=(payload)=>{const documentId=payload.documentId||id(90),value=JSON.parse(payload.content.replace(/^\uFEFF/,'')),row={worldId:catalog.worldId,baseRevision:sha('next'),id:documentId,path:payload.sourcePath||documents.get(documentId)?.path,documentType:payload.documentType||'document',title:value.title,version:sha(payload.content),valid:true,diagnostics:[],content:payload.content,definition:value};documents.set(documentId,row);catalog.baseRevision=row.baseRevision;catalog.documents=[copy(row)];return copy(row);};
 const controller=h.runtime.setupProjectAssembly({getContext:()=>context,requestInputMapCreation:options.requestInputMapCreation,setBusy:value=>busy.push(value),request:async payload=>{calls.push(copy(payload));if(options.request)return options.request(payload);if(payload.action==='assembly-list')return copy(catalog);if(payload.action==='assembly-load')return copy(documents.get(payload.documentId));saveGate=deferred();return saveGate.promise;},applied:async value=>{applied.push(copy(value));await options.applied?.(value);}});
 controller.setAvailable(true);const el=name=>h.element('projectAssembly'+name),click=name=>el(name).click(),set=(name,value,event='input')=>{el(name).value=value;el(name).dispatch(event);};
 return{...h,controller,context,el,click,set,calls,applied,busy,persist,gate:()=>saveGate,open:async id=>{await controller.open(id);await settle();},catalog:()=>catalog,documents,languages,add:n=>{set('Candidate',id(n),'change');click('Add');},review:()=>click('Check')};
}
test('assembly author owns an independent guarded dialog and clean visible author session',async()=>{for(const context of [{editable:false},{dirty:true},{creating:true},{busy:true},{visible:false}]){const h=await harness({context});assert.equal(await h.controller.open(),false);assert.equal(h.calls.length,0);}const h=await harness();await h.open();assert.equal(h.el('Dialog').dataset.vientoCloseGuard,'true');assert.equal(h.document.querySelector('link[data-project-assembly]').href,'/web/project-assembly.css');assert.equal(h.el('Save').disabled,true);assert.equal(h.calls[0].action,'assembly-list');});
test('ordered members and entry selection generate a complete reviewed JSON without executing a build',async()=>{const h=await harness();await h.open();h.set('Name','Journey');h.add(1);h.add(2);h.click('Up');h.set('Entry',id(1),'change');h.review();const value=JSON.parse(h.el('Source').textContent);assert.deepEqual(value.sceneIds,[id(2),id(1)]);assert.equal(value.entrySceneId,id(1));assert.equal(value.title,'Journey');assert.equal(h.calls.length,1);assert.equal(h.el('Save').disabled,false);h.click('Remove');assert.equal(h.el('Save').disabled,true);assert.equal(h.el('Members').children.length,1);});
test('a review is invalidated by visible or silent field changes and incomplete membership cannot save',async()=>{const h=await harness();await h.open();h.review();assert.equal(h.el('Save').disabled,true);h.add(1);h.review();h.el('Name').value='silent';h.click('Save');await settle();assert.equal(h.calls.length,1);assert.equal(h.el('Save').disabled,true);h.set('Path','documents/../bad.json');h.review();assert.equal(h.el('Save').disabled,true);});
test('save submits only reviewed source, uses returned stable identity for edits, and does not retry during publication',async()=>{const h=await harness();await h.open();h.add(1);h.review();const source=h.el('Source').textContent;h.click('Save');await settle();h.click('Save');h.click('Close');assert.equal(h.el('Dialog').open,true);const request=h.calls.at(-1);assert.equal(request.content,source);h.gate().resolve(h.persist(request));await settle();assert.equal(h.applied.length,1);assert.equal(h.el('Dialog').dataset.dirty,'false');assert.equal(h.el('Path').disabled,true);h.set('Name','Update');h.review();h.click('Save');await settle();assert.equal(h.calls.at(-1).documentId,id(90));assert.equal(h.calls.at(-1).expectedVersion,sha(source));assert.equal(Object.hasOwn(h.calls.at(-1),'sourcePath'),false);h.gate().resolve(h.persist(h.calls.at(-1)));await settle();});
test('uncertain save never retries and converges only after matching source identity, exact bytes and hash',async()=>{const h=await harness();await h.open();h.add(1);h.review();h.click('Save');await settle();const request=h.calls.at(-1);h.persist(request);h.gate().reject(Error('response lost'));await settle();assert.equal(h.el('Save').disabled,true);h.click('Save');assert.equal(h.calls.filter(x=>x.action==='assembly-save').length,1);h.click('Refresh');await settle();assert.equal(h.applied.length,1);assert.equal(h.el('Dialog').dataset.dirty,'false');const other=await harness();await other.open();other.add(1);other.review();other.click('Save');await settle();other.gate().resolve({});await settle();other.click('Refresh');await settle();assert.equal(other.applied.length,0);assert.equal(other.el('Save').disabled,true);assert.equal(other.el('Dialog').dataset.dirty,'true');});
test('known conflict preserves title and members and requires a new read/review',async()=>{const h=await harness();await h.open();h.add(2);h.set('Name','Keep draft');h.review();h.click('Save');await settle();h.gate().reject(Object.assign(Error('conflict'),{errorCode:'project_assembly_document_conflict'}));await settle();assert.equal(h.el('Name').value,'Keep draft');assert.equal(h.el('Save').disabled,true);h.click('Refresh');await settle();h.review();assert.equal(h.el('Save').disabled,false);assert.deepEqual(JSON.parse(h.el('Source').textContent).sceneIds,[id(2)]);});
test('late save and catalog replies cannot take over another author session',async()=>{const wait=deferred(),h=await harness({request:()=>wait.promise});const pending=h.controller.open();h.context.session='next';wait.resolve(h.catalog());await pending;assert.equal(h.el('Check').disabled,true);const other=await harness();await other.open();other.add(1);other.review();other.click('Save');await settle();other.context.sourceToken='next';other.gate().resolve(other.persist(other.calls.at(-1)));await settle();assert.equal(other.applied.length,0);assert.equal(other.el('Save').disabled,true);});
test('load preserves the original source until changes, and cancel keeps a rejected dirty draft open',async()=>{const h=await harness();const raw='\uFEFF'+JSON.stringify({format:'viento-project-assembly',schemaVersion:1,title:'Original',sceneIds:[id(1)],entrySceneId:id(1)},null,4)+'\r\n';h.persist({sourcePath:'documents/projects/original.json',documentType:'document',content:raw});await h.open(id(90));h.review();assert.equal(h.el('Source').textContent,raw);h.set('Name','Changed');h.runtime.window.confirm=()=>false;h.click('Cancel');assert.equal(h.el('Dialog').open,true);h.runtime.window.confirm=()=>true;h.click('Cancel');assert.equal(h.el('Dialog').open,false);});
test('all assembly labels translate and narrow-screen rules preserve visible footer actions',async()=>{const source=await fs.readFile(new URL('../../web/modules/app-project-assembly.js',import.meta.url),'utf8');for(const match of source.matchAll(/data-i18n="([^"]+)"/g)){assert.equal(typeof en[match[1]],'string',match[1]+' en');assert.equal(typeof ja[match[1]],'string',match[1]+' ja');}const css=await fs.readFile(new URL('../../web/project-assembly.css',import.meta.url),'utf8');assert.match(css,/@media\(max-width:700px\)/);assert.match(css,/overflow:auto/);assert.doesNotMatch(source,/play\(|runProject|setupScene/);});

test('unknown create result cannot converge through a different registered document type',async()=>{const h=await harness();await h.open();h.add(1);h.review();h.click('Save');await settle();const request=h.calls.at(-1),saved=h.persist(request);h.documents.get(saved.id).documentType='other';h.gate().reject(Error('lost'));await settle();h.click('Refresh');await settle();assert.equal(h.applied.length,0);assert.equal(h.el('Dialog').dataset.dirty,'true');assert.equal(h.el('Save').disabled,true);});


test('opening for a saved scene seeds one reviewed entry without automatically saving or building', async () => {
 let h; h = await harness({ context: { sceneId: id(2) }, applied: async () => { h.context.sceneId = ''; h.context.sourceToken = 'saved'; } });
 assert.equal(await h.controller.openForScene(id(2)), true);
 assert.equal(h.el('Name').value, 'Scene 2 的项目组装');
 assert.equal(h.el('Path').value, `documents/projects/assembly-${id(2)}.json`);
 assert.equal(h.el('Members').children.length, 1); assert.equal(h.el('Members').value, id(2)); assert.equal(h.el('Entry').value, id(2));
 assert.equal(h.el('Dialog').dataset.dirty, 'true'); assert.equal(h.el('Review').hidden, true); assert.equal(h.el('Save').disabled, true);
 assert.deepEqual(h.calls, [{ action: 'assembly-list' }]);
 h.review(); const definition = JSON.parse(h.el('Source').textContent);
 assert.deepEqual(definition.sceneIds, [id(2)]); assert.equal(definition.entrySceneId, id(2)); assert.equal(h.el('Save').disabled, false);
 h.click('Save'); await settle(); const payload = h.calls.at(-1);
 assert.equal(payload.action, 'assembly-save'); assert.equal(payload.sourcePath, `documents/projects/assembly-${id(2)}.json`); assert.equal(payload.baseRevision, sha('base'));
 h.gate().resolve(h.persist(payload)); await settle();
 assert.equal(h.applied.length, 1); assert.equal(h.el('Dialog').dataset.dirty, 'false'); assert.equal(h.el('Check').disabled, false);
});

test('scene entry rejects invalid identity, unready authors and reopening an existing dirty draft', async () => {
 for (const context of [{ sceneId: id(2) }, { editable: false }, { dirty: true }, { creating: true }, { busy: true }, { visible: false }]) {
  const h = await harness({ context }); assert.equal(await h.controller.openForScene(id(1)), false); assert.equal(h.calls.length, 0); assert.equal(h.el('Dialog').open, false);
 }
 const h = await harness(); assert.equal(await h.controller.openForScene('../scene'), false); assert.equal(h.calls.length, 0);
 await h.open(); h.set('Name', 'Keep manual draft'); h.add(2);
 assert.equal(await h.controller.openForScene(id(1)), false); assert.equal(h.el('Name').value, 'Keep manual draft'); assert.equal(h.el('Members').value, id(2));
 const other = await harness(); await other.open(''); assert.equal(other.el('Name').value, '新项目组装'); assert.equal(other.el('Members').children.length, 0); assert.equal(other.el('Entry').value, ''); assert.equal(other.el('Dialog').dataset.dirty, 'false');
});

test('seeded draft chooses an unused known assembly path and bounds Unicode scene titles', async () => {
 const h = await harness(); const base = `documents/projects/assembly-${id(1)}`;
 h.catalog().documents = [base + '.json', base + '-2.json'].map((path, index) => ({ id: id(30 + index), version: sha(path), path, title: 'Existing', valid: true }));
 h.catalog().scenes[0].title = 'x'.repeat(159) + '😀';
 assert.equal(await h.controller.openForScene(id(1)), true); assert.equal(h.el('Path').value, base + '-3.json');
 assert.ok(h.el('Name').value.length <= 160); assert.doesNotMatch(h.el('Name').value, /[\uD800-\uDBFF]$/);
 h.review(); assert.equal(h.el('Save').disabled, false); assert.equal(h.calls.length, 1);
});

test('missing or malformed saved scene catalog never silently creates an empty scene draft', async () => {
 const h = await harness(); h.catalog().scenes = [h.catalog().scenes[1]];
 assert.equal(await h.controller.openForScene(id(1)), false); assert.equal(h.el('Name').value, ''); assert.equal(h.el('Check').disabled, true); assert.equal(h.el('Save').disabled, true);
 assert.equal(h.el('Error').textContent, '当前场景不在已保存的二维场景目录中，请先保存场景后重新打开组装。');
 h.click('Refresh'); await settle(); assert.equal(h.el('Name').value, ''); assert.equal(h.el('Check').disabled, true);
 h.click('New'); assert.equal(h.el('Name').value, '新项目组装'); assert.equal(h.el('Members').children.length, 0);
 for (const bad of [{ invalid: true }, null]) {
  const other = await harness({ request: async () => bad }); assert.equal(await other.controller.openForScene(id(1)), false);
  assert.equal(other.el('Name').value, ''); assert.equal(other.el('Check').disabled, true); assert.equal(other.el('Error').hidden, false);
 }
 const unavailable = await harness({ request: async () => { throw Error('offline'); } });
 assert.equal(await unavailable.controller.openForScene(id(1)), false); assert.equal(unavailable.el('Name').value, ''); assert.equal(unavailable.el('Save').disabled, true);
});

test('late catalog cannot seed another scene, changed source, closed session or unready author', async () => {
 for (const change of [{ sceneId: id(2) }, { sourceToken: 'next' }, { session: 'next' }, { visible: false }, { editable: false }, { dirty: true }, { creating: true }, { busy: true }]) {
  const gate = deferred(), h = await harness({ request: () => gate.promise }); const pending = h.controller.openForScene(id(1));
  Object.assign(h.context, change); h.controller.refresh(); gate.resolve(h.catalog());
  assert.equal(await pending, false); assert.equal(h.el('Name').value, '', JSON.stringify(change)); assert.equal(h.el('Check').disabled, true); assert.equal(h.el('Save').disabled, true); assert.equal(h.calls.length, 1);
 }
 const gate = deferred(), h = await harness({ request: () => gate.promise }); const pending = h.controller.openForScene(id(1)); h.controller.dispose(); gate.resolve(h.catalog()); assert.equal(await pending, false); assert.equal(h.applied.length, 0);
});

test('scene ownership survives review and rejects changed selection or source before save', async () => {
 for (const change of [{ sceneId: id(2) }, { sourceToken: 'changed' }, { dirty: true }, { creating: true }, { busy: true }]) {
  const h = await harness(); await h.controller.openForScene(id(1)); h.review(); Object.assign(h.context, change);
  h.click('Save'); await settle(); assert.equal(h.calls.length, 1); assert.equal(h.applied.length, 0); h.controller.refresh(); assert.equal(h.el('Save').disabled, true);
 }
});

test('seeded close confirms unsaved intent and a fresh reopen seeds only the newly selected scene', async () => {
 const h = await harness(); const opener = h.document.createElement('button'); h.document.body.append(opener); opener.focus(); await h.controller.openForScene(id(1));
 let confirmations = 0; h.runtime.window.confirm = () => { confirmations++; return false; }; h.click('Close'); assert.equal(confirmations, 1); assert.equal(h.el('Dialog').open, true);
 h.runtime.window.confirm = () => true; h.click('Cancel'); assert.equal(h.el('Dialog').open, false); assert.equal(h.document.activeElement, opener);
 h.context.sceneId = id(2); assert.equal(await h.controller.openForScene(id(2)), true); assert.equal(h.el('Members').children.length, 1); assert.equal(h.el('Members').value, id(2)); assert.equal(h.el('Entry').value, id(2)); assert.equal(h.calls.length, 2);
});

test('scene draft copies saved metadata and language refresh preserves authored fields and selection', async () => {
 let language = 'zh'; const dictionaries = { zh: {}, en, ja }, translate = (key, ...values) => (dictionaries[language][key] || key).replace(/\{(\d+)\}/g, (_, index) => String(values[index] ?? ''));
 const h = await harness({ t: translate }); await h.controller.openForScene(id(1));
 h.set('Name', 'My title'); h.set('Path', 'documents/projects/custom.json'); h.add(2); h.set('Entry', id(2), 'change');
 for (const next of ['en', 'ja', 'zh']) {
  language = next; for (const render of h.languages) render();
  assert.equal(h.el('Name').value, 'My title'); assert.equal(h.el('Path').value, 'documents/projects/custom.json'); assert.equal(h.el('Entry').value, id(2)); assert.equal(h.el('Members').value, id(2));
  assert.equal(h.el('Status').textContent, translate('已将当前场景设为首个成员和启动场景，请审阅后保存组装。'));
 }
 for (const key of ['{0} 的项目组装', '已将当前场景设为首个成员和启动场景，请审阅后保存组装。', '当前场景不在已保存的二维场景目录中，请先保存场景后重新打开组装。', '当前作者状态已变化，请返回后重新打开组装。']) {
  assert.equal(typeof en[key], 'string', key + ' en'); assert.equal(typeof ja[key], 'string', key + ' ja');
 }
 h.catalog().scenes[0].title = 'External mutation'; h.review(); assert.equal(JSON.parse(h.el('Source').textContent).title, 'My title'); assert.match(h.el('Members').children[0].textContent, /Scene 1/);
});

test('confirmed new and updated assembly remains selected with its current title before a catalog refresh', async()=>{
 for(const seeded of [false,true]){
  const h=await harness();if(seeded) await h.controller.openForScene(id(1));else{await h.open();h.add(1);}
  h.set('Name','Created assembly');h.review();h.click('Save');await settle();h.gate().resolve(h.persist(h.calls.at(-1)));await settle();
  let option=h.el('Documents').children.find(item=>item.value===id(90));assert.ok(option);assert.equal(option.textContent,'Created assembly');assert.equal(h.el('Documents').value,id(90));
  h.set('Name','Updated assembly');h.review();h.click('Save');await settle();h.gate().resolve(h.persist(h.calls.at(-1)));await settle();
  option=h.el('Documents').children.find(item=>item.value===id(90));assert.equal(option.textContent,'Updated assembly');assert.equal(h.el('Documents').value,id(90));
  assert.equal(h.calls.filter(row=>row.action==='assembly-list').length,1);
 }
});

test('binding a saved input map is explicit, reviewed and produces only assembly schema 2', async () => {
 const h=await harness(); h.catalog().inputMaps=[{id:id(50),path:'documents/input/map.json',title:'map.json',version:sha('map')}];
 await h.open(); h.add(1); h.review(); assert.equal(JSON.parse(h.el('Source').textContent).schemaVersion,1);
 h.set('InputMap',id(50),'change'); assert.equal(h.el('Save').disabled,true); h.review();
 const value=JSON.parse(h.el('Source').textContent); assert.equal(value.schemaVersion,2); assert.equal(value.inputMapId,id(50));
 h.click('Save');await settle();assert.equal(JSON.parse(h.calls.at(-1).content).inputMapId,id(50));
 h.gate().resolve(h.persist(h.calls.at(-1)));await settle(); assert.equal(h.el('InputMap').value,id(50));
 h.set('InputMap','','change');h.review();const detached=JSON.parse(h.el('Source').textContent);assert.equal(detached.schemaVersion,1);assert.equal(Object.hasOwn(detached,'inputMapId'),false);
});
test('missing input map remains visible and cannot be silently removed by refresh or save', async () => {
 const h=await harness();h.catalog().inputMaps=[{id:id(50),path:'documents/input/map.json',title:'map.json',version:sha('map')}];
 const content=JSON.stringify({format:'viento-project-assembly',schemaVersion:2,title:'Existing',sceneIds:[id(1)],entrySceneId:id(1),inputMapId:id(50)});
 h.persist({sourcePath:'documents/projects/original.json',documentType:'document',content}); await h.open(id(90));
 h.catalog().inputMaps=[]; h.click('Refresh');await settle();assert.equal(h.el('InputMap').value,id(50));assert.match(h.el('InputMap').children.at(-1).textContent,/输入映射不可用/);
 h.review();assert.equal(h.el('Save').disabled,true);assert.equal(h.el('Error').textContent,'所选输入映射不可用，请刷新目录、修复映射文档或选择其他映射；也可选择不使用输入映射。');
 assert.equal(h.calls.filter(row=>row.action==='assembly-save').length,0); assert.equal(h.el('InputMap').value,id(50));
 h.set('InputMap','','change'); assert.equal(h.el('Error').hidden,true); h.review();
 assert.equal(h.el('Save').disabled,false); assert.equal(JSON.parse(h.el('Source').textContent).schemaVersion,1);
 assert.equal(h.calls.filter(row=>row.action==='assembly-save').length,0);
});

test('missing map review message follows language changes and a restored catalog permits a fresh review', async () => {
 let language='zh'; const translate=key => language==='en' ? (en[key] || key) : language==='ja' ? (ja[key] || key) : key;
 const h=await harness({t:translate}); const map={id:id(50),path:'documents/input/map.json',title:'map.json',version:sha('map')};
 h.catalog().inputMaps=[map]; const content=JSON.stringify({format:'viento-project-assembly',schemaVersion:2,title:'Existing',sceneIds:[id(1)],entrySceneId:id(1),inputMapId:id(50)});
 h.persist({sourcePath:'documents/projects/original.json',documentType:'document',content}); await h.open(id(90));
 h.catalog().inputMaps=[]; h.click('Refresh'); await settle(); h.review();
 const key='所选输入映射不可用，请刷新目录、修复映射文档或选择其他映射；也可选择不使用输入映射。';
 for(const next of ['en','ja','zh']) { language=next; for(const render of h.languages) render(); assert.equal(h.el('Error').textContent,translate(key)); assert.equal(h.el('InputMap').value,id(50)); assert.equal(h.el('Save').disabled,true); }
 h.catalog().inputMaps=[map]; h.click('Refresh'); await settle(); h.review();
 assert.equal(h.el('Error').hidden,true); assert.equal(h.el('Save').disabled,false); assert.equal(h.el('Source').textContent,content);
 assert.equal(h.calls.filter(row=>row.action==='assembly-save').length,0);
});

const mapRow = n => ({ id: id(n), path: `documents/input/map-${n}.json`, title: `Map ${n}`, version: sha('map' + n) });
const currentReturn = () => ({ isCurrent: () => true });
async function returnFixture(options = {}) {
 const h = await harness(options); h.catalog().inputMaps = [mapRow(50)];
 await h.controller.openForScene(id(1)); h.set('Name', 'Keep assembly 😀'); h.set('Path', 'documents/projects/keep.json');
 h.add(2); h.click('Up'); h.set('Entry', id(1), 'change'); h.set('InputMap', id(50), 'change'); h.review();
 return h;
}

test('input-map creation is an optional explicit port and cannot dispatch from an unwritable or detached assembly', async () => {
 const noPort = await harness(); await noPort.open(); assert.equal(noPort.el('CreateInputMap').hidden, true); noPort.el('CreateInputMap').dispatch('click'); assert.equal(noPort.calls.length, 1);
 let calls = 0; const h = await harness({ requestInputMapCreation() { calls++; return false; } }); await h.open(); h.add(1); h.review(); const before = h.el('Source').textContent;
 assert.equal(h.el('CreateInputMap').hidden, false); assert.equal(h.el('CreateInputMap').disabled, false);
 h.click('CreateInputMap'); await settle(); assert.equal(calls, 1); assert.equal(h.el('Dialog').open, true); assert.equal(h.el('Source').textContent, before); assert.equal(h.el('Save').disabled, false); assert.equal(h.calls.length, 1);
 h.context.dirty = true; h.controller.refresh(); h.el('CreateInputMap').dispatch('click'); assert.equal(calls, 1); h.context.dirty = false;
 const old = h.el('CreateInputMap'), ticket = h.controller.suspendForInputMap(); assert.ok(ticket); old.dispatch('click'); assert.equal(calls, 1); assert.equal(h.controller.discardSuspended(ticket), true);
});

test('a suspended new assembly retains title path type order entry selection baseline and old map while exposing new saved maps only as choices', async () => {
 const h = await returnFixture(), reviewed = h.el('Source').textContent; let prompts = 0;
 h.runtime.window.confirm = () => { prompts++; return true; };
 const ticket = h.controller.suspendForInputMap(); assert.ok(ticket); assert.deepEqual(Object.keys(ticket), []); assert.equal(h.el('Dialog').open, false); assert.equal(prompts, 0); assert.equal(h.el('Dialog').dataset.dirty, 'true');
 assert.equal(await h.controller.open(), false); assert.equal(await h.controller.openForScene(id(1)), false); h.el('Cancel').dispatch('click'); assert.equal(prompts, 0);
 h.context.session = 'returned-build'; h.context.sourceToken = 'saved-map'; h.catalog().baseRevision = sha('new map saved'); h.catalog().inputMaps.push(mapRow(51));
 assert.equal(await h.controller.resumeFromInputMap(ticket, currentReturn()), true);
 assert.equal(h.el('Dialog').open, true); assert.equal(h.el('Name').value, 'Keep assembly 😀'); assert.equal(h.el('Path').value, 'documents/projects/keep.json'); assert.equal(h.el('Type').value, 'document');
 assert.deepEqual(h.el('Members').children.map(row => row.value), [id(2), id(1)]); assert.equal(h.el('Members').value, id(2)); assert.equal(h.el('Entry').value, id(1)); assert.equal(h.el('InputMap').value, id(50));
 assert.ok(h.el('InputMap').children.some(row => row.value === id(51))); assert.equal(h.el('Review').hidden, true); assert.equal(h.el('Save').disabled, true); assert.equal(h.el('Dialog').dataset.dirty, 'true');
 h.review(); assert.equal(h.el('Source').textContent, reviewed); assert.equal(h.el('Save').disabled, false); assert.equal(h.calls.filter(row => row.action === 'assembly-save').length, 0);
 assert.equal(await h.controller.resumeFromInputMap(ticket, currentReturn()), false);
});

test('returning from a cancelled map creation still requires fresh review and never assigns any new map automatically', async () => {
 const h = await harness(); await h.open(); h.add(1); h.review(); const before = h.el('Source').textContent, ticket = h.controller.suspendForInputMap();
 h.catalog().inputMaps = [mapRow(51)]; assert.equal(await h.controller.resumeFromInputMap(ticket, currentReturn()), true);
 assert.equal(h.el('InputMap').value, ''); assert.equal(h.el('Save').disabled, true); assert.equal(h.el('Review').hidden, true); h.review(); assert.equal(h.el('Source').textContent, before); assert.equal(JSON.parse(before).schemaVersion, 1);
 h.set('InputMap', id(51), 'change'); assert.equal(h.el('Save').disabled, true); h.review(); assert.equal(JSON.parse(h.el('Source').textContent).inputMapId, id(51));
 assert.equal(h.calls.filter(row => row.action === 'assembly-save').length, 0);
});

test('loaded dirty assembly returns with the same stable identity and original expected source revision after map creation', async () => {
 const h = await harness(); h.catalog().inputMaps = [mapRow(50)];
 const original = '\uFEFF' + JSON.stringify({ format: 'viento-project-assembly', schemaVersion: 2, title: 'Original', sceneIds: [id(1), id(2)], entrySceneId: id(1), inputMapId: id(50) }, null, 4) + '\r\n';
 h.persist({ sourcePath: 'documents/projects/original.json', documentType: 'document', content: original }); await h.open(id(90));
 h.set('Name', 'Dirty loaded'); h.set('Entry', id(2), 'change'); h.set('Members', id(2), 'change'); h.click('Up'); h.review(); const before = h.el('Source').textContent;
 const ticket = h.controller.suspendForInputMap(); h.catalog().inputMaps.push(mapRow(51)); h.catalog().baseRevision = sha('after map');
 assert.equal(await h.controller.resumeFromInputMap(ticket, currentReturn()), true); assert.equal(h.el('Path').disabled, true); assert.equal(h.el('Type').disabled, true); assert.equal(h.el('Documents').value, id(90));
 assert.equal(h.el('Name').value, 'Dirty loaded'); assert.equal(h.el('Entry').value, id(2)); assert.equal(h.el('Members').value, id(2)); assert.equal(h.el('InputMap').value, id(50)); assert.equal(h.el('Dialog').dataset.dirty, 'true');
 h.review(); assert.equal(h.el('Source').textContent, before); h.click('Save'); await settle(); const request = h.calls.at(-1);
 assert.equal(request.documentId, id(90)); assert.equal(request.expectedVersion, sha(original)); assert.equal(request.baseRevision, sha('after map')); assert.equal(Object.hasOwn(request, 'sourcePath'), false);
 h.gate().resolve(h.persist(request)); await settle(); assert.equal(h.applied.length, 1);
});

test('an unchanged loaded source keeps its original BOM CRLF bytes and clean baseline across suspension', async () => {
 const h = await harness(), original = '\uFEFF' + JSON.stringify({ format: 'viento-project-assembly', schemaVersion: 1, title: 'Original', sceneIds: [id(1)], entrySceneId: id(1) }, null, 4) + '\r\n';
 h.persist({ sourcePath: 'documents/projects/original.json', documentType: 'document', content: original }); await h.open(id(90)); h.review(); assert.equal(h.el('Source').textContent, original);
 const ticket = h.controller.suspendForInputMap(); h.catalog().inputMaps = [mapRow(51)]; h.catalog().baseRevision = sha('map-added');
 assert.equal(await h.controller.resumeFromInputMap(ticket, currentReturn()), true); assert.equal(h.el('Dialog').dataset.dirty, 'false'); assert.equal(h.el('Save').disabled, true);
 h.review(); assert.equal(h.el('Source').textContent, original); assert.equal(h.el('Dialog').dataset.dirty, 'false');
});

test('changed original World root type selected scene or old map prevents returning and retains the private draft for retry', async () => {
 const changes = [c => { c.worldId = 'world:' + 'b'.repeat(64); }, c => { c.defaults.documentsPath = 'other'; },
  c => { c.defaults.documentType = 'other'; }, c => { c.defaults.documentTypes = [{ id: 'other', label: 'Other' }]; },
  c => { c.scenes[1].path = 'documents/scenes/moved.json'; }, c => { c.scenes[1].version = sha('external'); }, c => { c.scenes.pop(); },
  c => { c.inputMaps[0].path = 'documents/input/moved.json'; }, c => { c.inputMaps[0].version = sha('external'); }, c => { c.inputMaps = []; }];
 for (const mutate of changes) {
  const h = await returnFixture(), original = copy(h.catalog()), ticket = h.controller.suspendForInputMap(); mutate(h.catalog());
  assert.equal(await h.controller.resumeFromInputMap(ticket, currentReturn()), false); assert.equal(h.el('Dialog').open, false); assert.equal(await h.controller.open(), false);
  for (const key of Object.keys(h.catalog())) delete h.catalog()[key]; Object.assign(h.catalog(), original);
  assert.equal(await h.controller.resumeFromInputMap(ticket, currentReturn()), true); assert.equal(h.el('Name').value, 'Keep assembly 😀'); assert.equal(h.el('InputMap').value, id(50));
 }
});

test('loaded assembly source identity changes cannot rebase the retained draft onto a foreign version', async () => {
 for (const mutate of [c => { c.documents[0].version = sha('foreign'); }, c => { c.documents[0].path = 'documents/projects/moved.json'; }, c => { c.documents[0].id = id(91); }, c => { c.documents[0].documentType = 'other'; }, c => { c.documents = []; }]) {
  const h = await harness(), raw = JSON.stringify({ format: 'viento-project-assembly', schemaVersion: 1, title: 'Loaded', sceneIds: [id(1)], entrySceneId: id(1) });
  h.persist({ sourcePath: 'documents/projects/loaded.json', documentType: 'document', content: raw }); await h.open(id(90)); h.set('Name', 'Keep loaded'); const ticket = h.controller.suspendForInputMap(); mutate(h.catalog());
  assert.equal(await h.controller.resumeFromInputMap(ticket, currentReturn()), false); assert.equal(h.el('Dialog').open, false); assert.equal(h.controller.discardSuspended(ticket), true); assert.equal(h.controller.discardSuspended(ticket), false); assert.equal(h.el('Dialog').dataset.dirty, 'false');
 }
});

test('resume pins the current clean author context and permanently retires observed same-object ABA during catalog reads', async () => {
 for (const change of [{ session: 'other' }, { sourceToken: 'other' }, { sceneId: id(2) }, { visible: false }, { editable: false }, { dirty: true }, { creating: true }, { busy: true }]) {
  let h, read = 0; const pending = deferred(); h = await harness({ request: () => ++read === 2 ? pending.promise : copy(h.catalog()) }); await h.open(); h.add(1); h.set('Name', 'ABA retained');
  const ticket = h.controller.suspendForInputMap(), origin = { ...h.context }, returning = h.controller.resumeFromInputMap(ticket, currentReturn());
  Object.assign(h.context, change); h.controller.refresh(); Object.assign(h.context, origin); h.controller.refresh(); pending.resolve(copy(h.catalog()));
  assert.equal(await returning, false); assert.equal(h.el('Dialog').open, false); assert.equal(h.controller.isBusy(), false);
  assert.equal(await h.controller.resumeFromInputMap(ticket, currentReturn()), true); assert.equal(h.el('Name').value, 'ABA retained');
 }
});

test('invalid return tokens revoked caller guards and concurrent resumes cannot expose a retained draft', async () => {
 let h, read = 0; const pending = deferred(); h = await harness({ request: () => ++read === 2 ? pending.promise : copy(h.catalog()) }); await h.open(); h.add(1);
 const ticket = h.controller.suspendForInputMap(); assert.equal(await h.controller.resumeFromInputMap({}, currentReturn()), false);
 let invoked = 0; const accessor = Object.defineProperty({}, 'isCurrent', { enumerable: true, get() { invoked++; return () => true; } });
 assert.equal(await h.controller.resumeFromInputMap(ticket, accessor), false); assert.equal(invoked, 0);
 let current = true; const returning = h.controller.resumeFromInputMap(ticket, { isCurrent: () => current });
 assert.equal(await h.controller.resumeFromInputMap(ticket, currentReturn()), false); current = false; pending.resolve(copy(h.catalog()));
 assert.equal(await returning, false); assert.equal(h.el('Dialog').open, false); assert.equal(h.calls.length, 2);
 assert.equal(await h.controller.resumeFromInputMap(ticket, currentReturn()), true);
});

test('failed reads and discarded or disposed pending returns cannot open or overwrite a newer assembly', async () => {
 let h, read = 0; h = await harness({ request: () => { if (++read === 2) throw Error('offline'); return copy(h.catalog()); } }); await h.open(); h.add(1); h.set('Name', 'Retry me'); const ticket = h.controller.suspendForInputMap();
 assert.equal(await h.controller.resumeFromInputMap(ticket, currentReturn()), false); assert.equal(h.controller.isBusy(), false); assert.equal(h.el('Dialog').open, false); assert.equal(await h.controller.resumeFromInputMap(ticket, currentReturn()), true); assert.equal(h.el('Name').value, 'Retry me');
 for (const dispose of [false, true]) {
  let other, count = 0; const pending = deferred(); other = await harness({ request: () => ++count === 2 ? pending.promise : copy(other.catalog()) }); await other.open(); other.add(1);
  const oldTicket = other.controller.suspendForInputMap(), returning = other.controller.resumeFromInputMap(oldTicket, currentReturn());
  if (dispose) other.controller.dispose(); else { assert.equal(other.controller.discardSuspended(oldTicket), true); await other.open(); other.set('Name', 'Replacement'); }
  pending.resolve(copy(other.catalog())); assert.equal(await returning, false); assert.equal(other.controller.isBusy(), false);
  if (!dispose) { assert.equal(other.el('Dialog').open, true); assert.equal(other.el('Name').value, 'Replacement'); assert.equal(await other.controller.resumeFromInputMap(oldTicket, currentReturn()), false); }
  assert.equal(other.applied.length, 0);
 }
});

test('input-map suspension never interrupts an active or uncertain assembly save', async () => {
 const h = await returnFixture(); h.click('Save'); await settle(); assert.equal(h.controller.suspendForInputMap(), false);
 h.gate().reject(Error('lost reply')); await settle(); assert.equal(h.controller.suspendForInputMap(), false); assert.equal(h.el('Save').disabled, true);
});


// Author reads must not grant a write after the editor changed ownership.
async function inputComparison() {
  const read = deferred();
  const h = await harness({ request(payload) {
    if (payload.action === 'assembly-list') return copy(h.catalog());
    if (payload.action === 'assembly-load') return copy(h.documents.get(payload.documentId));
    if (payload.action === 'assembly-input-inspect') return read.promise;
    assert.fail('Review cannot save');
  } });
  const maps = [5, 6].map(n => ({ id: id(n), title: 'Map ' + n, path: 'documents/input-' + n + '.json', version: sha('map'+n) }));
  Object.assign(h.catalog(), { inputMaps: maps, inputInspection: true });
  const saved = h.persist({ sourcePath: 'documents/game.json', content: JSON.stringify({
    format: 'viento-project-assembly', schemaVersion: 2, title: 'Game', entrySceneId: id(1), sceneIds: [id(1)], inputMapId: id(5),
  }) });
  await h.open(saved.id); h.set('InputMap', id(6), 'change'); h.review();
  const request = h.calls.at(-1);
  assert.equal(request.action, 'assembly-input-inspect');
  assert.equal(h.el('Save').disabled, true);
  assert.equal(h.el('InputImpact').hidden, true);
  const shape = (index, key) => {
    const { id, path, version } = maps[index];
    return { id, path, version, actions: [{ name: 'restart_game', keys: [key] }] };
  };
  const reply = { request, previous: shape(0,'KeyR'), next: shape(1,'KeyT'),
    usage: { unexaminedBindings: 3, checkpointBindings: 0, references: [['restart_game', 2]] } };
  assert.deepEqual(request, { action: 'assembly-input-inspect', worldId: saved.worldId, baseRevision: saved.baseRevision,
    documentId: saved.id, expectedVersion: saved.version, inputMapId: id(6) });
  return { h, reply, read };
}

test('assembly action comparison becomes reviewable only after a matching read and vanishes on local changes', async () => {
  const { h, read, reply } = await inputComparison();
  assert.equal(h.controller.isBusy(), true);
  read.resolve(reply); await settle();
  assert.equal(h.controller.isBusy(), false);
  assert.equal(h.el('InputImpact').hidden, false); assert.equal(h.el('Save').disabled, false);
  assert.equal(JSON.parse(h.el('Source').textContent).inputMapId, id(6));
  h.set('Name','held title'); assert.equal(h.el('InputImpact').hidden, true);
  assert.equal(h.el('Save').disabled, true);
  h.add(2); h.review(); await settle();
  assert.equal(h.el('Save').disabled, false);
  assert.equal(h.calls.filter(row => row.action === 'assembly-input-inspect').length, 1);
  assert.match(h.el('InputImpact').children.at(-1).textContent, /场景成员已改动/);
  assert.deepEqual(h.applied, []); h.controller.dispose();
});

test('assembly comparison refuses stale identities, malformed usage, changed controls and late reads after disposal', async () => {
  for (const mode of ['path', 'revision', 'map', 'missing', 'usage', 'edit', 'silent', 'session', 'dirty', 'dispose']) {
    const { h, read, reply } = await inputComparison();
    if (mode === 'path') reply.previous.path = 'documents/other.json';
    if (mode === 'revision') reply.request = { ...reply.request, baseRevision: sha('changed') };
    if (mode === 'map') reply.next.version = sha('changed');
    if (mode === 'missing') reply.next = null;
    if (mode === 'usage') reply.usage.references.push(['unknown', 1]);
    if (mode === 'edit') h.set('InputMap', id(5), 'change');
    if (mode === 'silent') h.el('InputMap').value = id(5);
    if (mode === 'session') h.context.sourceToken = 'elsewhere';
    if (mode === 'dirty') h.context.dirty = true;
    const save = h.el('Save'), impact = h.el('InputImpact');
    if (mode === 'dispose') h.controller.dispose();
    read.resolve(reply); await settle();
    assert.equal(h.controller.isBusy(), false, mode);
    assert.equal(save.disabled, true, mode);
    assert.equal(impact.hidden, true, mode);
    if (mode === 'dispose') assert.ok(!save.isConnected && !impact.isConnected);
    assert.deepEqual(h.applied, []);
    assert.equal(h.calls.filter(row => row.action === 'assembly-save').length, 0);
    if (['path','revision','map','missing','usage'].includes(mode)) {
      assert.equal(h.el('InputMap').value, id(6)); assert.equal(h.el('Error').hidden, false, mode);
    }
    h.controller.dispose();
  }
});

test('a removed entry stays unassigned when another scene joins a nonempty assembly', async () => {
  const h = await harness();
  h.catalog().scenes.push({ id: id(3), title: 'Bridge', path: 'documents/scenes/3.json', version: sha('scene3') });
  await h.open();
  h.add(1); h.add(2);
  h.set('Members', id(1), 'change');
  h.click('Remove');
  assert.equal(h.el('Entry').value, '');
  h.add(3);
  assert.equal(h.el('Entry').value, '');
  h.review();
  assert.equal(h.el('Save').disabled, true);
  h.set('Entry', id(2), 'change'); h.review();
  const final = JSON.parse(h.el('Source').textContent);
  assert.equal(final.entrySceneId, id(2));
  assert.deepEqual(final.sceneIds, [id(2), id(3)]);
  h.controller.dispose();
});

test('Add selects another available candidate and never a scene already in the assembly', async () => {
  const h = await harness();
  await h.open();
  assert.equal(h.el('Candidate').value, id(1));
  h.click('Add');
  assert.equal(h.el('Candidate').value, id(2));
  assert.equal(h.el('Add').disabled, false);
  h.click('Add');
  assert.equal(h.el('Candidate').value, '');
  assert.equal(h.el('Add').disabled, true);
  h.click('Remove');
  assert.equal(h.el('Candidate').value, id(2));
  h.controller.dispose();
});

test('a fresh assembly no longer advertises the previous loaded document as the current selection', async () => {
  const h = await harness();
  const loaded = h.persist({ sourcePath: 'documents/projects/dawn.json', content: JSON.stringify({
    format: 'viento-project-assembly', schemaVersion: 1, title: 'Dawn', entrySceneId: id(1), sceneIds: [id(1)],
  }) });
  await h.open(loaded.id);
  assert.equal(h.el('Documents').value, loaded.id);
  h.click('New');
  assert.equal(h.el('Documents').value, '');
  assert.equal(h.el('Load').disabled, true);
  assert.equal(h.el('Path').disabled, false);
  assert.notEqual(h.el('Path').value, loaded.path);
  h.controller.dispose();
});

test('a confirmed save with an unavailable build list is still reported as saved, including after reconciliation', async () => {
  for (const lostReply of [false, true]) {
    const h = await harness({ applied: async () => { throw Error('Build catalog unavailable'); } });
    await h.open(); h.add(1); h.set('Name', 'Dawn'); h.review(); h.click('Save');
    await settle();
    const saved = h.persist(h.calls.at(-1));
    if (lostReply) {
      h.gate().reject(Error('No reply'));
      await settle(); h.click('Refresh');
    } else h.gate().resolve(saved);
    await settle();
    assert.equal(h.applied.length, 1);
    assert.equal(h.el('Documents').value, saved.id);
    assert.equal(h.el('Dialog').dataset.dirty, 'false');
    assert.equal(h.el('Save').disabled, true);
    assert.equal(h.el('Error').hidden, false);
    assert.equal(h.el('Error').textContent, '组装已保存，但构建目录刷新失败。请刷新状态核对。');
    assert.equal(h.calls.filter(x => x.action === 'assembly-save').length, 1);
    h.controller.dispose();
  }
});

test('preparing the reviewed bytes never dispatches after the editor becomes unavailable', async () => {
  for (const change of [{ dirty: true }, { creating: true }, { editable: false }, { busy: true }]) {
    const h = await harness();
    await h.open(); h.add(1); h.set('Name', 'Dawn'); h.review();
    assert.equal(h.el('Save').disabled, false);
    h.click('Save');
    Object.assign(h.context, change);
    await settle();
    assert.equal(h.calls.filter(row => row.action === 'assembly-save').length, 0, JSON.stringify(change));
    assert.equal(h.controller.isBusy(), false);
    assert.equal(h.el('Name').value, 'Dawn');
    Object.assign(h.context, { dirty: false, creating: false, busy: false, editable: true });
    h.controller.refresh();
    assert.equal(h.el('Save').disabled, true);
    h.review();
    assert.equal(h.el('Save').disabled, false);
    h.controller.dispose();
  }
});

test('changing the visible draft during preparation requires a new review before saving', async () => {
  const h = await harness();
  await h.open(); h.add(1); h.review(); h.click('Save');
  h.el('Name').value = 'Late title';
  await settle();
  assert.equal(h.calls.filter(row => row.action === 'assembly-save').length, 0);
  assert.equal(h.el('Save').disabled, true);
  assert.equal(h.el('Name').value, 'Late title');
  h.review();
  assert.equal(JSON.parse(h.el('Source').textContent).title, 'Late title');
  h.controller.dispose();
});

test('an observed source change cannot revive either a comparison in flight or a completed review', async () => {
  for (const stage of ['reading', 'reviewed', 'preparing']) {
    const { h, read, reply } = await inputComparison();
    if (stage !== 'reading') {
      read.resolve(reply); await settle();
      assert.equal(h.el('Save').disabled, false);
    }
    if (stage === 'preparing') h.click('Save');
    const sourceToken = h.context.sourceToken;
    h.context.sourceToken = 'other'; h.controller.refresh();
    h.context.sourceToken = sourceToken; h.controller.refresh();
    if (stage === 'reading') read.resolve(reply);
    await settle();
    assert.equal(h.calls.filter(row => row.action === 'assembly-save').length, 0, stage);
    assert.equal(h.el('Save').disabled, true, stage);
    assert.equal(h.el('InputImpact').hidden, true, stage);
    assert.equal(h.el('Review').hidden, true, stage);
    assert.equal(h.el('InputMap').value, id(6));
    h.review(); await settle();
    assert.equal(h.el('Save').disabled, false, stage);
    h.controller.dispose();
  }
});

test('a failed catalog refresh retires the old review while keeping the draft for a fresh read', async () => {
  let fail = false;
  const h = await harness({ request: async payload => {
    assert.equal(payload.action, 'assembly-list');
    if (fail) throw Error('Catalog unavailable');
    return copy(h.catalog());
  } });
  await h.open(); h.add(1); h.set('Name', 'Bridge'); h.review();
  assert.equal(h.el('Save').disabled, false);
  fail = true; h.click('Refresh'); await settle();
  assert.equal(h.el('Save').disabled, true);
  assert.equal(h.el('Review').hidden, true);
  assert.equal(h.el('Name').value, 'Bridge');
  assert.equal(h.el('Error').hidden, false);
  fail = false; h.click('Refresh'); await settle(); h.review();
  assert.equal(h.el('Save').disabled, false);
  assert.equal(JSON.parse(h.el('Source').textContent).title, 'Bridge');
  h.controller.dispose();
});

test('a late receipt never rebuilds over unrelated work and never sends another save', async () => {
  for (const change of [{ dirty: true }, { creating: true }, { editable: false }, { busy: true }]) {
    const h = await harness();
    await h.open(); h.add(1); h.review(); h.click('Save'); await settle();
    const saved = h.persist(h.calls.at(-1));
    Object.assign(h.context, change);
    h.gate().resolve(saved); await settle();
    assert.equal(h.applied.length, 0, JSON.stringify(change));
    assert.equal(h.el('Dialog').dataset.dirty, 'false');
    assert.equal(h.el('Documents').value, saved.id);
    assert.equal(h.el('Error').textContent, '组装已保存，但构建目录刷新失败。请刷新状态核对。');
    Object.assign(h.context, { dirty: false, creating: false, busy: false, editable: true });
    h.controller.refresh();
    assert.equal(h.el('Save').disabled, true);
    assert.equal(h.calls.filter(row => row.action === 'assembly-save').length, 1);
    h.controller.dispose();
  }
});
