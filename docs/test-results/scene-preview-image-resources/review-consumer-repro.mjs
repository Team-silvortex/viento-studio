import {writeFile} from 'node:fs/promises';
import {dialogHarness,flushDialogs} from '/home/chiharukiryu/cdev/viento-studio/scripts/tests/dialog-harness.mjs';
import {createSceneLayoutDraft} from '/home/chiharukiryu/cdev/viento-studio/engine/scene-layout.mjs';
import {createScenePreviewImageResources} from '/home/chiharukiryu/cdev/viento-studio/web/modules/scene-preview-image-resources.js';
const sceneId='11111111-1111-4111-8111-111111111111', actorId='22222222-2222-4222-8222-222222222222', resourceId='33333333-3333-4333-8333-333333333333';
const revision=`sha256:${'a'.repeat(64)}`;
const content=JSON.stringify({format:'viento-scene2d',schemaVersion:1,title:'Audit',viewport:[800,480],background:'#000000',actors:[{objectId:actorId,position:[100,150],size:[80,80],imageResourceId:resourceId}]});
const model={previewId:'44444444-4444-4444-8444-444444444444',snapshotId:revision,scene:{objectId:sceneId,sourcePath:'documents/a.json',sourceRevision:revision,viewport:[800,480],background:'#000000'},actors:[{objectId:actorId,name:'Audit',position:[100,150],size:[80,80],color:'#ffffff',speed:0,controls:'none',imageResourceId:resourceId}],sceneEditing:{worldId:'world',baseRevision:revision,objectRevision:revision,sourceRevision:revision,content}};
let armed=false;
const h=await dialogHarness('app-scene-layout',{createSceneLayoutDraft,createScenePreviewCanvas:()=>Object.fromEntries(['setScene','setVisible','setImages','select','selectMany','setMultiSelect','setEditing','setSnap','setGrid','fit','zoom'].map(name=>[name,(value)=>{if(armed&&name==='setImages'&&value.size===0)throw Error('Renderer cannot clear');}]))});
const image={width:64,height:64},root=createScenePreviewImageResources(model,new Map([[resourceId,image]]));
const ui=h.runtime.setupSceneLayout({getContext:()=>({editable:true})});ui.setAvailable(true);const opened=ui.open({model,imageResources:root});root.release();
armed=true;let failure;
try{h.element('sceneLayoutClose').click();await flushDialogs();}catch(error){failure=error.message;}
const report={opened,failure,ownerAfterFailedClose:root.describe(),imageWidth:image.width};
armed=false;h.element('sceneLayoutClose').click();await flushDialogs();report.ownerAfterSecondClose=root.describe();report.imageWidthAfterSecondClose=image.width;
await writeFile('/tmp/viento-native-step4/review-consumer-repro.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
