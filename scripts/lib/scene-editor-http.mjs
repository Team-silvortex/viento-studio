// Preview resources and scene authoring documents. Leases and writes stay
// with their services. The router admits the request before dispatch.
import { SCENE_PREVIEW_API_PATH } from '../../engine/scene-preview-contract.mjs';
import { SCENE_AUTHOR_DOCUMENT_API_PATH } from '../../engine/scene-author-document-contract.mjs';
import { API_METHODS } from './doc-api-contract.mjs';
import { readRequestJsonBody } from './http-json.mjs';
import { sendApiResponse, sendApiError } from './http-response.mjs';

export const sceneEditorRoutes = {
  [SCENE_PREVIEW_API_PATH]: {
    [API_METHODS.POST]: async ({ request, response, requestUrl, service, requestId, mapServiceErrorToHttp }) => {
      const controller = new AbortController();
      const disconnected = () => { if (!response.writableFinished) controller.abort(); };
      response.once('close', disconnected);
      try {
        if (requestUrl.search) throw Object.assign(new Error('Invalid preview query'), { statusCode: 400, errorCode: 'scene_preview_request_invalid' });
        response.setHeader('Cache-Control', 'no-store');
        sendApiResponse(response, await service.scenePreview.create(await readRequestJsonBody(request), { signal: controller.signal }), requestId); return 200;
      } catch (error) {
        if (response.destroyed || response.writableEnded) return 499;
        if (error instanceof SyntaxError) { sendApiError(response, 400, 'Invalid scene preview JSON', { errorCode: 'scene_preview_request_invalid' }, requestId); return 400; }
        return mapServiceErrorToHttp(error, response, requestId);
      } finally { response.removeListener('close', disconnected); }
    },
    [API_METHODS.GET]: async ({ response, requestUrl, service, requestId, mapServiceErrorToHttp }) => {
      try {
        const query = requestUrl.searchParams;
        if ([...query.keys()].length !== 2 || query.getAll('previewId').length !== 1 || query.getAll('resourceId').length !== 1) {
          throw Object.assign(new Error('Invalid preview query'), { statusCode: 400, errorCode: 'scene_preview_request_invalid' });
        }
        const resource = service.scenePreview.resource(query.get('previewId'), query.get('resourceId'));
        response.setHeader('Cache-Control', 'no-store');
        response.setHeader('Content-Type', resource.contentType);
        response.setHeader('Content-Length', String(resource.bytes.length));
        response.setHeader('X-Content-Type-Options', 'nosniff');
        response.setHeader('Content-Security-Policy', "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:; frame-ancestors 'none'");
        response.statusCode = 200; response.end(resource.bytes); return 200;
      } catch (error) { return mapServiceErrorToHttp(error, response, requestId); }
    },
    DELETE: async ({ response, requestUrl, service, requestId, mapServiceErrorToHttp }) => {
      try {
        const query = requestUrl.searchParams;
        if ([...query.keys()].length !== 1 || query.getAll('previewId').length !== 1) {
          throw Object.assign(new Error('Invalid preview query'), { statusCode: 400, errorCode: 'scene_preview_request_invalid' });
        }
        response.setHeader('Cache-Control', 'no-store');
        sendApiResponse(response, service.scenePreview.release(query.get('previewId')), requestId); return 200;
      } catch (error) { return mapServiceErrorToHttp(error, response, requestId); }
    },
  },
  [SCENE_AUTHOR_DOCUMENT_API_PATH]: {
    [API_METHODS.POST]: async ({ request, response, requestUrl, service, requestId, mapServiceErrorToHttp }) => {
      try {
        response.setHeader('Cache-Control', 'no-store');
        if (requestUrl.search) throw Object.assign(new Error('Invalid scene document query.'), {
          statusCode: 400, errorCode: 'scene_author_document_request_invalid' });
        sendApiResponse(response, await service.sceneAuthorDocuments.command(await readRequestJsonBody(request)), requestId);
        return 200;
      } catch (error) {
        if (error instanceof SyntaxError) {
          sendApiError(response, 400, 'Invalid scene document JSON.', { errorCode: 'scene_author_document_request_invalid' });
          return 400;
        }
        return mapServiceErrorToHttp(error, response, requestId);
      }
    },
  },
};
