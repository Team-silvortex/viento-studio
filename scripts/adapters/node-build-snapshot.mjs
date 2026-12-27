// Frozen generators import file helpers from this path. Keep the exports
// stable and load workspace planning and the native core only for capture.
import { isSavedTargetIdentity, savedTargetIdentity } from '../../engine/saved-target.mjs';
import { snapshotSceneDraftRequest } from '../../engine/scene-draft-request.mjs';
import { buildSelectionConflict } from './node-build-selection.mjs';
import { buildError } from './node-build-files.mjs';

export { assertBuildSelection, matchesBuildSelection, buildSelectionConflict } from './node-build-selection.mjs';
export { buildError, buildHash, readBuildFile } from './node-build-files.mjs';

async function captureScene(root, sceneRef, request) {
  const { captureSceneInputs } = await import('./node-build-capture.mjs');
  return captureSceneInputs(root, sceneRef, request);
}

export async function captureBuildSnapshot(root, sceneRef, { signal, selection } = {}) {
  // Build requests always capture saved bytes, even if callers supply unknown
  // options. Draft previews cannot become executable build snapshots.
  if (selection === undefined) return captureScene(root, sceneRef, { signal });
  if (!isSavedTargetIdentity(selection) || sceneRef !== selection.objectId) {
    throw buildError('build_request_invalid', 'Select the saved build target by ID.', { statusCode: 400 });
  }
  try {
    return await captureScene(root, sceneRef, { signal, selection: savedTargetIdentity(selection) });
  } catch (error) {
    if (['world_read_conflict', 'build_input_changed'].includes(error.errorCode)) throw buildSelectionConflict();
    throw error;
  }
}

export async function captureScenePreviewSnapshot(root, sceneRef, { signal } = {}) {
  return captureScene(root, sceneRef, { signal, compositionPreview: true });
}

export async function captureSceneDraftPreview(root, sceneRef, request, { signal } = {}) {
  const draft = snapshotSceneDraftRequest(sceneRef, request);
  return captureScene(root, sceneRef, { signal, draft, compositionPreview: true });
}
