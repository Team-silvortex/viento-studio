import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectProjectInputMap } from '../../engine/project-input-map.mjs';
import { transactionHash } from '../lib/world-transaction-state.mjs';
import { editorHarness } from './editor-harness.mjs';
const content=JSON.stringify({format:'viento-input-map',schemaVersion:1,actions:[{name:'jump',keys:['Space']}]},null,2)+'\n';
async function harness(){const writes=[];const h=await editorHarness({inspectProjectInputMap,writeDoc:async input=>{writes.push(input);return { ok: true, path: input.pathValue, version: transactionHash(input.content) };}});h.state.workspace={version:3,paths:{documents:'documents'},documentTypes:[{id:'notes',label:'Notes',directory:'notes',parserProfile:'structured',template:'notes.md',templateSource:'templates/notes.md'}]};h.runtime.rebuildIndexForDoc=async()=>{};return{...h,writes};}
function proposal(ctx){return{mode:ctx.mode,token:ctx.token,before:'',content,sourcePath:'documents/input/input-map.json',documentType:'notes'};}
test('input map host creates only an in-memory registered draft until ordinary save',async()=>{const h=await harness(),ctx=h.runtime.inputMapContext();assert.equal(ctx.mode,'create');const result=h.runtime.applyInputMapDraft(proposal(ctx));assert.equal(result.applied,true);assert.equal(h.state.isCreating,true);assert.equal(h.state.editHasUnsavedChanges,true);assert.equal(h.runtime.getCurrentEditContent(),content);assert.equal(h.writes.length,0);await h.runtime.saveCurrentDoc();assert.equal(h.writes.length,1);assert.equal(h.writes[0].isCreate,true);assert.equal(h.writes[0].pathValue,'documents/input/input-map.json');
  assert.equal(h.state.activeEditSourceVersion, transactionHash(content));
  assert.equal(h.state.isCreating, false);
  assert.equal(h.state.editHasUnsavedChanges, false);
});
test('stale, busy and invalid source proposals cannot replace author data',async()=>{for(const kind of ['stale','busy','mode','invalid','path','type']){const h=await harness(),ctx=h.runtime.inputMapContext(),p=proposal(ctx);if(kind==='stale')h.state.workspace={...h.state.workspace};if(kind==='busy')h.state.isSaving=true;if(kind==='mode')h.state.mode='browse';if(kind==='invalid')p.content='{}';if(kind==='path')p.sourcePath='documents/../unsafe.json';if(kind==='type')p.documentType='missing';assert.throws(()=>h.runtime.applyInputMapDraft(p),kind);assert.equal(h.state.isCreating,false);assert.equal(h.writes.length,0);}});
