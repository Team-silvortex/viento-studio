// One ephemeral thread in one editor. Nothing in this module can publish,
// choose a field on behalf of the author, or call a provider directly.
import { DRAFT_LIMITS, capturePropertyTarget } from './leselang-property-draft.mjs';
import { leselangTextIssue, leselangErrorCode } from './leselang-values.mjs';

export const ASSISTANT_HISTORY_LIMIT = 16;
const replyPhases = new Set(['answer', 'review', 'ask', 'unsupported']);

export function createAssistantSession({ port, field, workload, current, notify = () => {} }) {
  if (field && workload) throw TypeError('Choose a single draft owner.');
  const target = field && capturePropertyTarget(field.target);
  const owner = port.owner?.();
  let modelKey = '';
  const selection = () => port.models?.find(entry => entry.key === modelKey);
  const manual = () => !modelKey && port.mode === 'manual';
  let history = [], next = 0, dropped = 0, active = null, proposal = null, retired = false;
  let rule = null;
  function valid() {
    if (retired) return false;
    try {
      return current() === true && (!workload || workload.current() === true) && port.available() && owner === port.owner?.()
        && (!(active?.localInputs || rule) || port.canBindInputs?.() === true);
    }
    catch { return false; }
  }
  const owns = ticket => active === ticket && valid();
  function snapshot() {
    return Object.freeze({ ...(port.models ? { modelKey, modelLabel: selection()?.destination } : {}), turns: Object.freeze(history.slice()), dropped, retired,
      busy: active !== null, accepting: active?.accepting === true, card: active?.card ?? null,
      reviewId: proposal?.id ?? null, ruleId: rule?.id ?? null });
  }
  function publish() {
    // Observers cannot revive a retired ticket or turn a good receipt into a retry.
    try { notify(snapshot()); } catch { /* The caller can still inspect the session. */ }
  }
  function update(ticket, changes) {
    const last = history.at(-1);
    if (last?.id === ticket.id) history[history.length - 1] = Object.freeze({ ...last, ...changes });
  }
  function withdraw() {
    const previous = proposal ?? rule;
    proposal = rule = null;
    previous?.task.cancel();
  }
  function revise(id) {
    const offer = proposal ?? rule;
    if (active || !workload || !offer || id !== offer.id || !refresh()) return false;
    withdraw();
    publish();
    return true;
  }
  // An author can keep only the latest verified local program. A binding
  // gets no prior argument values, model driver, proof or adoption permit.
  function takeRule(id) {
    if (active || !rule || id !== rule.id || !refresh()) return null;
    const binding = Object.freeze({ source: rule.program, indices: workload.indices, fields: workload.fields });
    withdraw();
    publish();
    return binding;
  }
  function selectModel(key) {
    if (active || !refresh() || !port.models || key !== '' && !port.models.some(item => item.key === key)) return false;
    if (key === modelKey) return true;
    withdraw();
    modelKey = key;
    publish();
    return true;
  }
  function cancel() {
    const ticket = active;
    if (!ticket) return false;
    active = null;
    update(ticket, { phase: 'cancelled' });
    ticket.task.cancel();
    publish();
    return true;
  }
  function clear() {
    const previous = active;
    active = null;
    history = [];
    dropped = 0;
    withdraw();
    previous?.task.cancel();
    publish();
  }
  function dispose() {
    if (retired) return;
    retired = true;
    clear();
  }
  function refresh() {
    if (!valid()) dispose();
    return !retired;
  }
  function close() {
    if (retired) return;
    withdraw();
    if (!cancel()) publish();
  }
  function fail(ticket, error) {
    if (active !== ticket || !refresh()) return false;
    active = null;
    const code = leselangErrorCode(error);
    update(ticket, { phase: 'failed', ...(ticket.manual && ticket.pasted ? { pasted: ticket.pasted } : {}), code: typeof code === 'string' && /^[a-z_0-9]{1,80}$/.test(code)
      ? code : 'leselang_draft_unverified' });
    publish();
    return false;
  }
  function replay(ticket, card, signal) {
    return new Promise((resolve, reject) => {
      const abort = () => reject(Error('Stopped'));
      if (!owns(ticket) || signal.aborted) return abort();
      signal.addEventListener('abort', abort, { once: true });
      ticket.card = card;
      ticket.submit = text => {
        signal.removeEventListener('abort', abort);
        resolve({ finish: 'complete', text });
      };
      publish();
    });
  }
  function submit(text) {
    if (!active?.submit || !refresh() || leselangTextIssue(text, DRAFT_LIMITS.sourceBytes, { nonempty: true })) return false;
    const deliver = active.submit;
    active.pasted = text;
    active.submit = active.card = null;
    deliver(text);
    publish();
    return true;
  }
  async function send({ goal, quoteId = null, localInputs = false, allowObservation = false, allowRepair = false }) {
    if (active || !refresh() || leselangTextIssue(goal, DRAFT_LIMITS.goalBytes, { nonempty: true })
      || typeof allowObservation !== 'boolean' || typeof allowRepair !== 'boolean' || !field && allowObservation
      || workload && quoteId !== null || typeof localInputs !== 'boolean'
      || localInputs && (!workload || port.canBindInputs?.() !== true)) return false;
    // Resolve the chosen row locally. A caller cannot substitute arbitrary
    // history, pull an observation from a prior turn, or revive an old grant.
    const row = quoteId === null ? null : history.find(item => item.id === quoteId && replyPhases.has(item.phase));
    if (quoteId !== null && !row) return false;
    const quote = row ? Object.freeze({ goal: row.goal, text: row.text }) : undefined;
    withdraw();
    const ticket = { id: ++next, manual: manual(), localInputs };
    active = ticket;
    if (history.length === ASSISTANT_HISTORY_LIMIT) { history.shift(); dropped++; }
    history.push(Object.freeze({ id: ticket.id, goal, phase: 'preparing', round: 0, sent: 0,
      ...(port.models ? { modelKey, modelLabel: selection()?.destination } : {}),
      ...(localInputs ? { localInputs: true } : {}),
      reported: 0, input: 0, output: 0, quoted: Boolean(quote), allowRepair, allowObservation }));
    try {
      ticket.task = port.create({ target, workload, localInputs, goal, quote, modelKey, allowObservation, allowRepair, current: valid,
        manual: (card, { signal }) => replay(ticket, card, signal),
        onCard() {
          if (!owns(ticket) || ticket.manual) return;
          update(ticket, { sent: history.at(-1).sent + 1 });
          publish();
        },
        onEvent(event) {
          if (!owns(ticket)) return;
          const last = history.at(-1), { usage } = event;
          if (usage && Number.isSafeInteger(last.input + usage.inputTokens) && Number.isSafeInteger(last.output + usage.outputTokens)) {
            update(ticket, { reported: last.reported + 1, input: last.input + usage.inputTokens, output: last.output + usage.outputTokens });
          }
          if (['preparing', 'requesting', 'checking', 'observed', 'correcting'].includes(event.phase)) {
            update(ticket, { phase: event.phase, round: event.round });
            publish();
          }
        },
      });
      const result = await ticket.task.run();
      if (active !== ticket || !refresh()) return false;
      if (localInputs && (result.phase === 'review' || result.phase === 'keep')) {
        ticket.program = result.source;
        rule = ticket;
      }
      if (result.phase === 'review' && workload) {
        if (result.values.some((value, i) => value !== workload.original[i])) proposal = ticket;
      } else if (result.phase === 'review') {
        if (!field || result.preview.beforeValue !== field.original) {
          ticket.task.cancel();
          return fail(ticket, { code: 'leselang_world_changed' });
        }
        if (result.value !== field.original) proposal = ticket;
      }
      active = null;
      update(ticket, { phase: result.phase, source: result.source,
        ...(workload && result.phase !== 'keep' ? { values: result.values } : { text: result.value ?? result.note ?? result.text }) });
      publish();
      return true;
    } catch (error) { return fail(ticket, error); }
  }
  async function take(id) {
    if (active || !proposal || proposal.id !== id || !refresh()) return false;
    const ticket = proposal;
    proposal = rule = null;
    active = ticket;
    ticket.accepting = true;
    publish();
    try {
      if (!owns(ticket)) return false;
      const value = await ticket.task.take();
      if (active !== ticket || !refresh()) return false;
      // The editor takes scalar values synchronously after the fresh inspection.
      // No preview permit, receipt or authority survives the handoff.
      try {
        if ((workload ?? field).adopt(value) === false) return fail(ticket, { code: 'leselang_handoff_stale' });
      } catch { return fail(ticket, { code: 'leselang_assistant_handoff' }); }
      active = null;
      dispose();
      return true;
    } catch (error) { return fail(ticket, error); }
  }
  return Object.freeze({ snapshot, selectModel, revise, send, submit, cancel, clear, close, take, takeRule, refresh, dispose });
}
