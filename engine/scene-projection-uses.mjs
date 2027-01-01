// Saved, registered ordinary Scene2D documents only. An occurrence can use
// a projection as its identity while inheriting none of its runtime values.
import { canonicalJson } from './canonical-json.mjs';
import { validateObjectProjection, validateProjectionDependencies } from './object-projection.mjs';
import { SCENE_ACTOR_MAPPING, sceneActorIdentity } from './scene-identity.mjs';
import { resolveProjectionScenes } from './scene-model.mjs';
import { createError } from './service-error.mjs';

const MAX_DOCUMENTS = 1024, MAX_BYTES = 8 * 1024 * 1024, MAX_INSTANCES = 512;
const encoder = new TextEncoder();
const fields = ['size/0', 'size/1', 'color', 'speed', 'controls', 'imageResourceId'];
const unavailable = () => createError(422, 'Choose a valid registered Scene2D actor projection.', {}, 'scene_field_unavailable');
const conflict = () => createError(409, 'The saved sources changed. Refresh the World and try again.', {}, 'world_read_conflict');

async function* candidates(documents, target, digest, result) {
  let count = 0, remaining = MAX_BYTES;
  for (const document of documents) {
    if (document === target || !document.record || !/\.json$/i.test(document.sourcePath)) continue;
    if (++count > MAX_DOCUMENTS) { result.limited = true; return; }
    const { content, sourceRevision } = document;
    if (typeof content !== 'string') { result.unresolved++; continue; }
    const bytes = content.length > remaining ? content.length : encoder.encode(content).length;
    if (bytes > remaining) { result.limited = true; return; }
    remaining -= bytes;
    // Check before filtering on content: a stale snapshot might otherwise
    // remove the last reference and falsely report a complete, empty list.
    if (sourceRevision && 'sha256:' + await digest(content) !== sourceRevision) throw conflict();
    yield document;
  }
}

function occurrences(model, saved, mapping) {
  const rows = [], { objectId, sourceRevision } = saved.selection;
  for (const [actorIndex, actor] of model.sourceLocations.actors.entries()) {
    if (actor.objectId !== objectId) continue;
    const keys = new Set();
    for (const field of fields) {
      const origin = actor.fieldOrigins?.[field];
      if (!origin) return null;
      if (origin !== 'projection') continue;
      const key = mapping[SCENE_ACTOR_MAPPING[field]], location = actor.fields[field];
      if (!key || location.objectId !== objectId || location.sourceRevision !== sourceRevision
        || location.sourcePath !== saved.document.sourcePath || !location.sourceRange?.exact
        || location.propertyPath !== '/configuration/' + key) return null;
      keys.add(key);
    }
    rows.push({ sceneId: model.scene.objectId, sceneRevision: model.scene.sourceRevision,
      actorIndex, instanceId: sceneActorIdentity(actor), keys: [...keys].sort() });
  }
  return rows;
}

export async function queryProjectionUses(observed, object, saved, digest) {
  const { document: target, selection } = saved, { source, projection } = observed;
  const authored = object.provenance.authoredProjection, mapping = authored?.template?.snapshot?.runtime;
  if (mapping?.kind !== 'scene2d-actor' || typeof digest !== 'function' || !/\.json$/i.test(target.sourcePath)
    || projection.diagnostics.some(row => row.severity === 'error' && row.objectId === object.id)) throw unavailable();
  if ('sha256:' + await digest(target.content) !== selection.sourceRevision) throw conflict();
  const checked = await validateObjectProjection(target.content, target.record, { digest });
  if (!checked.ok || !checked.value?.template.snapshot.runtime
    || validateProjectionDependencies(checked.value, target.record, source).length) throw unavailable();
  const { sourceObjectId, template, configuration } = checked.value;
  if (canonicalJson({ sourceObjectId, template, configuration }) !== canonicalJson(authored)) throw conflict();

  const result = { ...selection, instances: [], unresolved: 0, limited: false };
  const documents = candidates(source.documents, target, digest, result);
  for await (const { document, model } of resolveProjectionScenes(observed, documents, object.id)) {
    if (!model || !document.sourceRevision) { result.unresolved++; continue; }
    const scene = projection.objects.find(row => row.id === model.scene.objectId);
    const ref = scene?.documentRefs?.[0];
    if (scene?.provenance?.identity !== 'registered' || !ref) { result.unresolved++; continue; }
    if (ref.sourcePath !== document.sourcePath || ref.sourceRevision !== document.sourceRevision) throw conflict();
    const rows = occurrences(model, saved, mapping);
    if (!rows) { result.unresolved++; continue; }
    const remaining = MAX_INSTANCES - result.instances.length;
    result.instances.push(...rows.slice(0, remaining));
    if (rows.length > remaining) { result.limited = true; break; }
  }
  return result;
}
