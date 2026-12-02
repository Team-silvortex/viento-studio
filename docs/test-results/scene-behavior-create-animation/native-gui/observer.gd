extends "res://project-completion-runtime.gd"

# Test-only reader. It does not publish, select, play, pause, seek or step.
var animation_observer
class AnimationObserver extends Node:
	var project_ref: WeakRef
	var started_msec := 0
	var sampled_msec := -50
	var finished_msec := -1
	var done := false
	func _ready() -> void:
		started_msec = Time.get_ticks_msec()
	func _process(_delta: float) -> void:
		if done:
			return
		var project = project_ref.get_ref()
		if project == null:
			return
		var now := Time.get_ticks_msec()
		var sample: Dictionary = project.animation_observer_snapshot()
		if now - sampled_msec >= 20:
			sampled_msec = now
			print("FIRST_ANIMATION_SAMPLE:" + JSON.stringify(sample, "", true, true))
		if sample.get("clipId") == "fb354371-a271-46c8-8a65-5eab79c663e2" and sample.get("phase") == "finished" and sample.get("state", {}).get("last_event") == "hello":
			if finished_msec < 0:
				finished_msec = now
			if now - finished_msec >= 150:
				done = true
				sample["observedFinishedMilliseconds"] = now - finished_msec
				print("FIRST_ANIMATION_FINAL:" + JSON.stringify(sample, "", true, true))
				get_tree().root.propagate_notification(NOTIFICATION_WM_CLOSE_REQUEST)
				return
		if now - started_msec > 10000:
			done = true
			print("FIRST_ANIMATION_OBSERVER_ERROR:No event-driven selected clip completion within ten seconds.")
			get_tree().quit(1)

func _ready() -> void:
	super._ready()
	animation_observer = AnimationObserver.new()
	animation_observer.project_ref = weakref(self)
	add_child(animation_observer)

func animation_observer_snapshot() -> Dictionary:
	var sample: Dictionary = {"sceneId": current_scene, "visitIndex": visit_index, "state": shared_state.duplicate(true), "stateRevision": state_revision,
		"failed": failed, "finished": finished, "elapsedSeconds": elapsed_seconds, "clipId": null, "phase": "unavailable", "positionSeconds": -1.0, "documentSeconds": -1.0, "visualClass": "", "visualX": -1.0, "visualY": -1.0}
	var scene = current
	if is_instance_valid(scene):
		sample["clipId"] = scene.get("project_animation_clip")
		sample["phase"] = scene.get("project_animation_phase")
		sample["positionSeconds"] = scene.get("project_animation_position")
		sample["documentSeconds"] = scene.get("animation_time")
		var visuals: Variant = scene.get("animation_visuals")
		if visuals is Dictionary:
			var visual = visuals.get("9f28daca-dede-4cd6-8833-f0d871386f2c")
			if is_instance_valid(visual) and visual is Node2D:
				sample["visualClass"] = visual.get_class()
				sample["visualX"] = visual.position.x
				sample["visualY"] = visual.position.y
	return sample
