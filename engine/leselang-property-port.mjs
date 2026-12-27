// The World view receives one narrow draft factory. It cannot request a
// different operation, call the model directly or use the console's apply port.
import { createPropertyHarness } from './leselang-property-harness.mjs';
import { leselangError } from './leselang-values.mjs';

export function createPropertyDraftPort({ enabled, getContext, request, requestModel }) {
  if (typeof getContext !== 'function' || typeof request !== 'function') return null;
  if (requestModel !== undefined && typeof requestModel !== 'function') throw TypeError('Invalid model adapter.');
  const owner = () => {
    if (!enabled()) return null;
    const context = getContext();
    return context?.editable === true && context.available === true && !context.dirty && !context.creating && !context.busy
      ? context.sourceToken ?? null : null;
  };
  return Object.freeze({
    mode: requestModel ? 'model' : 'manual',
    available: () => owner() !== null,
    create({ target, goal, allowObservation, allowRepair, current, manual, onCard, onEvent }) {
      const token = owner();
      if (token === null || current() !== true) throw leselangError('leselang_editor_unavailable', 'The field is unavailable.', 409);
      const owns = () => token === owner() && current() === true;
      const driver = requestModel ?? manual;
      if (typeof driver !== 'function') throw TypeError('A model driver or manual replay is required.');
      return createPropertyHarness({
        target, goal, allowDraft: true, allowObservation, allowRepair, onEvent, current: owns,
        request(card, options) {
          onCard?.(card);
          if (!owns() || options.signal.aborted) throw Error('The editor changed before dispatch.');
          return driver(card, options);
        },
        timeoutMs: requestModel ? 120000 : 600000,
        control: (command, options) => request({ ...command, action: 'run' }, options),
      });
    },
  });
}
