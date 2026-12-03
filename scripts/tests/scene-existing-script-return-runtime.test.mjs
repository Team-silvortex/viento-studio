import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { editorHarness, deferred } from './editor-harness.mjs';
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const revision=text=>'sha256:'+createHash('sha256').update(text).digest('hex');
const origin={worldId:'world:'+'a'.repeat(64),documentRoot:'documents',scene:{objectId:id(1),objectRevision:revision('record'),sourcePath:'documents/scenes/game.json',sourceRevision:revision('scene')}};
async function fixture(){
 const writes=[],h=await editorHarness({writeDoc:async payload=>{writes.push(payload);return{version:revision(payload.content)}}});
 h.doc.sourcePath='documents/behaviors/game.json';h.doc._sourceCachedText='\ufeff{\r\n  "known": 1e0,\r\n  "extension": "作者"\r\n}\r\n';h.state.workspace={id:id(9),version:3};h.state.activeEditSource=h.doc.sourcePath;h.begin(h.doc._sourceCachedText,revision(h.doc._sourceCachedText));h.runtime.setSourceEditorContent(h.doc._sourceCachedText);h.runtime.setEditSessionClean(h.doc._sourceCachedText,revision(h.doc._sourceCachedText));
 const baseline=h.runtime.getCurrentEditContent(),content=baseline.replace('1e0','2e0')+'\r\n \t\r\n';h.runtime.setSourceEditorContent(content);h.runtime.refreshEditSessionDirtyState();h.source.setSelectionRange(3,8);h.source.scrollTop=47;h.source.scrollLeft=4;
 const source=()=>({sourcePath:h.runtime.canonicalizeSourcePath(h.state.activeEditSource),token:'owner:'+h.state.activeEditSource+':'+h.runtime.getCurrentEditContent(),content:h.runtime.getCurrentEditContent(),baseSourceRevision:revision(baseline),sourceRevision:revision(h.runtime.getCurrentEditContent())});
 const request={source:source(),scene:origin.scene,backendId:'org.viento.godot4',language:'gdscript'};h.runtime.inspectSceneBehaviorDirectory=async()=>({format:'viento-scene-behavior-directory',schemaVersion:1,status:'ready',manifest:{sourcePath:'documents/behaviors/game.json'},...origin});
 return{...h,writes,baseline,content,snapshot:source,request,prepare:(options)=>h.runtime.prepareExistingBehaviorScript(request,{getSource:async()=>source()},options)};
}
test('actual editor capsule retains BOM/CRLF raw draft, original version, caret and scroll without any source write',async()=>{
 const h=await fixture();assert.equal(h.state.editHasUnsavedChanges,true);const held=await h.prepare();assert.ok(held.ticket);assert.equal(h.runtime.getCurrentEditContent(),h.baseline);assert.equal(h.state.editHasUnsavedChanges,false);assert.equal(h.writes.length,0);
 assert.equal(h.runtime.restoreExistingBehaviorScript({}),false);assert.equal(h.runtime.releaseExistingBehaviorScript({}),false);assert.equal(await h.prepare(),null);
 assert.equal(h.runtime.restoreExistingBehaviorScript(held.ticket,{isCurrent:()=>false}),false);assert.equal(h.runtime.restoreExistingBehaviorScript(held.ticket),true);
 assert.equal(h.runtime.getCurrentEditContent(),h.content);assert.equal(h.state.editHasUnsavedChanges,true);assert.equal(h.state.activeEditSourceVersion,revision(h.baseline));assert.equal(h.source.selectionStart,3);assert.equal(h.source.selectionEnd,8);assert.equal(h.source.scrollTop,47);assert.equal(h.source.scrollLeft,4);
 assert.equal(h.runtime.restoreExistingBehaviorScript(held.ticket),false,'restoration cannot overwrite a dirty draft');assert.equal(h.runtime.releaseExistingBehaviorScript(held.ticket),true);assert.equal(h.runtime.releaseExistingBehaviorScript(held.ticket),false);assert.equal(h.writes.length,0);
});
test('source or revision navigation during asynchronous prepare cannot park stale editor bytes',async()=>{
 const h=await fixture(),wait=deferred();h.runtime.inspectSceneBehaviorDirectory=()=>wait.promise;const pending=h.prepare();await new Promise(r=>setImmediate(r));h.runtime.setSourceEditorContent(h.content+'new user text');h.runtime.refreshEditSessionDirtyState();wait.resolve({format:'viento-scene-behavior-directory',schemaVersion:1,status:'ready',manifest:{sourcePath:'documents/behaviors/game.json'},...origin});assert.equal(await pending,null);assert.equal(h.runtime.getCurrentEditContent(),h.content+'new user text');assert.equal(h.state.editHasUnsavedChanges,true);assert.equal(h.writes.length,0);
});
test('retained capsule refuses foreign workspace, busy editor, changed baseline and forced dirty content',async()=>{
 const h=await fixture(),held=await h.prepare();for(const patch of [{workspace:{id:id(88),version:3}},{isSaving:true},{isCreating:true},{editHasUnsavedChanges:true},{activeEditSource:'documents/behaviors/other.json'}]){const before={};for(const[key,value]of Object.entries(patch)){before[key]=h.state[key];h.state[key]=value}assert.equal(h.runtime.restoreExistingBehaviorScript(held.ticket),false);for(const[key,value]of Object.entries(before))h.state[key]=value;}
 h.runtime.setSourceEditorContent(h.baseline+'changed baseline');assert.equal(h.runtime.restoreExistingBehaviorScript(held.ticket),false);assert.equal(h.runtime.getCurrentEditContent(),h.baseline+'changed baseline');h.runtime.setSourceEditorContent(h.baseline);assert.equal(h.runtime.restoreExistingBehaviorScript(held.ticket),true);assert.equal(h.runtime.getCurrentEditContent(),h.content);assert.equal(h.writes.length,0);
});
