import test from 'node:test';
import assert from 'node:assert/strict';
import { dialogHarness, flushDialogs } from './dialog-harness.mjs';
const deferred=()=>{let resolve;const promise=new Promise(yes=>resolve=yes);return{resolve,promise};};
const settle=async()=>{for(let i=0;i<4;i++)await flushDialogs();};
async function fixture(t,options={}) {
  let language;const h=await dialogHarness('app-assembly-input-map-return',{onLanguageChange:fn=>{language=fn;return()=>{};}});
  const context={workspaceId:'world-one',sourceToken:'source-1',sourcePath:'documents/scene.json',content:'{}',editable:true,busy:false,nonWorldBusy:false,dirty:false,creating:false};
  const ticket=Object.freeze({}),calls=[],requests=[];let picker;
  const controller=h.runtime.setupAssemblyInputMapReturn({getContext:()=>({...context}),
    openInputMap(request){requests.push(request);if(options.open===false)return false;picker=h.document.createElement('dialog');h.document.body.append(picker);picker.showModal();return true;},
    suspendAssembly(){calls.push('suspend');return options.suspend===false?false:ticket;},
    async resumeAssembly(received,request){assert.equal(received,ticket);calls.push('resume');assert.equal(request.isCurrent(),true);return options.resume?options.resume(request):true;},
    discardAssembly(received){assert.equal(received,ticket);calls.push('discard');return true;},translate:key=>key});
  t.after(()=>controller.dispose());const el=suffix=>h.document.getElementById('assemblyInputMap'+suffix);
  return{...h,context,controller,calls,requests,el,language:()=>language?.(),closePicker(){picker?.close();controller.refresh();},async back(){el('Return').click();await settle();}};
}
test('assembly input-map request parks one local draft and requires explicit return after picker cancellation',async t=>{
 const h=await fixture(t);assert.equal(h.controller.request(),true);assert.deepEqual(h.calls,['suspend']);assert.equal(h.controller.request(),false);assert.equal(h.el('Return').disabled,true);h.closePicker();h.requests[0].onCancel();assert.equal(h.el('Return').disabled,false);assert.deepEqual(h.calls,['suspend']);await h.back();assert.deepEqual(h.calls,['suspend','resume']);assert.equal(h.el('Tools').hidden,true);
});
test('ordinary input-map draft must be saved or cancelled before return; a legitimate new save token is allowed',async t=>{
 const h=await fixture(t);h.controller.request();h.closePicker();Object.assign(h.context,{creating:true,dirty:true,sourceToken:'draft-2'});h.requests[0].onCreated({applied:true});assert.equal(h.el('Return').disabled,true);await h.back();assert.deepEqual(h.calls,['suspend']);Object.assign(h.context,{creating:false,dirty:false,sourceToken:'saved-3',sourcePath:'documents/input/new.json',content:'{"actions":[]}'});h.controller.refresh();await h.back();assert.deepEqual(h.calls,['suspend','resume']);
});
test('failed opening or failed fresh return retains the capsule and supports another explicit attempt',async t=>{
 let attempts=0;const h=await fixture(t,{open:false,resume:()=>++attempts>1});assert.equal(h.controller.request(),true);assert.equal(h.el('Tools').hidden,false);await h.back();assert.equal(h.el('Tools').hidden,false);await h.back();assert.equal(h.el('Tools').hidden,true);assert.equal(attempts,2);
});
test('return guards reject late source changes, observed ABA, workspace changes and disallowed busy work',async t=>{
 for(const mutate of [h=>h.context.sourceToken='new',h=>{h.context.content='changed';h.context.sourceToken='changed-then-back';h.context.content='{}';},h=>h.context.workspaceId='world-two',h=>h.context.nonWorldBusy=true,h=>h.context.dirty=true]){
  const gate=deferred();let guard;const h=await fixture(t,{resume:async request=>{guard=request.isCurrent;await gate.promise;return guard();}});h.controller.request();h.closePicker();h.requests[0].onCancel();h.el('Return').click();await settle();mutate(h);assert.equal(guard(),false);gate.resolve();await settle();assert.equal(h.el('Tools').hidden,false);assert.equal(h.controller.request(),false);
 }
});
test('owned assembly read busy state is allowed while unrelated busy sources are rejected',async t=>{
 const gate=deferred();let guard;const h=await fixture(t,{resume:async request=>{guard=request.isCurrent;await gate.promise;return guard();}});h.controller.request();h.closePicker();h.requests[0].onCancel();h.el('Return').click();await settle();h.context.busy=true;assert.equal(guard(),true);h.context.busy=false;gate.resolve();await settle();assert.equal(h.el('Tools').hidden,true);
});
test('explicit discard obeys confirmation and late callbacks cannot take over a later capsule',async t=>{
 const h=await fixture(t);h.controller.request();h.closePicker();const old=h.requests[0];h.runtime.window.confirm=()=>false;h.el('Discard').click();assert.equal(h.calls.includes('discard'),false);h.runtime.window.confirm=()=>true;h.el('Discard').click();assert.equal(h.el('Tools').hidden,true);h.controller.request();h.closePicker();const before=h.el('Status').textContent;old.onCreated();old.onCancel();assert.equal(h.el('Status').textContent,before);assert.equal(h.calls.filter(x=>x==='discard').length,1);
});
test('unready editors cannot suspend and another project cannot resume an older local draft',async t=>{
 for(const invalid of [{editable:false},{busy:true},{dirty:true},{creating:true},{workspaceId:''}]){const h=await fixture(t);Object.assign(h.context,invalid);assert.equal(h.controller.request(),false);assert.equal(h.calls.length,0);}
 const h=await fixture(t);h.controller.request();h.closePicker();h.context.workspaceId='world-two';h.controller.refresh();assert.equal(h.el('Return').disabled,true);await h.back();assert.deepEqual(h.calls,['suspend']);h.language();assert.equal(h.el('Return').disabled,true);
});
test('dispose retires pending return and detached controls and callbacks cannot dispatch',async t=>{
 const gate=deferred();let guard;const h=await fixture(t,{resume:async request=>{guard=request.isCurrent;await gate.promise;return guard();}});h.controller.request();h.closePicker();const back=h.el('Return');back.click();await settle();h.controller.dispose();assert.equal(guard(),false);gate.resolve();await settle();h.requests[0].onCreated();h.requests[0].onCancel();back.click();assert.equal(h.calls.filter(x=>x==='resume').length,1);assert.equal(h.controller.request(),false);
});

test('observed loss of return ownership stays revoked after values recover and a fresh return can retry', async t => {
  for (const changed of [{ workspaceId: 'another' }, { nonWorldBusy: true }, { dirty: true }, { editable: false },
    { content: 'other' }, { sourceToken: 'new' }, { creating: true }]) {
    const gate = deferred();
    let guard, attempts = 0;
    const h = await fixture(t, { resume: async request => {
      if (++attempts > 1) return true;
      guard = request.isCurrent;
      await gate.promise;
      return guard();
    } });
    h.controller.request();
    h.closePicker();
    h.el('Return').click();
    await settle();
    const before = { ...h.context };
    Object.assign(h.context, changed);
    h.controller.refresh();
    Object.assign(h.context, before);
    h.controller.refresh();
    assert.equal(guard(), false);
    gate.resolve();
    await settle();
    assert.equal(h.el('Tools').hidden, false);
    assert.equal(h.el('Return').disabled, false);
    await h.back();
    assert.equal(h.el('Tools').hidden, true);
    assert.equal(attempts, 2);
  }
});

test('a completed assembly restore consumes the panel ticket even if focus moves immediately afterwards', async t => {
  const h = await fixture(t, { resume: request => {
    assert.equal(request.isCurrent(), true);
    h.context.sourceToken = 'after-commit';
    return true;
  } });
  h.controller.request();
  h.closePicker();
  await h.back();
  assert.equal(h.el('Tools').hidden, true);
  assert.equal(h.controller.request(), true);
  assert.deepEqual(h.calls, ['suspend', 'resume', 'suspend']);
});

test('another editor operation cannot start a return even if the World busy flag is clear', async t => {
  const h = await fixture(t);
  h.controller.request();
  h.closePicker();
  h.context.nonWorldBusy = true;
  h.controller.refresh();
  assert.equal(h.el('Return').disabled, true);
  await h.back();
  assert.deepEqual(h.calls, ['suspend']);
});
