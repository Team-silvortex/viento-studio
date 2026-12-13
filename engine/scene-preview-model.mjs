// Snapshot editor intent and admit a preview before any host decodes images.
// The host owns request cancellation, resource leases and presentation.
import { sceneActorIdentity } from './scene-identity.mjs';
import { sceneStructureActors } from './scene-structure.mjs';

export const isPreviewId = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const revision = value => typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value);
const unavailable = () => Object.assign(new Error('Draft unavailable'), { draftUnavailable: true });

export function canPreviewDraft(context) {
  return context.canPreviewDraft === true && !context.creating && !context.busy;
}

export function assertDraftContext(context, token) {
  if (context.sceneDraftToken !== token) throw Object.assign(new Error('Draft changed'), { draftChanged: true });
  if (!canPreviewDraft(context)) throw unavailable();
}

export function prepareScenePreviewRequest({ sceneId, kind, draft, animationAvailable, composition }) {
  if (kind === 'saved') return { sceneId, ...(animationAvailable && !composition && { includeAnimation: true }) };
  if (kind !== 'draft' || !draft) throw unavailable();
  const { sourcePath, baseSourceRevision, content } = draft;
  if (typeof sourcePath !== 'string' || !revision(baseSourceRevision) || typeof content !== 'string') throw unavailable();
  return { sceneId, draft: { sourcePath, baseSourceRevision, content } };
}

// Definition IDs can repeat in v2. Only instance IDs identify selected rows.
// Prepare outline metadata once and keep the renderer's flat actor list intact.
export function resolveScenePreview({ sceneId, draft }, payload, expectComposition = false) {
  if (!payload?.ok || payload.format !== 'viento-scene-preview' || ![1, 2].includes(payload.schemaVersion)
    || !isPreviewId(payload.previewId) || payload.scene?.objectId !== sceneId
    || !Array.isArray(payload.actors) || !Array.isArray(payload.resources)
    || payload.actors.some(actor => !isPreviewId(actor?.objectId)
      || (payload.schemaVersion === 2 ? !isPreviewId(actor.instanceId) : Object.hasOwn(actor, 'instanceId')))
    || new Set(payload.actors.map(sceneActorIdentity)).size !== payload.actors.length
    || (draft ? payload.scene.sourcePath !== draft.sourcePath || payload.draft?.baseSourceRevision !== draft.baseSourceRevision
      || !revision(payload.draft?.sourceRevision) || Object.hasOwn(payload, 'sceneEditing') : Object.hasOwn(payload, 'draft'))) {
    throw Object.assign(new Error('Invalid preview response'), { payload });
  }
  const { composition, sceneStructure } = payload;
  if (expectComposition && !composition || composition && (
    composition.format !== 'viento-scene-composition-preview' || composition.schemaVersion !== 1
    || composition.recipeObjectId !== sceneId || composition.sourcePath !== payload.scene.sourcePath
    || !revision(composition.sourceRevision) || composition.sourceRevision !== payload.scene.sourceRevision
    || !Number.isInteger(composition.fragmentCount) || composition.fragmentCount < 1 || composition.fragmentCount > 32
    || !Number.isInteger(composition.placementCount) || composition.placementCount < 1 || composition.placementCount > 128
    || draft && composition.sourceRevision !== payload.draft.sourceRevision)) {
    throw Object.assign(new Error('Invalid composition preview response'), { payload });
  }
  return { groups: sceneStructure?.groups || [], actors: sceneStructureActors(sceneStructure, payload.actors) };
}

export function retainSceneSelection(outline, selected, selectedGroup) {
  return {
    selected: outline.actors.some(actor => sceneActorIdentity(actor) === selected) ? selected : null,
    selectedGroup: outline.groups.some(group => group.groupId === selectedGroup) ? selectedGroup : null,
  };
}

// Instance editors need a specific occurrence throughout the handoff.
// Whole-recipe editors can open with no selection and own their own cursor.
const compositionActions = [
  ['Override', true], ['Layout', true], ['Fragment', true], ['Placement', true],
  ['Structure', false], ['Placements', false], ['Groups', false], ['Definitions', false], ['BatchLayout', false],
];

export function compositionEdits(model, context, modelDraftToken, selected) {
  const composition = Boolean(model?.composition);
  const hasActor = Boolean(composition && selected && model.actors.some(actor => sceneActorIdentity(actor) === selected));
  const writable = composition && context.compositionSourceWritable === true
    && context.editable && !context.creating && !context.busy && context.sceneDraftPath === model.scene.sourcePath
    && (context.dirty ? model.draft && context.sceneDraftToken === modelDraftToken : !model.draft);
  const edits = {};
  for (const [name, needsActor] of compositionActions) {
    const visible = needsActor ? hasActor : composition;
    const allowed = Boolean(visible && writable && context['canEditComposition' + name] === true);
    edits[name] = { visible, allowed, needsActor };
  }
  return edits;
}

// Invalid drafts may leave the last good preview visible. A diagnostic on
// the failed draft must use that draft's own revision, only on its own file.
export function diagnosticOrigin(kind, sourcePath, payload) {
  const draft = payload?.draft || payload?.data?.draft;
  return { kind, sourcePath, draft: kind === 'draft' && revision(draft?.sourceRevision) ? draft : null };
}

export function sourceTarget(location, origin) {
  return origin?.draft && location.sourcePath === origin.sourcePath
    ? { ...location, sourceRevision: origin.draft.sourceRevision, previewDraft: true } : location;
}
