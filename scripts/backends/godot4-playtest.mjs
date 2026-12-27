// Fixed session overlay. The caller has regenerated and verified the entire
// frozen project, including these templates. Nothing here edits the build,
// an author script, project settings or the finite replay implementation.
import fs from 'node:fs/promises';
import { buildError } from '../adapters/node-build-snapshot.mjs';
import { projectRuntimeUuid } from '../../engine/project-runtime-contracts.mjs';
import { PLAYTEST, PLAYTEST_LIMITS, PLAYTEST_COUNTERS } from '../../engine/project-playtest.mjs';

const invalid = () => { throw buildError('runtime_playtest_unsupported', 'Rebuild a Godot assembly with playtest support.'); };
const requestEmitter = kind => `extends RefCounted

const Emitter = preload("res://execution-frame-emitter.gd")

static func emit_accepted(request: Dictionary) -> void:
	Emitter.request("${kind}", "accepted", request)

static func emit_applied(request: Dictionary, command_sequence: int) -> void:
	Emitter.request("${kind}", "applied", request, command_sequence)

static func emit_discarded(request: Dictionary) -> void:
	Emitter.request("${kind}", "discarded", request)
`;

export async function prepareGodotPlaytest({ files, assemblyId, sessionId }) {
  if (!projectRuntimeUuid(assemblyId) || !projectRuntimeUuid(sessionId) || !(files instanceof Map)
    || files.has('playtest.json') || files.has('playtest-budget.gd')
    || !files.get('project.godot')?.includes('VientoExecutionClock="*res://execution-clock-host.gd"')
    || !['execution-clock-host.gd', 'execution-frame-emitter.gd', 'execution-budget.json',
      'execution-frames.json', 'audio-request-emitter.gd'].every(file => files.has(file))) invalid();
  const overlay = new Map();
  const patch = (file, before, after) => {
    const source = (overlay.get(file) ?? files.get(file))?.toString();
    if (!source || source.split(before).length !== 2) invalid();
    overlay.set(file, Buffer.from(source.replace(before, after)));
  };
  // Reserve every entry, including the initial one, in exactly one place.
  // Navigation, retry, restart and the menu only preflight the next visit.
  patch('project-runtime.gd', 'func enter_scene(scene_id: String) -> void:\n\tvisit_index += 1',
    'func enter_scene(scene_id: String) -> void:\n\tif not execution_budget.reserve({"sceneVisits": 1}):\n\t\tfailed = true\n\t\tget_tree().quit(1)\n\t\treturn\n\tvisit_index += 1');
  for (const file of ['project-runtime.gd', 'retry-project-runtime.gd', 'restart-project-runtime.gd', 'project-menu-runtime.gd']) {
    if (files.has(file)) patch(file, 'visit_index >= 64', 'not execution_budget.can_visit()');
  }
  // Tokens outlive the quota that admitted them. Live membership is still
  // checked by each bus, with visit and binding ownership unchanged.
  patch('project-events.gd', 'id > 1024:', 'id > 9007199254740991:');
  for (const file of ['project-animation-completions.gd', 'project-animation-target-completions.gd']) {
    if (!files.has(file)) continue;
    patch(file, 'id > 1024:', 'id > 9007199254740991:');
    patch(file, 'registration_count >= 1024:', 'not owner.execution_budget.reserve({"completionRegistrations": 1}):');
    patch(file, 'sequence >= 320 or reserved_deliveries + recipients.size() > 1024 or not recipients.is_empty() and queue.size() >= 64:',
      '(not recipients.is_empty() and queue.size() >= 64) or not owner.execution_budget.reserve({"completions": 1, "completionDeliveries": recipients.size()}):');
  }
  if (files.has('project-animation-target-runtime.gd')) {
    // Playback-command baselines belong to one visit. The prior visit has
    // drained before entry, so retain the global sequence, not its lane map.
    patch('project-animation-target-runtime.gd', '\tanimation_target_bindings.clear()',
      '\tanimation_control.target_sequences.clear()\n\tanimation_target_bindings.clear()');
  }
  if (files.has('project-animation-state-entry-runtime.gd')) {
    patch('project-animation-state-entry-runtime.gd', 'animation_state_entry_sequence >= 128:',
      'not execution_budget.reserve({"animationEntries": 1}):');
  }
  for (const kind of ['audio', 'animation']) {
    const file = kind + '-request-emitter.gd';
    if (files.has(file)) overlay.set(file, Buffer.from(requestEmitter(kind)));
  }
  overlay.set('playtest.json', Buffer.from(JSON.stringify({ assemblyId, sessionId, limits: PLAYTEST_LIMITS,
    counters: PLAYTEST_COUNTERS, refillTicks: PLAYTEST.refillTicks, heartbeatMs: PLAYTEST.heartbeatMs }) + '\n'));
  for (const [name, destination] of [['playtest-host', 'execution-clock-host'], ['playtest-emitter', 'execution-frame-emitter'],
    ['playtest-budget', 'playtest-budget']]) {
    overlay.set(destination + '.gd', await fs.readFile(new URL('./godot4/' + name + '.gd', import.meta.url)));
  }
  return overlay;
}
