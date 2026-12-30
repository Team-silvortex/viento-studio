import test from 'node:test';
import assert from 'node:assert/strict';
import { createObjectActions } from '../../engine/object-actions.mjs';
import { createBuildReviewSession } from '../../engine/build-review-session.mjs';
import { buildProblemsSnapshot, captureProblemOrigin, createBuildReportNavigation } from '../../engine/build-report-navigation.mjs';
import { canonicalJson } from '../../engine/canonical-json.mjs';

const revision = digit => 'sha256:' + digit.repeat(64);
const backend = { id: 'test', version: '1' };
const project = { id: 'project', kind: 'project', sourcePath: 'projects/p.json', entrySceneId: 'entry', title: 'Rooms' };
const receipt = createObjectActions({ worldId: 'world', revision: revision('1'), sourceRevision: revision('2'),
  objectId: project.id, targetKind: 'project' }, { share: true, archive: true, build: 'unchecked' });
const origin = { receipt, title: project.title, path: project.sourcePath, isCurrent: () => true };
const row = file => ({ code: 'build_actor_value', sourcePath: file, sourceRevision: revision('3'), propertyPath: '/speed' });
function status(body, id = 'A') {
  return { backend, scenes: [project], supported: true, selectionCurrent: true,
    job: { id, kind: 'plan', status: 'succeeded', backendId: backend.id, sceneId: project.id, targetId: project.id,
      targetKind: project.kind, selection: body.selection, plan: { kind: project.kind, snapshotId: revision('4'), entrySceneId: project.entrySceneId },
      diagnostics: [row('day/demo.json'), row('night/demo.json')] } };
}

test('review continuation belongs to the accepted task, target and snapshot until the caller retires', () => {
  const reviews = createBuildReviewSession({ captureFilters: assert.fail });
  let current = true;
  const body = reviews.start({ ...origin, isCurrent: () => current }, {});
  assert.equal(reviews.start(origin, {}), null);
  const state = status(body), { job } = state;
  const handoff = { job, targetId: project.id, planJob: job.id, snapshotId: job.plan.snapshotId };
  assert.equal(reviews.canContinue(handoff), false);
  reviews.accept(state, true);
  assert.equal(reviews.owns(job), true);
  assert.equal(reviews.canContinue(handoff), true);
  for (const patch of [{ targetId: 'entry' }, { planJob: 'B' }, { snapshotId: revision('5') },
    { job: { ...job, id: 'B' } }, { job: { ...job, backendId: 'other' } }]) {
    assert.equal(reviews.canContinue({ ...handoff, ...patch }), false);
  }
  current = false;
  assert.equal(reviews.owns(job), false);
  assert.throws(() => reviews.accept(state, true), { errorCode: 'build_review_replaced' });
  reviews.end(); current = true;
  assert.equal(reviews.canContinue(handoff), false);
});

test('an intervening review cannot become the source baseline on handoff or report return', () => {
  const reviews = createBuildReviewSession({ captureFilters: assert.fail });
  const body = reviews.start({ ...origin, fromSource: true, previousJobId: 'A' }, {});
  const current = status(body, 'C');
  current.job.previousPlanJobId = 'B';
  reviews.accept(current, true);
  reviews.observe(current.job, backend.id);
  assert.equal(reviews.expectedScenePredecessor('C'), 'A');
  const { previousJobId, ...report } = reviews.active;
  reviews.end();
  assert.equal(reviews.expectedScenePredecessor('C'), 'A');
  assert.equal(reviews.resume(report), true);
  reviews.observe(current.job, backend.id);
  assert.equal(reviews.expectedScenePredecessor('C'), 'A');
  reviews.end();
  reviews.observe(status(body, 'D').job, backend.id);
  assert.equal(reviews.expectedScenePredecessor('D'), undefined);
  assert.equal(reviews.expectedScenePredecessor('C'), undefined);
});

test('an interrupted recheck consumes the source callback before a nested refresh', () => {
  const reviews = createBuildReviewSession({ captureFilters: assert.fail });
  const completions = [];
  const body = reviews.start({ ...origin, fromSource: true, onReviewed(...args) {
    completions.push(args);
    if (completions.length === 1) reviews.observe(job, backend.id);
  } }, {});
  const state = status(body), { job } = state;
  job.status = 'cancelled'; job.plan = null;
  reviews.accept(state, true); reviews.observe(job, backend.id);
  assert.deepEqual(completions, [[job.id, undefined]]);
  assert.equal(reviews.baselineJobId, undefined);
  assert.deepEqual(reviews.changes, { unavailable: true });
});

test('a report walk guards the previous editor until selection and transfers the new row after commit', async () => {
  const reviews = createBuildReviewSession({ captureFilters: assert.fail });
  const state = status(reviews.start(origin, {}));
  const rows = buildProblemsSnapshot(state.job, backend.id, code => code).rows;
  let session = 1, edited = false;
  const context = () => ({ valid: true, inSource: true, backendIdentity: canonicalJson(backend), session, status: state, baselineJobId: state.job.id });
  const captured = captureProblemOrigin(rows[0], context());
  assert.equal(captureProblemOrigin({ ...rows[0], severity: 'info' }, context()), null);
  const order = [], guards = [];
  const walk = createBuildReportNavigation(captured, [0, 1], {
    context, label: code => code,
    problems: { navigationIndices: () => [0, 1], fileSteps: () => null },
    async readStatus({ refresh }) { assert.equal(refresh, false); return structuredClone(state); },
    async openSource(path, diagnostic, { stepCurrent }) {
      assert.equal(stepCurrent(), true);
      if (guards.length) assert.equal(guards[0](), false);
      guards.push(stepCurrent);
      if (guards.length === 1) return false;
      edited = true;
      assert.equal(stepCurrent(), false);
      return { focus() { order.push(path); } };
    },
    beginRepair({ diagnostic }) { order.push(diagnostic.index); },
  });
  const guard = { signal: new AbortController().signal, isCurrent: () => !edited };
  assert.equal(await walk.navigation.move(1, guard), false);
  assert.equal(guards[0](), false);
  assert.equal(await walk.navigation.move(1, guard), true);
  assert.deepEqual(order, [1, 'night/demo.json']);
  session++;
  assert.equal(walk.navigation.current(), false);
});

test('explicit selection drift retires that task, not its cancellation handle or a new plan of the same snapshot', () => {
  const reviews = createBuildReviewSession({ captureFilters: assert.fail });
  const state = status(reviews.start(origin, {}));
  const handoff = ({ job }) => reviews.canContinue({ job, targetId: project.id, planJob: job.id, snapshotId: job.plan.snapshotId });
  const cached = structuredClone(state); delete cached.selectionCurrent;
  reviews.accept(cached, true);
  assert.equal(handoff(cached), true);
  reviews.accept({ ...state, selectionCurrent: false }, true);
  assert.equal(reviews.owns(state.job), true);
  assert.equal(handoff(state), false);
  reviews.accept(cached, true);
  assert.equal(handoff(cached), false);
  reviews.end();
  const fresh = status(reviews.start(origin, { status: cached }), 'B');
  reviews.accept(fresh, true);
  assert.equal(handoff(fresh), true);
});

test('an explicit plan must not acknowledge the task seen before dispatch', () => {
  const reviews = createBuildReviewSession({ captureFilters: assert.fail });
  const state = status(reviews.start(origin, { status: { job: { id: 'A' } } }));
  assert.throws(() => reviews.accept(state, true), { errorCode: 'build_review_replaced' });
  assert.equal(reviews.owns(state.job), false);
});
