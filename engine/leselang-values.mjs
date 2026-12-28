// Plain, bounded transport data. Model adapters need no Studio capability
// catalogue, operation registry or application host.
import { captureDataRecord, utf8TextIssue } from './plain-data.mjs';
import { createError } from './service-error.mjs';

export const leselangError = (code, message, status = 400, payload = {}) => createError(status, message, payload, code);
export const leselangErrorCode = error => error?.payload?.errorCode || error?.payload?.data?.errorCode || error?.errorCode || error?.code;
export const invalidLeselangRecord = () => { throw leselangError('leselang_request_invalid', 'Invalid Leselang control request.'); };
export const leselangTextIssue = utf8TextIssue;
export function captureLeselangRecord(value, required, optional = []) {
  return captureDataRecord(value, required, optional) ?? invalidLeselangRecord();
}
export function leselangText(value, maximum, options) {
  if (leselangTextIssue(value, maximum, options)) invalidLeselangRecord();
  return value;
}
