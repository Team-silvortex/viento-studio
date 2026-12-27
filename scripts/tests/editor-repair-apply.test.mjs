import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { adoptReviewedRepair } from '../../engine/editor-repair-apply.mjs';

const hash = value => 'sha256:'+createHash('sha256').update(value).digest('hex');
const sourcePath = 'documents/inputs/shared.json';
function example(full=false) {
  const before = '\uFEFF{\r\n "title": "☁️🛸", "keys": ["KeyS", "\\u004beyS"]\r\n}\r\n';
  const token = '"\\u004beyS"', start=before.indexOf(token), end=start+token.length;
  const content = before.replace(token,'"KeyT"'), version = hash(content);
  const row={ canEdit:true, editing:true, mode:'source', editPath:'input-1', document:{path:'input-1',sourcePath},
    workspace:{id:'abc'}, generation:0, loadToken:1, draftEpoch:2, contentEpoch:3, source:'docs-standard/'+sourcePath,
    content:before, baseline:{content:before,version:hash(before)}, busy:false, dirty:false };
  const change={sourcePath,beforeSourceRevision:hash(before),afterSourceRevision:version,
    ...full ? {kind:'assembly.input_map',beforeText:before,afterText:content} :
      {range:{start,end,unit:'utf16'},beforeText:token,afterText:'"KeyT"'}};
  let live=true;
  const handoff={change,current:()=>live}, calls=[], ticket={};
  const host={
    readEditor:()=>({...row}),
    capture:()=>{calls.push('capture');return ticket;},
    readSource:async path=>{calls.push('read');assert.equal(path,row.source);return {content,version};},
    revision:async text=>{calls.push('revision');return hash(text);},
    saved:(t,path,revision)=>{calls.push('claim');assert.equal(t,ticket);assert.equal(path,sourcePath);assert.equal(revision,version);return true;},
    publish:(doc,next,rev)=>{calls.push('publish');assert.equal(doc,row.document);assert.equal(next,content);assert.equal(rev,version);},
    abandon:t=>{calls.push('abandon');assert.equal(t,ticket);},stale:()=>Error('stale editor'),
  };
  return {before,content,version,row,host,handoff,change,calls,revoke:()=>{live=false;},run:()=>adoptReviewedRepair(handoff,host)};
}

test('a matching repair adopts only a verified UTF-16 splice or the complete reviewed assembly',async()=>{
  for (const full of [false,true]) {
    const x=example(full);assert.equal(await x.run(),true);
    assert.deepEqual(x.calls,['capture','read','revision','claim','publish']);
  }
  const normal=example();
  assert.equal(await adoptReviewedRepair(null,normal.host),false);
  normal.change.sourcePath='documents/different.json';
  assert.equal(await normal.run(),false);assert.deepEqual(normal.calls,[]);
  normal.change.sourcePath=sourcePath;normal.host.capture=()=>null;
  assert.equal(await normal.run(),false);assert.deepEqual(normal.calls,[]);
});

test('a later writer, malformed receipt, failed read or expired ticket cannot fall back to replacing the editor',async()=>{
  for (const change of [
    x=>x.change.beforeSourceRevision=hash('earlier'),x=>x.change.afterSourceRevision=hash('foreign'),
    x=>x.change.beforeText='"KeyS"',x=>x.change.afterText='"KeyP"',x=>x.change.range.start++,
    x=>x.change.range.end--,x=>x.change.range.unit='bytes',x=>x.change.range.end=Infinity,
    x=>x.change.kind='unrelated',x=>x.host.readSource=async()=>({content:x.content+' ',version:x.version}),
    x=>x.host.readSource=async()=>({content:x.content,version:hash('later')}),
    x=>x.host.readSource=async()=>({error:'read failed'}),x=>x.host.revision=async()=>hash('foreign'),
    x=>x.host.saved=()=>false,x=>x.row.dirty=true,x=>x.row.busy=true,x=>x.row.content='another draft',
  ]) {
    const x=example(); change(x);
    await assert.rejects(x.run(),/stale editor/);
    assert.equal(x.calls.at(-1),'abandon');assert.ok(!x.calls.includes('publish'));
  }
  const full=example(true);full.change.beforeText=full.before.trim();
  await assert.rejects(full.run(),/stale editor/);
});

test('session, source, mode, revision and draft ownership are checked after every asynchronous boundary',async()=>{
  for (const phase of ['readSource','revision']) for (const interrupt of [
    x=>x.row.workspace={...x.row.workspace},x=>x.row.document={...x.row.document},x=>x.row.source='file',
    x=>x.row.document.sourcePath='other.json',x=>x.row.editPath='another',x=>x.row.loadToken++,
    x=>x.row.contentEpoch++,x=>x.row.draftEpoch++,x=>x.row.generation++,x=>x.row.editing=false,
    x=>x.row.mode='fields',x=>x.row.canEdit=false,x=>x.row.creating=true,x=>x.row.dirty=true,x=>x.row.busy=true,
    x=>x.row.content='unsaved replacement',x=>x.row.baseline.content='external',x=>x.row.baseline.version=hash('other'),
    x=>x.revoke(),
  ]) {
    const x=example(), original=x.host[phase];
    x.host[phase]=async value=>{const reply=await original(value);interrupt(x);return reply;};
    await assert.rejects(x.run(),/stale editor/,phase+' '+interrupt);
    assert.ok(!x.calls.includes('claim'));assert.ok(!x.calls.includes('publish'));
    assert.equal(x.calls.at(-1),'abandon');
  }
});


test('only a matching whole-input receipt can be adopted after a change to the saved key list', async()=>{
  for(const kind of ['input.action_add','input.key_add','input.key_remove']) {
    const x=example(true);x.change.kind=kind;
    assert.equal(await x.run(),true);
    assert.deepEqual(x.calls,['capture','read','revision','claim','publish']);
    const stale=example(true);stale.change.kind=kind;
    stale.host.readSource=async()=>({content:stale.content+' ',version:hash(stale.content+' ')});
    await assert.rejects(stale.run(),/stale editor/);
    assert.equal(stale.calls.includes('publish'),false);
    const mixed=example(false);mixed.change.kind=kind;
    await assert.rejects(mixed.run(),/stale editor/);
    assert.equal(mixed.calls.includes('publish'),false);
  }
});
