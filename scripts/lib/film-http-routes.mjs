// HTTP adaptation only. Session, access, audit and method policies remain
// with the document router. No workspace, editor model or encoder imports.
import { FILM_DELIVERY_PATH, FILM_RENDER_PATH, FILM_EPISODE_PATH } from '../../engine/film-contract.mjs';
import { API_METHODS } from './doc-api-contract.mjs';
import { readRequestJsonBody } from './http-json.mjs';
import { sendApiResponse, sendApiError } from './http-response.mjs';
import { sendFile } from './http-files.mjs';
import { isLocalEditorRequest } from './local-editor-request.mjs';

async function sendAttachment(response, request, { file, signal }, name, contentType) {
  const stop = () => response.destroy();
  signal.addEventListener('abort', stop, { once: true });
  try {
    signal.throwIfAborted();
    response.setHeader('Content-Disposition', `attachment; filename="${name}"`);
    await sendFile(file, response, request, { contentType });
  } finally { signal.removeEventListener('abort', stop); }
}

async function handleOutput(context, kind, work) {
  const { response, requestId, mapServiceErrorToHttp } = context;
  response.setHeader('Cache-Control', 'no-store');
  try {
    await work(context);
    return response.destroyed && !response.writableFinished ? 499 : response.statusCode;
  } catch (error) {
    if (response.destroyed) return 499;
    if (response.headersSent) { response.destroy(); return 500; }
    response.removeHeader?.('Content-Disposition');
    if (kind === 'delivery') response.removeHeader?.('X-Viento-SHA256');
    if (error instanceof SyntaxError) {
      sendApiError(response, 400, `Invalid film ${kind} request.`, { errorCode: 'film_' + kind + '_invalid' }, requestId);
      return 400;
    }
    return mapServiceErrorToHttp(error, response, requestId);
  }
}

async function episode({ request, response, requestUrl, requestId, service, mapServiceErrorToHttp }) {
  const controller = new AbortController(), abort = () => controller.abort();
  response.once('close', abort);
  try {
    if (!service.filmEpisode || !isLocalEditorRequest(request)) throw Object.assign(
      new Error('Film requires a local editor session.'), { statusCode: 403, errorCode: 'film_episode_unavailable' });
    if (requestUrl.search) throw Object.assign(new Error('Invalid film query.'), { statusCode: 400, errorCode: 'film_episode_invalid' });
    const data = await service.filmEpisode(await readRequestJsonBody(request), { signal: controller.signal });
    response.setHeader('Cache-Control', 'no-store');
    sendApiResponse(response, data, requestId);
    return 200;
  } catch (error) { return mapServiceErrorToHttp(error, response, requestId); }
  finally { response.off('close', abort); }
}

async function delivery({ request, response, requestUrl, service }) {
  const controller = new AbortController();
  const cancel = () => { if (!response.writableEnded) controller.abort(); };
  response.once('close', cancel);
  try {
    if (requestUrl.search || request.headers.range) throw new SyntaxError();
    const input = await readRequestJsonBody(request, { strictUtf8: true, signal: controller.signal });
    await service.filmDelivery.download(input, attachment => {
      response.setHeader('X-Viento-SHA256', attachment.sha256);
      return sendAttachment(response, null, attachment, 'viento-film-delivery.zip', 'application/zip');
    }, { signal: controller.signal });
  } finally { response.off('close', cancel); }
}

async function render({ request, response, requestUrl, requestId, service }) {
  if (request.method === API_METHODS.GET) {
    const query = requestUrl.searchParams;
    if ([...query.keys()].length !== 1 || !query.has('id')) throw new SyntaxError();
    await service.filmRender.download(query.get('id'), attachment =>
      sendAttachment(response, request, attachment, attachment.fileName, 'video/mp4'));
  } else {
    if (requestUrl.search) throw new SyntaxError();
    const payload = await readRequestJsonBody(request, { strictUtf8: true });
    sendApiResponse(response, await service.filmRender.command(payload), requestId);
  }
}

const handleRender = context => handleOutput(context, 'render', render);

export const filmRoutes = {
  [FILM_EPISODE_PATH]: { [API_METHODS.POST]: episode },
  [FILM_DELIVERY_PATH]: { [API_METHODS.POST]: context => handleOutput(context, 'delivery', delivery) },
  [FILM_RENDER_PATH]: { [API_METHODS.POST]: handleRender, [API_METHODS.GET]: handleRender },
};
