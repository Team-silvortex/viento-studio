import { createEditorSourcePorts } from '../../engine/editor-source-ports.mjs';
import { createSceneScriptReturnHost } from './app-scene-script-return-host.js';
import { createScriptUsageSourceHost } from './app-script-usage-source.js';
import { createAnimationStateScriptSourceHost } from './app-animation-state-script-source.js';
import { createScenePhysics2DSourceHost } from './app-scene-physics2d-source.js';
import { createSceneAnimationSourceHost } from './app-scene-animation-source.js';
import { supportsStudioCoreSceneAnimation, supportsStudioCoreAnimationStateTable, supportsStudioCoreScenePhysics2D } from '../../engine/studio-core.mjs';
import { readSceneAudioBytes } from './app-scene-audio-media.js';
import { createSceneAudioSourceHost } from './app-scene-audio-source.js';
import { createSceneBehaviorSourceHost } from './app-behavior-source.js';
import {
  inspectSceneBehaviorAuthoring, inspectSceneBehaviorCreation, inspectSceneBehaviorDirectory,
  inspectSceneBehaviorReferenceDirectory, inspectSceneAudioCreation, inspectSceneAudioDirectory, inspectSceneAudioUsage,
  inspectScenePhysics2DTargets, inspectScenePhysics2DSpace, inspectSceneAnimationTargets,
  inspectSceneAnimationDirectory, inspectSceneAnimationUsage, inspectScriptUsage,
} from './app-scene-inspection.js';

// Bind the source-facing tools once per editor. Capability checks stay live
// and each tool gets only the operations exposed by its source port.
export function createSceneSourceTools({
  editor, has, getProjectId, openUsage, sceneScript, inputMap, creationContext, createScript, createComposition,
}) {
  const sourcePorts = createEditorSourcePorts(editor);
  const directories = {
    references: payload => inspectSceneBehaviorReferenceDirectory(payload),
    audio: payload => inspectSceneAudioDirectory(payload),
    animation: payload => inspectSceneAnimationDirectory(payload),
  };
  const behaviorSourceHost = createSceneBehaviorSourceHost({
    ...sourcePorts.behavior(() => ({
      available: has('sceneBehaviorAuthoring'), audioTracksAvailable: has('sceneAudioDirectory'),
      animationClipsAvailable: has('sceneAnimationDirectory'), referencesAvailable: has('sceneBehaviorReferences'),
    })),
    inspect: payload => inspectSceneBehaviorAuthoring(payload),
    inspectAudioDirectory: directories.audio,
    inspectReferenceDirectory: directories.references,
    inspectAnimationDirectory: directories.animation,
  });
  const audioSourceHost = createSceneAudioSourceHost({
    ...sourcePorts.audio(() => ({ available: true, resourcesAvailable: has('sceneAudioCreation'), usageAvailable: has('sceneAudioUsage') })),
    readAudioBytes: readSceneAudioBytes,
    inspect: payload => inspectSceneAudioCreation(payload),
    inspectUsage: payload => inspectSceneAudioUsage(payload),
  });
  const animationSourceHost = createSceneAnimationSourceHost({
    ...sourcePorts.animation(() => ({
      available: typeof supportsStudioCoreSceneAnimation === 'function' && supportsStudioCoreSceneAnimation(),
      targetsAvailable: has('sceneAnimationTargets'), usageAvailable: has('sceneAnimationUsage'),
    })),
    inspectTargets: payload => inspectSceneAnimationTargets(payload),
    inspectUsage: payload => inspectSceneAnimationUsage(payload),
  });
  const physicsSourceHost = createScenePhysics2DSourceHost({
    ...sourcePorts.physics(() => ({
      available: typeof supportsStudioCoreScenePhysics2D === 'function' && supportsStudioCoreScenePhysics2D(),
      targetsAvailable: has('scenePhysics2DTargets'), spaceAvailable: has('scenePhysics2DSpace'),
    })),
    inspectTargets: payload => inspectScenePhysics2DTargets(payload),
    inspectSpace: payload => inspectScenePhysics2DSpace(payload),
  });
  const animationStateScriptSourceHost = createAnimationStateScriptSourceHost({
    ...sourcePorts.animationStateScript(() => ({
      available: typeof supportsStudioCoreAnimationStateTable === 'function' && supportsStudioCoreAnimationStateTable(),
    })),
  });
  const scriptUsageSourceHost = createScriptUsageSourceHost({
    ...sourcePorts.scriptUsage(() => ({ available: has('scriptUsage') })),
    inspectUsage: payload => inspectScriptUsage(payload),
    navigateSource: (source, { isCurrent }) => openUsage(source, { isCurrent }),
  });
  const sceneScriptReturnHost = createSceneScriptReturnHost({ getContext: sceneScript.context, openSource: sceneScript.open });
  const tools = {
    inputMap,
    scripts: {
      getContext: creationContext, createDraft: createScript,
      editStateTable: animationStateScriptSourceHost, usage: scriptUsageSourceHost,
      sceneReturn: {
        host: sceneScriptReturnHost, inspect: inspectSceneBehaviorCreation,
        existing: {
          inspect: inspectSceneBehaviorDirectory,
          prepare: (request, options) => sceneScript.prepare(request, behaviorSourceHost, options),
          restore: sceneScript.restore, release: sceneScript.release,
        },
      },
    },
    compositionCreate: { getContext: creationContext, createDraft: createComposition },
    sceneAudio: audioSourceHost,
    sceneAnimation: animationSourceHost,
    scenePhysics2D: physicsSourceHost,
    sceneBehaviors: { ...behaviorSourceHost, getProjectId, inspect: payload => inspectSceneBehaviorAuthoring(payload) },
  };
  return { tools, directories };
}
