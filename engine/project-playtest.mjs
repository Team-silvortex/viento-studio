// Playtests are supervised, interactive runs. They never claim a complete
// frame trace, a replay verdict, a save grant or standalone delivery.
import { PROJECT_EXECUTION_BUDGET_POLICY } from './project-execution-budget.mjs';

export const PLAYTEST_LIMITS = Object.freeze({
  ...PROJECT_EXECUTION_BUDGET_POLICY,
  sceneVisits: 64, completionRegistrations: 1024, completions: 320,
  completionDeliveries: 1024, animationEntries: 128,
});
export const PLAYTEST = Object.freeze({
  protocol: 1, timeoutMs: 45 * 60 * 1000, heartbeatMs: 1000, stallMs: 20000,
  refillTicks: 60, retainedSamples: 16, maxLine: 8192,
});
// Two message FIFOs hold at most 64 publications with 64 live recipients
// each. Audio and animation each have one FIFO of 64 commands.
export const PLAYTEST_QUEUE_SIZE = 64;
export const PLAYTEST_PENDING = Object.freeze({
  deliveries: PLAYTEST_QUEUE_SIZE ** 2, completions: PLAYTEST_QUEUE_SIZE ** 2,
  audio: PLAYTEST_QUEUE_SIZE, animation: PLAYTEST_QUEUE_SIZE,
});
export const PLAYTEST_MAX_PENDING = Object.values(PLAYTEST_PENDING).reduce((sum, n) => sum + n, 0);
export const PLAYTEST_PREFIX = 'VIENTO_PLAYTEST:';
export const PLAYTEST_COUNTERS = Object.freeze([
  'frames', 'stateRevision', 'handled', 'skipped', 'completionHandled', 'completionSkipped',
  'audioApplied', 'audioDiscarded', 'animationApplied', 'animationDiscarded',
]);

export function pendingPlaytestWork({ totals: t, counts: c }) {
  return {
    deliveries: t.eventDeliveries - c.handled - c.skipped,
    completions: t.completionDeliveries - c.completionHandled - c.completionSkipped,
    audio: t.audioRequests - c.audioApplied - c.audioDiscarded,
    animation: t.animationRequests - c.animationApplied - c.animationDiscarded,
  };
}

// Samples span many ticks. Track the least possible outstanding charge
// under the observed totals. The engine enforces the exact per-call order.
// Repeating the same tick never grants additional credit.
export function nextPlaytestCharge(previous, frame, charged) {
  const ticks = frame.tick - (previous?.tick ?? frame.tick);
  if (!Number.isSafeInteger(ticks) || ticks < 0) return null;
  const next = {};
  for (const [key, limit] of Object.entries(PLAYTEST_LIMITS)) {
    const delta = frame.totals[key] - (previous?.totals[key] ?? 0);
    if (!Number.isSafeInteger(delta) || delta < 0) return null;
    const units = Math.max(0, (charged?.[key] ?? 0) + delta * PLAYTEST.refillTicks - ticks * limit);
    if (!Number.isSafeInteger(units) || units > limit * PLAYTEST.refillTicks) return null;
    next[key] = units;
  }
  return next;
}
