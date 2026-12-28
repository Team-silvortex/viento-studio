// The World view receives one narrow draft factory. It cannot request a
// different operation, call the model directly or use the console's apply port.
import { createDiscussionHarness } from './leselang-assistant.mjs';
import { createPropertyHarness } from './leselang-property-harness.mjs';
import { leselangError } from './leselang-values.mjs';
import { assistantModelLabel } from './leselang-model-port.mjs';

export function createPropertyDraftPort(options) { return createDraftPort(options, createPropertyHarness); }
export function createDiscussionPort(options) { return createDraftPort(options, createDiscussionHarness); }

export function createDraftPort({ enabled, getContext, request, requestModel, modelLabel, modelCatalog, canBindInputs }, visit) {
  const discussion = visit === createDiscussionHarness;
  if (typeof getContext !== 'function' || typeof request !== 'function') return null;
  if (modelCatalog && requestModel !== undefined) throw TypeError('Ambiguous model configuration.');
  if (requestModel !== undefined && typeof requestModel !== 'function') throw TypeError('Invalid model adapter.');
  // A host may name its transport for the author's consent. Neither the
  // document nor the provider's reply can set the destination shown here.
  if (modelLabel !== undefined && !requestModel) throw TypeError('Invalid model label.');
  const owner = () => {
    if (!enabled()) return null;
    const context = getContext();
    return context?.available === true && (discussion || context.editable === true) && !context.dirty && !context.creating && !context.busy
      ? context.sourceToken ?? null : null;
  };
  return Object.freeze({
    mode: requestModel ? 'model' : 'manual',
    ...(modelCatalog ? { models: modelCatalog.choices } : {}),
    ...(modelLabel === undefined ? {} : { modelLabel: assistantModelLabel(modelLabel) }),
    available: () => owner() !== null,
    ...(discussion ? { enabled, owner } : {}),
    ...(canBindInputs ? { canBindInputs } : {}),
    create({ target, workload, localInputs = false, goal, quote, modelKey = '', allowObservation, allowRepair, current, manual, onCard, onEvent }) {
      const token = owner();
      if (token === null || current() !== true) throw leselangError('leselang_editor_unavailable', 'The field is unavailable.', 409);
      if (localInputs && canBindInputs?.() !== true) throw leselangError('leselang_workload_forbidden', 'Local inputs are unavailable.', 403);
      const owns = () => token === owner() && current() === true && (!localInputs || canBindInputs?.() === true);
      // Bind once for the complete turn, including any read and correction.
      const selected = modelKey === '' ? requestModel : modelCatalog?.resolve(modelKey).requestModel;
      if (modelKey !== '' && !selected) throw TypeError('An available model is required.');
      const driver = selected ?? manual;
      if (typeof driver !== 'function') throw TypeError('A model driver or manual replay is required.');
      return visit({
        target, workload, localInputs, goal, quote, ...(discussion ? { allowReply: true } : { allowDraft: true }),
        allowObservation, allowRepair, onEvent, current: owns,
        request(card, options) {
          onCard?.(card);
          if (!owns() || options.signal.aborted) throw Error('The editor changed before dispatch.');
          return driver(card, options);
        },
        timeoutMs: selected ? 120000 : 600000,
        control: (command, options) => request({ ...command, action: 'run' }, options),
      });
    },
  });
}
