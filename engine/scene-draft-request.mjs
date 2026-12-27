// Validate a draft before loading a workspace or setting up projection.
import { createError } from './service-error.mjs';
import { MAX_SCENE_DRAFT_BYTES } from './scene-preview-contract.mjs';

const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
export const isDraftRevision = value => typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value);
export const invalidSceneDraft = () => createError(400, 'Provide a bounded draft of the selected registered scene.', {}, 'scene_preview_request_invalid');
const exactKeys = (value, keys) => plain(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));

// Capture the three scalar fields before yielding to another request, a
// deferred module load or an asynchronous digest. The editor owns its copy.
export function snapshotSceneDraftRequest(sceneId, draft) {
  if (!uuid(sceneId) || !exactKeys(draft, ['sourcePath', 'baseSourceRevision', 'content'])) throw invalidSceneDraft();
  const { sourcePath, baseSourceRevision, content } = draft;
  if (typeof sourcePath !== 'string' || !sourcePath.length || sourcePath.length > 4096
    || !isDraftRevision(baseSourceRevision) || typeof content !== 'string' || content.length > MAX_SCENE_DRAFT_BYTES) throw invalidSceneDraft();
  // UTF-8 would silently replace lone surrogate code units and lose identity.
  for (const character of content) {
    const code = character.codePointAt(0);
    if (code >= 0xd800 && code <= 0xdfff) throw invalidSceneDraft();
  }
  if (new TextEncoder().encode(content).length > MAX_SCENE_DRAFT_BYTES) throw invalidSceneDraft();
  return Object.freeze({ sourcePath, baseSourceRevision, content });
}

export function validateSceneDraftRequest(sceneId, draft) {
  snapshotSceneDraftRequest(sceneId, draft);
}
