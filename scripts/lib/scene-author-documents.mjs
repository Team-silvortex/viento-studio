import { validSceneAuthorDocumentRequest } from '../../engine/scene-author-document-contract.mjs';
import { createError } from '../../engine/service-error.mjs';
import { createSceneCamera2DDocumentService } from './scene-camera2d-documents.mjs';
import { createSceneHUD2DDocumentService } from './scene-hud2d-documents.mjs';

const services = new Set();
export async function stopSceneAuthorDocumentServices() {
  await Promise.all([...services].map(service => service.close()));
}

// Both the editor and the legacy Build route use the same revision-checked
// document writers. No execution adapter, build job or tool is needed here.
export function createSceneAuthorDocumentService(root, { onWrite, beforePublish,
  invalidRequest = () => createError(400, 'Invalid scene document request.', {}, 'scene_author_document_request_invalid') } = {}) {
  const camera = createSceneCamera2DDocumentService(root, { onWrite, beforePublish });
  const hud = createSceneHUD2DDocumentService(root, { onWrite, beforePublish });
  const operations = {
    'camera2d-inspect': input => camera.inspect(input.sceneId),
    'camera2d-save': input => camera.save(input),
    'hud2d-inspect': input => hud.inspect(input.sceneId),
    'hud2d-save': input => hud.save(input),
  };
  const pending = new Set();
  let closing;
  const service = Object.freeze({
    async command(payload) {
      if (closing) throw createError(503, 'Scene document service is closing.', {}, 'scene_author_document_closed');
      if (!validSceneAuthorDocumentRequest(payload)) throw invalidRequest();
      const work = operations[payload.action](payload);
      pending.add(work);
      try { return await work; } finally { pending.delete(work); }
    },
    close() {
      closing ??= Promise.allSettled([...pending]).finally(() => services.delete(service));
      return closing;
    },
  });
  services.add(service);
  return service;
}
