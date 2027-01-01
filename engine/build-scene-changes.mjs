// A review describes saved inputs. It cannot authorize generation, restore a
// snapshot, or say whether two versions look or play the same.
import { captureDiagnosticBaseline } from './build-diagnostic-changes.mjs';
import { canonicalJson } from './canonical-json.mjs';
import { PROJECT_ASSEMBLY_MAX_SCENES as limit } from './project-assembly.mjs';
import { projectRuntimeUuid as uuid } from './project-runtime-contracts.mjs';
import { dispatchStudioCoreSceneChanges, getStudioCoreSceneChangesMetadata } from './studio-core.mjs';
import { captureSavedQueryData } from './saved-query-data.mjs';
import { createError } from './service-error.mjs';

export const SCENE_CHANGE_LIMIT = limit * 2;
const invalid = () => createError(422, 'Invalid assembly review comparison.', {}, 'build_scene_changes_invalid');
const invalidOffset = () => createError(400, 'Invalid scene comparison offset.', {}, 'build_scene_offset_invalid');
const revision = value => typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value);
const title = value => typeof value === 'string' && value.length <= 160 && value.trim() && !/[\x00-\x1f\uD800-\uDFFF]/u.test(value);
const sections = ['actors', 'behaviors', 'resources', 'audio', 'animation', 'physics', 'camera2d', 'hud2d'];

// A member path is repeated in its actor declarations and local field
// locations. Attribute that path once. Preserve every dependency path and
// every other property, without modifying the frozen plan or its source map.
function actorInputs(actors, scene) {
  const location = value => {
    if (value?.objectId !== scene.objectId || value.sourcePath !== scene.sourcePath) return value;
    const { sourcePath, ...rest } = value;
    return rest;
  };
  return actors.map(actor => ({
    ...actor,
    ...(actor.declaration && { declaration: location(actor.declaration) }),
    ...(actor.fieldSources && { fieldSources: Object.fromEntries(Object.entries(actor.fieldSources)
      .map(([name, field]) => [name, location(field)])) }),
  }));
}

// Attribute differences to resolved plan sections, not to presumed edits of
// individual files. Keep a remainder so new plan inputs are never ignored.
function fingerprints(member, digest) {
  const { worldRevision, scene, ...rest } = member;
  const { sourceRevision, sourcePath, ...settings } = scene;
  const hashes = { scenePath: digest(sourcePath), scene: digest(canonicalJson(settings)) };
  for (const key of sections) {
    if (!Object.hasOwn(rest, key)) continue;
    hashes[key] = digest(canonicalJson(key === 'actors' ? actorInputs(rest[key], scene) : rest[key]));
    delete rest[key];
  }
  hashes.plan = digest(canonicalJson(rest));
  return Object.freeze(hashes);
}

// Called only with the host's resolved, resource-checked assembly. Consume the
// same observation as the plan. Retain no author text, script or resource bytes.
export function captureSceneBaseline(job, plan, digest) {
  if (job?.status !== 'succeeded' || plan?.kind !== 'project') return null;
  const owner = captureDiagnosticBaseline(job);
  if (!owner || owner.targetKind !== 'project' || owner.targetId !== plan.assembly?.objectId
    || !uuid(owner.jobId) || !uuid(owner.targetId) || !plan.projectId || !plan.worldId
    || (owner.worldId && owner.worldId !== plan.worldId) || !revision(plan.assembly.sourceRevision)
    || typeof plan.assembly.sourcePath !== 'string' || !plan.assembly.sourcePath
    || !Array.isArray(plan.scenes) || !plan.scenes.length || plan.scenes.length > limit) return null;
  const members = new Set(), scenes = [];
  for (const member of plan.scenes) {
    // The World revision advances even for edits to unrelated documents.
    // All other inputs to this member, including shared dependencies, count.
    const { scene } = member;
    if (member.kind !== 'scene2d' || member.projectId !== plan.projectId || member.worldId !== plan.worldId
      || member.worldRevision !== plan.worldRevision || !uuid(scene?.objectId) || members.has(scene.objectId)
      || !title(scene.title) || !revision(scene.sourceRevision) || typeof scene.sourcePath !== 'string' || !scene.sourcePath) return null;
    members.add(scene.objectId);
    scenes.push(Object.freeze({ sceneId: scene.objectId, title: scene.title, sourceRevision: scene.sourceRevision,
      inputs: fingerprints(member, digest) }));
  }
  if (!members.has(plan.entrySceneId)) return null;
  return Object.freeze({ jobId: owner.jobId, backendId: owner.backendId, targetId: owner.targetId,
    projectId: plan.projectId, worldId: plan.worldId, assemblyRevision: plan.assembly.sourceRevision,
    assemblyPath: digest(plan.assembly.sourcePath),
    entrySceneId: plan.entrySceneId, inputMap: plan.inputMap ? digest(canonicalJson(plan.inputMap)) : null,
    scenes: Object.freeze(scenes) });
}

// The host owns the pair of saved jobs. Rust owns member matching, change
// classification, whole-receipt validation and the UTF-8 page budget.
function review(request) {
  let result;
  try {
    result = dispatchStudioCoreSceneChanges({ protocolVersion: 1, ...request });
  } catch (error) {
    if (request.operation === 'sceneChanges.compare' && error?.errorCode === 'build_scene_changes_unrelated') return null;
    if (error?.errorCode === 'studio_core_unavailable') {
      throw createError(422, 'Assembly review comparisons are unavailable.', {}, 'build_scene_changes_unavailable');
    }
    if (error?.errorCode === 'build_scene_offset_invalid') throw invalidOffset();
    throw invalid();
  }
  for (const row of result.scenes) {
    Object.freeze(row.changedInputs);
    Object.freeze(row);
  }
  Object.freeze(result.scenes);
  return Object.freeze(result);
}

export function compareSceneBaselines(previous, current) {
  if (!previous || !current || !getStudioCoreSceneChangesMetadata().ready) return null;
  return review({ operation: 'sceneChanges.compare', previous, current });
}

export function validateSceneChanges(input) {
  return review({ operation: 'sceneChanges.inspect', receipt: captureSavedQueryData(input, invalid), offset: null });
}

// The editor and the read port must bind the receipt to the same plan.
export function reviewedSceneChanges(job) {
  if (job?.kind !== 'plan' || job.status !== 'succeeded' || job.diagnosticsIncomplete
    || job.targetKind !== 'project' || job.plan?.kind !== 'project' || !job.plan.sceneChanges) return null;
  const changes = validateSceneChanges(job.plan.sceneChanges);
  if (changes.jobId !== job.id || changes.previousJobId !== job.previousPlanJobId || changes.backendId !== job.backendId
    || changes.targetId !== job.sceneId || changes.targetId !== job.targetId || changes.entrySceneId !== job.plan.entrySceneId
    || changes.scenes.filter(row => row.change !== 'removed').length !== job.plan.sceneCount) throw invalid();
  return changes;
}

export function sceneChangesPage(input, offset) {
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > SCENE_CHANGE_LIMIT) throw invalidOffset();
  return review({ operation: 'sceneChanges.inspect', receipt: captureSavedQueryData(input, invalid), offset });
}
