import { normalizeDocumentVersion } from './document-contract.mjs';
import { normalizeValue, toDisplayValue } from './document-display-values.mjs';
import { canonicalizeSourcePath, getSourcePath } from './editor-workspace.mjs';

// A preview can use the display index. Only a source reply or a verified
// save supplies a write revision. Never pair new bytes with an index date.
export function readSourceReply(payload, path) {
  if (typeof payload?.content !== 'string' || payload.ok === false || payload.path !== undefined
    && (typeof payload.path !== 'string' || canonicalizeSourcePath(payload.path) !== canonicalizeSourcePath(path))) return null;
  return Object.freeze({
    content: payload.content, version: normalizeDocumentVersion(payload.version),
    lastModified: typeof payload.lastModified === 'string' ? payload.lastModified : '',
  });
}

export function cacheEditorSource(doc, info, { render = false } = {}) {
  const path = getSourcePath(doc);
  // Only compare actual reads of this file. Index summaries can legitimately
  // differ from the original, even when no author has touched it.
  const changed = doc._editorSource === path && typeof doc._sourceCachedText === 'string'
    && doc._sourceCachedText !== info.content;
  doc._editorSource = path;
  doc._sourceCachedText = info.content;
  doc._sourceVersion = info.version;
  doc._sourceLastModified = info.lastModified || '';
  // A successful Save can temporarily override the displayed catalog body.
  // A later read must refresh that override without flattening normal cards.
  if (render || changed || typeof doc._sourceRenderedText === 'string') doc._sourceRenderedText = info.content;
}

export function forgetEditorSource(doc) {
  for (const key of ['_editorSource', '_sourceCachedText', '_sourceVersion', '_sourceLastModified', '_sourceRenderedText']) delete doc[key];
}

// Rebuilding B can return A's unchanged, older index entry. Keep only
// the confirmed reading view for that row. Its next selection must still
// fetch the source and a fresh write revision from the current workspace.
export function retainSourceDisplay(doc, previous) {
  if (typeof previous?._sourceRenderedText !== 'string' || previous._sourceRenderedText === doc.content
    || previous.id !== doc.id || previous.category !== doc.category
    || previous.content !== doc.content || previous.lastModified !== doc.lastModified) return;
  doc._sourceRenderedText = previous._sourceRenderedText;
}

export function editorSourcePreview(doc) {
  if (typeof doc._sourceCachedText === 'string') return doc._sourceCachedText;
  return typeof doc._sourceRenderedText === 'string' ? doc._sourceRenderedText : getEditableFallbackContent(doc);
}

export function getEditableFallbackContent(doc) {
  if (typeof doc?.content === 'string') {
    return doc.content;
  }

  if (Array.isArray(doc?.sections) && doc.sections.length > 0) {
    return doc.sections
      .map((item) => `${normalizeValue(item?.key ?? '')}: ${toDisplayValue(item?.value)}`.trim())
      .filter(Boolean)
      .join('\n\n');
  }

  if (Array.isArray(doc?.blocks) && doc.blocks.length > 0) {
    return doc.blocks
      .map((block) => {
        if (!block || typeof block !== 'object') {
          return '';
        }
        if (block.type === 'paragraph' || block.type === 'heading') {
          return normalizeValue(block.text || block.title || '');
        }
        if (block.type === 'json') {
          return JSON.stringify(block.value, null, 2);
        }
        if (block.type === 'code') return block.value ?? '';
        if (block.type === 'table' && Array.isArray(block.rows)) {
          return JSON.stringify(block.rows, null, 2);
        }
        if (block.type === 'list' && Array.isArray(block.items)) {
          return block.items.map(toDisplayValue).join('\n');
        }
        if (block.type === 'kv' && block.key) {
          return `${block.key}: ${toDisplayValue(block.value)}`;
        }
        return '';
      })
      .filter(Boolean)
      .join('\n\n');
  }

  return '';
}
