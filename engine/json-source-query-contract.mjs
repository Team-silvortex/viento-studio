// Stateless bounded source locations owned by Rust. The generic JSON parser,
// saved snapshots, document identity and any author publication remain separate.

export const JSON_SOURCE_QUERY_LIMITS = Object.freeze({ contentBytes: 128 * 1024, queries: 64,
  pointerCodeUnits: 1024, depth: 64, nodes: 100000 });
const encoder = new TextEncoder();
const fail = (errorCode, message) => { throw Object.assign(new TypeError(message), { errorCode }); };
const invalid = () => fail('json_source_query_invalid', 'Expected bounded valid JSON source and exact JSON Pointer queries.');
const unavailable = () => fail('studio_core_unavailable', 'Rust returned an incompatible JSON source query receipt.');
const overflow = () => fail('json_source_query_content_limit', 'JSON source queries support at most 128 KiB of UTF-8 source.');
const unicode = value => !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(value);
function record(value, keys, reject) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) reject();
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== null && Object.getPrototypeOf(prototype) !== null
    || Object.getOwnPropertyDescriptor(Object.prototype, 'toJSON')
    || prototype && Object.getOwnPropertyDescriptor(prototype, 'toJSON')) reject();
  const descriptors = Object.getOwnPropertyDescriptors(value), names = Reflect.ownKeys(descriptors);
  if (names.length !== keys.length || keys.some(key => !Object.hasOwn(descriptors, key))) reject();
  const captured = {};
  for (const key of keys) {
    const descriptor = descriptors[key];
    if (!descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) reject();
    Object.defineProperty(captured, key, { value: descriptor.value, enumerable: true });
  }
  return captured;
}
function array(value, maximum, reject) {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype
    || Object.getOwnPropertyDescriptor(Array.prototype, 'toJSON')
    || Object.getOwnPropertyDescriptor(Object.prototype, 'toJSON')) reject();
  const descriptors = Object.getOwnPropertyDescriptors(value), length = descriptors.length?.value;
  if (!Number.isSafeInteger(length) || length < 0 || length > maximum
    || Reflect.ownKeys(descriptors).length !== length + 1) reject();
  return Array.from({ length }, (_, index) => {
    const descriptor = descriptors[String(index)];
    if (!descriptor?.enumerable || !Object.hasOwn(descriptor, 'value')) reject();
    return descriptor.value;
  });
}
function contentText(content) {
  if (typeof content !== 'string') invalid();
  if (content.length > JSON_SOURCE_QUERY_LIMITS.contentBytes) overflow();
  // Raw isolated surrogates cannot be represented in a Rust UTF-8 String.
  // Escaped JSON strings/keys such as "\\ud800" remain untouched and supported.
  if (!unicode(content)) invalid();
  if (encoder.encode(content).length > JSON_SOURCE_QUERY_LIMITS.contentBytes) overflow();
  return content;
}
const codeUnits = value => Array.from({ length: value.length }, (_, index) => value.charCodeAt(index));
function pointerUnits(segments) {
  const result = [];
  for (const segment of segments) {
    result.push(47);
    for (const unit of segment) {
      if (unit === 126) result.push(126, 48);
      else if (unit === 47) result.push(126, 49);
      else result.push(unit);
    }
  }
  return result;
}
function segments(input, reject) {
  const values = array(input, JSON_SOURCE_QUERY_LIMITS.pointerCodeUnits, reject);
  let length = 0;
  return Object.freeze(values.map(value => {
    const units = array(value, JSON_SOURCE_QUERY_LIMITS.pointerCodeUnits, reject);
    length++;
    for (const unit of units) {
      if (!Number.isSafeInteger(unit) || unit < 0 || unit > 65535) reject();
      length += unit === 126 || unit === 47 ? 2 : 1;
    }
    if (length > JSON_SOURCE_QUERY_LIMITS.pointerCodeUnits) reject();
    return Object.freeze(units);
  }));
}
export function captureJsonSourceQueryRequest(input) {
  const value = record(input, ['protocolVersion', 'operation', 'content', 'queries'], invalid);
  if (value.protocolVersion !== 1 || value.operation !== 'jsonSource.locate') invalid();
  const content = contentText(value.content);
  const queries = array(value.queries, JSON_SOURCE_QUERY_LIMITS.queries, invalid).map(inputQuery => {
    const query = record(inputQuery, ['segments', 'nearest'], invalid);
    if (typeof query.nearest !== 'boolean') invalid();
    return Object.freeze({ segments: segments(query.segments, invalid), nearest: query.nearest });
  });
  return Object.freeze({ protocolVersion: 1, operation: 'jsonSource.locate', content, queries: Object.freeze(queries) });
}
const sameUnits = (left, right) => left.length === right.length && left.every((unit, index) => unit === right[index]);
const boundary = (text, index) => !(index > 0 && index < text.length
  && text.charCodeAt(index - 1) >= 0xd800 && text.charCodeAt(index - 1) <= 0xdbff
  && text.charCodeAt(index) >= 0xdc00 && text.charCodeAt(index) <= 0xdfff);
export function validateJsonSourceQueryReceipt(input, request) {
  const receipt = record(input, ['schemaVersion', 'locations'], unavailable);
  if (receipt.schemaVersion !== 1) unavailable();
  const locations = array(receipt.locations, JSON_SOURCE_QUERY_LIMITS.queries, unavailable);
  if (locations.length !== request.queries.length) unavailable();
  return Object.freeze({ schemaVersion: 1, locations: Object.freeze(locations.map((inputLocation, index) => {
    if (inputLocation === null) return null;
    const location = record(inputLocation, ['start', 'end', 'propertyPathUnits', 'exact'], unavailable);
    const units = array(location.propertyPathUnits, JSON_SOURCE_QUERY_LIMITS.pointerCodeUnits, unavailable);
    if (!Number.isSafeInteger(location.start) || !Number.isSafeInteger(location.end)
      || location.start < 0 || location.end <= location.start || location.end > request.content.length
      || !boundary(request.content, location.start) || !boundary(request.content, location.end)
      || typeof location.exact !== 'boolean' || units.some(unit => !Number.isSafeInteger(unit) || unit < 0 || unit > 65535)) unavailable();
    const query = request.queries[index], full = pointerUnits(query.segments);
    if (location.exact) {
      if (!sameUnits(units, full)) unavailable();
    } else if (!query.nearest || !['{', '['].includes(request.content[location.start])
      || !query.segments.some((_, count) => sameUnits(units, pointerUnits(query.segments.slice(0, count))))) unavailable();
    return Object.freeze({ start: location.start, end: location.end,
      propertyPathUnits: Object.freeze(units), exact: location.exact });
  })) });
}
export function captureJsonSourceBatchRequest(content, inputQueries) {
  content = contentText(content);
  const queries = array(inputQueries, JSON_SOURCE_QUERY_LIMITS.queries, invalid).map(inputQuery => {
    const query = record(inputQuery, ['propertyPath', 'nearest'], invalid), pointer = query.propertyPath;
    if (typeof pointer !== 'string' || pointer.length > JSON_SOURCE_QUERY_LIMITS.pointerCodeUnits
      || pointer !== '' && !pointer.startsWith('/') || /~(?:[^01]|$)/.test(pointer)
      || typeof query.nearest !== 'boolean') invalid();
    return { segments: pointer === '' ? [] : pointer.slice(1).split('/').map(part => codeUnits(part.replaceAll('~1', '/').replaceAll('~0', '~'))), nearest: query.nearest };
  });
  return captureJsonSourceQueryRequest({ protocolVersion: 1, operation: 'jsonSource.locate', content, queries });
}
