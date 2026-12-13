// An ordinary author behavior. Sensors publish the entering instance ID.
// Independent scene bindings own the HUD, sound, animation and loss transition.
export const GODOT_CHARACTER_HEALTH_DEFAULTS = Object.freeze({
  health_key: 'health', max_health: 3, damage: 1, damage_event: 'hazard.entered',
  hurt_event: 'health.hurt', depleted_event: 'health.depleted',
});

const fields = Object.entries(GODOT_CHARACTER_HEALTH_DEFAULTS).map(([name, value]) =>
  `@export var ${name}: ${typeof value === 'number' ? 'int' : 'String'} = ${JSON.stringify(value)}`).join('\n');

export const GODOT_CHARACTER_HEALTH_SCRIPT = `extends Node

# Use a distinct state key for each player. A retry may reset this key.
${fields}

var _project
var _subscription := 0
var _instance: String

func _ready() -> void:
	if not has_meta("viento_project"):
		return
	if not get_parent() is CharacterBody2D or not has_meta("viento_instance_id"):
		push_error("Character health requires a character body.")
		return
	if max_health < 1 or max_health > 1000000 or damage < 1 or damage > 1000000:
		push_error("Maximum health and damage must be positive integers up to 1000000.")
		return
	var pattern := RegEx.new()
	pattern.compile("^[A-Za-z][A-Za-z0-9_.-]{0,63}$")
	for key in [health_key, damage_event, hurt_event, depleted_event]:
		var matched := pattern.search(key)
		if matched == null or matched.get_string() != key or key in ["constructor", "prototype", "__proto__"]:
			push_error("Use valid project state and event names.")
			return
	if damage_event == hurt_event or damage_event == depleted_event or hurt_event == depleted_event:
		push_error("Use distinct damage, hurt and depleted events.")
		return
	_project = get_meta("viento_project")
	_instance = String(get_meta("viento_instance_id"))
	var current = _project.read_state(health_key)
	if current == null:
		if not _project.write_state(health_key, max_health):
			push_error("Cannot initialize character health.")
			return
	elif not _valid_health(current):
		push_error("Saved health must be a whole number between zero and maximum health.")
		return
	_subscription = _project.subscribe_event(damage_event, _on_damage)
	if _subscription <= 0:
		push_error("Cannot subscribe to character damage.")

func _valid_health(value) -> bool:
	return (value is int or value is float) and is_finite(value) and value == floor(value) and value >= 0 and value <= max_health

func _on_damage(target) -> bool:
	if typeof(target) != TYPE_STRING or target != _instance:
		return true
	if _subscription <= 0 or not is_instance_valid(_project):
		return false
	# The shared value is authoritative, including after healing or a retry.
	var current = _project.read_state(health_key)
	if not _valid_health(current):
		return false
	if current == 0:
		return true
	var remaining := maxi(0, int(current) - damage)
	if not _project.write_state(health_key, remaining):
		return false
	if not _project.publish_event(hurt_event, _instance):
		return false
	return remaining > 0 or _project.publish_event(depleted_event, _instance)

func _exit_tree() -> void:
	if _subscription > 0 and is_instance_valid(_project):
		_project.unsubscribe_event(_subscription)
	_subscription = 0
	_project = null
`;
