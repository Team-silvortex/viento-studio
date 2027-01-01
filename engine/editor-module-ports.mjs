import { captureWorkloadCommand } from './leselang-workload-inspection.mjs';
import { captureAssistantCommand } from './leselang-assistant.mjs';
import { canonicalizeSourcePath } from './editor-workspace.mjs';

function restrictedDirectory(has, key, code, read) {
  return async payload => {
    if (!has(key)) throw Object.assign(new Error('Scene directory is unavailable.'), { errorCode: code });
    return read(payload);
  };
}

// Whitelist each operation at assembly time. A preview only receives
// selection navigation and the small read snapshot.
export function sceneDraftPorts(scene, preview) {
  return {
    spatial: {
      preview: { getContext: scene.scene3DSourceContext, getSource: scene.getScene3DSourceSnapshot, locateSource: scene.locateScene3DSource },
      getContext: scene.scene3DTransformSourceContext, getSource: scene.getScene3DTransformSourceSnapshot,
      transform: scene.applyScene3DTransformDraft, objects: scene.applyScene3DObjectsDraft,
      environment: scene.applyScene3DEnvironmentDraft, properties: scene.applyScene3DPropertiesDraft,
      translation: scene.applyScene3DTranslationDraft, alignment: scene.applyScene3DAlignmentDraft,
      distribution: scene.applyScene3DDistributionDraft, copy: scene.applyScene3DCopyDraft, remove: scene.applyScene3DRemovalDraft,
    },
    build: {
      getSceneDraft: preview.draft,
      sceneFieldVisit: scene.sceneFieldVisit,
      applySceneDraft: scene.applySceneSourceLayoutDraft,
      getCompositionSource: preview.composition,
      applyCompositionDraft: scene.applySceneCompositionOverrideDraft,
      applyCompositionBatchDraft: scene.applySceneCompositionBatchLayoutDraft,
      applyCompositionFragmentDraft: scene.applySceneCompositionFragmentDraft,
      applyCompositionPlacementDraft: scene.applySceneCompositionPlacementDraft,
      applyCompositionStructureDraft: scene.applySceneCompositionStructureDraft,
      applyCompositionPlacementsDraft: scene.applySceneCompositionPlacementsDraft,
      applyCompositionGroupsDraft: scene.applySceneCompositionGroupsDraft,
      applyCompositionDefinitionsDraft: scene.applySceneCompositionDefinitionsDraft,
    },
  };
}

// A text-only visit can run alongside unsaved author work. It receives a
// project generation, never the document path, draft, or ordinary control port.
function discussionOnly(control) {
  const { getDiscussionContext: getContext, request } = control;
  return Object.freeze({ getContext, request({ action, ...body }, options) {
    const context = getContext();
    if (action !== 'run' || context.available !== true || context.busy) {
      throw Object.assign(new Error('Discussion is unavailable.'), { errorCode: 'leselang_reply_forbidden' });
    }
    return request({ action, ...captureAssistantCommand(body) }, options);
  } });
}

// A field draft can be dirty or newly created. Only this isolated inspection
// may use that state. Keep the normal console and saved World guards intact.
function workloadOnly(control) {
  const { getWorkloadContext: getContext, captureWorkload: capture, request } = control;
  return Object.freeze({ getContext, capture, request({ action, ...body }, options) {
    const context = getContext();
    if (action !== 'run' || context.available !== true || !context.editable || context.busy
      || body.localInputs === true && context.localInputs !== true) {
      throw Object.assign(new Error('Template draft is unavailable.'), { errorCode: 'leselang_workload_forbidden' });
    }
    return request({ action, ...captureWorkloadCommand(body) }, options);
  } });
}

// Bind the editor's live capabilities to the named Studio modules. Each
// module receives its own callbacks, never the full editor or a view object.
export function createEditorModulePorts({
  tools, scene, spatial, build, world, control, project, media, setWorldBusy,
}) {
  const { has, getContext } = scene;
  const authors = {
    getContext: () => ({
      ...getContext(), referencesAvailable: has('sceneBehaviorReferences'),
      audioTracksAvailable: has('sceneAudioDirectory'), animationClipsAvailable: has('sceneAnimationDirectory'),
    }),
    getReferences: restrictedDirectory(has, 'sceneBehaviorReferences', 'scene_behavior_reference_directory_unavailable', scene.references),
    getAudioTracks: restrictedDirectory(has, 'sceneAudioDirectory', 'scene_audio_directory_unavailable', scene.audio),
    getAnimationClips: restrictedDirectory(has, 'sceneAnimationDirectory', 'scene_animation_directory_unavailable', scene.animation),
    openAuthorSource: scene.openAuthorSource,
  };
  const writers = new Set();
  const busy = owner => value => {
    if (value) writers.add(owner);
    else writers.delete(owner);
    setWorldBusy(writers.size > 0);
  };
  const edit3d = applyDraft => ({ getContext: spatial.getContext, getSource: spatial.getSource, applyDraft });

  return {
    ...tools,
    scene3d: spatial.preview,
    scene3dTransforms: edit3d(spatial.transform),
    scene3dObjects: edit3d(spatial.objects),
    scene3dEnvironment: edit3d(spatial.environment),
    scene3dProperties: edit3d(spatial.properties),
    scene3dTranslation: edit3d(spatial.translation),
    scene3dAlignment: edit3d(spatial.alignment),
    scene3dDistribution: edit3d(spatial.distribution),
    scene3dCopy: edit3d(spatial.copy),
    scene3dRemoval: edit3d(spatial.remove),
    build: { ...authors, ...build, setBusy: busy('build') },
    world: { ...authors, ...world, setBusy: busy('world') },
    leselang: {
      getContext: control.getContext, setBusy: control.setBusy, applied: world.applied,
      ...(control.getWorkloadContext && control.captureWorkload ? { workload: workloadOnly(control) } : {}),
      ...(control.getDiscussionContext ? { discussion: discussionOnly(control) } : {}),
      ...(control.requestModel === undefined ? {} : { requestModel: control.requestModel }),
      ...(control.modelCatalog ? { modelCatalog: control.modelCatalog } : {}),
      ...(control.modelLabel === undefined ? {} : { modelLabel: control.modelLabel }),
      request(payload, options) {
        const context = control.getContext();
        if (!context.available || context.busy || context.dirty || context.creating || payload?.action === 'apply' && !context.editable) {
          throw Object.assign(new Error('Studio control is unavailable in the current editor state.'), { errorCode: 'leselang_editor_unavailable' });
        }
        return control.request(payload, options);
      },
    },
    project: {
      getContext: project.getContext, setBusy: project.configuring,
      applied: () => project.refresh(false),
    },
    export: {
      getContext() {
        const { editable, dirty, creating, busy } = project.getContext();
        const { path, title } = project.document();
        return { path: canonicalizeSourcePath(path), title, editable, dirty, creating, busy };
      },
      setBusy: project.exporting,
      applied: () => project.refresh(true),
    },
    media,
  };
}
