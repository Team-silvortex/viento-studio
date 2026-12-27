import { prepareGodotPlaytest } from './godot4-playtest.mjs';
import { applyGodotGameProgress, validateGodotGameProgressInventory, validateGodotProgressEnvironment, GAME_PROGRESS_RUNTIME_CAPABILITY } from './godot4-game-progress.mjs';
import { applyGodotProjectMenu, PROJECT_MENU_CAPABILITY } from './godot4-project-menu.mjs';
import { applyGodotProjectPause, PROJECT_PAUSE_CAPABILITY } from './godot4-project-pause.mjs';
import { createProjectPauseReader } from '../../engine/project-pause-observation.mjs';
import { applyGodotSceneRestartProject, SCENE_RESTART_CAPABILITY } from './godot4-scene-restart.mjs';
// Godot-specific process arguments and generated project conventions stay here.
// The host executor consumes only the neutral adapter contract below.
import fs from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { validateExecutionBackendDescriptor, checkExecutionBackendSupport } from '../../engine/backend-capabilities.mjs';
import { validateSceneControlProgram, validateSceneControlPlan } from '../../engine/scene-control-program.mjs';
import { buildHash, buildError, readBuildFile } from '../adapters/node-build-snapshot.mjs';
import { resolveContainedPath } from '../lib/contained-path.mjs';
import { runBuildProcess } from '../lib/build-process.mjs';
import { identifyGodot, generateGodotProject, godotDiagnostics, createRuntimeEventReader } from './godot4-dispatch.mjs';
import { generateGodotBehaviorProject, godotBehaviorDiagnostics, createBehaviorRuntimeEventReader } from './godot4-behaviors.mjs';
import { generateGodotAudioProject, godotAudioDiagnostics } from './godot4-audio.mjs';
import { generateGodotAnimationProject, godotAnimationDiagnostics } from './godot4-clip-animation.mjs';
import { godotAssemblyDiagnostics } from './godot4-project.mjs';
import { hasGodotPhysics, godotPhysicsDiagnostics } from './godot4-physics.mjs';
import { GODOT_EXECUTION_CLOCK_CAPABILITY } from './godot4-execution-clock.mjs';
import { GODOT_EXECUTION_FRAMES_CAPABILITY } from './godot4-execution-frames.mjs';
import { createProjectExecutionFramesReader } from '../../engine/project-execution-frames.mjs';
import { createProjectEventPositionsReader } from '../../engine/project-event-positions.mjs';
import { GODOT_ANIMATION_REQUESTS_CAPABILITY } from './godot4-animation-requests.mjs';
import { GODOT_AUDIO_REQUESTS_CAPABILITY } from './godot4-audio-requests.mjs';
import { GODOT_CHARACTER_INTENT_CAPABILITY } from './godot4-physics-character-intent.mjs';
import { createProjectAudioRequestsReader } from '../../engine/project-audio-requests.mjs';
import { createProjectAnimationRequestsReader } from '../../engine/project-animation-requests.mjs';
import { createProjectExecutionClockReader } from '../../engine/project-execution-clock.mjs';
import { createProjectAnimationStateCatalog } from '../../engine/project-animation-states.mjs';
import { createProjectRuntimeEventReader } from '../../engine/project-runtime-events.mjs';
import { createProjectPhysics2DTraceReader } from '../../engine/project-physics2d-trace.mjs';
import { createSceneAudioEventReader } from '../../engine/scene-audio-events.mjs';
import { PHYSICS_INSTANCE_INPUT_REPLAY_CAPABILITY } from './godot4-physics-instance-input-replay-projection.mjs';
import { executeGodotPhysicsInputReplay } from './godot4-physics-input-replay.mjs';
import { inspectProjectCharacterHealthReferences } from '../../engine/project-character-health-diagnostics.mjs';
import { inspectProjectPlatformerCourseReferences } from '../../engine/project-platformer-course-diagnostics.mjs';
import { validateProjectAssemblyPlan } from '../../engine/project-assembly-plan.mjs';
import { generateGodotPhysicsPlanarIntentProject, godotPhysicsPlanarIntentAssemblyScripts, PLANAR_INTENT_CAPABILITY } from './godot4-physics-planar-intent.mjs';
import { applyGodotInputMap } from './godot4-input-map.mjs';
import { stripSceneCamera2DPlan } from '../../engine/scene-camera2d.mjs';
import { applyGodotCamera2DProject, CAMERA2D_CAPABILITY, CAMERA2D_LIMITS_CAPABILITY } from './godot4-camera2d.mjs';
import { validateGodotCamera2DInventory } from './godot4-camera2d-inventory.mjs';
import { stripSceneHUD2DPlan } from '../../engine/scene-hud2d.mjs';
import { applyGodotHUD2DProject, HUD2D_CAPABILITY } from './godot4-hud2d.mjs';
import { validateGodotHUD2DInventory } from './godot4-hud2d-inventory.mjs';
import { applyGodotSceneRetryProject, SCENE_RETRY_CAPABILITY } from './godot4-scene-retry.mjs';
import { validateGodotSceneRetryInventory } from './godot4-scene-retry-inventory.mjs';

const descriptor = validateExecutionBackendDescriptor({
  format: 'viento-execution-backend', schemaVersion: 1, id: 'org.viento.godot4', label: 'Godot 4', version: '0.50.0',
  platforms: ['linux'], plans: [{ kind: 'scene2d', schemaVersion: 1, runtimeProtocolVersion: 1 }, { kind: 'scene2d', schemaVersion: 2, runtimeProtocolVersion: 2 }, { kind: 'scene2d', schemaVersion: 3, runtimeProtocolVersion: 3 }, { kind: 'project', schemaVersion: 1, runtimeProtocolVersion: 11 }, { kind: 'project', schemaVersion: 2, runtimeProtocolVersion: 11 }],
  capabilities: [GAME_PROGRESS_RUNTIME_CAPABILITY, PROJECT_MENU_CAPABILITY, PROJECT_PAUSE_CAPABILITY, SCENE_RESTART_CAPABILITY, SCENE_RETRY_CAPABILITY, HUD2D_CAPABILITY, CAMERA2D_CAPABILITY, CAMERA2D_LIMITS_CAPABILITY, PHYSICS_INSTANCE_INPUT_REPLAY_CAPABILITY, PLANAR_INTENT_CAPABILITY, 'physics.platform-control2d', 'physics.platform-vertical2d', 'project.input-map', GODOT_CHARACTER_INTENT_CAPABILITY, GODOT_AUDIO_REQUESTS_CAPABILITY, GODOT_ANIMATION_REQUESTS_CAPABILITY, GODOT_EXECUTION_FRAMES_CAPABILITY, GODOT_EXECUTION_CLOCK_CAPABILITY, 'physics.platform-events2d', 'physics.platform-motion2d', 'physics.character-drop-through2d', 'physics.character-contacts2d', 'physics.one-way-platform2d', 'physics.character-events2d', 'physics.character-motion2d', 'physics.observe2d', 'physics.bodies2d', 'physics.character2d', 'physics.sensors2d', 'physics.character-slide2d', 'scene2d', 'input.arrows', 'state.movement', 'image', 'behavior.bindings', 'behavior.gdscript', 'runtime.control-replay', 'runtime.control-replay.instances', 'audio.nonspatial', 'audio.timeline', 'project.scenes', 'project.scene-switching', 'project.shared-state', 'project.events', 'project.audio-control', 'project.animation-control', 'project.animation-completion', 'project.animation-state-snapshots', 'project.animation-state-entries', 'project.animation-state-entry-triggers', 'animation.visual2d', 'animation.sprite2d', 'animation.clips2d', 'animation.instances2d'],
  execution: { build: true, headlessLogic: true, windowPreview: true, windowCapture: true, offscreenRender: false, embeddedViewport: false, gpuCompute: false },
  extensions: [],
});
const buildPhases = Object.freeze(['import', 'script-check']);
const runtimePhases = Object.freeze(['import']);
const absolute = value => typeof value === 'string' && path.isAbsolute(value) && !value.includes('\0');
const support = request => {
  const diagnostics = checkExecutionBackendSupport(descriptor, request);
  if (diagnostics.length) throw buildError(diagnostics[0].code, diagnostics[0].message, { diagnostics });
};

async function availability({ toolPath, enabled = true, platform = process.platform } = {}) {
  if (!enabled || !descriptor.platforms.includes(platform)) return { supported: false, available: false, reason: 'platform_unsupported' };
  if (!absolute(toolPath)) return { supported: true, available: false, reason: 'tool_missing' };
  try {
    const stat = await fs.stat(toolPath); await fs.access(toolPath, constants.X_OK);
    return { supported: true, available: stat.isFile(), reason: stat.isFile() ? null : 'tool_missing' };
  } catch { return { supported: true, available: false, reason: 'tool_missing' }; }
}

async function generate(plan) {
  support({ operation: 'build', plan });
  if (plan.kind === 'scene2d' && plan.animation?.document.playbackScope === 'instance') throw buildError('build_animation_instances_require_project', 'Per-instance animation requires a project assembly.');
  // Detach before the generator's asynchronous file reads so callers cannot
  // change an admitted plan while its project bytes are being produced.
  const detached = structuredClone(plan);
  if (detached.kind === 'scene2d' && detached.requiredCapabilities.includes(PROJECT_MENU_CAPABILITY)) throw buildError('build_project_menu_requires_project', 'Menus currently require a project assembly.');
  if (detached.kind === 'scene2d' && detached.requiredCapabilities.includes(PROJECT_PAUSE_CAPABILITY)) throw buildError('build_project_pause_requires_project', 'Pause currently requires a project assembly.');
  if (detached.kind === 'scene2d' && detached.requiredCapabilities.includes(SCENE_RESTART_CAPABILITY)) throw buildError('build_scene_restart_requires_project', 'Restart currently requires a project assembly.');
  if (detached.kind === 'scene2d' && Object.hasOwn(detached, 'hud2d')) throw buildError('build_hud2d_requires_project', 'HUD2D currently requires a project assembly.');
  // Inspect the complete project here. Historical projection layers remove
  // gravity fields before validating and generating the earlier physics layouts.
  if (detached.kind === 'project') {
    const [issue] = inspectProjectPlatformerCourseReferences(detached.scenes);
    if (issue) throw buildError(issue.code, issue.message, issue);
  }
  const project = detached.kind === 'project';
  const [healthIssue] = inspectProjectCharacterHealthReferences(project ? detached.scenes : [detached], [], { project });
  if (healthIssue) throw buildError(healthIssue.code, healthIssue.message, healthIssue);
  let hudPlan = null;
  if (detached.kind === 'project' && detached.scenes?.some(scene => Object.hasOwn(scene, 'hud2d'))) {
    hudPlan = validateProjectAssemblyPlan(detached);
    detached.scenes = detached.scenes.map(scene => Object.hasOwn(scene, 'hud2d') ? stripSceneHUD2DPlan(scene) : scene);
    detached.requiredCapabilities = detached.requiredCapabilities.filter(value => value !== HUD2D_CAPABILITY);
  }
  if (detached.kind === 'scene2d' && Object.hasOwn(detached, 'camera2d')) throw buildError('build_camera2d_requires_project', 'Runtime camera2d currently requires a project assembly.');
  let cameraPlan = null;
  if (detached.kind === 'project' && detached.scenes?.some(scene => Object.hasOwn(scene, 'camera2d'))) {
    cameraPlan = validateProjectAssemblyPlan(detached);
    detached.scenes = detached.scenes.map(scene => Object.hasOwn(scene, 'camera2d') ? stripSceneCamera2DPlan(scene) : scene);
    detached.requiredCapabilities = detached.requiredCapabilities.filter(value => ![CAMERA2D_CAPABILITY, CAMERA2D_LIMITS_CAPABILITY].includes(value));
  }
  // Existing generators continue consuming the v1 projection and retain their
  // output and fingerprints. The map belongs solely to the outer adapter.
  const inputMap = detached.kind === 'project' && detached.schemaVersion === 2 ? validateProjectAssemblyPlan(detached).inputMap : null;
  if (inputMap) { delete detached.inputMap; detached.schemaVersion = 1; detached.requiredCapabilities = detached.requiredCapabilities.filter(value => value !== 'project.input-map'); }
  const generated = await (detached.kind === 'project' || hasGodotPhysics(detached) ? generateGodotPhysicsPlanarIntentProject : detached.animation ? generateGodotAnimationProject : detached.audio ? generateGodotAudioProject : detached.schemaVersion === 3 ? generateGodotBehaviorProject : generateGodotProject)(detached);
  if (inputMap) {
    await applyGodotInputMap(generated, inputMap);
    // Keep the selected outer vertical layer visible after the historical map wrapper.
    if (generated.backend.capabilities.includes(PLANAR_INTENT_CAPABILITY)) generated.backend.version = '0.41.0';
    else if (generated.backend.capabilities.includes('physics.platform-control2d')) generated.backend.version = '0.40.0';
    else if (generated.backend.capabilities.includes('physics.platform-vertical2d')) generated.backend.version = '0.39.0';
  }
  if (cameraPlan) await applyGodotCamera2DProject(generated, cameraPlan);
  if (hudPlan) await applyGodotHUD2DProject(generated, hudPlan);
  if (detached.kind === 'project') await applyGodotSceneRetryProject(generated);
  if (detached.kind === 'project') await applyGodotSceneRestartProject(generated);
  if (detached.kind === 'project' && detached.requiredCapabilities.includes(PROJECT_PAUSE_CAPABILITY)) await applyGodotProjectPause(generated);
  if (detached.kind === 'project' && detached.requiredCapabilities.includes(PROJECT_MENU_CAPABILITY)) await applyGodotProjectMenu(generated);
  if (detached.kind === 'project') await applyGodotGameProgress(generated, detached);
  return { ...generated, resourceFiles: new Map(generated.resourceFiles || generated.imageFiles),
    artifact: { kind: 'godot-project', entry: 'project.godot', requiresTool: true } };
}

async function fingerprint() {
  // Include the admission rules and host contract implementation without
  // changing the historical generator/runtime fingerprint in build.backend.
  const files = [
    ['scripts/backends/godot4-game-progress.mjs', new URL('./godot4-game-progress.mjs', import.meta.url)],
    ['engine/game-progress-runtime.mjs', new URL('../../engine/game-progress-runtime.mjs', import.meta.url)],
    ...['progress-runtime.gd', 'progress-transport.gd'].map(name => [`scripts/backends/godot4/${name}`, new URL(`./godot4/${name}`, import.meta.url)]),
    ...['', '-projection', '-inventory'].map(suffix => [`scripts/backends/godot4-project-menu${suffix}.mjs`, new URL(`./godot4-project-menu${suffix}.mjs`, import.meta.url)]),
    ...['project-menu-runtime.gd', 'project-menu-input.gd'].map(name => [`scripts/backends/godot4/${name}`, new URL(`./godot4/${name}`, import.meta.url)]),
    ...['scene-menu-capability', 'godot-project-menu-script', 'project-menu-diagnostics', 'project-menu'].map(name => [`engine/${name}.mjs`, new URL(`../../engine/${name}.mjs`, import.meta.url)]),
    ...['', '-projection', '-inventory'].map(suffix => [`scripts/backends/godot4-project-pause${suffix}.mjs`, new URL(`./godot4-project-pause${suffix}.mjs`, import.meta.url)]),
    ...['project-pause-runtime.gd', 'project-pause-input.gd'].map(name => [`scripts/backends/godot4/${name}`, new URL(`./godot4/${name}`, import.meta.url)]),
    ...['scene-pause-capability', 'godot-project-pause-script', 'project-pause-diagnostics', 'project-pause-observation'].map(name => [`engine/${name}.mjs`, new URL(`../../engine/${name}.mjs`, import.meta.url)]),
    ...['', '-projection', '-inventory'].map(suffix => [`scripts/backends/godot4-scene-retry${suffix}.mjs`, new URL(`./godot4-scene-retry${suffix}.mjs`, import.meta.url)]),
    ...['', '-projection', '-inventory'].map(suffix => [`scripts/backends/godot4-scene-restart${suffix}.mjs`, new URL(`./godot4-scene-restart${suffix}.mjs`, import.meta.url)]),
    ['scripts/backends/godot4/restart-project-runtime.gd', new URL('./godot4/restart-project-runtime.gd', import.meta.url)],
    ['engine/scene-restart-capability.mjs', new URL('../../engine/scene-restart-capability.mjs', import.meta.url)],
    ...['godot-scene-restart-script', 'project-scene-restart-diagnostics', 'godot-platformer-course-script', 'project-platformer-course-diagnostics',
      'project-starter-bindings', 'godot-character-health-script', 'project-character-health-diagnostics'].map(name => [`engine/${name}.mjs`, new URL(`../../engine/${name}.mjs`, import.meta.url)]),
    ['scripts/backends/godot4/retry-project-runtime.gd', new URL('./godot4/retry-project-runtime.gd', import.meta.url)],
    ...['godot-scene-retry-script', 'project-scene-retry-diagnostics'].map(name => [`engine/${name}.mjs`, new URL(`../../engine/${name}.mjs`, import.meta.url)]),
    ...['godot4-physics-planar-intent.mjs', 'godot4-physics-planar-intent-projection.mjs', 'godot4-physics-planar-intent-inventory.mjs',
      'godot4-project-v0.20.mjs.txt', 'godot4-physics-platform-control-v0.40.mjs.txt', 'godot4-physics-platform-control-inventory-v0.40.mjs.txt'].map(name => [`scripts/backends/${name}`, new URL(`./${name}`, import.meta.url)]),
    ...['helper', 'port', 'scene'].map(name => [`scripts/backends/godot4/physics-planar-intent-${name}.gd`, new URL(`./godot4/physics-planar-intent-${name}.gd`, import.meta.url)]),
    ['engine/godot-planar-intent-script.mjs', new URL('../../engine/godot-planar-intent-script.mjs', import.meta.url)],
    ...['godot4-physics-platform-control.mjs', 'godot4-physics-platform-control-inventory.mjs', 'godot4-physics-platform-vertical-v0.39.mjs.txt', 'godot4-physics-platform-vertical-inventory-v0.39.mjs.txt'].map(name => [`scripts/backends/${name}`, new URL(`./${name}`, import.meta.url)]),
    ...['helper', 'port', 'scene'].map(name => [`scripts/backends/godot4/physics-platform-control-${name}.gd`, new URL(`./godot4/physics-platform-control-${name}.gd`, import.meta.url)]),
    ...['godot4-physics-platform-vertical.mjs', 'godot4-physics-platform-vertical-inventory.mjs', 'godot4-physics-platform-events-v0.31.mjs.txt'].map(name => [`scripts/backends/${name}`, new URL(`./${name}`, import.meta.url)]),
    ...['motion-helper', 'events-helper', 'drop-helper', 'scene'].map(name => [`scripts/backends/godot4/physics-platform-vertical-${name}.gd`, new URL(`./godot4/physics-platform-vertical-${name}.gd`, import.meta.url)]),
    ...['', '-projection', '-inventory'].map(suffix => [`scripts/backends/godot4-hud2d${suffix}.mjs`, new URL(`./godot4-hud2d${suffix}.mjs`, import.meta.url)]),
    ...['scene', 'project'].map(name => [`scripts/backends/godot4/hud2d-${name}.gd`, new URL(`./godot4/hud2d-${name}.gd`, import.meta.url)]),
    ...['', '-view'].map(suffix => [`engine/scene-hud2d${suffix}.mjs`, new URL(`../../engine/scene-hud2d${suffix}.mjs`, import.meta.url)]),
    ...['', '-projection', '-inventory'].map(suffix => [`scripts/backends/godot4-camera2d${suffix}.mjs`, new URL(`./godot4-camera2d${suffix}.mjs`, import.meta.url)]),
    ...['scene', 'project', 'limits-scene'].map(name => [`scripts/backends/godot4/camera2d-${name}.gd`, new URL(`./godot4/camera2d-${name}.gd`, import.meta.url)]),
    ['engine/scene-camera2d.mjs', new URL('../../engine/scene-camera2d.mjs', import.meta.url)],
    ['scripts/backends/godot4-input-map.mjs', new URL('./godot4-input-map.mjs', import.meta.url)],
    ['engine/project-input-map.mjs', new URL('../../engine/project-input-map.mjs', import.meta.url)],
    ['scripts/backends/godot4-physics-instance-input-replay-projection.mjs', new URL('./godot4-physics-instance-input-replay-projection.mjs', import.meta.url)],
    ...['scene', 'driver'].map(name => [`scripts/backends/godot4/physics-instance-input-replay-${name}.gd`, new URL(`./godot4/physics-instance-input-replay-${name}.gd`, import.meta.url)]),
    ['scripts/backends/godot4-physics-input-replay.mjs', new URL('./godot4-physics-input-replay.mjs', import.meta.url)],
    ['scripts/backends/godot4/physics-input-replay-driver.gd', new URL('./godot4/physics-input-replay-driver.gd', import.meta.url)],
    ['engine/project-physics2d-input-replay.mjs', new URL('../../engine/project-physics2d-input-replay.mjs', import.meta.url)],
    ['scripts/backends/godot4-physics-drop-through-v0.29.mjs.txt', new URL('./godot4-physics-drop-through-v0.29.mjs.txt', import.meta.url)],
    ['scripts/backends/godot4-physics-platform-motion-v0.30.mjs.txt', new URL('./godot4-physics-platform-motion-v0.30.mjs.txt', import.meta.url)],
    ['scripts/backends/godot4-physics-character-intent.mjs', new URL('./godot4-physics-character-intent.mjs', import.meta.url)],
    ['scripts/backends/godot4-physics-character-intent-transform.mjs', new URL('./godot4-physics-character-intent-transform.mjs', import.meta.url)],
    ...['character-intent-bridge.gd', 'character-intent-helper.gd', 'character-intent-port.gd'].map(name => [`scripts/backends/godot4/physics-${name}`, new URL(`./godot4/physics-${name}`, import.meta.url)]),
    ['engine/project-event-positions.mjs', new URL('../../engine/project-event-positions.mjs', import.meta.url)],
    ['engine/project-queued-requests.mjs', new URL('../../engine/project-queued-requests.mjs', import.meta.url)],
    ['engine/project-audio-requests.mjs', new URL('../../engine/project-audio-requests.mjs', import.meta.url)],
    ['scripts/backends/godot4-audio-requests.mjs', new URL('./godot4-audio-requests.mjs', import.meta.url)],
    ['scripts/backends/godot4/audio-request-emitter.gd', new URL('./godot4/audio-request-emitter.gd', import.meta.url)],
    ['engine/project-animation-requests.mjs', new URL('../../engine/project-animation-requests.mjs', import.meta.url)],
    ['scripts/backends/godot4-animation-requests.mjs', new URL('./godot4-animation-requests.mjs', import.meta.url)],
    ['scripts/backends/godot4/animation-request-emitter.gd', new URL('./godot4/animation-request-emitter.gd', import.meta.url)],
    ['scripts/backends/godot4-execution-clock.mjs', new URL('./godot4-execution-clock.mjs', import.meta.url)],
    ['engine/project-playtest.mjs', new URL('../../engine/project-playtest.mjs', import.meta.url)],
    ['engine/project-playtest-anchors.mjs', new URL('../../engine/project-playtest-anchors.mjs', import.meta.url)],
    ['engine/project-playtest-reader.mjs', new URL('../../engine/project-playtest-reader.mjs', import.meta.url)],
    ['scripts/adapters/node-project-playtest.mjs', new URL('../adapters/node-project-playtest.mjs', import.meta.url)],
    ['scripts/backends/godot4-playtest.mjs', new URL('./godot4-playtest.mjs', import.meta.url)],
    ...['playtest-host.gd', 'playtest-budget.gd', 'playtest-emitter.gd'].map(name => ['scripts/backends/godot4/' + name, new URL('./godot4/' + name, import.meta.url)]),
    ['scripts/backends/godot4/execution-clock-host.gd', new URL('./godot4/execution-clock-host.gd', import.meta.url)],
    ['scripts/backends/godot4/execution-clock-budget.gd', new URL('./godot4/execution-clock-budget.gd', import.meta.url)],
    ['engine/project-execution-clock.mjs', new URL('../../engine/project-execution-clock.mjs', import.meta.url)],
    ['engine/project-execution-frames.mjs', new URL('../../engine/project-execution-frames.mjs', import.meta.url)],
    ['scripts/backends/godot4-execution-frames.mjs', new URL('./godot4-execution-frames.mjs', import.meta.url)],
    ['scripts/backends/godot4/execution-frame-emitter.gd', new URL('./godot4/execution-frame-emitter.gd', import.meta.url)],
    ['scripts/backends/godot4-execution-budget.mjs', new URL('./godot4-execution-budget.mjs', import.meta.url)],
    ['scripts/backends/godot4/project-execution-budget.gd', new URL('./godot4/project-execution-budget.gd', import.meta.url)],
    ['engine/project-execution-budget.mjs', new URL('../../engine/project-execution-budget.mjs', import.meta.url)],
    ['scripts/backends/godot4-physics-platform-events.mjs', new URL('./godot4-physics-platform-events.mjs', import.meta.url)],
    ['scripts/backends/godot4/physics-platform-events-helper.gd', new URL('./godot4/physics-platform-events-helper.gd', import.meta.url)],
    ['scripts/backends/godot4/physics-platform-events-port.gd', new URL('./godot4/physics-platform-events-port.gd', import.meta.url)],
    ['scripts/backends/godot4/physics-platform-events-scene.gd', new URL('./godot4/physics-platform-events-scene.gd', import.meta.url)],
    ['scripts/backends/godot4-physics-platform-motion.mjs', new URL('./godot4-physics-platform-motion.mjs', import.meta.url)],
    ['scripts/backends/godot4/physics-platform-motion-helper.gd', new URL('./godot4/physics-platform-motion-helper.gd', import.meta.url)],
    ['scripts/backends/godot4-physics-drop-through.mjs', new URL('./godot4-physics-drop-through.mjs', import.meta.url)],
    ['scripts/backends/godot4/physics-drop-through-bridge.gd', new URL('./godot4/physics-drop-through-bridge.gd', import.meta.url)],
    ['scripts/backends/godot4/physics-drop-through-helper.gd', new URL('./godot4/physics-drop-through-helper.gd', import.meta.url)],
    ['scripts/backends/godot4/physics-drop-through-port.gd', new URL('./godot4/physics-drop-through-port.gd', import.meta.url)],
    ['scripts/backends/godot4-physics-movement-contacts.mjs', new URL('./godot4-physics-movement-contacts.mjs', import.meta.url)],
    ['scripts/backends/godot4/physics-movement-contacts-helper.gd', new URL('./godot4/physics-movement-contacts-helper.gd', import.meta.url)],
    ['scripts/backends/godot4/physics-planar-contacts-runtime.gd', new URL('./godot4/physics-planar-contacts-runtime.gd', import.meta.url)],
    ['scripts/backends/godot4-physics-character-contacts.mjs', new URL('./godot4-physics-character-contacts.mjs', import.meta.url)],
    ['scripts/backends/godot4/physics-character-contacts-helper.gd', new URL('./godot4/physics-character-contacts-helper.gd', import.meta.url)],
    ['scripts/backends/godot4/physics-character-contacts-port.gd', new URL('./godot4/physics-character-contacts-port.gd', import.meta.url)],
    ['scripts/backends/godot4-physics-one-way.mjs', new URL('./godot4-physics-one-way.mjs', import.meta.url)],
    ['scripts/backends/godot4/physics-one-way-helper.gd', new URL('./godot4/physics-one-way-helper.gd', import.meta.url)],
    ['scripts/backends/godot4-physics-character-events.mjs', new URL('./godot4-physics-character-events.mjs', import.meta.url)],
    ['scripts/backends/godot4/physics-character-events-scene.gd', new URL('./godot4/physics-character-events-scene.gd', import.meta.url)],
    ['scripts/backends/godot4/physics-character-events-port.gd', new URL('./godot4/physics-character-events-port.gd', import.meta.url)],
    ['scripts/backends/godot4-physics-character-motion.mjs', new URL('./godot4-physics-character-motion.mjs', import.meta.url)],
    ['scripts/backends/godot4/physics-character-motion-runtime.gd', new URL('./godot4/physics-character-motion-runtime.gd', import.meta.url)],
    ['scripts/backends/godot4-physics-observation.mjs', new URL('./godot4-physics-observation.mjs', import.meta.url)],
    ['scripts/backends/godot4/physics-observation-runtime.gd', new URL('./godot4/physics-observation-runtime.gd', import.meta.url)],
    ['scripts/backends/godot4/project-physics-observation-runtime.gd', new URL('./godot4/project-physics-observation-runtime.gd', import.meta.url)],
    ['scripts/backends/godot4-physics-response.mjs', new URL('./godot4-physics-response.mjs', import.meta.url)],
    ['scripts/backends/godot4/physics-response-runtime.gd', new URL('./godot4/physics-response-runtime.gd', import.meta.url)],
    ['scripts/backends/godot4-physics.mjs', new URL('./godot4-physics.mjs', import.meta.url)],
    ['scripts/backends/godot4/physics-runtime.gd', new URL('./godot4/physics-runtime.gd', import.meta.url)],
    ['scripts/backends/godot4/project-physics-runtime.gd', new URL('./godot4/project-physics-runtime.gd', import.meta.url)],
    ['engine/scene-physics2d.mjs', new URL('../../engine/scene-physics2d.mjs', import.meta.url)],
    ['engine/scene-physics2d-core.mjs', new URL('../../engine/scene-physics2d-core.mjs', import.meta.url)],
    ...['project-animation-target-runtime.gd', 'project-animation-targets.gd', 'project-animation-target-completions.gd', 'project-animation-target-scene.gd'].map(name => [`scripts/backends/godot4/${name}`, new URL(`./godot4/${name}`, import.meta.url)]),
    ['engine/project-animation-targets.mjs', new URL('../../engine/project-animation-targets.mjs', import.meta.url)],
    ['scripts/backends/godot4/project-animation-state-trigger-runtime.gd', new URL('./godot4/project-animation-state-trigger-runtime.gd', import.meta.url)],
    ['scripts/backends/godot4/project-animation-state-trigger-wrapper.gd', new URL('./godot4/project-animation-state-trigger-wrapper.gd', import.meta.url)],
    ['scripts/backends/godot4/project-animation-state-entry-runtime.gd', new URL('./godot4/project-animation-state-entry-runtime.gd', import.meta.url)],
    ['scripts/backends/godot4/project-animation-state-entry-wrapper.gd', new URL('./godot4/project-animation-state-entry-wrapper.gd', import.meta.url)],
    ['engine/project-animation-state-entries.mjs', new URL('../../engine/project-animation-state-entries.mjs', import.meta.url)],
    ['engine/project-animation-state-entry-triggers.mjs', new URL('../../engine/project-animation-state-entry-triggers.mjs', import.meta.url)],
    ['scripts/backends/godot4/project-animation-state-runtime.gd', new URL('./godot4/project-animation-state-runtime.gd', import.meta.url)],
    ['engine/project-animation-states.mjs', new URL('../../engine/project-animation-states.mjs', import.meta.url)],
    ['engine/animation-state-script-source.mjs', new URL('../../engine/animation-state-script-source.mjs', import.meta.url)],
    ['engine/animation-state-table-core.mjs', new URL('../../engine/animation-state-table-core.mjs', import.meta.url)],
    ['engine/animation-state-conditions-core.mjs', new URL('../../engine/animation-state-conditions-core.mjs', import.meta.url)],
    ['engine/animation-state-branches-core.mjs', new URL('../../engine/animation-state-branches-core.mjs', import.meta.url)],
    ['engine/godot-animation-state-script.mjs', new URL('../../engine/godot-animation-state-script.mjs', import.meta.url)],
    ['engine/godot-animation-state-conditions-script.mjs', new URL('../../engine/godot-animation-state-conditions-script.mjs', import.meta.url)],
    ['engine/godot-animation-branches-script.mjs', new URL('../../engine/godot-animation-branches-script.mjs', import.meta.url)],
    ['engine/godot-animation-selectors-script.mjs', new URL('../../engine/godot-animation-selectors-script.mjs', import.meta.url)],
    ['engine/animation-state-selectors-core.mjs', new URL('../../engine/animation-state-selectors-core.mjs', import.meta.url)],
    ['engine/godot-animation-combinations-script.mjs', new URL('../../engine/godot-animation-combinations-script.mjs', import.meta.url)],
    ['engine/animation-state-combinations-core.mjs', new URL('../../engine/animation-state-combinations-core.mjs', import.meta.url)],
    ['scripts/backends/godot4/project-completion-runtime.gd', new URL('./godot4/project-completion-runtime.gd', import.meta.url)],
    ['scripts/backends/godot4/project-animation-completions.gd', new URL('./godot4/project-animation-completions.gd', import.meta.url)],
    ['scripts/backends/godot4/project-animation-completion-scene.gd', new URL('./godot4/project-animation-completion-scene.gd', import.meta.url)],
    ['engine/project-animation-completions.mjs', new URL('../../engine/project-animation-completions.mjs', import.meta.url)],
    ['scripts/backends/godot4-clip-animation.mjs', new URL('./godot4-clip-animation.mjs', import.meta.url)],
    ['scripts/backends/godot4/project-clip-runtime.gd', new URL('./godot4/project-clip-runtime.gd', import.meta.url)],
    ['scripts/backends/godot4/project-animation-clips.gd', new URL('./godot4/project-animation-clips.gd', import.meta.url)],
    ['scripts/backends/godot4/project-animation-clip-scene.gd', new URL('./godot4/project-animation-clip-scene.gd', import.meta.url)],
    ['engine/project-animation-transport.mjs', new URL('../../engine/project-animation-transport.mjs', import.meta.url)],
    ['scripts/backends/godot4-sprite-animation.mjs', new URL('./godot4-sprite-animation.mjs', import.meta.url)],
    ['scripts/backends/godot4/animation-sprite-runtime.gd', new URL('./godot4/animation-sprite-runtime.gd', import.meta.url)],
    ['scripts/backends/godot4-animation.mjs', new URL('./godot4-animation.mjs', import.meta.url)],
    ['scripts/backends/godot4/animation-runtime.gd', new URL('./godot4/animation-runtime.gd', import.meta.url)],
    ['engine/scene-animation.mjs', new URL('../../engine/scene-animation.mjs', import.meta.url)],
    ['engine/scene-animation-core.mjs', new URL('../../engine/scene-animation-core.mjs', import.meta.url)],
    ['engine/scene-behavior-events.mjs', new URL('../../engine/scene-behavior-events.mjs', import.meta.url)],
    ['engine/scene-runtime-events.mjs', new URL('../../engine/scene-runtime-events.mjs', import.meta.url)],
    ['scripts/backends/godot4-adapter.mjs', new URL('./godot4-adapter.mjs', import.meta.url)],
    ['scripts/lib/build-process.mjs', new URL('../lib/build-process.mjs', import.meta.url)],
    ['scripts/lib/process-output-window.mjs', new URL('../lib/process-output-window.mjs', import.meta.url)],
    ['engine/backend-capabilities.mjs', new URL('../../engine/backend-capabilities.mjs', import.meta.url)],
    ['scripts/adapters/node-execution-backends.mjs', new URL('../adapters/node-execution-backends.mjs', import.meta.url)],
    ['scripts/backends/godot4-behaviors.mjs', new URL('./godot4-behaviors.mjs', import.meta.url)],
    ['scripts/backends/godot4/behavior-runtime.gd', new URL('./godot4/behavior-runtime.gd', import.meta.url)],
    ['engine/scene-behaviors.mjs', new URL('../../engine/scene-behaviors.mjs', import.meta.url)],
    ['engine/build-plan.mjs', new URL('../../engine/build-plan.mjs', import.meta.url)],
    ['engine/scene-model.mjs', new URL('../../engine/scene-model.mjs', import.meta.url)],
    ['engine/scene-control-program.mjs', new URL('../../engine/scene-control-program.mjs', import.meta.url)],
    ['scripts/backends/godot4/control-runtime.gd', new URL('./godot4/control-runtime.gd', import.meta.url)],
    ['scripts/backends/godot4/control.tscn', new URL('./godot4/control.tscn', import.meta.url)],
    ['scripts/backends/godot4-audio.mjs', new URL('./godot4-audio.mjs', import.meta.url)],
    ['scripts/backends/godot4/audio-runtime.gd', new URL('./godot4/audio-runtime.gd', import.meta.url)],
    ['engine/scene-audio-events.mjs', new URL('../../engine/scene-audio-events.mjs', import.meta.url)],
    ['engine/scene-audio-core.mjs', new URL('../../engine/scene-audio-core.mjs', import.meta.url)],
    ['engine/scene-audio.mjs', new URL('../../engine/scene-audio.mjs', import.meta.url)],
    ['engine/studio-core.mjs', new URL('../../engine/studio-core.mjs', import.meta.url)],
    ['engine/studio-core.wasm', new URL('../../engine/studio-core.wasm', import.meta.url)],
    ['scripts/lib/audio-wav.mjs', new URL('../lib/audio-wav.mjs', import.meta.url)],
    ['engine/audio-wav.mjs', new URL('../../engine/audio-wav.mjs', import.meta.url)],
    ['scripts/backends/godot4-project.mjs', new URL('./godot4-project.mjs', import.meta.url)],
    ['engine/project-assembly-plan.mjs', new URL('../../engine/project-assembly-plan.mjs', import.meta.url)],
    ['engine/project-input-action-diagnostics.mjs', new URL('../../engine/project-input-action-diagnostics.mjs', import.meta.url)],
    ['engine/godot-scene-navigation-scripts.mjs', new URL('../../engine/godot-scene-navigation-scripts.mjs', import.meta.url)],
    ['engine/project-scene-navigation-diagnostics.mjs', new URL('../../engine/project-scene-navigation-diagnostics.mjs', import.meta.url)],
    ['engine/godot-character-intent-script.mjs', new URL('../../engine/godot-character-intent-script.mjs', import.meta.url)],
    ['engine/godot-character-drop-through-script.mjs', new URL('../../engine/godot-character-drop-through-script.mjs', import.meta.url)],
    ['engine/project-assembly-plan-contract.mjs', new URL('../../engine/project-assembly-plan-contract.mjs', import.meta.url)],
    ['engine/project-assembly.mjs', new URL('../../engine/project-assembly.mjs', import.meta.url)],
    ['engine/build-target.mjs', new URL('../../engine/build-target.mjs', import.meta.url)],
    ['engine/saved-target.mjs', new URL('../../engine/saved-target.mjs', import.meta.url)],
    ['engine/project-runtime-contracts.mjs', new URL('../../engine/project-runtime-contracts.mjs', import.meta.url)],
    ['engine/project-runtime-events.mjs', new URL('../../engine/project-runtime-events.mjs', import.meta.url)],
    ['engine/project-physics2d-trace.mjs', new URL('../../engine/project-physics2d-trace.mjs', import.meta.url)],
    ['engine/project-shared-state.mjs', new URL('../../engine/project-shared-state.mjs', import.meta.url)],
    ['engine/project-event-bus.mjs', new URL('../../engine/project-event-bus.mjs', import.meta.url)],
    ['engine/project-animation-commands.mjs', new URL('../../engine/project-animation-commands.mjs', import.meta.url)],
    ['engine/project-audio-commands.mjs', new URL('../../engine/project-audio-commands.mjs', import.meta.url)],
    ['scripts/backends/godot4/project-control-runtime.gd', new URL('./godot4/project-control-runtime.gd', import.meta.url)],
    ['scripts/backends/godot4/project-animation.gd', new URL('./godot4/project-animation.gd', import.meta.url)],
    ['scripts/backends/godot4/project-animation-scene.gd', new URL('./godot4/project-animation-scene.gd', import.meta.url)],
    ['scripts/backends/godot4/project-runtime.gd', new URL('./godot4/project-runtime.gd', import.meta.url)],
    ['scripts/backends/godot4/project-scene.gd', new URL('./godot4/project-scene.gd', import.meta.url)],
    ['scripts/backends/godot4/project-events.gd', new URL('./godot4/project-events.gd', import.meta.url)],
    ['scripts/backends/godot4/project-audio.gd', new URL('./godot4/project-audio.gd', import.meta.url)],
  ];
  const identities = await Promise.all(files.map(async ([file, url]) => ({ path: file, sha256: buildHash(await fs.readFile(url)) })));
  return { id: descriptor.id, contractVersion: 1, sha256: buildHash(JSON.stringify(identities)) };
}

// Keep Godot's diagnostic line plus the full source lookup context used by
// godotAssemblyDiagnostics and godotPhysicsDiagnostics. Protocol readers still
// receive the original stream, including every line later dropped from disk.
const projectWindowOutput = Object.freeze({
  bytesPerSecond: 256 * 1024,
  contextLines: 3,
  preserveLine: line => /^\s*(?:SCRIPT ERROR:|ERROR:)/.test(line.replace(/\x1b\[[0-9;]*m/g, '')),
});

async function executePhase({ phase, targetKind, tool, directory, signal, timeoutMs = 30000, onOutput, mode = 'headlessLogic', smoke = true, capturePath, controlProgram, physicsControlProgram, progressEnvironment, onStop } = {}) {
  if (!['import', 'script-check', 'run'].includes(phase)) throw buildError('build_execution_unsupported', 'Godot does not support this execution phase.');
  if (physicsControlProgram !== undefined && (controlProgram !== undefined || phase !== 'run' || mode !== 'headlessLogic' || !smoke)) {
    throw buildError('runtime_physics2d_input_unsupported', 'Physics input replay requires a dedicated headless smoke run.');
  }
  if (controlProgram !== undefined && (phase !== 'run' || mode !== 'headlessLogic' || !smoke)) {
    throw buildError('runtime_control_unsupported', 'Control replay requires a headless smoke run.');
  }
  const grantedProgress = progressEnvironment === undefined ? null : validateGodotProgressEnvironment(progressEnvironment);
  if (grantedProgress && (phase !== 'run' || smoke !== false || mode === 'windowCapture' || controlProgram !== undefined || physicsControlProgram !== undefined)) {
    throw buildError('game_progress_runtime_mode_invalid', 'Progress storage requires an explicitly granted interactive project run.');
  }
  let args;
  if (phase === 'run') {
    if (!['headlessLogic', 'windowPreview', 'windowCapture'].includes(mode)) throw buildError('build_execution_unsupported', 'Godot does not support this execution mode.');
    support({ operation: mode, platform: process.platform });
    if (typeof smoke !== 'boolean') throw buildError('runtime_mode_invalid', 'Select a boolean smoke-run option.');
    if (mode === 'windowCapture' ? !smoke || !absolute(capturePath) : capturePath !== undefined) {
      throw buildError('runtime_capture_mode', 'Preview capture requires a windowed smoke run and an absolute capture path.');
    }
    args = [...(mode === 'headlessLogic' ? ['--headless'] : []), '--', ...(smoke ? ['--viento-smoke'] : []),
      ...(mode === 'windowCapture' ? [`--viento-capture=${capturePath}`] : [])];
  } else {
    support({ operation: 'build', platform: process.platform });
    if (capturePath !== undefined) throw buildError('runtime_capture_mode', 'Preview capture is only available for a windowed smoke run.');
    args = phase === 'import' ? ['--headless', '--editor', '--import'] : ['--headless', '--script', 'res://runtime.gd', '--check-only'];
  }
  if (!absolute(tool?.executable)) throw buildError('build_tool_required', 'Provide an identified absolute Godot executable path.');
  if (!absolute(directory)) throw buildError('build_output_invalid', 'Execute Godot only in an absolute generated-project directory.');
  const options = { cwd: directory, env: { ...process.env, GODOT_SILENCE_ROOT_WARNING: '1',
      XDG_DATA_HOME: path.join(directory, '.host/data'), XDG_CONFIG_HOME: path.join(directory, '.host/config'), XDG_CACHE_HOME: path.join(directory, '.host/cache') },
    signal, timeoutMs, onOutput, onStop };
  if (phase === 'run' && targetKind === 'project' && mode === 'windowPreview' && !smoke) {
    options.outputWindow = projectWindowOutput;
  }
  // Never inherit a previous run's grant into tools, smoke or ordinary launches.
  delete options.env.VIENTO_GAME_PROGRESS_ENDPOINT; delete options.env.VIENTO_GAME_PROGRESS_TOKEN;
  if (grantedProgress) {
    const inventory = await validateGodotGameProgressInventory(directory, signal);
    if (!inventory) throw buildError('game_progress_runtime_unavailable', 'Rebuild the project with the progress runtime port before granting storage.');
    Object.assign(options.env, grantedProgress);
  }
  if (phase === 'script-check') {
    const progress = await validateGodotGameProgressInventory(directory, signal);
    const retry = await validateGodotSceneRetryInventory(directory, signal);
    const huds = await validateGodotHUD2DInventory(directory, signal);
    const cameras = await validateGodotCamera2DInventory(directory, signal);
    const assemblyScripts = await godotPhysicsPlanarIntentAssemblyScripts(directory, signal);
    const scripts = assemblyScripts || ['runtime.gd'];
    if (progress) scripts.push(...progress.scripts);
    if (!assemblyScripts) {
    let manifest;
    try { manifest = JSON.parse(await readBuildFile(path.join(directory, 'behaviors.json'), 128 * 1024, signal)); }
    catch (error) { if (error.code !== 'ENOENT') throw buildError('build_behavior_invalid', 'Invalid generated behavior inventory.'); }
    if (manifest) {
      if (manifest.format !== 'viento-godot-behaviors' || manifest.schemaVersion !== 1 || !Array.isArray(manifest.sources)
        || manifest.sources.length < 1 || manifest.sources.length > 8
        || new Set(manifest.sources.map(source => source.objectId)).size !== manifest.sources.length
        || manifest.sources.some(source => !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(source.objectId)
          || source.path !== `behaviors/${source.objectId}.gd`)) throw buildError('build_behavior_invalid', 'Invalid generated behavior inventory.');
      scripts.push('behavior-runtime.gd', ...manifest.sources.map(source => source.path));
      for (const script of scripts) await readBuildFile(await resolveContainedPath(directory, path.join(directory, script)), 65536, signal);
    }
    const hasAudio = await fs.access(path.join(directory, 'audio.json')).then(() => true, error => {
      if (error.code === 'ENOENT') return false; throw error;
    });
    const hasAnimation = await fs.access(path.join(directory, 'animation.json')).then(() => true, error => {
      if (error.code === 'ENOENT') return false; throw error;
    });
    if (hasAnimation) {
      await readBuildFile(await resolveContainedPath(directory, path.join(directory, 'animation-runtime.gd')), 65536, signal);
      scripts.push('animation-runtime.gd');
    }
    if (hasAudio) {
      await readBuildFile(await resolveContainedPath(directory, path.join(directory, 'audio-runtime.gd')), 65536, signal);
      scripts.push('audio-runtime.gd');
    }
    }
    if (cameras) scripts.push(...cameras.scripts);
    if (huds) scripts.push(...huds.scripts);
    if (retry) for (const name of retry.scripts) if (!scripts.includes(name)) scripts.push(name);
    const started = Date.now(); let stdout = '', stderr = '', result;
    for (const script of scripts) {
      const remaining = timeoutMs - (Date.now() - started), budget = 1024 * 1024 - Buffer.byteLength(stdout + stderr);
      if (remaining <= 0 || budget <= 0) return { status: remaining <= 0 ? 'timeout' : 'output-limit', exitCode: null, stdout, stderr, durationMs: Date.now() - started };
      result = await runBuildProcess(tool.executable, ['--path', directory, '--headless', '--script', `res://${script}`, '--check-only'],
        { ...options, timeoutMs: remaining, maxOutputBytes: budget });
      stdout += result.stdout; stderr += result.stderr;
      if (result.status !== 'succeeded' || /(?:^|\n)\s*(?:SCRIPT ERROR:|ERROR:)/.test(result.stdout + '\n' + result.stderr)) break;
    }
    return { ...result, stdout, stderr, durationMs: Date.now() - started };
  }
  if (physicsControlProgram !== undefined) return executeGodotPhysicsInputReplay({ directory, tool, signal, options, physicsControlProgram });
  if (controlProgram === undefined) return runBuildProcess(tool.executable, ['--path', directory, ...args], options);
  if (phase !== 'run' || mode !== 'headlessLogic' || !smoke) throw buildError('runtime_control_unsupported', 'Control replay requires a headless smoke run.');
  // Capture the validated request before any asynchronous inventory access.
  // Callers may reuse or edit their input while this owned execution is pending.
  let program;
  try { program = validateSceneControlProgram(controlProgram); }
  catch (error) { throw buildError(error.errorCode || 'runtime_control_invalid', 'Invalid bounded runtime control program.'); }
  if (await fs.access(path.join(directory, 'physics-project.json')).then(() => true, error => {
    if (error.code === 'ENOENT') return false; throw error;
  })) throw buildError('build_physics_control_replay_unsupported', 'Control replay is not yet composed with scene physics.');
  const stat = await fs.lstat(directory);
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw buildError('build_output_invalid', 'Control replay requires an owned generated directory.');
  if (await fs.access(path.join(directory, 'animation.json')).then(() => true, error => {
    if (error.code === 'ENOENT') return false; throw error;
  })) throw buildError('runtime_control_unsupported', 'Control replay is not yet composed with visual animation.');
  if (await fs.access(path.join(directory, 'audio.json')).then(() => true, error => {
    if (error.code === 'ENOENT') return false; throw error;
  })) throw buildError('runtime_control_unsupported', 'Control replay is not yet composed with scene audio.');
  const scene = JSON.parse(await readBuildFile(path.join(directory, 'scene.json'), 4 * 1024 * 1024, signal));
  if (scene.schemaVersion !== undefined && scene.schemaVersion !== 2 || await fs.access(path.join(directory, 'behaviors.json')).then(() => true, error => {
    if (error.code === 'ENOENT') return false; throw error;
  })) throw buildError('runtime_control_unsupported', 'Control replay currently supports scene plans 1 and 2.');
  if (!Array.isArray(scene.actors) || scene.actors.length * program.steps.length > 1024) throw buildError('runtime_control_limit', 'Runtime control actor-step budget exceeded.');
  if (program.schemaVersion === 2) {
    try {
      validateSceneControlPlan({ format: 'viento-build-plan', kind: 'scene2d', schemaVersion: scene.schemaVersion ?? 1,
        scene: { objectId: scene.objectId, sourcePath: 'scene.json' }, actors: scene.actors }, program);
    } catch (error) { throw buildError(error.errorCode || 'runtime_control_invalid', error.message); }
  }
  const files = [
    ['control-runtime.gd', await fs.readFile(new URL('./godot4/control-runtime.gd', import.meta.url))],
    ['control.tscn', await fs.readFile(new URL('./godot4/control.tscn', import.meta.url))],
    ['control-program.json', Buffer.from(JSON.stringify(program) + '\n')],
  ];
  const staged = [];
  try {
    for (const [file, bytes] of files) {
      const target = path.join(directory, file);
      await fs.writeFile(target, bytes, { flag: 'wx', mode: 0o600 }); staged.push(target);
    }
    return await runBuildProcess(tool.executable, ['--path', directory, '--headless', 'res://control.tscn', '--', '--viento-smoke'], options);
  } finally {
    for (const target of staged) await fs.rm(target, { force: true });
  }
}

async function cleanupProject(directory, { generatedFiles = [], resourceFiles = [] } = {}) {
  if (!absolute(directory)) throw buildError('build_output_invalid', 'Cleanup requires an absolute generated-project directory.');
  const stat = await fs.lstat(directory);
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw buildError('build_output_invalid', 'Cleanup requires a generated-project directory, not a link.');
  // rm removes a cache symlink itself, never the directory it points at.
  for (const name of ['.godot', '.host']) await fs.rm(path.join(directory, name), { recursive: true, force: true });
  // Import/UID sidecars belong to exact staged inputs. They are recreated in
  // each runtime copy and must not become unexplained, unowned build files.
  const sidecars = new Set([
    ...generatedFiles.filter(file => file.endsWith('.gd')).map(file => `${file}.uid`),
    ...resourceFiles.map(file => `${file}.import`),
  ]);
  for (const relative of sidecars) {
    const candidate = path.resolve(directory, relative);
    const file = await resolveContainedPath(directory, candidate, { allowMissing: true });
    await fs.rm(file, { force: true });
  }
}

export const GODOT4_EXECUTION_ADAPTER = Object.freeze({
  descriptor, contractVersion: 1, acceptsLegacyBuildRecords: true, buildPhases, runtimePhases,
  availability, identify: identifyGodot, generate, fingerprint, executePhase, preparePlaytest: prepareGodotPlaytest,
  diagnostics(result, plan) {
    const diagnose = hasGodotPhysics(plan) ? godotPhysicsDiagnostics : plan.kind === 'project' ? godotAssemblyDiagnostics
      : plan.animation ? godotAnimationDiagnostics : plan.audio ? godotAudioDiagnostics
        : plan.schemaVersion === 3 ? godotBehaviorDiagnostics : godotDiagnostics;
    // The parsers join the two pipes. Keep their lookahead on the same
    // pipe even when compaction moves a scene path to the start of stderr.
    const view = result.outputRetention
      ? { ...result, stdout: result.stdout + '\n'.repeat(projectWindowOutput.contextLines) } : result;
    return diagnose(view, plan);
  },
  createEventReader: (input, options) => {
    if (input.kind === 'project') {
      const protocolVersion = options?.protocolVersion ?? (input.scenes.some(scene => scene.animation?.document.playbackScope === 'instance') ? 11 : createProjectAnimationStateCatalog(input).scenes.length ? 10 : input.scenes.some(scene => scene.animation) ? 7 : 4);
      const runtimeReader = createProjectRuntimeEventReader(input, { protocolVersion, ...options,
      allowSceneRestart: options?.capabilities?.includes(SCENE_RESTART_CAPABILITY) === true,
      ...(options?.smoke === true ? { expectedTotalSeconds: 0.5 } : {}) });
      const observed = options?.smoke === true && hasGodotPhysics(input)
        && (options.capabilities === undefined || options.capabilities.includes('physics.observe2d'))
        ? createProjectPhysics2DTraceReader(input, { runtimeReader, onSnapshot: options.onPhysicsSnapshot }) : runtimeReader;
      const scheduled = options?.capabilities?.includes(GODOT_EXECUTION_CLOCK_CAPABILITY)
        ? createProjectExecutionClockReader({ runtimeReader: observed, onSnapshot: options.onExecutionClockSnapshot }) : observed;
      const framed = options?.capabilities?.includes(GODOT_EXECUTION_FRAMES_CAPABILITY)
        ? createProjectExecutionFramesReader({ runtimeReader: scheduled, onSnapshot: options.onExecutionFramesSnapshot }) : scheduled;
      const animated = options?.capabilities?.includes(GODOT_ANIMATION_REQUESTS_CAPABILITY)
        ? createProjectAnimationRequestsReader(input, { runtimeReader: framed, protocolVersion, onSnapshot: options.onAnimationRequestsSnapshot }) : framed;
      const audio = options?.capabilities?.includes(GODOT_AUDIO_REQUESTS_CAPABILITY)
        ? createProjectAudioRequestsReader(input, { runtimeReader: animated, protocolVersion, onSnapshot: options.onAudioRequestsSnapshot }) : animated;
      const positioned = protocolVersion >= 3 && options?.capabilities?.includes(GODOT_EXECUTION_FRAMES_CAPABILITY)
        ? createProjectEventPositionsReader({ runtimeReader: audio, onSnapshot: options.onEventPositionsSnapshot }) : audio;
      return options?.capabilities?.includes(PROJECT_PAUSE_CAPABILITY)
        ? createProjectPauseReader(input, { runtimeReader: positioned, onSnapshot: options.onPauseSnapshot }) : positioned;
    }
    const plan = input;
    const createBaseReader = plan.schemaVersion === 3 ? createBehaviorRuntimeEventReader : createRuntimeEventReader;
    return plan.audio ? createSceneAudioEventReader(plan, { ...options, createBaseReader }) : createBaseReader(plan, options);
  }, cleanupProject,
});
