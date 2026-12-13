import { leselangError } from '../../engine/leselang-control.mjs';

export const freeze = value => { if (value && typeof value === 'object' && !Object.isFrozen(value)) {
  Object.values(value).forEach(freeze); Object.freeze(value); } return value; };
export const copy = value => structuredClone(value);
export const cancelled = () => leselangError('leselang_cancelled', 'Leselang execution was cancelled.', 409);
export const checkSignal = signal => { if (signal.aborted) throw cancelled(); };
export const diagnostic = error => ({ code: typeof error?.errorCode === 'string' && error.errorCode ? error.errorCode : 'leselang_worker_failed',
  message: String(error?.message || 'The Leselang worker failed.').slice(0, 1024) });
