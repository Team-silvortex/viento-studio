// The local router supplies the session and trace. Control scopes and
// proposal lifecycle remain owned by the Lese service.
import { LESELANG_PREVIEW_TRANSFER_SCOPE, LESELANG_PREVIEW_RECOVERY_SCOPE } from '../../engine/leselang-progress-control.mjs';
import { LESELANG_API_PATHS, LESELANG_TASK_SCOPE, isLeselangProposalScope, isLeselangWorldReadScope } from '../../engine/leselang-control.mjs';
import { API_METHODS } from './doc-api-contract.mjs';
import { readRequestJsonBody } from './http-json.mjs';
import { sendApiResponse } from './http-response.mjs';

async function handleLeselang({ response, request, requestUrl, service, requestId, mapServiceErrorToHttp }, action) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  const disconnected = () => { if (!response.writableEnded) abort(); };
  request.once('aborted', abort); response.once('close', disconnected);
  try {
    const query = requestUrl.searchParams;
    let catalogOptions;
    if (requestUrl.search) {
      const scope = query.get('scope');
      const keys = [LESELANG_TASK_SCOPE, LESELANG_PREVIEW_TRANSFER_SCOPE, LESELANG_PREVIEW_RECOVERY_SCOPE].includes(scope) || isLeselangProposalScope(scope) || isLeselangWorldReadScope(scope) ? ['scope']
        : scope === 'game-progress' ? ['scope', 'gameId', 'assemblyId', 'slotId', 'contentVersion'] : [];
      if (action !== 'catalog' || !keys.length || [...query.keys()].length !== keys.length
        || keys.some(key => query.getAll(key).length !== 1 || !query.get(key))) {
        throw Object.assign(new Error('Invalid Leselang catalog scope.'), { statusCode: 400, errorCode: 'leselang_request_invalid' });
      }
      catalogOptions = { scope };
      if (catalogOptions.scope === 'game-progress') {
        const version = query.get('contentVersion');
        if (!/^[1-9][0-9]{0,9}$/.test(version) || Number(version) > 1000000000) {
          throw Object.assign(new Error('Invalid Leselang progress content version.'), { statusCode: 400, errorCode: 'leselang_request_invalid' });
        }
        catalogOptions.identity = { gameId: query.get('gameId'), assemblyId: query.get('assemblyId'),
          slotId: query.get('slotId'), contentVersion: Number(version) };
      }
    }
    response.setHeader('Cache-Control', 'no-store');
    const data = action === 'catalog'
      ? await service.leselangControl.catalog(catalogOptions, { signal: controller.signal })
      : await service.leselangControl[action](await readRequestJsonBody(request, { strictUtf8: true, signal: controller.signal }), { signal: controller.signal });
    if (!response.destroyed) sendApiResponse(response, data, requestId);
    return 200;
  } catch (error) {
    if (response.destroyed) return 499;
    if (error instanceof SyntaxError) return mapServiceErrorToHttp(Object.assign(error, { statusCode: 400, errorCode: 'leselang_request_invalid' }), response, requestId);
    return mapServiceErrorToHttp(error, response, requestId);
  } finally { request.off('aborted', abort); response.off('close', disconnected); }
}

export const leselangRoutes = {
  [LESELANG_API_PATHS.catalog]: { [API_METHODS.GET]: context => handleLeselang(context, 'catalog') },
  [LESELANG_API_PATHS.run]: { [API_METHODS.POST]: context => handleLeselang(context, 'run') },
  [LESELANG_API_PATHS.apply]: { [API_METHODS.POST]: context => handleLeselang(context, 'apply') },
};
