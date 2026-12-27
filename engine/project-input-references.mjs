import { GODOT_ACTION_PROJECT_PAUSE_SCRIPT } from './godot-project-pause-script.mjs';
import { GODOT_ACTION_SCENE_RESTART_SCRIPT } from './godot-scene-restart-script.mjs';
import { GODOT_ACTION_SCENE_RETRY_SCRIPT } from './godot-scene-retry-script.mjs';
import { GODOT_ACTION_SCENE_SWITCH_SCRIPT } from './godot-scene-navigation-scripts.mjs';
// Input inspections and author-plan suggestions. User scripts remain arbitrary executable
// source: never infer their behavior from parameter names or rewrite them.
import { GODOT_PLANAR_INTENT_SCRIPT } from './godot-planar-intent-script.mjs';
import { GODOT_CHARACTER_INTENT_SCRIPT } from './godot-character-intent-script.mjs';
import { GODOT_CHARACTER_DROP_THROUGH_SCRIPT } from './godot-character-drop-through-script.mjs';
import { hasGodotCheckpointProgressParameterDeclaration } from './godot-checkpoint-progress-parameters.mjs';
import { CHECKPOINT_INPUT_ACTIONS } from './checkpoint-input.mjs';

const starterActions = new Map([
  [GODOT_ACTION_PROJECT_PAUSE_SCRIPT, Object.freeze({ action_name: 'pause' })],
  [GODOT_ACTION_SCENE_RESTART_SCRIPT, Object.freeze({ action_name: 'ui_accept' })],
  [GODOT_ACTION_SCENE_RETRY_SCRIPT, Object.freeze({ action_name: 'ui_accept' })],
  [GODOT_ACTION_SCENE_SWITCH_SCRIPT, Object.freeze({ action_name: 'ui_accept' })],
  [GODOT_CHARACTER_INTENT_SCRIPT, Object.freeze({ left_action: 'ui_left', right_action: 'ui_right', jump_action: 'ui_accept' })],
  [GODOT_CHARACTER_DROP_THROUGH_SCRIPT, Object.freeze({ drop_action: 'ui_down' })],
  [GODOT_PLANAR_INTENT_SCRIPT, Object.freeze({ left_action: 'ui_left', right_action: 'ui_right', up_action: 'ui_up', down_action: 'ui_down' })],
]);

// Only complete, known sources supply action semantics. A custom binding
// stays outside the analysis even if it has a familiar-looking parameter.
export function* projectInputReferences(scenes, unexamined = () => {}) {
  for (const scene of scenes) {
    const behaviors = scene.behaviors;
    if (!behaviors) continue;
    if (behaviors.backendId !== 'org.viento.godot4' || behaviors.language !== 'gdscript') {
      unexamined(behaviors.bindings?.length ?? 0);
      continue;
    }
    const sources = new Map(behaviors.sources.map(source => [source.objectId, source.content]));
    for (const [index, binding] of behaviors.bindings.entries()) {
      const script = sources.get(binding.implementation.sourceObjectId);
      const defaults = starterActions.get(script);
      const exclusive = hasGodotCheckpointProgressParameterDeclaration(script);
      if (!defaults && !exclusive) { unexamined(1); continue; }
      const origin = { manifest: behaviors.manifest, sceneId: scene.scene.objectId,
        bindingId: binding.bindingId, instanceId: binding.instanceId };
      if (exclusive) {
        for (const name of CHECKPOINT_INPUT_ACTIONS) {
          yield { ...origin, value: name, parameter: name, exclusive, propertyPath: `/bindings/${index}/implementation/sourceObjectId` };
        }
        continue;
      }
      for (const [name, fallback] of Object.entries(defaults)) {
        const value = Object.hasOwn(binding.parameters, name) ? binding.parameters[name] : fallback;
        // The project map cannot change built-in or future ui_* actions.
        if (typeof value === 'string' && value.startsWith('ui_')) continue;
        yield { ...origin, value, parameter: name, exclusive, propertyPath: `/bindings/${index}/parameters/${name}` };
      }
    }
  }
}

// Cap the census by the two maps (64 actions each) and both fixed checkpoint
// actions. No scene's source code, paths, instance data or parameter values
// are sent back to the caller.
export function collectInputUsage(scenes, previous, next) {
  const relevant = new Set([...(previous?.actions ?? []).map(row => row.name), ...(next?.actions ?? []).map(row => row.name), ...CHECKPOINT_INPUT_ACTIONS]);
  const uses = new Map();
  let unexaminedBindings = 0, checkpointBindings = 0;
  for (const ref of projectInputReferences(scenes, n => { unexaminedBindings += n; })) {
    if (ref.exclusive && ref.value === CHECKPOINT_INPUT_ACTIONS[0]) checkpointBindings++;
    if (relevant.has(ref.value)) uses.set(ref.value, (uses.get(ref.value) ?? 0) + 1);
  }
  return { unexaminedBindings, checkpointBindings, references: [...uses] };
}
