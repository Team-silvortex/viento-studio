extends RefCounted

# This ledger belongs to one interactive process. Engine time advances
# credit, while sequences, subscriptions and live queues stay with their
# original owners. Closing a scene or pausing never resets those identities.
var limits: Dictionary
var refill: int
var totals: Dictionary = {}
var charged: Dictionary = {}
var rejected := ""
var _tick: int

func _init(policy: Dictionary) -> void:
	limits = policy["limits"].duplicate()
	refill = int(policy["refillTicks"])
	_tick = Engine.get_physics_frames()
	for key in limits:
		limits[key] = int(limits[key])
		totals[key] = 0
		charged[key] = 0

func _advance() -> void:
	var now := Engine.get_physics_frames()
	if now <= _tick:
		return
	var delta := mini(now - _tick, refill)
	for key in limits:
		charged[key] = maxi(0, charged[key] - delta * limits[key])
	_tick = now

# Retry/restart preflights need the current used quota, never a cumulative
# revision. Round partial charges up so preflight agrees with reserve().
func snapshot() -> Dictionary:
	_advance()
	var used: Dictionary = {}
	for key in limits:
		used[key] = ceili(float(charged[key]) / refill)
	return used

func can_visit() -> bool:
	_advance()
	return charged["sceneVisits"] + refill <= limits["sceneVisits"] * refill

func reserve(costs) -> bool:
	if typeof(costs) != TYPE_DICTIONARY:
		return false
	_advance()
	for key in costs:
		if typeof(key) != TYPE_STRING or not limits.has(key) or typeof(costs[key]) != TYPE_INT or costs[key] < 0:
			return false
		if costs[key] > limits[key] or charged[key] + costs[key] * refill > limits[key] * refill:
			if rejected.is_empty():
				rejected = key
			return false
	for key in costs:
		charged[key] += costs[key] * refill
		totals[key] += costs[key]
	return true
