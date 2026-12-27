// A separate, disposable Lese registry. Property identity belongs to the
// operator. Model code can describe one intent, never select a target.
import { captureLeselangRecord, leselangError, leselangText } from './leselang-values.mjs';

export const PROPERTY_DRAFT_SCOPE = 'property-draft';
export const DRAFT_LIMITS = Object.freeze({ sourceBytes: 8192, goalBytes: 2048, valueBytes: 4096, noteBytes: 1024 });
const operation = (verb, parameters) => Object.freeze({
  name: 'studio.draft.' + verb, parameters: Object.freeze(parameters), result: 'string',
  capability: verb === 'observe' ? 'studio.draft.observe' : 'studio.draft.prepare',
});
const basic = Object.freeze([operation('replace', { value: 'string' }), operation('ask', { note: 'string' }),
  operation('unsupported', { note: 'string' })]);
const withRead = Object.freeze([...basic, operation('observe', {})]);
export const propertyDraftOperations = allowObservation => allowObservation === true ? withRead : basic;

const invalid = () => { throw leselangError('leselang_request_invalid', 'Invalid property draft.'); };
const fields = ['worldId', 'baseRevision', 'objectId', 'objectRevision', 'sourceRevision', 'propertyPath'];
export function capturePropertyTarget(value) {
  const data = captureLeselangRecord(value, fields);
  for (const key of ['worldId', 'objectId']) leselangText(data[key], 200, { nonempty: true });
  for (const key of ['baseRevision', 'objectRevision', 'sourceRevision']) {
    if (typeof data[key] !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(data[key])) invalid();
  }
  if (typeof data.propertyPath !== 'string' || !/^\/properties\/field-[0-9]{1,4}$/.test(data.propertyPath)) invalid();
  return Object.freeze(data);
}
export const samePropertyTarget = (expected, observed) => fields.every(key => observed?.[key] === expected[key]);

export function propertyTarget(world, object, binding) {
  return capturePropertyTarget({ worldId: world.id, baseRevision: world.revision, objectId: object.id,
    objectRevision: object.revision, sourceRevision: binding.sourceRevision, propertyPath: binding.propertyPath });
}

export const isPropertyDraft = raw => raw != null && Object.getOwnPropertyDescriptor(raw, 'scope')?.value === PROPERTY_DRAFT_SCOPE;

export function capturePropertyDraft(raw) {
  const data = captureLeselangRecord(raw, ['scope', 'target', 'step', 'allowDraft'], ['source', 'allowObservation']);
  if (data.scope !== PROPERTY_DRAFT_SCOPE || !['inspect', 'check'].includes(data.step)
    || Object.hasOwn(data, 'source') !== (data.step === 'check')
    || typeof data.allowDraft !== 'boolean'
    || Object.hasOwn(data, 'allowObservation') && typeof data.allowObservation !== 'boolean') invalid();
  return Object.freeze({ target: capturePropertyTarget(data.target), step: data.step, allowDraft: data.allowDraft,
    allowObservation: data.allowObservation === true,
    ...(data.step === 'check' ? { source: leselangText(data.source, DRAFT_LIMITS.sourceBytes, { nonempty: true }) } : {}) });
}

export function captureDraftDecision(name, raw) {
  switch (name) {
    case 'studio.draft.replace': {
      const { value } = captureLeselangRecord(raw, ['value']);
      return Object.freeze({ action: 'replace', value: leselangText(value, DRAFT_LIMITS.valueBytes) });
    }
    case 'studio.draft.ask':
    case 'studio.draft.unsupported': {
      const { note } = captureLeselangRecord(raw, ['note']);
      return Object.freeze({ action: name.slice('studio.draft.'.length),
        note: leselangText(note, DRAFT_LIMITS.noteBytes, { nonempty: true }) });
    }
    case 'studio.draft.observe':
      captureLeselangRecord(raw, []);
      return Object.freeze({ action: 'observe' });
    default: invalid();
  }
}
