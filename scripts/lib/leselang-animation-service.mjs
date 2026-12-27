// One saved-World run. Only the existing proposal ledger can expose a token.
// The animation planner owns author bytes, and the normal World command owns
// validation, the three related files and recovery.
import { randomUUID } from 'node:crypto';
import { contentRevision as revision } from './content-revision.mjs';
import { parseJsonSource } from '../../engine/json-source.mjs';
import { createSceneAnimationCreationDraft } from '../../engine/scene-animation-create-plan.mjs';
import { captureSceneAnimationCreationContext, createSceneAnimationCreationRequest,
  validateSceneAnimationCreationResult } from '../../engine/scene-animation-creation-contract.mjs';
import { LESELANG_LIMITS, captureLeselangRecord, leselangError, leselangJson,
  leselangObject, leselangPage, leselangText } from '../../engine/leselang-control.mjs';
import { checkSignal, freeze } from './leselang-execution.mjs';

const actorRef = Object.freeze({ kind: 'tool', id: 'viento-leselang' });

function animationRequest(catalog, { document_type, source_path, settings }) {
  leselangText(settings, LESELANG_LIMITS.scalarBytes, { nonempty: true });
  try {
    const parsed = parseJsonSource(settings);
    if (!parsed.ok || catalog.status !== 'empty') throw Error();
    const input = captureLeselangRecord(parsed.value, ['durationSeconds', 'loop', 'tracks']);
    if (!Array.isArray(input.tracks) || !input.tracks.length || input.tracks.length > 32) throw Error();
    const tracks = input.tracks.map(track => ({
      trackId: randomUUID(), ...captureLeselangRecord(track, ['instanceId', 'property', 'endValue']),
    }));
    const plan = createSceneAnimationCreationDraft({ sceneObjectId: catalog.scene.objectId, ...input, tracks });
    if (!plan.ok) throw Error();
    const request = createSceneAnimationCreationRequest(catalog, {
      objectId: randomUUID(), documentType: document_type, sourcePath: source_path, content: plan.content,
    });
    return freeze({ ...request, actorRef });
  } catch {
    throw leselangError('leselang_animation_create_invalid',
      'Use an unbound saved scene, a new JSON path and 1–32 different valid instance/property pairs with complete final values.', 422);
  }
}

export function createLeselangAnimationHandlers({ inspect, view, signal, domainScene, conflict, assertProposal, prepareProposal }) {
  const reads = new Map();
  async function readScene(sceneId) {
    if (!inspect) throw leselangError('leselang_domain_unavailable', 'Animation creation inspection is unavailable.', 422);
    const value = await inspect({ sceneObjectId: sceneId });
    checkSignal(signal);
    let catalog;
    try { catalog = captureSceneAnimationCreationContext(value, sceneId); }
    catch { throw leselangError('leselang_domain_invalid', 'The animation creation directory is invalid.', 422); }
    domainScene(catalog, sceneId, 'baseRevision');
    for (const target of catalog.targets) {
      const object = leselangObject(view, target.objectId);
      if (object.name !== target.name || object.documentRefs[0]?.sourcePath !== target.sourcePath) throw conflict();
    }
    const { manifest } = catalog;
    if (manifest) {
      const object = leselangObject(view, manifest.objectId), ref = object.documentRefs[0];
      if (object.revision !== manifest.objectRevision || ref?.sourcePath !== manifest.sourcePath
        || ref.sourceRevision !== manifest.sourceRevision || revision(manifest.content) !== manifest.sourceRevision) throw conflict();
    }
    return catalog;
  }
  function inspectOnce(sceneId) {
    leselangText(sceneId, 36, { nonempty: true });
    if (!reads.has(sceneId)) reads.set(sceneId, readScene(sceneId));
    return reads.get(sceneId);
  }
  return {
    'studio.animation.creation.summary': async ({ scene_object_id }) => {
      const { status, worldId, baseRevision, scene, documentRoot, documentTypes, targets, manifest } = await inspectOnce(scene_object_id);
      return leselangJson({ status, worldId, baseRevision, scene, documentRoot, documentTypeCount: documentTypes.length,
        targetCount: targets.length, manifest: manifest && { objectId: manifest.objectId, objectRevision: manifest.objectRevision,
          sourcePath: manifest.sourcePath, sourceRevision: manifest.sourceRevision, documentType: manifest.documentType, trackCount: manifest.trackCount } });
    },
    'studio.animation.creation.types.page': async ({ scene_object_id, offset }) =>
      leselangPage((await inspectOnce(scene_object_id)).documentTypes, offset, leselangJson),
    'studio.animation.creation.targets.page': async ({ scene_object_id, offset }) =>
      leselangPage((await inspectOnce(scene_object_id)).targets, offset, leselangJson),
    'studio.animation.creation.tracks.page': async ({ scene_object_id, offset }) => {
      const { manifest } = await inspectOnce(scene_object_id);
      const tracks = manifest ? parseJsonSource(manifest.content).value.tracks : [];
      return leselangPage(tracks, offset, track => leselangJson({ trackId: track.id, instanceId: track.instanceId,
        property: track.property, interpolation: track.interpolation, keyframeCount: track.keyframes.length }));
    },
    'studio.animation.propose_create': async (args, context) => {
      assertProposal();
      const catalog = await inspectOnce(args.scene_object_id);
      checkSignal(context.signal);
      const request = animationRequest(catalog, args);
      const digest = revision(request.content);
      const validate = (result, command) =>
        validateSceneAnimationCreationResult(result, command, catalog, digest, { actorRef });
      return prepareProposal(request, context, preview => validate(preview, request), validate);
    },
  };
}
