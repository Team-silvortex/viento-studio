import { normalizeDocumentVersion } from './document-contract.mjs';
import { getSourcePath } from './editor-workspace.mjs';
import { normalizeLabel, normalizeValue, toDisplayValue } from './document-display-values.mjs';

// Preserve the row reference used by the source and conflict readers. A
// replacement index starts with fresh view state, even if its paths repeat.
export function normalizeDocFromIndex(doc) {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return null;
  doc.meta ||= {};
  doc.sourcePath = getSourcePath(doc);
  doc.fields ||= {};
  doc.parser ||= {};
  for (const key of ['sections', 'outline', 'blocks', 'heroSkills']) {
    if (!Array.isArray(doc[key])) doc[key] = [];
  }
  for (const key of ['_searchText', '_heroImagesOrdered', '_sourceRenderedText',
    '_contentRenderMode', '_contentDedupeKeys', '_contentDedupeValues']) delete doc[key];
  doc._sourceVersion = normalizeDocumentVersion(doc._sourceVersion || doc.lastModified || doc._sourceLastModified || '');
  doc._sourceLastModified ||= doc.lastModified || '';
  return doc;
}

const fingerprint = value => normalizeValue(value).replace(/\r\n|\r/g, '\n');

// Suppress only the values already represented by a card. Repeated lines
// within the author's own text are meaningful in dialogue and screenplays.
export function documentBody(doc) {
  if (typeof doc._sourceRenderedText === 'string') return { kind: 'source', text: doc._sourceRenderedText };
  const renderMode = doc._contentRenderMode || 'hybrid';
  if (renderMode === 'card-only') return { kind: 'hidden' };

  const dedupeKeys = new Set(['_header', ...(doc._contentDedupeKeys || [])]);
  const dedupeText = new Set();
  function include(key, value) {
    if (dedupeKeys.has(key) || dedupeKeys.has(normalizeLabel(key))) {
      const text = fingerprint(toDisplayValue(value));
      if (text) dedupeText.add(text);
    }
  }
  for (const [key, value] of Object.entries(doc.fields || {})) include(key, value);
  for (const item of doc.sections || []) if (item?.key) include(item.key, item.value);
  for (const value of doc._contentDedupeValues || []) dedupeText.add(fingerprint(value));

  if (doc.blocks?.length) return { kind: 'blocks', blocks: doc.blocks, options: { renderMode, dedupeKeys, dedupeText } };
  const text = typeof doc.content === 'string' ? doc.content : '';
  const paragraphs = text.replace(/\r\n|\r/g, '\n').split(/\n{2,}/).map(value => value.trim())
    .filter(value => value && !dedupeText.has(fingerprint(value)));
  return { kind: 'plain', paragraphs };
}
