import { createStudioAssembly } from '../../web/modules/app-studio-assembly.js';
import test from 'node:test';
import assert from 'node:assert/strict';
function harness(){const mounts=[],availability=[];let refreshed=0;
 const bindings={setupSettings:async()=>{},
 setupSceneCompositionCreate:ports=>{mounts.push(ports);return{refresh:()=>refreshed++,setAvailable:value=>availability.push(value)};}};
 for(const name of ['setupWorldBrowser','setupProjectBuild','setupProjectSettings','setupExport','setupMediaEditor'])bindings[name]=()=>({setAvailable(){}});
 const setupStudioSystem = createStudioAssembly(bindings);
 return{setup: setupStudioSystem,mounts,availability,get refreshed(){return refreshed;}};
}
test('composition creation has independent frozen ports and needs query capability rather than build or command rights',async()=>{
 const h=harness(),ports={getContext(){},createDraft(){}},system=await h.setup({ports:{compositionCreate:ports},features:{build:false}});
 assert.equal(h.mounts.length,1);assert.ok(Object.isFrozen(h.mounts[0]));assert.equal(h.mounts[0].createDraft,ports.createDraft);
 system.updateCapabilities({semanticProjection:true,semanticCommands:[],projectBuild:false});assert.equal(h.availability.at(-1),true);
 const snapshot=system.snapshot();assert.ok(snapshot.initializedModules.includes('org.viento.scene-composition-create'));
 assert.equal(snapshot.plan.capabilities.find(c=>c.capability==='scene.authoring.composition-create').domain,'authoring');system.refreshMedia();assert.equal(h.refreshed,1);
 system.updateCapabilities({semanticProjection:false,projectBuild:true});assert.equal(h.availability.at(-1),false);
 assert.equal(typeof system.createDraft,'undefined');
});
test('project requirements cannot activate absent or disabled composition creation ports',async()=>{
 for(const options of [{},{ports:{compositionCreate:{}},features:{compositionCreate:false}}]){
  const h=harness(),system=await h.setup(options),snapshot=system.updateProject({studioProfile:{format:'viento-studio-profile',schemaVersion:1,required:[{capability:'scene.authoring.composition-create',apiVersion:1}],optional:[]}});
  assert.equal(h.mounts.length,0);assert.equal(snapshot.plan.requests[0].status,'inactive');
 }
});
