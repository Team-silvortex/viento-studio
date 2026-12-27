extends RefCounted

# The clock autoload connects before project _ready. Its lifetime is local
# to this process, and the recorder owns no author node or mutable payload.
static var sink: WeakRef

static func emit_frame(data: Dictionary) -> void:
	sink.get_ref().observe(data)

static func request(kind: String, stage: String, item: Dictionary, command: int = 0) -> void:
	sink.get_ref().observe_request(kind, stage, item, command)
