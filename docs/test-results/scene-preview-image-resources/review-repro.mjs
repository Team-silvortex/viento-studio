import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {dialogHarness,flushDialogs} from '/home/chiharukiryu/cdev/viento-studio/scripts/tests/dialog-harness.mjs';
import {createScenePreviewImageResources} from '/home/chiharukiryu/cdev/viento-studio/web/modules/scene-preview-image-resources.js';
const sceneId='11111111-1111-4111-8111-111111111111', actorId='22222222-2222-4222-8222-222222222222', imageId='33333333-3333-4333-8333-333333333333';
const one='44444444-4444-4444-8444-444444444444',two='55555555-5555-4555-8555-555555555555',base=`sha256:${'a'.repeat(64)}`,rev=`sha256:${'b'.repeat(64)}`,sourcePath='documents/scenes/a.json';
function preview(id=one,draft=false){return {ok:true,format:'viento-scene-preview',schemaVersion:1,previewId:id,snapshotId:`sha256:${id}`,scene:{objectId:sceneId,sourcePath,title:'Review',viewport:[800,480],background:'#000000'},actors:[{objectId:actorId,name:'Actor',position:[100,100],size:[64,64],color:'#ffffff',speed:0,controls:'none',imageResourceId:imageId}],resources:[{id:imageId,size:8,url:`/api/scene-preview?previewId=${id}&resourceId=${imageId}`}],diagnostics:[],...(draft?{draft:{baseSourceRevision:base,sourceRevision:rev}}:{sceneEditing:{sourceRevision:base}})};}
async function fixture({thenable=false,renderFailure=false}={}){
 const roots=[],drawables=[],errors=[];let currentPayload=preview();
 const context={editable:true,dirty:false,creating:false,busy:false,canEditScene:true,canPreviewDraft:true,sceneDraftToken:1};
 class PreviewURL extends URL{static createObjectURL(){return 'blob:review';}static revokeObjectURL(){}}
 class PreviewImage{naturalWidth=32;naturalHeight=32;set src(value){if(value)queueMicrotask(()=>this.onload?.());}}
 const h=await dialogHarness('app-scene-preview',{
 URL:PreviewURL,Image:PreviewImage,location:{href:'http://127.0.0.1/web/',origin:'http://127.0.0.1'},
 createScenePreviewImageResources:(model,images)=>{const root=createScenePreviewImageResources(model,images);roots.push(root);drawables.push(images.get(imageId));return root;},
 createScenePreviewCanvas:()=>Object.fromEntries(['setScene','setImages','setVisible','select','fit','zoom','setGrid','destroy'].map(name=>[name,(value)=>{if(renderFailure&&name==='setScene'&&value?.previewId===two)throw Error('Renderer failed');}])),
 fetchJsonApiRequest:async(url,request)=>({payload:request.method==='POST'?currentPayload:{ok:true}}),fetchWithTimeout:async()=>new Blob(['12345678'])});
 const create=h.document.createElement;h.document.createElement=tag=>{const element=create(tag);if(tag==='canvas')element.getContext=()=>({drawImage(){}});return element;};
 const container=h.document.createElement('section');h.document.body.append(container);
 const controller=h.runtime.setupScenePreview({container,getContext:()=>context,getDraft:async()=>({sourcePath,baseSourceRevision:base,content:'{}'}),editLayout:()=>thenable?Object.defineProperty({},'then',{get(){throw Error('Then getter failed');}}):true});
 controller.setAvailable(true);controller.setScene(sceneId);controller.setVisible(true);await flushDialogs();
 assert.equal(container.dataset.scenePreviewState,'ready');
 if(thenable){try{h.element('scenePreviewLayoutEdit').click();}catch(e){errors.push(e.message);}}
 if(renderFailure){context.dirty=true;currentPayload=preview(two,true);await controller.refreshDraft();await flushDialogs();}
 const beforeDestroy=roots.map(root=>root.describe());controller.destroy();const afterDestroy=roots.map(root=>root.describe());
 return {state:container.dataset.scenePreviewState,errors,beforeDestroy,afterDestroy,drawableWidthsAfterDestroy:drawables.map(x=>x.width)};
}
const report={thenable:await fixture({thenable:true}),renderer:await fixture({renderFailure:true})};
await writeFile('/tmp/viento-native-step4/review-repro.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
