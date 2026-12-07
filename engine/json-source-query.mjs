// Narrow synchronous carrier for Rust source-location queries. This module owns
// no source cache, World snapshot, editor state or author publication authority.
import { dispatchStudioCoreJsonSourceQuery, getStudioCoreJsonSourceQueryMetadata } from './studio-core.mjs';
import { captureJsonSourceBatchRequest, validateJsonSourceQueryReceipt } from './json-source-query-contract.mjs';
export { JSON_SOURCE_QUERY_LIMITS, captureJsonSourceBatchRequest, captureJsonSourceQueryRequest,
  validateJsonSourceQueryReceipt } from './json-source-query-contract.mjs';

export function getJsonSourceQueryMetadata() {
  return getStudioCoreJsonSourceQueryMetadata();
}
export function locateJsonSourceBatch(content, queries) {
  const request = captureJsonSourceBatchRequest(content, queries);
  const receipt = validateJsonSourceQueryReceipt(dispatchStudioCoreJsonSourceQuery(request), request);
  return Object.freeze(receipt.locations.map(location => location === null ? null : Object.freeze({
    start: location.start, end: location.end, encoding: 'utf-16',
    propertyPath: String.fromCharCode(...location.propertyPathUnits), exact: location.exact,
  })));
}
