// Per editor session. Only in-flight reads can share a saved snapshot.
// Command publication, drafts, leases and frozen builds have separate owners.
import { createWorldSnapshotReader } from './world-snapshot-reader.mjs';
import { bindStudioReadHost } from './studio-world-read-services.mjs';
import { createSceneAnimationTargetsService } from './scene-animation-targets-service.mjs';
import { createSceneAnimationUsageService } from './scene-animation-usage-service.mjs';
import { createSceneAudioCreationService } from './scene-audio-creation-service.mjs';
import { createSceneAudioDirectoryService } from './scene-audio-directory-service.mjs';
import { createSceneAudioUsageService } from './scene-audio-usage-service.mjs';
import { createSceneBehaviorAuthoringService } from './scene-behavior-authoring-service.mjs';
import { createSceneBehaviorDirectoryService } from './scene-behavior-directory-service.mjs';
import { createSceneCompositionCreateService } from './scene-composition-create-service.mjs';
import { createScenePhysics2DSpaceService } from './scene-physics2d-space-service.mjs';
import { createScenePhysics2DTargetsService } from './scene-physics2d-targets-service.mjs';
import { createScriptUsageService } from './script-usage-service.mjs';

// Creation flags come from sceneAuthoringHost and can vary independently.
const capabilities = Object.freeze({
  scriptUsage: true, sceneBehaviorAuthoring: true, sceneBehaviorDirectory: true,
  sceneAudioDirectory: true, sceneAnimationDirectory: true, sceneBehaviorReferences: true,
  sceneAudioUsage: true, sceneAnimationUsage: true, sceneAnimationTargets: true,
  scenePhysics2DTargets: true, scenePhysics2DSpace: true,
});

export function createEditorInspectionHost(root, { capture, actionHost } = {}) {
  const readSnapshot = createWorldSnapshotReader(root, capture === undefined ? {} : { capture });
  const shared = bindStudioReadHost(root, { readSnapshot, actionHost });
  const services = Object.freeze({
    ...shared.services,
    sceneAnimationTargets: createSceneAnimationTargetsService(root, { readSnapshot }),
    sceneAnimationUsage: createSceneAnimationUsageService(root, { readSnapshot }),
    sceneAudioCreation: createSceneAudioCreationService(root, { readSnapshot }),
    sceneAudioDirectory: createSceneAudioDirectoryService(root, { readSnapshot }),
    sceneAudioUsage: createSceneAudioUsageService(root, { readSnapshot }),
    sceneBehaviorAuthoring: createSceneBehaviorAuthoringService(root, { readSnapshot }),
    sceneBehaviorDirectory: createSceneBehaviorDirectoryService(root, { readSnapshot }),
    sceneCompositionCreate: createSceneCompositionCreateService(root, { readSnapshot }),
    scenePhysics2DSpace: createScenePhysics2DSpaceService(root, { readSnapshot }),
    scenePhysics2DTargets: createScenePhysics2DTargetsService(root, { readSnapshot }),
    scriptUsage: createScriptUsageService(root, { readSnapshot }),
  });
  return Object.freeze({ services, controls: shared.controls, capabilities });
}
