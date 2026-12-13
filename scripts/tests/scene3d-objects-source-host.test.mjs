import { assertSpatialPorts } from './helpers/editor-spatial-ports.mjs';
import '../adapters/node-studio-core.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { assertSceneIsolation, editorSceneFixture, revision } from './helpers/editor-scene-fixture.mjs';
import { createScene3DObjectsProposal } from '../../engine/scene3d-objects.mjs';
import { createScene3DTransformProposal } from '../../engine/scene3d-transform.mjs';

const original = '\ufeff' + (await fs.readFile(new URL('../../examples/scene3d/scene.json', import.meta.url), 'utf8')).replaceAll('\n', '\r\n');
const id = JSON.parse(original.slice(1)).objects[0].instanceId;
const error = value => value?.errorCode === 'scene3d_objects_conflict';

const fixture = () => editorSceneFixture(original, 'applyScene3DObjectsDraft');

const fresh = 'aaaaaaaa-1111-4111-8111-111111111111';
const edit = action => action === 'add' ? { action, object: { instanceId: fresh, name: 'Added', primitive: 'box', position: [0, 0, 0], rotationDegrees: [0, 0, 0], size: [1, 1, 1], color: '#87d8b9' } }
 : action === 'copy' ? { action, instanceId: id, newInstanceId: fresh, name: 'Copied' } : { action, instanceId: id };
const review = async (h, action = 'copy') => createScene3DObjectsProposal(await h.source(), edit(action));

test('shared source admission supplies unchanged five-field snapshot without extending readonly preview authority', async () => {
 const h = fixture(), s = await h.source();assert.deepEqual(Object.keys(s).sort(), ['baseSourceRevision','content','sourcePath','sourceRevision','token']);
 assert.deepEqual(Object.keys(await h.context.getScene3DSourceSnapshot()).sort(), ['content','sourcePath','token']);assert.equal(s.content, original);
});
test('each real object action applies only an unsaved draft, with original baseline, cache and cursor intact', async () => {
 for(const action of ['add','copy','remove']) {
  const h=fixture(),p=await review(h,action),owner=h.flags().sourceToken,receipt=await h.apply(p);
  assert.equal(receipt.applied,true);assert.equal(receipt.content,p.afterContent);assert.notEqual(receipt.sourceToken,owner);assert.equal(receipt.sourceToken,h.flags().sourceToken);
  assert.equal(h.content(),p.afterContent);assert.equal(h.state.editHasUnsavedChanges,true);assert.equal(h.context.documentSession.baseline.content,original);assert.equal(h.context.documentSession.baseline.version,revision(original));assert.equal(h.doc()._sourceCachedText,original);
  assert.equal(h.editor.selectionStart,17);assert.equal(h.editor.selectionEnd,27);assert.equal(h.editor.scrollTop,73);receipt.focus();assert.equal(h.editor.focusCount,1);h.setContent(p.afterContent+' ');receipt.focus();assert.equal(h.editor.focusCount,1);
 }
});
test('private proposal brands cannot cross authoring domains or survive serialization through the actual source host', async () => {
 const h=fixture(),s=await h.source(),p=createScene3DObjectsProposal(s,edit('copy'));
 const transform=createScene3DTransformProposal(s,{instanceId:id,values:{position:[3,4,5]}});
 await assert.rejects(h.apply(transform),error);await assert.rejects(h.apply(structuredClone(p)),error);
 await assert.rejects(h.context.applyScene3DTransformDraft(p),e=>e.errorCode==='scene3d_transform_conflict');assert.equal(h.content(),original);
 await h.context.applyScene3DTransformDraft(transform);assert.equal(h.content(),transform.afterContent);
});
test('one legal structural apply revokes a simultaneous old transform review and vice versa', async () => {
 for(const first of ['objects','transform']) {
  const h=fixture(),s=await h.source(),p=createScene3DObjectsProposal(s,edit('copy')),transform=createScene3DTransformProposal(s,{instanceId:id,values:{position:[3,4,5]}});
  if(first==='objects'){await h.apply(p);await assert.rejects(h.context.applyScene3DTransformDraft(transform),e=>e.errorCode==='scene3d_transform_conflict');assert.equal(h.content(),p.afterContent);}
  else{await h.context.applyScene3DTransformDraft(transform);await assert.rejects(h.apply(p),error);assert.equal(h.content(),transform.afterContent);}
 }
});
test('cancel, source edits, same-path document replacement and reload cannot write during any digest await', async () => {
 for(const boundary of [1,2,3])for(const change of ['cancel','bytes','doc','load','baseline']) {
  const h=fixture(),p=await review(h);let current=true;h.blockNext(boundary);const pending=h.apply(p,{isCurrent:()=>current});await h.waitBlocked();
  if(change==='cancel')current=false;if(change==='bytes')h.setContent(original+' ');if(change==='doc')h.setDoc({...h.doc()});if(change==='load')h.context.documentSession.token++;if(change==='baseline')h.context.documentSession.baseline.content+=' ';
  const before=h.content();h.release();await assert.rejects(pending,error);assert.equal(h.content(),before);assert.equal(h.doc()._sourceCachedText,original);
 }
});
test('an applied object proposal cannot replay, and bad saved version cannot authorize a source snapshot', async () => {
 const h=fixture(),p=await review(h);await h.apply(p);await assert.rejects(h.apply(p),error);assert.equal(h.content(),p.afterContent);
 const other=fixture();other.context.documentSession.baseline.version=`sha256:${'0'.repeat(64)}`;assert.equal(await other.source(),null);
});
test('adding after unsaved raw text still guards the distinct saved baseline and exact current revision', async () => {
 const h=fixture();h.setContent(original+' ');const s=await h.source();assert.equal(s.baseSourceRevision,revision(original));assert.equal(s.sourceRevision,revision(original+' '));
 const p=createScene3DObjectsProposal(s,edit('add'));await h.apply(p);assert.ok(h.content().endsWith(' '));assert.equal(h.context.documentSession.baseline.content,original);
});
test('shared draft guard and independent object wrapper have no Save, HTTP, World or renderer authority', async () => {
 await assertSceneIsolation();
 await assertSpatialPorts('scene3dObjects', 'applyScene3DObjectsDraft');
});
