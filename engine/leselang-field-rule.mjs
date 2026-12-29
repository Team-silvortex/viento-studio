// An explicit, memory-only binding to one mount of the field editor. Edits
// retire the old review immediately. At most one inspection can be active
// and only the last settled revision can be next. No model port lives here.
import { preservedWorkloadSlots, workloadInspection } from './leselang-workload-inspection.mjs';
import { MAX_WORKLOAD_FIELDS } from './workload-fields.mjs';
import { DRAFT_LIMITS } from './leselang-assistant-input.mjs';
import { leselangError, leselangErrorCode, leselangText } from './leselang-values.mjs';

export const FIELD_RULE_LIMIT = 64;
const stale = () => leselangError('leselang_handoff_stale', 'The field binding has changed.', 409);
const endBinding = new Set(['leselang_workload_source_changed', 'leselang_workload_forbidden',
  'leselang_handoff_stale', 'leselang_assistant_handoff', 'leselang_rule_timeout', 'leselang_template_changed']);

export function createFieldRule({ binding, capture, control, current, notify, delayMs = 350, timeoutMs = 15000 }) {
  const source = leselangText(binding.source, DRAFT_LIMITS.sourceBytes, { nonempty: true });
  const indices = Object.freeze([...binding.indices]);
  if (indices.length < 1 || indices.length > MAX_WORKLOAD_FIELDS || binding.fields.length !== indices.length
    || new Set(indices).size !== indices.length
    || indices.some((i, n) => !Number.isSafeInteger(i) || i < 0 || !binding.template && n && i < indices[n - 1])
    || ![capture, control, current, notify].every(fn => typeof fn === 'function')
    || !Number.isInteger(delayMs) || delayMs < 0 || !Number.isInteger(timeoutMs) || timeoutMs < 1) throw stale();
  const fields = Object.freeze(binding.fields.map(field => Object.freeze({ ...field })));
  let generation = 0, runs = 0, active = null, review = null, timer, due = false, stopped = false, blocked = false;
  let paused = false, composing = false, preserved = Object.freeze([]);
  let pausedCode;
  let state = Object.freeze({ phase: 'idle', runs });
  function show(phase, data = {}) {
    state = Object.freeze({ phase, runs, preserved, ...data });
    try { notify(state); } catch { /* Presentation cannot authorize a retry. */ }
  }
  function invalidate() {
    generation++;
    clearTimeout(timer);
    due = false;
    review = null;
  }
  function stop() {
    if (stopped) return;
    stopped = true;
    invalidate();
    active?.controller.abort();
    show('stopped');
  }
  function refresh() {
    if (!stopped) {
      try { if (current() !== true) stop(); } catch { stop(); }
    }
    return !stopped;
  }
  function owns(job) {
    return !stopped && job === active && generation === job.id && !job.controller.signal.aborted && refresh();
  }
  function guard(job, workload) {
    if (!owns(job) || !workload.current()) throw stale();
  }
  function begin(phase) {
    const job = { id: generation, controller: new AbortController() };
    active = job;
    job.timeout = setTimeout(() => {
      if (active !== job) return;
      // A timed-out transport can still own the worker. Do not start a
      // second visit behind it, even if the author has typed in the meantime.
      if (!stopped) failure('leselang_rule_timeout');
      job.controller.abort();
    }, timeoutMs);
    show(phase);
    return job;
  }
  function finish(job) {
    clearTimeout(job.timeout);
    active = null;
    if (due) void run();
  }
  function failure(code) {
    invalidate();
    paused = false;
    blocked = endBinding.has(code);
    pausedCode = code === 'leselang_worker_unavailable' || code === 'rate_limited' ? code : undefined;
    show('failed', { code, retryable: !blocked });
  }
  function fail(job, error) {
    if (owns(job)) failure(leselangErrorCode(error) || 'leselang_draft_unverified');
  }
  function inspection(job, workload) {
    return workloadInspection({ workload, localInputs: true, allowDraft: true, preserve: preserved, control(command, options) {
      guard(job, workload);
      if (command.step === 'check') runs++;
      return control(command, options);
    } });
  }
  async function run() {
    if (active || paused || !due || !refresh()) return;
    due = false;
    if (runs >= FIELD_RULE_LIMIT) { show('limit'); return; }
    const job = begin('checking');
    const { signal } = job.controller;
    try {
      if (!owns(job)) return;
      const workload = capture(indices);
      if (!workload) throw leselangError('leselang_rule_invalid', 'Check the field draft.', 422);
      if (workload.fields.length !== fields.length || fields.some((field, i) =>
        indices[i] !== workload.indices[i] || ['slot', 'group', 'label', 'kind'].some(k => field[k] !== workload.fields[i][k]))) throw stale();
      guard(job, workload);
      const visit = inspection(job, workload);
      await visit.inspect(signal);
      guard(job, workload);
      const result = await visit.check(source, { signal });
      guard(job, workload);
      if (result.phase === 'keep') show('keep', { note: result.note });
      else if (result.values.every((value, i) => workload.original[i] === value)) show('unchanged');
      else {
        review = { id: job.id, workload, result };
        show('review', { id: job.id, original: workload.original, values: result.values });
      }
    } catch (error) { fail(job, error); }
    finally { finish(job); }
  }
  // During composition the old result is already unusable. Wait for the
  // committed text. A pending check drains before the next one can start.
  function changed(inComposition = false) {
    if (!refresh() || blocked) return;
    composing = inComposition;
    if (paused) return;
    // Typing cannot restore a missing runtime or replenish a request
    // allowance. Keep retry visible except during an uncommitted composition.
    if (pausedCode && !composing) {
      if (state.phase === 'composing') failure(pausedCode);
      return;
    }
    invalidate();
    if (runs >= FIELD_RULE_LIMIT) { show('limit'); return; }
    if (!composing) timer = setTimeout(() => { due = true; void run(); }, delayMs);
    show(composing ? 'composing' : 'pending');
  }
  function check() {
    if (!refresh() || blocked || paused || active || composing) return false;
    pausedCode = undefined;
    invalidate();
    due = true;
    void run();
    return true;
  }
  // Taking over invalidates the entire offer, including an outstanding
  // readback. Keep the rule and its original limits, never the old values.
  function pause() {
    if (!refresh() || paused || blocked || pausedCode || runs >= FIELD_RULE_LIMIT) return false;
    paused = true;
    invalidate();
    active?.controller.abort();
    show('paused');
    return true;
  }
  function resume(slots = preserved) {
    if (!refresh() || !paused || blocked) return false;
    preserved = preservedWorkloadSlots(fields, slots);
    paused = false;
    invalidate();
    if (composing) show('composing');
    else {
      due = true;
      show('pending');
      // finish() will pick up this request if the old visit is draining.
      void run();
    }
    return true;
  }
  async function take(id) {
    if (active || !review || id !== review.id || !refresh()) return false;
    const { workload, result } = review;
    review = null;
    const job = begin('accepting');
    try {
      guard(job, workload);
      const values = await inspection(job, workload).refresh(job.controller.signal, result);
      guard(job, workload);
      let adopted;
      try { adopted = workload.adopt(values); }
      catch {
        if (owns(job)) failure('leselang_assistant_handoff');
        return false;
      }
      if (adopted !== true) throw stale();
      // Adoption itself is not another author input. Never feed the result
      // of a rule straight back into that rule (prefixes, counters, etc.).
      if (owns(job)) show('applied');
      return true;
    } catch (error) { fail(job, error); return false; }
    finally { finish(job); }
  }
  return Object.freeze({ changed, check, pause, resume, take, refresh, stop, snapshot: () => state });
}
