import { API_RESPONSE } from './document-contract.mjs';

const text = value => typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '';

// Accept the host's numeric status or an HTTP status line, never a count,
// fractional value or arbitrary three digits embedded in a diagnostic.
export function parseStatusCode(status) {
  return text(status).match(/^(?:HTTP(?:\/\d+(?:\.\d+)?)?\s+)?([1-5]\d\d)(?:\s|$)/i)?.[1] || '';
}

export function parseStatusCodeAsNumber(status) {
  return Number(parseStatusCode(status));
}

// Older hosts expose one availability flag. Keep all capability details
// behind the same contract, without inferring grants from truthy values.
export function normalizeEditBackendState(value) {
  const legacy = typeof value === 'boolean';
  const structured = value !== null && typeof value === 'object' && !Array.isArray(value);
  const input = structured ? value : {};
  const available = legacy ? value : input.available === true;
  return {
    available,
    source: legacy ? 'legacy' : text(input.source) || (structured ? 'unavailable' : 'invalid'),
    reason: text(input.reason) || (available ? 'available' : 'service_unreachable'),
    reasonText: text(input.reasonText),
    status: parseStatusCodeAsNumber(input.status),
    payload: input.payload || null,
    attempts: requestAttempts(input.attempts),
  };
}

export function requestAttempt(url, response, ok = false) {
  return {
    url: text(url), ok, status: parseStatusCodeAsNumber(response?.status) || (ok ? 200 : 0),
    statusText: text(response?.statusText), name: text(response?.name), message: text(response?.message),
    timestamp: new Date().toISOString(),
  };
}

export function parseRetryAfterSeconds(value, now = Date.now()) {
  const raw = text(value);
  if (/^\d+$/.test(raw)) return Number.isSafeInteger(Number(raw)) ? Number(raw) : 0;
  // Date.parse also treats malformed numeric delays such as "-1" as dates.
  if (!raw.includes(':')) return 0;
  const delay = Date.parse(raw) - now;
  return Number.isFinite(delay) ? Math.max(0, Math.ceil(delay / 1000)) : 0;
}

export function extractRequestErrorMetadata(error) {
  return {
    requestId: text(error?.requestId) || text(error?.payload?.[API_RESPONSE.requestId]),
    errorCode: text(error?.code) || text(error?.payload?.[API_RESPONSE.errorCode]),
    status: parseStatusCode(error?.status),
  };
}

export function extractPayloadErrorMessage(payload) {
  const first = Array.isArray(payload?.errors) ? payload.errors[0] : null;
  for (const value of [payload?.error, payload?.message, payload?.msg, payload?.[API_RESPONSE.errorCode], first, first?.message]) {
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

function extractRequestErrorPayloadMessage(error) {
  return extractPayloadErrorMessage(error?.payload);
}

function requestAttempts(attempts) {
  return Array.isArray(attempts) ? attempts.filter(attempt => attempt && typeof attempt === 'object') : [];
}

// The panel can relabel an error later without retaining a response body,
// author file, stack, cause or references to the transport's mutable records.
export function snapshotRequestError(error) {
  if (error == null || ['string', 'number', 'boolean'].includes(typeof error)) return error;
  const { requestId, errorCode, status } = extractRequestErrorMetadata(error);
  return {
    name: text(error.name), message: text(error.message), status, statusText: text(error.statusText),
    retryAfter: text(error.retryAfter), code: errorCode, requestId,
    payload: { message: extractRequestErrorPayloadMessage(error) },
    attempts: requestAttempts(error.attempts).map(attempt => ({
      url: text(attempt.url), ok: attempt.ok === true, name: text(attempt.name), message: text(attempt.message),
      status: parseStatusCode(attempt.status), statusText: text(attempt.statusText), timestamp: text(attempt.timestamp),
    })),
  };
}

export function enrichRequestError(error, attempts, fallbackMessage) {
  // Failures may come from a different JS realm or a non-HTTP host.
  const failure = error instanceof Error && Object.isExtensible(error) ? error : new Error();
  if (failure !== error && error && typeof error === 'object') Object.assign(failure, snapshotRequestError(error));
  if (!failure.message) failure.message = text(error) || text(fallbackMessage);
  if (Array.isArray(attempts) && attempts.length) failure.attempts = attempts;
  return failure;
}

// Read message getters at presentation time so switching the application
// language can redraw the same failure without making a new request.
export function createRequestMessages({ t, messages }) {
  function summarizeAttemptFailureMeta(attempts) {
    const failed = requestAttempts(attempts).filter(attempt => attempt.ok !== true);
    if (!failed.length) return '';
    const first = failed[0];
    const reason = text(first.message) || text(first.statusText) || text(first.name);
    const firstAt = text(first.timestamp), lastAt = text(failed.at(-1).timestamp);
    const pieces = [t`失败${failed.length}次`];
    if (reason) pieces.push(t`原因：${reason}`);
    if (firstAt) pieces.push(t`首次失败：${firstAt}`);
    if (lastAt && lastAt !== firstAt) pieces.push(t`最近失败：${lastAt}`);
    return pieces.join('；');
  }

  function summarizeRequestAttempts(attempts, options = {}) {
    const valid = requestAttempts(attempts).filter(attempt => text(attempt.url));
    if (!valid.length) return '';
    const limit = Number.isFinite(options.maxEntries) ? Math.max(1, Math.floor(options.maxEntries)) : 3;
    const entries = valid.slice(0, limit).map(attempt => {
      const detail = [parseStatusCode(attempt.status), attempt.statusText, attempt.message, attempt.timestamp]
        .map(text).filter(Boolean).join(' ');
      const outcome = attempt.ok === true ? t('成功') : t('失败');
      return `${text(attempt.url)}（${outcome}${detail ? '：' + detail : ''}）`;
    });
    const suffix = valid.length > limit ? t`；…共${valid.length}次` : '';
    return `${text(options.label) || t('请求尝试')}：${entries.join('；')}${suffix}`;
  }

  function statusMessage(status, code, retryAfter) {
    const combine = (base, hint) => base && hint
      ? t`${base.replace(/[.。]$/, '')}，${hint}` : base || hint || '';
    switch (status) {
      case 401:
        return combine(messages.requestUnauthorized,
          (code === 'auth_required' && messages.requestMissingToken) || messages.requestUnauthorizedHint);
      case 403:
        return combine(messages.requestForbidden,
          (code === 'forbidden' && messages.requestInvalidToken) || messages.requestForbiddenHint);
      case 405:
        return t('该接口不支持当前请求方法，请核对调用方式');
      case 413:
        return messages.requestPayloadTooLarge;
      case 415: {
        const hint = messages.requestUnsupportedMediaTypeHint;
        return combine(messages.requestUnsupportedMediaType, typeof hint === 'function' ? hint() : hint);
      }
      case 429: {
        const hint = messages.requestRateLimitedHint;
        return combine(messages.requestRateLimited, typeof hint === 'function' ? hint(parseRetryAfterSeconds(retryAfter)) : hint);
      }
      default:
        return status >= 500 ? combine(messages.requestServerError, messages.requestServerErrorHint) : '';
    }
  }

  function getFriendlyRequestError(error, options) {
    if (typeof error === 'string' || typeof error === 'number' || typeof error === 'boolean') return String(error).trim();
    if (!error || error.name === 'TypeError') return messages.serviceUnavailable;
    if (error.name === 'AbortError') return t('请求已取消');
    if (error.name === 'SyntaxError') return messages.requestInvalidResponse;

    const { requestId, errorCode, status } = extractRequestErrorMetadata(error);
    const friendly = statusMessage(Number(status), errorCode.toLowerCase(), error.retryAfter);
    const payload = extractRequestErrorPayloadMessage(error);
    const message = friendly || text(error.message) || (payload !== errorCode && payload) || messages.requestInvalidResponse;
    const details = [];
    if (!friendly && payload && payload !== errorCode && !message.includes(payload)) details.push(payload);
    if (requestId) details.push(t`请求ID：${requestId}`);
    if (errorCode) details.push(t`错误码：${errorCode}`);
    const attempts = options?.includeAttempts === false ? '' : summarizeRequestAttempts(error.attempts, options);
    if (attempts) details.push(attempts);
    if (!details.length) return message;
    const summary = details.reduce((a, b) => t`${a}；${b}`);
    return t`${message}（${summary}）`;
  }

  function unavailable({ reason, reasonText, attempts }) {
    const reasons = messages.editBackendUnavailableReasons;
    const detail = reasons?.[reason] || reasonText || reasons?.service_unreachable;
    const summary = summarizeRequestAttempts(attempts, { label: t('编辑能力检测'), maxEntries: 2 });
    const hint = [detail, summary].filter(Boolean).join('；');
    return hint ? `${messages.editModeUnavailable}（${hint}）` : messages.editModeUnavailable;
  }

  return { unavailable, getFriendlyRequestError, summarizeAttemptFailureMeta, summarizeRequestAttempts, extractRequestErrorPayloadMessage };
}
