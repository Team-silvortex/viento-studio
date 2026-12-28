import { bindWorkloadFields } from './workload-fields.mjs';
import { bindTemplateRules } from './template-rule-binding.mjs';
import { validateTemplateRules } from './template-rules.mjs';
import { canonicalJson } from './canonical-json.mjs';
import { workloadInspection } from './leselang-workload-inspection.mjs';
import { leselangError } from './leselang-values.mjs';

const forbidden = () => leselangError('leselang_workload_forbidden', 'Grant a local template preview.', 403);
const stale = () => leselangError('leselang_template_changed', 'Check the current template and rule.', 409);

// Single visit used by the editor's sample and the CLI. There is no adopt,
// save, model, follow-up or automatic repair port.
export async function previewTemplateRule({ catalog, id, allowDraft, localInputs, signal, control }) {
  signal?.throwIfAborted();
  if (allowDraft !== true || localInputs !== true) throw forbidden();
  const entry = catalog?.entries.find(item => item.id === id);
  if (!entry) throw leselangError('leselang_template_missing', 'No such rule on this document type.', 404);
  const workload = catalog.select(id);
  const visit = workloadInspection({ workload, allowDraft, localInputs, control });
  await visit.inspect(signal);
  const checked = await visit.check(entry.source, { signal });
  signal?.throwIfAborted();
  const result = checked.phase === 'keep' ? { phase: 'keep', note: checked.note } : { phase: 'review', values: checked.values };
  return { fields: workload.fields, original: workload.original, result };
}

// The form can change while its sample parses or while the worker drains.
// Capture its identity before the first await and recheck at each boundary.
export function createTemplateTrialPort({ enabled, getContext, request }) {
  let generation = 0;
  function permitted(context) {
    return enabled() === true && context?.available === true && context.editable === true
      && !context.busy && !context.dirty && !context.creating && context.sourceToken != null;
  }
  const available = () => permitted(getContext());
  async function run({ workspaceId, typeId, rule, source, parse, current, allowDraft, localInputs, signal }) {
    const owner = getContext();
    if (!permitted(owner) || allowDraft !== true || localInputs !== true) throw forbidden();
    validateTemplateRules([rule]);
    const definition = canonicalJson([rule]), token = owner.sourceToken, start = ++generation;
    function guard() {
      signal?.throwIfAborted();
      const next = getContext();
      if (!permitted(next)) throw forbidden();
      if (!workspaceId || !typeId || token !== next.sourceToken || generation !== start || current() !== true) throw stale();
    }
    async function read(content) {
      guard();
      const model = await parse(content, signal);
      guard();
      const catalog = model?.templateRules;
      if (catalog?.workspaceId !== workspaceId || catalog?.typeId !== typeId || canonicalJson(catalog?.rules) !== definition) throw stale();
      return model;
    }
    const model = await read(source);
    const draft = bindWorkloadFields({ source, model, values: model.fields.map(field => field.value),
      current: () => { guard(); return true; },
      readFields: content => content === source ? model : read(content),
    });
    const checked = await previewTemplateRule({ catalog: bindTemplateRules(model, draft), id: rule.id,
      allowDraft, localInputs, signal, control(command, options) {
        guard();
        return request({ ...command, action: 'run' }, options);
      } });
    guard();
    return checked;
  }
  return Object.freeze({ available, run, refresh() { if (!available()) generation++; } });
}
