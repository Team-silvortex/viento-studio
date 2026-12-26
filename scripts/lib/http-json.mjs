import { API_RESPONSE_DEFAULTS } from './doc-api-contract.mjs';

export function normalizeNumericConfigValue(name, fallback, min = 0) {
  const raw = process.env[name];
  if (!raw) {
    return fallback;
  }

  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= min) {
    return fallback;
  }

  return parsed;
}

const DEFAULT_MAX_JSON_BODY_BYTES = 1024 * 1024;
const MAX_JSON_BODY_BYTES = normalizeNumericConfigValue('DOC_API_MAX_BODY_BYTES', DEFAULT_MAX_JSON_BODY_BYTES);

export async function readRequestJsonBody(request, { strictUtf8 = false, signal, defaultMaxBytes = DEFAULT_MAX_JSON_BODY_BYTES } = {}) {
  const maxBytes = defaultMaxBytes === DEFAULT_MAX_JSON_BODY_BYTES ? MAX_JSON_BODY_BYTES
    : normalizeNumericConfigValue('DOC_API_MAX_BODY_BYTES', defaultMaxBytes);
  return await new Promise((resolve, reject) => {
    const bodyChunks = [];
    let bodyBytes = 0;
    let finished = false;
    const rawContentLength = request?.headers?.['content-length'] || request?.headers?.['Content-Length'];
    const contentLength = Number(rawContentLength);
    if (Number.isFinite(contentLength) && Number.isInteger(contentLength) && contentLength > maxBytes) {
      const error = new Error('request body too large');
      error.statusCode = 413;
      error.errorCode = API_RESPONSE_DEFAULTS.payloadTooLargeErrorPrefix;
      error.payload = {
        receivedBytes: contentLength,
        maxBytes,
      };
      reject(error);
      request.pause();
      return;
    }

    const finishError = (error) => {
      if (finished) {
        return;
      }
      finished = true;
      signal?.removeEventListener('abort', onAbort);
      reject(error);
    };

    function onAbort() {
      const error = new Error('request body read cancelled');
      error.statusCode = 409; error.errorCode = 'request_cancelled';
      finishError(error);
    }
    const onError = (error) => finishError(error || new Error('request stream error'));

    const onData = (chunk) => {
      if (finished) {
        return;
      }

      bodyBytes += chunk.length;
      if (bodyBytes > maxBytes) {
        const error = new Error('request body too large');
        error.statusCode = 413;
        error.errorCode = API_RESPONSE_DEFAULTS.payloadTooLargeErrorPrefix;
        error.payload = {
          receivedBytes: bodyBytes,
          maxBytes,
        };
        finishError(error);
        request.pause();
        return;
      }

      bodyChunks.push(chunk);
    };

    const onEnd = () => {
      if (finished) {
        return;
      }

      try {
        const bytes = Buffer.concat(bodyChunks);
        let body;
        if (strictUtf8) {
          try { body = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); }
          catch { throw new SyntaxError('JSON request body is not valid UTF-8.'); }
        } else body = bytes.toString('utf8');
        const value = body.trim() ? JSON.parse(body) : {};
        finished = true; signal?.removeEventListener('abort', onAbort);
        resolve(value);
      } catch (error) {
        finishError(error);
      }
    };

    if (signal?.aborted) { onAbort(); return; }
    signal?.addEventListener('abort', onAbort, { once: true });
    request.on('data', onData);
    request.on('end', onEnd);
    request.on('error', onError);
  });
}
