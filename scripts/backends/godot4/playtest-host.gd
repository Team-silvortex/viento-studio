extends Node

# Session-only observer for sustained play. Consume the existing synchronous
# notifications at their commit points. Keep outstanding work, never an
# ever-growing transcript or a reference to an author behavior.
const Emitter = preload("res://execution-frame-emitter.gd")
var _project: WeakRef
var _budget
var _policy: Dictionary
var _counts: Dictionary = {}
var _index := 0
var _start: int
var _last: int
var _entered := false
var _ended := false
var _problem = null
var _last_event = null
var _last_state = null
var _messages := {"event": [], "completion": []}
var _pending := {"audio": [], "animation": []}
var _command := {"audio": 0, "animation": 0}
var _peaks := {"event": 0, "completion": 0, "audio": 0, "animation": 0, "targets": 0}
var _anchors := {"eventDelivery": null, "completionDelivery": null, "audio": null,
	"animation": null, "completion": null, "entry": null}

func _enter_tree() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	# Keep an uncapped preview from rendering at full load on a display
	# without vertical synchronization. Physics and the time scale are unchanged.
	if Engine.max_fps == 0:
		Engine.max_fps = 60
	_policy = JSON.parse_string(FileAccess.get_file_as_string("res://playtest.json"))
	for key in _policy["counters"]:
		_counts[key] = 0
	get_tree().root.child_entered_tree.connect(_attach)

func _attach(node: Node) -> void:
	if node.name != "VientoProject" or _project != null:
		return
	_project = weakref(node)
	_budget = preload("res://playtest-budget.gd").new(_policy)
	node.execution_budget = _budget
	Emitter.sink = weakref(self)
	node.tree_exiting.connect(_finalize)

func _fault(code: String, binding = null) -> void:
	if _problem == null:
		_problem = {"code": code, "bindingId": binding}
		get_tree().quit(1)

func _publish(kind: String, sequence: int, data: Dictionary) -> void:
	var queue: Array = _messages[kind]
	if sequence != _budget.totals["eventPublishes" if kind == "event" else "completions"] or (not data["recipients"].is_empty() and queue.size() >= 64):
		_fault("runtime_playtest_fifo")
		return
	if not data["recipients"].is_empty():
		# Only the current FIFO needs recipients. No payloads or callbacks.
		queue.push_back({"sequence": sequence, "recipients": data["recipients"], "offset": 0,
			"visit": data["visitIndex"], "sceneId": data["sceneId"]})
		_peaks[kind] = maxi(_peaks[kind], queue.size())

func _deliver(kind: String, sequence: int, data: Dictionary) -> void:
	var queue: Array = _messages[kind]
	if queue.is_empty() or queue[0]["sequence"] != sequence:
		_fault("runtime_playtest_fifo")
		return
	var head: Dictionary = queue[0]
	var recipient: Dictionary = head["recipients"][head["offset"]]
	if recipient["subscriptionId"] != data["subscriptionId"] or data["status"] not in ["handled", "skipped"] or head["visit"] != data["visitIndex"] or head["sceneId"] != data["sceneId"]:
		_fault("runtime_playtest_fifo")
		return
	var counter: String = data["status"]
	if kind == "completion":
		counter = "completionHandled" if counter == "handled" else "completionSkipped"
	_counts[counter] += 1
	_anchors[kind + "Delivery"] = {"visit": head["visit"], "sceneId": head["sceneId"], "sequence": sequence,
		"subscriptionId": data["subscriptionId"], "bindingId": recipient["bindingId"], "status": data["status"]}
	head["offset"] += 1
	if head["offset"] == head["recipients"].size():
		queue.pop_front()

func observe_request(kind: String, stage: String, request: Dictionary, command: int) -> void:
	var queue: Array = _pending[kind]
	var request_id: int = request["requestId"]
	if stage == "accepted":
		if request_id != _budget.totals[kind + "Requests"] or queue.size() >= 64:
			_fault("runtime_playtest_fifo")
			return
		var ticket := {"requestId": request_id, "visit": request["visitIndex"], "sceneId": request["sceneId"],
			"bindingId": request["binding"]["bindingId"]}
		if kind == "audio":
			ticket["trackId"] = request["trackId"]
		else:
			ticket["target"] = request.get("target", {"kind": "scene"}).duplicate()
		queue.push_back(ticket)
		_peaks[kind] = maxi(_peaks[kind], queue.size())
		return
	if queue.is_empty() or queue[0]["requestId"] != request_id:
		_fault("runtime_playtest_fifo")
		return
	if stage == "applied":
		if command != _command[kind] or command != _counts[kind + "Applied"] + 1:
			_fault("runtime_playtest_fifo")
			return
		_counts[kind + "Applied"] += 1
		_anchors[kind] = queue[0]
		_anchors[kind]["sequence"] = command
	else:
		_counts[kind + "Discarded"] += 1
	queue.pop_front()

func _apply(kind: String, data: Dictionary) -> void:
	var queue: Array = _pending[kind]
	if queue.is_empty() or _command[kind] + 1 != data["commandSequence"]:
		_fault("runtime_playtest_fifo")
		return
	var ticket: Dictionary = queue[0]
	if ticket["bindingId"] != data["bindingId"] or ticket["visit"] != data["visitIndex"] or ticket["sceneId"] != data["sceneId"]:
		_fault("runtime_playtest_fifo")
		return
	if kind == "audio" and ticket["trackId"] != data["trackId"] or kind == "animation" and ticket["target"] != data.get("target", {"kind": "scene"}):
		_fault("runtime_playtest_fifo")
		return
	_command[kind] = data["commandSequence"]
	if kind == "animation" and data.has("target"):
		var size: int = _project.get_ref().animation_control.target_sequences.size()
		_peaks.targets = maxi(_peaks.targets, size)

func _entry(data: Dictionary) -> void:
	var trigger = data.get("trigger")
	if trigger != null and trigger["kind"] in ["event", "completed"]:
		var event: bool = trigger["kind"] == "event"
		var queue: Array = _messages.event if event else _messages.completion
		if queue.is_empty() or queue[0]["sequence"] != trigger["eventSequence" if event else "completionSequence"]:
			_fault("runtime_playtest_trigger")
			return
		var recipient: Dictionary = queue[0]["recipients"][queue[0]["offset"]]
		if recipient["subscriptionId"] != trigger["subscriptionId"] or recipient["bindingId"] != data["bindingId"]:
			_fault("runtime_playtest_trigger")
			return
	_anchors.entry = {"visit": data["visitIndex"], "sceneId": data["sceneId"], "sequence": data["sequence"],
		"bindingId": data["bindingId"], "commandSequence": data["commandSequence"], "trigger": trigger}

func _origin(data: Dictionary, sequence: int, label: String) -> Dictionary:
	return {"visit": data["visitIndex"], "sceneId": data["sceneId"],
		"bindingId": data["bindingId"], "sequence": sequence, "label": label}

func observe(data: Dictionary) -> void:
	_counts["frames"] += 1
	match data["event"]:
		"ready":
			if _index > 0 or data["assemblyId"] != _policy["assemblyId"]:
				_fault("runtime_playtest_lifecycle")
				return
			_start = Time.get_ticks_msec()
			_sample("ready")
		"scene-enter":
			if _entered or data["visitIndex"] != _budget.totals["sceneVisits"]:
				_fault("runtime_playtest_lifecycle")
			var owner = _project.get_ref()
			if owner.has_method("animation_target") and not owner.animation_control.target_sequences.is_empty():
				_fault("runtime_playtest_target_retention")
			_entered = true
		"scene-exit":
			if not _entered or not _idle():
				_fault("runtime_playtest_pending")
			_entered = false
		"state":
			if data["revision"] != _counts["stateRevision"] + 1:
				_fault("runtime_playtest_revision")
			_counts["stateRevision"] = data["revision"]
			_last_state = _origin(data, data["revision"], data["key"])
		"event-publish":
			_publish("event", data["sequence"], data)
			_last_event = _origin(data, data["sequence"], data["name"])
		"event-delivery":
			_deliver("event", data["sequence"], data)
		"animation-completed":
			_publish("completion", data["completionSequence"], data)
			_anchors.completion = {"visit": data["visitIndex"], "sceneId": data["sceneId"], "sequence": data["completionSequence"],
				"commandSequence": data["commandSequence"], "target": data.get("target", {"kind": "scene"}),
				"targetCommandSequence": data.get("targetCommandSequence")}
		"animation-completion-delivery":
			_deliver("completion", data["completionSequence"], data)
		"audio-command":
			_apply("audio", data)
		"animation-command":
			_apply("animation", data)
		"animation-state-entered":
			_entry(data)
		"scene-event":
			var frame: Dictionary = data["frame"]
			if frame.get("event") == "diagnostic":
				_fault(frame.get("code", "runtime_playtest_diagnostic"), frame.get("bindingId"))
		"finished":
			if _entered or not _idle() or data["stateRevision"] != _counts["stateRevision"] or data["eventSequence"] != _budget.totals["eventPublishes"]:
				_fault("runtime_playtest_pending")
			_ended = true

func _idle() -> bool:
	return _messages.event.is_empty() and _messages.completion.is_empty() and _pending.audio.is_empty() and _pending.animation.is_empty()

func _process(_delta: float) -> void:
	if _index > 0 and not _ended and _problem == null and Time.get_ticks_msec() - _last >= _policy["heartbeatMs"]:
		_sample("sample")

func _sample(kind: String) -> void:
	var project = _project.get_ref()
	_last = Time.get_ticks_msec()
	_index += 1
	var sample := {"protocol": 1, "sessionId": _policy["sessionId"], "assemblyId": _policy["assemblyId"],
		"kind": kind, "index": _index, "wallMs": _last - _start, "gameMs": floori(project.total_seconds * 1000.0),
		"tick": Engine.get_physics_frames(), "paused": get_tree().paused,
		"sceneId": project.current_scene if project.visit_index > 0 else null,
		"totals": _budget.totals, "counts": _counts, "lastEvent": _last_event, "lastState": _last_state,
		"problem": _problem, "rejected": _budget.rejected, "peaks": _peaks, "anchors": _anchors}
	print("VIENTO_PLAYTEST:" + JSON.stringify(sample))

func _finalize() -> void:
	if _index == 0:
		return
	var project = _project.get_ref()
	var ok: bool = project != null and _ended and project.finished and not project.failed and _problem == null and _budget.rejected.is_empty()
	_sample("finished" if ok else "aborted")
