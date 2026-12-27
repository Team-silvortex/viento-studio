<a id="原地重启当前关卡"></a>
# Restart the current level

**Godot / Restart level by action**, introduced source0.3.0, destroys current member objects and recreates the same scene, applying explicitly listed shared defaults before new ready callbacks. Unlisted progress remains; author files/assets remain. See [Status](STATUS.md), [0.3.0 evidence](test-results/release-0.3.0/README.md), and exact [Chinese reference](SCENE_RESTART.zh-CN.md).

<a id="在内置编辑器中配置"></a>
## Configure in the built-in editor

1. Add play scene to a saved [assembly](PROJECT_ASSEMBLY.md); even one member can restart. Standalone scene builds reject this feature.
2. Select existing action; for custom restart→R, save an input map and explicitly reference/save it in assembly. Existing ui_accept needs no new map. ui_cancel/Escape stays finish-run; choose another action.
3. **New Script → Godot / Restart level by action**, review/create ordinary TXT/save.
4. **Build → Manage existing behaviors**, explicitly review/save script reference. Add one stable-instance binding in play; **Script parameter interface → Fill missing parameters** adds two Strings.
5. Fill saved action (optional [name picker](SCENE_BEHAVIORS.md#按名称填写成员实例与输入动作)) and state JSON; Check → full Review → Apply source draft → normal Save.
6. Check/rebuild assembly/window-run. After movement/collect/damage, verify position/items/door/health/HUD/audio recreation. Hold triggers once, release then press for another.

| String | Default | Meaning |
| --- | --- | --- |
| action_name | ui_accept | Registered action, e.g. restart |
| state_values_json | `{"score":0,"health":100}` | Explicit reset keys; e.g. `{"score":0,"health":3,"door_open":false}` |

Set the shared state in [**Values on level restart**](SCENE_BEHAVIORS.md#edit-retry-and-restart-values). Apply the values to the parameters before reviewing the binding.

No target parameter. `{}` only recreates nodes; new ready can update values normally. Helper accepts exact full official LF/uniformCRLF with optional one initial BOM; edited code stays manual. Build capability/preflight only original official bytes.

<a id="状态时间与输入"></a>
## State, time, and input

[Retry JSON rules](SCENE_RETRY.md#初始值的规则): **4096 UTF-8 /0–16 scalar keys**, duplicate/nested/null/invalid Unicode/out-of-range reject with binding/parameter ranges. Custom scripts are not inferred.

Validate visit/binding/competing switch/full state candidate/quota before admission. Refusal false changes nothing. Acceptance copies values, reserves each key mutation, occupies old switch slot. Original queues drain, overrides merge atomically at exit, old scene closes, same member is recreated. Normal old writes to other keys remain, without exceeding reserved candidate capacity.

Old behaviors/bodies/camera/HUD/audio/animation close, all old project/event/state/media/restart ports expire. No old behavior object moves to new scene. Starter ignores entry-held/repeat/unfocused/GUI-handled input until release/new press.

This is **a new visit in the same finite session**: visit ID, state revision/event/media sequences/total time/quota continue; scene-local time resets0. Max **64 visits**; other quotas also persist. Finish wins over reserved restart; cancellation/abort applies no overrides/refunds. It is not pause/persistent save/new session.

<a id="后端与观察接口"></a>
## Backend and observation

```gdscript
var restart = get_meta("viento_project_restart")
var accepted = restart.request_restart({"score": 0, "health": 3})
```

Only current bound-visit legal Dictionary. Old `viento_project.request_scene()` and retry still reject self; use [different-member retry](SCENE_RETRY.md) from failure page.

Generator **0.47.0**, project.scene-restart, current descriptor **0.50.0**. The no-pause inner layer stays at 0.47; pause/menu add optional0.48/0.49. Outer restart authenticates full0.46, new scripts/manifest/original entry/settings/paired clock; missing/changed content cannot downgrade. Original86 GD/text retained. Exact bound official source requires member+assembly capability; frozen/support recheck marker deletion. Bevy unsupported.

New Godot assemblies wrap the selected layers with a [progress port](GAME_PROGRESS.md#run-a-godot-project-with-progress). Saving requires an explicit host grant.

Project4/7/10/11 wire/author/transaction versions unchanged. Reader defaults reject self; trusted generated capability enables allowSceneRestart. Optional observation `project.sceneRestart:true` is strict consistency data, no execution grant. Query checks adjacent visits/exit boundary and clears old samples during gap. Standard author closure/generated ZIP includes wrapper for relocated Godot execution, not standalone.

See [restart evidence](test-results/scene-restart/README.md), [reference-game composition](test-results/topdown-game-flow/README.md), [Roadmap](ROADMAP.md). Menus reuse restart only in scene mode; paused restart rejects. Full blank-to-game creation/continuous runtime/cross-launch saves/candidate installation remain separate.
