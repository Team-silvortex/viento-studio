// A retained build can survive catalog changes. Bind each result to the
// accepted backend, selected object, build and immutable input snapshot at
// the time of use. Only the caller knows which IDs it has already revoked.
import { capturePlaytestTask } from './project-playtest-task.mjs';
import { canonicalJson } from './canonical-json.mjs';
import { canExecuteBackend } from './backend-capabilities.mjs';
import { projectRuntimeExact, projectRuntimeUuid } from './project-runtime-contracts.mjs';
import { querySceneRuntimeObservation } from './scene-runtime-query.mjs';
import { queryProjectRuntimeObservation } from './project-runtime-query.mjs';
import { validateProjectPhysics2DObservation } from './project-physics2d-trace.mjs';
import { validateProjectEventPositions } from './project-event-positions-query.mjs';

const revision = value => typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value);
const memberFields = ['sceneId', 'title', 'sourcePath', 'sourceRevision', 'planSchemaVersion', 'runtimeProtocolVersion'];

export function backendSignature(backend) {
  try { return canonicalJson(backend ?? null); } catch { return ''; }
}

export function projectTarget(status, targetId) {
  return status?.scenes?.find(scene => scene.id === targetId)?.kind === 'project'
    || status?.latestBuild?.sceneId === targetId && status.latestBuild.targetKind === 'project';
}

export function matchedBuild({ status, targetId, backendIdentity, invalidatedBuilds }) {
  const build = status?.latestBuild;
  if (!build || !backendIdentity || backendIdentity !== backendSignature(status.backend)
    || build.sceneId !== targetId || build.backendId !== status.backend?.id
    || typeof build.id !== 'string' || !build.id || invalidatedBuilds.has(build.id)) return null;
  return build;
}

function matchedRun(scope, allowSuite = false) {
  const { status, targetId, invalidatedRuntimeJobs } = scope;
  const job = status?.job;
  if (!job || job.kind !== 'run' && !(allowSuite && job.kind === 'suite')
    || typeof job.id !== 'string' || !job.id || invalidatedRuntimeJobs.has(job.id)) return null;
  const build = matchedBuild(scope);
  if (!build || job.sceneId !== targetId || job.backendId !== build.backendId
    || job.buildId !== build.id || job.snapshotId !== build.snapshotId || !revision(job.snapshotId)) return null;
  const project = projectTarget(status, targetId);
  if (project && (job.targetKind !== 'project' || build.targetKind !== 'project')) return null;
  return { job, build, project };
}

export function matchedPlaytest(scope) {
  const run = matchedRun(scope);
  if (!run?.project || run.job.mode !== 'playtest' || run.job.targetId !== scope.targetId
    || !canExecuteBackend(scope.status.backend, 'windowPreview', scope.status.platform)) return null;
  if (!run.job.playtest) return null;
  // The panel and the typed control surface consume the same primitive
  // counters. Only the editor resolves a title from the matching build.
  try {
    const playtest = capturePlaytestTask(run.job);
    if (!playtest) return null;
    const scene = run.build.scenes?.find(member => member.sceneId === playtest.sceneId);
    if (playtest.sceneId !== null && !scene) return null;
    return { playtest, title: scene?.title ?? '' };
  } catch { return null; }
}

export function physicsReplayJob(scope) {
  const run = matchedRun(scope);
  if (!run?.project || run.job.targetId !== scope.targetId
    || !['running', 'succeeded', 'failed', 'cancelled', 'timeout'].includes(run.job.status)) return null;
  return run.job;
}

function frozenRuntimeMembers(build, backend) {
  if (!Array.isArray(build.scenes) || build.scenes.length < 1 || build.scenes.length > 32 || build.sceneCount !== build.scenes.length) return null;
  const members = new Map();
  for (const member of build.scenes) {
    if (!projectRuntimeExact(member, memberFields) || !projectRuntimeUuid(member.sceneId) || members.has(member.sceneId)
      || typeof member.title !== 'string' || member.title.length > 4096
      || typeof member.sourcePath !== 'string' || !member.sourcePath || member.sourcePath.length > 4096
      || /[\\\0]/.test(member.sourcePath) || member.sourcePath.startsWith('/') || /^[A-Za-z]:\//.test(member.sourcePath)
      || !revision(member.sourceRevision)
      || ![1, 2, 3].includes(member.planSchemaVersion) || ![1, 2, 3].includes(member.runtimeProtocolVersion)
      || !backend.plans.some(plan => plan.kind === 'scene2d' && plan.schemaVersion === member.planSchemaVersion
        && plan.runtimeProtocolVersion === member.runtimeProtocolVersion)) return null;
    const parts = member.sourcePath.split('/').filter(part => part && part !== '.');
    if (!parts.length || parts.includes('..') || parts[0].startsWith('.')) return null;
    members.set(member.sceneId, member);
  }
  return members.has(build.entrySceneId) ? members : null;
}

function executable(status, headlessOnly = false) {
  return canExecuteBackend(status.backend, 'headlessLogic', status.platform)
    || !headlessOnly && canExecuteBackend(status.backend, 'windowPreview', status.platform);
}

function identity({ backendIdentity, targetId }, job) {
  return [backendIdentity, job.id, job.buildId, job.snapshotId, targetId];
}

// Runtime selection follows the active scene visit. An exit revokes the
// previous visit immediately, including when the next scene is the same.
export function runtimeObservation(scope) {
  const { status, targetId } = scope;
  if (!status?.supported || !status.job?.runtime) return null;
  const run = matchedRun(scope, true);
  if (!run || !executable(status)) return null;
  const { job, build, project } = run;
  try {
    const switching = project && (Object.hasOwn(build, 'scenes') || Object.hasOwn(job.runtime, 'project'));
    const view = switching ? queryProjectRuntimeObservation(job.runtime) : querySceneRuntimeObservation(job.runtime);
    const sceneObjectId = switching ? view.project.activeSceneId : project ? build.entrySceneId : targetId;
    let members = null, visit = null;
    if (switching) {
      members = frozenRuntimeMembers(build, status.backend);
      if (!members || view.project.assemblyId !== targetId || view.project.entrySceneId !== build.entrySceneId
        || !members.has(sceneObjectId) || view.project.visits.some(item => !members.has(item.sceneId))
        || members.get(sceneObjectId).runtimeProtocolVersion !== view.protocolVersion) return null;
      visit = view.project.visits.at(-1) || null;
    }
    if (view.sceneObjectId !== sceneObjectId || !status.backend.plans.some(item => item.kind === 'scene2d'
      && item.runtimeProtocolVersion === view.protocolVersion)) return null;
    const session = identity(scope, job);
    return { view, project, members, sessionOwner: JSON.stringify(session),
      owner: JSON.stringify([...session, sceneObjectId, visit?.index ?? 0,
        visit?.phase === 'left' ? 'between-scenes' : 'in-scene', members && [...members.values()]]) };
  } catch { return null; }
}

// Physics and event positions can each outlive the runtime and ledger tails.
// Validate only the requested stream. A malformed sibling cannot hide it.
function projectObservation(scope, run, view, members) {
  return { view, sessionOwner: JSON.stringify([...identity(scope, run.job), [...members.values()]]) };
}

export function physicsObservation(scope) {
  const { status, targetId } = scope;
  if (!status?.supported || !status.job?.physics) return null;
  const run = matchedRun(scope);
  if (!run?.project || !executable(status, true) || !status.backend.capabilities.includes('physics.observe2d')) return null;
  try {
    const members = frozenRuntimeMembers(run.build, status.backend);
    if (!members) return null;
    const view = validateProjectPhysics2DObservation(run.job.physics);
    if (view.assemblyId !== targetId || view.samples.some(sample => !members.has(sample.sceneId))) return null;
    return projectObservation(scope, run, view, members);
  } catch { return null; }
}

export function eventPositionsObservation(scope) {
  const { status, targetId } = scope;
  if (!status?.supported || !status.job?.eventPositions) return null;
  const run = matchedRun(scope);
  if (!run?.project || !executable(status) || run.job.targetId !== targetId || run.build.targetId !== targetId
    || !status.backend.capabilities.includes('project.events') || !status.backend.capabilities.includes('runtime.execution-frames')) return null;
  try {
    const members = frozenRuntimeMembers(run.build, status.backend);
    if (!members) return null;
    const view = validateProjectEventPositions(run.job.eventPositions);
    if (view.items.some(item => !members.has(item.origin.sceneId)
      || item.deliveries.some(delivery => !members.has(delivery.origin.sceneId)))) return null;
    return projectObservation(scope, run, view, members);
  } catch { return null; }
}
