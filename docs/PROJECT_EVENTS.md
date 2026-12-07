<a id="项目事件发布与订阅"></a>
# Project event publication and subscriptions

Godot project behaviors publish one scalar payload to explicit subscribers in the current scene. For example, item.collected updates [shared state](PROJECT_SHARED_STATE.md) then requests another [assembly member](PROJECT_ASSEMBLY.md#运行中切换场景). Events belong to a session, subscriptions to a visit. Switching preserves history/revokes old subscribers; a new scene receives no past events. Persist cross-scene results explicitly in state. This is not a save, network message, or durable task queue.

This guide describes source **0.3.5**; [Status](STATUS.md) separates the locally verified **0.2.0** installation. Earlier conditions remain in [history](history/runtime-guides-2026-10-25.md#项目事件) and the exact [Chinese reference](PROJECT_EVENTS.zh-CN.md). [Protocol selection](PROJECT_BUILD.md#当前项目协议选择) depends on frozen content. Animation [playback scope](SCENE_ANIMATION.md#为正式运行选择播放范围) is saved explicitly, never inferred from names/messages.

<a id="编辑器路径"></a>
## Editor workflow

1. **New Script → Godot / Project events**, review/create ordinary TXT draft/save.
2. Register/bind it to a saved assembly-member instance, check/build/run. The starter subscribes checkpoint, deferred-publishes hello, then writes last_event when received.
3. **Build & Run → Project event records** shows publish sequence/name/payload and each pending/handled/skipped recipient. No subscribers is explicit; it proves no callback completion.
4. Filter by name, **Open publisher source** / **Open subscriber source** reveal separate frozen bindings. Edited source requires rebuild; view is read-only.

The state/event panels are independent; languages translate UI, never event names/payloads. Scene switch keeps history/filter, new task clears. Appended events do not interrupt a valid source read; changed task/visit/record/author draft revokes stale navigation. [Jump/land](SCENE_PHYSICS2D.md#用角色运动事件驱动动画与声音), [contacts](SCENE_PHYSICS2D.md#用角色移动碰撞驱动项目事件), and [platform endpoints](SCENE_PHYSICS2D.md#用平台端点事件驱动动画与声音) are ordinary bound publishers under these rules; a name alone does not authenticate physical provenance.

<a id="按事件回看投递与动画进入"></a>
## Review deliveries and animation entries

Choose **Review this event** in records; the independent panel shows original scalar/source/all recipients captured at publication. Select another event by sequence, even with the same name. Filtering the parent list does not hide an open review.

| Observation | Meaning |
| --- | --- |
| Pending | No successful/skipped receipt yet; an animation entry may already be observed |
| Handled | Synchronous callback returned true, not proof of transition/playback completion |
| Skipped | Captured subscription revoked before its turn |
| Correlated entry observed | Protocol10/11 explicitly identifies this event+subscription as trigger; controller history may be opened |
| No entry observed | Snapshot has none; no inference about why |
| Old protocol lacks trigger | Protocol3–9 events/sources remain visible without entry correlation |

Controller review shows the same visit/binding's entry sequence, following commands, terminal snapshot. Initial/direct/completion-triggered entries do not become event entries. Shared source, same name, other bindings, or reentered scenes never merge identities. An entry means the script accepted entry, not that its later command applied.

Publisher/subscriber reveal use their own frozen ranges. A view may finish a valid read, but draft/event/task/visit/source changes revoke stale work. Switch keeps event choice while revoking old navigation, new run clears. Poll/append/language changes preserve valid choice/focus. Close returns to event button or parent search if filtered away. No event publication/state change/file write, per-condition values/matched edge/missing-entry explanation. Link only admitted eventSequence+subscriptionId. See [review evidence](test-results/project-event-review/README.md).

<a id="行为接口"></a>
## Behavior interface

Project-only visit/binding-scoped `viento_project`; ordinary single scenes lack it.

```gdscript
extends Node

var _project

func _ready() -> void:
    if not has_meta("viento_project"):
        return
    _project = get_meta("viento_project")
    _project.subscribe_event("checkpoint", _on_checkpoint)
    call_deferred("_publish_checkpoint")

func _publish_checkpoint() -> void:
    _project.publish_event("checkpoint", "hello")

func _on_checkpoint(value) -> bool:
    return _project.write_state("last_event", value)
```

| Method | Result |
| --- | --- |
| `subscribe_event(name,callback)` | Positive session subscription ID; failure/expired=0. Same behavior/name/callback repeated returns existing ID |
| `unsubscribe_event(id)` | Only own current behavior subscription; true success, false missing/foreign/expired |
| `publish_event(name,value)` | true means accepted, not handled; false failure/expired |

Callbacks must belong to the bound behavior, accept one payload, synchronously return boolean true. Missing/false/error/invalid/async callbacks fail the run at subscriber; async unsupported. Earlier state/arbitrary source side effects are not rolled back. Without success receipt, delivery remains pending; inspect Problems for the error.

<a id="顺序与场景生命周期"></a>
## Ordering and visit lifecycle

Capture current matching subscriptions sorted by ID at publish; later subscribers receive no replay. Deferred FIFO processes one event's complete recipient list before the next. Callback publishes append, never recurse. Revoked-before-turn is skipped; self-unsubscribe during callback still uses callback result. Different event names cannot reuse an ID; reentry allocates fresh IDs. Skipped IDs cannot be recaptured by new publishes, though already queued captures may also skip.

Navigation waits for event/audio/animation queues before revoking subscriptions and closing scene. Normal window close also drains; explicit host cancellation may interrupt and never fabricates handled receipts. Loops fail explicitly on cumulative budget.

Subscribe in ready, publish deferred when appropriate so other behaviors can subscribe. Finite headless tests retain original two-step scene execution, not arbitrary async scheduling or a promise that every newly entered call_deferred has completed. Arrange deterministic subscribe-before-publish for finite acceptance; actual windows follow Godot scheduling. Platform endpoint native signals coalesce each endpoint once/step; after publication they still consume cumulative event quota, which looping motion never resets.

<a id="有界数据与中间层"></a>
## Bounded data and middleware

Names follow state keys: case-sensitive **1–64 ASCII**, leading letter, then letters/digits/underscore/dot/hyphen, reserved names rejected. Payload boolean, finite |number|≤1e9, valid Unicode string≤4096 UTF-8; no object/array/null.

| Per-run/current occupancy | Limit |
| --- | --- |
| Active / cumulative new subscriptions | 64 /1024 |
| Publishes /reserved deliveries | 128 /1024, including skipped |
| Pending messages with recipients | 64 |
| Pending name+payload cost | 16384 bytes |
| Cumulative name+payload cost | 524288 bytes |

Cost: ASCII name, boolean1, number8, UTF-8 string. Reserve all recipients/capacity atomically before publication; rejection consumes no sequence. No-recipient publishes still consume cumulative quota but no pending queue. Project frame/output/time limits also apply.

Pure event ledger/admission/query, Godot callbacks/queue, and UI are separate. Protocol3 introduced publish/delivery receipts; protocol4 kept them and added independent audio commands. Both frozen binding sources are core-derived; process cannot name arbitrary files. Admission validates identity/budget/order, not independently proves arbitrary source actually ran.

Base audio integration used Godot0.11/assembly5 with project.events and project.audio-control; old author assembly/plan1/single-scene and explicit project1–3 readers remain. Historical animation protocols5/6, completion7, controller10, instance11 retain the same event port. Current [content matrix](PROJECT_BUILD.md#当前项目协议选择) is authoritative. Changed adapter fingerprints require rebuilding; exported ZIP retains its coordinator/event/audio/members/scripts/assets and starts with empty event state. See [original event evidence](test-results/project-events/README.md). Bevy events, durable replay, cross-launch progress, async handling, continuous debugging remain future work.

Event callbacks may [request audio](PROJECT_AUDIO_CONTROLS.md): handled means callback true, play/stop true means accepted, separate actual command receipt means applied. Audio neither recursively calls subscribers nor adds event budget costs.

<a id="事件驱动动画起始内容"></a>
## Event-driven animation starter

**Godot / Event animation clip** (`godot-project-animation-event`) is ordinary TXT/save/bind. event_name defaults checkpoint (empty disables); clip_id selects saved UUID by name (empty=whole animation). Ready only subscribes, no event/select/pause/play. Scene scope retains default autoplay; instance scope starts stopped. Author arranges publisher/subscriber ordering. See [configuration](SCENE_ANIMATION.md#用项目事件触发动画片段).

Synchronous callback ignores valid scalar payload, queues select then play; repeated events replay selected range from0. Return true only if both accepted; failure follows original diagnosis. Handled proves submission, not execution/completion. Starter verifies project/subscribe/unsubscribe/select/play; older missing select method means no subscription/control. Exit clears local ID before safe unsubscribe, tolerates expired false; project independently revokes on exit. No new payload/module/wire.

<a id="与动画自然完成组合"></a>
## Natural completion composition

Completion protocol7 onward is independent. An event can start attack, then [completion subscription](SCENE_ANIMATION.md#动画自然完成与片段衔接) selects idle. Natural completion is not a behavior-origin generic animation.completed event. If desired, explicitly publish from the author's completion callback, preserving real behavior provenance and quota.

<a id="逐实例动画目标与事件回看"></a>
## Instance targets and event review

The bus still delivers to captured subscribers; instance animation does not partition events per character. Multiple characters may receive one event, while saved playbackScope/authenticated ports select separate animation targets. Same script/name/clip does not merge entry/execution.

Protocol11 correlates entry via eventSequence+subscriptionId with publisher/receiver/visit/source checks. Commands separately display scene/instance target; completion has target-last-command plus global cutoff, and only newer same-target command invalidates it. No automatic generic event/new payload. Protocol3–9 lack entry cause;10 keeps scene source evidence;11 only explicit instance assembly. Plain scene controllers/animation/no-animation use10/7/4. [Port identity](SCENE_BEHAVIORS.md#逐实例动画端口的身份边界) does not sandbox GDScript.

Character-contact starters work for free-plane stop/slide and platformer characters: movement-blocking set differences, other-instance UUID payload, optional other_instance_id filter, own source identity. This is not sensor entry/exit or geometric separation. See [physics lifecycle](SCENE_PHYSICS2D.md#用角色移动碰撞驱动项目事件).
