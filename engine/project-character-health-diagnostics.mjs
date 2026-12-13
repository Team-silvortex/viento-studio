// Health uses project state and events. Separate sensor, feedback and
// navigation bindings may be added independently at any point in authoring.
import { GODOT_CHARACTER_HEALTH_SCRIPT, GODOT_CHARACTER_HEALTH_DEFAULTS as defaults } from './godot-character-health-script.mjs';
import { projectSharedStateKey } from './project-shared-state.mjs';
import { inspectProjectStarterBindings } from './project-starter-bindings.mjs';
import { GODOT_ACTION_SCENE_RETRY_SCRIPT } from './godot-scene-retry-script.mjs';
import { GODOT_ACTION_SCENE_RESTART_SCRIPT } from './godot-scene-restart-script.mjs';
import { GODOT_PROJECT_MENU_SCRIPT } from './godot-project-menu-script.mjs';
import { DEFAULT_PROJECT_SCENE_RETRY_STATE_VALUES, parseProjectSceneRetryStateValues } from './project-scene-retry-diagnostics.mjs';
import { DEFAULT_PROJECT_SCENE_RESTART_STATE_VALUES } from './project-scene-restart-diagnostics.mjs';
import { parseProjectMenuItems, PROJECT_MENU_DEFAULT_ITEMS } from './project-menu.mjs';

function inspectParameters(parameters, stateKeys, report) {
  for (const key of Object.keys(parameters)) {
    if (!Object.hasOwn(defaults, key)) report(key, 'parameter', 'Use only exported character health parameters.', 'unknown');
  }
  const effective = { ...defaults, ...parameters };
  for (const key of ['max_health', 'damage']) {
    const value = effective[key];
    if (!Number.isInteger(value) || value < 1 || value > 1000000) {
      report(key, 'parameter', 'Use a whole number from 1 through 1000000.', 'number');
    }
  }
  const stateKey = effective.health_key;
  if (!projectSharedStateKey(stateKey)) {
    report('health_key', 'key', 'Use a valid project state key.', 'invalid');
  } else if (stateKeys.has(stateKey)) {
    report('health_key', 'key', 'Choose a separate health key for each character in this scene.', 'duplicate');
  } else stateKeys.set(stateKey, effective.max_health);

  // Subscribers filter by player ID, so different players may reuse names.
  // Within a binding, blame an explicit override when it aliases a default.
  const events = new Map();
  for (const key of ['damage_event', 'hurt_event', 'depleted_event']) {
    const value = effective[key];
    if (!projectSharedStateKey(value)) {
      report(key, 'event', 'Use a valid project event name.', 'invalid');
    } else if (events.has(value)) {
      const other = events.get(value);
      const changed = value === defaults[key] ? other : key;
      report(changed, 'event', 'Use different names for incoming damage, hurt and depletion.', 'duplicate');
    } else events.set(value, key);
  }
}

// Match only values the transition actually writes. Other state survives a
// retry. Syntax and membership errors belong to the starter's own diagnostics.
function inspectReset({ starter, parameters, report }, sceneId, members, limits) {
  const menu = starter === GODOT_PROJECT_MENU_SCRIPT;
  function check(target, values) {
    const keys = limits.get(target);
    if (!keys || !values) return;
    for (const [key, value] of Object.entries(values)) {
      if (!keys.has(key) || Number.isInteger(value) && value >= 0 && value <= keys.get(key)) continue;
      report(menu ? 'items_json' : 'state_values_json', 'reset',
        `Set ${key} to a whole number from 0 through ${keys.get(key)} when retrying or restarting.`, 'range');
      return;
    }
  }
  try {
    if (menu) {
      const { items_json = PROJECT_MENU_DEFAULT_ITEMS, display_mode = 'scene' } = parameters;
      const items = parseProjectMenuItems(items_json, { currentSceneId: sceneId, sceneIds: [...members], displayMode: display_mode });
      for (const item of items) {
        if (item.command === 'retry') check(item.targetSceneId, item.values);
        if (item.command === 'restart') check(sceneId, item.values);
      }
    } else {
      const restart = starter === GODOT_ACTION_SCENE_RESTART_SCRIPT;
      const target = restart ? sceneId : parameters.target_scene_id;
      if (!limits.has(target) || !restart && target === sceneId) return;
      const { state_values_json = restart ? DEFAULT_PROJECT_SCENE_RESTART_STATE_VALUES : DEFAULT_PROJECT_SCENE_RETRY_STATE_VALUES } = parameters;
      check(target, parseProjectSceneRetryStateValues(state_values_json));
    }
  } catch (error) {
    if (!['build_scene_retry_values_invalid', 'build_project_menu_configuration_invalid'].includes(error?.errorCode)) throw error;
  }
}

export function inspectProjectCharacterHealthReferences(scenes, documents = [], { project = true } = {}) {
  const limits = new Map();
  const domain = { code: 'build_character_health_', label: 'character health' };
  const issues = inspectProjectStarterBindings(scenes, documents, {
    ...domain, starter: GODOT_CHARACTER_HEALTH_SCRIPT,
  }, (matches, sceneId) => {
    const stateKeys = new Map();
    limits.set(sceneId, stateKeys);
    for (const { character, duplicate, parameters, report } of matches) {
      if (!project) {
        report('', 'requires_project', 'Run character health in a project assembly.', 'project');
        continue;
      }
      if (!character) report('', 'player', 'Bind character health to a character body.', 'body');
      if (duplicate) report('', 'player', 'Bind only one health controller to each character.', 'duplicate');
      inspectParameters(parameters, stateKeys, report);
    }
  });
  // A retry can appear before its destination in the assembly.
  if (issues.length || !limits.size || !project) return issues;
  return inspectProjectStarterBindings(scenes, documents, {
    ...domain, starters: [GODOT_ACTION_SCENE_RETRY_SCRIPT, GODOT_ACTION_SCENE_RESTART_SCRIPT, GODOT_PROJECT_MENU_SCRIPT],
  }, (matches, sceneId, members) => {
    for (const match of matches) inspectReset(match, sceneId, members, limits);
  });
}
