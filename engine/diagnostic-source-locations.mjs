// Range enrichment is separate from diagnostic meaning and publication. The
// small native contract does not reduce the existing generic parser's limits.
import { locateJsonSourceBatch, getJsonSourceQueryMetadata, JSON_SOURCE_QUERY_LIMITS } from './json-source-query.mjs';
import { parseJsonSource, locateJsonSource } from './json-source.mjs';
const encoder = new TextEncoder();
const wellFormed = value => !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(value);

export function captureDiagnosticSourceRanges(content, pointers) {
  if (typeof content !== 'string' || !Array.isArray(pointers)) throw new TypeError('Diagnostic source ranges require text and pointers.');
  const native = content.length <= JSON_SOURCE_QUERY_LIMITS.contentBytes && wellFormed(content)
    && encoder.encode(content).length <= JSON_SOURCE_QUERY_LIMITS.contentBytes
    && pointers.every(path => typeof path === 'string' && path.length <= JSON_SOURCE_QUERY_LIMITS.pointerCodeUnits
      && (path === '' || path.startsWith('/')) && !/~(?:[^01]|$)/.test(path))
    && getJsonSourceQueryMetadata().ready;
  if (!native) {
    const parsed = parseJsonSource(content);
    return { backend: 'legacy-js', locations: pointers.map(path => locateJsonSource(parsed, path, { nearest: true })) };
  }
  const locations = [];
  try {
    // A smaller page also leaves room for JSON escaping in the unchanged 1MiB
    // core ABI. This is not a cap on the number of diagnostics in a document.
    for (let offset = 0; offset < pointers.length; offset += 32) {
      locations.push(...locateJsonSourceBatch(content, pointers.slice(offset, offset + 32).map(propertyPath => ({ propertyPath, nearest: true }))));
    }
  } catch (error) {
    // Invalid/ambiguous source has no navigable tokens, as in the old parser.
    // A failed native carrier is observable; never silently retry its work in JS.
    if (error.errorCode !== 'json_source_query_invalid') throw error;
    return { backend: 'rust-wasm', locations: pointers.map(() => null) };
  }
  return { backend: 'rust-wasm', locations };
}

export function attachSavedDiagnosticLocations(diagnostics, documents, objectIds) {
  const eligible = objectIds === undefined ? null : new Set(objectIds), groups = new Map(), result = [...diagnostics];
  for (let index = 0; index < diagnostics.length; index++) {
    const item = diagnostics[index];
    if (eligible && !eligible.has(item.objectId)) continue;
    const document = documents.find(source => source.record?.id === item.objectId && source.sourcePath === item.sourcePath);
    if (!document || typeof document.content !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(document.sourceRevision || '')
      || item.sourceRevision !== undefined && item.sourceRevision !== document.sourceRevision) continue;
    result[index] = { ...item, sourceRevision: document.sourceRevision,
      ...(item.sourceRange ? { sourceRange: { ...item.sourceRange } } : {}) };
    if (!document.sourcePath.toLowerCase().endsWith('.json') || typeof item.propertyPath !== 'string') continue;
    if (!groups.has(document)) groups.set(document, []);
    groups.get(document).push(index);
  }
  for (const [document, indexes] of groups) {
    const { locations } = captureDiagnosticSourceRanges(document.content, indexes.map(index => diagnostics[index].propertyPath));
    indexes.forEach((index, offset) => { if (locations[offset]) result[index] = { ...result[index], sourceRange: { ...locations[offset] } }; });
  }
  return result;
}
