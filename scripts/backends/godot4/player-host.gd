extends Node

# Installed only in the release copy. No host session, I/O endpoint, clock
# deadline or observer is needed for normal gameplay.
var policy: Dictionary
var font: FontFile
var show_info := false
var attached := false
var controls := 0

func _enter_tree() -> void:
	if Engine.max_fps == 0:
		Engine.max_fps = 60
	policy = JSON.parse_string(FileAccess.get_file_as_string("res://player.json"))
	show_info = "--viento-player-info" in OS.get_cmdline_user_args()
	if not _load_font():
		printerr("The packaged Noto Sans CJK font is missing, damaged or unsupported.")
		get_tree().quit(1)
		return
	get_tree().root.child_entered_tree.connect(_attach)
	get_tree().node_added.connect(_style)
	if show_info:
		_credits.call_deferred()

func _load_font() -> bool:
	var spec: Dictionary = policy["font"]
	var path := OS.get_executable_path().get_base_dir().path_join(spec["path"])
	if not FileAccess.file_exists(path):
		return false
	var bytes := FileAccess.get_file_as_bytes(path)
	var digest := HashingContext.new()
	if bytes.is_empty() or digest.start(HashingContext.HASH_SHA256) != OK:
		return false
	if digest.update(bytes) != OK or digest.finish().hex_encode() != spec["sha256"]:
		return false
	var index := int(spec["japaneseFace"] if TranslationServer.get_locale().get_slice("_", 0) == "ja" else spec["defaultFace"])
	font = FontFile.new()
	# Select the collection face before setting data. Otherwise the first
	# face's glyph cache survives even when get_face_index reports the new ID.
	font.set_face_index(0, index)
	font.data = bytes
	font.allow_system_fallback = false
	if font.get_font_name() != ("Noto Sans CJK JP" if index == 0 else "Noto Sans CJK SC"):
		return false
	if font.get_face_index(0) != index or font.get_face_count() <= index:
		return false
	for character in "中文简体日本語かなカナ":
		if not font.has_char(character.unicode_at(0)):
			return false
	return true

func _attach(node: Node) -> void:
	if node.name == "VientoProject" and not attached:
		node.execution_budget = preload("res://playtest-budget.gd").new(policy)
		attached = true

func _style(node: Node) -> void:
	if node is Label or node is Button:
		node.add_theme_font_override("font", font)
		if show_info and node.get_theme_font("font") == font:
			controls += 1

# Opt-in credits also make the font and the actual menu/HUD binding auditable
# on a machine with no installed CJK fonts. No author text is sent to stdout.
func _credits() -> void:
	var layer := CanvasLayer.new()
	layer.layer = 120
	add_child(layer)
	var label := Label.new()
	label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	label.text = "Noto Sans CJK  ·  简体中文  ·  日本語かなカナ  ·  OFL 1.1"
	label.add_theme_font_size_override("font_size", 18)
	label.add_theme_color_override("font_outline_color", Color.BLACK)
	label.add_theme_constant_override("outline_size", 5)
	var banner := PanelContainer.new()
	banner.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var style := StyleBoxFlat.new()
	style.bg_color = Color(0.03, 0.06, 0.1, 0.96)
	style.set_corner_radius_all(6)
	style.set_content_margin_all(8)
	banner.add_theme_stylebox_override("panel", style)
	var count := controls
	layer.add_child(banner)
	banner.add_child(label)
	banner.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM, Control.PRESET_MODE_MINSIZE, 6)
	var server := TextServerManager.get_primary_interface()
	var rid := font.get_rids()[0]
	print("VIENTO_PLAYER:" + JSON.stringify({"assemblyId": policy["assemblyId"], "attached": attached,
		"font": server.font_get_name(rid), "face": server.font_get_face_index(rid),
		"controls": count, "systemFallback": font.allow_system_fallback, "fontSha256": policy["font"]["sha256"]}))
	get_tree().create_timer(3.0).timeout.connect(layer.queue_free)
