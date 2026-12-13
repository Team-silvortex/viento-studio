// The production starter and CharacterBody2D run in Godot. Visit ports and
// positions are scripted here to test lifecycle decisions independently of the solver.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { GODOT_PLATFORMER_COURSE_SCRIPT } from '../../engine/godot-platformer-course-script.mjs';

const godot = process.env.VIENTO_GODOT_BIN;
test('Godot course starter isolates bindings, consumes each revive once and resets after completion (simulated visit ports)', {
  skip: !godot && 'Set VIENTO_GODOT_BIN for the platformer course starter', timeout: 30000,
}, async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-course-native-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.writeFile(path.join(dir, 'project.godot'), 'config_version=5\n[application]\nconfig/name="Course lifecycle test"\n');
  await fs.writeFile(path.join(dir, 'course.gd'), GODOT_PLATFORMER_COURSE_SCRIPT);
  await fs.writeFile(path.join(dir, 'test.gd'), harness);
  const { stdout, stderr } = await promisify(execFile)(godot, ['--headless', '--path', dir, '--script', 'res://test.gd'], {
    timeout: 20000, env: { ...process.env, GODOT_SILENCE_ROOT_WARNING: '1',
      XDG_DATA_HOME: path.join(dir, 'data'), XDG_CONFIG_HOME: path.join(dir, 'config'), XDG_CACHE_HOME: path.join(dir, 'cache') },
  });
  assert.doesNotMatch(stdout + stderr, /ERROR:|Parse Error|Compile Error|Assertion failed|leaked/i);
  const line = stdout.split('\n').find(item => item.startsWith('COURSE_TEST:'));
  assert.ok(line, stdout + stderr);
  const run = JSON.parse(line.slice('COURSE_TEST:'.length));
  assert.deepEqual(run.beforeActivation, [0, 50]);
  assert.deepEqual(run.afterActivation, [127.5, 37.25]);
  assert.deepEqual(run.revisit, [0, 50]);
  assert.deepEqual(run.completed, { 'course.a.checkpoint': true, 'course.a.complete': true,
    'course.a.deaths': 2, 'course.b.checkpoint': true });
  assert.deepEqual(run.reset, { 'course.b.checkpoint': true });
  assert.deepEqual(run.events, ['course.death:actor-a', 'course.checkpoint:actor-b', 'course.respawn:actor-a',
    'course.checkpoint:actor-a', 'course.death:actor-a', 'course.respawn:actor-a', 'course.complete:actor-a',
    'course.checkpoint:actor-a', 'course.complete:actor-a']);
  assert.equal(run.pauses, 2);
});

const harness = String.raw`extends SceneTree
const Course = preload("res://course.gd")

class Ports extends RefCounted:
	var state := {}
	var events := []
	var pauses := 0
	func read_state(key): return state.get(key)
	func erase_state(key): return state.erase(key)
	func write_state(key, value):
		state[key] = value
		return true
	func request_restart(overlay):
		state.merge(overlay, true)
		return true
	func request_pause(_value):
		pauses += 1
		return true
	func publish_event(kind, who):
		events.append(kind + ":" + who)
		return true

var ports := Ports.new()
var body: CharacterBody2D
var course

func _initialize():
	call_deferred("run")

func visit(binding: String) -> Array:
	if body:
		body.free()
	body = CharacterBody2D.new()
	body.position = Vector2(0, 50)
	course = Course.new()
	for key in ["viento_project", "viento_project_restart", "viento_project_pause", "viento_character_motion"]:
		course.set_meta(key, ports)
	course.set_meta("viento_binding_id", binding)
	course.set_meta("viento_instance_id", "actor-" + binding)
	course.checkpoint_x = 100
	course.finish_x = 200
	course.checkpoint_y = 50
	course.finish_y = 50
	course.zone_width = 0.5
	course.zone_height = 2
	course.spawn_x = 127.5
	course.spawn_y = 37.25
	course.fall_y = 90
	body.add_child(course)
	root.add_child(body)
	return [body.position.x, body.position.y]

func step(x: float, y: float):
	body.position = Vector2(x, y)
	if course.is_physics_processing():
		course._physics_process(1.0 / 60)
	if course.is_processing():
		course._process(1.0 / 60)

func run():
	var result := {}
	visit("a")
	step(0, 90)
	step(0, 91)
	visit("b") # A different binding must leave the pending revive alone.
	step(150, 50)
	result.beforeActivation = visit("a")
	step(150, 50) # Both endpoints miss the half-unit checkpoint.
	step(0, 50)
	step(150, 50)
	step(150, 95)
	result.afterActivation = visit("a")
	result.revisit = visit("a")
	step(240, 50)
	step(200, 50)
	result.completed = ports.state.duplicate()
	visit("a")
	result.reset = ports.state.duplicate()
	step(240, 50) # Checkpoint then finish within the same step.
	result.events = ports.events
	result.pauses = ports.pauses
	body.free()
	print("COURSE_TEST:" + JSON.stringify(result))
	quit()
`;
