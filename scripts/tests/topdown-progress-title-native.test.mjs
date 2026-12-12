import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { runBuildProcess } from '../lib/build-process.mjs';

const tool = process.env.VIENTO_GODOT_BIN;

// Exercise the sample's title policy separately from the host and X11 driver.
// Only the menu and the already-loaded port are doubles.
const probe = `extends SceneTree
var selected := true
var storage := "ready"
var values := {}
var menu := []

func status() -> String:
	return storage

func matches_profile(version: int, keys: Array) -> bool:
	return selected and version == 1 and keys == ["collected", "health"]

func read(key: String):
	return values.get(key)

func configure(_title: String, items: String, _mode: String) -> bool:
	menu = JSON.parse_string(items)
	return true

func show_menu(csv: String, collected, health) -> void:
	values = {"collected": collected, "health": health}
	var title = preload("res://start.gd").new()
	title.crystal_ids = csv
	title.set_meta("viento_project_progress", self)
	title.set_meta("viento_project_menu", self)
	menu = []
	title._ready()
	title.free()
	print("MENU:" + JSON.stringify([menu[0].id, menu[0].values]))

func _initialize() -> void:
	var ids = JSON.parse_string(FileAccess.get_file_as_string("res://ids.json"))
	var csv = ",".join(ids)
	storage = "missing"
	show_menu(csv, null, null)
	for bad in [csv + ",", ids[0] + "," + ids[0] + "," + ids[2], csv.left(-1), "one,two,three"]:
		show_menu(bad, null, null)
	storage = "ready"
	selected = false
	show_menu(csv, ids[0], 2)
	selected = true
	for hp in [0, 4, 1.5, "2", true, null, NAN, INF]:
		show_menu(csv, ids[0], hp)
	for bad in [null, 12, ids[0] + ",", "unknown", ids[0] + "," + ids[0]]:
		show_menu(csv, bad, 2)
	show_menu(csv, "", 3.0)
	show_menu(csv, ids[1], 2.0)
	show_menu(csv, csv, 1)
	quit()
`;

test('Crystal Courtyard validates crystal IDs before first save and accepts only playable checkpoints', {
  skip: !tool && 'Set VIENTO_GODOT_BIN for the native title check', timeout: 25000,
}, async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-title-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const sample = new URL('../../examples/topdown-collect/documents/', import.meta.url);
  const { bindings } = JSON.parse(await fs.readFile(new URL('behaviors/start.json', sample)));
  const csv = bindings[0].parameters.crystal_ids, ids = csv.split(',');
  await fs.copyFile(new URL('scripts/start.txt', sample), path.join(dir, 'start.gd'));
  await fs.writeFile(path.join(dir, 'project.godot'), 'config_version=5\n');
  await fs.writeFile(path.join(dir, 'probe.gd'), probe);
  await fs.writeFile(path.join(dir, 'ids.json'), JSON.stringify(ids));
  const result = await runBuildProcess(tool, ['--headless', '--path', dir, '--script', 'res://probe.gd'], {
    cwd: dir, env: { ...process.env, XDG_DATA_HOME: dir, XDG_CONFIG_HOME: dir, XDG_CACHE_HOME: dir }, signal: t.signal, timeoutMs: 15000,
  });
  assert.equal(result.status, 'succeeded', result.stdout + result.stderr);
  assert.doesNotMatch(result.stdout + result.stderr, /ERROR:/);
  const rows = result.stdout.split('\n').filter(line => line.startsWith('MENU:')).map(line => JSON.parse(line.slice(5)));
  const fresh = { score: 0, health: 3, door_open: false };
  const enabled = { ...fresh, collected: '', checkpoint_enabled: true };
  assert.deepEqual(rows.shift(), ['start', enabled]);
  assert.deepEqual(rows.splice(-3), [
    ['continue', enabled],
    ['continue', { ...enabled, health: 2, score: 1, collected: ids[1] }],
    ['continue', { ...enabled, health: 1, score: 3, door_open: true, collected: csv }],
  ]);
  assert.equal(rows.length, 18);
  for (const row of rows) assert.deepEqual(row, ['start', fresh]);
});
