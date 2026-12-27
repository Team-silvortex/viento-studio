// Optional hosted saves. Only the existing course knows how to respawn.
export const GODOT_CHECKPOINT_PROGRESS_SCRIPT = `extends Node

# Add beside the platformer course on the same character. Storage is optional.
# Configure both project actions and supply the exact profile at hosted launch.
@export var course_binding_id: String = ""

const SAVE := "save_checkpoint"
const CONTINUE := "continue_checkpoint"
var _progress
var _project
var _prefix: String
var _notice: Label
var _save_key: String
var _continue_key: String
var _armed := false
var _pending := 0
var _saved_falls := -1
var _active := false

func _ready() -> void:
	set_process(false)
	set_process_unhandled_input(false)
	if not has_meta("viento_project_progress"):
		return
	# Wait for sibling bindings to enter the same visit, in either order.
	_begin.call_deferred()

func _begin() -> void:
	if not is_inside_tree() or is_queued_for_deletion():
		return
	_progress = get_meta("viento_project_progress")
	if _progress.status() == "disabled":
		return
	_draw_notice()
	if not has_meta("viento_project") or not has_meta("viento_project_restart") or not _has_course():
		_stop("Check the course binding on this character")
		return
	_project = get_meta("viento_project")
	_prefix = "course." + course_binding_id + "."
	if not _progress.has_method("matches_profile") or not _progress.matches_profile(1, [_prefix + "checkpoint", _prefix + "deaths"]):
		_stop("Saving off - check the hosted progress profile")
		return
	_save_key = _action_key(SAVE)
	_continue_key = _action_key(CONTINUE)
	if _save_key.is_empty() or _continue_key.is_empty():
		_stop("Saving off - assign separate keys for save and continue")
		return
	var used = _project.read_state(_prefix + "slot")
	if typeof(used) == TYPE_STRING and used == "rejected":
		_stop("Previous save rejected - check the slot before reopening")
		return
	if used != null and (typeof(used) != TYPE_STRING or used not in ["continued", "saved"]):
		_stop("Previous save unconfirmed - check the slot before reopening")
		return
	if _progress.status() == "ready" and used == null:
		var flag = _progress.read(_prefix + "checkpoint")
		var falls := _fall_count(_progress.read(_prefix + "deaths"))
		if typeof(flag) != TYPE_BOOL or not flag or falls < 0:
			_stop("Invalid checkpoint - inspect the slot before playing")
			return
		_saved_falls = falls
	_active = _at_checkpoint()
	_prompt()
	set_process(true)
	set_process_unhandled_input(true)

func _has_course() -> bool:
	if not get_parent() is CharacterBody2D or not has_meta("viento_character_motion") or course_binding_id.is_empty():
		return false
	for sibling in get_parent().get_children():
		if sibling != self and sibling.has_meta("viento_binding_id") and sibling.get_meta("viento_binding_id") == course_binding_id:
			return sibling.get_meta("viento_instance_id") == get_meta("viento_instance_id")
	return false

func _action_key(action: String) -> String:
	if not InputMap.has_action(action):
		return ""
	var label := ""
	for event in InputMap.action_get_events(action):
		if not event is InputEventKey or event.physical_keycode == 0:
			return ""
		for other in InputMap.get_actions():
			if other != action and not String(other).begins_with("ui_") and InputMap.action_has_event(other, event):
				return ""
		if label.is_empty():
			label = OS.get_keycode_string(event.physical_keycode)
	return label

func _fall_count(value) -> int:
	# The course writes deaths only after the first fall.
	if value == null:
		return 0
	if typeof(value) not in [TYPE_INT, TYPE_FLOAT] or not is_finite(value) or value < 0 or value >= 1000000000 or int(value) != value:
		return -1
	return int(value)

func _at_checkpoint() -> bool:
	var flag = _project.read_state(_prefix + "checkpoint")
	return typeof(flag) == TYPE_BOOL and flag

func _process(_delta: float) -> void:
	if _pending != 0:
		_observe_save()
		return
	_armed = get_window().has_focus() and not Input.is_action_pressed(SAVE) and not Input.is_action_pressed(CONTINUE)
	var active := _at_checkpoint()
	if _active != active:
		_active = active
		_prompt()

func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT:
		_armed = false

func _unhandled_input(event: InputEvent) -> void:
	if not _armed or _pending != 0 or get_tree().paused or not get_window().has_focus() or event.is_echo() or not event is InputEventKey:
		return
	if event.alt_pressed or event.ctrl_pressed or event.meta_pressed or event.shift_pressed:
		return
	var saving := event.is_action_pressed(SAVE)
	if not saving and not event.is_action_pressed(CONTINUE):
		return
	_armed = false
	get_viewport().set_input_as_handled()
	_active = _at_checkpoint()
	if _project.read_state(_prefix + "complete") == true:
		return
	if saving and _active:
		_save()
	elif not saving and _saved_falls >= 0 and not _active:
		_continue()
	else:
		_prompt()

func _save() -> void:
	if _fall_count(_project.read_state(_prefix + "deaths")) < 0:
		_stop("Invalid fall count - checkpoint not saved")
		return
	# A replacement visit cannot consume an old startup snapshot or replay
	# an in-flight request. This session marker is outside the selected keys.
	if not _project.write_state(_prefix + "slot", "pending"):
		_stop("Checkpoint unavailable")
		return
	_saved_falls = -1
	_pending = _progress.save()
	if _pending <= 0:
		_project.write_state(_prefix + "slot", "rejected")
		_stop("Not saved - reopen to check the slot")
		return
	_notice.text = "Saving...   Wait before leaving"

func _observe_save() -> void:
	var receipt: Dictionary = _progress.receipt(_pending)
	if receipt.get("status") == "pending":
		return
	_pending = 0
	if receipt.get("status") == "saved":
		if not _project.write_state(_prefix + "slot", "saved"):
			_stop("Saved - reopen to check the slot")
			return
		_notice.text = "Saved   |   %s   Save again" % _save_key
	elif receipt.get("status") == "rejected":
		_project.write_state(_prefix + "slot", "rejected")
		_stop("Not saved - slot changed, reopen the game" if receipt.get("errorCode") == "game_progress_conflict" else "Save rejected - check the slot")
	else:
		_project.write_state(_prefix + "slot", "unknown")
		_stop("Save unconfirmed - check the slot before retrying")

func _continue() -> void:
	var overlay := {}
	overlay[_prefix + "checkpoint"] = true
	overlay[_prefix + "deaths"] = _saved_falls
	overlay[_prefix + "revive"] = true
	overlay[_prefix + "slot"] = "continued"
	if get_meta("viento_project_restart").request_restart(overlay):
		_stop("Returning to the checkpoint...")
	else:
		_notice.text = "Continue unavailable - check pending transitions"

func _prompt() -> void:
	if _active:
		_notice.text = "%s   Save checkpoint" % _save_key
	elif _saved_falls >= 0:
		_notice.text = "%s   Continue from checkpoint   |   Falls   %d" % [_continue_key, _saved_falls]
	else:
		_notice.text = "Reach the checkpoint to save"

func _stop(message: String) -> void:
	set_process(false)
	set_process_unhandled_input(false)
	_notice.text = message

func _draw_notice() -> void:
	var hud := CanvasLayer.new()
	hud.layer = 100
	add_child(hud)
	_notice = Label.new()
	_notice.name = "CheckpointSlot"
	_notice.position = Vector2(16, 82)
	_notice.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var box := StyleBoxFlat.new()
	box.bg_color = Color("#102739")
	box.set_content_margin_all(6)
	box.set_corner_radius_all(5)
	_notice.add_theme_stylebox_override("normal", box)
	_notice.add_theme_color_override("font_color", Color("#a0efda"))
	hud.add_child(_notice)
`;
