// A host supplies code. A picker receives inert names and opaque, qualified
// choices. Neither a workload nor a model program participates in routing.
import { captureLeselangRecord } from './leselang-values.mjs';
import { assistantModelLabel } from './leselang-model-port.mjs';

const invalid = () => { throw TypeError('Invalid assistant model registration.'); };
const identifier = value => {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(value)) invalid();
  return value;
};
const capture = (value, keys) => {
  try { return captureLeselangRecord(value, keys); } catch { invalid(); }
};
function list(items, max, map) {
  if (!Array.isArray(items) || !items.length || items.length > max || Reflect.ownKeys(items).length !== items.length + 1) invalid();
  const ids = new Set(), labels = new Set();
  return Object.freeze(Array.from({ length: items.length }, (_, index) => {
    const slot = Object.getOwnPropertyDescriptor(items, String(index));
    if (!slot?.enumerable || !Object.hasOwn(slot, 'value')) invalid();
    const row = map(slot.value);
    if (ids.has(row.id) || labels.has(row.label)) invalid();
    ids.add(row.id); labels.add(row.label);
    return row;
  }));
}

export function createAssistantModels(modelProviders) {
  const drivers = new Map(), destinations = new Set();
  const providers = list(modelProviders, 24, raw => {
    const provider = capture(raw, ['id', 'label', 'models']);
    const id = identifier(provider.id), label = assistantModelLabel(provider.label);
    const models = list(provider.models, 64, entry => {
      const model = capture(entry, ['id', 'label', 'requestModel']);
      const name = assistantModelLabel(model.label);
      const key = id + '/' + identifier(model.id);
      const destination = assistantModelLabel(label + ' · ' + name);
      if (typeof model.requestModel !== 'function' || drivers.has(key) || destinations.has(destination)
        || drivers.size >= 128) invalid();
      destinations.add(destination);
      drivers.set(key, Object.freeze({ modelLabel: destination, requestModel: model.requestModel }));
      return Object.freeze({ id: model.id, label: name });
    });
    return Object.freeze({ id, label, models });
  });
  const choices = Object.freeze(providers.flatMap(provider => provider.models.map(model => Object.freeze({
    key: provider.id + '/' + model.id, provider: provider.label, label: model.label,
    destination: provider.label + ' · ' + model.label,
  }))));
  function resolve(key) {
    if (!drivers.has(key)) throw TypeError('Choose an available assistant model.');
    return drivers.get(key);
  }
  return Object.freeze({ providers, choices, resolve });
}

// Preserve the original single-driver embedding. Never treat a missing or
// ambiguous choice as permission to contact another model.
export function assistantModelOptions({ modelProviders, requestModel, modelLabel }) {
  if (modelProviders === undefined) return { requestModel, modelLabel };
  if (requestModel !== undefined || modelLabel !== undefined) invalid();
  return { modelCatalog: createAssistantModels(modelProviders) };
}
