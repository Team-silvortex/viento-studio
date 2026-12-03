import fs from 'node:fs/promises';
import vm from 'node:vm';
import * as before from './baseline-core.mjs';
import * as after from '/home/chiharukiryu/cdev/viento-studio/engine/studio-core.mjs';
const bytes = await fs.readFile('/home/chiharukiryu/cdev/viento-studio/engine/studio-core.wasm');
const content = JSON.stringify({format:'viento-scene2d',schemaVersion:1,actors:[{objectId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',position:[0,0]}]});
for (const [name,core] of [['baseline',before],['current',after]]) {
 await core.initializeStudioCore(()=>bytes);
 const request = vm.runInNewContext('('+JSON.stringify({protocolVersion:1,operation:'sceneSource.inspect',content})+')');
 try {console.log(name, JSON.stringify(core.dispatchStudioCoreSource(request)));}
 catch(error) {console.log(name,error.errorCode,error.cause?.errorCode,error.cause?.message);}
 console.log(name,'readyAfter',core.getStudioCoreMetadata().ready);
}
