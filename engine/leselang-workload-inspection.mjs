// One named Lese call fills exactly the slots chosen by the author. The
// VM sees scalar kinds and optionally the local arguments. Only the editor
// owns the corresponding spans. Cards never carry the argument values.
import { captureLeselangArguments } from './leselang-control.mjs';
import { canonicalJson } from './canonical-json.mjs';
import { captureLeselangRecord, invalidLeselangRecord, leselangError, leselangText } from './leselang-values.mjs';
import { DRAFT_LIMITS } from './leselang-assistant-input.mjs';
import { MAX_WORKLOAD_FIELDS, workloadFieldAllowed, workloadValueValid } from './workload-fields.mjs';

export const WORKLOAD_SCOPE = 'workload-draft';
const operation = 'studio.workload.fill';
const keep = 'studio.workload.keep';
const denied = () => leselangError('leselang_workload_forbidden', 'Grant the selected fields for this draft.', 403);
const invalid = () => leselangError('leselang_draft_unverified', 'Unverified field suggestions.', 422);
const slot = i => 'f' + (i + 1);
function list(input, capture) {
  if (!Array.isArray(input) || !input.length || input.length > MAX_WORKLOAD_FIELDS
    || Reflect.ownKeys(input).length !== input.length + 1) invalidLeselangRecord();
  return Object.freeze(Array.from({ length: input.length }, (_, index) => {
    const item = Object.getOwnPropertyDescriptor(input, index);
    if (!item?.enumerable || !Object.hasOwn(item, 'value')) invalidLeselangRecord();
    return capture(item.value, index);
  }));
}

function localArguments(kinds, values) {
  if (!Array.isArray(values) || values.length !== kinds.length) invalidLeselangRecord();
  try {
    return captureLeselangArguments(Object.fromEntries(kinds.map((_, i) => [slot(i), values[i]])));
  } catch {
    throw leselangError('leselang_workload_inputs', 'The selected arguments exceed the local input limits.', 422);
  }
}

export function captureWorkloadCommand(raw) {
  const c = captureLeselangRecord(raw, ['scope', 'step', 'allowDraft', 'kinds'], ['source', 'localInputs', 'arguments']);
  if (c.scope !== WORKLOAD_SCOPE || !['inspect', 'check'].includes(c.step)
    || typeof c.allowDraft !== 'boolean' || Object.hasOwn(c, 'source') !== (c.step === 'check')) invalidLeselangRecord();
  if (!c.allowDraft) throw denied();
  if (c.step === 'check') leselangText(c.source, DRAFT_LIMITS.sourceBytes, { nonempty: true });
  const kinds = list(c.kinds, kind => {
    if (!['number', 'boolean', 'string'].includes(kind)) invalidLeselangRecord();
    return kind;
  });
  if (Object.hasOwn(c, 'localInputs') && c.localInputs !== true
    || Object.hasOwn(c, 'arguments') !== (c.step === 'check' && c.localInputs === true)) invalidLeselangRecord();
  if (c.localInputs && c.step === 'check') {
    const values = captureLeselangRecord(c.arguments, kinds.map((_, i) => slot(i)));
    return Object.freeze({ ...c, kinds, arguments: localArguments(kinds, kinds.map((_, i) => values[slot(i)])) });
  }
  return Object.freeze({ ...c, kinds });
}

export function workloadOperations(kinds, localInputs = false) {
  const parameters = Object.freeze(Object.fromEntries(kinds.map((_, i) => [slot(i), 'string'])));
  const entries = [Object.freeze({ name: operation, parameters, result: 'string', capability: operation })];
  if (localInputs === true) entries.push(Object.freeze({ name: keep,
    parameters: Object.freeze({ note: 'string' }), result: 'string', capability: keep }));
  return Object.freeze(entries);
}

function scalar(kind, value) {
  if (!workloadValueValid(kind, value)) throw invalid();
  return value;
}
function kept(note) {
  if (!workloadValueValid('string', note)) throw invalid();
  return Object.freeze({ action: 'keep', note: leselangText(note, 512, { nonempty: true }) });
}
export function captureWorkloadReply(kinds, name, args, localInputs = false) {
  if (localInputs === true && name === keep) return kept(captureLeselangRecord(args, ['note']).note);
  if (name !== operation) throw invalid();
  const data = captureLeselangRecord(args, kinds.map((_, i) => slot(i)));
  return Object.freeze({ action: 'fill', values: Object.freeze(kinds.map((kind, i) => scalar(kind, data[slot(i)]))) });
}

function slots(fields) {
  return list(fields, (raw, index) => {
    const field = captureLeselangRecord(raw, ['slot', 'group', 'label', 'kind']);
    if (field.slot !== slot(index) || !workloadFieldAllowed(field)) invalidLeselangRecord();
    const { group, label, kind } = field;
    return { slot: slot(index), group, label, kind };
  });
}

export function workloadInput(goal, fields) {
  return JSON.stringify({ goal: leselangText(goal, DRAFT_LIMITS.goalBytes, { nonempty: true }), fields: slots(fields) });
}

// Preservation belongs to the local author. It can only narrow a previously
// granted selection, never change its ordering or the program's arguments.
export function preservedWorkloadSlots(fields, input) {
  if (input === undefined || Array.isArray(input) && input.length === 0 && Reflect.ownKeys(input).length === 1) return Object.freeze([]);
  const names = list(input, name => {
    if (!fields.some(field => field.slot === name)) throw invalid();
    return name;
  });
  if (names.length >= fields.length || new Set(names).size !== names.length) throw invalid();
  return Object.freeze(fields.map(field => field.slot).filter(name => names.includes(name)));
}

// The same checks serve a first answer, CLI replay and subsequent local edits.
// This part of the visit has no model, conversation, or permission to publish.
export function workloadInspection({ workload, allowDraft, control, localInputs = false, preserve }) {
  if (allowDraft !== true) throw denied();
  if (![control, workload?.inspect, workload?.preview, workload?.current].every(fn => typeof fn === 'function')) invalidLeselangRecord();
  const kinds = Object.freeze(slots(workload.fields).map(field => field.kind));
  if (typeof localInputs !== 'boolean') invalidLeselangRecord();
  if (preserve !== undefined && !localInputs) throw denied();
  const preserved = preservedWorkloadSlots(workload.fields, preserve);
  const args = localInputs ? localArguments(kinds, workload.original) : undefined;
  const inputs = localInputs ? { localInputs: true } : {};
  const scope = WORKLOAD_SCOPE;
  const invoke = (step, signal, source) => control(Object.freeze({ scope, step, kinds, allowDraft: true, ...inputs,
    ...(step === 'check' ? { source, ...(localInputs ? { arguments: args } : {}) } : {}) }), { signal });

  async function inspect(signal) {
    await workload.inspect(signal);
    const raw = await invoke('inspect', signal);
    const info = captureLeselangRecord(raw, ['scope', 'status', 'operations', ...Object.keys(inputs)]);
    if (info.scope !== scope || info.status !== 'ready' || info.localInputs !== inputs.localInputs
      || canonicalJson(info.operations) !== canonicalJson(workloadOperations(kinds, localInputs))) throw invalid();
  }
  async function check(source, { signal }) {
    const raw = await invoke('check', signal, source);
    const info = captureLeselangRecord(raw, ['scope', 'status', 'action', ...Object.keys(inputs)], ['values', 'note']);
    if (info.scope !== scope || info.status !== 'verified' || info.localInputs !== inputs.localInputs) throw invalid();
    if (localInputs && info.action === 'keep' && !Object.hasOwn(info, 'values')) {
      const { note } = kept(info.note);
      await workload.inspect(signal);
      return Object.freeze({ phase: 'keep', source, note });
    }
    if (info.action !== 'fill' || Object.hasOwn(info, 'note')) throw invalid();
    // Validate every VM output before projecting the permitted edits. The
    // document parser and final readback must both see the projected draft.
    const values = list(info.values, (value, index) => {
      const checked = scalar(kinds[index], value);
      return preserved.includes(slot(index)) ? args[slot(index)] : checked;
    });
    if (values.length !== kinds.length) throw invalid();
    await workload.preview(values, signal, preserved);
    return Object.freeze({ phase: 'review', source, values, ...(preserved.length ? { preserved } : {}) });
  }
  async function refresh(signal, result) {
    await inspect(signal);
    await workload.preview(result.values, signal, preserved);
    return result.values;
  }
  return Object.freeze({ inspect, check, refresh });
}
