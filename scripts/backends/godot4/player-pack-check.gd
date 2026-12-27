extends SceneTree

# Mount only the data pack in an empty inspector project. Do not instantiate
# any scenes, run author scripts, or activate the exported autoloads.
func _initialize() -> void:
	var args := OS.get_cmdline_user_args()
	if args.size() != 2 or not ProjectSettings.load_resource_pack(args[0], false):
		quit(1)
		return
	var inventory = JSON.parse_string(FileAccess.get_file_as_string(args[1]))
	if not inventory is Dictionary or not FileAccess.file_exists("res://project.binary"):
		quit(1)
		return
	for file in inventory:
		var key: String = "res://" + file
		if file.ends_with(".json"):
			if FileAccess.get_sha256(key) != inventory[file]:
				quit(1)
				return
		else:
			var mapping := ConfigFile.new()
			var suffix := ".remap" if file.ends_with(".gd") or file.ends_with(".tscn") else ".import"
			if mapping.load(key + suffix) != OK or not mapping.has_section("remap"):
				quit(1)
				return
			var found := false
			for field in mapping.get_section_keys("remap"):
				if field == "path" or field.begins_with("path."):
					var target: String = mapping.get_value("remap", field)
					if not target.begins_with("res://") or not FileAccess.file_exists(target):
						quit(1)
						return
					found = true
			if not found:
				quit(1)
				return
	print("VIENTO_VERIFIED_PACK:", inventory.size())
	quit()
