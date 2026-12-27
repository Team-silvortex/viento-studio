// A draft is a read-only overlay of one registered scene's exact UTF-8 source.
// Registration records remain untouched; projection is derived again so source
// diagnostics, field locations and world revisions never describe older text.
import { createWorldProjection } from './world-projection.mjs';
import { createError } from './service-error.mjs';
import { invalidSceneDraft, isDraftRevision, snapshotSceneDraftRequest } from './scene-draft-request.mjs';

export { validateSceneDraftRequest } from './scene-draft-request.mjs';

export async function overlaySceneDraftPreview(observed, sceneId, request, { digest }) {
  const draft = snapshotSceneDraftRequest(sceneId, request);
  const document = observed?.source?.documents?.find(item => item.record?.id === sceneId);
  if (!document || !observed.projection?.objects?.some(item => item.id === sceneId)
    || typeof document.content !== 'string' || document.sourcePath !== draft.sourcePath
    || !document.sourcePath.toLowerCase().endsWith('.json')) throw invalidSceneDraft();
  if (document.sourceRevision !== draft.baseSourceRevision) throw createError(409,
    'The saved scene changed; reload it before previewing this draft.', {}, 'scene_preview_draft_conflict');
  const sourceRevision = `sha256:${await digest(draft.content)}`;
  if (!isDraftRevision(sourceRevision) || `sha256:${await digest(document.content)}` !== document.sourceRevision) {
    throw new TypeError('Draft preview requires an exact SHA-256 source observation.');
  }
  const source = structuredClone(observed.source);
  const overlay = source.documents.find(item => item.record?.id === sceneId);
  overlay.content = draft.content; overlay.sourceRevision = sourceRevision;
  const projection = await createWorldProjection(source, { digest });
  return { source, projection, draft: { baseSourceRevision: draft.baseSourceRevision, sourceRevision } };
}
