// Existing camera and HUD documents share one editor port. First creation
// remains a separate reviewed World command with its own transaction.
export const SCENE_AUTHOR_DOCUMENT_API_PATH = '/api/scene-author-document';

const inspect = Object.freeze(['action', 'sceneId']);
const save = Object.freeze([...inspect, 'sceneVersion', 'content', 'documentId', 'expectedVersion']);
const fields = Object.freeze({
  'camera2d-inspect': inspect, 'camera2d-save': save,
  'hud2d-inspect': inspect, 'hud2d-save': save,
});

export const isSceneAuthorDocumentAction = action => typeof action === 'string' && Object.hasOwn(fields, action);
export function validSceneAuthorDocumentRequest(payload) {
  return !!payload && typeof payload === 'object' && !Array.isArray(payload) && isSceneAuthorDocumentAction(payload.action)
    && Object.keys(payload).every(key => fields[payload.action].includes(key));
}
