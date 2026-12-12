// Host-independent selection from admitted session state. A progress request
// identifies an observed checkpoint; it never supplies values or file paths.
import { validateGameProgressProfile, gameProgressError } from './game-progress.mjs';
import { validateProjectAssemblyPlan } from './project-assembly-plan-contract.mjs';
import { validateProjectSharedStateSnapshot, PROJECT_SHARED_STATE_LIMITS } from './project-shared-state.mjs';
import { PROJECT_RUNTIME_MAX_VISITS, copyProjectRuntimeData, projectRuntimeExact as exact, projectRuntimeUuid as uuid, freezeProjectRuntimeData } from './project-runtime-contracts.mjs';

export const GAME_PROGRESS_RUNTIME_PROTOCOL = 1;
export const GAME_PROGRESS_RUNTIME_CAPABILITY = 'project.progress-port';
export const GAME_PROGRESS_RUNTIME_MAX_REQUESTS = 64;
const fail = (code = 'game_progress_runtime_anchor_invalid', message = 'The progress request does not identify the current admitted checkpoint.') => { throw gameProgressError(code, message, 409); };

export function validateGameProgressRuntimeAnchor(input) {
  let value;
  try { value = copyProjectRuntimeData(input); } catch { fail(); }
  if (!exact(value, ['visitIndex', 'sceneId', 'bindingId', 'instanceId', 'objectId', 'stateRevision'])
    || !Number.isInteger(value.visitIndex) || value.visitIndex < 1 || value.visitIndex > PROJECT_RUNTIME_MAX_VISITS
    || !['sceneId', 'bindingId', 'instanceId', 'objectId'].every(key => uuid(value[key]))
    || !Number.isInteger(value.stateRevision) || value.stateRevision < 0 || value.stateRevision > PROJECT_SHARED_STATE_LIMITS.mutations) fail();
  return freezeProjectRuntimeData(value);
}

export function selectGameProgressRuntimeEntries(input) {
  // Capture only needed observation fields without invoking caller accessors.
  const request = input && typeof input === 'object' ? Object.getOwnPropertyDescriptors(input) : {};
  if (Reflect.ownKeys(request).length !== 4 || ['profile', 'anchor', 'project', 'plan'].some(key => !Object.hasOwn(request[key] || {}, 'value'))) fail();
  const profile = validateGameProgressProfile(request.profile.value);
  const anchor = validateGameProgressRuntimeAnchor(request.anchor.value);
  const plan = validateProjectAssemblyPlan(request.plan.value);
  if (profile.gameId !== plan.projectId || profile.assemblyId !== plan.assembly.objectId) fail('game_progress_runtime_identity_mismatch', 'The progress profile must match the frozen game and assembly identities.');
  const source = request.project.value;
  if (!source || typeof source !== 'object') fail();
  const descriptors = Object.getOwnPropertyDescriptors(source), selected = {};
  for (const key of ['assemblyId', 'activeSceneId', 'visits', 'sharedState']) {
    if (!Object.hasOwn(descriptors[key] || {}, 'value')) fail();
    selected[key] = descriptors[key].value;
  }
  let project;
  try { project = copyProjectRuntimeData(selected); } catch { fail(); }
  if (!Array.isArray(project.visits)) fail();
  const visit = project.visits.at(-1);
  if (project.assemblyId !== profile.assemblyId || project.activeSceneId !== anchor.sceneId
    || project.visits.length !== anchor.visitIndex
    || !visit || visit.index !== anchor.visitIndex || visit.sceneId !== anchor.sceneId || visit.phase !== 'ready') fail();
  const scene = plan.scenes.find(item => item.scene.objectId === anchor.sceneId);
  if (!scene?.behaviors?.bindings.some(binding => ['bindingId', 'instanceId', 'objectId'].every(key => binding[key] === anchor[key]))) fail();
  let state;
  try { state = validateProjectSharedStateSnapshot(project.sharedState); } catch { fail(); }
  if (state.revision !== anchor.stateRevision) fail();
  const allowed = new Set(profile.keys);
  return freezeProjectRuntimeData(state.entries.filter(entry => allowed.has(entry.key)).map(({ key, value }) => ({ key, value })));
}
