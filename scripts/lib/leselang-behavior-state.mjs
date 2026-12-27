import { contentRevision } from './content-revision.mjs';
import { leselangObject, leselangText, leselangError, LESELANG_LIMITS } from '../../engine/leselang-control.mjs';
import { GODOT_ACTION_SCENE_RETRY_SCRIPT } from '../../engine/godot-scene-retry-script.mjs';
import { GODOT_ACTION_SCENE_RESTART_SCRIPT } from '../../engine/godot-scene-restart-script.mjs';
import { hasGodotSceneRetryParameterDeclaration } from '../../engine/godot-scene-retry-parameters.mjs';
import { hasGodotSceneRestartParameterDeclaration } from '../../engine/godot-scene-restart-parameters.mjs';
import { inspectBehaviorStateValues, setBehaviorStateValue, removeBehaviorStateValue,
  replaceBehaviorStateValues } from '../../engine/scene-behavior-state-values.mjs';

// Resolve the same four spellings admitted by advisory parameter discovery.
// The immutable World already owns the file revision. Do not read a path
// offered by a program, or use the first-creation gate on a saved binding.
const revisions = new Set([GODOT_ACTION_SCENE_RETRY_SCRIPT, GODOT_ACTION_SCENE_RESTART_SCRIPT]
  .flatMap(body => [body, body.replaceAll('\n', '\r\n')])
  .flatMap(body => [body, '\uFEFF' + body])
  .filter(body => hasGodotSceneRetryParameterDeclaration(body) || hasGodotSceneRestartParameterDeclaration(body))
  .map(contentRevision));

export function createLeselangStateHandlers(view) {
  const edit = operation => args => {
    const { documentRefs } = leselangObject(view, args.source_object_id);
    if (documentRefs.length !== 1 || !revisions.has(documentRefs[0].sourceRevision)) {
      throw leselangError('leselang_state_source_invalid', 'Choose a saved official retry or restart script.', 422);
    }
    leselangText(args.parameters, LESELANG_LIMITS.scalarBytes, { nonempty: true });
    const result = operation(args);
    try { return leselangText(result, LESELANG_LIMITS.scalarBytes); }
    catch { throw leselangError('leselang_scalar_limit', 'The complete state parameter result exceeds the 4096-byte operation budget.', 413); }
  };
  return {
    'studio.behavior.state_values.read': edit(({ parameters }) => inspectBehaviorStateValues(parameters).valuesJson),
    'studio.behavior.state_values.set': edit(({ parameters, key, value_type, value }) =>
      setBehaviorStateValue(parameters, key, value_type, value).content),
    'studio.behavior.state_values.remove': edit(({ parameters, key }) => removeBehaviorStateValue(parameters, key).content),
    'studio.behavior.state_values.replace': edit(({ parameters, values_json }) =>
      replaceBehaviorStateValues(parameters, values_json).content),
  };
}
