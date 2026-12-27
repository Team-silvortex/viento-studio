// Responses belong to one request. Never attach transport metadata to a
// result that may be shared by concurrent readers or frozen by a domain.
import { API_RESPONSE } from './doc-api-contract.mjs';

export function setSecurityHeaders(response = {}) {
  if (!response || typeof response.setHeader !== 'function') {
    return;
  }

  response.setHeader('Content-Security-Policy', [
    "default-src 'self'",
    "base-uri 'self'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self'",
    "img-src 'self' data: blob:",
    "connect-src 'self'",
    "font-src 'self'",
    "object-src 'none'",
    "media-src 'self'",
    "frame-ancestors 'none'",
  ].join('; '));
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('X-Frame-Options', 'DENY');
  response.setHeader('X-Download-Options', 'noopen');
  response.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
}

function beginJson(response, statusCode, requestId) {
  setSecurityHeaders(response);
  response.statusCode = statusCode;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  const trace = typeof requestId === 'string' ? requestId.trim() : '';
  if (trace) response.setHeader('X-Request-Id', trace);
  return trace;
}

export function sendApiResponse(response, data, requestId = '') {
  const trace = beginJson(response, 200, requestId);
  const payload = data && typeof data === 'object' && Object.hasOwn(data, API_RESPONSE.ok)
    ? data
    : { [API_RESPONSE.ok]: true, [API_RESPONSE.data]: data };
  const body = trace && !Object.hasOwn(payload, API_RESPONSE.requestId)
    ? { ...payload, [API_RESPONSE.requestId]: trace }
    : payload;
  response.end(JSON.stringify(body));
}

export function sendApiError(response, statusCode, message, extra = {}, requestId = '') {
  const trace = beginJson(response, statusCode, requestId);
  const payload = {
    [API_RESPONSE.ok]: false,
    [API_RESPONSE.error]: typeof message === 'string' ? message : 'request failed',
    ...(extra && typeof extra === 'object' ? extra : {}),
  };
  if (trace) payload[API_RESPONSE.requestId] = trace;
  response.end(JSON.stringify(payload));
}
