// One saved scene declaration is the edit target, even when the value came
// from another document. A preview carries neither document text nor authority
// to write it. The editor reproduces the edit from its own pinned source.
import { projectRuntimeExact as exact, projectRuntimeUuid as uuid } from './project-runtime-contracts.mjs';
import { SCENE_EDIT_FIELDS, sceneEditValue } from './scene-identity.mjs';
import { dispatchStudioCoreSceneFieldEdit } from './studio-core.mjs';
import { createError } from './service-error.mjs';

export const sceneEditConflict = () => createError(409, 'The scene or the selected field changed.', {}, 'scene_field_edit_conflict');
const invalid = () => createError(422, 'Check the field value and whether this instance can inherit it.', {}, 'scene_field_edit_invalid');
const unavailable = () => createError(503, 'Instance field preview is unavailable.', {}, 'scene_field_edit_unavailable');
const hash = value => typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value);
const keys = ['worldId', 'revision', 'objectId', 'sourceRevision', 'instanceId', 'definitionId', 'field',
  'action', 'propertyPath', 'before', 'after', 'afterSourceRevision', 'changed'];

export function validSceneFieldPreview(data, request) {
  if (!exact(data, keys)) return false;
  const { instanceId, definitionId, field, action, propertyPath, before, after, changed } = data;
  if (!uuid(instanceId) || instanceId !== request.instanceId || !uuid(definitionId) || definitionId === data.objectId
    || field !== request.field || !SCENE_EDIT_FIELDS.includes(field) || action !== request.action
    || typeof propertyPath !== 'string' || !/^\/actors\/(?:0|[1-9]\d?|1[01]\d|12[0-7])\/[a-z]+$/.test(propertyPath)
    || !propertyPath.endsWith('/' + field) || !hash(data.sourceRevision) || !hash(data.afterSourceRevision)
    || changed !== (data.sourceRevision !== data.afterSourceRevision)) return false;
  for (const part of [before, after]) {
    if (!exact(part, ['origin', 'value']) || !['projection', 'override', 'scene'].includes(part.origin)
      || !['number', 'string'].includes(typeof part.value) || sceneEditValue(field, String(part.value)) !== part.value) return false;
  }
  if (changed !== (before.origin !== after.origin || before.value !== after.value)) return false;
  if (action === 'set') return after.origin === (before.origin === 'scene' ? 'scene' : 'override')
    && after.value === sceneEditValue(field, request.value);
  return action === 'inherit' && !Object.hasOwn(request, 'value') && before.origin !== 'scene' && after.origin === 'projection';
}

export async function previewSceneDeclaration(content, request, index, digest) {
  const { field, action, instanceId } = request;
  const value = sceneEditValue(field, request.value);
  if (action === 'set' && value === undefined) throw invalid();
  if (typeof digest !== 'function') throw unavailable();
  let patch;
  try {
    patch = dispatchStudioCoreSceneFieldEdit({ protocolVersion: 1, operation: 'sceneSource.editActorField',
      content, instanceId, field, mode: action, ...(action === 'set' ? { value } : {}) });
  } catch (error) {
    if (error?.errorCode === 'scene_field_edit_invalid') throw invalid();
    if (error?.errorCode === 'scene_field_edit_content_limit') throw createError(413, 'Scene exceeds 128 KiB.', {}, error.errorCode);
    throw unavailable();
  }
  const propertyPath = '/actors/' + index + '/' + field;
  const changed = patch.changedPaths.length !== 0;
  if (changed && patch.changedPaths[0] !== propertyPath) throw sceneEditConflict();
  const sourceRevision = 'sha256:' + await digest(content);
  const afterSourceRevision = changed ? 'sha256:' + await digest(patch.afterContent) : sourceRevision;
  if (!hash(sourceRevision) || !hash(afterSourceRevision)) throw unavailable();
  return { afterContent: patch.afterContent, sourceRevision, afterSourceRevision, changed, propertyPath };
}
