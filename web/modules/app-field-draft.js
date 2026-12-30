import { fieldDraftParts, serializeFieldDraft } from '../../engine/field-changes.mjs';
import { joinSourceParts } from '../../engine/source-text.mjs';

export * from '../../engine/field-changes.mjs';

// A paragraph with an image or a second line leaves the short-section
// table. Keep its authored bytes, but keep the original text for surviving
// slots. Their numeric control IDs may have shifted. Check where each
// heading and body actually landed before remapping any of those IDs.
function sectionSubset(source, model, values, nextSource, nextModel) {
  if (model.layout !== 'sections' || !nextModel.fields.length || nextModel.fields.length >= model.fields.length) return;
  let copied = 0, offset = 0, shift = 0;
  const newline = source.match(/\r\n|\r|\n/)?.[0];
  const parts = [], previous = [];
  for (const [index, prior] of model.fields.entries()) {
    const value = values[index];
    if (prior.start < copied || prior.end < prior.start) return;
    // Include the following break in the same comparison. Clearing the
    // body can make an independent CR and LF adjacent in this fragment.
    const end = prior.end + (source.slice(prior.end, prior.end + 2).match(/^(?:\r\n|\r|\n)/)?.[0].length ?? 0);
    const part = source.slice(copied, end);
    const edited = joinSourceParts([source.slice(copied, prior.start), ...fieldDraftParts(source, model, prior, value, newline),
      source.slice(prior.end, end)]);
    if (!nextSource.startsWith(edited, offset)) return;
    const field = nextModel.fields[previous.length];
    if (prior.key === field?.key) {
      if (field.value !== value || field.start < offset || field.end > offset + edited.length) return;
      const prefix = value === prior.value ? 0 : prior.prefix?.length ?? 0;
      if (value && field.start !== offset + prior.start - copied + prefix) return;
      const original = { ...prior, id: field.id, start: prior.start + shift, end: prior.end + shift };
      previous.push({ index, field: original });
      parts.push(part);
    } else {
      parts.push(edited);
      shift += edited.length - part.length;
    }
    offset += edited.length;
    copied = end;
  }
  if (previous.length !== nextModel.fields.length || nextSource.slice(offset) !== source.slice(copied)) return;
  parts.push(source.slice(copied));
  return { previous, base: parts.join('') };
}

// Keep original scalar spellings and reset values. The new read always
// owns the field definitions and rules, even when controls can be kept.
export function restoreFieldDraft(source, model, values, nextSource, nextModel) {
  if (!model || model.format !== nextModel.format || model.layout !== nextModel.layout || !model.fields.length) return;
  const table = model.fields.length === nextModel.fields.length
    ? { previous: model.fields.map((field, index) => ({ field, index })), base: source }
    : sectionSubset(source, model, values, nextSource, nextModel);
  if (!table) return;
  const { previous, base: originalSource } = table;
  const fields = [], retained = [], parts = [];
  let copied = 0, shift = 0;
  for (const [index, field] of nextModel.fields.entries()) {
    const row = previous[index], prior = row.field;
    if (field.id !== prior.id || field.key !== prior.key || field.group !== prior.group || field.label !== prior.label) return;
    if (index && (prior.start < previous[index - 1].field.end || field.start < nextModel.fields[index - 1].end)) return;
    const start = prior.start + shift;
    if (field.kind === prior.kind && field.mediaReference === prior.mediaReference
      && field.mediaTypeFieldId === prior.mediaTypeFieldId && field.value === values[row.index]) {
      const original = { ...field, start, end: prior.end + shift, value: prior.value };
      for (const key of ['prefix', 'suffix']) {
        if (Object.hasOwn(prior, key)) original[key] = prior[key];
        else delete original[key];
      }
      fields.push(original);
      retained[index] = row.index;
    } else {
      // A changed reference kind or a normalized number needs a fresh
      // baseline. Splice only its scalar and move all later spans with it.
      const raw = nextSource.slice(field.start, field.end);
      parts.push(originalSource.slice(copied, prior.start), raw);
      copied = prior.end;
      fields.push({ ...field, start, end: start + raw.length });
      shift = start + raw.length - copied;
    }
  }
  const base = parts.length ? parts.join('') + originalSource.slice(copied) : originalSource;
  const restored = { ...nextModel, fields };
  if (serializeFieldDraft(base, restored, nextModel.fields.map(field => field.value)) !== nextSource) return;
  return { source: base, model: restored, retained };
}
