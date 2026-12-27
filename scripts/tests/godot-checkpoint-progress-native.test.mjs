// The real game exercises granted storage separately. This test controls the
// visit ports so a replacement and a lost reply are deterministic.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { GODOT_CHECKPOINT_PROGRESS_SCRIPT } from '../../engine/godot-checkpoint-progress-script.mjs';

const godot = process.env.VIENTO_GODOT_BIN;
test('Godot checkpoint starter keeps ambiguous inputs and uncertain writes out of the next visit (simulated ports)', {
  skip: !godot && 'Set VIENTO_GODOT_BIN for the checkpoint starter', timeout: 30000,
}, async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'checkpoint-visit-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.writeFile(path.join(dir, 'project.godot'), 'config_version=5\n[application]\nconfig/name="Checkpoint visit"\n');
  await fs.writeFile(path.join(dir, 'checkpoint.gd'), GODOT_CHECKPOINT_PROGRESS_SCRIPT);
  await fs.writeFile(path.join(dir, 'test.gd'), harness);
  const { stdout, stderr } = await promisify(execFile)(godot, ['--headless', '--path', dir, '--script', 'res://test.gd', '--quit-after', '300'], {
    timeout: 20000, env: { ...process.env, GODOT_SILENCE_ROOT_WARNING: '1', XDG_DATA_HOME: path.join(dir, 'data'),
      XDG_CONFIG_HOME: path.join(dir, 'config'), XDG_CACHE_HOME: path.join(dir, 'cache') },
  });
  assert.doesNotMatch(stdout + stderr, /ERROR:|Parse Error|Compile Error|Assertion failed|leaked/i);
  const line = stdout.split('\n').find(item => item.startsWith('CHECKPOINT_TEST:'));
  assert.ok(line, stdout + stderr);
  const result = JSON.parse(line.slice('CHECKPOINT_TEST:'.length));
  assert.deepEqual(result.remapped, ['X', 'Z']);
  const key = 'course.bd20b5fc-31b4-4b19-93d4-3acbf514072b.';
  assert.deepEqual(result.overlay, { [key + 'checkpoint']: true, [key + 'revive']: true, [key + 'deaths']: 4, [key + 'slot']: 'continued' });
  for (const [status, expected] of Object.entries({ unknown: 'unknown', silent: 'unknown', rejected: 'rejected', saved: 'saved', refused: 'rejected' })) {
    assert.deepEqual(result.receipts[status].slice(0, 2), [expected, status === 'saved']);
  }
  assert.match(result.receipts.unknown[2], /unconfirmed/);
  assert.match(result.receipts.rejected[2], /rejected/);
  assert.match(result.replaced, /unconfirmed/);
});

const harness = String.raw`extends SceneTree
const Checkpoint = preload("res://checkpoint.gd")
const OWNER := "bd20b5fc-31b4-4b19-93d4-3acbf514072b"
const PREFIX := "course." + OWNER + "."

class Ports extends RefCounted:
	var state := {}
	var startup := {}
	var overlay := {}
	var answer := {}
	var outcome := "missing"
	var matched := true
	var allow_restart := true
	var dispatched := 0
	var request_id := 4
	func status(): return outcome
	func matches_profile(version, keys):
		return matched and version == 1 and keys == [PREFIX + "checkpoint", PREFIX + "deaths"]
	func read(key): return startup.get(key)
	func read_state(key): return state.get(key)
	func write_state(key, value):
		state[key] = value
		return true
	func save():
		dispatched += 1
		return request_id
	func receipt(id):
		assert(id == request_id)
		return answer.duplicate()
	func request_restart(values):
		if not allow_restart: return false
		overlay = values.duplicate()
		return true

func _initialize() -> void:
	test.call_deferred()

func action(name: String, key: int) -> void:
	if InputMap.has_action(name): InputMap.erase_action(name)
	InputMap.add_action(name)
	var event := InputEventKey.new()
	event.physical_keycode = key
	InputMap.action_add_event(name, event)

func visit(port, actor := "runner", attach := true):
	var player := CharacterBody2D.new()
	root.add_child(player)
	var script := Checkpoint.new()
	script.course_binding_id = OWNER
	script.set_meta("viento_project", port)
	script.set_meta("viento_project_restart", port)
	script.set_meta("viento_project_progress", port)
	script.set_meta("viento_character_motion", port)
	script.set_meta("viento_instance_id", "runner")
	script.set_meta("viento_binding_id", "this")
	player.add_child(script)
	if attach:
		var course := Node.new()
		course.set_meta("viento_binding_id", OWNER)
		course.set_meta("viento_instance_id", actor)
		player.add_child(course)
	await process_frame
	await process_frame
	return script

func test():
	var result := {}
	var p := Ports.new()
	p.outcome = "disabled"
	var script = await visit(p)
	assert(not script.is_processing() and script._notice == null)
	script.get_parent().free()

	p.outcome = "missing"
	action("save_checkpoint", KEY_X)
	script = await visit(p)
	assert(not script.is_processing())
	script.get_parent().free()
	action("continue_checkpoint", KEY_X)
	script = await visit(p)
	assert(not script.is_processing())
	script.get_parent().free()
	action("continue_checkpoint", KEY_Z)
	action("pause_game", KEY_X)
	script = await visit(p)
	assert(not script.is_processing())
	script.get_parent().free()
	InputMap.erase_action("pause_game")
	script = await visit(p, "other")
	assert(not script.is_processing())
	script.get_parent().free()
	script = await visit(p, "runner", false)
	assert(not script.is_processing())
	script.get_parent().free()
	p.matched = false
	script = await visit(p)
	assert(not script.is_processing())
	script.get_parent().free()
	assert(p.state.is_empty() and p.dispatched == 0)
	p.matched = true
	p.outcome = "ready"
	for invalid in [false, 1, 0.5, -1, 1000000000, INF, NAN, "1"]:
		p.startup = {PREFIX + "checkpoint": true, PREFIX + "deaths": invalid}
		if typeof(invalid) == TYPE_INT and invalid == 1:
			p.startup[PREFIX + "checkpoint"] = invalid
		script = await visit(p)
		assert(not script.is_processing() and p.dispatched == 0 and p.state.is_empty())
		script.get_parent().free()

	p.startup = {PREFIX + "checkpoint": true, PREFIX + "deaths": 4.0}
	script = await visit(p)
	assert(script.is_processing() and script._saved_falls == 4)
	result.remapped = [script._save_key, script._continue_key]
	p.allow_restart = false
	script._continue()
	assert(script.is_processing() and p.overlay.is_empty())
	p.allow_restart = true
	script._continue()
	assert(not script.is_processing() and p.state.is_empty())
	result.overlay = p.overlay
	script.get_parent().free()

	result.receipts = {}
	for status in ["unknown", "rejected", "silent", "saved", "refused"]:
		p = Ports.new()
		p.state[PREFIX + "checkpoint"] = true
		p.answer = {"status": "pending"}
		if status == "refused": p.request_id = 0
		script = await visit(p)
		script._save()
		assert(p.dispatched == 1)
		if status != "refused":
			assert(script._pending == 4 and p.state[PREFIX + "slot"] == "pending")
			script._observe_save()
			assert(script._pending == 4)
			p.answer = {} if status == "silent" else {"status": status}
			script._observe_save()
		result.receipts[status] = [p.state[PREFIX + "slot"], script.is_processing(), script._notice.text]
		script.get_parent().free()
		# On the next visit the original startup image cannot become live again.
		p.startup = {PREFIX + "checkpoint": true, PREFIX + "deaths": 9}
		p.outcome = "ready"
		p.state.erase(PREFIX + "checkpoint")
		script = await visit(p)
		assert(script._saved_falls == -1 and script.is_processing() == (status == "saved") and p.dispatched == 1)
		script.get_parent().free()

	p = Ports.new()
	p.state[PREFIX + "checkpoint"] = true
	p.answer = {"status": "pending"}
	script = await visit(p)
	script._save()
	script.get_parent().free()
	p.answer = {"status": "saved"}
	script = await visit(p)
	assert(not script.is_processing() and p.dispatched == 1)
	result.replaced = script._notice.text
	script.get_parent().free()
	print("CHECKPOINT_TEST:" + JSON.stringify(result))
	quit()
`;
