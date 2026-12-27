import { SCENE_PHYSICS2D_SPACE_API_PATH } from '../../engine/scene-physics2d-space.mjs';
import { SCENE_PHYSICS2D_CREATION_API_PATH } from '../../engine/scene-physics2d-creation-contract.mjs';
import { SCENE_PHYSICS2D_TARGETS_API_PATH } from '../../engine/scene-physics2d-targets.mjs';
import { SCRIPT_USAGE_API_PATH } from '../../engine/script-usage.mjs';
import { SCENE_ANIMATION_USAGE_API_PATH } from '../../engine/scene-animation-usage.mjs';
import { SCENE_ANIMATION_DIRECTORY_API_PATH } from '../../engine/scene-animation-directory.mjs';
import { SCENE_ANIMATION_CREATION_API_PATH } from '../../engine/scene-animation-creation-contract.mjs';
import { SCENE_ANIMATION_TARGETS_API_PATH } from '../../engine/scene-animation-targets.mjs';
import { SCENE_AUDIO_USAGE_API_PATH } from '../../engine/scene-audio-usage.mjs';
import { SCENE_AUDIO_DIRECTORY_API_PATH } from '../../engine/scene-audio-directory.mjs';
import { SCENE_AUDIO_CREATION_API_PATH } from '../../engine/scene-audio-creation-contract.mjs';
import { SCENE_BEHAVIOR_REFERENCE_DIRECTORY_API_PATH } from '../../engine/scene-behavior-reference-directory.mjs';
import { SCENE_BEHAVIOR_DIRECTORY_API_PATH } from '../../engine/scene-behavior-directory.mjs';
import { SCENE_BEHAVIOR_CREATION_API_PATH } from '../../engine/scene-behavior-creation-contract.mjs';
import { SCENE_BEHAVIOR_AUTHORING_API_PATH } from '../../engine/scene-behavior-authoring-contract.mjs';
import { withAuthHeaders } from './app-api-auth.js';
import { fetchJsonApiRequest } from './app-services.js';
import { t } from '../i18n/index.js';

// Each public function binds a known route. The editor, project commands and
// write services are deliberately outside this module's dependency graph.
async function inspect(path, payload, label) {
  const options = withAuthHeaders({
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  });
  return (await fetchJsonApiRequest(path, options, 45000, t(label))).payload;
}

export function inspectScenePhysics2DSpace(payload) {
  return inspect(SCENE_PHYSICS2D_SPACE_API_PATH, payload, '读取场景空间');
}

export function inspectScenePhysics2DTargets(payload) {
  return inspect(SCENE_PHYSICS2D_TARGETS_API_PATH, payload, '读取物理目标');
}

export function inspectSceneAnimationTargets(payload) {
  return inspect(SCENE_ANIMATION_TARGETS_API_PATH, payload, '读取动画目标');
}

export function inspectSceneAudioUsage(payload) {
  return inspect(SCENE_AUDIO_USAGE_API_PATH, payload, '读取音轨使用位置');
}

export function inspectSceneAnimationUsage(payload) {
  return inspect(SCENE_ANIMATION_USAGE_API_PATH, payload, '读取动画片段使用位置');
}

export function inspectSceneAnimationDirectory(payload) {
  return inspect(SCENE_ANIMATION_DIRECTORY_API_PATH, payload, '读取场景动画片段');
}

export function inspectSceneAudioDirectory(payload) {
  return inspect(SCENE_AUDIO_DIRECTORY_API_PATH, payload, '读取场景音轨');
}

export function inspectSceneBehaviorReferenceDirectory(payload) {
  return inspect(SCENE_BEHAVIOR_REFERENCE_DIRECTORY_API_PATH, payload, '读取行为参数参考');
}

export function inspectSceneBehaviorDirectory(payload) {
  return inspect(SCENE_BEHAVIOR_DIRECTORY_API_PATH, payload, '核对行为依赖');
}

export function inspectSceneBehaviorAuthoring(payload) {
  return inspect(SCENE_BEHAVIOR_AUTHORING_API_PATH, payload, '核对行为依赖');
}

export function inspectSceneBehaviorCreation(payload) {
  return inspect(SCENE_BEHAVIOR_CREATION_API_PATH, payload, '核对行为依赖');
}

export function inspectSceneAudioCreation(payload) {
  return inspect(SCENE_AUDIO_CREATION_API_PATH, payload, '核对场景声音');
}

export function inspectSceneAnimationCreation(payload) {
  return inspect(SCENE_ANIMATION_CREATION_API_PATH, payload, '核对场景动画');
}

export function inspectScenePhysics2DCreation(payload) {
  return inspect(SCENE_PHYSICS2D_CREATION_API_PATH, payload, '核对场景物理');
}

export function inspectScriptUsage(payload) {
  return inspect(SCRIPT_USAGE_API_PATH, payload, '读取脚本使用位置');
}
