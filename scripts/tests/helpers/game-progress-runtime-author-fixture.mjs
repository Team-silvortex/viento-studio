import fs from 'node:fs/promises';
import path from 'node:path';
import { GODOT_ACTION_PROJECT_PAUSE_SCRIPT } from '../../../engine/godot-project-pause-script.mjs';
import { projectSharedStateAuthor } from './project-shared-state-author-fixture.mjs';

// Test-only ordinary saved author fixture. This does not exercise graphical
// authoring, mutate historical proof, patch a generated runtime or inject saves.
export async function gameProgressRuntimeAuthor(destination) {
  if (!path.isAbsolute(destination) || !destination.startsWith('/tmp/')) throw new TypeError('Use an isolated absolute /tmp author destination.');
  try { await fs.lstat(destination); throw new Error('Use a new author destination.'); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const cleanups = [];
  const original = await projectSharedStateAuthor({ after(callback) { cleanups.push(callback); } });
  try {
    await fs.cp(original.author, destination, { recursive: true });
    const source = [
      'extends Node',
      '',
      'var project',
      'var progress',
      'var request_id := 0',
      'var gameplay_ticks := 0',
      '',
      'func reject(message: String) -> void:',
      '\tpush_error("PROGRESS_RUNTIME_FIXTURE_ERROR:" + message)',
      '\tget_tree().quit(1)',
      '',
      'func finish_cleanly() -> void:',
      '\tset_process(false)',
      '\t# Test-only completion uses the existing coordinator lifecycle, not tree.quit.',
      '\t# No physical quit input or gameplay interaction is claimed by this fixture.',
      '\tvar coordinator = get_tree().current_scene',
      '\tif coordinator == null or not coordinator.has_method("finish_project"):',
      '\t\treject("The existing project completion lifecycle is unavailable.")',
      '\t\treturn',
      '\tcoordinator.call_deferred("finish_project")',
      '',
      'func _ready() -> void:',
      '\tEngine.max_fps = 60',
      '\tproject = get_meta("viento_project")',
      '\tif not has_meta("viento_project_progress"):',
      '\t\treject("The generated dormant progress port is missing.")',
      '\t\treturn',
      '\tprogress = get_meta("viento_project_progress")',
      '\tvar phase: String = progress.status()',
      '\tvar previous = progress.read("best_score")',
      '\tprint("PROGRESS_RUNTIME_FIXTURE:" + JSON.stringify({"kind": "loaded", "status": phase, "value": previous}, "", true, true))',
      '\tif phase == "disabled":',
      '\t\tcall_deferred("finish_cleanly")',
      '\t\treturn',
      '\tif phase != "missing" and phase != "ready":',
      '\t\treject("Explicit progress was not readable: " + phase)',
      '\t\treturn',
      '\tif phase == "missing" and previous != null:',
      '\t\treject("Missing progress exposed a value.")',
      '\t\treturn',
      '\tif phase == "ready" and (typeof(previous) != TYPE_INT and typeof(previous) != TYPE_FLOAT):',
      '\t\treject("Ready progress did not contain the numeric selected key.")',
      '\t\treturn',
      '\tvar restored: int = 0 if previous == null else int(previous)',
      '\t# Explicit normal writes establish the new session ledger from revision0.',
      '\tif not project.write_state("best_score", restored):',
      '\t\treject("The explicit restored session write was rejected.")',
      '\t\treturn',
      '\tif not project.write_state("best_score", restored + 1):',
      '\t\treject("The ordinary increment was rejected.")',
      '\t\treturn',
      '\tif not project.write_state("session_only", 999):',
      '\t\treject("The unselected transient session write was rejected.")',
      '\t\treturn',
      '\t# Save the second checkpoint while the real project pause gate is closed.',
      '\tvar paused_save := restored == 1',
      '\tvar frozen_ticks := 0',
      '\tvar pause = get_meta("viento_project_pause")',
      '\tif paused_save:',
      '\t\t# Let normal author processing run before testing whether it freezes.',
      '\t\tawait get_tree().process_frame',
      '\t\tawait get_tree().process_frame',
      '\t\tfrozen_ticks = gameplay_ticks',
      '\t\tif frozen_ticks == 0 or not pause.request_pause(true) or not get_tree().paused or pause.status() != "paused":',
      '\t\t\treject("Could not pause an active visit.")',
      '\t\t\treturn',
      '\t\tif project.write_state("best_score", 444) or progress.status() != "ready" or progress.read("best_score") != previous:',
      '\t\t\treject("Paused gameplay must reject mutations while startup progress remains readable.")',
      '\t\t\treturn',
      '\trequest_id = progress.save()',
      '\tif request_id <= 0:',
      '\t\treject("The explicit save request was not accepted.")',
      '\t\treturn',
      '\tprint("PROGRESS_RUNTIME_FIXTURE:" + JSON.stringify({"kind": "requested", "requestId": request_id, "value": restored + 1, "paused": get_tree().paused}, "", true, true))',
      '\t# A signal observer can poll while normal _process callbacks are paused.',
      '\tvar deadline := Time.get_ticks_msec() + 15000',
      '\tvar frames := 0',
      '\tvar result: Dictionary',
      '\twhile true:',
      '\t\tawait get_tree().process_frame',
      '\t\tframes += 1',
      '\t\tif Time.get_ticks_msec() > deadline:',
      '\t\t\treject("The bounded save acknowledgement timed out.")',
      '\t\t\treturn',
      '\t\tif paused_save and (not get_tree().paused or pause.status() != "paused" or gameplay_ticks != frozen_ticks):',
      '\t\t\treject("Gameplay resumed during the paused checkpoint.")',
      '\t\t\treturn',
      '\t\tresult = progress.receipt(request_id)',
      '\t\tif result.get("status", "") != "pending" and (not paused_save or frames >= 3):',
      '\t\t\tbreak',
      '\tif paused_save:',
      '\t\tprint("PROGRESS_RUNTIME_FIXTURE:" + JSON.stringify({"kind": "paused-ack", "frames": frames, "before": frozen_ticks, "after": gameplay_ticks, "paused": get_tree().paused}))',
      '\tprint("PROGRESS_RUNTIME_FIXTURE:" + JSON.stringify({"kind": "receipt", "receipt": result}, "", true, true))',
      '\tif result.get("requestId", 0) != request_id or result.get("status", "") != "saved":',
      '\t\treject("The explicit save did not receive a matching saved receipt.")',
      '\t\treturn',
      '\tfinish_cleanly()',
      '',
      'func _process(_delta: float) -> void:',
      '\tgameplay_ticks += 1',
      '',
      'func _exit_tree() -> void:',
      '\tif request_id > 0:',
      '\t\tvar retired: bool = progress.status() == "unavailable" and progress.read("best_score") == null and progress.receipt(request_id).is_empty() and progress.save() == 0',
      '\t\tprint("PROGRESS_RUNTIME_FIXTURE:" + JSON.stringify({"kind": "retired", "revoked": retired}))',
      '',
    ].join('\n');
    await fs.writeFile(path.join(destination, 'documents/scripts/checkpoint.txt'), source);
    // This ordinary binding opts the assembly into project.pause without
    // changing generated code or adding any input to the observed visit.
    await fs.writeFile(path.join(destination, 'documents/scripts/second.txt'), GODOT_ACTION_PROJECT_PAUSE_SCRIPT);
    const secondPath = path.join(destination, 'documents/behaviors/second.json');
    const second = JSON.parse(await fs.readFile(secondPath));
    second.bindings[0].parameters.action_name = 'ui_accept';
    await fs.writeFile(secondPath, JSON.stringify(second, null, 2) + '\n');
    const workspace = JSON.parse(await fs.readFile(path.join(destination, 'workspace.json')));
    return { author: destination, assemblyId: original.assemblyId, sceneIds: original.sceneIds,
      entrySceneId: original.entrySceneId, scriptId: original.scriptId, firstBindingId: original.firstBindingId,
      source, profile: { format: 'viento-game-progress-profile', schemaVersion: 1,
        gameId: workspace.id, assemblyId: original.assemblyId, slotId: 'main', contentVersion: 1, keys: ['best_score'] } };
  } finally { for (const cleanup of cleanups.reverse()) await cleanup(); }
}
