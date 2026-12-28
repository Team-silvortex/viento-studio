import { createStudioAssembly } from './app-studio-assembly.js';
import { setupSceneScriptReturn } from './app-scene-script-return.js';
import { setupInputMap } from './app-input-map.js';
import { setupAssemblyInputMapReturn } from './app-assembly-input-map-return.js';
import { setupScriptUsage } from './app-script-usage.js';
import { setupAnimationStateScriptEdit } from './app-animation-state-script-edit.js';
import { setupScenePhysics2D } from './app-scene-physics2d.js';
import { setupSceneAnimation } from './app-scene-animation.js';
import { setupSceneCompositionCreate } from './app-scene-composition-create.js';
import { setupScriptCreate } from './app-script-create.js';
import { setupSceneAudio } from './app-scene-audio.js';
import { setupSceneBehaviors } from './app-scene-behaviors.js';
import { setupSettings } from '../i18n/settings.js';
import { setupMediaEditor } from './app-media-editor.js';
import { setupExport } from './app-export.js';
import { setupProjectSettings } from './app-project-settings.js';
import { setupStudioAssistant } from './app-studio-assistant.js';
import { setupLeselangControl } from './app-leselang-control.js';
import { setupWorldBrowser } from './app-world-browser.js';
import { setupSceneAuthorTools } from './app-scene-author-tools.js';
import { setupProjectBuild } from './app-project-build.js';
import { setupScene3DPreview } from './app-scene3d-preview.js';
import { setupScene3DTransforms } from './app-scene3d-transforms.js';
import { setupScene3DObjects } from './app-scene3d-objects.js';
import { setupScene3DEnvironment } from './app-scene3d-environment.js';
import { setupScene3DProperties } from './app-scene3d-properties.js';
import { setupScene3DTranslation } from './app-scene3d-translation.js';
import { setupScene3DAlignment } from './app-scene3d-alignment.js';
import { setupScene3DDistribution } from './app-scene3d-distribution.js';
import { setupScene3DCopy } from './app-scene3d-copy.js';
import { setupScene3DRemoval } from './app-scene3d-removal.js';

// Only the browser composition root imports the concrete views.
export const setupStudioSystem = createStudioAssembly({
  setupSceneScriptReturn, setupInputMap, setupAssemblyInputMapReturn,
  setupScriptUsage, setupAnimationStateScriptEdit, setupScenePhysics2D,
  setupSceneAnimation, setupSceneCompositionCreate, setupScriptCreate,
  setupSceneAudio, setupSceneBehaviors, setupSettings,
  setupMediaEditor, setupExport, setupProjectSettings,
  setupStudioAssistant, setupLeselangControl, setupWorldBrowser, setupSceneAuthorTools,
  setupProjectBuild, setupScene3DPreview, setupScene3DTransforms,
  setupScene3DObjects, setupScene3DEnvironment, setupScene3DProperties,
  setupScene3DTranslation, setupScene3DAlignment, setupScene3DDistribution,
  setupScene3DCopy, setupScene3DRemoval,
});
