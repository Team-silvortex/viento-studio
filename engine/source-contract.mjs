import { SOURCE_LIMITS, sourceError } from './source-limits.mjs';
import { checkSourceText } from './source-text.mjs';

// The same closed vocabulary feeds the typed host registry and UI calls.
export const SOURCE_LANGUAGE = Object.freeze({
  namespace: 'source', fileScope: 'source-file', searchScope: 'source-search', info: 'info', page: 'page',
});

export const WORKSPACE_LIMITS = Object.freeze({
  files: 32, bytes: 4 * SOURCE_LIMITS.sourceBytes, hits: 500,
  query: 256, path: 256, replacement: 4096,
});
const invalid = () => sourceError('workspace_request_invalid', 400);
export const tooMany = () => sourceError('workspace_batch_limit');
export const expired = () => sourceError('workspace_search_expired', 409);
export function exact(request, names) {
  if (!request || typeof request !== 'object' || Array.isArray(request)
    || Reflect.ownKeys(request).length !== names.length
    || names.some(name => !Object.hasOwn(Object.getOwnPropertyDescriptor(request, name) ?? {}, 'value'))) throw invalid();
}
function singleLine(text, max) {
  if (typeof text !== 'string' || text.length > max || /[\0\r\n\ud800-\udfff]/u.test(text)) throw invalid();
  return text;
}
export function captureQuery(query) {
  exact(query, ['text', 'path', 'matchCase', 'wholeWord']);
  const { text, path, matchCase, wholeWord } = query;
  if (!text || typeof matchCase !== 'boolean' || typeof wholeWord !== 'boolean') throw invalid();
  return Object.freeze({ text: singleLine(text, WORKSPACE_LIMITS.query), path: singleLine(path, WORKSPACE_LIMITS.path),
    matchCase, wholeWord });
}
export function captureSelection(ids, count) {
  if (!Array.isArray(ids) || !ids.length || ids.length > count) throw invalid();
  const unique = new Set();
  for (const id of ids) {
    if (!Number.isSafeInteger(id) || id < 0 || id >= count || unique.has(id)) throw invalid();
    unique.add(id);
  }
  return [...unique].sort((a, b) => a - b);
}
export const captureReplacement = text => singleLine(text, WORKSPACE_LIMITS.replacement);

// Validate and copy before the first await. The budget applies to both
// versions so a saved set can later be restored through the same contract.
export function captureDrafts(project, drafts, { empty = false } = {}) {
  if (!Array.isArray(drafts) || !empty && !drafts.length) throw invalid();
  if (drafts.length > WORKSPACE_LIMITS.files) throw tooMany();
  const encoder = new TextEncoder(), copies = new Map();
  let previous = 0, proposed = 0;
  for (const draft of drafts) {
    exact(draft, ['index', 'content']);
    const { index, content } = draft;
    if (!Number.isSafeInteger(index) || !project.files[index]?.readable) throw sourceError('workspace_edit_forbidden', 403);
    if (copies.has(index)) throw invalid();
    previous += project.files[index].bytes;
    proposed += encoder.encode(checkSourceText(content)).length;
    if (Math.max(previous, proposed) > WORKSPACE_LIMITS.bytes) throw tooMany();
    copies.set(index, content);
  }
  return new Map([...copies].sort(([a], [b]) => a - b));
}
