// One goal, one visit and at most one readback and one compiler correction.
// No token, control transport or publish function is passed to the model.
import { leselangError } from './leselang-values.mjs';
import { requestLeseReply } from './leselang-model-port.mjs';

const cancelled = () => leselangError('leselang_cancelled', 'Lese task cancelled.', 409);
const stale = () => leselangError('leselang_handoff_stale', 'The original editor no longer owns this draft.', 409);
const spent = () => leselangError('leselang_task_spent', 'This Lese task cannot be reused.', 409);

function compileIssue(error, bytes) {
  const payload = error?.payload;
  // Only the local VM host can certify that no operation was dispatched.
  // Unknown receipts, lost replies and ordinary command failures are final.
  if (payload?.dispatched !== false || Object.hasOwn(payload, 'outcome') || !Array.isArray(payload.diagnostics)
    || payload.diagnostics.length !== 1 || payload.errorCode && payload.errorCode !== 'leselang_execution_failed') return null;
  const [detail] = payload.diagnostics;
  if ((error?.errorCode ?? error?.code) !== 'leselang_execution_failed' || detail?.phase !== 'compile'
    || typeof detail.code !== 'string' || !/^[a-z][a-z0-9_]{0,63}$/.test(detail.code)) return null;
  const { start, end } = detail.span ?? {};
  const located = Number.isInteger(start) && Number.isInteger(end) && start >= 0 && end >= start && end <= bytes;
  return Object.freeze({ code: detail.code, ...(located ? { start, end, unit: 'utf8' } : {}) });
}

export function createLeseHarness({ request, visit, current = () => true, onEvent = () => {}, signal,
  timeoutMs = 120000, allowObservation = false, allowRepair = false }) {
  if (![request, visit?.prepare, visit?.check, current, onEvent].every(fn => typeof fn === 'function')
    || !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 600000
    || typeof allowObservation !== 'boolean' || typeof allowRepair !== 'boolean') throw TypeError('Invalid Lese task ports.');

  const controller = new AbortController();
  const stop = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
  const budget = 1 + Number(allowObservation) + Number(allowRepair);
  let phase = 'idle', round = 0, result = null;
  const ledger = [];
  const emit = (stage, info = {}) => {
    phase = stage;
    const event = Object.freeze({ phase, round, ...info });
    ledger.push(event);
    try { onEvent(event); } catch { /* Observation does not own the task. */ }
  };
  // Losing ownership is permanent for this run. Restoring the old value
  // or coming back to the tab cannot bring the old suggestion back to life.
  let lost = false;
  function owns() {
    if (!lost) {
      try { lost = current() !== true; } catch { lost = true; }
    }
    return !lost;
  }
  function assertCurrent() {
    if (stop.aborted) throw cancelled();
    if (!owns()) throw stale();
  }
  async function run() {
    if (phase !== 'idle') throw spent();
    let correction = null, repaired = false, observation = null, rejectedUsage;
    try {
      while (round < budget) {
        assertCurrent();
        const context = Object.freeze({ signal: stop, observation, correction,
          allowObservation: allowObservation && observation === null });
        emit('preparing');
        assertCurrent();
        const card = await visit.prepare(context);
        assertCurrent();
        round++;
        emit('requesting');
        assertCurrent();
        const seen = new Set();
        const reply = await requestLeseReply(request, card, { signal: stop, timeoutMs, beforeRequest: assertCurrent, progress(step) {
          if (stop.aborted || !owns() || seen.has(step)) return;
          seen.add(step);
          emit('requesting', { step });
        } }).catch(error => {
          // Only the model port can attach validated counts to a stop.
          // Domain errors and late completions have no reporting authority.
          rejectedUsage = error?.payload?.usage;
          throw error;
        });
        assertCurrent();
        emit('checking', reply.usage ? { usage: reply.usage } : {});
        assertCurrent();
        let outcome;
        try { outcome = await visit.check(reply.text, context); }
        catch (error) {
          assertCurrent();
          const issue = compileIssue(error, new TextEncoder().encode(reply.text).length);
          if (!issue || !allowRepair || repaired || round >= budget) throw error;
          repaired = true;
          correction = Object.freeze({ source: reply.text, issue });
          emit('correcting', { issue });
          continue;
        }
        assertCurrent();
        if (outcome.phase === 'observed' && context.allowObservation) {
          observation = outcome.observation;
          correction = null;
          emit('observed');
          continue;
        }
        if (!['review', 'ask', 'unsupported', 'answer', 'keep'].includes(outcome.phase)) throw spent();
        result = outcome;
        emit(outcome.phase);
        assertCurrent();
        return result;
      }
      throw spent();
    } catch (error) {
      result = null;
      if (stop.aborted) { emit('cancelled'); throw cancelled(); }
      if (!owns() || error?.errorCode === 'leselang_handoff_stale') { emit('stale'); throw stale(); }
      emit('failed', rejectedUsage ? { usage: rejectedUsage } : {});
      throw error;
    }
  }
  return Object.freeze({
    run,
    cancel() { if (!stop.aborted && !['failed', 'cancelled', 'stale'].includes(phase)) controller.abort(); },
    get phase() {
      if (stop.aborted && !['failed', 'stale'].includes(phase)) return 'cancelled';
      return result && !owns() ? 'stale' : phase;
    },
    get events() { return Object.freeze(ledger.slice()); },
    get result() { return result && !stop.aborted && owns() ? result : null; },
  });
}

// A draft may cross into its original editor once, after a fresh inspection.
// Cancellation also retires an inspection already in progress.
export function createDraftHarness({ request, visit, allowObservation, allowRepair, current, signal, timeoutMs, onEvent }) {
  const lifetime = new AbortController();
  const stop = signal ? AbortSignal.any([signal, lifetime.signal]) : lifetime.signal;
  const task = createLeseHarness({ request, visit, allowObservation, allowRepair,
    current, signal: stop, timeoutMs, onEvent });
  let spent = false;
  return Object.freeze({
    run: task.run,
    cancel() { lifetime.abort(); },
    get phase() { return task.phase; },
    get events() { return task.events; },
    get result() { return task.result; },
    // This returns values to the original editor only. No apply command or
    // preview entitlement survives adoption, even for a byte-identical edit.
    async take() {
      const result = task.result;
      if (spent || result?.phase !== 'review') throw stale();
      spent = true;
      const value = await visit.refresh(stop, result);
      if (task.result !== result) throw stale();
      return value;
    },
  });
}
