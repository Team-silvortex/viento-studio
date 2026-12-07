import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
const root='/home/chiharukiryu/cdev/viento-studio';
const file=name=>`${root}/${name}`;
const url=name=>pathToFileURL(file(name)).href;
await import(url('scripts/adapters/node-studio-core.mjs'));
const core=await import(url('engine/studio-core.mjs'));
const contract=await import(url('engine/json-source-query-contract.mjs'));
const facade=await import(url('engine/json-source-query.mjs'));
const generic=await import(url('engine/json-source.mjs'));
const names=['crates/viento-studio-core/src/json_source_query.rs','crates/viento-studio-core/src/scene_source.rs','crates/viento-studio-core/src/lib.rs','engine/json-source-query-contract.mjs','engine/json-source-query.mjs','engine/studio-core.mjs','engine/json-source.mjs'];
const hashes=async()=>Object.fromEntries(await Promise.all(names.map(async name=>[name,createHash('sha256').update(await fs.readFile(file(name))).digest('hex')])));
const before=await hashes();
const binary='/tmp/viento-json-source-query/core-target/debug/viento-core';
const report={status:'running',node:process.version,sourcesBefore:before,assertions:0,sourceCases:0,queries:0,rawNativeCases:0,observations:[]};
const q=(propertyPath='',nearest=false)=>({propertyPath,nearest});
const equal=(a,b)=>{assert.deepEqual(a,b);report.assertions++;};
const rejected=(fn,errorCode)=>{assert.throws(fn,error=>error.errorCode===errorCode);report.assertions++;};
const cases=[
  {content:'\uFEFF\r\n{ "😀": {"a/b~": [900719925474099312345, -0, 1e1000]}, "\\ud800":{"\\udfff":"\\ud800"}, "__proto__":{"x":2} }\r\n',queries:[q(),q('/😀/a~1b~0/0'),q('/😀/a~1b~0/1'),q('/😀/a~1b~0/2'),q('/\ud800/\udfff'),q('/\ud800/missing',true),q('/__proto__/x'),q('/😀/a~1b~0/00'),q('/😀/a~1b~0/0/deep',true)]},
  {content:'{"":{"":0},"a":1,"b":[true,false,null]}',queries:[q('/'),q('//'),q('/a/no',true),q('/b/99999999999999999999999999999',true),q('/a/no'),q('/b/-'),q('/b/+1'),q('/b/01')]},
  ...['7','"x😀"','true','false','null','{}','[]'].map(content=>({content,queries:[q(),q('/missing'),q('/missing',true)]})),
];
let seed=0x90f00d;
const next=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed;};
const escape=s=>s.replaceAll('~','~0').replaceAll('/','~1');
function generate(depth=0){
  const choice=next()%6;if(depth===4||choice<3)return [null,Boolean(next()%2),'風😀\\"\r\n',next()%100,'\ud800'][next()%5];
  if(choice===3)return Array.from({length:next()%4},()=>generate(depth+1));
  const result=Object.create(null);for(let i=0,n=1+next()%4;i<n;i++)result[['','a/b~','\ud800','日本😀','constructor'][next()%5]+i]=generate(depth+1);return result;
}
function paths(value,path=''){const all=[path];if(value&&typeof value==='object')for(const key of Object.keys(value))all.push(...paths(value[key],path+'/'+escape(key)));return all;}
for(let i=0;i<80;i++){
  const value=generate(),content=(i%2?'\uFEFF\n':'')+JSON.stringify(value,null,i%3===0?2:0),all=paths(value).slice(0,24);
  cases.push({content,queries:all.flatMap(pointer=>[q(pointer),q(pointer+'/absent',true)]).slice(0,64)});
}
const nativeRequests=[];
for(const {content,queries} of cases){
 const parsed=generic.parseJsonSource(content);equal(parsed.ok,true);
 const reference=queries.map(query=>generic.locateJsonSource(parsed,query.propertyPath,{nearest:query.nearest}));
 const actual=facade.locateJsonSourceBatch(content,queries);equal(actual,reference);
 const request=contract.captureJsonSourceBatchRequest(content,queries);nativeRequests.push(request);
 report.sourceCases++;report.queries+=queries.length;
}
const draft=core.dispatchStudioCoreDraft({protocolVersion:1,operation:'layoutDraft.create',actors:[{objectId:'review-owned-draft',position:[8,13]}]});
try{
 const beforeDraft=core.dispatchStudioCoreDraft({protocolVersion:1,operation:'layoutDraft.read',draftId:draft.draftId});
 for(const content of ['{"a":1,"\\u0061":2}','{"😀":1,"\\ud83d\\ude00":2}','{"\\ud800":1,"\\ud800":2}','[1,]','1 2','\uFEFF\uFEFF{}','['.repeat(65)+'0'+']'.repeat(65)]){
  rejected(()=>facade.locateJsonSourceBatch(content,[q()]),'json_source_query_invalid');
  nativeRequests.push({protocolVersion:1,operation:'jsonSource.locate',content,queries:[]});
 }
 equal(core.dispatchStudioCoreDraft({protocolVersion:1,operation:'layoutDraft.read',draftId:draft.draftId}),beforeDraft);
 equal(facade.locateJsonSourceBatch('['.repeat(64)+'0'+']'.repeat(64),[q()])[0].end,129);
 equal(facade.locateJsonSourceBatch(' '.repeat(131071)+'0',[q()])[0].end,131072);
 rejected(()=>facade.locateJsonSourceBatch(' '.repeat(131072)+'0',[q()]),'json_source_query_content_limit');
 equal(facade.locateJsonSourceBatch('"'+'界'.repeat(43690)+'"',[q()])[0].end,43692);
 rejected(()=>facade.locateJsonSourceBatch('"'+'界'.repeat(43691)+'"',[q()]),'json_source_query_content_limit');
 equal(facade.locateJsonSourceBatch('{}',Array.from({length:64},()=>q())).length,64);
 rejected(()=>facade.locateJsonSourceBatch('{}',Array.from({length:65},()=>q())),'json_source_query_invalid');
 rejected(()=>facade.locateJsonSourceBatch('"\ud800"',[q()]),'json_source_query_invalid');
 equal(facade.locateJsonSourceBatch('{"\\ud800":5}',[q('/\ud800')])[0].propertyPath,'/\ud800');
}finally{core.dispatchStudioCoreDraft({protocolVersion:1,operation:'layoutDraft.close',draftId:draft.draftId});}
let invoked=0;
const accessor={propertyPath:'',get nearest(){invoked++;return false;}};
rejected(()=>facade.locateJsonSourceBatch('{}',[accessor]),'json_source_query_invalid');
const serialized={propertyPath:'',nearest:false,toJSON(){invoked++;return {};}};
rejected(()=>facade.locateJsonSourceBatch('{}',[serialized]),'json_source_query_invalid');
equal(invoked,0);
const req=contract.captureJsonSourceBatchRequest('{"😀":1}',[q('/😀')]);
for(const location of [{start:3,end:4,propertyPathUnits:[47,55357,56832],exact:true},{start:6,end:999,propertyPathUnits:[47,55357,56832],exact:true},{start:6,end:7,propertyPathUnits:[47,120],exact:true}]){
 rejected(()=>contract.validateJsonSourceQueryReceipt({schemaVersion:1,locations:[location]},req),'studio_core_unavailable');
}
const rawLines=[
 '{"protocolVersion":1,"operation":"jsonSource.locate","content":"{}","content":"[]","queries":[]}',
 '{"protocolVersion":1,"operation":"jsonSource.locate","content":"{}","queries":[{"segments":[],"nearest":true,"nearest":false}]}',
 '{"protocolVersion":1,"operation":"jsonSource.locate","operation":"jsonSource.locate","content":"{}","queries":[]}',
 JSON.stringify({protocolVersion:1,operation:'jsonSource.locate',content:'{}',queries:[{segments:[[65536]],nearest:false}]}),
 JSON.stringify({protocolVersion:1,operation:'jsonSource.locate',content:'{}',queries:[],extra:true}),
];
const lines=[...nativeRequests.map(JSON.stringify),...rawLines];
const child=spawn(binary,[],{stdio:['pipe','pipe','pipe']});let stdout='',stderr='';
child.stdout.on('data',chunk=>{stdout+=chunk;});child.stderr.on('data',chunk=>{stderr+=chunk;});
const done=new Promise((resolve,reject)=>{child.on('error',reject);child.on('close',code=>code===0?resolve():reject(Error(stderr||String(code))));});
child.stdin.end(lines.join('\n')+'\n');await done;
const results=stdout.trim().split('\n').map(JSON.parse);equal(results.length,lines.length);
for(let index=0;index<nativeRequests.length;index++){
 const request=nativeRequests[index],actual=results[index];
 let expected;try{expected={ok:true,jsonSourceQuery:core.dispatchStudioCoreJsonSourceQuery(request)};}catch(error){expected={ok:false,errorCode:error.errorCode};}
 equal(actual.ok?{ok:true,jsonSourceQuery:actual.jsonSourceQuery}:{ok:false,errorCode:actual.errorCode},expected);
}
for(const actual of results.slice(nativeRequests.length))equal(actual.errorCode,'json_source_query_invalid');
report.rawNativeCases=results.length;
const legacy=await import(url('engine/studio-core.mjs')+'?independent-core-review');
await legacy.initializeStudioCore(()=>fs.readFile(file('docs/test-results/scene3d-distribution-authoring/previous-studio-core.wasm')));
equal(legacy.getStudioCoreMetadata().ready,true);equal(legacy.getStudioCoreJsonSourceQueryMetadata().ready,false);
rejected(()=>legacy.dispatchStudioCoreJsonSourceQuery(contract.captureJsonSourceBatchRequest('{}',[q()])),'studio_core_unavailable');
equal(legacy.dispatchStudioCore({protocolVersion:1,operation:'move',actors:[{objectId:'legacy',position:[1,2],size:[10,10]}],ids:['legacy'],delta:[3,5],snap:0}),[{objectId:'legacy',position:[4,7]}]);
report.sourcesAfter=await hashes();equal(report.sourcesAfter,before);
report.status='passed';report.binarySha256=createHash('sha256').update(await fs.readFile(binary)).digest('hex');
report.wasmSha256=createHash('sha256').update(await fs.readFile(file('engine/studio-core.wasm'))).digest('hex');
report.observations.push('The unchanged 128 KiB source cap dominates the 100000 value-node cap for dense legal scalar arrays; no independent 100000-node acceptance claim is made.');
await fs.writeFile('/tmp/viento-json-source-query/review-core-probes.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({status:report.status,assertions:report.assertions,sourceCases:report.sourceCases,queries:report.queries,nativeCases:report.rawNativeCases}));
