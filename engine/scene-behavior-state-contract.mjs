// Match the complete parameter contract returned by trusted script discovery.
// A String named state_values_json on its own is not a starter declaration.
import { captureScriptParameterContract } from './script-parameter-interface.mjs';
import { GODOT_ACTION_SCENE_RESTART_SCRIPT } from './godot-scene-restart-script.mjs';
import { GODOT_ACTION_SCENE_RETRY_SCRIPT } from './godot-scene-retry-script.mjs';
import { discoverGodotSceneRestartParameterContract } from './godot-scene-restart-parameters.mjs';
import { discoverGodotSceneRetryParameterContract } from './godot-scene-retry-parameters.mjs';

const kinds = new Map([
  [JSON.stringify(discoverGodotSceneRestartParameterContract(GODOT_ACTION_SCENE_RESTART_SCRIPT)), 'restart'],
  [JSON.stringify(discoverGodotSceneRetryParameterContract(GODOT_ACTION_SCENE_RETRY_SCRIPT)), 'retry'],
]);

export function behaviorStateValuesKind(declaration) {
  try { return kinds.get(JSON.stringify(captureScriptParameterContract(declaration))) || null; }
  catch { return null; }
}
