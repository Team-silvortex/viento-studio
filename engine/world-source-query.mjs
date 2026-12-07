// Saved source observation only. Files, snapshots, fences and cancellation are
// owned by the host; the Rust core returns ranges without author publication.
import { queryWorldProjection } from './world-query.mjs';
import { locateJsonSourceBatch } from './json-source-query.mjs';
import { createError } from './service-error.mjs';

export function queryWorldSourceLocation(observed, query) {
  const { worldId, revision, object } = queryWorldProjection(observed.projection, {
    command: 'object.inspect', objectId: query.objectId,
    ...(query.expectedRevision === undefined ? {} : { expectedRevision: query.expectedRevision }),
  });
  const ref = object.documentRefs[0];
  const source = observed.source?.documents.find(item => item.sourcePath === ref?.sourcePath);
  if (!source || typeof source.content !== 'string' || !ref.sourcePath.toLowerCase().endsWith('.json')
    || !/^sha256:[a-f0-9]{64}$/.test(ref.sourceRevision || '') || source.sourceRevision !== ref.sourceRevision
    || source.record?.id && source.record.id !== object.id) {
    throw createError(422, 'Saved JSON source is unavailable for this object.', {}, 'world_source_location_unavailable');
  }
  let location;
  try { [location] = locateJsonSourceBatch(source.content, [{ propertyPath: query.propertyPath, nearest: true }]); }
  catch (error) {
    const code = error.errorCode;
    if (['studio_core_unavailable', 'json_source_query_content_limit', 'json_source_query_invalid'].includes(code)) {
      throw createError(code === 'studio_core_unavailable' ? 503 : code === 'json_source_query_content_limit' ? 413 : 422,
        'Cannot locate this saved JSON source.', {}, code);
    }
    throw error;
  }
  return { worldId, revision, objectId: object.id, objectRevision: object.revision,
    sourcePath: ref.sourcePath, sourceRevision: ref.sourceRevision, propertyPath: query.propertyPath, location };
}
