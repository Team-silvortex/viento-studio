<a id="2d-关键帧动画"></a>
# 2 D keyframe animation

English is the canonical guide. [简体中文：preserved original](SCENE_ANIMATION.zh-CN.md). See [Status](STATUS.md) for source/installation/platform acceptance. [Historical introductions](history/scene-animation-2026-10-25.md) and each evidence report retain their original versions; this rewrite does not rerun or relabel them.

Studio supports visual keyframes, equal-grid sprite frames, named clips, generated state-table scripts, scene/instance playback, and separate command/completion/state-entry observations. The shared Rust core owns validation/sampling; forms, preview, draft publishing, backend execution and ordinary Save remain separate. Godot implements formal animation; neither current Bevy channel does. Animation does not move collision geometry or add3D/skeletal/blended animation.

For ordinary edits: **Check and preview → complete before/after review → Apply to source draft → ordinary Save**. Author preview and manual rule trials do not execute a game or grant persistence authority. See [Physics](SCENE_PHYSICS2D.md), [Build](PROJECT_BUILD.md) and [2D capability mapping](FUNCTION_MAPPING_2D.md).

<a id="先试用示例"></a>
## Try the example

Copy [examples/scene-animation](../examples/scene-animation/README.md) to a disposable project. It includes two instances, four tracks, templates and reciprocal registrations without external assets.

Open `documents/animations/demo.json` in source editing, then **Edit scene animation**. Change duration, loop, target/property or keyframe values/times. **Check and preview animation** validates the form; valid initial input can already play, while changed input requires a new check. Play/pause/stop/scrub use actual Rust samples. Apply only updates the ordinary draft; Save writes it. Cancel preserves the earlier raw draft.

The form's sampling sketch uses basic shapes and 12% offset display with raw values below. It does not load scene images, physics or behaviors. The saved scene preview below uses actual scene/image data; formal gameplay still requires backend execution.

<a id="按名称选择场景实例"></a>
## Choose scene instances by name

The optional saved-instance directory displays definition names and full instance UUIDs, preserving distinct copies of the same OC. Selection fills only a form field; manual UUID entry remains available. Missing old IDs stay visible for explicit repair, not automatic replacement.

Refresh retains incomplete fields/focus but invalidates directory-dependent approval. Apply rereads source/World/registration/membership and rejects stale results. Without the optional port or before valid registration/linkage, manual editing checks animation rules only, with unverified target membership. The directory does not read unsaved scene drafts, image bytes or require a working engine. [Target evidence](test-results/scene-animation-targets/README.md).

<a id="通道与时间"></a>
## Tracks and time

| Property | Meaning | Range |
| --- | --- | --- |
| `offset2d` |visual offset from logical actor position|two axes−10000…10000|
| `rotation2d` |visual degrees, including full turns|−36000…36000|
| `scale2d` |visual multiplier of logical size|two axes 0.01…100|
| `opacity` |multiplier of original visual opacity|0…1|
| `spriteFrame2d` |equal-grid frame index|step interpolation; see below|

Linear interpolation follows entered values; step holds the earlier value. Rotation 0→360 is one full turn, not shortest-arc interpolation. Each track starts at 0 seconds; times strictly increase and stay within duration. The last frame may occur early and hold. Add-frame chooses remaining time or a largest-gap midpoint; it does not extend duration automatically and invalid defaults require manual correction.

Duration is finite, greater than 0 and at most 60 seconds. There are 1–32 tracks, 1–64 frames/track, 512 frames total; IDs are unique and an instance/property pair appears once. Loop boundaries wrap to 0; non-looping ranges hold their last sample. Closing/source change/apply stops preview, backgrounding pauses, and language changes preserve form/review/playback.

<a id="整段按比例调整时长"></a>
## Scale the whole duration proportionally

Enter a valid **Target duration (seconds)**, then explicitly **Scale duration proportionally** from a fully valid current form. Every keyframe time and clip start/end scales by the same factor; values, IDs/order, grids, interpolation, loop and other unsaved edits remain. Merely changing the target field changes no animation/review.

For 2→4 seconds, frames 0/0.5/2 become 0/1/4 and a 0.5–2 clip becomes 1–4. Zero/old endpoint map exactly to zero/new endpoint. Floating-point collisions, order inversion or out-of-range results reject the whole operation rather than merging/clipping frames. An unchanged target/failure preserves review/preview; a real change requires a new check. Directly editing total duration still only changes its boundary, not frame/clip times.

This preserves schema 1–4 and playback scope, subject to ordinary explicit edits enabling newer fields. Exact time-token patches retain unrelated source/BOM/line endings. Missing optional core support disables only proportional scaling; it adds no runtime speed/audio-sync capability.

<a id="复制轨道到其他实例"></a>
## Copy a track to another instance

Explicitly choose a source track and saved target instance, then **Copy animation track**. The fully valid current form, including unsaved values/grid/frames, appends one new track UUID; only its identity and target change. Duration, clips, source track and other tracks remain. Check/review/apply/save follows normally.

An existing same-property target track, including the source's own instance, rejects instead of overwriting/merging. All track/frame/source budgets remain. Only changing temporary source/target selection is view state. Image/frame tracks use the target's own image; offsets/scale use its logical position/size. Clips remain shared timeline windows, not duplicated clips.

Stale directory/source/form results cannot append a track. Missing copy capability/directory leaves ordinary editing available. Structural copy rebuilds the `tracks` array and may normalize its interior whitespace/number spellings; BOM, line-ending style and unaffected bytes outside remain. [Copy evidence](test-results/scene-animation-track-copy/README.md).

<a id="按实例预览已保存动画"></a>
## Preview saved animation per instance

In **Build and run → Scene preview → Saved scene animation**, choose **Per-instance preview**, an instance with declared tracks, and the full animation or a clip. Play/pause/scrub affects only that selected instance; others continue with independent progress. Stop selected restores its static visual while retaining clip choice; **Restore all static** clears every temporary overlay and permits layout editing again.

Schema 1/2 can preview full animation independently; named clips require 3/4. Non-looping clips hold their own end, looping ones loop locally. Backgrounding pauses all; leaving/refreshing/switching preview scope clears the session. Language changes preserve progress/focus. Scene labels/properties remain logical values; any overlay disables layout modification, not view pan/zoom.

This transient preview does not write runtime scope or execute state scripts/behavior/audio/physics. Rust samples each stable instance's own time and a validated whole layer is painted atomically. Stale snapshots/failures restore static. [Instance preview evidence](test-results/scene-animation-instance-preview/README.md).

<a id="为正式运行选择播放范围"></a>
## Choose formal runtime playback scope

In **Edit scene animation → Runtime playback scope**, explicitly select **Shared scene playback** or **Independent instance playback**, check the full source and ordinarily apply/save. First selecting instance scope upgrades to animation schema 4 with `playbackScope: "instance"`; opening/canceling alone does not migrate. Switching back to `scene` retains schema 4.

`scene` has one shared playhead and autoplays the full animation on entry. `instance` creates independent **initially stopped** players only for instances with tracks; a behavior/state controller must select/play. Multiple behaviors on one instance still share that instance's player without ownership/blending arbitration. Saved scope plus actual binding instance determines target, never parameter/display names. Missing tracks do not redirect control to another actor.

Instance scope requires a **project assembly**; direct scene build rejects `build_animation_instances_require_project`. Schema 4 requires `playbackScope` and `clips` (which may be empty), and maps to animation subplan 3. Actual instance scope requires `animation.instances2d`, project protocol 11/inventory 12. Other project content selects its existing protocol through [Build's selection table](PROJECT_BUILD.md#当前项目协议选择), not the product version. Existing author scripts remain v1–v5; rebuild by current fingerprint without migrating author data.

Formal `stop_animation()` seeks local 0 and shows that sample while retaining clip choice. Preview Stop removes the overlay and restores the static author visual; these are distinct operations. Protocol 11 commands/completions have explicit scene/instance targets. `targetCommandSequence` anchors the last command for that target; global `commandSequence` is the project-wide cutoff. Other targets' commands do not invalidate a completion; same-target replacement/exit/unsubscribe still can. Global budgets do not multiply per instance.

Ports verify visit, registered binding and actual behavior identity; mutable compatibility fields cannot retarget another instance. This is provenance validation, not a GDScript sandbox. [Instance runtime evidence](test-results/animation-instance-runtime/README.md).

<a id="从场景首次创建动画"></a>
## Add animation to a scene for the first time

Select a saved Scene2D (schema 2 or 3) with registered instances. In **World & objects**, select the scene and open **Actions and outputs → Scene authoring → Scene animation**. You can also start from **Build and run → Scene animation**. No engine installation is required for this step.

1. Choose an existing document type and unused JSON path. Set the duration and loop mode for the entire animation.
2. Pick an instance by name and ordinal. Check the ID shown below it if several instances have the same name. Choose a property and final value. Offset and rotation start at zero, scale at `[1,1]` and opacity at `1`.
3. Use **Add track** for another property, or **Copy current track to → Copy to instance** for another instance. The suggested target favors the next instance of the same definition. Check the selected target before copying. Each new track gets its own ID.
4. Use **Selected track** to return to any row. Move, remove or edit it as needed. The first save supports 1–32 linear tracks with a key at zero and another at the end. Each instance/property pair can occur once. An incomplete number stays in its row. A missing target blocks review until you select a replacement or remove the row.
5. Review the entire JSON document and both directions of the scene relationship. **Save animation and relations** commits the new source, its registration and the scene registration together. Reordering or editing a track requires another review. Switching the selected row or language preserves the review.

Open the saved source to edit intermediate keys, sprite frames, clips or per-instance playback. An existing document opens in its own editor. If someone else creates one while you work, reload the project to compare. Your unsaved settings stay in the open dialog. **Select draft text** selects a copyable record of the raw fields, including incomplete numbers. Discard the draft explicitly to open the other document. Closing with confirmation discards local inputs. The draft text cannot serve as an animation file.

Cancel, Back and Escape ask before dropping unsaved settings. A changed source or registration invalidates the approval. If the response is interrupted, use **Reload project**. Only an exact match of the object, source and reciprocal relationships confirms the save. A refresh never resubmits a write. Transaction recovery keeps external edits and preserves unrelated registration bytes, including the original BOM and line endings.

See the [three-crystal example](FIRST_2D_GAME.md#three-crystal-rotation-tracks), [typed Lese operations](LESELANG_CONTROL.md#create-animation-tracks) and [multi-track checks](test-results/animation-first-tracks/README.md). The [earlier single-track report](test-results/scene-animation-creation/README.md) records the original creation and recovery path.

<a id="在场景画面中播放已保存动画"></a>
## Play saved animation over the scene image

In **Scene preview**, initially static saved scenes can **Play animation**, pause or scrub; the canvas overlays actual logical positions, colors/images and sprite cells. **Stop and restore static scene** removes it without resetting pan/zoom. Labels/objects still represent saved logical state; layout edits pause until overlay removal.

Scene/animation/images come from one saved snapshot, not unsaved animation-form input. This does not run physics/behavior/audio or require Godot. Broken animation has independent diagnostics without preventing static scene inspection. Refresh after source repair. Leaving the tab/scene or closing/refreshing clears playback; page hiding pauses; language changes preserve state. [Scene preview evidence](test-results/scene-animation-scene-preview/README.md).

<a id="动画文档与登记"></a>
## Animation document and registration

`viento-scene-animation` schema 1 has the four visual properties;2 adds grid frames;3 named clips;4 explicit playback scope. Use stable instance UUIDs, not definition IDs or row indexes. Source≤128 KiB; compact core JSON≤64 KiB. See the [example source](../examples/scene-animation/documents/animations/demo.json).

The scene has a unique `animation` relation to its selected document, and the animation references its scene; ordinary registration uses `metadata/documents`. Creation emits a `references` backlink and no resource bindings; older valid nonownership backlinks remain readable. Unlinked animation is ordinary data and does not execute. Invalid targets, duplicate channels, broken relations or budgets block build rather than dropping tracks.

First creation checks its own saved identity/dependencies without requiring unrelated audio/behavior/render success. Full build checks the complete scene. Scalar edits preserve raw bytes; structural track/keyframe edits rebuild only relevant arrays. Existing-document Apply is not the first-create three-file transaction.

<a id="运行与工程交付"></a>
## Runtime and project delivery

Godot uses a separate visual child layer, preserving logical movement, behavior nodes and physics geometry. Every scene visit resets time/ports: shared scene scope autoplays; instance scope waits for control. Exit stops; reentry starts a new visit. Generated engine delivery includes selected animation declarations, scripts and frozen images.

No-animation branches retain their older output. Bevy explicitly reports unsupported visual animation rather than dropping a capability. Animation projects do not participate in the current limited-control/physics replay runners. Arbitrary packed/trimmed/rotated atlas rectangles, image-switch tracks, easing curves, keyframe events, skeletal/3 D animation and blended/hierarchical state machines remain future work.

<a id="等分网格序列帧"></a>
## Equal-grid sprite frames

Use the target instance's existing scene/projection image as an equal grid, left-to-right/top-to-bottom with zero-based frames. In **Edit scene animation**, choose `spriteFrame2d`, integer columns/rows 1–64 (up to 4096 cells), integer frame 0…columns×rows−1 and fixed `step` interpolation. First use explicitly upgrades schema 1→2 after full review; removing it does not downgrade. Creation still starts with schema 1 visual tracks.

```json
{
  "id":"12121212-1212-4212-8212-121212121212",
  "instanceId":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1",
  "property":"spriteFrame2d", "interpolation":"step",
  "grid":{"columns":2,"rows":2},
  "keyframes":[{"atSeconds":0,"value":0},{"atSeconds":0.5,"value":1},{"atSeconds":1,"value":3}]
}
```

The grid references no new asset/path and uses the target's current image even after replacement. Multiple instances sharing an image have separate frame state; logical size, labels, behavior and collisions do not change. Preview Stop restores the original whole-image static visual.

Actual scene preview uses normalized crop coordinates. Decode demand includes logical actor dimensions×grid dimensions and merges shared needs:16 M pixels total, maximum axis 16384. Budget failure uses missing-image feedback without blocking other images. Tint cache≤32 MiB total/16 MiB per item, with large static tint downsampling. Formal plans require `animation.sprite2d`; Bevy rejects it.

<a id="行为控制项目动画"></a>
## Control project animation from behaviors

Save scene animation and a project assembly, then create/save **Godot / Project animation controls** and explicitly bind it to an instance. Optional `command` is `play/pause/stop/seek`; `time_seconds` supplies seek time. The binding's `viento_project` port already identifies the selected animation target.

| Method | Meaning |
| --- | --- |
| `play_animation()` |continue current position; replay a finished nonlooping range from 0|
| `pause_animation()` |retain visual and position|
| `stop_animation()` |stop at local 0, retain selected clip, show start sample|
| `seek_animation(seconds)` |seek then pause in the selected range; looping end wraps to 0|

True means accepted into the bounded queue, not executed. A safe point processes events, audio, animation, then switch/finish. Only executed commands produce receipts. Limits are 256 accepted commands/run and 64 pending. Missing animation, invalid time or budget failures produce source diagnostics and stop queue execution. Exit invalidates old ports. `scene` targets one shared player; `instance` targets the binding's own declared tracks.

Command observations are snapshots at execution, not live playheads. Source buttons separately identify frozen control binding, animation and clip. Direct single-scene scripts do not acquire project ports. [Project runtime](PROJECT_ASSEMBLY.md), [protocol selection](PROJECT_BUILD.md#当前项目协议选择).

<a id="命名动画片段"></a>
## Named animation clips

Add clips with stable UUID, trimmed name, start/end and independent loop. Clips share tracks/images and define windows, not copied keyframes. Name length is 1–128 Unicode code points without ASCII controls; `0≤startSeconds<endSeconds≤durationSeconds`. Up to 32 clips may overlap or the list may be empty. First use upgrades older documents to schema 3; schema 4 preserves scope. Deletion keeps the current version/empty list.

The form and saved preview select full animation or a clip, pause at its local 0, and sample original curves even at non-keyframe boundaries. Shortening duration cannot silently clip windows. Ordinary review/apply/save remains required. Behavior helpers can explicitly choose clip UUIDs by name.

`select_animation_clip(id)` selects and pauses at local 0; no argument restores full animation. Subsequent play/pause/stop/seek acts on that choice. Each visit defaults to full animation; shared scope autoplays, instance scope waits. Invalid/deleted/foreign IDs or out-of-range seek fail rather than guessing by name. A same-frame select→seek→play executes in order. IDs in ordinary parameters remain strings, with no automatic delete migration.

Clip sources/results are independently inspectable. `animation.clips2d` maps schema 3 to animation subplan 2 and schema 4 to subplan 3. [Clip acceptance](test-results/scene-animation-clips/README.md).

<a id="用项目事件触发动画片段"></a>
## Trigger clips from project events

Create/save/link **Godot / Event animation clip** (`godot-project-animation-event`). Optional `event_name` defaults `checkpoint` (empty disables subscription); `clip_id` empty means full animation, otherwise explicitly choose a saved same-scene UUID. Another behavior must publish after subscriptions are established.

The callback queues select then play, restarting at local 0 each matching event. `_ready()` only subscribes: it does not override shared autoplay or start instance playback. Payload is a valid scalar but ignored by this starter; author filtering needs distinct names or edited source. Callback true means both requests were accepted, not played/completed.

It requires subscribe/unsubscribe/select/play methods even for an empty clip ID, cancels its visit-local subscription on exit, and does not add a state machine, debounce or buffer. Each event costs two existing animation requests: at most 32 such triggers fit an otherwise empty 64-pending batch. Multiple listeners targeting one player execute in order; the last choice determines its range. [Event animation evidence](test-results/project-event-animation/README.md).

<a id="查看动画片段使用位置"></a>
## Find named clip usage

**Show usage** on a clip lists exact full-UUID string parameters in that scene's linked **saved** behavior document, with binding/instance/parameter identity. **View parameter source** opens an in-panel read-only saved snapshot with the exact value selected; refresh is explicit.

Lookup does not change the form, approval, source draft or playback. Late/failed/source-changed requests cannot populate another session. It does not inspect scripts, other scenes, dirty behavior drafts or dynamic strings, and no result proves nonuse. Deletion remains explicit and does not repair/protect references. [Usage evidence](test-results/scene-animation-usage/README.md).

<a id="动画自然完成与片段衔接"></a>
## Natural completion and clip chaining

Save/link **Godot / Chain clip after animation completion**, using optional string `finished_clip_id` (empty full animation) and `next_clip_id` (empty full animation). It subscribes but does not start the first clip. In instance scope, initiating and chaining behaviors must target the same instance.

Natural completion occurs once when a **playing nonlooping range actually reaches its end**; replay can complete again. Select/stop/manual seek-to-end is not completion; loops never complete. Recorded scene time is when completion was observed, not a guaranteed theoretical callback instant.

`subscribe_animation_completed(callback)` / `unsubscribe_animation_completed(token)` use visit/binding-local tokens. Callback receives clip UUID or `null` for full range and synchronously returns true to acknowledge processing. Completion is recorded before safe-point delivery. Same-target replacement command, scene exit/finish, released receiver or unsubscribe can mark delivery skipped without fabricating success. A command arriving after the clock reached the end can preserve the completion fact while suppressing stale chaining. Protocol 11 uses the target command anchor rather than other instances' commands.

Limits/run:320 completion facts, 64 pending completion deliveries, 1024 receiver deliveries, 64 active subscriptions and 1024 lifetime tokens. Chaining still costs select+play under 256 total/64 pending command limits; it is not infinite autoplay. Completion observations have their own frozen sources and handled/skipped state. Old direct-scene/no-project ports do not subscribe. [Current protocol table](PROJECT_BUILD.md#当前项目协议选择).

<a id="从状态表生成动画脚本"></a>
## Generate an animation state-table script

In **New script → Godot / Animation state table**, configure 1–16 states, an explicit initial state and 0–64 event/natural-completion transitions. Keys match lowercase letter followed by lowercase letters/digits/underscore, up to 32 characters. Each state creates a text parameter `clip_<key>`. Rename preserves local transition references; deleting a referenced state leaves an error for explicit repair.

Use at most 32 distinct valid project event names. Default mode permits one transition for each source state/event and one completion transition per source. Unmatched triggers retain state; a self-transition replays. The table creates no input mapping, attack lock, previous-state stack or arbitrary expression.

Review full generated source, create an ordinary TXT draft and Save. Explicitly link/bind it to the intended instance and configure `clip_...` via saved clip selection. Empty selects full animation; a looping clip cannot naturally complete. The controller subscribes before selecting/playing its initial state. Requests are queued: accepted state is not proof of executed animation, and failure of the second request stops the controller without rolling back the first. One shared scene player should have an explicitly chosen controller; multiple controllers on one target compete without arbitration.

Rust validates/indexes the neutral table, an independent fixed Godot emitter produces ordinary source, and GUI owns review only. [State-table evidence](test-results/animation-state-table/README.md).

<a id="重新编辑已保存的状态表"></a>
## Re-edit a saved generated state table

In an existing TXT source session, choose **Edit animation state table**. It reads the current draft, not a disk replacement. Check/regenerate shows complete before/after source; Apply changes only that draft, then ordinary Save. New unsaved script creation must first complete normal Save.

The second line `#@viento-animation-state-script ` stores a single-line declaration with schema 1, generator ID and neutral table. Recognized generators are v1 unconditional, v2 payload conditions, v3 ordered events, v4 shared-state conditions and v5 condition groups. These IDs are separate from product/runtime protocol versions.

The fixed emitter must reproduce **every source byte** before table editing is admitted. Optional BOM and consistent LF/CRLF are preserved; mixed endings are not normalized automatically. Edited functions/defaults/comments/extra source or unknown versions remain ordinary TXT and are never overwritten by guessed reverse parsing. Renaming/removing states changes exported parameter names: inspect saved script usages and explicitly repair behavior parameters afterward. Existing bindings are not migrated automatically. [Re-edit evidence](test-results/animation-state-reedit/README.md).

<a id="按状态配置动画片段"></a>
## Configure clips by state

For a binding using an exactly recognized v1–v5 state script, choose **Read state clip configuration**. Pick a saved named clip per `clip_<state>` or explicitly full animation/empty. **Apply state clips to parameter table** rereads the saved animation, then updates only current-binding state parameters and appends missing ones; it does not choose playback scope or save.

Use the existing behavior Check/full review/Apply/Save sequence. Invalid/missing foreign IDs, wrong types, duplicate target parameters or exceeding 32 parameters block application while preserving input. A completion state with a looping clip warns but remains author-selectable. Ordinary/hand-edited scripts keep the generic parameter table. No continuous reference lock/delete migration is provided. [State bindings evidence](test-results/animation-state-bindings/README.md).

<a id="构建前检查状态片段绑定"></a>
## Preflight state/clip bindings before build

Saved project **Check plan** validates every state/binding of fully recognized v1–v5 scripts, including unvisited states: clip values must be empty or lowercase UUID, nonempty IDs belong to that scene, animation exists, and instance scope has tracks for that binding's instance. Loops and empty full-animation choice are legal.

Diagnostics locate the frozen behavior parameter/instance/binding, with revision-correct Unicode/BOM/CRLF ranges. Up to 256 are shown with explicit overflow feedback. This rejects definite errors before resource/tool/backend/output allocation; unknown/edited scripts retain ordinary runtime checks. It neither edits author data nor prevents old frozen-result inspection. [Preflight evidence](test-results/project-animation-preflight/README.md).

<a id="查看状态转换图"></a>
## Inspect the static transition graph

Expand **View state graph** in creation/re-editing. The valid current Rust-checked table supplies states, initial marker, event/completion arrows and separate detailed rules, including self/bidirectional/multiple edges. Text selection/field-location provides an equivalent navigation route to the scrollable graph.

Graph selection/collapse/location does not change the table or approve source. Actual edits invalidate graph/review; invalid states/references/branch ordering clear the stale graph. It does not report live runtime state, prove a clip exists, edit edges or save graph layout. [Graph evidence](test-results/animation-state-graph/README.md).

<a id="按事件载荷选择转换"></a>
## Select transitions by event payload

For an event rule, choose a single **Event payload** condition with explicit type/operator/value. Boolean/string support equals/not-equals; finite numbers of absolute value≤1 e 9 also support ordered comparisons. Strings are valid Unicode≤4096 UTF-8 bytes and may be empty.

Comparison is strictly typed: false, 0 and `"0"` differ. Missing/type mismatch never matches, including not-equals. Integers/floats share exact double numeric comparison; negative zero equals zero. Incomplete/blank number input is not zero. Completion rules accept no condition. Switching modes retains local hidden input without adding it to completion source.

Payload conditions use v2 when neither later condition feature applies; removing the last condition can explicitly regenerate/review/save v1. Conditional declaration≤32 KiB and full generated source≤64 KiB; numeric comparison values conservatively count 32 bytes each. Optional core absence cannot silently drop conditions. Embedded NUL may be preserved in neutral/core data but Godot string construction/decoding is not guaranteed lossless; manual trial is not a native round-trip guarantee. [Condition evidence](test-results/animation-state-conditions/README.md).

<a id="按顺序匹配事件分支"></a>
## Match event branches in order

Explicit **First matching event branch** sets `eventSelection: "firstMatch"`. Rules for the same source/event are tested in table order; first matching wins, no match retains state. One optional unconditional fallback must be last within that group. Type mismatch continues to later branches. Completion still permits only one rule per source.

Move up/down retains state references/row identity and invalidates source approval. Disabling ordered mode keeps input and requires explicitly resolving duplicate events. Ordered mode remains generator v3 even when no duplicate/condition/transition exists, unless a later condition generator is needed. It is not silently reverted to default semantics. Budgets and exact-source re-edit admission remain. [Ordered branch evidence](test-results/animation-state-branches/README.md).

<a id="查看运行后的动画状态快照"></a>
## Inspect runtime exit-state snapshots

After a run, the independent animation-state snapshot records actual controller fields sampled at a scene-visit exit: accepted state, inactive controller or unavailable/freed instance. It is not a live graph, command inference or selected historical moment. Cancellation/timeout/forced termination may have no exit sample; display unavailable instead of manufacturing one.

Recognized generated scripts can be wrapped without changing author source. Protocol history and the current scene/instance selection remain in [Build](PROJECT_BUILD.md#当前项目协议选择); ordinary scene animation/no-animation projects retain their respective branches. Rebuilding updates outputs, not author files or installed applications.

<a id="查看每次成功进入状态的记录"></a>
## Inspect every successful state entry

Validated wrapper source records only after the original entry method successfully returns. Each entry retains global sequence, scene visit, binding/instance/controller and accepted state. Handwritten/modified scripts are not automatically wrapped. Project-wide successful-entry limit is 128, with explicit failure rather than truncation/overwrite.

Exit snapshots remain separate: the last entered state does not prove the controller stayed active afterward. Forced exit may retain entries without a final snapshot. Protocol 9 entries have no trigger provenance;10/11 add it below. Existing source/port formats are not migrated. [Entry evidence](test-results/project-animation-state-entries/README.md).

<a id="按控制器回看运行记录"></a>
## Review a controller's run history

**Review this controller** groups that binding/instance within one scene visit, preserving its complete entry order independently of main-list search. Valid appended data/language changes retain selection; switching runs or invalid/replaced records revokes stale selection. Closing review does not cancel execution or edit the project.

The independent exit snapshot is the last actual sample, not the controller state at each selected entry. No failed-branch/condition evaluations or live-breakpoint claims are inferred. Source actions use revision and dirty-draft guards. [Controller review evidence](test-results/project-animation-state-review/README.md).

<a id="按项目共享状态选择转换"></a>
## Select transitions by project shared state

Choose a scalar condition source **Project shared state**, with a valid case-sensitive key: ASCII letter first, then letters/digits/underscore/dot/hyphen, up to 64; reserved constructor/prototype/__proto__ names are rejected. Other behaviors maintain it through existing `write_state`/`erase_state`.

Read occurs at **event callback execution**, not publication. Published payload is frozen, but an immediate state write before queued delivery can change the compared shared value. A key changing alone triggers no transition. Missing/wrong-type values never match, including not-equals; false/zero/empty string remain valid. Shared-state numeric/string/strict comparison limits match payload conditions.

Generator v4 preserves the clip parameter interface; conditions do not become new behavior parameters. Completion has no condition. Runtime observation does not capture each condition result or failed branch, so an exit snapshot cannot explain why a rule failed. [Shared state](PROJECT_SHARED_STATE.md), [condition evidence](test-results/animation-shared-state-conditions/README.md).

<a id="组合多个转换条件"></a>
## Combine transition conditions

Choose **All** or **Any**, with 1–8 ordered scalar payload/shared-state comparisons. Conditions can move/delete; empty groups retain local input but cannot generate source. Groups are flat, not nested expressions, and completion rules remain unconditional.

All stops at the first mismatch; Any at the first match. Missing/type mismatches follow strict existing semantics. Generator v5 preserves existing clip parameters and exact re-edit rules; previous v1–v4 remain separately recognized. Runtime histories do not invent per-item results. [Group evidence](test-results/animation-condition-groups/README.md).

<a id="查看状态进入的触发来源"></a>
## Inspect the actual trigger for a state entry

Protocol 10/11 entry records retain the real entry source: initial startup, a particular delivered project event, or a particular animation-completion notification. Associations use actual subscription/sequence/visit identity, so same-name or same-frame events and multiple bindings remain distinct. False/zero/empty payloads are displayed as values. Protocol 9 shows **source not recorded**, never a guessed cause.

Controller review can compare a successful entry with that exact event/completion; an earlier rejected event is not substituted. The observer does not expose every failed condition or identify an unrecorded branch. Fully recognized shared-scene controllers select protocol 10/inventory 11; explicit instance projects use 11/12, while ordinary shared animation/no-animation branches retain 7/4. Current adapter selection remains centralized. [Trigger evidence](test-results/animation-entry-triggers/README.md), [event review](PROJECT_EVENTS.md#按事件回看投递与动画进入).

<a id="手动试算事件分支"></a>
## Manually try an event branch

In **State trial**, choose an assumed current state, event name/payload and fixed shared-state samples (default missing). **Try this event** uses the current Rust rules to show candidate/comparison/selection, including short-circuit **not evaluated** entries. A valid unconfigured event simply has no candidate. Field-location returns to the relevant rule.

Samples are transient and separate from the author table, source review and Save. Changed samples/table/order/capabilities invalidate results; invalid tables retain inputs but cannot run. It does not execute scripts, publish events, read live state or prove actual state entry/playback. Real callbacks may read different shared values, and native NUL representation has its own limitations. [Manual event trial](test-results/animation-state-event-preview/README.md).

<a id="连续试算事件与完成转换"></a>
## Try a sequence of events and completions

After inspecting a trial, **Record and continue** stores input/predicted result and sets the next assumed state. A trial alone never advances. No-match and self-transition remain distinct recorded steps. Completion mode assumes the active controller's selected clip actually completed and notification arrived; it cannot derive looping/binding/playhead facts from the state table.

History retains read-only comparisons. **Undo last step** restores prior raw sample input/state; clear/manual state switch begins another sequence. Editing the actual table clears the old path; collapsing retains it, reopening/reset/source switch clears the session. Limits:32 steps, 64 KiB normalized input, 256 KiB raw undo buffers including hidden incomplete input. Each sample is bounded to 64 shared keys/16 KiB shared values and existing scalar limits. No automatic script state writes, cascades or entry failures are simulated. [Sequence evidence](test-results/animation-state-trial-sequence/README.md).

<a id="保存与重跑手动试算用例"></a>
## Export and rerun a manual trial case

**Export current path JSON** downloads adopted steps and predicted target/transition as manual expectations; hidden inputs/unadopted results are excluded. It does not register or save author source. Import loads a separate case without running or replacing the current manual path. **Rerun on current table** proceeds with current predictions, stops at the first mismatch and marks later steps unrun.

The `viento.animation-state-trial-case` v1 contains `initialStateKey` and 1–32 `{input,expected}` steps. Expected state and `transition` distinguish self-transition from no-match but not two successful branches to the same target. Unknown/duplicate/extra fields, incomplete input, contradictory no-transition expectations,>64 KiB normalized input or>128 KiB file are rejected. A missing initial state is an error; removed expected targets may remain to expose changed rules.

```json
{
  "format":"viento.animation-state-trial-case", "version":1,
  "initialStateKey":"idle",
  "steps":[{
    "input":{"kind":"event","event":{"name":"unconfigured","value":false},"projectState":[]},
    "expected":{"stateKey":"idle","transition":false}
  }]
}
```

Table changes clear rerun results but retain the loaded case. Cancel/invalid read preserves the earlier case; clear-loaded affects only that area. Close/reset/source switch clears local loaded state, not downloaded files. Completion steps still assume delivery and shared samples do not inherit automatically. Passing manual expectations is not real event/animation execution. [Case evidence](test-results/animation-state-trial-case/README.md).

<a id="在-studio-内编辑试算用例"></a>
## Edit a trial case inside Studio

**Create case from current path** or **Edit case JSON** opens an independent JSON draft. Edit initial state/inputs/expectations, **Check JSON**, then explicitly **Apply case** to replace the loaded in-memory case. Typing after Check revokes apply; invalid/extra/over-budget data retains the old loaded case and edited text. Cancel preserves the earlier case/results. Apply does not rerun or update expected values from observed predictions.

**Export loaded case JSON** saves the applied case; it differs from exporting the current manual path. No imported file is overwritten automatically. While editing, competing import/create/clear/run/export actions are disabled. Collapse retains JSON but revokes Check; actual author-table edits do not discard the independent case draft. Close/reset/source change clears it. Escape cancels this editor first except during IME composition; language changes retain input/focus/selection. Raw UTF-8 bytes are counted without truncation against 128 KiB. [Case editor evidence](test-results/animation-state-trial-case-editor/README.md).

<a id="按动画目标回看运行记录"></a>
## Review an animation target's runtime records

For protocol 11 observations, **Review animation target** groups commands and completions by explicit scene/instance target within a visit. It includes only targets with actual records, not inferred silent instances. Scene-scope targets also work inside mixed protocol 11 projects.

Commands and completion lists retain their own original global sequences; they are not merged into guessed execution order. A completion callback handled receipt does not prove subsequently queued commands executed. Shared autoplay can complete without commands, producing target anchor 0. These are captured histories, not live playheads, rewind or replay.

Main-list filters do not crop target history. New run/invalid records/source replacement clears stale selection, and asynchronous source reads are revoked on target/visit/draft/close changes. Older protocols retain their older observation lists without invented targets. [Target review evidence](test-results/project-animation-target-review/README.md).
