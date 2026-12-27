// Admission and ordinary domain validation live outside the disposable VM.
// No entry is added to the Lese apply ledger. Adoption returns to a human draft.
import { isDeepStrictEqual } from 'node:util';
import { readSelectedProperty, verifyPropertyPreview } from '../../engine/world-property-review.mjs';
import { leselangError, leselangText } from '../../engine/leselang-values.mjs';
import { captureDraftDecision, capturePropertyDraft, propertyDraftOperations,
  PROPERTY_DRAFT_SCOPE, DRAFT_LIMITS } from '../../engine/leselang-property-draft.mjs';
import { captureLeselangRuntimeDescription } from './leselang-runtime.mjs';
import { checkSignal } from './leselang-execution.mjs';
import { runLeseDraft } from './leselang-draft-vm.mjs';

const conflict = () => leselangError('leselang_world_changed', 'The selected saved property changed. Refresh before drafting.', 409);
const refused = () => leselangError('leselang_proposal_forbidden', 'Drafts are unavailable in the current editor state.', 403);
const invalid = () => leselangError('leselang_preview_invalid', 'The property preview did not match the selected field.', 422);

function selected(view, target) {
  const field = readSelectedProperty(view, target);
  if (!field || view.worldId !== target.worldId || view.revision !== target.baseRevision) throw conflict();
  if (!['string', 'number', 'boolean'].includes(field.kind)) throw refused();
  return field;
}

export function createPropertyDraftInspector({ runtime, timeoutMs, allowed, snapshot, preview }) {
  return async function inspect(raw, session) {
    const { signal } = session;
    const { target, source, step, allowDraft, allowObservation } = capturePropertyDraft(raw);
    const check = () => {
      checkSignal(signal);
      if (!allowDraft || !allowed()) throw refused();
    };
    async function current() {
      check();
      const view = await snapshot();
      check();
      return selected(view, target);
    }
    check();
    const execution = captureLeselangRuntimeDescription(await runtime.describe({ signal }));
    check();
    if (!execution.available) throw leselangError('leselang_worker_unavailable', 'The Lese worker is unavailable.', 422);
    const field = await current();
    if (allowObservation) leselangText(field.value, DRAFT_LIMITS.valueBytes);
    const identity = { scope: PROPERTY_DRAFT_SCOPE, target, kind: field.kind };
    const operations = propertyDraftOperations(allowObservation);
    if (step === 'inspect') return { ...identity, status: 'ready', operations };

    const decision = await runLeseDraft({ runtime, timeoutMs, allowed, operations, source, decide: captureDraftDecision }, session);
    check();
    const fresh = async () => { if (!isDeepStrictEqual(field, await current())) throw conflict(); };
    await fresh();
    const response = { ...identity, status: 'verified', action: decision.action };
    if (decision.action === 'observe') {
      if (!allowObservation) throw refused();
      return { ...response, value: leselangText(field.value, DRAFT_LIMITS.valueBytes) };
    }
    if (decision.action !== 'replace') return { ...response, note: decision.note };

    // Text fields can leave padding outside a numeric binding. Preview the
    // exact scalar that the editor can adopt, so its source revision matches.
    const value = field.kind === 'number' ? decision.value.trim() : decision.value;
    const input = { ...target, value, actorRef: { kind: 'tool', id: 'viento-leselang' } };
    check();
    const result = await preview(structuredClone(input));
    check();
    try { verifyPropertyPreview(field, { ...input, command: 'property.set', mode: 'preview' }, result); }
    catch { throw invalid(); }
    const { change } = result;
    await fresh();
    return { ...response, value: change.afterValue, preview: { beforeValue: change.beforeValue,
      afterSourceRevision: change.afterSourceRevision, revision: result.revision } };
  };
}
