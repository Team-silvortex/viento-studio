import { captureScenePhysics2DCreationContext } from '../../engine/scene-physics2d-creation-contract.mjs';
import { captureSceneAnimationClipDirectory } from '../../engine/scene-behavior-create-animation.mjs';
import { captureSceneBehaviorCreateReferences } from '../../engine/scene-behavior-create-references.mjs';
import { captureSceneBehaviorReferenceDirectory } from '../../engine/scene-behavior-reference-directory.mjs';
import { leselangError, leselangText, leselangObject } from '../../engine/leselang-control.mjs';
import { freeze, copy, checkSignal } from './leselang-execution.mjs';

// A single verified saved-World view owns these reads. No promise or
// validation result is shared across programs, revisions or assemblies.
export function createLeselangSceneQueries({ view, signal, domainScene, conflict,
  inspectBehaviorCreation, inspectBehaviorReferences, inspectAnimationDirectory, inspectPhysics2DCreation }) {
  const creationReads = new Map(), animationReads = new Map(), referenceReads = new Map(), physicsCreationReads = new Map();
  async function creation(sceneId) {
    leselangText(sceneId);
    if (typeof inspectBehaviorCreation !== 'function') throw leselangError('leselang_domain_unavailable', 'Behavior creation inspection is unavailable.', 422);
    if (!creationReads.has(sceneId)) creationReads.set(sceneId, (async () => {
      const raw = await inspectBehaviorCreation({ sceneObjectId: sceneId }); checkSignal(signal);
      domainScene(raw, sceneId, 'baseRevision');
      if (raw?.format !== 'viento-behavior-creation-context' || raw.schemaVersion !== 1
        || !Array.isArray(raw.scene.instances) || !Array.isArray(raw.sources) || !Array.isArray(raw.documentTypes)) {
        throw leselangError('leselang_domain_invalid', 'The behavior creation directory is invalid.', 422);
      }
      for (const source of raw.sources) {
        const object = leselangObject(view, source.objectId), ref = object.documentRefs[0];
        if (source.sourcePath !== ref?.sourcePath || source.sourceRevision !== ref?.sourceRevision) throw conflict();
      }
      return freeze(copy(raw));
    })());
    return creationReads.get(sceneId);
  }
  async function physicsCreation(sceneId) {
    leselangText(sceneId);
    if (typeof inspectPhysics2DCreation !== 'function') throw leselangError('leselang_domain_unavailable', 'Physics2D creation inspection is unavailable.', 422);
    if (!physicsCreationReads.has(sceneId)) physicsCreationReads.set(sceneId, (async () => {
      const raw = await inspectPhysics2DCreation({ sceneObjectId: sceneId }); checkSignal(signal);
      domainScene(raw, sceneId, 'baseRevision');
      let catalog;
      try { catalog = captureScenePhysics2DCreationContext(raw, sceneId); }
      catch { throw leselangError('leselang_domain_invalid', 'The Physics2D creation directory is invalid.', 422); }
      for (const entry of [...catalog.targets, ...(catalog.manifest ? [catalog.manifest] : [])]) {
        const object = leselangObject(view, entry.objectId), ref = object.documentRefs[0];
        if (entry.sourcePath !== ref?.sourcePath || entry.sourceRevision !== undefined && entry.sourceRevision !== ref.sourceRevision
          || entry.objectRevision !== undefined && entry.objectRevision !== object.revision) throw conflict();
      }
      return catalog;
    })());
    return physicsCreationReads.get(sceneId);
  }
  async function animation(sceneId) {
    leselangText(sceneId);
    if (typeof inspectAnimationDirectory !== 'function') throw leselangError('leselang_domain_unavailable', 'Animation directory inspection is unavailable.', 422);
    if (!animationReads.has(sceneId)) animationReads.set(sceneId, (async () => {
      const raw = await inspectAnimationDirectory({ sceneObjectId: sceneId }); checkSignal(signal);
      domainScene(raw, sceneId, 'revision');
      return { raw: freeze(copy(raw)), directory: captureSceneAnimationClipDirectory(raw, sceneId) };
    })());
    return animationReads.get(sceneId);
  }
  const creationOrigin = catalog => ({ worldId: catalog.worldId, baseRevision: catalog.baseRevision,
    scene: Object.fromEntries(['objectId', 'objectRevision', 'sourcePath', 'sourceRevision'].map(key => [key, catalog.scene[key]])) });
  function validateReferenceTargets(catalog, assemblyId) {
    if (assemblyId !== null && catalog.selectedAssembly?.objectId !== assemblyId
      || assemblyId === null && catalog.selectedAssembly !== null) throw conflict();
    const entries = [...catalog.instances, ...catalog.assemblies,
      ...(catalog.selectedAssembly ? [catalog.selectedAssembly, ...catalog.selectedAssembly.members,
        ...(catalog.selectedAssembly.inputMap ? [catalog.selectedAssembly.inputMap] : [])] : [])];
    for (const entry of entries) {
      const object = view.objects.find(item => item.id === entry.objectId), ref = object?.documentRefs[0];
      if (entry.sourcePath !== ref?.sourcePath || entry.sourceRevision !== ref?.sourceRevision) throw conflict();
    }
  }
  // Saved menus and courses may already have a behavior manifest. Never
  // relax the first-creation admission gate to inspect these scenes.
  async function savedReferences(sceneId, assemblyId) {
    leselangText(sceneId); leselangText(assemblyId);
    if (typeof inspectBehaviorReferences !== 'function') throw leselangError('leselang_domain_unavailable', 'Behavior reference inspection is unavailable.', 422);
    const key = JSON.stringify(['saved-reference', sceneId, assemblyId]);
    if (!referenceReads.has(key)) referenceReads.set(key, (async () => {
      const raw = await inspectBehaviorReferences({ sceneObjectId: sceneId, assemblyObjectId: assemblyId });
      checkSignal(signal);
      const catalog = captureSceneBehaviorReferenceDirectory(raw, sceneId);
      domainScene(catalog, sceneId, 'revision');
      validateReferenceTargets(catalog, assemblyId);
      return catalog;
    })());
    return referenceReads.get(key);
  }
  async function references(sceneId, assemblyId = null) {
    leselangText(sceneId); if (assemblyId !== null) leselangText(assemblyId);
    if (typeof inspectBehaviorReferences !== 'function') throw leselangError('leselang_domain_unavailable', 'Behavior reference inspection is unavailable.', 422);
    const key = JSON.stringify([sceneId, assemblyId]);
    if (!referenceReads.has(key)) referenceReads.set(key, (async () => {
      // Both domains read the same saved state; the trusted backend may
      // coalesce their concurrent capture. Observe both rejections, retain
      // creation's error precedence, and keep cancellation consumer-local.
      const [created, inspected] = await Promise.allSettled([
        creation(sceneId),
        Promise.resolve().then(() => inspectBehaviorReferences({ sceneObjectId: sceneId, assemblyObjectId: assemblyId })),
      ]);
      checkSignal(signal);
      if (created.status === 'rejected') throw created.reason;
      if (inspected.status === 'rejected') throw inspected.reason;
      const origin = creationOrigin(created.value), raw = inspected.value;
      domainScene(raw, sceneId, 'revision');
      const catalog = captureSceneBehaviorCreateReferences(origin, raw);
      validateReferenceTargets(catalog, assemblyId);
      return { catalog, origin };
    })());
    return referenceReads.get(key);
  }
  return { creation, animation, physicsCreation, references, savedReferences, creationOrigin };
}
