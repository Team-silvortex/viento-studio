// Only translate the HTTP surface. Planning, task ownership and cursor
// bounds belong to the shared project build service.
import { PROJECT_BUILD_API_PATH } from '../../engine/project-build-contract.mjs';
import { API_METHODS } from './doc-api-contract.mjs';
import { readRequestJsonBody } from './http-json.mjs';
import { sendApiResponse, sendApiError } from './http-response.mjs';

const requiredOutput = ['jobId', 'logAfter', 'eventAfter'];
const outputFields = new Set(['output', ...requiredOutput, 'logLimit', 'eventLimit']);

function invalid() {
  throw Object.assign(new Error('Invalid build query'), { statusCode: 400, errorCode: 'build_request_invalid' });
}

function number(query, key) {
  const text = query.get(key);
  if (!/^(0|[1-9][0-9]{0,15})$/.test(text)) invalid();
  const value = Number(text);
  if (!Number.isSafeInteger(value)) invalid();
  return value;
}

function outputRequest(query, keys) {
  if (query.get('output') !== '1' || keys.some(key => !outputFields.has(key))
    || !requiredOutput.every(key => query.has(key))) invalid();
  return {
    jobId: query.get('jobId'),
    logAfter: number(query, 'logAfter'),
    eventAfter: number(query, 'eventAfter'),
    ...(query.has('logLimit') ? { logLimit: number(query, 'logLimit') } : {}),
    ...(query.has('eventLimit') ? { eventLimit: number(query, 'eventLimit') } : {}),
  };
}

function statusRequest(query, keys) {
  if (keys.some(key => !['refresh', 'raw'].includes(key))
    || (query.has('refresh') && query.get('refresh') !== '1')
    || (query.has('raw') && query.get('raw') !== '0')) invalid();
  return { refresh: query.get('refresh') === '1', raw: !query.has('raw') };
}

async function read({ response, requestUrl, service, requestId, mapServiceErrorToHttp }) {
  try {
    const query = requestUrl.searchParams, keys = [...query.keys()];
    if (new Set(keys).size !== keys.length) invalid();
    response.setHeader('Cache-Control', 'no-store');
    const result = query.has('output')
      ? service.projectBuild.readOutput(outputRequest(query, keys))
      : await service.projectBuild.status(statusRequest(query, keys));
    sendApiResponse(response, result, requestId);
    return 200;
  } catch (error) {
    return mapServiceErrorToHttp(error, response, requestId);
  }
}

async function command({ request, response, service, requestId, mapServiceErrorToHttp }) {
  try {
    response.setHeader('Cache-Control', 'no-store');
    sendApiResponse(response, await service.projectBuild.command(await readRequestJsonBody(request)), requestId);
    return 200;
  } catch (error) {
    if (error instanceof SyntaxError) {
      sendApiError(response, 400, 'Invalid build JSON', { errorCode: 'build_request_invalid' }, requestId);
      return 400;
    }
    return mapServiceErrorToHttp(error, response, requestId);
  }
}

export const projectBuildRoutes = {
  [PROJECT_BUILD_API_PATH]: { [API_METHODS.GET]: read, [API_METHODS.POST]: command },
};
