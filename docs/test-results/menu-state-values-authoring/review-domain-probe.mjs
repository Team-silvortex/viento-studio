import assert from 'node:assert/strict';
import { editProjectMenuItemValues as edit } from '/home/chiharukiryu/cdev/viento-studio/engine/project-menu-item-edit.mjs';
import { proposeSceneBehaviorCreateMenuValues as propose } from '/home/chiharukiryu/cdev/viento-studio/engine/scene-behavior-create-menu.mjs';
import { parseProjectMenuItems } from '/home/chiharukiryu/cdev/viento-studio/engine/project-menu.mjs';
import { parseJsonSource, locateJsonSource } from '/home/chiharukiryu/cdev/viento-studio/engine/json-source.mjs';
import { captureSceneBehaviorCreateReferences } from '/home/chiharukiryu/cdev/viento-studio/engine/scene-behavior-create-references.mjs';
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`, rev=n=>'sha256:'+n.repeat(64);
const context={sceneIds:[id(1),id(2)],currentSceneId:id(1)};
const menu=values=>'[\r\n {"id":"again","label":"brace } [ \\u754c","command":"restart"'+(values===undefined?'':',"\\u0076alues":'+values)+'},\r\n {"id":"go","label":"Next","command":"scene","targetSceneId":"'+id(2)+'"}\r\n]';
const run=(before,valuesJson,more={})=>edit(before,{...context,itemId:'again',valuesJson,...more});
const reject=callback=>assert.throws(callback,error=>error instanceof TypeError);
const probes=[];
{
 const before=menu(), next=run(before,' \r\n{"key":"}\\\"[","flag":false}\t');
 const range=locateJsonSource(parseJsonSource(before),'/0');
 assert.equal(next,before.slice(0,range.end-1)+',"values":{"key":"}\\\"[","flag":false}'+before.slice(range.end-1));
 assert.equal(parseProjectMenuItems(next,context)[0].values.key,'}"[');
 probes.push('Missing overlay insertion follows the exact selected object boundary despite braces and escaped quotes in labels and values.');
}
{
 const before=menu('{"zero":-0,"x":1e-10,"name":"\\u754c"}');
 assert.equal(run(before,'{"name":"界","x":0.0000000001,"zero":0.0}'),before);
 assert.notEqual(run(before,'{"name":"界","x":"0.0000000001","zero":0}'),before);
 reject(()=>run(before,'{"name":"界","x":1e-10,"\\u0078":2,"zero":0}'));
 probes.push('Semantic equality preserves raw exponent/negative-zero/escape spellings, distinguishes scalar types, and rejects decoded duplicate aliases.');
}
{
 const before=menu('{}'), key='a'.repeat(64), value='界'.repeat(1344); //64+4032=4096 payload bytes.
 const exact=run(before,JSON.stringify({[key]:value}));
 assert.equal(parseProjectMenuItems(exact,context)[0].values[key],value);
 reject(()=>run(before,JSON.stringify({[key]:value+'x'})));
 const sixteen=Object.fromEntries(Array.from({length:16},(_,i)=>['key'+i,i]));
 assert.equal(Object.keys(parseProjectMenuItems(run(before,JSON.stringify(sixteen)),context)[0].values).length,16);
 reject(()=>run(before,JSON.stringify({...sixteen,seventeenth:false})));
 probes.push('Aggregate UTF-8 overlay admission accepts exactly 4096 key+value payload bytes and 16 keys, and rejects each next byte or key.');
}
{
 const before=menu('{}'); let calls=0;
 const array=[id(1),id(2)]; Object.defineProperty(array,'1',{enumerable:true,get(){calls++;return id(2);}});
 reject(()=>run(before,'{}',{sceneIds:array}));
 const boxed=new String('{}'); boxed.toString=()=>{calls++;return '{}';}; reject(()=>run(before,boxed));
 const fields={...context,itemId:'again',valuesJson:'{}'};Object.defineProperty(fields,'valuesJson',{enumerable:true,get(){calls++;return '{}';}});
 reject(()=>edit(before,fields)); assert.equal(calls,0);
 probes.push('Top-level getters, scene-array element getters and boxed/coercible values are refused without invoking hooks.');
}
{
 const before=menu('{}');
 reject(()=>run(before,'{"score":1}',{itemId:'go'}));
 reject(()=>run(before.replace('"command":"restart"','"command":"resume"'),'{}'));
 reject(()=>run(before.replace('"command":"scene"','"command":"unknown"'),'{"score":1}'));
 const huge=menu('{"value":"'+ 'x'.repeat(3900)+'"}');
 reject(()=>run(huge,JSON.stringify({value:'x'.repeat(4000)})));
 reject(()=>run(' '.repeat(8200)+before,'{}'));
 probes.push('Scene/resume/invalid sibling commands, the ordinary String output limit and complete-menu byte limits remain fail-closed.');
}
{
 const scene={objectId:id(1),sourcePath:'documents/scenes/menu.json',sourceRevision:rev('a')};
 const origin={worldId:'world:'+'b'.repeat(64),baseRevision:rev('b'),scene:{...scene,objectRevision:rev('c')}};
 const assembly={objectId:id(3),sourcePath:'documents/projects/game.json',sourceRevision:rev('d'),name:'Game'};
 const raw={format:'viento-scene-behavior-reference-directory',schemaVersion:1,worldId:origin.worldId,revision:origin.baseRevision,scene,instances:[{instanceId:id(4),objectId:id(5),sourcePath:'documents/objects/actor.md',sourceRevision:rev('a'),name:'Actor'}],assemblies:[assembly],selectedAssembly:{...assembly,members:[{...scene,name:'Menu'},{objectId:id(2),sourcePath:'documents/scenes/game.json',sourceRevision:rev('e'),name:'Game'}],inputMap:null,actions:[]}};
 const catalog=captureSceneBehaviorCreateReferences(origin,raw), nested=menu('{"score":1.0}');
 const content='\uFEFF{\r\n "display_mode":"scene", "items_\\u006ason":'+JSON.stringify(nested)+',"unrelated":1e2\r\n}\r\n';
 const input={content,catalog,origin,itemId:'again',valuesJson:'{"score":0}'};
 const result=propose(input), location=locateJsonSource(parseJsonSource(content),'/items_json');
 assert.equal(result.content,content.slice(0,location.start)+JSON.stringify(run(nested,'{"score":0}'))+content.slice(location.end));
 reject(()=>propose({...input,content:content.replace('"scene"','"paused"')}));
 reject(()=>propose({...input,catalog:structuredClone(catalog)}));
 reject(()=>propose({...input,origin:{...origin,baseRevision:rev('f')}}));
 assert.equal(propose({...input,valuesJson:'{"score":1}'}).content,content);
 probes.push('Branded first-creation wrapper patches only the outer decoded String range, retains BOM/CRLF/other scalars, rejects paused/unbranded/stale origins and preserves whole-source no-ops.');
}
console.log(JSON.stringify({status:'passed',groups:probes.length,probes},null,2));
