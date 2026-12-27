import assert from 'node:assert/strict';
import { PROJECT_EXECUTION_BUDGET_POLICY } from '../../../engine/project-execution-budget.mjs';

// Let the ordinary input port spend the session budget. Altering the old
// reservation counter skips request IDs without using the shared budget.
// Initialization already selected a clip and started it. Leave room for
// the next select, then reject its paired play on the real admission path.
const limit = PROJECT_EXECUTION_BUDGET_POLICY.animationRequests;
export const beforeRejectedPlay = `\tfor _index in range(${limit - 3}):
\t\tp.pause_animation()
\t\thost.flush_requests()
`;

export function checkRejectedPlay(result) {
  assert.equal(result.ok, false);
  assert.ok(result.record, JSON.stringify(result));
  const { diagnostics, animationRequests } = result.record;
  assert.ok(diagnostics.some(row => row.code === 'runtime_behavior_animation_limit'), JSON.stringify(diagnostics).slice(0, 800));
  assert.ok(!diagnostics.some(row => row.code === 'runtime_animation_request_invalid'));
  assert.deepEqual(animationRequests.counts, { accepted: limit, applied: limit - 1, discarded: 1, pending: 0 });
  assert.equal(animationRequests.requests.at(-1).requestId, limit);
  assert.equal(animationRequests.requests.at(-1).command.action, 'select');
}
