import './node-studio-core.mjs';
import { overlaySceneDraftPreview } from '../../engine/scene-draft-preview.mjs';
import { createSceneStructure } from '../../engine/scene-structure.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { readWorldSnapshot } from './node-world-snapshot.mjs';
import { scene2DModelToPlan, buildActorFieldLocation } from '../../engine/build-plan.mjs';
import { sceneActorIdentity } from '../../engine/scene-identity.mjs';
import { audioResourceLocation } from '../../engine/scene-audio.mjs';
import { validatePcmWave } from '../lib/audio-wav.mjs';
import { resolveScene2DModel } from '../../engine/scene-model.mjs';
import { resolveBuildTarget } from '../../engine/build-target.mjs';
import { preflightProjectAnimationStates } from '../../engine/project-animation-preflight.mjs';
import { attachSavedDiagnosticLocations } from '../../engine/diagnostic-source-locations.mjs';
import { resolveSceneCompositionPreview } from '../../engine/scene-composition-preview.mjs';
import { canonicalJson } from '../../engine/world-projection.mjs';
import { resolveAssetRoot } from '../lib/workspace.mjs';
import { resolveContainedPath } from '../lib/contained-path.mjs';
import { readWorldFence, assertWorldFence } from '../lib/world-transaction-state.mjs';
import { buildError, buildHash, readBuildFile } from './node-build-files.mjs';
import { assertBuildSelection } from './node-build-selection.mjs';

// The entry point validates selection identity and draft shape before the
// asynchronous load. Recheck the saved selection against the fenced read.
export async function captureSceneInputs(root, sceneRef, { signal, selection, draft, compositionPreview = false } = {}) {
  root = await fs.realpath(root);
  signal?.throwIfAborted();
  const fence = await readWorldFence(root);
  await resolveContainedPath(root, path.join(root, '.viento/local.json'), { allowMissing: true });
  const observed = await readWorldSnapshot(root, { signal });
  signal?.throwIfAborted();
  if (selection) assertBuildSelection(observed, selection);
  // Preview and draft observations never opt into executable planning.
  const target = !draft && !compositionPreview ? resolveBuildTarget(observed, sceneRef) : null;
  if (target?.kind === 'project') return captureAssembly(root, target.planned, observed, fence, signal);
  const effective = draft ? await overlaySceneDraftPreview(observed, sceneRef, draft, { digest: buildHash }) : observed;
  signal?.throwIfAborted();
  const composition = compositionPreview ? await resolveSceneCompositionPreview(effective, sceneRef, { digest: buildHash }) : null;
  signal?.throwIfAborted();
  const draftMeta = draft ? { draft: effective.draft } : {};
  const previewMeta = { ...draftMeta, ...(composition?.composition ? { composition: composition.composition } : {}) };
  const assertDraftBaseline = after => {
    if (draft && after.source.documents.find(item => item.record?.id === sceneRef)?.sourceRevision !== draft.baseSourceRevision) {
      throw buildError('scene_preview_draft_conflict', 'The saved scene changed while freezing this draft.');
    }
  };
  const finishInvalidPreview = async result => {
    if (draft || composition?.recognized) {
      signal?.throwIfAborted();
      const after = await readWorldSnapshot(root, { signal });
      assertDraftBaseline(after);
      if (canonicalJson(after.source) !== canonicalJson(observed.source)) throw buildError('build_input_changed', 'Workspace changed while freezing draft inputs; retry.');
      await assertWorldFence(root, fence);
      signal?.throwIfAborted();
    }
    return { ...result, ...(!draft && !compositionPreview ? { diagnostics: attachSavedDiagnosticLocations(result.diagnostics, observed.source.documents) } : {}), ...previewMeta };
  };
  const resolved = target ?? (composition?.recognized ? composition : resolveScene2DModel(effective, sceneRef));
  const planned = target?.planned ?? { ok: resolved.ok, plan: resolved.model ? scene2DModelToPlan(resolved.model) : null,
    diagnostics: resolved.diagnostics };
  if (!planned.ok) return finishInvalidPreview(planned);
  const resources = new Map();
  const assetRoot = resolveAssetRoot(root);
  const boundary = assetRoot === path.join(root, 'assets') ? root : assetRoot;
  let totalBytes = 0;
  for (const resource of planned.plan.resources) {
    const record = observed.source.assets.find(item => item.record.id === resource.id).record;
    try {
      const file = await resolveContainedPath(boundary, path.join(assetRoot, record.location.path));
      if ((totalBytes += resource.size) > 128 * 1024 * 1024) throw buildError('build_input_limit', 'Selected resources exceed 128 MiB.');
      const bytes = await readBuildFile(file, 32 * 1024 * 1024, signal);
      if (bytes.length !== resource.size || buildHash(bytes) !== resource.sha256) throw buildError('build_resource_changed', 'Resource bytes no longer match the registered content hash.');
      if (resource.kind === 'audio') validatePcmWave(bytes);
      resources.set(resource.id, bytes);
    } catch (error) {
      signal?.throwIfAborted();
      const actor = planned.plan.actors.find(actor => actor.imageResourceId === resource.id);
      return finishInvalidPreview({ ok: false, plan: planned.plan, diagnostics: [{ severity: 'error', code: error.errorCode || 'build_resource_unavailable',
        message: resource.kind === 'audio' ? (error.errorCode === 'build_audio_format' ? error.message : 'Cannot freeze audio bytes; check availability and the registered hash.') : 'Cannot freeze image bytes; check availability and the registered hash.', resourceId: resource.id,
        ...(audioResourceLocation(planned.plan, resource.id) || resolved.model.sourceLocations.actors.find(item => sceneActorIdentity(item) === sceneActorIdentity(actor))?.fields.imageResourceId
          || buildActorFieldLocation(actor, 'imageResourceId')) }] });
    }
  }
  signal?.throwIfAborted();
  const after = await readWorldSnapshot(root, { signal });
  assertDraftBaseline(after);
  if (canonicalJson(after.source) !== canonicalJson(observed.source) || resolveAssetRoot(root) !== assetRoot) {
    throw buildError('build_input_changed', 'Workspace changed while freezing build inputs; retry.');
  }
  await assertWorldFence(root, fence);
  signal?.throwIfAborted();
  if (composition?.recognized) {
    // A recipe preview is a transient expansion. It never yields the build
    // envelope or editing preconditions used to write a registered scene.
    const identity = { format: 'viento-scene-composition-preview', schemaVersion: 1,
      source: effective.source, plan: planned.plan, ...previewMeta };
    return { ...planned, ...previewMeta, snapshotId: `sha256:${buildHash(canonicalJson(identity))}`, resources,
      sourceLocations: resolved.model.sourceLocations, sceneStructure: createSceneStructure(resolved.model) };
  }
  if (draft) {
    // Domain-separated identity only. Never expose a build-snapshot envelope,
    // journal preconditions or a reusable disk build result for unsaved bytes.
    const identity = { format: 'viento-scene-draft-preview', schemaVersion: 1,
      source: effective.source, plan: planned.plan, draft: effective.draft };
    return { ...planned, ...draftMeta, snapshotId: `sha256:${buildHash(canonicalJson(identity))}`, resources,
      sourceLocations: resolved.model.sourceLocations,
      ...(resolved.model.schemaVersion === 3 ? { sceneStructure: createSceneStructure(resolved.model) } : {}) };
  }
  // Exact document text + parsed authoring descriptors are enough to reproduce
  // this plan. Resources travel separately as bytes identified by their hash.
  const snapshot = { format: 'viento-build-snapshot', schemaVersion: 1,
    source: observed.source, plan: planned.plan };
  const object = observed.projection.objects.find(item => item.id === planned.plan.scene.objectId);
  const document = observed.source.documents.find(item => item.record?.id === object?.id);
  // Editor preconditions come from the same fenced observation as the rendered
  // actors. They are deliberately outside the reproducible build snapshot.
  const sceneEditing = object && document ? {
    worldId: observed.projection.world.id, baseRevision: observed.projection.world.revision,
    objectRevision: object.revision, sourceRevision: document.sourceRevision, content: document.content,
  } : undefined;
  return { ...planned, snapshot, snapshotId: `sha256:${buildHash(canonicalJson(snapshot))}`, resources, sceneEditing,
    sourceLocations: resolved.model.sourceLocations,
    ...(resolved.model.schemaVersion === 3 ? { sceneStructure: createSceneStructure(resolved.model) } : {}) };
}

// Assembly capture shares one observation and transaction fence across every
// member. It does not call scene capture repeatedly or mix workspace revisions.
async function captureAssembly(root, planned, observed, fence, signal) {
  if (!planned.ok) return { ...planned, diagnostics: attachSavedDiagnosticLocations(planned.diagnostics, observed.source.documents) };
  // Fresh saved-author checks precede resources, backend selection and tools.
  // Frozen restore deliberately keeps its historical plan/runtime contract.
  const diagnostics = preflightProjectAnimationStates(planned.plan);
  if (diagnostics.length) {
    return { ok: false, plan: planned.plan, diagnostics: attachSavedDiagnosticLocations(diagnostics, observed.source.documents) };
  }
  const resources = new Map(), assetRoot = resolveAssetRoot(root);
  const boundary = assetRoot === path.join(root, 'assets') ? root : assetRoot;
  let totalBytes = 0;
  for (const resource of planned.plan.resources) {
    const record = observed.source.assets.find(item => item.record.id === resource.id)?.record;
    try {
      if (!record) throw buildError('build_resource_unavailable', 'Resource registration is unavailable.');
      const file = await resolveContainedPath(boundary, path.join(assetRoot, record.location.path));
      if ((totalBytes += resource.size) > 128 * 1024 * 1024) throw buildError('build_input_limit', 'Selected resources exceed 128 MiB.');
      const bytes = await readBuildFile(file, 32 * 1024 * 1024, signal);
      if (bytes.length !== resource.size || buildHash(bytes) !== resource.sha256) throw buildError('build_resource_changed', 'Resource bytes no longer match the registered content hash.');
      if (resource.kind === 'audio') validatePcmWave(bytes);
      resources.set(resource.id, bytes);
    } catch (error) {
      signal?.throwIfAborted();
      const member = planned.plan.scenes.find(scene => scene.resources.some(item => item.id === resource.id));
      const actor = member?.actors.find(item => item.imageResourceId === resource.id);
      const model = member && resolveScene2DModel(observed, member.scene.objectId).model;
      const location = audioResourceLocation(member, resource.id)
        || model?.sourceLocations.actors.find(item => sceneActorIdentity(item) === sceneActorIdentity(actor))?.fields.imageResourceId
        || buildActorFieldLocation(actor, 'imageResourceId') || { ...planned.plan.assembly, propertyPath: '/sceneIds' };
      return { ok: false, plan: planned.plan, diagnostics: [{ severity: 'error', code: error.errorCode || 'build_resource_unavailable',
        message: resource.kind === 'audio' ? (error.errorCode === 'build_audio_format' ? error.message : 'Cannot freeze audio bytes; check availability and the registered hash.')
          : 'Cannot freeze image bytes; check availability and the registered hash.', resourceId: resource.id, ...location }] };
    }
  }
  signal?.throwIfAborted();
  const after = await readWorldSnapshot(root, { signal });
  if (canonicalJson(after.source) !== canonicalJson(observed.source) || resolveAssetRoot(root) !== assetRoot) {
    throw buildError('build_input_changed', 'Workspace changed while freezing build inputs; retry.');
  }
  await assertWorldFence(root, fence);
  signal?.throwIfAborted();
  const snapshot = { format: 'viento-build-snapshot', schemaVersion: 1, source: observed.source, plan: planned.plan };
  return { ...planned, snapshot, snapshotId: `sha256:${buildHash(canonicalJson(snapshot))}`, resources };
}
