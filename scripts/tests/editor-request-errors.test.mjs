import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createRequestMessages, enrichRequestError, extractPayloadErrorMessage, extractRequestErrorMetadata,
  parseRetryAfterSeconds, parseStatusCode, parseStatusCodeAsNumber, snapshotRequestError, normalizeEditBackendState, requestAttempt,
} from '../../engine/editor-request-errors.mjs';
import { applyLanguage, getLanguage, localize, t } from '../../web/i18n/index.js';

const messages = localize({
  requestInvalidResponse: 'Invalid response', serviceUnavailable: 'Unavailable',
  requestUnauthorized: 'Unauthorized', requestMissingToken: 'Missing token', requestUnauthorizedHint: 'Sign in',
  requestForbidden: 'Forbidden', requestInvalidToken: 'Expired token', requestForbiddenHint: 'Check permission',
  requestPayloadTooLarge: 'Too large', requestUnsupportedMediaType: 'Unsupported', requestUnsupportedMediaTypeHint: () => 'Use JSON',
  requestRateLimited: 'Limited', requestRateLimitedHint: seconds => seconds ? 'Wait ' + seconds : 'Retry later',
  requestServerError: '服务端异常，请稍后再试',
});
const { getFriendlyRequestError: describe, summarizeAttemptFailureMeta, summarizeRequestAttempts, extractRequestErrorPayloadMessage }
  = createRequestMessages({ t, messages });

test('service probes and request attempts agree on valid HTTP statuses without granting implicit access', () => {
  assert.equal(normalizeEditBackendState(true).available, true);
  assert.equal(normalizeEditBackendState(false).reason, 'service_unreachable');
  assert.equal(normalizeEditBackendState(null).available, false);
  const denied = normalizeEditBackendState({ available: 'true', status: 'HTTP/2 403 Denied' });
  assert.equal(denied.available, false);
  assert.equal(denied.status, 403);
  const attempt = requestAttempt('/index', { status: 'HTTP/2 403 Denied', message: 'Refused' });
  assert.equal(attempt.status, denied.status);
  assert.equal(attempt.ok, false);
  assert.equal(requestAttempt('/index', {}, true).status, 200);
  assert.equal(requestAttempt('/index', { status: 'entry 403' }).status, 0);
  const formatter = createRequestMessages({ t, messages: { editModeUnavailable: 'Unavailable' } });
  assert.equal(formatter.unavailable({ reasonText: 'No connection' }), 'Unavailable（No connection）');
  assert.match(formatter.unavailable({ attempts: [attempt] }), /403 Refused/);
});

test('request status accepts HTTP status lines and rejects counts, unrelated digits and invalid ranges', () => {
  for (const value of [503, '503', ' HTTP 503 ', 'HTTP/1.1 503 Service Unavailable', 'HTTP/2 503', '503 Offline']) {
    assert.equal(parseStatusCode(value), '503');
    assert.equal(parseStatusCodeAsNumber(value), 503);
  }
  for (const value of [0, 99, 600, 999, Infinity, NaN, -503, 503.5, null, '002', '5030', 'task 404', '503.5', [503], {}]) {
    assert.equal(parseStatusCode(value), '');
    assert.equal(parseStatusCodeAsNumber(value), 0);
  }
});

test('Retry-After accepts seconds or a future date without a phantom delay on invalid or expired values', () => {
  const now = Date.UTC(2026, 0, 1, 0, 0, 0, 250);
  assert.equal(parseRetryAfterSeconds(' 8 ', now), 8);
  assert.equal(parseRetryAfterSeconds(new Date(now + 1750).toUTCString(), now), 2);
  for (const value of ['0', -1, '', '1.5', 'NaN', '1e2', '000', 'no:date', new Date(now - 1000).toUTCString()]) {
    assert.equal(parseRetryAfterSeconds(value, now), 0);
  }
  assert.equal(describe({ status: 429, retryAfter: '12' }), 'Limited，Wait 12');
  assert.equal(describe({ status: 429, retryAfter: '0' }), 'Limited，Retry later');
});

test('transport and editor use the same payload detail, even for a nested error or plain response', () => {
  for (const payload of [{ error: ' detail ', message: 'ignored' }, { message: 'detail' }, { msg: 'detail' },
    { errors: ['detail'] }, { errors: [{ message: 'detail' }] }, { errorCode: 'detail' }]) {
    assert.equal(extractPayloadErrorMessage(payload), 'detail');
    assert.equal(extractRequestErrorPayloadMessage({ payload }), 'detail');
  }
  assert.equal(extractPayloadErrorMessage(null), '');
  assert.equal(describe({ payload: { message: 'detail' } }), 'detail');
  assert.equal(describe({ message: 'Already contains detail', payload: { message: 'detail' } }), 'Already contains detail');
  assert.equal(describe({ message: 'Failure', payload: { message: 'detail' } }), 'Failure（detail）');
  assert.equal(describe({ status: '503.5', message: 'Networking' }), 'Networking');
});

test('status hints are case-insensitive and preserve the exact ID and diagnostic code', () => {
  const error = { status: 'HTTP 401', requestId: ' ', payload: { errorCode: 'AUTH_REQUIRED', requestId: ' client1 ' } };
  assert.deepEqual(extractRequestErrorMetadata(error), { status: '401', requestId: 'client1', errorCode: 'AUTH_REQUIRED' });
  assert.match(describe(error), /Unauthorized，Missing token.*client1.*AUTH_REQUIRED/);
  assert.equal(describe({ status: 401 }), 'Unauthorized，Sign in');
  assert.match(describe({ status: 403, code: 'FORBIDDEN' }), /Forbidden，Expired token.*FORBIDDEN/);
  assert.equal(describe({ status: 403 }), 'Forbidden，Check permission');
  assert.equal(describe({ status: 413 }), 'Too large');
  assert.equal(describe({ status: 415 }), 'Unsupported，Use JSON');
  assert.equal(describe(new TypeError()), 'Unavailable');
  assert.equal(describe(new SyntaxError()), 'Invalid response');
});

test('a diagnostic snapshot retains presentation fields without retaining the response, source or mutable attempts', () => {
  const raw = Object.assign(new Error('failure', { cause: new Error('private') }), {
    status: 429, retryAfter: 7, statusText: 'Limited',
    payload: { errorCode: 'LIMIT', requestId: 'R1', message: 'busy', data: 'private' },
    attempts: [{ url: '/index', status: 429, message: 'busy', body: 'private' }],
  });
  const snapshot = snapshotRequestError(raw);
  assert.equal(describe(snapshot), describe(raw));
  assert.deepEqual(snapshotRequestError(snapshot), snapshot);
  assert.doesNotMatch(JSON.stringify(snapshot), /private|stack/);
  raw.attempts[0].message = 'new';
  raw.payload.message = 'new';
  assert.equal(snapshot.attempts[0].message, 'busy');
  assert.deepEqual(snapshot.payload, { message: 'busy' });
  for (const value of ['message', 0, false, true, null, undefined]) assert.equal(snapshotRequestError(value), value);
});

test('failed catalog fallback retains transport facts across hosts without mutating a frozen error', () => {
  const attempts = [{ url: '/index', ok: false, status: 403 }];
  const failure = enrichRequestError(Object.freeze({ status: 403, payload: { requestId: 'R5' } }), attempts, 'Missing');
  assert.ok(failure instanceof Error);
  assert.equal(failure.message, 'Missing');
  assert.match(describe(failure), /Forbidden.*R5.*\/index/);
  assert.equal(enrichRequestError(null, [], 'Missing').message, 'Missing');
});

test('a single snapshot can be redrawn in three languages with bounded attempt summaries and literal paths', context => {
  const initial = getLanguage();
  context.after(() => applyLanguage(initial));
  const attempts = [null, { ok: false, url: '/文档', status: 503, timestamp: 'A' },
    { ok: true, url: '/other', status: 200 }, { ok: false, url: '/third', timestamp: 'B' }];
  const snapshot = snapshotRequestError({ status: 503, code: 'E1', requestId: 'R1', attempts });
  applyLanguage('zh-CN');
  assert.match(describe(snapshot), /服务端异常.*请求ID：R1.*错误码：E1.*请求尝试.*\/文档/);
  applyLanguage('en');
  const english = describe(snapshot, { maxEntries: 1 });
  assert.match(english, /Server error.*Request ID: R1.*Error code: E1.*Request attempts.*\/文档.*3 attempts in total/);
  assert.doesNotMatch(english, /other|third/);
  assert.match(summarizeAttemptFailureMeta(attempts), /2 failed attempts.*First failure: A.*Last failure: B/);
  assert.equal(summarizeAttemptFailureMeta([{ ok: true }]), '');
  assert.equal(summarizeRequestAttempts([{}, null]), '');
  applyLanguage('ja');
  assert.match(describe(snapshot), /サーバー.*リクエスト ID：R1.*エラーコード：E1.*\/文档/);
  assert.equal(describe({ name: 'AbortError' }), 'リクエストをキャンセルしました');
});
