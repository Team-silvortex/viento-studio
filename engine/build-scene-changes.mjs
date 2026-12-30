// A review describes saved inputs. It cannot authorize generation, restore a
// snapshot, or say whether two versions look or play the same.
import { captureDiagnosticBaseline } from './build-diagnostic-changes.mjs';
import { canonicalJson } from './canonical-json.mjs';
import { PROJECT_ASSEMBLY_MAX_SCENES as limit } from './project-assembly.mjs';
import { projectRuntimeUuid as uuid, projectRuntimeExact as exact } from './project-runtime-contracts.mjs';
import { captureSavedQueryData } from './saved-query-data.mjs';
import { createError } from './service-error.mjs';

export const SCENE_CHANGE_LIMIT = limit * 2;
const invalid = () => createError(422, 'Invalid assembly review comparison.', {}, 'build_scene_changes_invalid');
const revision = value => typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value);
const title = value => typeof value === 'string' && value.length <= 160 && value.trim() && !/[\x00-\x1f\uD800-\uDFFF]/u.test(value);
const sections = ['actors', 'behaviors', 'resources', 'audio', 'animation', 'physics', 'camera2d', 'hud2d'];
const areas = ['scene', ...sections, 'plan'];

// Attribute differences to resolved plan sections, not to presumed edits of
// individual files. Keep a remainder so new plan inputs are never ignored.
function fingerprints(member, digest) {
  const { worldRevision, scene, ...rest } = member;
  const { sourceRevision, ...settings } = scene;
  const hashes = { scene: digest(canonicalJson(settings)) };
  for (const key of sections) {
    if (!Object.hasOwn(rest, key)) continue;
    hashes[key] = digest(canonicalJson(rest[key]));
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
      || !title(scene.title) || !revision(scene.sourceRevision)) return null;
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

// Order changes concern the common subsequence. Inserting/removing a member
// alone does not reorder all the members that follow it.
function reordered(rows) {
  let last = -1;
  for (const row of rows) {
    if (row.previousIndex === null || row.change === 'removed') continue;
    if (last > row.previousIndex) return true;
    last = row.previousIndex;
  }
  return false;
}

export function compareSceneBaselines(previous, current) {
  if (!previous || !current || previous.jobId === current.jobId || previous.backendId !== current.backendId
    || previous.projectId !== current.projectId || previous.worldId !== current.worldId
    || previous.targetId !== current.targetId) return null;
  const prior = new Map(previous.scenes.map((row, index) => [row.sceneId, index]));
  const scenes = current.scenes.map(({ sceneId, title, sourceRevision, inputs }) => {
    const previousIndex = prior.get(sceneId) ?? null;
    prior.delete(sceneId);
    const old = previousIndex === null ? null : previous.scenes[previousIndex];
    const changedInputs = Object.freeze(old ? areas.filter(key => old.inputs[key] !== inputs[key]) : []);
    const change = !old ? 'added' : old.sourceRevision !== sourceRevision ? 'source'
      : changedInputs.length ? 'inputs' : 'unchanged';
    return Object.freeze({ sceneId, title, change, previousIndex, changedInputs });
  });
  for (const [sceneId, previousIndex] of prior) {
    scenes.push(Object.freeze({ sceneId, title: previous.scenes[previousIndex].title, change: 'removed', previousIndex,
      changedInputs: Object.freeze([]) }));
  }
  const inputMapChange = previous.inputMap === current.inputMap ? 'unchanged'
    : previous.inputMap === null ? 'added' : current.inputMap === null ? 'removed' : 'changed';
  return Object.freeze({ jobId: current.jobId, previousJobId: previous.jobId, backendId: current.backendId,
    targetId: current.targetId, targetKind: 'project', assemblyChanged: previous.assemblyRevision !== current.assemblyRevision,
    assemblyMoved: previous.assemblyPath !== current.assemblyPath,
    previousEntrySceneId: previous.entrySceneId, previousEntryTitle: previous.scenes.find(row => row.sceneId === previous.entrySceneId).title,
    entrySceneId: current.entrySceneId, orderChanged: reordered(scenes),
    inputMapChange, scenes: Object.freeze(scenes) });
}

// Validate the whole receipt, including rows beyond the requested page, before
// exposing it to the editor or to a read-only task inspector.
export function validateSceneChanges(input) {
  const value = captureSavedQueryData(input, invalid);
  if (!exact(value, ['jobId', 'previousJobId', 'backendId', 'targetId', 'targetKind', 'assemblyChanged', 'assemblyMoved',
    'previousEntrySceneId', 'previousEntryTitle', 'entrySceneId', 'orderChanged', 'inputMapChange', 'scenes'])) throw invalid();
  const { jobId, previousJobId, backendId, targetId, targetKind, previousEntrySceneId, entrySceneId,
    assemblyChanged, assemblyMoved, orderChanged, inputMapChange, scenes } = value;
  if (![jobId, previousJobId, targetId, previousEntrySceneId, entrySceneId].every(uuid)
    || jobId === previousJobId || typeof backendId !== 'string' || !backendId || backendId.length > 128
    || /[\x00-\x1f\x7f]/.test(backendId) || targetKind !== 'project' || !title(value.previousEntryTitle) || typeof assemblyChanged !== 'boolean'
    || typeof assemblyMoved !== 'boolean' || typeof orderChanged !== 'boolean'
    || !['unchanged', 'added', 'removed', 'changed'].includes(inputMapChange)
    || !Array.isArray(scenes) || scenes.length > SCENE_CHANGE_LIMIT) throw invalid();
  const members = new Set(), indices = new Set();
  let lastRemoved = -1, count = 0, previousEntry = false, currentEntry = false, membershipChanged = false;
  for (const row of scenes) {
    if (!exact(row, ['sceneId', 'title', 'change', 'previousIndex', 'changedInputs']) || !uuid(row.sceneId)
      || members.has(row.sceneId) || row.sceneId === targetId || !title(row.title)
      || !['added', 'removed', 'source', 'inputs', 'unchanged'].includes(row.change)) throw invalid();
    const inputs = row.changedInputs;
    if (!Array.isArray(inputs) || inputs.length > areas.length
      || inputs.some((key, i) => areas.indexOf(key) <= (i ? areas.indexOf(inputs[i - 1]) : -1))
      || (row.change !== 'source' && (row.change === 'inputs') !== Boolean(inputs.length))) throw invalid();
    Object.freeze(inputs);
    members.add(row.sceneId);
    if (row.change === 'added') {
      if (row.previousIndex !== null) throw invalid();
      membershipChanged = true;
    } else {
      const index = row.previousIndex;
      if (!Number.isSafeInteger(index) || index < 0 || index >= limit || indices.has(index)) throw invalid();
      indices.add(index);
      if (row.sceneId === previousEntrySceneId) previousEntry = row.change === 'source' || row.title === value.previousEntryTitle;
    }
    if (row.change === 'removed') {
      if (row.previousIndex <= lastRemoved) throw invalid();
      lastRemoved = row.previousIndex;
      membershipChanged = true;
    } else {
      if (lastRemoved !== -1 || ++count > limit) throw invalid();
      if (row.sceneId === entrySceneId) currentEntry = true;
    }
    Object.freeze(row);
  }
  if (!previousEntry || !currentEntry || Math.max(...indices) !== indices.size - 1 || orderChanged !== reordered(scenes)
    || !assemblyChanged && (membershipChanged || orderChanged || previousEntrySceneId !== entrySceneId
      || inputMapChange === 'added' || inputMapChange === 'removed')) throw invalid();
  Object.freeze(scenes);
  return Object.freeze(value);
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
  const { scenes, ...header } = validateSceneChanges(input);
  const total = scenes.length;
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > total) {
    throw createError(400, 'Invalid scene comparison offset.', {}, 'build_scene_offset_invalid');
  }
  const encoder = new TextEncoder();
  for (let end = Math.min(total, offset + 16); end >= offset; end--) {
    const result = { ...header, offset, total, nextOffset: end < total ? end : null, scenes: scenes.slice(offset, end) };
    if (encoder.encode(JSON.stringify(result)).length <= 4096) {
      if (end === offset && end < total) throw invalid();
      Object.freeze(result.scenes);
      return Object.freeze(result);
    }
  }
  throw invalid();
}
