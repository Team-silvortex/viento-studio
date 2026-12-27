extends RefCounted

# Release builds keep the adapters' synchronous commit points without
# retaining payloads, serializing author state or streaming a transcript.
static func emit_frame(_data: Dictionary) -> void:
	pass

static func request(_kind: String, _stage: String, _item: Dictionary, _command: int = 0) -> void:
	pass
