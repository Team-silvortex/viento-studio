// Verify the saved observation before returning a Lese scalar. The scene
// resolver alone reads the declarations and chooses the effective fields.
import { JSON_SOURCE_LIMITS } from './json-source.mjs';
import { SCENE_ACTOR_MAPPING } from './scene-identity.mjs';
import { leselangError } from './leselang-values.mjs';
import { projectRuntimeExact as exact, projectRuntimeUuid as uuid } from './project-runtime-contracts.mjs';
import { captureSavedQueryData } from './saved-query-data.mjs';
import { validSceneFieldPreview } from './scene-field-preview.mjs';

const invalid = () => leselangError('leselang_scene_field_invalid', 'The saved scene field receipt is invalid.', 422);
export const sceneReadConflict = () => leselangError('leselang_world_changed', 'Saved World changed; reload and run again.', 409);
const pin = ['worldId', 'revision', 'objectId', 'sourceRevision'];
const dimension = value => Number.isFinite(value) && value >= 1 && value <= 2048;

function validValue(field, value) {
  switch (field) {
    case 'position': return Array.isArray(value) && value.length === 2 && value.every(n => Number.isFinite(n) && Math.abs(n) <= 100000);
    case 'size': return Array.isArray(value) && value.length === 2 && value.every(dimension);
    case 'size/0': case 'size/1': return dimension(value);
    case 'speed': return Number.isFinite(value) && value >= 0 && value <= 2000;
    case 'color': return typeof value === 'string' && /^#[a-f0-9]{6}(?:[a-f0-9]{2})?$/i.test(value);
    case 'controls': return value === 'arrows' || value === 'none';
    case 'imageResourceId': return value === null || uuid(value);
    default: return false;
  }
}

function checkProjection({ field, value, location }, projection) {
  const mapping = projection?.template?.snapshot?.runtime, config = projection?.configuration;
  if (!mapping || !config || field === 'position') throw invalid();
  if (field === 'size') {
    if (location.propertyPath !== '/configuration' || value[0] !== config[mapping.width]
      || value[1] !== config[mapping.height]) throw invalid();
    return;
  }
  const id = mapping[SCENE_ACTOR_MAPPING[field]];
  if (!id || location.propertyPath !== '/configuration/' + id
    || config[id] !== (value === null ? '' : value)) throw invalid();
}

export function captureSceneFieldReceipt(raw, view, scene, request) {
  const data = captureSavedQueryData(raw, invalid);
  const listing = request.command === 'scene.instances';
  const preview = request.command === 'scene.actor_field_preview';
  if (preview ? !validSceneFieldPreview(data, request)
    : !exact(data, [...pin, ...(listing ? ['instanceIds'] : ['instanceId', 'definitionId', 'field', 'value', 'origin', 'location'])])) throw invalid();
  if (data.worldId !== view.worldId || data.revision !== view.revision || data.objectId !== scene.id
    || data.sourceRevision !== scene.documentRefs[0].sourceRevision) throw sceneReadConflict();
  if (listing) {
    const ids = data.instanceIds;
    if (!Array.isArray(ids) || !ids.length || ids.length > 128 || !ids.every(uuid) || new Set(ids).size !== ids.length) throw invalid();
    return data;
  }
  const { instanceId, definitionId, field, value, origin, location } = data;
  if (instanceId !== request.instanceId || field !== request.field || (!preview && !validValue(field, value))
    || !uuid(definitionId) || definitionId === scene.id
    || !Array.isArray(view.relations) || !view.relations.some(row => row.sourceObjectId === scene.id && row.targetObjectId === definitionId)) throw invalid();
  if (field === 'imageResourceId' && value !== null && (
    !view.resources?.some(row => row.id === value && row.descriptor?.kind === 'image')
    || !view.resourceBindings?.some(row => row.resourceId === value && [scene.id, definitionId].includes(row.objectId)))) throw invalid();
  const definition = view.objects.find(row => row.id === definitionId);
  if (preview) {
    if (!definition) throw invalid();
    const projection = definition.provenance?.authoredProjection;
    const key = projection?.template?.snapshot?.runtime?.[field];
    for (const part of [data.before, data.after]) {
      if (part.origin !== 'scene' && (!key || !validValue(field, projection.configuration?.[key]))) throw invalid();
      if (part.origin === 'projection' && part.value !== projection.configuration[key]) throw invalid();
    }
    return data;
  }
  const range = location?.sourceRange;
  if (!definition || !exact(location, ['objectId', 'sourcePath', 'sourceRevision', 'propertyPath', 'sourceRange'])
    || typeof location.propertyPath !== 'string' || typeof location.sourcePath !== 'string' || !location.sourcePath
    || typeof location.sourceRevision !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(location.sourceRevision)
    || !exact(range, ['start', 'end', 'encoding', 'propertyPath', 'exact']) || range.encoding !== 'utf-16'
    || !Number.isSafeInteger(range.start) || range.start < 0 || !Number.isSafeInteger(range.end)
    || range.end <= range.start || range.end > JSON_SOURCE_LIMITS.characters) throw invalid();
  const projected = origin === 'projection', owner = projected ? definition : scene;
  const ref = owner.documentRefs?.[0];
  if (!ref || location.objectId !== owner.id || location.sourcePath !== ref.sourcePath
    || location.sourceRevision !== ref.sourceRevision) throw sceneReadConflict();
  const projection = definition.provenance?.authoredProjection;
  if (projected) checkProjection(data, projection);
  else {
    const runtime = projection?.template?.snapshot?.runtime;
    const actor = /^\/actors\/(?:0|[1-9]\d?|1[01]\d|12[0-7])\//.exec(location.propertyPath)?.[0];
    if (!actor || location.propertyPath !== actor + field
      || !['scene', 'override', 'cleared', 'unset'].includes(origin)
      || (origin === 'override' || origin === 'cleared') && (!runtime || field === 'position')
      || origin === 'override' && field === 'imageResourceId' && !runtime.image
      || (origin === 'cleared' || origin === 'unset') !== (value === null)) throw invalid();
  }
  const approximate = origin === 'unset' || projected && field === 'size';
  const anchor = origin === 'unset' ? location.propertyPath.slice(0, location.propertyPath.lastIndexOf('/')) : location.propertyPath;
  if (range.exact !== !approximate || range.propertyPath !== anchor) throw invalid();
  return data;
}
