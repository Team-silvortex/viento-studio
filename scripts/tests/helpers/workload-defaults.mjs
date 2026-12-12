import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { dialogHarness, flushDialogs } from '../dialog-harness.mjs';
import { WORLD_API_PATH } from '../../../engine/world-query.mjs';
import { SCENE_COMPOSITION_CREATE_API_PATH, SCENE_COMPOSITION_CREATE_MAX_ACTORS,
  prepareCompositionDraft, validateCompositionCreateCatalog } from '../../../engine/scene-composition-create.mjs';

// Exercise the two ordinary dialogs at their read boundary. The only mutation
// permitted here is a local review. No command, draft handoff or Save port.
export async function inspectWorkloadDefaults(template, world, catalog) {
  const actor = world.objects.find(item => item.provenance.identity === 'registered'
    && !Object.hasOwn(item.provenance, 'authoredProjection')
    && !world.diagnostics.some(issue => issue.objectId === item.id && issue.severity === 'error'));
  assert.ok(actor, 'Supply an ordinary registered object for the dialog probe.');
  const documentTypes = template.documentTypes.map(({ id, label }) => ({ id, label }));
  const { documentRoot } = catalog;
  assert.deepEqual(catalog.documentTypes, documentTypes);
  const getContext = () => ({ editable: true, busy: false, dirty: false, creating: false,
    sourceToken: world.world.revision, documentRoot, documentTypes });
  assert.equal(catalog.worldId, world.world.id);
  assert.equal(catalog.worldRevision, world.world.revision);
  const projectionUI = await dialogHarness('app-object-projection', {
    crypto: webcrypto, WORLD_API_PATH, fetchJsonApiRequest: async () => ({ payload: world }),
  });
  const projection = projectionUI.runtime.setupObjectProjection({ getContext });
  projection.setAvailable(true);
  assert.ok(projection.open(actor.id));
  await flushDialogs();
  const picker = projectionUI.element('objectProjectionTemplate');
  const projectionTemplate = picker.value;
  const projectionType = projectionUI.element('objectProjectionType').value;
  const onlyType = documentTypes.length === 1;
  assert.equal(projectionType, onlyType ? documentTypes[0].id : '');
  const projectionReviewable = !projectionUI.element('objectProjectionCheck').disabled;
  assert.equal(projectionTemplate, '');
  assert.equal(projectionReviewable, false);
  assert.equal(projectionUI.element('objectProjectionSave').disabled, true);
  assert.equal(projectionUI.element('objectProjectionConfiguration').children.length, 0);
  // A non-game choice must work in every starter, including game projects.
  const explicitTemplate = 'org.viento.projection.literature';
  picker.value = 'builtin:' + explicitTemplate;
  picker.dispatch('change');
  assert.equal(projectionUI.element('objectProjectionTemplate').value, 'builtin:' + explicitTemplate);
  assert.ok(projectionUI.document.getElementById('objectProjectionField-voice'));
  assert.equal(projectionUI.document.getElementById('objectProjectionField-health'), null);
  const projectionTypeField = projectionUI.element('objectProjectionType');
  if (!onlyType) {
    assert.equal(projectionUI.element('objectProjectionCheck').disabled, true);
    projectionTypeField.value = 'document';
    projectionTypeField.dispatch('change');
  }
  const canPreviewLiterature = !projectionUI.element('objectProjectionCheck').disabled;
  assert.equal(canPreviewLiterature, true);
  projectionUI.element('objectProjectionCancel').click();

  const compositionUI = await dialogHarness('app-scene-composition-create', {
    crypto: webcrypto, SCENE_COMPOSITION_CREATE_API_PATH, SCENE_COMPOSITION_CREATE_MAX_ACTORS,
    fetchJsonApiRequest: async () => ({ payload: catalog }), validateCompositionCreateCatalog,
    // The dialog runs in another JS realm. Detach data at the host boundary.
    prepareCompositionDraft: (...args) => prepareCompositionDraft(...structuredClone(args)),
  });
  const composition = compositionUI.runtime.setupSceneCompositionCreate({ getContext });
  const field = name => compositionUI.element('sceneCompositionCreate' + name);
  try {
    composition.setAvailable(true);
    assert.ok(composition.open());
    await flushDialogs();
    const compositionType = field('Type').value;
    assert.equal(compositionType, onlyType ? documentTypes[0].id : '');
    assert.equal(field('Review').disabled, !onlyType);
    assert.equal(field('Apply').disabled, true);
    if (onlyType) field('Review').click();
    const defaults = { projectionTemplate, projectionType, projectionReviewable, compositionType, compositionPath: field('Path').value,
      compositionParser: template.documentTypes.find(type => type.id === compositionType)?.parserProfile ?? null,
      reviewable: !field('Preview').hidden && !field('Apply').disabled };
    assert.equal(defaults.reviewable, onlyType);
    if (!onlyType) {
      assert.ok(documentTypes.some(type => type.id === 'document'));
      field('Type').value = 'document';
      field('Type').dispatch('change');
      assert.equal(field('Review').disabled, false);
      field('Review').click();
    }
    assert.equal(field('Preview').hidden, false);
    assert.equal(field('Apply').disabled, false);
    assert.equal(JSON.parse(field('Source').textContent).format, 'viento-scene-composition');
    const selected = { projectionTemplate: explicitTemplate, projectionType: projectionTypeField.value, projectionReviewable: canPreviewLiterature,
      compositionType: field('Type').value, compositionReviewable: !field('Apply').disabled };
    return { defaults, selected };
  } finally { composition.dispose(); }
}
