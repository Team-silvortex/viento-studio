// Named slots survive edits to the surrounding document. Paths are segments
// from the parser, never flattened UI labels, mutable ordinals or array offsets.
import { freezeSlots, pathValid, validateTemplateRules } from './template-rules.mjs';
import { workloadFieldAllowed } from './workload-fields.mjs';
import { leselangError } from './leselang-values.mjs';

const key = path => JSON.stringify(path);
export const ruleFormat = model => model.layout === 'sections' ? 'sections' : model.format;

// Check uniqueness before filtering unavailable fields. A duplicate must
// never become selectable because one occurrence contains a media reference.
export function templateSlots(model, choices) {
  const counts = new Map();
  for (const { rulePath } of model.fields) {
    if (rulePath) counts.set(key(rulePath), (counts.get(key(rulePath)) ?? 0) + 1);
  }
  return model.fields.map((field, index) => {
    if (!pathValid(field.rulePath)) return null;
    const { rulePath: path, kind } = field;
    const issue = field.ruleAmbiguous || counts.get(key(path)) !== 1 ? 'ambiguous'
      : !(choices ? choices[index].available : workloadFieldAllowed(field)) ? 'unavailable' : '';
    return Object.freeze({ path: Object.freeze([...path]), kind, index, issue });
  });
}

export function matchTemplateRule(rule, format, fields) {
  if (rule.format !== format) return { issue: 'format' };
  const indices = [];
  for (const [n, slot] of rule.slots.entries()) {
    const field = fields.find(field => field && key(field.path) === key(slot.path));
    const issue = !field ? 'missing' : field.issue || (field.kind !== slot.kind ? 'kind' : '');
    if (issue) return { issue, slot: 'f' + (n + 1) };
    indices.push(field.index);
  }
  return { indices: Object.freeze(indices) };
}

// Only copy the program and its selectors to the template editor. In
// particular the values, receipts and run permissions stay in the draft.
export function portableRule(model, binding) {
  const fields = templateSlots(model);
  const slots = [];
  for (const i of binding.indices) {
    const field = fields[i];
    if (!field || field.issue) return null;
    slots.push(Object.freeze({ path: field.path, kind: field.kind }));
  }
  return Object.freeze({ format: ruleFormat(model), slots: Object.freeze(slots), source: binding.source });
}

// Resolve once against the mounted revision, then again for every settled
// edit. The ordered f1…f8 signature belongs to the rule, not file order.
export function bindTemplateRules(model, draft) {
  const catalog = model.templateRules;
  if (!catalog?.revision || !catalog.rules?.length) return;
  validateTemplateRules(catalog.rules);
  const slots = templateSlots(model, draft.choices);
  const entries = catalog.rules.map(rule => Object.freeze({
    ...rule, slots: freezeSlots(rule.slots),
    ...matchTemplateRule(rule, ruleFormat(model), slots),
  }));
  function select(id) {
    const entry = entries.find(rule => rule.id === id);
    if (!entry?.indices) throw leselangError('leselang_template_slots', 'Check the template slot mapping.', 422);
    return draft.selectNamed(entry.indices);
  }
  function binding(id) {
    const { indices, fields } = select(id);
    const { source, label } = entries.find(rule => rule.id === id);
    return Object.freeze({ source, indices, fields, template: Object.freeze({ id, label, revision: catalog.revision }) });
  }
  return Object.freeze({ entries: Object.freeze(entries), select, binding });
}
