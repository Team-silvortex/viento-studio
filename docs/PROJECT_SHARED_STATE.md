<a id="项目会话共享状态"></a>
# Project session shared state

Godot assembly behaviors share small scalar values during one project run: keys, score, progress, dialogue branches. Scene exit preserves them; a new run, a restarted exported project, or a recovered frozen build run starts **empty**. This is runtime state, not an author document or persistent game save. Local session reports are observations and are never restored as the next game's state.

The capability entered source 0.1.4; this guide describes current source **0.3.3**, not a new protocol/version. The locally verified installation remains **0.2.0**. See [Status](STATUS.md), exact [retained Chinese reference](PROJECT_SHARED_STATE.zh-CN.md), [assembly/navigation](PROJECT_ASSEMBLY.md#运行中切换场景), [events](PROJECT_EVENTS.md), and [audio controls](PROJECT_AUDIO_CONTROLS.md). Cross-launch persistence/event replay/live debug mutation remain separate work.

<a id="在-studio-中使用"></a>
## Use in Studio

1. **New Script → Godot / Shared state**, review, create ordinary source draft, save.
2. Bind it to a saved assembly-member instance. The starter increments `visit_count` on ready; each binding counts independently, even multiple bindings on one instance.
3. Save behavior, check/rebuild assembly, run. **Build & Run → Session shared state** shows global revision, current values, each key's last source, and last write/deletion.
4. Filter by key and **Open state source** to reveal the frozen behavior declaration. The view cannot modify state.

English/Chinese/Japanese UI never translates author keys/strings/filenames. Scene switches preserve filter; a new task clears it and old snapshot. After deleting the last key, last-deletion source remains visible. Old protocols lacking observation are not presented as a fully observed empty state.

<a id="行为接口"></a>
## Behavior interface

Project runs inject visit/binding-scoped `viento_project`; ordinary single-scene runs do not. Old ports expire at exit and cannot access later scenes.

```gdscript
extends Node

func _ready() -> void:
    if not has_meta("viento_project"):
        return
    var project = get_meta("viento_project")
    var previous = project.read_state("visit_count")
    var count := 0.0
    if previous is int or previous is float:
        count = float(previous)
    project.write_state("visit_count", count + 1)
```

| Method | Result |
| --- | --- |
| `read_state(key)` | Current value; null if missing or expired |
| `write_state(key,value)` | true on success; same type/value returns true without a new revision |
| `erase_state(key)` | true for an existing key; false when missing/expired |

Values are boolean, finite number, or valid Unicode string, never null. Numbers use numeric semantics (`1==1.0`), distinct from booleans (`true!=1`); empty string/false/0 are stored values. You may write before request_scene in one callback: navigation queues rather than destroys immediately, so target ready reads the updated value. Reentering creates new nodes/positions but retains session values. [Retry](SCENE_RETRY.md) or [same-scene restart](SCENE_RESTART.md) explicitly overwrites selected keys at the transition; neither creates a new session/save.

<a id="范围与失败处理"></a>
## Limits and failure

| Data | Limit |
| --- | --- |
| Keys | Case-sensitive, 1–64 ASCII, leading letter then letters/digits/underscore/dot/hyphen; reject constructor/prototype/__proto__ |
| Numbers | Finite, absolute value≤1,000,000,000 |
| Strings | Valid Unicode, ≤4096 UTF-8 bytes |
| Existing keys | ≤64 |
| State size | ≤16384 bytes: ASCII keys, boolean1, number8, string UTF-8 |
| Effective changes/run | ≤1024; same-value write/absent erase consumes no revision |

Validate the complete candidate before atomic state/revision/event publication. Invalid active-port input or excess fails the run at that behavior; rejected candidates never become state. Expired ports simply fail. Existing visit/event/output/time budgets still apply, and pause/restart does not refill them.

<a id="中间层和兼容"></a>
## Middleware and compatibility

Project runtime2 introduced empty-ready revision/state frames with visit/scene/binding/instance/object/operation/key/value/continuous revision. The core derives source from frozen bindings; process events cannot provide paths. Finish must match final admitted revision; instance filtering never removes shared state.

Pure contracts/admission/query, Godot storage, and GUI are separate. Descriptor `project.shared-state` grants no other backend support. Assembly author schema1/plan1 and old single-scene contracts are independent. Base audio-control generation originally used Godot0.11/runtime4/assembly5, retaining runtime2 state and runtime3 events; current [content-based protocol selection](PROJECT_BUILD.md#当前项目协议选择) may add animation/physics/input without altering scalar semantics. Old reader compatibility does not bypass changed adapter/tool/generated-byte fingerprints; rebuild affected frozen caches. Older exported projects retain their own code.

Generated ZIP includes coordinator/member behaviors/assets, **not current progress**; recipient runs start empty. See [management](BACKEND_PROJECTS.md) and original [shared-state evidence](test-results/project-shared-state/README.md), which retains its actual development version.

<a id="用于动画事件条件"></a>
## Animation event conditions

State tables can read typed shared values when an event arrives; [configuration/timing/missing-key rules](SCENE_ANIMATION.md#按项目共享状态选择转换) are explicit. Writing/erasing a key does not itself trigger transitions. State observation records no per-condition evaluation trace.
