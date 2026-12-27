// Inspection transport only. Reader names, methods and diagnostics are
// fixed at module load. Services and traces belong to the current request.
import { SCENE_ANIMATION_CREATION_API_PATH } from '../../engine/scene-animation-creation-contract.mjs';
import { SCENE_ANIMATION_DIRECTORY_API_PATH } from '../../engine/scene-animation-directory.mjs';
import { SCENE_ANIMATION_TARGETS_API_PATH } from '../../engine/scene-animation-targets.mjs';
import { SCENE_ANIMATION_USAGE_API_PATH } from '../../engine/scene-animation-usage.mjs';
import { SCENE_AUDIO_CREATION_API_PATH } from '../../engine/scene-audio-creation-contract.mjs';
import { SCENE_AUDIO_DIRECTORY_API_PATH } from '../../engine/scene-audio-directory.mjs';
import { SCENE_AUDIO_USAGE_API_PATH } from '../../engine/scene-audio-usage.mjs';
import { SCENE_BEHAVIOR_AUTHORING_API_PATH } from '../../engine/scene-behavior-authoring-contract.mjs';
import { SCENE_BEHAVIOR_CREATION_API_PATH } from '../../engine/scene-behavior-creation-contract.mjs';
import { SCENE_BEHAVIOR_DIRECTORY_API_PATH } from '../../engine/scene-behavior-directory.mjs';
import { SCENE_BEHAVIOR_REFERENCE_DIRECTORY_API_PATH } from '../../engine/scene-behavior-reference-directory.mjs';
import { SCENE_COMPOSITION_CREATE_API_PATH } from '../../engine/scene-composition-create.mjs';
import { SCENE_PHYSICS2D_CREATION_API_PATH } from '../../engine/scene-physics2d-creation-contract.mjs';
import { SCENE_PHYSICS2D_SPACE_API_PATH } from '../../engine/scene-physics2d-space.mjs';
import { SCENE_PHYSICS2D_TARGETS_API_PATH } from '../../engine/scene-physics2d-targets.mjs';
import { SCRIPT_USAGE_API_PATH } from '../../engine/script-usage.mjs';
import { API_METHODS } from './doc-api-contract.mjs';
import { readRequestJsonBody } from './http-json.mjs';
import { sendApiResponse } from './http-response.mjs';

function failure(statusCode, errorCode, message) {
  return Object.assign(new Error(message), { statusCode, errorCode });
}

function inspection({
  port, code, subject, unavailable, method = API_METHODS.POST,
  sameOrigin = false, invalid = code + '_invalid',
}) {
  async function handle({ request, response, requestUrl, requestId, service, mapServiceErrorToHttp }) {
    try {
      const reader = service[port];
      if (!reader) throw failure(403, code + '_unavailable', unavailable);
      if (sameOrigin) {
        const { headers } = request;
        if ((headers.origin && headers.origin !== `http://${headers.host}`) || headers['sec-fetch-site'] === 'cross-site') {
          throw failure(403, code + '_forbidden', 'Invalid ' + subject + ' request origin.');
        }
      }
      if (requestUrl.search) throw failure(400, invalid, 'Invalid ' + subject + ' query.');
      response.setHeader('Cache-Control', 'no-store');
      const result = method === API_METHODS.GET
        ? await reader.inspect()
        : await reader.inspect(await readRequestJsonBody(request));
      sendApiResponse(response, result, requestId);
      return 200;
    } catch (error) {
      return mapServiceErrorToHttp(error, response, requestId);
    }
  }
  return Object.freeze({ [method]: handle });
}

// Keep the existing public diagnostics, including the shared World code
// for invalid audio and behavior creation queries.
export const sceneInspectionRoutes = Object.freeze({
  [SCENE_COMPOSITION_CREATE_API_PATH]: inspection({
    port: 'sceneCompositionCreate', code: 'composition_authoring', method: API_METHODS.GET,
    subject: 'composition creation', unavailable: 'Composition creation requires an editor session.',
  }),
  [SCENE_BEHAVIOR_DIRECTORY_API_PATH]: inspection({
    port: 'sceneBehaviorDirectory', code: 'scene_behavior_directory',
    subject: 'behavior directory', unavailable: 'Behavior directory requires an editor session.',
  }),
  [SCENE_PHYSICS2D_CREATION_API_PATH]: inspection({
    port: 'scenePhysics2DCreation', code: 'scene_physics2d_creation', sameOrigin: true,
    subject: 'physics2d creation', unavailable: 'Physics2D creation require an editor session.',
  }),
  [SCENE_ANIMATION_CREATION_API_PATH]: inspection({
    port: 'sceneAnimationCreation', code: 'scene_animation_creation', sameOrigin: true,
    subject: 'animation creation', unavailable: 'Animation creation require an editor session.',
  }),
  [SCENE_ANIMATION_TARGETS_API_PATH]: inspection({
    port: 'sceneAnimationTargets', code: 'scene_animation_targets', sameOrigin: true,
    subject: 'animation target', unavailable: 'Animation targets require an editor session.',
  }),
  [SCENE_PHYSICS2D_SPACE_API_PATH]: inspection({
    port: 'scenePhysics2DSpace', code: 'scene_physics2d_space', sameOrigin: true,
    subject: 'physics space', unavailable: 'Physics space require an editor session.',
  }),
  [SCENE_PHYSICS2D_TARGETS_API_PATH]: inspection({
    port: 'scenePhysics2DTargets', code: 'scene_physics2d_targets', sameOrigin: true,
    subject: 'physics target', unavailable: 'Physics targets require an editor session.',
  }),
  [SCRIPT_USAGE_API_PATH]: inspection({
    port: 'scriptUsage', code: 'script_usage',
    subject: 'script usage', unavailable: 'Script usage inspection requires an editor session.',
  }),
  [SCENE_ANIMATION_USAGE_API_PATH]: inspection({
    port: 'sceneAnimationUsage', code: 'scene_animation_usage',
    subject: 'animation usage', unavailable: 'Animation usage inspection requires an editor session.',
  }),
  [SCENE_AUDIO_USAGE_API_PATH]: inspection({
    port: 'sceneAudioUsage', code: 'scene_audio_usage',
    subject: 'audio usage', unavailable: 'Audio usage inspection requires an editor session.',
  }),
  [SCENE_ANIMATION_DIRECTORY_API_PATH]: inspection({
    port: 'sceneAnimationDirectory', code: 'scene_animation_directory',
    subject: 'animation directory', unavailable: 'Animation directory requires an editor session.',
  }),
  [SCENE_BEHAVIOR_REFERENCE_DIRECTORY_API_PATH]: inspection({
    port: 'sceneBehaviorReferenceDirectory', code: 'scene_behavior_reference_directory',
    subject: 'behavior reference', unavailable: 'Behavior references require an editor session.',
  }),
  [SCENE_AUDIO_DIRECTORY_API_PATH]: inspection({
    port: 'sceneAudioDirectory', code: 'scene_audio_directory',
    subject: 'audio directory', unavailable: 'Audio directory requires an editor session.',
  }),
  [SCENE_AUDIO_CREATION_API_PATH]: inspection({
    port: 'sceneAudioCreation', code: 'world_audio_create', invalid: 'world_command_invalid',
    subject: 'audio creation', unavailable: 'Audio creation requires an editor session.',
  }),
  [SCENE_BEHAVIOR_CREATION_API_PATH]: inspection({
    port: 'sceneBehaviorCreation', code: 'world_behavior_create', invalid: 'world_command_invalid',
    subject: 'behavior creation', unavailable: 'Behavior creation requires an editor session.',
  }),
  [SCENE_BEHAVIOR_AUTHORING_API_PATH]: inspection({
    port: 'sceneBehaviorAuthoring', code: 'scene_behavior_authoring',
    subject: 'behavior authoring', unavailable: 'Behavior authoring requires an editor session.',
  }),
});
