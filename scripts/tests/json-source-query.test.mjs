import '../adapters/node-studio-core.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { locateJsonSourceBatch, getJsonSourceQueryMetadata, JSON_SOURCE_QUERY_LIMITS,
  captureJsonSourceBatchRequest, captureJsonSourceQueryRequest, validateJsonSourceQueryReceipt } from '../../engine/json-source-query.mjs';
import { parseJsonSource, locateJsonSource } from '../../engine/json-source.mjs';
import * as core from '../../engine/studio-core.mjs';

const invalid = { errorCode: 'json_source_query_invalid' };
const contentLimit = { errorCode: 'json_source_query_content_limit' };
const unavailable = { errorCode: 'studio_core_unavailable' };
const q = (propertyPath = '', nearest = false) => ({ propertyPath, nearest });
const reference = (content, queries) => {
  const parsed = parseJsonSource(content); assert.equal(parsed.ok, true, JSON.stringify(parsed.diagnostics));
  return queries.map(query => locateJsonSource(parsed, query.propertyPath, { nearest: query.nearest }));
};
const fixtures = [
  ...['null', 'false', 'true', '0', '-0', '1.6e2', '1e1000', '900719925474099312345', '"文字😀"', '[]', '{}'].map(content => ({ content, queries: [q(), q('/missing'), q('/missing', true)] })),
  { content: '\uFEFF\r\n{\r\n "标题":"😀前\\u6587", "na\\u006de":"尾\\n行", "値":[10,null]\r\n}\r\n', queries: [q(), q('/标题'), q('/name'), q('/値/1'), q('/値/5', true)] },
  { content: '{"":{"a/b":{"~key":null}},"a~1b":7,"__proto__":{"polluted":true},"constructor":{"prototype":{"x":3}},"list":[10,20]}', queries: [q('/'), q('//a~1b/~0key'),q('/a~01b'),q('/__proto__/polluted'),q('/constructor/prototype/x'),q('/list/1'),q('/list/01'),q('/list/-'),q('/list/9999999999999999999999999999',true),q('/toString')] },
  { content: '{"actors":[{"position":[1,2],"imageResourceId":null}],"":{}}', queries: [q('/actors/0/speed',true),q('/actors/0/imageResourceId/child',true),q('/actors/8/position',true),q('/missing/path',true),q('//child',true),q('/actors/0/imageResourceId',true)] },
  { content: '{"\\ud800":{"\\udfff":42},"😀":"\\ud800","~\\ud800/":7}', queries: [q('/\ud800/\udfff'),q('/\ud800/absent',true),q('/😀'),q('/~0\ud800~1')] },
];

test('independent source-query capability leaves existing protocol and metadata unchanged', () => {
  assert.deepEqual(getJsonSourceQueryMetadata(), { schemaVersion: 1, backend: 'rust-wasm', ready: true });
  assert.deepEqual(core.getStudioCoreMetadata(), { protocolVersion: 1, backend: 'rust-wasm', ready: true });
  assert.deepEqual(JSON_SOURCE_QUERY_LIMITS, { contentBytes: 131072, queries: 64, pointerCodeUnits: 1024, depth: 64, nodes: 100000 });
  assert.ok(Object.isFrozen(getJsonSourceQueryMetadata()));
});

test('real Rust WASM matches generic source ranges including BOM CRLF prototype keys and isolated decoded surrogate keys', () => {
  for (const { content, queries } of fixtures) {
    const before = JSON.stringify(queries), actual = locateJsonSourceBatch(content, queries);
    assert.deepEqual(actual, reference(content, queries), content);
    assert.equal(JSON.stringify(queries), before);
    assert.ok(Object.isFrozen(actual));
    actual.filter(Boolean).forEach(location => assert.ok(Object.isFrozen(location)));
  }
  assert.equal(Object.prototype.polluted, undefined);
});

test('source ranges preserve exact number string and whitespace lexemes without serializing semantic values', () => {
  const content = '\uFEFF{ "数":900719925474099312345,"huge":1e1000,"negative":-0,"escaped":"\\ud800" }\r\n';
  const locations = locateJsonSourceBatch(content, [q('/数'),q('/huge'),q('/negative'),q('/escaped')]);
  assert.deepEqual(locations.map(at => content.slice(at.start,at.end)), ['900719925474099312345','1e1000','-0','"\\ud800"']);
});

test('bounded complete batches preserve order duplicate query requests root scalars and no-match results', () => {
  const content = '{"日本😀":[1,2,{"z":false}]}';
  const queries = Array.from({ length: 64 }, (_, index) => q(['/日本😀/2/z','/日本😀/0','/missing',''][index % 4], Boolean(index % 2)));
  assert.deepEqual(locateJsonSourceBatch(content, queries), reference(content,queries));
  assert.deepEqual(locateJsonSourceBatch('null', []), []);
  assert.throws(() => locateJsonSourceBatch('{}', Array.from({ length: 65 }, () => q())), invalid);
});

test('syntax and decoded duplicate keys reject an entire batch and do not poison the next native computation', () => {
  for (const content of ['','{','[1,]','{}x','1 2','+1','01','NaN','{"x":undefined}','{"a":1,"\\u0061":2}','[{"/":1,"\\/":2}]','{"\\ud800":1,"\\ud800":2}']) {
    assert.throws(() => locateJsonSourceBatch(content,[q()]), invalid, content);
    assert.deepEqual(locateJsonSourceBatch('{}',[q()]),reference('{}',[q()]));
  }
  assert.equal(core.getStudioCoreMetadata().ready,true);
});

test('source content enforces scalar UTF-8 bytes while escaped surrogate JSON remains available', () => {
  const boundary=' '.repeat(131071)+'0';
  assert.equal(locateJsonSourceBatch(boundary,[q()])[0].start,131071);
  assert.throws(() => locateJsonSourceBatch(boundary+' ',[q()]),contentLimit);
  assert.throws(() => locateJsonSourceBatch('"'+'界'.repeat(43691)+'"',[q()]),contentLimit);
  assert.throws(() => locateJsonSourceBatch('"\ud800"',[q()]),invalid);
  assert.throws(() => locateJsonSourceBatch('"\udfff"',[q()]),invalid);
  assert.equal(locateJsonSourceBatch('"\\ud800"',[q()])[0].end,8);
});

test('scanner depth boundary stays unchanged and pure query errors do not mutate legacy Rust sessions', () => {
  const valid='['.repeat(64)+'0'+']'.repeat(64), invalidContent='['.repeat(65)+'0'+']'.repeat(65);
  assert.equal(locateJsonSourceBatch(valid,[q()])[0].end,129);
  const draft=core.dispatchStudioCoreDraft({protocolVersion:1,operation:'layoutDraft.create',actors:[{objectId:'unrelated',position:[10,20]}]});
  try {
    const before=core.dispatchStudioCoreDraft({protocolVersion:1,operation:'layoutDraft.read',draftId:draft.draftId});
    assert.throws(() => locateJsonSourceBatch(invalidContent,[q()]),invalid);
    assert.deepEqual(core.dispatchStudioCoreDraft({protocolVersion:1,operation:'layoutDraft.read',draftId:draft.draftId}),before);
  } finally { core.dispatchStudioCoreDraft({protocolVersion:1,operation:'layoutDraft.close',draftId:draft.draftId}); }
});

test('pointer inputs are canonical exact records with strict bounded UTF-16 units and boolean nearest', () => {
  for(const queries of [[{}],[{propertyPath:''}],[{propertyPath:'',nearest:0}],[{propertyPath:'',nearest:false,extra:true}],[q('missing')],[q('/bad~2')],[q('/bad~')],[q('/'+'a'.repeat(1024))]]) assert.throws(()=>locateJsonSourceBatch('{}',queries),invalid);
  assert.equal(locateJsonSourceBatch('{}',[q('/'+'a'.repeat(1023))])[0],null);
  const key='~'.repeat(511), content=JSON.stringify({[key]:1}), path='/'+key.replaceAll('~','~0');
  assert.deepEqual(locateJsonSourceBatch(content,[q(path)]),reference(content,[q(path)]));
  const request=captureJsonSourceBatchRequest('{"\\ud800":0}',[q('/\ud800')]);
  assert.deepEqual(request.queries[0].segments,[[55296]]);
  for(const query of [{segments:[[65536]],nearest:false},{segments:[[-1]],nearest:false},{segments:[[1.2]],nearest:false},{segments:[[]],nearest:null},{segments:[new Array(1)],nearest:false},{segments:[Array(512).fill(126)],nearest:false}]) {
    assert.throws(()=>captureJsonSourceQueryRequest({...request,queries:[query]}),invalid);
  }
});

test('data-only capture rejects getters serializers sparse arrays symbols and class instances without executing them', () => {
  let called=0;
  const getter={get propertyPath(){called++; return '';},nearest:false};
  const serialized={propertyPath:'',nearest:false,toJSON(){called++; return {};}};
  const array=[q()]; Object.defineProperty(array,'0',{enumerable:true,get(){called++;return q();}});
  const symbol={...q(),[Symbol('extra')]:true};
  for(const queries of [[getter],[serialized],array,new Array(1),[symbol],[new(class Query{propertyPath='';nearest=false;})()]]) assert.throws(()=>locateJsonSourceBatch('{}',queries),invalid);
  const abi={protocolVersion:1,operation:'jsonSource.locate',content:'{}',queries:[]};
  Object.defineProperty(abi,'content',{enumerable:true,get(){called++;return '{}';}});
  assert.throws(()=>core.dispatchStudioCoreJsonSourceQuery(abi),invalid);
  assert.equal(called,0);
});

test('capture detaches caller unit arrays before crossing the core boundary', () => {
  const source={protocolVersion:1,operation:'jsonSource.locate',content:'{"a":1}',queries:[{segments:[[97]],nearest:false}]};
  const captured=captureJsonSourceQueryRequest(source);
  source.queries[0].segments[0][0]=98; source.queries.push({segments:[],nearest:true});
  assert.deepEqual(captured.queries,[{segments:[[97]],nearest:false}]);
  assert.ok(Object.isFrozen(captured)); assert.ok(Object.isFrozen(captured.queries[0].segments[0]));
  assert.equal(core.dispatchStudioCoreJsonSourceQuery(captured).locations.length,1);
});

test('receipt guard rejects foreign counts pointers unsafe offsets split surrogates and invented nearest scalars', () => {
  const request=captureJsonSourceBatchRequest('{"😀":1}',[q('/😀')]);
  const value={schemaVersion:1,locations:[{start:6,end:7,propertyPathUnits:[47,55357,56832],exact:true}]};
  assert.equal(validateJsonSourceQueryReceipt(value,request).locations[0].start,6);
  for(const candidate of [{...value,schemaVersion:2},{...value,locations:[]},{...value,extra:true},{...value,locations:[{...value.locations[0],propertyPathUnits:[47,120]}]},{...value,locations:[{...value.locations[0],start:3}]},{...value,locations:[{...value.locations[0],end:999}]},{...value,locations:[{...value.locations[0],exact:false}]}]) assert.throws(()=>validateJsonSourceQueryReceipt(candidate,request),unavailable);
  const nearestRequest=captureJsonSourceBatchRequest('{"x":1}',[q('/x/missing',true)]);
  assert.throws(()=>validateJsonSourceQueryReceipt({schemaVersion:1,locations:[{start:5,end:6,propertyPathUnits:[47,120],exact:false}]},nearestRequest),unavailable);
});

async function native(lines) {
  const binary=process.env.VIENTO_STUDIO_CORE_BIN;
  return new Promise((resolve,reject)=>{
    const child=spawn(binary,[],{stdio:['pipe','pipe','pipe']}); let stdout='',stderr='';
    const timer=setTimeout(()=>{child.kill('SIGKILL');reject(Error('Native source query timed out.'));},15000);
    child.stdout.on('data',chunk=>{stdout+=chunk;if(Buffer.byteLength(stdout)>1048576){child.kill('SIGKILL');reject(Error('Native response limit'));}});
    child.stderr.on('data',chunk=>{stderr=(stderr+chunk).slice(-4096);}); child.on('error',reject);
    child.on('close',code=>{clearTimeout(timer);if(code!==0)reject(Error(`Native core exited ${code}: ${stderr}`));else{try{resolve(stdout.trim().split('\n').map(JSON.parse));}catch(error){reject(error);}}});
    child.stdin.on('error',reject); child.stdin.end(lines.map(line=>typeof line==='string'?line:JSON.stringify(line)).join('\n')+'\n');
  });
}
test('fresh native JSON-lines and real WASM agree across valid UTF16 query source and strict invalid batches', {skip:!process.env.VIENTO_STUDIO_CORE_BIN}, async()=>{
  const requests=fixtures.map(({content,queries})=>captureJsonSourceBatchRequest(content,queries));
  requests.push(...['{','{"a":1,"\\u0061":2}','['.repeat(65)+'0'+']'.repeat(65)].map(content=>({protocolVersion:1,operation:'jsonSource.locate',content,queries:[]})));
  requests.push({protocolVersion:1,operation:'jsonSource.locate',content:'{}',queries:[{segments:[[65536]],nearest:false}]});
  const lines=[...requests,'{"protocolVersion":1,"operation":"jsonSource.locate","content":"{}","queries":[{"segments":[],"nearest":true,"nearest":false}]}','{"protocolVersion":1,"operation":"jsonSource.locate","content":"{}","content":"[]","queries":[]}'];
  const outcomes=await native(lines);
  for(const [index,request] of requests.entries()){
    let expected;try{expected={ok:true,jsonSourceQuery:core.dispatchStudioCoreJsonSourceQuery(request)};}catch(error){expected={ok:false,errorCode:error.errorCode};}
    const actual=outcomes[index];assert.equal(actual.protocolVersion,1);
    assert.deepEqual(actual.ok?{ok:true,jsonSourceQuery:actual.jsonSourceQuery}:{ok:false,errorCode:actual.errorCode},expected,`native sample ${index}`);
  }
  for(const actual of outcomes.slice(requests.length))assert.equal(actual.errorCode,'json_source_query_invalid');
});

test('a real older protocol-1 WASM retains geometry while source-query reports unavailable independently', async()=>{
  const bridge=await import(new URL('../../engine/studio-core.mjs?json-source-legacy-probe',import.meta.url));
  const predecessor=await fs.readFile(new URL('../../docs/test-results/scene3d-distribution-authoring/previous-studio-core.wasm',import.meta.url));
  await bridge.initializeStudioCore(()=>predecessor);
  assert.deepEqual(bridge.getStudioCoreMetadata(),{protocolVersion:1,backend:'rust-wasm',ready:true});
  assert.deepEqual(bridge.getStudioCoreJsonSourceQueryMetadata(),{schemaVersion:1,backend:'rust-wasm',ready:false,errorCode:'studio_core_unavailable'});
  assert.throws(()=>bridge.dispatchStudioCoreJsonSourceQuery(captureJsonSourceBatchRequest('{}',[q()])),unavailable);
  assert.deepEqual(bridge.dispatchStudioCore({protocolVersion:1,operation:'move',actors:[{objectId:'legacy',position:[1,2],size:[80,60]}],ids:['legacy'],delta:[3,4],snap:0}),[{objectId:'legacy',position:[4,6]}]);
});
