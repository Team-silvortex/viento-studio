import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { dialogHarness } from './dialog-harness.mjs';
import { PROJECT_INPUT_MAP_KEYS, validateProjectInputMap, inspectProjectInputMap } from '../../engine/project-input-map.mjs';
import en from '../../web/i18n/en.js';
import ja from '../../web/i18n/ja.js';
const copy = value => JSON.parse(JSON.stringify(value));
async function harness(mode = 'create', settings = {}) {
 const context = { mode, token:'one', path:'documents/input/map.json', content:JSON.stringify({format:'viento-input-map',schemaVersion:1,actions:[{name:'jump',keys:['Space']}]}), documentRoot:'documents', documentTypes:[{id:'document',label:'文档'}] }, writes=[], languages=[], contextRequests=[], receipts=[];
 const h=await dialogHarness('app-input-map',{PROJECT_INPUT_MAP_KEYS,inspectProjectInputMap,validateProjectInputMap:value=>validateProjectInputMap(copy(value)),onLanguageChange:fn=>{languages.push(fn);return()=>languages.splice(languages.indexOf(fn),1);}});
 const getContext = request => { contextRequests.push(request); return settings.getContext ? settings.getContext(request,context) : request?.create === true ? {...context,mode:'create',token:'create:'+context.token} : context; };
 const controller=h.runtime.setupInputMap({getContext,applyDraft:(proposal,guard)=>{assert.equal(guard.isCurrent(),true);if(settings.applyDraft)return settings.applyDraft(proposal,guard);writes.push(copy(proposal));const receipt={applied:true,content:proposal.content,sourcePath:proposal.sourcePath,documentType:proposal.documentType,focus(){}};receipts.push(receipt);return receipt;}});
 const el=id=>h.element('inputMap'+id), click=id=>el(id).click(), set=(id,value,event='input')=>{el(id).value=value;el(id).dispatch(event);};
 return {...h,context,controller,el,click,set,writes,languages,contextRequests,receipts};
}
test('new input map uses a reviewed draft and requires ordinary document save',async()=>{
 const h=await harness();assert.equal(h.controller.open(),true); assert.equal(h.el('Path').value,'documents/input/input-map.json');
 h.set('Name','move_left');h.set('KeyChoice','ArrowLeft','change');h.click('AddKey');
 h.click('Check');assert.equal(h.el('Apply').disabled,false); const data=JSON.parse(h.el('After').textContent);
 assert.deepEqual(data.actions,[{name:'move_left',keys:['KeyA','ArrowLeft']}]); assert.equal(h.writes.length,0);
 h.click('Apply'); assert.equal(h.writes.length,1);assert.equal(h.writes[0].sourcePath,'documents/input/input-map.json');assert.equal(h.writes[0].documentType,'document');assert.equal(h.el('Dialog').open,false);
});
test('invalid names, duplicate names, forbidden keys and invalid path retain draft and cannot apply',async()=>{
 const h=await harness();h.controller.open(); h.set('Name','ui_down');h.click('Check');assert.equal(h.el('Apply').disabled,true);
 h.set('Name','move_left');h.click('AddAction');h.set('Name','move_left');h.click('Check');assert.equal(h.el('Apply').disabled,true);
 h.set('Name','move_right');h.set('KeyChoice','Escape','change');h.click('AddKey');h.set('Path','documents/../map.json');h.click('Check');assert.equal(h.el('Apply').disabled,true);
 assert.equal(h.writes.length,0);assert.equal(h.el('Name').value,'move_right');
});
test('cancel protects changes; stale session and post-review changes cannot apply',async()=>{
 const h=await harness('edit');h.controller.open();h.set('Name','leap');h.runtime.window.confirm=()=>false;h.click('Cancel');assert.equal(h.el('Dialog').open,true);
 h.click('Check');h.el('Name').value='silent';h.click('Apply');assert.equal(h.writes.length,0);h.click('Check');h.context.token='new';h.click('Apply');assert.equal(h.writes.length,0);
});
test('language refresh preserves action drafts and only supported keys are offered',async()=>{
 const h=await harness();h.controller.open();h.set('Name','move_right');h.set('KeyChoice','Digit1','change');for(const fn of h.languages)fn();
 assert.equal(h.el('Name').value,'move_right');assert.equal(h.el('KeyChoice').value,'Digit1');
 assert.deepEqual(h.el('KeyChoice').children.map(option=>option.value),PROJECT_INPUT_MAP_KEYS);
 const source=await fs.readFile(new URL('../../web/modules/app-input-map.js',import.meta.url),'utf8');for(const match of source.matchAll(/data-i18n="([^"]+)"/g)){assert.equal(typeof en[match[1]],'string',match[1]+' en');assert.equal(typeof ja[match[1]],'string',match[1]+' ja');}
});


test('modal isolates save shortcuts and protects IME composition from Escape',async()=>{
 const h=await harness();h.controller.open();h.set('Path','documents/input/中文.json');
 let parentKeys=0, prompts=0;h.document.body.addEventListener('keydown',()=>parentKeys++);h.runtime.window.confirm=()=>{prompts++;return false;};
 for(const modifier of ['ctrlKey','metaKey']){
  const save=h.el('Path').dispatch('keydown',{bubbles:true,key:'s',[modifier]:true});
  assert.equal(save.defaultPrevented,true);assert.equal(save.stopped,true);assert.equal(h.el('Dialog').open,true);
 }
 const normal=h.el('Path').dispatch('keydown',{bubbles:true,key:'a'});
 assert.equal(normal.defaultPrevented,undefined);assert.equal(normal.stopped,true);assert.equal(parentKeys,0);
 h.el('Path').dispatch('compositionstart',{bubbles:true});
 const composingEscape=h.el('Path').dispatch('keydown',{bubbles:true,key:'Escape'});
 assert.equal(composingEscape.defaultPrevented,true);assert.equal(composingEscape.stopped,true);
 const cancel=h.el('Dialog').dispatch('cancel');assert.equal(cancel.defaultPrevented,true);assert.equal(h.el('Dialog').open,true);assert.equal(prompts,0);
 h.el('Path').dispatch('compositionend',{bubbles:true});
 for(const props of [{isComposing:true},{keyCode:229},{repeat:true}]){
  const event=h.el('Path').dispatch('keydown',{bubbles:true,key:'Escape',...props});assert.equal(event.defaultPrevented,true);assert.equal(h.el('Dialog').open,true);assert.equal(prompts,0);
 }
 h.el('Path').dispatch('keydown',{bubbles:true,key:'Escape'});assert.equal(prompts,1);assert.equal(h.el('Dialog').open,true);assert.equal(h.el('Path').value,'documents/input/中文.json');
 h.runtime.window.confirm=()=>true;h.el('Path').dispatch('keydown',{bubbles:true,key:'Escape'});assert.equal(h.el('Dialog').open,false);assert.equal(h.writes.length,0);
});


test('explicit create uses create context even when the current ordinary document is an editable input map',async()=>{
 const h=await harness('edit'),created=[],cancelled=[];
 assert.equal(h.controller.openCreate({onCreated:receipt=>{assert.equal(h.el('Dialog').open,false);created.push(receipt);},onCancel:()=>cancelled.push(true)}),true);
 assert.equal(h.el('Name').value,'move_left');assert.equal(h.el('Path').value,'documents/input/input-map.json');assert.equal(h.el('CreateFields').hidden,false);
 assert.equal(h.el('EditSource').hidden,true);assert.equal(h.el('SourcePath').textContent,'');
 assert.equal(h.el('Path').disabled,false);assert.equal(h.el('Type').disabled,false);
 h.set('Name','pause');h.set('Path','documents/input/new-map.json');h.click('Check');assert.equal(h.el('Before').textContent,'');assert.equal(h.writes.length,0);
 assert.equal(h.el('Prior').hidden,true);assert.ok(h.document.activeElement===h.el('ReviewTitle'));
 h.click('Apply');assert.equal(h.writes.length,1);assert.equal(h.writes[0].mode,'create');assert.equal(h.writes[0].token,'create:one');assert.equal(h.writes[0].before,'');assert.equal(h.writes[0].sourcePath,'documents/input/new-map.json');assert.equal(h.writes[0].documentType,'document');
 assert.equal(created.length,1);assert.equal(created[0],h.receipts[0]);assert.equal(typeof created[0].focus,'function');assert.equal(cancelled.length,0);h.el('Apply').dispatch('click');h.el('Cancel').dispatch('click');assert.equal(created.length,1);assert.equal(cancelled.length,0);
 assert.ok(h.contextRequests.some(request=>request?.create===true));assert.equal(h.context.content.includes('jump'),true);assert.equal(h.context.path,'documents/input/map.json');
});

test('ordinary open and toolbar continue editing the current map without forced-create requests or callbacks',async()=>{
 const h=await harness('edit');assert.equal(h.controller.open(),true);assert.equal(h.el('Name').value,'jump');assert.equal(h.el('CreateFields').hidden,true);h.set('Name','leap');h.click('Check');h.click('Apply');assert.equal(h.writes[0].mode,'edit');assert.equal(h.writes[0].sourcePath,h.context.path);
 assert.equal(h.contextRequests.every(request=>request===undefined),true);h.el('Btn').click();assert.equal(h.el('Name').value,'jump');assert.equal(h.el('CreateFields').hidden,true);h.click('Cancel');
});

test('explicit create never silently falls back to edit when the host rejects create ownership',async()=>{
 const h=await harness('edit',{getContext:(_request,context)=>context}),created=[],cancelled=[];
 assert.equal(h.controller.openCreate({onCreated:value=>created.push(value),onCancel:()=>cancelled.push(true)}),false);assert.equal(h.el('Dialog').open,false);assert.equal(h.writes.length,0);assert.equal(created.length,0);assert.equal(cancelled.length,0);
 assert.equal(h.controller.open(),true);assert.equal(h.el('Name').value,'jump');h.click('Cancel');assert.equal(cancelled.length,0);
});

test('cancel continuation fires exactly once only after confirmed close and is replaced on reopen',async()=>{
 const h=await harness('edit');let cancelled=0,created=0,nextCancelled=0;
 assert.equal(h.controller.openCreate({onCreated:()=>created++,onCancel:()=>cancelled++}),true);h.set('Name','pause');h.runtime.window.confirm=()=>false;h.click('Cancel');assert.equal(h.el('Dialog').open,true);assert.equal(cancelled,0);
 h.runtime.window.confirm=()=>true;h.click('Close');assert.equal(h.el('Dialog').open,false);assert.equal(cancelled,1);h.el('Dialog').dispatch('cancel');h.el('Cancel').dispatch('click');assert.equal(cancelled,1);
 assert.equal(h.controller.openCreate({onCancel:()=>nextCancelled++}),true);h.click('Cancel');assert.equal(nextCancelled,1);assert.equal(cancelled,1);assert.equal(created,0);assert.equal(h.writes.length,0);
});

test('forced-create ownership changes permanently revoke review even after observed token or mode ABA',async()=>{
 for(const field of ['token','mode']){
  let forceMode='create';const h=await harness('edit',{getContext:(request,context)=>request?.create?{...context,mode:forceMode,token:'forced:'+context.token}:context});let created=0,cancelled=0;
  assert.equal(h.controller.openCreate({onCreated:()=>created++,onCancel:()=>cancelled++}),true);h.set('Name','restart_game');h.click('Check');assert.equal(h.el('Apply').disabled,false);
  if(field==='token')h.context.token='other';else forceMode='edit';h.controller.refresh();assert.equal(h.el('Apply').disabled,true);
  if(field==='token')h.context.token='one';else forceMode='create';h.controller.refresh();h.el('Apply').dispatch('click');h.el('Check').dispatch('click');assert.equal(h.writes.length,0);assert.equal(created,0);assert.equal(h.el('Name').value,'restart_game');assert.equal(h.el('Apply').disabled,true);h.click('Cancel');assert.equal(cancelled,1);
 }
});

test('accepted draft survives throwing continuation callbacks and still requires ordinary Save',async()=>{
 for(const callback of [()=>{throw Error('callback failed');},async()=>{throw Error('async callback failed');}]){
  const h=await harness('edit');assert.equal(h.controller.openCreate({onCreated:callback,onCancel:()=>assert.fail('successful creation is not cancellation')}),true);h.set('Name','pause');h.click('Check');const after=h.el('After').textContent;h.click('Apply');await Promise.resolve();await Promise.resolve();assert.equal(h.writes.length,1);assert.equal(h.writes[0].content,after);assert.equal(h.el('Dialog').open,false);assert.equal(h.el('Error').textContent,'');
  assert.equal(h.controller.open(),true);assert.equal(h.el('Name').value,'jump');h.click('Cancel');
 }
});

test('dispose drops continuations and old source guards cannot reacquire an equal reopened session',async()=>{
 let held;const h=await harness('edit',{applyDraft:(proposal,guard)=>{held=guard.isCurrent;return{applied:true,content:proposal.content};}});let created=0,cancelled=0;
 assert.equal(h.controller.openCreate({onCreated:()=>created++,onCancel:()=>cancelled++}),true);h.click('Check');assert.equal(h.el('Apply').disabled,false);h.click('Apply');assert.equal(created,1);assert.equal(held(),false);
 assert.equal(h.controller.openCreate({onCreated:()=>created++,onCancel:()=>cancelled++}),true);h.click('Check');assert.equal(held(),false);const oldApply=h.el('Apply'),oldCancel=h.el('Cancel');h.controller.dispose();oldApply.dispatch('click');oldCancel.dispatch('click');assert.equal(created,1);assert.equal(cancelled,0);assert.equal(h.controller.openCreate({onCancel:()=>cancelled++}),false);
});

test('declined draft retains typed input and can be checked again without notifying the continuation',async()=>{
 let accept=false;const h=await harness('edit',{applyDraft:proposal=>accept?{applied:true,content:proposal.content,sourcePath:proposal.sourcePath}:{applied:false}});let created=0,cancelled=0;
 assert.equal(h.controller.openCreate({onCreated:()=>created++,onCancel:()=>cancelled++}),true);h.set('Name','pause');h.click('Check');h.click('Apply');assert.equal(created,0);assert.equal(cancelled,0);assert.equal(h.el('Dialog').open,true);assert.equal(h.el('Name').value,'pause');assert.equal(h.el('Apply').disabled,true);
 accept=true;h.click('Check');h.click('Apply');assert.equal(created,1);assert.equal(cancelled,0);assert.equal(h.el('Dialog').open,false);
});

test('replace a selected key in place, warn about shared actions, review exact source and keep the same action', async () => {
 const h = await harness('edit');
 const raw = '\uFEFF{\r\n "format":"viento-input-map","schemaVersion":1e0,"actions":[{"keys":["Space", "\\u004beyA"],"name":"jump"}, {"name":"dash","keys":["KeyC"]}]}\r\n';
 h.context.content = raw;
 assert.ok(h.controller.open());
 h.set('Keys','KeyA','change'); h.set('KeyChoice','KeyC','change');
 assert.match(h.el('KeyUsage').textContent,/dash/);
 assert.match(h.el('ReplaceKey').textContent,/KeyA/);
 h.click('Check');assert.equal(h.el('Apply').disabled,false);
 h.click('ReplaceKey');
 assert.equal(h.el('Apply').disabled, true);
 assert.equal(h.el('Keys').value, 'KeyC');assert.equal(h.el('Name').value, 'jump');
 assert.ok(h.el('Keys') === h.document.activeElement);
 assert.equal(h.el('ReplaceKey').disabled,true);assert.equal(h.el('AddKey').disabled,true);
 h.set('KeyChoice','Space','change');assert.equal(h.el('ReplaceKey').disabled,true);
 h.click('ReplaceKey');h.click('Check');
 const after = raw.replace('"\\u004beyA"', '"KeyC"');
 assert.equal(h.el('Before').textContent,raw);assert.equal(h.el('After').textContent,after);
 assert.equal(h.writes.length,0);h.click('Apply');
 assert.equal(h.writes.length,1);assert.equal(h.writes[0].content,after);
});

test('replacement works with a single key and a full action, then stale sessions cannot edit or apply', async () => {
 for (const size of [1,16]) {
  const h = await harness('edit'), model = JSON.parse(h.context.content);
  model.actions[0].keys = PROJECT_INPUT_MAP_KEYS.slice(0,size);h.context.content=JSON.stringify(model);
  h.controller.open();h.set('KeyChoice','Tab','change');
  assert.equal(h.el('RemoveKey').disabled,size===1);
  assert.equal(h.el('AddKey').disabled,size===16);
  assert.equal(h.el('ReplaceKey').disabled,false);h.click('ReplaceKey');
  assert.equal(h.el('Keys').children.length,size);assert.equal(h.el('Keys').value,'Tab');
  h.set('KeyChoice','Space','change');h.click('Check');h.context.token='other';h.controller.refresh();
  assert.equal(h.el('ReplaceKey').disabled,true);assert.equal(h.el('Apply').disabled,true);
  h.click('ReplaceKey');h.click('Apply');assert.equal(h.writes.length,0);assert.equal(h.el('Keys').value,'Tab');
 }
});


test('a diagnostic fills only the current saved layout and can be discarded or changed before review', async () => {
 const h=await harness('edit');
 const hint={ token:h.context.token,path:h.context.path,actionName:'save_checkpoint',key:'KeyS' };
 for(const patch of [{ token:'other' },{ path:'else.json' },{ key:'Space' },{ key:'KeyA' },{ key:null },
   { actionName:'jump' },{ actionName:'ui_cancel' }]) {
   assert.equal(h.controller.openMissing({...hint,...patch}),false);
   assert.equal(h.el('Dialog').open,false);
 }
 assert.equal(h.controller.openMissing(hint),true);
 assert.equal(h.el('Name').value,hint.actionName);
 assert.equal(h.el('KeyChoice').value,hint.key);
 assert.equal(h.el('EditSource').hidden,false);assert.equal(h.el('SourcePath').textContent,h.context.path);
 assert.equal(h.el('Path').disabled,true);assert.equal(h.el('Type').disabled,true);
 assert.equal(h.el('Keys').value,hint.key);
 assert.equal(h.el('Dialog').dataset.dirty,'true');
 assert.equal(h.el('Apply').disabled,true);
 assert.equal(h.el('CheckpointWarning').hidden,true);
 h.runtime.window.confirm=()=>false;
 h.click('Close');assert.equal(h.el('Dialog').open,true);
 h.runtime.window.confirm=()=>true;
 h.click('Close');assert.equal(h.el('Dialog').open,false);
 assert.equal(h.writes.length,0);
 assert.equal(h.controller.openMissing(hint),true);
 h.set('KeyChoice','Space','change');h.click('AddKey');
 assert.equal(h.el('CheckpointWarning').hidden,false);
 assert.match(h.el('CheckpointWarning').textContent,/检查点/);
 h.click('Check');assert.equal(h.el('Apply').disabled,false);
 h.set('Keys','Space','change');h.click('RemoveKey');
 assert.equal(h.el('CheckpointWarning').hidden,true);
 assert.equal(h.el('Apply').disabled,true);
 h.el('Review').open=false;
 h.click('Check');assert.equal(h.el('Before').textContent,h.context.content);
 assert.equal(h.el('Review').open,true);assert.equal(h.el('Prior').hidden,false);
 assert.ok(h.document.activeElement===h.el('ReviewTitle'));
 h.context.token='new';h.click('Apply');assert.equal(h.writes.length,0);
 h.controller.dispose();
 assert.equal(h.controller.openMissing({...hint,token:'new'}),false);
});

test('the missing action can be rebound in the same form and only the reviewed draft is handed to the editor', async () => {
 const h=await harness('edit');
 const hint={token:h.context.token,path:h.context.path,actionName:'continue_checkpoint',key:'KeyC'};
 assert.equal(h.controller.openMissing(hint),true);
 h.set('KeyChoice','KeyQ','change');h.click('ReplaceKey');
 h.click('Check');h.click('Apply');h.click('Apply');
 assert.equal(h.writes.length,1);assert.equal(h.writes[0].before,h.context.content);
 assert.deepEqual(JSON.parse(h.writes[0].content).actions,[{name:'jump',keys:['Space']},{name:'continue_checkpoint',keys:['KeyQ']}]);
 assert.equal(h.writes[0].sourcePath,h.context.path);
});


test('freeing a secondary key is a discardable draft for the exact competing assignment',async()=>{
 const h=await harness('edit');
 const layout={format:'viento-input-map',schemaVersion:1,actions:[
   { name:'save_checkpoint',keys:['KeyS'] }, { name:'pause',keys:['KeyP','KeyS'] }]};
 h.context.content=JSON.stringify(layout);
 const hint={token:h.context.token,path:h.context.path,actionName:'pause',key:'KeyS',checkpointAction:'save_checkpoint'};
 for(const patch of [{token:'other'},{path:'elsewhere.json'},{key:'KeyP'}, {actionName:'save_checkpoint'},
   {checkpointAction:'pause'},{checkpointAction:'continue_checkpoint'}]) {
   assert.equal(h.controller.openRemoval({...hint,...patch}),false);assert.equal(h.el('Dialog').open,false);
 }
 assert.equal(h.controller.openRemoval(hint),true);
 assert.equal(h.el('Name').value,'pause');assert.equal(h.el('Keys').value,'KeyP');
 assert.equal(h.el('CheckpointWarning').hidden,true);
 assert.equal(h.el('Apply').disabled,true);assert.equal(h.el('Dialog').dataset.dirty,'true');
 h.runtime.window.confirm=()=>false;h.click('Cancel');assert.equal(h.el('Dialog').open,true);
 h.runtime.window.confirm=()=>true;h.click('Close');assert.equal(h.writes.length,0);
 assert.equal(h.controller.openRemoval(hint),true);h.click('Check');
 assert.equal(h.el('Before').textContent,JSON.stringify(layout));
 const after=copy(layout);after.actions[1].keys.pop();
 assert.equal(h.el('After').textContent,JSON.stringify(after));
 h.click('Apply');h.click('Apply');assert.equal(h.writes.length,1);
 assert.equal(h.writes[0].content,JSON.stringify(after));
 for(const keys of [['KeyS','KeyP'],['KeyS']]){
   layout.actions[1].keys=keys;
   h.context.content=JSON.stringify(layout);
   assert.equal(h.controller.openRemoval(hint),false);
 }
});

function activate(h, id) {
  const button = h.el(id);
  assert.equal(button.disabled, false, id + ' is unavailable');
  button.focus();
  button.click();
}
function focused(h, id) {
  assert.equal(h.document.activeElement?.id, 'inputMap' + id);
  assert.equal(h.el(id).disabled, false);
}

test('keyboard add keeps both duplicate and shared-key guidance on the selected binding', async () => {
  const h = await harness('edit');
  h.context.content = JSON.stringify({ format: 'viento-input-map', schemaVersion: 1,
    actions: [{ name: 'jump', keys: ['Space'] }, { name: 'dash', keys: ['KeyD'] }] });
  h.controller.open();
  h.set('KeyChoice', 'KeyD', 'change');
  assert.match(h.el('KeyUsage').textContent, /dash/);
  activate(h, 'AddKey');
  focused(h, 'Keys');
  assert.equal(h.el('Keys').value, 'KeyD');
  assert.equal(h.el('AddKey').getAttribute('aria-describedby'), 'inputMapKeyUsage');
  assert.match(h.el('KeyUsage').textContent, /已绑定 KeyD/);
  assert.match(h.el('KeyUsage').textContent, /dash/);
  assert.ok(h.el('AddKey').disabled && h.el('ReplaceKey').disabled);
  h.click('AddKey');
  h.click('Check');
  assert.deepEqual(JSON.parse(h.el('After').textContent).actions[0].keys, ['Space', 'KeyD']);
  assert.equal(h.writes.length, 0);
});

test('removing the second binding retains keyboard access to the surviving key', async () => {
  const h = await harness('edit');
  h.controller.open();
  h.set('KeyChoice', 'KeyJ', 'change');
  h.click('AddKey');
  activate(h, 'RemoveKey');
  focused(h, 'Keys');
  assert.equal(h.el('Keys').value, 'Space');
  assert.ok(h.el('RemoveKey').disabled);
  assert.equal(h.el('Dialog').dataset.dirty, 'false');
  assert.equal(h.writes.length, 0);
});

test('removing an action focuses the surviving action when the remove button disables', async () => {
  const h = await harness('edit');
  h.controller.open();
  h.click('AddAction');
  h.set('Name', 'dash');
  activate(h, 'RemoveAction');
  focused(h, 'Actions');
  assert.equal(h.el('Name').value, 'jump');
  assert.ok(h.el('RemoveAction').disabled);
  assert.equal(h.el('Dialog').dataset.dirty, 'false');
  assert.equal(h.writes.length, 0);
});

test('failed handoff keeps a draft and offers a keyboard path to review it again', async () => {
  const h = await harness('edit', { applyDraft: () => ({ applied: false }) });
  h.controller.open();
  h.set('Name', 'dash');
  h.click('Check');
  activate(h, 'Apply');
  focused(h, 'Check');
  assert.ok(h.el('Apply').disabled);
  assert.equal(h.el('Name').value, 'dash');
  assert.equal(h.el('Error').hidden, false);
  h.click('Check');
  assert.equal(JSON.parse(h.el('After').textContent).actions[0].name, 'dash');
});

test('a changed owner cannot keep focus on a disabled Apply or receive the previous draft', async () => {
  const h = await harness('edit');
  h.controller.open();
  h.set('Name', 'dash');
  h.click('Check');
  h.el('Apply').focus();
  h.context.token = 'two';
  h.context.content = h.context.content.replace('jump', 'swim');
  h.controller.refresh();
  focused(h, 'Close');
  h.click('Apply');
  assert.equal(h.writes.length, 0);
  h.runtime.window.confirm = () => true;
  h.click('Cancel');
  h.controller.open();
  assert.equal(h.el('Name').value, 'swim');
  assert.ok(h.el('Apply').disabled);
});

test('native text undo and redo events invalidate review and cancellation respects the current draft', async () => {
  const h = await harness('edit');
  const opener = h.el('Btn');
  opener.focus();
  opener.click();
  const name = h.el('Name');
  h.set('Name', 'dash');
  for (const [inputType, text, dirty] of [['historyUndo','jump','false'], ['historyRedo','dash','true']]) {
    h.click('Check');
    assert.equal(h.el('Apply').disabled, false);
    name.focus();
    const shortcut = name.dispatch('keydown', { key:'z', ctrlKey:true, shiftKey:inputType === 'historyRedo', bubbles:true });
    assert.ok(shortcut.stopped && !shortcut.defaultPrevented);
    name.value = text;
    name.dispatch('input', { inputType, bubbles:true });
    focused(h, 'Name');
    assert.equal(h.el('Dialog').dataset.dirty, dirty);
    assert.ok(h.el('Review').hidden && h.el('Apply').disabled);
  }
  h.runtime.window.confirm = () => false;
  name.dispatch('keydown', { key:'Escape', bubbles:true });
  focused(h, 'Name');
  assert.equal(name.value, 'dash');
  assert.ok(h.el('Dialog').open);
  h.runtime.window.confirm = () => true;
  name.dispatch('keydown', { key:'Escape', bubbles:true });
  assert.equal(h.el('Dialog').open, false);
  focused(h, 'Btn');
  assert.equal(h.writes.length, 0);
  opener.click();
  assert.equal(name.value, 'jump');
  assert.ok(h.el('Apply').disabled);
});

test('short viewports let the whole input form scroll instead of shrinking the body to zero', async () => {
  const css = await fs.readFile(new URL('../../web/project-assembly.css', import.meta.url), 'utf8');
  const short = css.match(/@media\s*\(max-height:[^)]+\)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/)?.[1] ?? '';
  assert.match(short, /\.project-assembly\[open\]\s*\{[^}]*overflow:\s*auto/);
  assert.match(short, /\.project-assembly\s*>\s*\*\s*\{[^}]*flex:\s*none/);
  assert.match(short, /\.project-assembly\s+\.project-assembly-body\s*\{[^}]*overflow:\s*visible/);
});

test('a silently changed action stays visible and requires a fresh review before handoff', async () => {
  const h = await harness('edit');
  h.controller.open(); h.click('Check');
  h.el('Name').value = 'glide';
  activate(h, 'Apply');
  assert.equal(h.writes.length, 0);
  assert.equal(h.el('Review').hidden, true);
  assert.equal(h.el('Apply').disabled, true);
  assert.equal(h.el('Name').value, 'glide');
  assert.equal(h.el('Dialog').dataset.dirty, 'true');
  focused(h, 'Check');
  h.click('Check');
  assert.equal(JSON.parse(h.el('After').textContent).actions[0].name, 'glide');
  assert.equal(h.el('Name').value, 'glide');
  h.click('Apply');
  assert.equal(JSON.parse(h.writes[0].content).actions[0].name, 'glide');
});

test('checking the visible action twice never restores the previous name or approves different text', async () => {
  const h = await harness('edit');
  h.controller.open();
  h.el('Name').value = 'glide';
  for (let i = 0; i < 2; i++) {
    h.click('Check');
    assert.equal(h.el('Name').value, 'glide');
    assert.equal(JSON.parse(h.el('After').textContent).actions[0].name, 'glide');
    assert.equal(h.el('Apply').disabled, false);
  }
  assert.equal(h.writes.length, 0);
});

test('an ordinary form cannot reuse an old review after seeing the editor change and return', async () => {
  for (const mode of ['create', 'edit']) {
    const h = await harness(mode);
    h.controller.open(); h.set('Name', 'glide'); h.click('Check');
    h.context.token = 'away';
    activate(h, 'Apply');
    assert.equal(h.writes.length, 0);
    focused(h, 'Close');
    assert.equal(h.el('Review').hidden, true);
    assert.equal(h.el('After').textContent, '');
    h.context.token = 'one';
    h.controller.refresh();
    assert.equal(h.el('Check').disabled, true);
    assert.equal(h.el('Apply').disabled, true);
    assert.equal(h.el('Name').value, 'glide');
    h.click('Apply');
    assert.equal(h.writes.length, 0);
    h.runtime.window.confirm = () => true;
    h.click('Cancel');
    assert.equal(h.controller.open(), true);
    assert.equal(h.el('Check').disabled, false);
  }
});

test('a synchronous host refresh during a successful handoff still closes the accepted form once', async () => {
  let accepted = 0, focusedEditor = 0;
  const h = await harness('edit', { applyDraft(proposal) {
    accepted++;
    h.context.content = proposal.content;
    h.context.token = 'accepted';
    h.controller.refresh();
    return { applied: true, content: proposal.content, focus() { focusedEditor++; } };
  } });
  h.controller.open(); h.set('Name', 'glide'); h.click('Check');
  activate(h, 'Apply');
  assert.equal(h.el('Dialog').open, false);
  assert.equal(accepted, 1);
  assert.equal(focusedEditor, 1);
  h.controller.open();
  assert.equal(h.el('Name').value, 'glide');
  assert.equal(h.el('Apply').disabled, true);
});
