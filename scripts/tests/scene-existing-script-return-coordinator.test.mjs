import test from 'node:test';import assert from 'node:assert/strict';
import { dialogHarness, flushDialogs } from './dialog-harness.mjs';
import { createSceneScriptReturnHost } from '../../web/modules/app-scene-script-return-host.js';
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`,rev=c=>'sha256:'+c.repeat(64);
const origin={worldId:'world:'+'a'.repeat(64),documentRoot:'documents',scene:{objectId:id(1),objectRevision:rev('b'),sourcePath:'documents/scenes/game.json',sourceRevision:rev('c')},backendId:'org.viento.godot4',language:'gdscript'};
const request={source:{sourcePath:'documents/behaviors/game.json'},scene:origin.scene,backendId:origin.backendId,language:origin.language};
const settle=async()=>{for(let n=0;n<6;n++)await flushDialogs()};const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return{promise,resolve}};
async function fixture(t,options={}){
 const h=await dialogHarness('app-scene-script-return'),context={editable:true,busy:false,dirty:true,creating:false,workspaceId:id(9),editorSession:'1',sourcePath:request.source.sourcePath,content:'raw draft'};
 const held={ticket:Object.freeze({}),origin},formTicket=Object.freeze({}),calls=[],tokens=[];let picker,pickerRequest;
 const host=createSceneScriptReturnHost({getContext:()=>({...context}),openSource:async(path,ports)=>{calls.push('open');assert.equal(ports.isCurrent(),true);context.sourcePath=request.source.sourcePath;context.content='baseline';context.editorSession='return';return true}});
 const ports={begin(input){const token=host.begin(input);if(token)tokens.push(token);return token},get:token=>host.get(token),clear:token=>host.clear(token),draftCreated:(token,receipt)=>host.draftCreated(token,receipt),returnSource:(token,options)=>host.returnSource(token,{isCurrent:options.isCurrent})};
 const controller=h.runtime.setupSceneScriptReturn({host:ports,existing:{async prepare(input,ports){calls.push('prepare');assert.equal(input,request);if(options.prepare)return options.prepare(input,ports);context.dirty=false;context.content='baseline';return held},async inspect(){calls.push('inspect-existing');return{format:'viento-scene-behavior-directory',schemaVersion:1,worldId:origin.worldId,documentRoot:origin.documentRoot,scene:{...origin.scene},sources:[]}},restore(ticket){calls.push('restore');assert.equal(ticket,held.ticket);if(options.restore===false)return false;context.content='raw draft';context.dirty=true;return true},release(ticket){calls.push('release');assert.equal(ticket,held.ticket);return true}},
 inspect:()=>assert.fail('existing return must not use first-create directory'),openScript(options){calls.push('picker');pickerRequest=options;picker=h.document.createElement('dialog');h.document.body.append(picker);picker.showModal();return true},suspendExistingBehavior(input){calls.push('suspend');assert.equal(input,request);return options.suspend===false?false:formTicket},resumeExistingBehavior(ticket,ports){calls.push('resume');assert.equal(ticket,formTicket);assert.equal(ports.isCurrent(),true);assert.equal(context.content,'raw draft');return true},discardExistingBehavior(ticket){calls.push('discard');assert.equal(ticket,formTicket);return true}});
 t.after(()=>controller.dispose());h.runtime.window.confirm=()=>true;
 const el=suffix=>h.document.getElementById('sceneBehaviorScript'+suffix);
 return{...h,controller,context,host,tokens,calls,held,el,cancel(){picker.close();pickerRequest.onCancel();controller.refresh()},async back(){el('Return').click();await settle()}};
}
test('existing dirty raw source and form return through saved directory with one explicit restore and no automatic Save/link',async t=>{
 const h=await fixture(t);assert.equal(await h.controller.requestExisting(request),true);assert.deepEqual(h.calls,['prepare','suspend','picker']);assert.equal(h.context.dirty,false);h.cancel();await h.back();assert.deepEqual(h.calls,['prepare','suspend','picker','inspect-existing','open','restore','resume','release']);assert.equal(h.context.dirty,true);assert.equal(h.el('Tools').hidden,true);assert.equal(h.host.get(h.tokens[0]),null);await h.back();assert.equal(h.calls.filter(x=>x==='resume').length,1);
});
test('failed editor suspension restores its raw source immediately and clears only its fresh correlation',async t=>{
 const h=await fixture(t,{suspend:false});assert.equal(await h.controller.requestExisting(request),false);assert.deepEqual(h.calls,['prepare','suspend','restore','release']);assert.equal(h.context.content,'raw draft');assert.equal(h.context.dirty,true);assert.equal(h.host.get(h.tokens[0]),null);assert.equal(h.el('Tools').hidden,true);
});
test('failed source restoration retains the pending return and form instead of claiming completion or releasing bytes',async t=>{
 const h=await fixture(t,{restore:false});assert.equal(await h.controller.requestExisting(request),true);h.cancel();await h.back();assert.equal(h.calls.includes('resume'),false);assert.equal(h.calls.includes('release'),false);assert.notEqual(h.host.get(h.tokens[0]),null);assert.equal(h.el('Tools').hidden,false);assert.match(h.el('Status').textContent,/原文草稿/);
});
test('preparation owns one request and a declined prepare never starts script creation or source Save',async t=>{
 const wait=deferred(),h=await fixture(t,{prepare:()=>wait.promise}),pending=h.controller.requestExisting(request);await settle();assert.equal(await h.controller.requestExisting(request),false);assert.equal(h.controller.request(origin),false);wait.resolve(null);assert.equal(await pending,false);assert.deepEqual(h.calls,['prepare']);assert.equal(h.context.content,'raw draft');assert.equal(h.tokens.length,0);
});
test('explicit discard covers retained raw source and form while leaving an ordinary script draft alone',async t=>{
 const h=await fixture(t);await h.controller.requestExisting(request);h.cancel();h.context.sourcePath='documents/scripts/unsaved.txt';h.context.content='unsaved script';h.context.creating=true;h.context.dirty=true;h.controller.refresh();let prompt='';h.runtime.window.confirm=text=>{prompt=text;return false};h.el('Discard').click();assert.equal(h.calls.includes('discard'),false);assert.match(prompt,/原文草稿/);h.runtime.window.confirm=()=>true;h.el('Discard').click();assert.equal(h.context.content,'unsaved script');assert.equal(h.context.dirty,true);assert.equal(h.context.creating,true);assert.deepEqual(h.calls.slice(-2),['discard','release']);assert.equal(h.host.get(h.tokens[0]),null);
});
