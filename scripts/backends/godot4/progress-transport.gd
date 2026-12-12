extends Node

# Only this run-scoped transport knows the local endpoint. No file path or
# storage implementation crosses the author port or session-state protocol.
var storage_status := "disabled"
var snapshot: Dictionary = {}
var profile_keys: Array = []
var endpoint := ""
var token := ""
var revision: Variant = null
var request_sequence := 0
var request_receipts: Dictionary = {}
var pending := false
var poisoned := false
var requests: Array[HTTPRequest] = []

func _init() -> void:
	# Only transport I/O continues during pause; author gameplay stays pausable.
	process_mode = Node.PROCESS_MODE_ALWAYS

func initialize() -> void:
	if "--viento-smoke" in OS.get_cmdline_user_args():
		return
	endpoint = OS.get_environment("VIENTO_GAME_PROGRESS_ENDPOINT")
	token = OS.get_environment("VIENTO_GAME_PROGRESS_TOKEN")
	if endpoint.is_empty() and token.is_empty():
		return
	storage_status = "unavailable"
	var endpoint_pattern := RegEx.new()
	endpoint_pattern.compile("^http://127\\.0\\.0\\.1:[0-9]{1,5}/progress$")
	var token_pattern := RegEx.new()
	token_pattern.compile("^[a-f0-9]{64}$")
	if endpoint_pattern.search(endpoint) == null or token_pattern.search(token) == null:
		return
	var reply: Dictionary = await exchange({"protocol": 1, "operation": "load"})
	if reply.get("protocol") != 1 or reply.get("ok") != true or typeof(reply.get("snapshot")) != TYPE_DICTIONARY:
		return
	var candidate: Dictionary = reply["snapshot"]
	var identity = candidate.get("identity")
	var manifest = JSON.parse_string(FileAccess.get_file_as_string("res://progress-runtime.json"))
	if typeof(identity) != TYPE_DICTIONARY or typeof(manifest) != TYPE_DICTIONARY or identity.get("gameId") != manifest.get("gameId") or identity.get("assemblyId") != manifest.get("assemblyId"):
		return
	if candidate.get("status") not in ["missing", "ready"] or typeof(candidate.get("entries")) != TYPE_ARRAY:
		return
	if candidate["status"] == "ready":
		if not valid_revision(candidate.get("revision")):
			return
	elif candidate.get("revision") != null or not candidate["entries"].is_empty():
		return
	for entry in candidate["entries"]:
		if typeof(entry) != TYPE_DICTIONARY or entry.size() != 2 or typeof(entry.get("key")) != TYPE_STRING:
			return
		if entry.has("numberBytes"):
			var bytes = entry["numberBytes"]
			if typeof(bytes) != TYPE_ARRAY or bytes.size() != 8:
				return
			for byte in bytes:
				if typeof(byte) not in [TYPE_INT, TYPE_FLOAT] or byte < 0 or byte > 255 or int(byte) != byte:
					return
			var number := PackedByteArray(bytes).decode_double(0)
			if not is_finite(number) or abs(number) > 1000000000.0:
				return
			entry.erase("numberBytes")
			entry["value"] = number
		elif typeof(entry.get("value")) not in [TYPE_STRING, TYPE_BOOL]:
			return
	snapshot = candidate.duplicate(true)
	revision = snapshot.get("revision")
	storage_status = snapshot["status"]
	# Older hosts omit keys. Reads and saves still work, but exact selection
	# cannot be inferred from the subset of entries present in a saved slot.
	profile_keys = _validated_selection(reply.get("keys"))

func _validated_selection(selection: Variant) -> Array:
	if typeof(selection) != TYPE_ARRAY or selection.is_empty() or selection.size() > 32:
		return []
	var syntax := RegEx.new()
	syntax.compile("^[A-Za-z][A-Za-z0-9_.-]{0,63}\\z")
	var previous := ""
	for key in selection:
		if typeof(key) != TYPE_STRING or key <= previous or key in ["constructor", "prototype", "__proto__"] or syntax.search(key) == null:
			return []
		previous = key
	for entry in snapshot["entries"]:
		if not selection.has(entry["key"]):
			return []
	return selection.duplicate()

func matches_profile(content_version: int, keys: Array) -> bool:
	if storage_status not in ["missing", "ready"] or profile_keys.is_empty() or keys.size() != profile_keys.size():
		return false
	var version = snapshot["identity"].get("contentVersion")
	if typeof(version) not in [TYPE_INT, TYPE_FLOAT] or version != content_version or content_version < 1 or content_version > 1000000000:
		return false
	var seen := {}
	for key in keys:
		if typeof(key) != TYPE_STRING or not profile_keys.has(key) or seen.has(key):
			return false
		seen[key] = true
	return true

func exchange(body: Dictionary) -> Dictionary:
	var request := HTTPRequest.new()
	request.timeout = 4.0
	request.body_size_limit = 69632 # 64 KiB record plus bounded snapshot/transport envelope.
	request.use_threads = false
	add_child(request)
	requests.append(request)
	var error := request.request(endpoint, ["Content-Type: application/json", "Authorization: Bearer " + token], HTTPClient.METHOD_POST, JSON.stringify(body, "", true, true))
	if error != OK:
		requests.erase(request)
		request.queue_free()
		return {}
	var result: Array = await request.request_completed
	requests.erase(request)
	request.queue_free()
	if result[0] != HTTPRequest.RESULT_SUCCESS or result[1] != 200:
		return {}
	var parsed = JSON.parse_string(result[3].get_string_from_utf8())
	return parsed if typeof(parsed) == TYPE_DICTIONARY else {}

func read_value(key: String) -> Variant:
	if storage_status != "ready":
		return null
	for entry in snapshot.get("entries", []):
		if entry.get("key") == key:
			return entry.get("value")
	return null

func save_checkpoint(anchor: Dictionary, owner_id: int) -> int:
	if storage_status not in ["missing", "ready"] or pending or poisoned or request_sequence >= 64:
		return 0
	request_sequence += 1
	var request_id := request_sequence
	request_receipts[request_id] = {"owner": owner_id, "value": {"requestId": request_id, "status": "pending"}}
	pending = true
	finish_save(request_id, anchor.duplicate(true))
	return request_id

func valid_revision(value) -> bool:
	if typeof(value) != TYPE_STRING or value.length() != 71 or not value.begins_with("sha256:"):
		return false
	for digit in value.substr(7):
		if digit not in "0123456789abcdef":
			return false
	return true

func valid_receipt(reply: Dictionary, request_id: int) -> bool:
	var receipt = reply.get("receipt")
	if reply.size() != 3 or reply.get("protocol") != 1 or typeof(reply.get("ok")) != TYPE_BOOL or typeof(receipt) != TYPE_DICTIONARY:
		return false
	if receipt.size() != 3 or receipt.get("requestId") != request_id:
		return false
	if reply["ok"]:
		return receipt.get("status") == "saved" and valid_revision(receipt.get("revision"))
	var code = receipt.get("errorCode")
	return receipt.get("status") in ["unknown", "rejected"] and typeof(code) == TYPE_STRING and code.begins_with("game_progress_") and code.length() > 14

func finish_save(request_id: int, anchor: Dictionary) -> void:
	var reply: Dictionary = await exchange({"protocol": 1, "operation": "save", "requestId": request_id, "expectedRevision": revision, "anchor": anchor})
	var receipt: Dictionary
	if valid_receipt(reply, request_id):
		receipt = reply["receipt"]
	else:
		receipt = {"requestId": request_id, "status": "unknown", "errorCode": "game_progress_runtime_response_unknown"}
	if receipt["status"] == "saved":
		# Only the acknowledged CAS head advances. Reads retain startup values.
		revision = receipt["revision"]
	elif receipt["status"] == "unknown":
		poisoned = true
	request_receipts[request_id]["value"] = receipt.duplicate(true)
	pending = false

func get_receipt(request_id: int, owner_id: int) -> Dictionary:
	var record = request_receipts.get(request_id)
	return record["value"].duplicate(true) if record != null and record["owner"] == owner_id else {}

func _exit_tree() -> void:
	for request in requests:
		request.cancel_request()
	requests.clear()
	token = ""
	endpoint = ""
