import test from 'node:test';
import assert from 'node:assert/strict';
import * as preview2D from '../../engine/scene-preview-model.mjs';
import * as preview3D from '../../engine/scene3d-preview-model.mjs';

const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const sceneId = id(1), sourcePath = 'documents/scenes/first.json';
const baseSourceRevision = 'sha256:' + 'a'.repeat(64), sourceRevision = 'sha256:' + 'b'.repeat(64);

function scene() {
  return { ok: true, format: 'viento-scene-preview', schemaVersion: 2, previewId: id(2),
    scene: { objectId: sceneId, sourcePath, sourceRevision }, resources: [],
    actors: [4, 5].map(n => ({ objectId: id(3), instanceId: id(n), name: 'Twin' })) };
}

test('2D source capture keeps saved animation separate from byte-preserving draft requests', () => {
  const saved = { sceneId, kind: 'saved', animationAvailable: true };
  assert.deepEqual(preview2D.prepareScenePreviewRequest(saved), { sceneId, includeAnimation: true });
  assert.deepEqual(preview2D.prepareScenePreviewRequest({ ...saved, composition: true }), { sceneId });
  const content = '\uFEFF{\r\n  "name": "☁"\r\n}\r\n';
  const draft = { sourcePath, baseSourceRevision, content, transient: true };
  const request = preview2D.prepareScenePreviewRequest({ ...saved, kind: 'draft', draft });
  draft.content = 'later';
  assert.deepEqual(request, { sceneId, draft: { sourcePath, baseSourceRevision, content } });
  assert.throws(() => preview2D.prepareScenePreviewRequest({ sceneId, kind: 'draft' }), { draftUnavailable: true });
  const context = { canPreviewDraft: true, sceneDraftToken: 'v1' };
  preview2D.assertDraftContext(context, 'v1');
  assert.throws(() => preview2D.assertDraftContext(context, 'v2'), { draftChanged: true });
  assert.throws(() => preview2D.assertDraftContext({ ...context, busy: true }, 'v1'), { draftUnavailable: true });
});

test('2D admission holds selection by instance and rejects duplicates or a response from another draft', () => {
  const model = scene();
  const outline = preview2D.resolveScenePreview({ sceneId }, model);
  assert.notEqual(model.actors, outline.actors);
  assert.deepEqual(preview2D.retainSceneSelection(outline, id(4), id(9)), { selected: id(4), selectedGroup: null });
  assert.equal(preview2D.retainSceneSelection(outline, id(3), null).selected, null);
  assert.throws(() => preview2D.resolveScenePreview({ sceneId: id(2) }, model));
  assert.throws(() => preview2D.resolveScenePreview({ sceneId }, { ...model, actors: [model.actors[0], model.actors[0]] }));
  assert.throws(() => preview2D.resolveScenePreview({ sceneId }, model, true));
  const request = { sceneId, draft: { sourcePath, baseSourceRevision } };
  model.draft = { baseSourceRevision, sourceRevision };
  model.composition = { format: 'viento-scene-composition-preview', schemaVersion: 1, recipeObjectId: sceneId,
    sourcePath, sourceRevision, fragmentCount: 1, placementCount: 2 };
  preview2D.resolveScenePreview(request, model, true);
  assert.throws(() => preview2D.resolveScenePreview({ sceneId }, model));
  assert.throws(() => preview2D.resolveScenePreview(request, { ...model, sceneEditing: {} }, true));
  model.draft.sourceRevision = baseSourceRevision;
  assert.throws(() => preview2D.resolveScenePreview(request, model, true));
});

test('a failed draft locates its own revision without redirecting inherited sources to a draft', () => {
  const origin = preview2D.diagnosticOrigin('draft', sourcePath, { data: { draft: { sourceRevision } } });
  const target = { sourcePath, propertyPath: '/actors/0' };
  const other = { ...target, sourcePath: 'documents/characters/player.json' };
  assert.deepEqual(preview2D.sourceTarget(target, origin), { ...target, sourceRevision, previewDraft: true });
  assert.equal(preview2D.sourceTarget(other, origin), other);
  const saved = preview2D.diagnosticOrigin('saved', sourcePath, { draft: { sourceRevision } });
  assert.equal(preview2D.sourceTarget(target, saved), target);
});

test('2D recipe handoffs distinguish whole-recipe tools from selected-instance tools and recheck grants', () => {
  const model = { ...scene(), composition: {}, draft: { baseSourceRevision, sourceRevision } };
  const context = { compositionSourceWritable: true, editable: true, dirty: true, sceneDraftPath: sourcePath, sceneDraftToken: '1',
    canEditCompositionOverride: true, canEditCompositionBatchLayout: true, canEditCompositionFragment: 'true' };
  const edits = (selected, change) => preview2D.compositionEdits(model, { ...context, ...change }, '1', selected);
  assert.equal(edits(null).Override.visible, false);
  assert.equal(edits(null).BatchLayout.allowed, true);
  assert.equal(edits(id(3)).Override.allowed, false);
  assert.equal(edits(id(4)).Override.allowed, true);
  assert.equal(edits(id(4)).Fragment.allowed, false);
  for (const change of [{ sceneDraftToken: '2' }, { dirty: false }, { busy: true }, { sceneDraftPath: 'other.json' },
    { compositionSourceWritable: false }, { creating: true }]) {
    assert.ok(Object.values(edits(id(4), change)).every(action => !action.allowed));
  }
});

test('3D filtering and selection retain the last valid frame while source navigation follows the current token', () => {
  const context = { editable: true, sourceJSON: true, sourcePath, sourceToken: 'v1' };
  const source = { sourcePath, token: 'v1', content: 'draft' };
  const snapshot = preview3D.captureSource(context, source);
  source.content = 'changed';
  assert.equal(snapshot.content, 'draft');
  assert.equal(Object.isFrozen(snapshot), true);
  const parsed = { model: { objects: [4, 5].map(n => ({ instanceId: id(n), name: 'Box ' + n })) },
    sourceLocations: { objects: [] } };
  const { session, selected } = preview3D.preparePreview(snapshot, parsed, id(5));
  assert.equal(selected, id(5));
  const result = preview3D.objectList(session, 'BOX 4', selected);
  assert.equal(result.selectionHidden, true);
  assert.equal(result.matches.length, 1);
  assert.equal(result.total, 2);
  assert.equal(preview3D.canLocate(context, session, selected), true);
  assert.equal(preview3D.canLocate(context, session, id(8)), false);
  assert.equal(preview3D.canLocate({ ...context, busy: true }, session, selected), false);
  const stale = { ...context, sourceToken: 'v2' };
  assert.equal(preview3D.captureSource(stale, source), null);
  assert.equal(preview3D.sameDocument(stale, snapshot), true);
  assert.equal(preview3D.canLocate(stale, session, selected), false);
  assert.equal(preview3D.sameDocument({ ...context, sourcePath: 'other.json' }, snapshot), false);
  assert.equal(preview3D.preparePreview(snapshot, parsed, id(8)).selected, id(4));
});
