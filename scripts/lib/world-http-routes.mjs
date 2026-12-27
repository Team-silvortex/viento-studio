// World queries, commands and recovery observations. Keep local action
// availability and command diagnostics at this transport boundary.
import { WORLD_API_PATH } from '../../engine/world-query.mjs';
import { WORLD_COMMAND_API_PATH } from '../../engine/world-command-contract.mjs';
import { isLocalEditorRequest } from './local-editor-request.mjs';
import { API_METHODS } from './doc-api-contract.mjs';
import { readRequestJsonBody } from './http-json.mjs';
import { sendApiResponse, sendApiError } from './http-response.mjs';

export const worldRoutes = {
  '/api/world/transaction': {
    [API_METHODS.GET]: async ({ response, service, requestId, mapServiceErrorToHttp }) => {
      try { sendApiResponse(response, await service.transactionStatus(), requestId); return 200; }
      catch (error) { return mapServiceErrorToHttp(error, response, requestId); }
    },
  },
  [WORLD_COMMAND_API_PATH]: {
    [API_METHODS.POST]: async ({ request, response, service, requestId, mapServiceErrorToHttp }) => {
      try {
        const payload = await readRequestJsonBody(request);
        if (payload?.command === 'animation.create' && ((request.headers.origin && request.headers.origin !== `http://${request.headers.host}`) || request.headers['sec-fetch-site'] === 'cross-site'))
          throw Object.assign(new Error('Invalid animation creation request origin.'), { statusCode: 403, errorCode: 'scene_animation_creation_forbidden' });
        if (payload?.command === 'physics2d.create' && ((request.headers.origin && request.headers.origin !== `http://${request.headers.host}`) || request.headers['sec-fetch-site'] === 'cross-site'))
          throw Object.assign(new Error('Invalid physics creation request origin.'), { statusCode: 403, errorCode: 'scene_physics2d_creation_forbidden' });
        if (payload?.command === 'camera2d.create' && ((request.headers.origin && request.headers.origin !== `http://${request.headers.host}`) || request.headers['sec-fetch-site'] === 'cross-site'))
          throw Object.assign(new Error('Invalid camera creation request origin.'), { statusCode: 403, errorCode: 'scene_camera2d_creation_forbidden' });
        if (payload?.command === 'hud2d.create' && ((request.headers.origin && request.headers.origin !== `http://${request.headers.host}`) || request.headers['sec-fetch-site'] === 'cross-site'))
          throw Object.assign(new Error('Invalid HUD creation request origin.'), { statusCode: 403, errorCode: 'scene_hud2d_creation_forbidden' });
        sendApiResponse(response, await service.executeWorldCommand(payload), requestId);
        return 200;
      } catch (error) {
        if (error instanceof SyntaxError) {
          sendApiError(response, 400, 'Invalid command JSON', { errorCode: 'world_command_invalid' }, requestId);
          return 400;
        }
        return mapServiceErrorToHttp(error, response, requestId);
      }
    },
  },
  [WORLD_API_PATH]: {
    [API_METHODS.GET]: async ({ request, response, requestUrl, service, requestId, mapServiceErrorToHttp }) => {
      try {
        const query = Object.fromEntries(requestUrl.searchParams);
        if (Object.keys(query).length !== [...requestUrl.searchParams].length) {
          sendApiError(response, 400, 'Duplicate world query parameter', { errorCode: 'world_query_invalid' }, requestId);
          return 400;
        }
        const access = query.command === 'object.actions' ? { local: isLocalEditorRequest(request) } : undefined;
        sendApiResponse(response, await service.queryWorld(query, access), requestId);
        return 200;
      } catch (error) { return mapServiceErrorToHttp(error, response, requestId); }
    },
  },
};
