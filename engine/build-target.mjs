// Shared target/entry distinction. Single-scene plans retain their exact DTOs.
import { resolveScene2DPlan } from './build-plan.mjs';
import { hasProjectAssemblyMarker } from './project-assembly.mjs';
import { findSavedDocument } from './saved-target.mjs';
import { createProjectAssemblyPlan } from './project-assembly-plan.mjs';

// Resolve against the supplied observation only, whether live or frozen.
// A damaged assembly still needs assembly diagnostics. All other explicit
// build requests retain the scene planner's missing/format diagnostics.
export function resolveBuildTarget(observed, targetRef) {
  const document = findSavedDocument(observed.source.documents, targetRef);
  if (hasProjectAssemblyMarker(document?.content)) {
    return { kind: 'project', planned: createProjectAssemblyPlan(observed, targetRef) };
  }
  return { kind: 'scene2d', ...resolveScene2DPlan(observed, targetRef) };
}

export function createBuildTargetPlan(observed, targetRef) {
  return resolveBuildTarget(observed, targetRef).planned;
}

export const buildTargetIdentity = plan => plan?.kind === 'project' ? plan.assembly : plan?.scene;
export const scenePlans = plan => plan?.kind === 'project' ? plan.scenes : plan ? [plan] : [];
export const entryScenePlan = plan => plan?.kind === 'project' ? plan.scenes.find(scene => scene.scene.objectId === plan.entrySceneId) || null : plan;

export function summarizeBuildTargetPlan(plan) {
  const plans = scenePlans(plan), behavioral = plans.filter(scene => scene.behaviors);
  return {
    title: buildTargetIdentity(plan).title,
    actorCount: plans.reduce((sum, scene) => sum + scene.actors.length, 0),
    resourceCount: plan.resources.length,
    ...(plan.kind === 'project' ? { kind: 'project', sceneCount: plans.length, entrySceneId: plan.entrySceneId } : {}),
    ...(behavioral.length ? {
      behaviorBindingCount: behavioral.reduce((sum, scene) => sum + scene.behaviors.bindings.length, 0),
      behaviorSourceCount: new Set(behavioral.flatMap(scene => scene.behaviors.sources.map(source => source.objectId))).size,
    } : {}),
  };
}

// Shared eligibility for finite project-entry control and verification. The
// generated project still runs as a whole; these features admit data-only entry scenes.
export function isProjectControlEntryEligible(plan) {
  if (plan?.kind !== 'project' || plan.schemaVersion !== 1) return false;
  const entry = entryScenePlan(plan);
  return Boolean(entry && [1, 2].includes(entry.schemaVersion) && !entry.behaviors && !entry.animation && !entry.physics && !entry.audio);
}
