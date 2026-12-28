// Plain, bounded transport data. Model adapters need no Studio capability
// catalogue, operation registry or application host.
import { createError } from './service-error.mjs';

export const leselangError = (code, message, status = 400, payload = {}) => createError(status, message, payload, code);
export const leselangErrorCode = error => error?.payload?.errorCode || error?.payload?.data?.errorCode || error?.errorCode || error?.code;
export const invalidLeselangRecord = () => { throw leselangError('leselang_request_invalid', 'Invalid Leselang control request.'); };
const encoder = new TextEncoder();
export function captureLeselangRecord(value, required, optional = []) {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) invalidLeselangRecord();
  const descriptors = Object.getOwnPropertyDescriptors(value), keys = Reflect.ownKeys(descriptors);
  if (required.some(key => !Object.hasOwn(descriptors, key))
    || keys.some(key => typeof key !== 'string' || ![...required, ...optional].includes(key))) invalidLeselangRecord();
  const result = {};
  for (const key of keys) {
    const descriptor = descriptors[key];
    if (!descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) invalidLeselangRecord();
    Object.defineProperty(result, key, { value: descriptor.value, enumerable: true });
  }
  return result;
}
// The editor can check an intact paste without throwing or cutting it to fit.
// Reject large strings before allocating their UTF-8 representation.
export function leselangTextIssue(value, maximum = 4096, { nonempty = false } = {}) {
  if (typeof value !== 'string') return 'invalid';
  if (value.length > maximum) return 'too-long';
  if (value.includes('\0') || /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(value)) return 'invalid';
  if (nonempty && !value.trim()) return 'empty';
  return encoder.encode(value).length > maximum ? 'too-long' : null;
}
export function leselangText(value, maximum, options) {
  if (leselangTextIssue(value, maximum, options)) invalidLeselangRecord();
  return value;
}
