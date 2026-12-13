// An ordinary, editable behavior. Only the project's existing visit ports own
// state, navigation and pause. The engine still owns every movement step.
export const GODOT_PLATFORMER_COURSE_DEFAULTS = Object.freeze({
  checkpoint_x: 292, checkpoint_y: 420, spawn_x: 300, spawn_y: 398, fall_y: 580,
  finish_x: 760, finish_y: 292, zone_width: 88, zone_height: 136, target_scene_id: '',
});

const declarations = Object.entries(GODOT_PLATFORMER_COURSE_DEFAULTS).map(([name, value]) =>
  `@export var ${name}: ${typeof value === 'number' ? 'float' : 'String'} = ${JSON.stringify(value)}`).join('\n');

export const GODOT_PLATFORMER_COURSE_SCRIPT = `extends Node

# Bind to one gravity character. All positions use scene coordinates.
# A blank target ends here. Otherwise select a different assembly member.
${declarations}

var _player: CharacterBody2D
var _project
var _restart
var _pause
var _prefix: String
var _identity: String
var _last: Vector2
var _active := false
var _deaths := 0
var _flag: ColorRect
var _status: Label
var _hud: CanvasLayer

func _ready() -> void:
	set_physics_process(false)
	set_process(false)
	if not has_meta("viento_project"):
		return
	if not get_parent() is CharacterBody2D or not has_meta("viento_character_motion") or not has_meta("viento_project_restart") or not has_meta("viento_project_pause"):
		_fail("Bind this behavior to a gravity character in a project with restart and pause.")
		return
	_player = get_parent()
	_project = get_meta("viento_project")
	_restart = get_meta("viento_project_restart")
	_pause = get_meta("viento_project_pause")
	_identity = String(get_meta("viento_instance_id"))
	_prefix = "course." + String(get_meta("viento_binding_id")) + "."
	if not _valid_settings():
		_fail("Use separate checkpoint and finish areas above the fall line, with a safe spawn.")
		return
	var revive: bool = _project.read_state(_prefix + "revive") == true
	if _project.read_state(_prefix + "complete") == true:
		for key in ["complete", "checkpoint", "deaths"]:
			_project.erase_state(_prefix + key)
	_active = _project.read_state(_prefix + "checkpoint") == true
	var count = _project.read_state(_prefix + "deaths")
	if count is float or count is int:
		_deaths = int(count)
	if revive:
		if not _project.erase_state(_prefix + "revive"):
			_fail("The pending respawn could not be consumed.")
			return
		if _active:
			_player.position = Vector2(spawn_x, spawn_y)
		if not _announce("respawn"):
			return
	_last = _player.position
	_draw_course()
	# The project physics clock moves the body first. Never integrate it here.
	process_physics_priority = 10
	set_physics_process(true)

func _valid_settings() -> bool:
	for value in [checkpoint_x, checkpoint_y, spawn_x, spawn_y, fall_y, finish_x, finish_y, zone_width, zone_height]:
		if not is_finite(value) or absf(value) > 1000000:
			return false
	if zone_width <= 0 or zone_height <= 0 or maxf(_player.position.y, spawn_y) >= fall_y:
		return false
	if maxf(checkpoint_y, finish_y) + zone_height * 0.5 >= fall_y:
		return false
	return absf(checkpoint_x - finish_x) > zone_width or absf(checkpoint_y - finish_y) > zone_height

# Sweep the player center so a narrow zone cannot be skipped in a fast step.
# A miss sorts after both endpoints of the segment.
func _entry(center: Vector2) -> float:
	var half_size := Vector2(zone_width, zone_height) * 0.5
	var delta := _player.position - _last
	var start := _last - center
	var near := 0.0
	var far := 1.0
	for axis in [0, 1]:
		if delta[axis] == 0.0:
			if absf(start[axis]) > half_size[axis]:
				return 2.0
			continue
		var a: float = (-half_size[axis] - start[axis]) / delta[axis]
		var b: float = (half_size[axis] - start[axis]) / delta[axis]
		near = maxf(near, minf(a, b))
		far = minf(far, maxf(a, b))
	return near if near <= far else 2.0

func _physics_process(_delta: float) -> void:
	var finish := _entry(Vector2(finish_x, finish_y))
	if not _active and _entry(Vector2(checkpoint_x, checkpoint_y)) < finish:
		if not _project.write_state(_prefix + "checkpoint", true):
			_fail("The checkpoint could not be activated.")
			return
		if not _announce("checkpoint"):
			return
		_active = true
		_show_progress()
	_last = _player.position
	if finish <= 1.0:
		_complete()
	elif _last.y >= fall_y:
		set_physics_process(false)
		# A fresh visit resets velocity, contacts, platform phase and jump edges.
		var overlay := {}
		overlay[_prefix + "revive"] = true
		overlay[_prefix + "deaths"] = _deaths + 1
		if not _restart.request_restart(overlay):
			_fail("Restart was refused. Check pending transitions and the visit limit.")
			return
		_announce("death")

func _complete() -> void:
	set_physics_process(false)
	if not target_scene_id.is_empty() and not _project.request_scene(target_scene_id):
		_fail("The destination scene did not accept the transition.")
		return
	if not _project.write_state(_prefix + "complete", true):
		_fail("The result could not be recorded.")
		return
	if not _announce("complete"):
		return
	if target_scene_id.is_empty():
		# Let completion subscribers and audio drain before the host pauses.
		set_process(true)

func _process(_delta: float) -> void:
	if not _pause.request_pause(true):
		return
	set_process(false)
	_hud.layer = 140
	var shade := ColorRect.new()
	shade.color = Color("#102036")
	_hud.add_child(shade)
	shade.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var title := Label.new()
	title.text = "Level complete\\nFalls   %d\\nEsc   Exit" % _deaths
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	title.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	title.add_theme_font_size_override("font_size", 28)
	title.add_theme_color_override("font_color", Color("#9cedcb"))
	_hud.add_child(title)
	title.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)

func _announce(kind: String) -> bool:
	if _project.publish_event("course." + kind, _identity):
		return true
	_fail("The project refused the course event.")
	return false

func _marker(center: Vector2, caption: String, tint: Color) -> ColorRect:
	var panel := ColorRect.new()
	panel.top_level = true
	panel.size = Vector2(zone_width, zone_height)
	panel.position = center - panel.size * 0.5
	panel.color = tint
	panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	panel.z_index = -1
	add_child(panel)
	var label := Label.new()
	label.text = caption
	label.position = Vector2(0, -26)
	label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	panel.add_child(label)
	return panel

func _draw_course() -> void:
	_flag = _marker(Vector2(checkpoint_x, checkpoint_y), "Checkpoint", Color.TRANSPARENT)
	_marker(Vector2(finish_x, finish_y), "Finish", Color("#b294ee55"))
	_hud = CanvasLayer.new()
	add_child(_hud)
	_status = Label.new()
	_status.position = Vector2(16, 44)
	_hud.add_child(_status)
	_show_progress()

func _show_progress() -> void:
	_flag.color = Color("#82ecc055") if _active else Color("#ffd26944")
	_status.text = "Checkpoint   %s      Falls   %d" % ["Active" if _active else "Start", _deaths]

func _fail(message: String) -> void:
	set_process(false)
	set_physics_process(false)
	push_error("Platformer course: " + message)
`;
