extends "res://project-menu-runtime.gd"

# Independent read-only observation. No gameplay callback, port, clock or
# controller method is invoked; optional animation/audio fields are not assumed.
@export var sample_directory: String = "user://topdown-flow-observations"
var monitor

class Monitor extends Node:
	var owner_ref: WeakRef
	var keys: Dictionary = {}
	var mouse_buttons: Dictionary = {}
	var sampled_msec := -50
	var capture_key := ""
	var capture_pending := false
	var captures := 0
	func _ready() -> void:
		process_mode = Node.PROCESS_MODE_ALWAYS
	func _input(event: InputEvent) -> void:
		if event is InputEventKey:
			keys[str(event.physical_keycode)] = event.pressed
		elif event is InputEventMouseButton:
			mouse_buttons[str(event.button_index)] = event.pressed
	func _process(_delta: float) -> void:
		var project = owner_ref.get_ref()
		if project == null or not is_instance_valid(project.get("current")):
			return
		var now_msec := Time.get_ticks_msec()
		if now_msec - sampled_msec >= 50:
			sampled_msec = now_msec
			print("TOPDOWN_FLOW_SAMPLE:" + JSON.stringify(project._snapshot(), "", true, true))
		var next_key: String = str(project.get("visit_index")) + ":" + str(project.get("state_revision")) + ":" + project.get("pause_phase")
		if next_key != capture_key and not capture_pending:
			capture_key = next_key
			capture_pending = true
			_capture()
	func _capture() -> void:
		await RenderingServer.frame_post_draw
		var project = owner_ref.get_ref()
		if project != null and is_instance_valid(project.get("current")):
			captures += 1
			var target: String = project.sample_directory.path_join("frame-%03d" % captures)
			assert(get_viewport().get_texture().get_image().save_png(target + ".png") == OK)
			var file := FileAccess.open(target + ".json", FileAccess.WRITE)
			assert(file != null)
			file.store_string(JSON.stringify(project._snapshot(), "", true, true) + "\n")
			file.close()
		capture_pending = false

func _ready() -> void:
	super._ready()
	assert(DirAccess.make_dir_recursive_absolute(sample_directory) == OK)
	monitor = Monitor.new()
	monitor.owner_ref = weakref(self)
	monitor.process_mode = Node.PROCESS_MODE_ALWAYS
	add_child(monitor)

func _hud_labels(node: Node, result: Array) -> void:
	if node is Label:
		result.append({"text": node.text, "visible": node.is_visible_in_tree()})
	for child in node.get_children():
		_hud_labels(child, result)

func _snapshot() -> Dictionary:
	var actor_rows: Dictionary = {}
	var hud_texts: Array = []
	var scene = get("current")
	if is_instance_valid(scene):
		var declared = scene.get("actors")
		if declared is Array:
			for declaration in declared:
				var node = declaration.get("node")
				if not is_instance_valid(node) or not node is Node2D:
					continue
				var identity: String = declaration.get("instanceId", "")
				actor_rows[identity] = {"objectId": declaration.get("objectId", ""), "position": [node.position.x, node.position.y], "visible": node.visible}
				var visual = node.get_node_or_null("VientoVisual")
				if visual is Node2D:
					var artwork = visual.get_child(0) if visual.get_child_count() > 0 else null
					actor_rows[identity]["visual"] = {"id": str(visual.get_instance_id()), "degrees": visual.rotation_degrees,
						"visible": visual.is_visible_in_tree(), "drawable": (artwork is Sprite2D or artwork is Polygon2D) and artwork.is_visible_in_tree()}
				if node is CollisionObject2D:
					actor_rows[identity]["collisionLayer"] = node.collision_layer
		for child in scene.get_children():
			if child is CanvasLayer:
				_hud_labels(child, hud_texts)
	var menu = get("menu_input")
	var buttons: Array = []
	_menu_buttons(menu.get("overlay"), buttons)
	return {"sceneId": get("current_scene"), "visit": get("visit_index"), "state": get("shared_state").duplicate(true),
		"stateRevision": get("state_revision"), "actors": actor_rows, "hudTexts": hud_texts, "pausePhase": get("pause_phase"),
		"elapsedSeconds": get("elapsed_seconds"), "totalSeconds": get("total_seconds"), "sceneIdentity": scene.get_instance_id(),
		"focused": get_window().has_focus(), "keys": monitor.keys.duplicate(), "mouseButtons": monitor.mouse_buttons.duplicate(),
		"menuButtons": buttons, "menuArmed": menu.get("armed"), "viewportSize": [get_viewport().get_visible_rect().size.x, get_viewport().get_visible_rect().size.y],
		"windowSize": [get_window().size.x, get_window().size.y], "frame": Engine.get_process_frames()}

func _menu_buttons(node: Node, result: Array) -> void:
	if node is Button and node.has_meta("viento_menu_item_id"):
		var rectangle: Rect2 = node.get_global_rect()
		result.append({"id": node.get_meta("viento_menu_item_id"), "mode": node.get_meta("viento_menu_mode"), "text": node.text, "visible": node.is_visible_in_tree(), "disabled": node.disabled, "focused": node.has_focus(), "rect": [rectangle.position.x, rectangle.position.y, rectangle.size.x, rectangle.size.y]})
	for child in node.get_children():
		_menu_buttons(child, result)
