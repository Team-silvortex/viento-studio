// Run the unmodified starter on actual Godot character nodes. The test port
// supplies a session dictionary and routes one event to every subscriber.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { GODOT_CHARACTER_HEALTH_SCRIPT } from '../../engine/godot-character-health-script.mjs';

const godot = process.env.VIENTO_GODOT_BIN;
test('Godot health starter isolates damage, stops at zero and honors retry state (simulated visit ports)', {
  skip: !godot && 'Set VIENTO_GODOT_BIN for character health', timeout: 30000,
}, async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-health-native-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.writeFile(path.join(dir, 'project.godot'), 'config_version=5\n[application]\nconfig/name="Health lifecycle test"\n');
  await fs.writeFile(path.join(dir, 'health.gd'), GODOT_CHARACTER_HEALTH_SCRIPT);
  await fs.writeFile(path.join(dir, 'test.gd'), harness);
  const { stdout, stderr } = await promisify(execFile)(godot, ['--headless', '--path', dir, '--script', 'res://test.gd'], {
    timeout: 20000, env: { ...process.env, GODOT_SILENCE_ROOT_WARNING: '1',
      XDG_DATA_HOME: path.join(dir, 'data'), XDG_CONFIG_HOME: path.join(dir, 'config'), XDG_CACHE_HOME: path.join(dir, 'cache') },
  });
  assert.doesNotMatch(stdout + stderr, /ERROR:|Parse Error|Compile Error|Assertion failed|leaked/i);
  const line = stdout.split('\n').find(item => item.startsWith('HEALTH_TEST:'));
  assert.ok(line, stdout + stderr);
  const run = JSON.parse(line.slice('HEALTH_TEST:'.length));
  assert.deepEqual(run.ignored, { hero: 3, guard: 3 });
  assert.deepEqual(run.denied, [false, true]);
  assert.deepEqual(run.fractional, [false, true]);
  assert.equal(run.refusedValue, 1.5);
  assert.deepEqual(run.first, { hero: 1, guard: 3 });
  assert.deepEqual(run.reentry, run.first);
  assert.deepEqual(run.empty, { hero: 0, guard: 2 });
  assert.deepEqual(run.zeroReentry, run.empty);
  assert.deepEqual(run.afterRetry, { hero: 1, guard: 2 });
  assert.deepEqual(run.writes, [['hero', 3], ['guard', 3], ['hero', 1], ['hero', 0], ['guard', 2], ['hero', 1]]);
  assert.deepEqual(run.events, ['health.hurt:A', 'health.hurt:A', 'health.depleted:A', 'health.hurt:B', 'health.hurt:A']);
  assert.deepEqual(run.released, [1, 3, 4, 5, 2]);
  assert.equal(run.subscribers, 0);
});

const harness = String.raw`extends SceneTree
const Health = preload("res://health.gd")

class Port extends RefCounted:
	var state := {}
	var writes := []
	var events := []
	var subscriptions := {}
	var released := []
	var next := 0
	var denied := false
	func read_state(key): return state.get(key)
	func write_state(key, value):
		if denied:
			return false
		state[key] = value
		writes.append([key, value])
		return true
	func subscribe_event(kind, callback):
		if kind != "hazard.entered":
			return 0
		next += 1
		subscriptions[next] = callback
		return next
	func unsubscribe_event(id):
		released.append(id)
		return subscriptions.erase(id)
	func publish_event(kind, target):
		events.append(kind + ":" + target)
		return true
	func deliver(target):
		var accepted := []
		for callback in subscriptions.values():
			accepted.append(callback.call(target))
		return accepted

var port := Port.new()

func _initialize():
	call_deferred("run")

func enter(actor: String, key: String, loss: int) -> CharacterBody2D:
	var body := CharacterBody2D.new()
	var health := Health.new()
	health.health_key = key
	health.damage = loss
	health.set_meta("viento_instance_id", actor)
	health.set_meta("viento_project", port)
	body.add_child(health)
	root.add_child(body)
	return body

func run():
	var result := {}
	var hero := enter("A", "hero", 2)
	var guard := enter("B", "guard", 1)
	port.deliver("unknown")
	port.deliver(42)
	result.ignored = port.state.duplicate()
	port.denied = true
	result.denied = port.deliver("A")
	port.denied = false
	port.state.hero = 1.5
	result.fractional = port.deliver("A")
	result.refusedValue = port.state.hero
	port.state.hero = 3.0
	port.deliver("A")
	result.first = port.state.duplicate()
	hero.free()
	hero = enter("A", "hero", 2)
	result.reentry = port.state.duplicate()
	port.deliver("A") # Overkill drops the remaining point to zero.
	port.deliver("A")
	port.deliver("B")
	result.empty = port.state.duplicate()
	hero.free()
	hero = enter("A", "hero", 2)
	port.deliver("A")
	result.zeroReentry = port.state.duplicate()
	hero.free()
	port.state.hero = 3 # An explicit retry resets the selected state key.
	hero = enter("A", "hero", 2)
	port.deliver("A")
	result.afterRetry = port.state.duplicate()
	hero.free()
	guard.free()
	result.events = port.events
	result.writes = port.writes
	result.released = port.released
	result.subscribers = port.subscriptions.size()
	print("HEALTH_TEST:" + JSON.stringify(result))
	quit()
`;
