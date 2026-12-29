// Bind a template to the active field editor, independently of the UI and
// the source of the suggestions. Field ordinals identify duplicate labels.
import { serializeFieldDraft, fieldValueValid } from './field-changes.mjs';
import { createError, isRequestLimited } from './service-error.mjs';
import { isMediaValue, splitMediaText } from './media-format.mjs';

export const MAX_WORKLOAD_FIELDS = 8;
const invalid = () => createError(422, 'Choose editable scalar fields.', {}, 'leselang_workload_selection');
const stale = () => createError(409, 'Reopen the original field draft.', {}, 'leselang_handoff_stale');
const drift = () => createError(422, 'The draft would change the template structure.', {}, 'leselang_workload_structure');
const bytes = new TextEncoder();
const display = value => typeof value === 'string' && value.length <= 256 && bytes.encode(value).length <= 256
  && !/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(value);
// Text references can live inside an ordinary scalar, including in a
// dirty textarea. Media insertion and removal stay in the media editor.
const hasMedia = value => typeof value === 'string' && value.includes('!') && splitMediaText(value).some(isMediaValue);
export function workloadFieldAllowed(field) {
  return !field.mediaReference && !hasMedia(field.value) && ['string', 'number', 'boolean'].includes(field.kind)
    && display(field.group) && display(field.label) && Boolean(field.label.trim());
}

export function workloadValueValid(kind, value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 4096 && bytes.encode(value).length <= 4096
    && value === value.trim() && !/[\p{Cc}\p{Cs}\p{Zl}\p{Zp}]/u.test(value)
    && !hasMedia(value) && fieldValueValid({ kind }, value) && (kind !== 'number' || Number.isFinite(Number(value)));
}

function sameLayout(model, parsed, values) {
  return parsed?.format === model.format && parsed.layout === model.layout && parsed.omitted === model.omitted && parsed.fields?.length === model.fields.length
    && model.fields.every((field, index) => {
      const next = parsed.fields[index];
      // Bare text scalars are inferred on every parse. A blank shot number
      // can become a number. JSON and YAML keep the declared scalar type.
      return next && ['id', 'key', 'group', 'label', 'mediaReference'].every(key => field[key] === next[key])
        && (field.kind === next.kind || model.format === 'text' && field.kind === 'string')
        && next.value === values[index];
    });
}

export function bindWorkloadFields({ source, model, values, readFields, current, adopt, verifySource }) {
  if (typeof source !== 'string' || !Array.isArray(model?.fields) || !Array.isArray(values)
    || values.length !== model.fields.length || typeof readFields !== 'function' || typeof current !== 'function') throw invalid();
  const snapshot = Object.freeze(values.slice());
  const choices = Object.freeze(model.fields.map((field, index) => Object.freeze({
    index, group: field.group, label: field.label, kind: field.kind, value: snapshot[index],
    available: workloadFieldAllowed(field) && (snapshot[index] === field.value || !hasMedia(snapshot[index])),
  })));
  const bytes = serializeFieldDraft(source, model, snapshot);
  function selection(indices, named) {
    if (!Array.isArray(indices) || !indices.length || indices.length > MAX_WORKLOAD_FIELDS
      || new Set(indices).size !== indices.length) throw invalid();
    const order = named ? [...indices] : [...indices].sort((a, b) => a - b);
    const fields = Object.freeze(order.map((index, n) => {
      if (!Number.isInteger(index) || !choices[index]?.available) throw invalid();
      const { group, label, kind } = choices[index];
      return Object.freeze({ slot: 'f' + (n + 1), group, label, kind });
    }));
    const original = Object.freeze(order.map(index => snapshot[index]));
    let checked, spent = false;
    const owns = () => !spent && current() === true;
    const guard = signal => {
      signal?.throwIfAborted();
      if (!owns()) throw stale();
    };
    async function checkSource(signal) {
      guard(signal);
      if (verifySource && !await verifySource(signal)) {
        guard(signal);
        throw createError(409, 'Recheck the saved source.', {}, 'leselang_workload_source_changed');
      }
      guard(signal);
    }
    function verifyRule(parsed) {
      if (!named) return;
      if (!model.templateRules?.revision || parsed?.templateRules?.revision !== model.templateRules.revision) {
        throw createError(409, 'Reopen Fields to review the current template rule.', {}, 'leselang_template_changed');
      }
      if (order.some(i => !model.fields[i].rulePath || parsed.fields?.[i]?.kind !== model.fields[i].kind || parsed.fields[i].ruleAmbiguous
        || JSON.stringify(parsed.fields[i].rulePath) !== JSON.stringify(model.fields[i].rulePath))) throw drift();
    }
    async function inspect(signal) {
      // A rejected recheck must retire the previous preview as well.
      checked = undefined;
      guard(signal);
      const parsed = await readFields(bytes, signal);
      guard(signal);
      verifyRule(parsed);
      if (!sameLayout(model, parsed, snapshot)) throw stale();
      await checkSource(signal);
    }
    async function preview(replacements, signal, preserved = []) {
      checked = undefined;
      guard(signal);
      if (!Array.isArray(replacements) || replacements.length !== fields.length) throw invalid();
      const next = snapshot.slice();
      const changes = order.map((index, n) => {
        const value = replacements[n];
        // An author's untouched input may be empty or span several lines.
        // A protected slot must match this exact capture, even at adoption.
        if (preserved.includes(fields[n].slot) ? value !== original[n] : !workloadValueValid(fields[n].kind, value)) throw invalid();
        next[index] = value;
        return Object.freeze({ index, value });
      });
      const candidate = serializeFieldDraft(source, model, next);
      let parsed;
      try { parsed = await readFields(candidate, signal); }
      catch (error) {
        guard(signal);
        if (isRequestLimited(error)) throw error;
        if (error?.errorCode === 'leselang_handoff_stale') throw stale();
        throw drift();
      }
      guard(signal);
      verifyRule(parsed);
      if (!sameLayout(model, parsed, next)) throw drift();
      await checkSource(signal);
      checked = Object.freeze({ changes: Object.freeze(changes), candidate });
      return checked;
    }
    function apply(replacements) {
      if (!owns() || typeof adopt !== 'function' || !checked || !Array.isArray(replacements)
        || replacements.length !== fields.length || !checked.changes.every((change, n) => change.value === replacements[n])) return false;
      spent = true;
      return adopt(checked) === true;
    }
    return Object.freeze({ indices: Object.freeze(order), fields, original, inspect, preview, current: owns, adopt: apply });
  }
  return Object.freeze({ choices, select: indices => selection(indices, false),
    selectNamed: indices => selection(indices, true), current });
}
