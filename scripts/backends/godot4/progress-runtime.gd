extends "res://__INNER_HOST__"

# The storage transport is separate from the session coordinator and its ledger.
class ProgressPort extends RefCounted:
	var bridge: WeakRef
	var owner: WeakRef
	var visit: int
	var declaration: Dictionary
	func _init(client: Node, instance: Node, index: int, binding: Dictionary) -> void:
		bridge = weakref(client)
		owner = weakref(instance)
		visit = index
		declaration = binding.duplicate(true)
	func status() -> String:
		var client = bridge.get_ref()
		return client.progress_status(self) if client != null else "unavailable"
	func matches_profile(content_version: int, keys: Array) -> bool:
		var client = bridge.get_ref()
		return client != null and client.progress_matches_profile(self, content_version, keys)
	func read(key: String) -> Variant:
		var client = bridge.get_ref()
		return client.progress_read(self, key) if client != null else null
	func save() -> int:
		var client = bridge.get_ref()
		return client.progress_save(self) if client != null else 0
	func receipt(request_id: int) -> Dictionary:
		var client = bridge.get_ref()
		return client.progress_receipt(self, request_id) if client != null else {}

var progress_client: Node
var progress_ports: Dictionary = {}

func _ready() -> void:
	progress_client = preload("res://progress-transport.gd").new()
	progress_client.name = "VientoProgressTransport"
	add_child(progress_client)
	set_process(false)
	set_physics_process(false)
	await progress_client.initialize()
	set_process(true)
	set_physics_process(true)
	super._ready()

func make_port(visit: int, binding: Dictionary, instance: Node) -> RefCounted:
	var original = super.make_port(visit, binding, instance)
	var port := ProgressPort.new(self, instance, visit, binding)
	progress_ports[port.get_instance_id()] = {"port": weakref(port), "behavior": weakref(instance), "visit": visit, "binding": binding.duplicate(true)}
	instance.set_meta("viento_project_progress", port)
	return original

# Visit registrations own binding copies. A save already dispatched belongs
# to the host and can settle after its author port has been revoked.
func leave_scene(reason: String, next_scene: String = "") -> void:
	progress_ports.clear()
	super.leave_scene(reason, next_scene)

func abort_project() -> void:
	progress_ports.clear()
	super.abort_project()

func progress_port_valid(port: ProgressPort) -> bool:
	if not is_instance_valid(port) or not progress_ports.has(port.get_instance_id()) or progress_ports[port.get_instance_id()]["port"].get_ref() != port:
		return false
	var record: Dictionary = progress_ports[port.get_instance_id()]
	var instance = record["behavior"].get_ref()
	if port.owner.get_ref() != instance or port.visit != record["visit"] or port.declaration != record["binding"]:
		return false
	# Progress I/O has its own live-visit gate. Gameplay state_access may be
	# suspended by pause while an already captured checkpoint still needs its ack.
	return instance != null and instance.is_inside_tree() and not instance.is_queued_for_deletion() \
		and accepting and not failed and not finished and not finish_requested and port.visit == visit_index \
		and current != null and current.is_ancestor_of(instance)

func progress_status(port: ProgressPort) -> String:
	return progress_client.storage_status if progress_port_valid(port) else "unavailable"

func progress_matches_profile(port: ProgressPort, content_version: int, keys: Array) -> bool:
	return progress_port_valid(port) and progress_client.matches_profile(content_version, keys)

func progress_read(port: ProgressPort, key: String) -> Variant:
	return progress_client.read_value(key) if progress_port_valid(port) else null

func progress_save(port: ProgressPort) -> int:
	if not progress_port_valid(port):
		return 0
	var binding: Dictionary = port.declaration
	return progress_client.save_checkpoint({"visitIndex": port.visit, "sceneId": current_scene, "bindingId": binding["bindingId"],
		"instanceId": binding["instanceId"], "objectId": binding["objectId"], "stateRevision": state_revision}, port.get_instance_id())

func progress_receipt(port: ProgressPort, request_id: int) -> Dictionary:
	return progress_client.get_receipt(request_id, port.get_instance_id()) if progress_port_valid(port) else {}
