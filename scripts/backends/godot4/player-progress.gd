extends Node

# Standalone v1 has no persistent slot. Never inherit a Studio endpoint,
# credentials, or save permission from the launcher's environment.
var storage_status := "disabled"

func initialize() -> void:
	pass

func matches_profile(_version: int, _keys: Array) -> bool:
	return false

func read_value(_key: String) -> Variant:
	return null

func save_checkpoint(_anchor: Dictionary, _owner_id: int) -> int:
	return 0

func get_receipt(_request_id: int, _owner_id: int) -> Dictionary:
	return {}
