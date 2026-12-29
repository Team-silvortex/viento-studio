// Renderer- and transport-independent language service contract. Positions in
// the authoring surface are 1-based UTF-16. Providers use offsets into the
// displayed (LF, signature removed) document. Ranges always exclude the end.
import { exact } from './source-contract.mjs';
import { sourceError, SOURCE_LIMITS } from './source-limits.mjs';
import { createSourceLineIndex } from './source-position.mjs';
import { checkSourceText, displaySource, joinSourceParts, sourceFormat } from './source-text.mjs';

export const LANGUAGE_LIMITS = Object.freeze({ documents: 256, bytes: 8 * SOURCE_LIMITS.sourceBytes,
  items: 256, label: 512, edits: 4096, timeoutMs: 15000 });
export const languageActions = Object.freeze(['symbols', 'definition', 'diagnostics', 'format']);
export const invalidLanguageResult = () => sourceError('workspace_language_invalid', 422);
const invalid = () => sourceError('workspace_request_invalid', 400);

export function captureLanguageQuery(query) {
  exact(query, ['index', 'action', 'line', 'column']);
  const { index, action, line, column } = query;
  if (!Number.isSafeInteger(index) || index < 0 || index >= SOURCE_LIMITS.files || !languageActions.includes(action)
    || ![line, column].every(n => Number.isSafeInteger(n) && n >= 1 && n <= SOURCE_LIMITS.sourceBytes + 1)) throw invalid();
  return Object.freeze({ index, action, line, column });
}

export function languageExtension(path) {
  return /\.([a-z0-9]+)$/i.exec(path)?.[1].toLowerCase() ?? '';
}

// Build an immutable dispatch table at composition time. An explicit provider
// replaces a fallback only for the actions it actually implements.
export function languageRegistry(providers) {
  const table = new Map();
  for (const { id, languages, actions, related = [], analyze } of providers) {
    if (!/^[\w.-]{1,64}$/.test(id) || typeof analyze !== 'function' || !actions.length
      || [...actions, ...related].some(action => !languageActions.includes(action))) throw invalid();
    const types = Object.freeze({ ...languages });
    for (const [extension, languageId] of Object.entries(types)) {
      if (!/^[a-z0-9]+$/.test(extension) || !/^[\w.+-]{1,48}$/.test(languageId)) throw invalid();
      for (const action of actions) {
        table.set(extension + ':' + action, Object.freeze({ extension, languageId, action, id,
          types, analyze, related: related.includes(action) }));
      }
    }
  }
  const catalog = Object.freeze([...table.values()].map(({ extension, languageId, action, id }) =>
    Object.freeze({ extension, languageId, action, provider: id })));
  return Object.freeze({ catalog, resolve: (path, action) => table.get(languageExtension(path) + ':' + action) });
}

export function languageUri(reviewId, path) {
  return 'viento-source://' + reviewId + '/' + path.split('/').map(encodeURIComponent).join('/');
}

export function languageCoordinates(text) {
  const lines = createSourceLineIndex(text, { skipBom: false });
  function position(offset) {
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > text.length || /[\udc00-\udfff]/.test(text.charAt(offset))) {
      throw invalidLanguageResult();
    }
    return lines.position(offset);
  }
  function offset({ line, column } = {}) {
    if (!Number.isSafeInteger(line) || line < 1 || line > lines.lineCount || !Number.isSafeInteger(column) || column < 1) {
      throw invalid();
    }
    const { start, end } = lines.lineRange(line);
    const at = start + column - 1;
    if (at > end || /[\udc00-\udfff]/.test(text.charAt(at))) throw invalid();
    return at;
  }
  return { position, offset };
}

export function languageItems(items, documents, action) {
  if (!Array.isArray(items)) throw invalidLanguageResult();
  const coordinates = new Map();
  const rows = [];
  for (const item of items.slice(0, LANGUAGE_LIMITS.items)) {
    const { index, start, end, label, severity } = item ?? {};
    const doc = documents.get(index);
    if (!doc || end < start || typeof label !== 'string' || !label.trim() || /[\0\ud800-\udfff]/u.test(label)
      || (action === 'diagnostics' ? !['error', 'warning', 'info', 'hint'].includes(severity) : severity !== undefined)) {
      throw invalidLanguageResult();
    }
    if (!coordinates.has(index)) coordinates.set(index, languageCoordinates(doc.text));
    const { position } = coordinates.get(index);
    const range = { start: position(start), end: position(end) };
    const short = label.slice(0, LANGUAGE_LIMITS.label).replace(/[\ud800-\udbff]$/, '');
    rows.push({ id: rows.length, index, path: doc.path, uri: doc.uri, version: doc.version, range, length: end - start,
      label: short.replace(/[\x00-\x1f\x7f]+/g, ' '), ...severity && { severity } });
  }
  return { items: rows, truncated: items.length > rows.length };
}

// Formatting is the only edit port. It has no path, file-operation, command
// or cross-document fields. Splice the exact saved/draft bytes so untouched
// line separators survive multiple non-contiguous changes.
export function formatLanguageDocument(original, edits) {
  if (!Array.isArray(edits) || edits.length > LANGUAGE_LIMITS.edits) throw invalidLanguageResult();
  const text = displaySource(original), { bom, first } = sourceFormat(original);
  const { position } = languageCoordinates(text);
  const parts = [original.slice(0, Number(bom))];
  let cursor = 0, raw = Number(bom), size = 0, previous = -1;
  const advance = target => {
    while (cursor < target) {
      if (original[raw] === '\r' && original[raw + 1] === '\n') raw++;
      raw++;
      cursor++;
    }
  };
  for (const edit of [...edits].sort((a, b) => a?.start - b?.start)) {
    try { exact(edit, ['start', 'end', 'text']); } catch { throw invalidLanguageResult(); }
    const { start, end, text: insert } = edit;
    position(start);
    position(end);
    if (start < cursor || start === previous || end < start || typeof insert !== 'string'
      || (size += insert.length) > SOURCE_LIMITS.sourceBytes || /[\0\ud800-\udfff]/u.test(insert)) throw invalidLanguageResult();
    previous = start;
    const from = raw;
    advance(start);
    parts.push(original.slice(from, raw));
    const replaced = raw;
    advance(end);
    const normalized = insert.replace(/\r\n?/g, '\n');
    parts.push(normalized === text.slice(start, end) ? original.slice(replaced, raw) : normalized.replace(/\n/g, first));
  }
  parts.push(original.slice(raw));
  return checkSourceText(joinSourceParts(parts));
}
