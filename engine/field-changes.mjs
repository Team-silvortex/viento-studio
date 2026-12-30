import { serializeSourceDraft } from './source-draft.mjs';
import { joinSourceParts } from './source-text.mjs';

export function fieldValueValid(field, value) {
  if (value === field.value || field.kind === 'string') return true;
  if (field.kind === 'boolean') return value === 'true' || value === 'false';
  return /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(value.trim());
}

// Project one scalar with the newline convention of the whole document.
// The editor can match a section to its new range without reparsing a
// fragment under a different newline convention.
export function fieldDraftParts(source, model, field, value, newline) {
  if (value === field.value) return [source.slice(field.start, field.end)];
  const text = model.format === 'text' ? serializeSourceDraft(source.slice(field.start, field.end), value, newline)
    : field.kind === 'string' ? JSON.stringify(value) : value.trim();
  return [model.layout === 'sections' ? field.prefix : '', text, field.suffix];
}

export function serializeFieldDraft(source, model, values) {
  // Use original offsets even when the table groups rows out of source order.
  const patches = model.fields.map((field, index) => ({ field, value: values[index] ?? field.value }))
    .filter(({ field, value }) => value !== field.value).sort((a, b) => a.field.start - b.field.start);
  if (!patches.length) return source;
  const parts = [], newline = source.match(/\r\n|\r|\n/)?.[0];
  let offset = 0;
  for (const { field, value } of patches) {
    parts.push(source.slice(offset, field.start));
    parts.push(...fieldDraftParts(source, model, field, value, newline));
    offset = field.end;
  }
  parts.push(source.slice(offset));
  // Clearing a field can bring a standalone CR next to an independent LF.
  return joinSourceParts(parts);
}
