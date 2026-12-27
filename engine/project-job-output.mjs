// Bounded, read-only pages over the host's existing raw output tails. These
// cursors describe display buffers, never semantic event admission or replay.
export const PROJECT_JOB_OUTPUT_LIMITS = Object.freeze({ logs: 32768, events: 128, bytes: 1024 * 1024 });
const encoder = new TextEncoder(), uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const number = value => Number.isSafeInteger(value) && value >= 0;
const fail = (code = 'invalid', statusCode = 400) => { throw Object.assign(new TypeError('Invalid project job output data.'), { errorCode: `project_job_output_${code}`, statusCode }); };
function field(value, name, optional = false) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail();
  const item = Object.getOwnPropertyDescriptor(value, name);
  if (!item && optional) return undefined;
  if (!item?.enumerable || !Object.hasOwn(item, 'value')) fail();
  return item.value;
}
function exact(value, names, optional = []) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) fail();
  const keys = Reflect.ownKeys(value);
  if (names.some(name => !keys.includes(name)) || keys.some(key => typeof key !== 'string' || !names.includes(key) && !optional.includes(key))) fail();
  for (const name of keys) field(value, name);
}
function text(value, limit) { return typeof value === 'string' && value.length > 0 && value.length <= limit && !/[\x00-\x1f\x7f]/.test(value); }
function owner(value, internal = false) {
  const jobId = field(value, internal ? 'id' : 'jobId'), backendId = field(value, 'backendId');
  const buildId = field(value, 'buildId', internal) ?? null, snapshotId = field(value, 'snapshotId', internal) ?? null;
  const kind = field(value, 'kind'), status = field(value, 'status'), phase = field(value, 'phase');
  if (!uuid(jobId) || !text(backendId, 128) || buildId !== null && !uuid(buildId) || snapshotId !== null && !text(snapshotId, 256)
    || !['plan', 'build', 'run', 'suite', 'godot-preview', 'standalone'].includes(kind)
    || kind === 'standalone' && (backendId !== 'org.viento.godot4' || !uuid(buildId) || !/^sha256:[0-9a-f]{64}$/.test(snapshotId))
    || kind === 'godot-preview' && (backendId !== 'org.viento.godot4' || buildId !== null || !/^sha256:[0-9a-f]{64}$/.test(snapshotId))
    || !['running', 'succeeded', 'failed', 'cancelled', 'timeout'].includes(status) || !text(phase, 64)) fail();
  return { jobId, backendId, buildId, snapshotId, kind, status, phase };
}
function retention(value, kind) {
  exact(value, ['unit', 'limit', 'total', 'retained', 'dropped']);
  const result = Object.fromEntries(['unit', 'limit', 'total', 'retained', 'dropped'].map(key => [key, field(value, key)]));
  if (result.unit !== (kind === 'logs' ? 'utf16-code-units' : 'records') || result.limit !== PROJECT_JOB_OUTPUT_LIMITS[kind]
    || !number(result.total) || !number(result.retained) || !number(result.dropped) || result.retained > result.limit
    || result.dropped !== result.total - result.retained) fail();
  return result;
}
function tails(job) {
  const value = field(job, 'retention'); exact(value, ['logs', 'events']);
  return { logs: retention(field(value, 'logs'), 'logs'), events: retention(field(value, 'events'), 'events') };
}
function freeze(value) { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; }
function copyJson(input) {
  const seen = new Set(); let nodes = 0, characters = 0;
  function copy(value, depth = 0) {
    if (++nodes > 262144 || depth > 64) fail('limit', 422);
    if (value === null || typeof value === 'boolean' || typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string') { if ((characters += value.length) > 2 * PROJECT_JOB_OUTPUT_LIMITS.bytes) fail('limit', 422); return value; }
    if (!value || typeof value !== 'object' || seen.has(value)) fail();
    const array = Array.isArray(value), prototype = Object.getPrototypeOf(value), descriptors = Object.getOwnPropertyDescriptors(value);
    if (array ? prototype !== Array.prototype : prototype !== Object.prototype && prototype !== null) fail();
    const keys = Reflect.ownKeys(descriptors), length = array ? descriptors.length?.value : undefined;
    if (array && (!number(length) || length > 262144 || keys.length !== length + 1)) fail();
    const result = array ? [] : Object.create(null); seen.add(value);
    for (const key of array ? Array.from({ length }, (_, index) => String(index)) : keys) {
      const descriptor = descriptors[key];
      if (typeof key !== 'string' || !descriptor?.enumerable || !Object.hasOwn(descriptor, 'value')) fail();
      characters += key.length; if (characters > 2 * PROJECT_JOB_OUTPUT_LIMITS.bytes) fail('limit', 422);
      Object.defineProperty(result, key, { value: copy(descriptor.value, depth + 1), enumerable: true, writable: true, configurable: true });
    }
    seen.delete(value); return result;
  }
  return copy(input);
}
export function captureProjectJobOutputRequest(request) {
  exact(request, ['jobId', 'logAfter', 'eventAfter'], ['logLimit', 'eventLimit']);
  const value = { jobId: field(request, 'jobId'), logAfter: field(request, 'logAfter'), eventAfter: field(request, 'eventAfter'),
    logLimit: Object.hasOwn(request, 'logLimit') ? field(request, 'logLimit') : PROJECT_JOB_OUTPUT_LIMITS.logs,
    eventLimit: Object.hasOwn(request, 'eventLimit') ? field(request, 'eventLimit') : PROJECT_JOB_OUTPUT_LIMITS.events };
  if (!uuid(value.jobId) || !number(value.logAfter) || !number(value.eventAfter) || !number(value.logLimit) || !number(value.eventLimit)
    || value.logLimit > PROJECT_JOB_OUTPUT_LIMITS.logs || value.logLimit === 1 || value.eventLimit > PROJECT_JOB_OUTPUT_LIMITS.events) fail();
  return Object.freeze(value);
}
export function captureProjectJobTask(job) {
  if (job === null) return null;
  return freeze({ ...owner(job, true), retention: tails(job) });
}
const high = value => value >= 0xd800 && value <= 0xdbff, low = value => value >= 0xdc00 && value <= 0xdfff;
function stream(meta, after, limit) {
  if (after > meta.total) fail('cursor_ahead', 409);
  const from = limit === 0 ? after : Math.max(after, meta.dropped);
  return { ...meta, after, from, next: from, gap: from - after };
}
export function captureProjectJobOutput(job, input) {
  const request = captureProjectJobOutputRequest(input), current = captureProjectJobTask(job);
  if (!current || current.jobId !== request.jobId) fail('job_missing', 404);
  const logs = stream(current.retention.logs, request.logAfter, request.logLimit), events = stream(current.retention.events, request.eventAfter, request.eventLimit);
  logs.text = ''; events.items = [];
  if (request.logLimit) {
    const value = field(job, 'logs');
    if (typeof value !== 'string' || value.length !== logs.retained) fail();
    let start = logs.from - logs.dropped;
    if (start > 0 && high(value.charCodeAt(start - 1)) && low(value.charCodeAt(start))) start++;
    let end = Math.min(value.length, start + request.logLimit);
    if (end > start && high(value.charCodeAt(end - 1)) && low(value.charCodeAt(end))) end--;
    logs.from = logs.dropped + start; logs.next = logs.dropped + end; logs.gap = logs.from - logs.after; logs.text = value.slice(start, end);
  }
  const result = { format: 'viento-project-job-output', schemaVersion: 1, ...owner(job, true), logs, events };
  let bytes = encoder.encode(JSON.stringify(result)).length;
  if (request.eventLimit) {
    const values = field(job, 'events');
    if (!Array.isArray(values) || values.length !== events.retained) fail();
    const start = events.from - events.dropped, count = Math.min(request.eventLimit, values.length - start);
    for (let index = 0; index < count; index++) {
      const descriptor = Object.getOwnPropertyDescriptor(values, String(start + index));
      if (!descriptor?.enumerable || !Object.hasOwn(descriptor, 'value') || !descriptor.value || typeof descriptor.value !== 'object' || Array.isArray(descriptor.value)) fail();
      const item = copyJson(descriptor.value), size = encoder.encode(JSON.stringify(item)).length;
      const next = events.next + 1, candidateBytes = bytes + size + (events.items.length ? 1 : 0) + String(next).length - String(events.next).length;
      if (candidateBytes > PROJECT_JOB_OUTPUT_LIMITS.bytes) { if (!events.items.length) fail('limit', 422); break; }
      events.items.push(item); events.next = next; bytes = candidateBytes;
    }
  }
  if (bytes > PROJECT_JOB_OUTPUT_LIMITS.bytes) fail('limit', 422);
  return freeze(result);
}
export function validateProjectJobOutput(value, input) {
  const request = captureProjectJobOutputRequest(input);
  exact(value, ['format', 'schemaVersion', 'jobId', 'backendId', 'buildId', 'snapshotId', 'kind', 'status', 'phase', 'logs', 'events']);
  if (field(value, 'format') !== 'viento-project-job-output' || field(value, 'schemaVersion') !== 1 || owner(value).jobId !== request.jobId) fail();
  for (const [kind, after, limit, content] of [['logs', request.logAfter, request.logLimit, 'text'], ['events', request.eventAfter, request.eventLimit, 'items']]) {
    const stream = field(value, kind);
    exact(stream, ['unit', 'limit', 'total', 'retained', 'dropped', 'after', 'from', 'next', 'gap', content]);
    const meta = retention(Object.fromEntries(['unit', 'limit', 'total', 'retained', 'dropped'].map(key => [key, field(stream, key)])), kind);
    const from = field(stream, 'from'), next = field(stream, 'next'), gap = field(stream, 'gap'), data = field(stream, content);
    const length = kind === 'logs' ? typeof data === 'string' ? data.length : -1 : Array.isArray(data) ? data.length : -1;
    if (field(stream, 'after') !== after || after > meta.total || !number(from) || !number(next) || !number(gap) || next > meta.total || next < from
      || gap !== from - after || length < 0 || length !== next - from || length > limit
      || limit === 0 && (from !== after || next !== after || gap !== 0)
      || limit > 0 && next === from && from < meta.total
      || limit > 0 && (from < Math.max(after, meta.dropped) || from > Math.max(after, meta.dropped) + (kind === 'logs' ? 1 : 0))) fail();
    if (kind === 'events') for (let index = 0; index < data.length; index++) {
      const descriptor = Object.getOwnPropertyDescriptor(data, String(index)), item = descriptor?.value;
      if (!descriptor?.enumerable || !Object.hasOwn(descriptor, 'value') || !item || typeof item !== 'object' || Array.isArray(item)) fail();
    }
  }
  const result = copyJson(value);
  if (encoder.encode(JSON.stringify(result)).length > PROJECT_JOB_OUTPUT_LIMITS.bytes) fail('limit', 422);
  return freeze(result);
}
