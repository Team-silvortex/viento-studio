// Read a saved occurrence from the same World that owns its scene and
// projection. No author text, build, resource bytes or draft are requested.
import { getStudioCoreSceneFieldsMetadata } from './studio-core.mjs';
import { resolveScene2DModel } from './scene-model.mjs';
import { queryProjectionUses } from './scene-projection-uses.mjs';
import { sceneActorIdentity } from './scene-identity.mjs';
import { previewSceneDeclaration, sceneEditConflict, validSceneFieldPreview } from './scene-field-preview.mjs';
import { selectSavedObject } from './saved-target.mjs';
import { createError } from './service-error.mjs';
import { queryWorldProjection, validateWorldQuery } from './world-query.mjs';

const unavailable = () => createError(422, 'Choose a valid, registered Scene2D document.', {}, 'scene_field_unavailable');

export function querySceneField(observed, query, { digest } = {}) {
  const input = validateWorldQuery(query);
  if (!['scene.instances', 'scene.actor_field', 'scene.actor_field_preview', 'scene.projection_uses'].includes(input.command)) throw unavailable();
  const { object } = queryWorldProjection(observed.projection, {
    command: 'object.inspect', objectId: input.objectId,
    ...(input.expectedRevision ? { expectedRevision: input.expectedRevision } : {}),
  });
  const saved = selectSavedObject(observed, object);
  if (!saved || saved.document.record?.id !== object.id) throw unavailable();
  if (!getStudioCoreSceneFieldsMetadata().ready) {
    throw createError(503, 'Scene field resolution is unavailable.', {}, 'studio_core_unavailable');
  }
  if (input.command === 'scene.projection_uses') return queryProjectionUses(observed, object, saved, digest);
  const { model } = resolveScene2DModel(observed, object.id);
  if (!model || model.scene.sourcePath !== saved.document.sourcePath
    || model.scene.sourceRevision !== saved.selection.sourceRevision) throw unavailable();
  const instanceIds = model.actors.map(sceneActorIdentity);
  if (input.command === 'scene.instances') return { ...saved.selection, instanceIds };
  const { instanceId, field } = input, index = instanceIds.indexOf(instanceId);
  if (index < 0) throw createError(404, 'Scene instance not found.', {}, 'scene_instance_missing');
  const actor = model.actors[index], source = model.sourceLocations.actors[index];
  const location = source.fields[field], origin = source.fieldOrigins?.[field];
  const owner = location.objectId === object.id ? saved : selectSavedObject(observed,
    observed.projection.objects.find(item => item.id === actor.objectId));
  if (!origin || !location.sourceRange || location.objectId !== owner?.selection.objectId
    || location.sourcePath !== owner.document.sourcePath || location.sourceRevision !== owner.selection.sourceRevision) throw unavailable();
  const value = field === 'size/0' ? actor.size[0] : field === 'size/1' ? actor.size[1] : actor[field] ?? null;
  if (input.command === 'scene.actor_field_preview') {
    return previewField(observed, saved, input, index, actor.objectId, { origin, value }, digest);
  }
  return { ...saved.selection, instanceId, definitionId: actor.objectId, field, value, origin, location };
}

async function previewField(observed, saved, input, index, definitionId, before, digest) {
  const { objectId, instanceId, field, action } = input;
  const { afterContent, sourceRevision, ...edit } = await previewSceneDeclaration(saved.document.content, input, index, digest);
  if (sourceRevision !== saved.selection.sourceRevision) throw sceneEditConflict();
  // These scalar changes cannot alter relations or resources. Resolve the
  // candidate against the same definitions without mutating the saved World.
  const documents = observed.source.documents.map(item => item === saved.document
    ? { ...item, content: afterContent, sourceRevision: edit.afterSourceRevision } : item);
  const { model } = resolveScene2DModel({ projection: observed.projection, source: { ...observed.source, documents } }, objectId);
  const actor = model?.actors[index];
  if (sceneActorIdentity(actor) !== instanceId || actor?.objectId !== definitionId) throw unavailable();
  const after = { origin: model.sourceLocations.actors[index].fieldOrigins?.[field], value: actor[field] };
  const result = { ...saved.selection, instanceId, definitionId, field, action, before, after, ...edit };
  if (!validSceneFieldPreview(result, input)) throw unavailable();
  return result;
}
