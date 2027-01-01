// Bind the entire directory to the saved World before a view displays it
// or a read-only worker selects a page. An occurrence belongs to one scene.
import { validateProjectionConfiguration, validateProjectionTemplate } from './object-projection-template.mjs';
import { utf8TextIssue } from './plain-data.mjs';
import { projectRuntimeExact as exact, projectRuntimeUuid as uuid } from './project-runtime-contracts.mjs';
import { captureSavedQueryData } from './saved-query-data.mjs';
import { isSavedTargetIdentity, savedTargetIdentity } from './saved-target.mjs';
import { createError } from './service-error.mjs';

const invalid = () => createError(422, 'Invalid saved projection usage directory.', {}, 'scene_field_unavailable');
const conflict = () => createError(409, 'The saved projection or scene changed.', {}, 'world_read_conflict');

function verifySource(object, revision) {
  const ref = object?.documentRefs?.[0];
  if (object?.provenance?.identity !== 'registered' || typeof ref?.sourcePath !== 'string'
    || !ref.sourcePath.toLowerCase().endsWith('.json') || typeof revision !== 'string'
    || !/^sha256:[a-f0-9]{64}$/.test(revision)) throw invalid();
  if (ref.sourceRevision !== revision) throw conflict();
}

function projectionMapping(object) {
  const projection = object.provenance.authoredProjection, snapshot = projection?.template?.snapshot;
  if (!snapshot?.runtime) throw invalid();
  try {
    validateProjectionTemplate(snapshot);
    validateProjectionConfiguration(snapshot, projection.configuration);
  } catch { throw invalid(); }
  return snapshot.runtime;
}

// Configuration IDs survive translation and source reordering. A property
// ordinal only addresses the original document revision, never its successor.
export function projectionPropertyPaths(object) {
  const ref = object?.documentRefs?.[0];
  if (!uuid(object?.id) || !object.properties || !Array.isArray(object.propertyBindings)) return {};
  let mapping;
  try {
    verifySource(object, ref?.sourceRevision);
    mapping = projectionMapping(object);
  } catch { return {}; }
  const paths = {}, properties = Object.entries(object.properties);
  for (const id of new Set([mapping.width, mapping.height, mapping.color, mapping.speed, mapping.controls])) {
    const matches = properties.filter(([, value]) => value?.configurationId === id);
    if (matches.length !== 1) continue;
    const [key, field] = matches[0], path = '/properties/' + key;
    const expected = object.provenance.authoredProjection.configuration[id];
    if (!/^field-[0-9]{1,4}$/.test(key) || utf8TextIssue(field.value, 4096, { nonempty: true })
      || field.kind !== typeof expected || (field.kind === 'number' ? Number(field.value) : field.value) !== expected) continue;
    const bindings = object.propertyBindings.filter(row => row?.propertyPath === path);
    if (bindings.length !== 1) continue;
    const [binding] = bindings, range = binding.authorityRef?.range;
    if (binding.authorityKind === 'document' && binding.sourceRevision === ref.sourceRevision
      && binding.authorityRef?.sourcePath === ref.sourcePath && range?.unit === 'utf16'
      && Number.isSafeInteger(range.start) && range.start >= 0 && Number.isSafeInteger(range.end) && range.end > range.start) {
      paths[id] = path;
    }
  }
  return paths;
}

export function captureProjectionUsesReceipt(raw, view, projectionId) {
  const data = captureSavedQueryData(raw, invalid);
  if (!exact(data, ['worldId', 'revision', 'objectId', 'sourceRevision', 'instances', 'unresolved', 'limited'])
    || !isSavedTargetIdentity(savedTargetIdentity(data)) || !uuid(projectionId)
    || !Array.isArray(data.instances) || data.instances.length > 512 || typeof data.limited !== 'boolean'
    || !Number.isSafeInteger(data.unresolved) || data.unresolved < 0 || data.unresolved > 1024
    || !Array.isArray(view?.objects) || !Array.isArray(view.relations)) throw invalid();
  if (data.worldId !== view.worldId || data.revision !== view.revision || data.objectId !== projectionId) throw conflict();
  const objects = new Map(view.objects.map(row => [row.id, row]));
  const target = objects.get(projectionId);
  verifySource(target, data.sourceRevision);
  const { kind, ...mapping } = projectionMapping(target);
  const keys = new Set(Object.values(mapping));
  const related = new Set(view.relations.filter(row => row.targetObjectId === projectionId).map(row => row.sourceObjectId));
  const scenes = new Map();
  for (const row of data.instances) {
    if (!exact(row, ['sceneId', 'sceneRevision', 'actorIndex', 'instanceId', 'keys']) || !uuid(row.sceneId) || !uuid(row.instanceId)
      || !Number.isSafeInteger(row.actorIndex) || row.actorIndex < 0 || row.actorIndex >= 128
      || row.sceneId === projectionId || !related.has(row.sceneId) || !Array.isArray(row.keys)
      || row.keys.some((key, i) => !keys.has(key) || i > 0 && key <= row.keys[i - 1])) throw invalid();
    const scene = objects.get(row.sceneId);
    verifySource(scene, row.sceneRevision);
    if (scene.provenance.authoredProjection) throw invalid();
    const state = scenes.get(row.sceneId) || { last: -1, ids: new Set() };
    if (row.actorIndex <= state.last || state.ids.has(row.instanceId)) throw invalid();
    state.last = row.actorIndex;
    state.ids.add(row.instanceId);
    scenes.set(row.sceneId, state);
  }
  return data;
}
