# Scene instance behaviors

English is the maintained documentation language. The [retained Chinese reference](SCENE_BEHAVIORS.zh-CN.md) preserves the exact preceding guide; earlier iteration notes remain in [history](history/scene-behaviors-2026-10-25.md).

The workflow is **save TXT → bind to scene instances → edit parameters/signals → build/run → inspect frozen provenance**. See [Status](STATUS.md) for version and installation coverage.

Behavior declarations are independent registered JSON; source is ordinary registered TXT. Neither is embedded in OC definitions or Scene2D actors. Explicit behaviors in Scene2D v2/v3 use plan/runtime 3; behavior-free scenes retain plan/runtime 1/2. Godot/GDScript and Bevy/Rust share declaration editing but use distinct execution adapters. Selecting a declaration backend never switches the host or translates code.

Godot assembly behaviors may use [navigation](PROJECT_ASSEMBLY.md#switch-scenes-at-runtime), [state](PROJECT_SHARED_STATE.md), [events](PROJECT_EVENTS.md), [audio](PROJECT_AUDIO_CONTROLS.md), [animation](SCENE_ANIMATION.md), [restart](SCENE_RESTART.md), [pause](PROJECT_PAUSE.md), and [menus](PROJECT_MENU.md). Visit-local project ports are not injected into standalone scene runs. See [protocol selection](PROJECT_BUILD.md#current-project-protocol-selection) and [Bevy limits](BEVY_BACKEND.md).

<a id="内置脚本创建"></a>
## Create scripts in Studio

Choose **New script**, a starter, an existing project document type, and a `.txt` path under the document root. Review the complete source, **Create script draft**, edit normally, then **Save** to create/register it. No dedicated `script` type or execution toolchain is required. Ordinary save handles path conflicts and preserves a failed draft. A busy host, another creation, or unsaved source must be resolved first. Cancel writes nothing; changed session/root/type catalog requires reopening.

Starter text changes only the new draft, not type templates, bindings, parameters, event mappings, or metadata links. The separate `org.viento.scripts` module exposes `authoring.script`; creation/editing does not execute or infer arbitrary source, provide LSP, or compile Rust. Explicit backend build/run does that.

| Starter family | Contract and next author step |
| --- | --- |
| Godot empty Node / parameters and signals | `extends Node`; sample uses `checkpoint`, `amount`, `arrived`; explicitly configure binding |
| Bevy Rust empty / parameters and signals | `ready` returning `Result`; typed sample described below |
| Bevy Rust fixed-step movement | Explicit registration, `velocity_x`/`velocity_y`, mapped `moved` signal |
| Godot scene switching | `target_scene_id`, project-only ready-time navigation; use action/event variants to wait |
| Godot shared state | Increments `visit_count` on ready; state starts fresh each project run |
| Godot project event | Subscribes `checkpoint`, deferred publication, writes `last_event`; visit exit revokes subscription |
| Godot event audio | Subscribes `sound`, explicit local `track_id`, requests play/stop; no automatic track/binding |
| Godot event animation clip | `event_name` defaults `checkpoint`; empty disables subscription; selects `clip_id` then plays on event; empty clip means full animation |
| Godot animation completion chaining | `finished_clip_id` and `next_clip_id`, empty means full animation; acts on natural completion only |
| Godot animation state table | Separate table generates reviewed ordinary TXT; exact version/source match allows later table editing |
| Godot physics sensors / occupancy | Per-body enter/exit or first-occupied/last-vacant events; occupancy payload is sensor instance UUID |
| Godot character takeoff/landing / project-event sound | Real motion events, optional instance filter, animation/audio wiring |
| Godot character movement contacts | Blocking-set changes for stop/slide or gravity characters; payload is other instance UUID; not geometric-separation or sensor events |
| Godot platform endpoints | Horizontal/vertical platform; `origin_event`/`destination_event`, empty disables one; platform UUID payload, at most one per endpoint/project step, no initial event |
| Godot event-controlled platform | Explicit `initial_running`, event requests, optional player UUID filter; next-physics-step semantics |
| Godot character motion intent | Gravity character with `controls: none`; action parameters and visit-local requests, actual solver determines movement/jump |
| Godot planar motion intent | No-gravity character with `controls: none`; four explicit actions, normal stop/slide solver |
| Godot one-way drop-through | Gravity character, rising edge of `drop_action` (default `ui_down`), own port rather than node/collision-layer edits |
| [Godot character health and damage](#character-health-and-recovery) | One character, one session state key, targeted damage and separate hurt and depletion events |
| [Godot checkpoint, fall recovery and finish](#author-a-platformer-course) | One gravity character per binding, one checkpoint, a separate respawn point, a fall line and a finish area |
| Godot retry / same-scene restart / pause / menu | Exact official source has explicit parameter helpers; see below and dedicated guides |

Project-only starters return safely outside projects. Event-animation ready does not publish/play; whole-scene autoplay and explicit instance initial-stop remain separate. It unsubscribes on exit and does nothing on old ports without clip selection. Animation completion does not mean a loop, manual seek, or stop completed naturally. Motion requests during pause are refused; accepted requests wait for a resumed project step or are discarded with the binding. See [Physics](SCENE_PHYSICS2D.md), [Animation](SCENE_ANIMATION.md), [Events](PROJECT_EVENTS.md), and [script-authoring evidence](test-results/script-authoring/).

## Author a platformer course

[Import the playable Sky Crossing workspace](test-results/platformer-course/Sky%20Crossing.viento.zip) to try the complete route. To author it yourself, begin with the [motion-only scene](SCENE_PHYSICS2D.md#build-a-crossing-from-blank). Use a project assembly with Godot. The script relies on the project's state, restart and pause services.

1. Choose **New script → Godot / Checkpoint, fall recovery and finish**. Review and save the ordinary TXT draft as `documents/scripts/course.txt`.
2. Open **Build and run**, select the saved scene and choose **Add scene behavior**. Use Godot/GDScript and bind the script to the **Runner** instance. If the scene already has behaviors, [edit the existing list](#edit-existing-behavior-bindings).
3. Choose **Fill missing parameters**. In the typed parameter editor load `spawn_x`, enter `296` and apply the value to the draft. Review the complete behavior and its relations again, then save.
4. Review the assembly, build it and open the game window. Walk left off the ground before activating the checkpoint to test the original start. Walk right through the flag and off the edge to test the second spawn. Jump right onto the moving platform. Jump again as it approaches the finish.

| Parameter | Example | Meaning |
| --- | --- | --- |
| `checkpoint_x`, `checkpoint_y` | 292, 420 | Center of the activation area |
| `spawn_x`, `spawn_y` | 296, 398 | Player center on the first frame after a checkpoint death. The starter defaults to X = 300. Place the point clear of solids and over safe ground. |
| `fall_y` | 580 | Death occurs when the actor center reaches or crosses this Y coordinate. Positive Y points down. |
| `finish_x`, `finish_y` | 760, 292 | Center of the finish area |
| `zone_width`, `zone_height` | 88, 136 | Full width and height of each trigger rectangle in scene units |
| `target_scene_id` | empty | Show the result and pause here. Escape closes the session. To advance instead, [fill this String by member name](#connect-named-references-during-first-creation) with another scene in this assembly. |

The script sweeps the actor center between consecutive physics positions. A player can enter the finish directly. The checkpoint changes the respawn location and is optional to reach the finish. Each activation, death, respawn and completion publishes `course.checkpoint`, `course.death`, `course.respawn` or `course.complete` respectively. The payload is the player instance ID. Other behaviors may subscribe to these ordinary [project events](PROJECT_EVENTS.md).

A death restarts the **whole scene**. New bodies reset velocity and contacts, and platforms restart their travel. State keys under `course.<bindingId>.` keep the checkpoint, death count, one-use respawn request and completion flag separate per binding. The next visit consumes the request once. Entering after completion clears that binding's prior run. The host still enforces the session visit budget. Closing the session clears this state.

The official script supports one checkpoint per player binding. Review checks the gravity character, duplicate bindings, positive zone sizes, separated areas, fall line and destination. It cannot guarantee a safe landing on moving geometry. The parameter helper accepts the original text with optional BOM and uniform CRLF. Source-specific build checks rely on the exact original LF text. Editing the TXT makes it an ordinary custom script. Keep an original copy for comparison.

[Editor and native checks](test-results/platformer-course/README.md) · [Control the same draft with Lese](LESELANG_CONTROL.md#platformer-course-parameters)

To carry the checkpoint and fall count into another hosted session, add the [optional save companion](SECOND_2D_GAME.md#add-optional-checkpoint-saves) to this same character. The [profile plan](LESELANG_CONTROL.md#plan-a-saved-checkpoint) uses the saved course binding. Preserve that identity when editing the level.

## Character health and recovery

[Import Sky Crossing – Second Chance](test-results/menu-recovery-order/Sky%20Crossing%20-%20Second%20Chance.viento.zip) for a working two-scene example or [create it from Blank](SECOND_2D_GAME.md). Open the assembly in **Build and run**. Walk right onto the spikes, wait, then walk through the checkpoint and back. Press Enter to retry. To avoid the first hit, jump over the spikes with Space.

### Connect a character and a hazard

1. Add a character body to the player. Either planar movement or platformer movement works. Use **New script → Godot / Character health and damage** and save the TXT. Bind it to the player in a Godot project assembly. Fill the six defaults and review the binding. In the sample, `max_health` is 2.
2. Place a sensor on the hazard and include the character's layer in its mask. Bind `godot-physics-sensor` to that sensor. Set `entered_event` to `hazard.entered` and leave `exited_event` empty. The sensor sends the entering instance ID once per entry. Standing still does no further damage.
3. Build the **assembly** so the scripts can use project state and events. One controller accepts only its own instance ID. Each accepted hit subtracts `damage` and clamps the result at zero. The controller publishes the hurt event after the write. On a lethal hit it also publishes the depleted event. Further hits at zero do nothing.

| Parameter | Default | How to choose it |
| --- | --- | --- |
| `health_key` | `health` | Use a different key for each character in the scene. The same key carries state across visits and scenes. |
| `max_health` | 3 | Initial value when the key is absent. Set the same maximum on the HUD bar. |
| `damage` | 1 | Amount per hit. Both numeric settings accept whole numbers from 1 to 1,000,000. |
| `damage_event` | `hazard.entered` | Match the sensor's entry event. Several hazards may share it. |
| `hurt_event` | `health.hurt` | Use for feedback on each hit, including the last. |
| `depleted_event` | `health.depleted` | Use for a transition to a loss scene. |

Choose three different event names. Keys and names start with an ASCII letter and allow letters, digits, dots, underscores and hyphens up to 64 characters. The script checks the current value on every hit, so a separate healing behavior can write the same key. Only a whole number from zero through the maximum is valid. Closing the session clears this state.

### Show damage and offer a retry

- Bind a HUD label and bar to the same state key. Use zero as the lower bound and the character maximum as the upper bound.
- Give an effect track to `godot-project-event-audio`. Set `event_name` to the hurt event, `track_id` to the track and `instance_id` to the player.
- Bind `godot-project-animation-event` to the player and choose the hurt event and a short instance clip. Use distinct hurt event names for different players. This animation subscriber listens by name and does not filter the payload. A loss transition can interrupt the last clip.
- Bind `godot-event-scene-switch` to the depleted event. Set `payload_filter` to the player ID and `target_scene_id` to the loss scene in this assembly. Add a scene menu there with **Retry** targeting the level and **Finish** to exit.

**Retry must restore health explicitly.** Re-entering a scene preserves partial health and zero. In the menu's [character recovery controls](PROJECT_MENU.md#configure-character-recovery), choose the character and restore full health. Choose both options to use the [course checkpoint](#author-a-platformer-course) as well. For a two-point character with the default key, the resulting values are `{"health":2,"course.<bindingId>.revive":true}`. Studio fills in the course binding ID. The next visit consumes that flag and uses the active checkpoint or original start. Falling alone preserves existing health.

For action-based retry and restart, [edit the individual reset values](#edit-retry-and-restart-values). Their default health value is 100. Assembly review flags a reset outside the target character's range and points to the responsible parameter, including menu `items_json`. Omitted keys retain their prior values. Review also checks character identity, key collisions and parameter types. Starter-specific checks use the exact original LF script. Parameter discovery additionally accepts a BOM and uniform CRLF.

[Windowed checks and limitations](test-results/character-health/README.md) · [Edit the same draft through Lese](LESELANG_CONTROL.md#character-health-parameters)

<a id="原文缩进编辑"></a>
## Indentation

Source tooling supports tabs, two spaces, or four spaces; **Indent / Unindent** or `Ctrl/Cmd+]` / `Ctrl/Cmd+[` changes the current/selected lines. A selection ending at the next line's start excludes that line. Initial choice follows the first existing indentation; authors may change it. This is text assistance, not language formatting.

Tab remains focus navigation. IME composition, save/load, and open dialogs guard edits. Supported native text transactions preserve undo/redo; failure leaves source unchanged with feedback. BOM remains at the start; unchanged lines retain bytes, and changed regions use the original first line-ending style. Changes remain an ordinary draft, without added LSP/highlighting/runtime permission.

<a id="原文位置与跳转"></a>
## Source position and go to line

The source footer shows logical line/column/total lines. **Go to line** or `Ctrl/Cmd+G` positions at a requested line start and scrolls it into view. Soft wrapping does not add logical lines. Cancel/Esc restores prior selection/scroll.

Positions are one-based UTF-16 columns; most emoji span two units, and the initial BOM does not count. Reverse selections use the active end. Navigation changes no source/dirty flag/undo history. It is guarded during IME, busy, read-only, or other dialogs; changed session/text requires reopening. Gutter numbering, highlighting, and LSP remain separate work. See [Navigation evidence](test-results/source-navigation/).

<a id="原文诊断上下文"></a>
## Source diagnostic context

**Build & Run → diagnostics → Open source** retains that diagnostic beside source: explanation, source field, location status, and expandable original details. Exact ranges require matching source revisions. Old/approximate/missing locations are labeled without invented precision; wrapped targets scroll into view.

Editing marks the result as needing recheck, even after undo returns to the same bytes. Explicitly rerun/reopen diagnostics to replace it. Closing, language changes, or detail expansion do not save. Switching documents/leaving source mode clears it. This is one read-only diagnostic context, not background language checking or a project problem index. See [Diagnostic navigation evidence](test-results/source-diagnostics/).

<a id="内置行为编辑"></a>
## Edit existing behavior bindings

Open a registered valid binding JSON in source edit mode, then **Edit scene behavior** (`org.viento.scene-behaviors`, capability `scene.authoring.behaviors`). No engine needs to start.

1. Select/add/remove bindings. Existing IDs stay stable; new IDs are independent UUIDs. One instance may have multiple behaviors, and at least one binding remains.
2. Choose an instance in this scene and a registered TXT already linked to this document.
3. Add/edit/remove explicitly typed text/number/boolean parameters and script-signal → public-event mappings.
4. **Check behavior changes**, inspect complete before/after source and dependencies. Real exported types/signals are validated by the backend later.
5. **Apply to source draft → ordinary Save**. Closing/canceling does not apply unconfirmed form edits. Source, session, save-baseline, or dependency changes invalidate old review.

Scene/backend/language remain fixed. Add a script reference separately before selecting a new source. The form edits only this source draft; it does not manage metadata or execute scripts.

JSON.parse admits syntax; a bounded token index records ranges and duplicate keys. Patches locate stable bindings and preserve unchanged bindings, BOM, line endings, escapes, and number spelling. Value-only changes replace tokens; parameter/event structural edits reformat only the relevant container; binding add/remove rebuilds necessary separators. Unknown fields/future versions/duplicate keys/invalid declarations are not silently cleaned. Use source mode to repair them. See [Editing evidence](test-results/scene-behavior-authoring/summary.json) and [browser scope](test-results/scene-behavior-authoring/browser-smoke.json).

<a id="复制当前绑定到场景实例"></a>
## Copy a binding to another instance

Select a source binding, including current unsaved form parameters/events. Explicitly choose **Copy to scene instance**; repeated definitions show separate instance/definition IDs. **Copy current binding** appends a new independent binding ID and selects it, preserving script, parameter/event order, and literal UUIDs inside parameter strings. Review those parameter targets yourself, then recheck/review/apply/save.

Choosing a target alone does not dirty/revoke review; actual copying does. The 32-binding limit remains. Invalid unfinished fields stay local for later correction; unavailable target/source or ID allocation failure preserves input. Switching binding/script/instance clears the copy target, and late helpers/old buttons cannot edit its replacement. No scripts, relationships, backend, or schema are copied/migrated. See [Copy evidence](test-results/scene-behavior-binding-copy/README.md).

<a id="按名称填写成员实例与输入动作"></a>
## Fill instance, member, and action parameters by name

In **Edit scene behavior → Connect parameters by name**, **Read connection catalog**, select a reference kind and an existing String parameter, then explicitly **Fill parameter value**:

- Current-scene instances retain distinct instance IDs even when their definitions match.
- Member scenes require an explicitly selected saved assembly, even if only one exists; the inserted value is the scene object UUID.
- Input actions come only from that assembly's saved input map; the inserted value is the action name. No map means no invented defaults; backend actions such as `ui_accept` remain manually editable.

Reading/selecting/switching scope does not change values or review. Fill rechecks catalog revisions, scope, binding/script/instance/parameter ownership, then updates one String and requires normal review/save. Changing inputs during a request or closing the window invalidates late replies. Failures preserve input and review. Unsaved external drafts are excluded.

The helper never guesses semantics from `target_scene_id` or other names, modifies the build target, or creates persistent relationships. Filled values remain ordinary strings without deletion protection. Optional helper failure does not block manual editing. See [Reference-picker evidence](test-results/scene-behavior-reference-picker/README.md).

<a id="将音轨编号填入行为参数"></a>
## Fill audio track IDs

Save the scene audio declaration, open its behavior source, then **Read scene audio tracks**. Choose a declared track beside any existing text parameter and explicitly **Fill track ID**. Read/selection leaves values/review unchanged; fill requires the normal check/full-review/draft/save sequence. Number/boolean fields are not converted.

Only local stable track UUIDs are offered, with source metadata. It does not infer `track_id` semantics, inspect WAV, play audio, add relations, or protect track deletion. Unsaved audio changes are excluded. No relation yields an empty catalog; ambiguous/invalid/stale sources fail instead of returning old options. Manual parameters remain available. See [Audio-picker evidence](test-results/scene-behavior-audio-picker/README.md).

<a id="从场景首次添加行为"></a>
## Add behaviors to a scene for the first time

1. Save a Scene2D v2/v3 and registered TXT sources. In **Build & Run → Add scene behavior**, choose new JSON path/type and Godot/GDScript or Bevy/Rust matching the source.
2. Assign each binding a stable scene instance and TXT. Add/remove 1–32 bindings with at most eight distinct source documents. One script may serve many instances, and one instance may have several behaviors. Switching bindings/language retains identities and inputs.
3. Fill per-binding parameters with the typed scalar form, raw JSON or explicit recognized defaults/helpers below. Initial event mappings are empty; edit signals after creation in the behavior editor.
4. **Review new behavior** checks all binding/source identities and budgets, complete source, and deduplicated scene/script dependencies. Correct any invalid member before proceeding.
5. **Save behavior and relations** commits new source, its registration, and the original scene registration's `behavior` relation in one recoverable three-file transaction. Scene/TXT source and unrelated metadata remain unchanged.

Any existing `behavior` relation prevents a second first-create document. Edit the existing one or use separate script-reference management. Switching backend retains identities/selections but does not translate source or change the host. Option edits invalidate review. World/scene/source changes reject stale previews; recover an unfinished commit before resubmitting. Recovery freezes required scene/scripts/definitions as read-only evidence, not author rewrites.

The portable `scene-behavior-create-plan.mjs` plans already assigned identities, source, and sorted deduplicated script IDs; it owns no ID allocation, filesystem, DOM, or engine. The common validator still admits format/budgets. Backend choices do not prove compilation/signals/parameters. See [Initial creation](test-results/scene-behavior-creation/) and [Multi-binding creation](test-results/scene-behavior-multi-create/README.md).

<a id="首次创建时配置参数"></a>
## Configure parameters during first creation

Each binding has its own raw **Parameters JSON**, initially `{}`. Only strings, finite numbers, and booleans are allowed; for example `{"action_name":"pause","enabled":false,"speed":0}`. Existing name/string/32-parameter/32-KiB limits apply. Binding switches, language changes, and script round trips retain raw inputs, escapes, numeric spelling, and identities.

Recognized official course/retry/restart/pause/menu or supported generated-state sources show a **Script parameter interface**. Only **Fill missing parameters** appends missing defaults; selection/read does not fill anything, and existing values/types/unknown keys remain. Custom/modified/future sources remain editable with the generic typed form or raw JSON. Defaults do not create maps, select navigation targets, or initialize state. Actual changes invalidate review; unchanged/failed fills preserve it.

The **Typed behavior parameters** form also works with custom TXT sources that have no recognized interface. Choose **New parameter**, enter a name, select Text/Number/Boolean and a value, then **Insert parameter draft**. To change or remove an existing parameter, select it and **Load selected parameter** first. Loading does not edit JSON. Numeric input is text until it is a complete finite JSON number; an unfinished `1e-` is retained locally.

Only explicit insertion/removal changes the current binding's JSON. Other keys, escapes and numeric spelling are retained; same-value edits preserve review. Changed fragments revoke review, so review again before Save. Incomplete typed edits block Review, Save, directory refresh and the script round trip until inserted or explicitly discarded. Switching binding/script or language retains local typed inputs. **Discard current parameter form** leaves JSON unchanged; the separate discard-all action also releases drafts for removed bindings. Closing the whole creator confirms discarding unsaved input. These are in-memory forms, not crash recovery.

GUI and the two [generic Lese scalar operations](LESELANG_CONTROL.md#first-create-generic-scalar-parameters) use the same pure functions. Lese changes one complete fragment, independently of any form, and still needs the existing proposal/review/apply route to publish. See [typed scalar acceptance](test-results/behavior-scalar-authoring/README.md) for the custom-source first-Save route, actual VM equality and separate native retry/HUD check; this does not establish full game-from-blank creation.

Review all source/dependencies, then save through the same creation transaction. Unfinished numbers, duplicates, nested structures, reserved names, or excess content are not rewritten by helpers. Browser textareas display entered line endings as LF; do not claim raw CRLF entry fidelity from that behavior. See [First-create parameters](test-results/scene-behavior-create-parameters/README.md).

<a id="首次创建时按名称连接参数"></a>
## Connect named references during first creation

Prepare existing String keys with the generic typed form, manually or by explicit default fill. **Connect parameters by name → Read connection catalog** provides local instances, or saved assembly members/actions after explicit assembly selection. Choose which existing String receives the reference, then fill. The helper rechecks saved scope/source and changes one literal value only.

Read, selection, same-value, and failed actions preserve input/review. A real change requires reviewing the complete list and relationships before the creation save. Switching binding/script/instance/backend/language/session or editing JSON during a request invalidates its reply. Refresh creation source explicitly after saved-state changes; no automatic baseline adoption. Existing complete reviews enforce whole-list budgets before fill; without one, ordinary review later checks other unfinished bindings. See [First-create reference evidence](test-results/scene-behavior-create-references/README.md).

## Connect menu targets during first creation

Source 0.3.5 includes the scene-name menu helper in first behavior creation. Save the official Godot menu TXT and a project assembly containing the current scene first. Choose that script, prepare String parameters `items_json` and `display_mode: "scene"`, then **Read menu target catalog** and explicitly choose an assembly. Names, paths and full UUIDs distinguish same-name members; selection changes no text.

Choose an existing navigation button and another member, then **Fill selected button target**; or enter a unique button ID, label, `scene`/`retry` command and target, then **Append navigation button**. The helper edits only the outer `items_json` String token, retaining other parameter text and every existing nested item/initial value. Appending preserves existing order; a new retry has `values: {}`. Use the typed [menu state-value editor](PROJECT_MENU.md#edit-retry-and-restart-state-values) to enter explicit score/health overrides before the first Save; it also supports an existing restart item. It never infers resets or changes a finish/resume item into navigation. For a playable retry, [pick a character and move the button](PROJECT_MENU.md#configure-character-recovery) before review. The same controls are available when editing an existing menu.

Reads, selection, same-target and failed edits preserve review. Actual changes revoke approval and require **Review new behavior → Save behavior and relationships**. Parameter or owner changes discard the helper's old directory; read it again. Each insertion rechecks saved dependencies. Source/session/binding/script/instance/backend changes, late responses, pending review/save and replaced controls cannot publish a stale edit. Paused mode, invalid/duplicate parameters and invalid menus remain manual; the shared eight-item and scalar budgets still apply.

GUI and [Lese menu operations](LESELANG_CONTROL.md#first-create-menu-catalogs-and-pure-edits) share the same pure domain functions. Neither path creates a relation, runs a menu, or saves during fill; the ordinary first-behavior transaction remains the publisher. See [scoped acceptance](test-results/scene-behavior-create-menu/README.md); this slice is not complete game-from-blank or installed acceptance.

<a id="首次创建时选择音轨"></a>
## Select tracks during first creation

Save scene audio and TXT first. In first-create parameters, prepare an existing String, **Read scene audio tracks**, select a declared track and target parameter, then **Fill track ID**. Order, kind, track UUID, asset UUID, and source distinguish tracks, including two using one asset. Recheck source before replacement. Real changes require full review; reading/selecting/unchanged/failed fill preserves it.

This creates no track, parameter, relation, playback grant, or deletion protection. It reads declarations rather than asset bytes. Empty/invalid/unavailable audio leaves manual JSON and other helpers usable. Ownership and total-budget checks match named helpers. See [First-create audio evidence](test-results/scene-behavior-create-audio/README.md).

<a id="首次创建时选择动画片段"></a>
## Select animation clips during first creation

Save named clips and their explicit scene relation first. Prepare an existing String parameter, **Read animation clips**, explicitly choose clip/target, then **Fill animation clip ID**. Catalog order, names, seconds, loop, UUIDs, and source revisions distinguish even same-name clips. Only the chosen String token changes; other raw source is preserved. Recheck/review/save through the same transaction.

The catalog is bound to saved World, scene object/source, and animation revisions. First-create and existing-behavior catalogs use different private capture brands; copied/serialized data cannot impersonate capture. Late responses lose ownership when binding/instance/script/backend/session/input changes. Valid schema 1/2 or empty schema 3/4 produces no synthetic clips or migration; invalid declarations, missing validation, or bad JSON leave manual editing available. No images, playback, full build, hidden references, or deletion protection are involved.

The same declaration projection/String patch powers [Lese animation fill](LESELANG_CONTROL.md#animation-catalogs-and-first-behavior-creation); proposals still need separate grants and explicit apply. See [Slice evidence](test-results/scene-behavior-create-animation/README.md) and [0.3.2 checks](test-results/release-0.3.2/README.md). Crystal Courtyard has no named clips, so this independent test does not imply full-game clip coverage.

<a id="管理已有行为"></a>
## Manage script references

Save/register TXT normally, select the saved scene in Build & Run, then **Manage existing behavior**. Inspect its unique behavior source, linked scripts, and binding usage. Select an unlinked TXT, review, and **Save reference**. Existing `relation.add` appends only `references` in the behavior registration; source, scripts, bindings, and scene registration stay unchanged. Reload to confirm, then open the behavior source and edit bindings separately.

Candidates are registered readable UTF-8 TXT, at most 64 KiB each, 256 candidates. Used bindings still allow only eight distinct sources. Existing non-`part-of` reference kinds count as dependencies; ownership alone does not. Unused linked scripts may remain.

Missing behavior yields an empty state and first-create route; multiple relations, missing/mismatched/invalid targets stop management without guessing. Source/session checks apply to reading/review/save/navigation. Unknown saves need inspection before retry. Canceling a selection does not undo a saved reference. Removal, scene/backend/language migration, and code execution are not provided. See [Reference-management evidence](test-results/scene-behavior-links/README.md).

<a id="试用"></a>
## Try the two-instance example

Copy [the example](../examples/scene-behaviors/README.md) to a temporary project. Check/build/headless-test its two bindings and shared source: `east / 40`, `west / 20`, with two independent checkpoint events. Static geometry preview does not validate or execute bindings, so it can succeed when behavior build fails.

```sh
node scripts/project-build.mjs --root /tmp/my-behavior-project --scene documents/scenes/demo.json
node scripts/project-build.mjs --command build --root /tmp/my-behavior-project --scene documents/scenes/demo.json --godot /absolute/path/to/Godot --output /tmp/my-behavior-build
node scripts/project-build.mjs --command run --build /tmp/my-behavior-build --godot /absolute/path/to/Godot
```

Output must not already exist and must be outside source/asset roots. Rebuild saved changes. Run uses frozen output and honors unsaved-draft guards.

<a id="作者文件与登记"></a>
## Author documents and registrations

Scene, binding document, and each source have stable document UUIDs. One scene `kind: "behavior"` relation selects the declaration. Its non-ownership references declare the scene and every used script. Source IDs and registered edges must agree.

```json
{
  "format": "viento-scene-behaviors",
  "schemaVersion": 1,
  "sceneObjectId": "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  "bindings": [{
    "bindingId": "99999999-9999-4999-8999-999999999991",
    "instanceId": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1",
    "implementation": {
      "backendId": "org.viento.godot4",
      "language": "gdscript",
      "sourceObjectId": "ffffffff-ffff-4fff-8fff-ffffffffffff"
    },
    "parameters": { "checkpoint": "east", "amount": 40 },
    "events": [{ "signal": "arrived", "event": "checkpoint" }]
  }]
}
```

One document uses one backend/language. Instance IDs must belong to the scene; binding IDs are unique, and multiple bindings may target the same instance.

| Item | Limit |
| --- | --- |
| Declaration | 32 KiB, 1–32 bindings, eight distinct sources |
| Source | 64 KiB each, 512 KiB total |
| Per binding | 32 named parameters, eight signal mappings |
| Parameters | ASCII identifiers; booleans, finite numbers, strings ≤4096 UTF-16 units; integers within JS safe range |

No arrays, dictionaries, arbitrary Variants, implicit conversions, or host paths. Ordinary saving/full backup may retain incomplete source; builds/selected packages validate complete declarations/closure. TXT source registration is required; engine `.gd` or cache files do not belong in author assets.

<a id="godot-实现与事件"></a>
## Godot execution and events

Exact TXT bytes become `behaviors/<source UUID>.gd`:

```gdscript
extends Node
signal arrived(checkpoint: String, amount: float)
@export var checkpoint: String = "dock"
@export var amount: float = 0.0
func _ready() -> void:
    arrived.emit(checkpoint, amount)
```

Godot compiles source, reads the script's own exported property/signal metadata, checks types, sets parameters, connects events, and adds an independent Node to the instance. Construction must take no arguments. Parameters cannot target built-in Node properties such as `name`/`script`. Integers can fill float exports; fractions cannot fill integer exports.

Mapped signals carry at most four typed scalars. A runtime 3 behavior event includes frozen `bindingId`, `instanceId`, `objectId`, declared event `name`, and `arguments`. Signal payload cannot change provenance; readers reject unknown identities/aliases/types and events before ready/after finish.

Author code executes with the current user's process/engine permissions. A separate process is not a sandbox. There is no cross-engine translation, arbitrary-method RPC, hot reload, or implied general state machine. Missing backend/language capability rejects builds.

<a id="bevy-rust-实现与事件"></a>
## Bevy Rust execution and events

`org.viento.bevy-rust` uses behavior schema 1 and plan/runtime 3. Exact TXT becomes `src/behaviors/b_<UUID with underscores>.rs`; each binding receives one `ready` call:

```rust
use crate::runtime::BehaviorContext;
pub fn ready(ctx: &mut BehaviorContext) -> Result<(), String> {
    let checkpoint = ctx.string("checkpoint")?.to_owned();
    let amount = ctx.number("amount")?;
    ctx.emit("arrived", vec![checkpoint.into(), amount.into()])?;
    Ok(())
}
```

Declare text `checkpoint`, numeric `amount`, and the `arrived` event mapping explicitly. `string`/`number`/`boolean` return typed errors for missing/mismatched values. Own borrowed strings before emitting. Signal mapping and existing identity/count/scalar checks apply.

The Linux channel is untextured and headless: ready callbacks, explicit bounded fixed-step self-position, and smoke only. No images, window, control replay, hot reload, 3D, or assembly. Rust executes natively, not in an editor sandbox. See [Toolchain/cache/delivery](BEVY_BACKEND.md#配置与缓存) and [Ready validation](test-results/bevy-rust-behaviors/README.md).

<a id="bevy-rust-固定步行为"></a>
## Bevy Rust fixed-step behaviors

Adapter/template 0.2.0 uses explicit registration without changing author schema or runtime 3:

```rust
use crate::runtime::{BehaviorContext, FixedStep};
pub fn ready(ctx: &mut BehaviorContext) -> Result<(), String> {
    ctx.on_fixed_update(fixed_update)
}
fn fixed_update(ctx: &mut BehaviorContext, step: FixedStep) -> Result<(), String> {
    let vx = ctx.number("velocity_x")?;
    let vy = ctx.number("velocity_y")?;
    ctx.translate([vx * step.delta_seconds, vy * step.delta_seconds])?;
    let [x, y] = ctx.position();
    ctx.emit("moved", vec![x.into(), y.into()])?;
    Ok(())
}
```

Save/link/bind it normally, set both numeric velocities and event mapping. Registration is a function pointer allowed once during ready only; duplicate/wrong-phase registration fails even if its error is ignored. No closure captures or cross-step mutable script state. Ready-only scripts need not register.

Smoke executes two steps, `delta_seconds=0.25`, ticks0/1. Each step applies default direction movement before callbacks in binding order. This is not a continuous game loop or author-configurable replay.

`position`, `set_position`, and `translate` affect only the current binding's instance and require finite inputs/results. Same-instance bindings observe prior successful callbacks. One callback commits candidate position/events/registration together only on success; error, panic, or ignored domain-interface error prevents its commit. Prior successful calls remain. This does not roll back arbitrary Rust side effects or sandbox code.

Each binding may emit 64 events over the whole run, including ready/fixed steps. Budgets do not reset per step. Errors map to the binding or TXT; changed sources/adapter output require rebuild. See [Fixed-step evidence](test-results/bevy-rust-fixed-step/README.md).

<a id="冻结诊断与迁移"></a>
## Freeze, diagnose, and migrate

Plan3 freezes bindings, exact source, instance pairings, registrations, definitions, and hashes. Build/run share pure planning. Recovery recomputes bindings and validates tool/generator/adapter/inventory instead of trusting modified output. Completed builds can run with author source offline.

Compilation diagnostics map generated source UUIDs to frozen TXT; parameter diagnostics map to binding JSON Pointers. Author revisions define exact ranges; engine output cannot select arbitrary editor paths. Source navigation guards stale ranges.

Resource packages rederive scene/script dependencies and validate registration edges, instances, budgets, and import closure. Direct scene/source dependencies cannot be replaced by coincidental target UUIDs. Locked external dependencies require actual digests/revisions; transitive definitions may be read only through their locked declared edges. Scene/definitions/images/bindings/TXT migrate; generated output/caches do not. Full backup preserves author source. See [Middleware](BACKEND_MIDDLEWARE.md), [Packages](RESOURCE_PACKAGES.md), and [runtime evidence](test-results/scene-behavior-runtime/results.json).

<a id="原文查找与替换"></a>
## Find and replace

`Ctrl/Cmd+F` opens literal current-document search. Navigate previous/next with buttons, F3/Shift+F3, or Enter/Shift+Enter in search. In Studio 0.4.7, Esc closes search even after focus returns to the selected match in Source. Case-sensitive is the default. Multiline inputs are supported. Source ranges use UTF-16 regardless of wrapping. Search edits nothing.

If Find selected the text, changing the query or case option releases the selection when it stops matching. If you selected the text yourself, Find leaves your selection alone. A fresh search started from a selection uses that phrase when the query is empty.

**Replace current** requires an exactly selected match. **Replace all** edits nonoverlapping matches in one undoable native transaction. Replacement is literal: `$&`, `$1`, and backslashes are not substitution syntax. Ordinary Save persists results; diagnostics need explicit recheck.

`Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z`, or Ctrl+Y use the focused source textarea's native history, including the desktop WebKit routing adapter. Studio 0.4.7 also routes shortcuts for text fields, blocks, filenames, search terms and template text in WebKitGTK. Busy/dialog/IME states do not intercept keys. No second history or cross-document/restart guarantee exists. [Installed0.1.1 evidence](test-results/native-installed-0.1.1/README.md) belongs to that historical installer.

Search boxes do not forward pasted images/dropped files into media imports. Document reload/switch clears context. In Studio 0.4.7, Redo in Find, Replace or Go to line cannot recall a previous document's search phrase, replacement or line number. Empty queries match nothing. Source/final result ≤4 Mi UTF-16 units; query≤4096, replacement≤65536, matches≤10000. Excess fails the whole operation. No regex, project-wide replacement, or language service.

<a id="将动画片段编号填入行为参数"></a>
## Fill animation clip IDs

Save named clips, then open the behavior source and **Read animation clips**. Choose an existing text parameter and clip; explicit **Fill animation clip ID** changes one String and revokes old review. Read/selection does not. Review/apply/save normally. Empty `clip_id` means full animation only for scripts defining that convention.

Only saved local declarations are read; old valid formats/empty clips produce empty options. Requests have independent audio/animation ownership and cannot fill a different row after switching/closing. Language changes retain unfinished text/focus/selection. Catalogs check declarations, not images, playback, or complete build success. IDs remain ordinary strings without relations/deletion protection. See [Clip-picker evidence](test-results/scene-behavior-animation-picker/README.md) and [Animation usage](SCENE_ANIMATION.md#查看动画片段使用位置).

<a id="按状态配置片段"></a>
## Configure clips by animation state

For a supported saved state-table TXT, **States and animation clips → Read state clip configuration** selects named local clips per state and explicitly applies parameter changes. Completion transitions warn on looping clips; missing clips, duplicate target keys, wrong types, and 32-parameter limits are checked. Continue ordinary source review/save. See [State clips](SCENE_ANIMATION.md#按状态配置动画片段).

<a id="根据脚本接口修复参数"></a>
## Repair parameters from a recognized interface

The current binding's **Script parameter interface** recognizes versioned, exact generated state-table sources and exact official course/retry/restart/pause/menu text. It does not infer arbitrary GDScript/Rust or unknown versions. State-table parameters are `clip_<state-key>`; diagnostics distinguish missing/undeclared/duplicate/type/UUID problems.

After renaming state `attack` to `strike`, explicitly choose `clip_strike` beside the old `clip_attack` and **Rename and retain value**. Existing targets, duplicates, and incompatible types cannot receive it. There is no guessed state migration or automatic deletion.

**Fill missing parameters** appends defaults only. State clip defaults are empty, meaning full animation rather than disabled state. UUID syntax alone does not prove a clip exists. Only changed inputs require recheck/review/apply/save; choosing a rename target does not dirty the form. Dependency/source changes require reopening. Optional helper failure leaves manual editing available. See [Interface repair evidence](test-results/animation-parameter-bindings/README.md).

Official parameter recognition allows four exact representations: LF or uniform CRLF, each with zero/one leading BOM. Any other edit/comment/mixed line endings/forged marker is custom source. This helper scope does not expand build preflight/capability inference, which still requires exact official original bytes. No normalization or migration occurs; fixed providers do not depend on animation-core availability.

<a id="官方重试脚本的参数起始项"></a>
### Retry defaults

Create/save/link **Godot / Retry level on action**, then explicitly fill missing parameters. Use named assembly action/member selection, set initial state manually, then review/save.

| Parameter | Original default | Required author choice |
| --- | --- | --- |
| `action_name` | `ui_accept` | Registered action such as `start_retry`; mapping is separate |
| `target_scene_id` | Empty | Another assembly member |
| `state_values_json` | `{"score":0,"health":100}` | Choose the game's reset values, for example health 3 |

Existing keys, including wrong-typed ones, are not overwritten. Resolve duplicates/32-row limit manually. The helper does not run retry or guess game health. See [Retry rules](SCENE_RETRY.md#初始值的规则) and [blank-structure pilot](test-results/scene-retry-parameters/README.md), which is not full-game reconstruction or the desktop library creation-dialog test.

## Edit retry and restart values

Choose the saved official Godot **Retry level by action** or **Restart current level on action** script. In a new or existing binding, fill any missing parameters first. Select the action by name. A retry also needs a different destination in the saved assembly.

1. In **Values on retry** or **Values on level restart**, change a value, remove a row or choose **Add state value**. Pick number, boolean or text explicitly. For a three-heart game, set `health` to the number 3. The starter's default of 100 may exceed the player's limit.
2. Choose **Apply to parameters**. Focus returns to the updated parameter. **Discard state draft** restores the loaded rows. Until either action, a pending edit locks the surrounding binding and its review. Clearing the list still requires application. An empty list means keep the current shared state.
3. Check all bindings and review the document. For first creation, use the reviewed create action. For a saved document, apply the reviewed change to the source draft, then use ordinary **Save**. A changed dependency invalidates approval. Keep the pending text you need and reopen against the current source before reviewing again.

Use up to 16 distinct keys and 4,096 UTF-8 bytes for the entire decoded object. Keys begin with an ASCII letter. Up to 63 more letters, digits, periods, hyphens or underscores may follow. The reserved names `constructor` and `prototype` are invalid. Numbers must be finite, with magnitude at most one billion. A text value of `"false"` and a boolean `false` are different.

The table updates the String parameter `state_values_json`. The source still carries ordinary JSON. Correct a missing, duplicate, mistyped or malformed field in the parameters before using the table. Custom scripts stay in the general parameter editor. Menu buttons use [their own draft](PROJECT_MENU.md). See [Lese operations](LESELANG_CONTROL.md#edit-retry-and-restart-values) and [browser and game evidence](test-results/behavior-state/README.md).

<a id="从脚本查看使用位置"></a>
## Find script usage

Open saved registered TXT in source mode → **View script usage**. The saved catalog follows non-ownership registered references across the project, independent of source language/interface. Rows distinguish real bindings, reference-only documents, ordinary references, invalid behavior/JSON, and missing source. Valid bindings show scene/instance/backend/parameters and `/bindings/N` separately.

**View binding source** shows the captured complete source and selects its binding; **View document source** helps inspect other/invalid content. **Open source in editor** rechecks script/target identities, honors unsaved-draft confirmation, and does not claim an old range is exact after changes. Repair explicitly in the behavior editor, save, and refresh usage.

Reads use the script's saved baseline despite a current unsaved draft. Results are snapshots, not live tracking. Closing/switching/refreshing/service loss revokes old actions. No dynamic-code scan, unregistered dependency discovery, images, build, or execution is required; no result does not imply safe deletion. Limits:128 referring documents,128 KiB UTF-8 each/current script,2 MiB complete response; overflow fails rather than truncating. See [Usage evidence](test-results/script-usage/README.md).

<a id="逐实例动画端口的身份边界"></a>
## Per-instance animation identity boundaries

Playback scope is saved in the animation document, not inferred from a behavior parameter, clip selection, or preview toggle. Explicitly choose instance scope, check/review/save, and rebuild an assembly. State-table v1–v5 sources retain their existing ports without migration.

Whole-scene bindings share one playhead. Instance scope targets the binding's own instance; multiple bindings on that instance still share playback, without priority/blending arbitration. Missing target tracks do not redirect commands. Event-start and completion-chain scripts must bind the same instance to control the same actor.

Protocol11 registers the actual port object with original visit/binding/instance. Commands, completion subscriptions, and state entry recheck those identities; editing public fields or substituting another valid binding cannot redirect provenance. Errors still point to the original binding. This is identity protection, not a GDScript sandbox. Instance projects use protocol 11/manifest12; use [current adapter/layer selection](PROJECT_BUILD.md#current-project-protocol-selection), not historical initial versions. Standalone scenes/Bevy do not support this scope. See [Instance-runtime evidence](test-results/animation-instance-runtime/README.md).

<a id="官方原地重启脚本的参数起始项"></a>
### Same-scene restart defaults

Official **Restart current level on action** fills missing String `action_name: ui_accept` and `state_values_json: {"score":0,"health":100}` only after an explicit action. It needs no target scene. Choose game values/action yourself; existing values remain. Ordinary review/save and exact-source rules apply. See [Restart](SCENE_RESTART.md).

<a id="官方暂停脚本的参数起始项"></a>
### Pause defaults

Official pause TXT fills three missing Strings: `action_name: pause`, `paused_text: Paused`, `resume_text: Release controls to resume`. Save a mapped action such as P separately. One official controller per scene is allowed; duplicates block builds, and ordinary gameplay does not become ALWAYS.

`ui_cancel` is forbidden. Both messages allow1–160 valid Unicode characters without controls. Existing/unknown parameters remain. Explicit default fill edits only the form; review/apply/save is still required. The independent controller handles focus/input/release; pause keeps nodes/progress and freezes gameplay time, not wall-clock/cumulative budgets. Godot's optional0.48 layer implements it; Bevy does not. See [Pause](PROJECT_PAUSE.md).

<a id="运行菜单参数"></a>
### Runtime menu parameters

Official menu TXT explicitly fills `title`, `items_json`, and `display_mode`, preserving existing values. Up to eight finite commands,1–160-character Unicode title/labels, other-member targets, and one menu per mode/scene. Paused mode needs the official local pause controller. Cancel writes nothing; draft application still needs Save. See [Menus](PROJECT_MENU.md).

<a id="按名称连接菜单按钮"></a>
## Connect menu buttons by member name

For label changes, adding **Resume**, **End game** or **Restart**, removal and order, see [Edit button text and actions](PROJECT_MENU.md#edit-button-text-and-actions). The same controls work during first creation and when you reopen the saved binding. An unfinished button or state draft must be applied or cancelled before switching the binding or applying the outer review.

Load the saved assembly to connect a scene or retry button by name. New retry buttons start with empty values. Choose **Load current button values** to [configure character recovery](PROJECT_MENU.md#configure-character-recovery) or add typed overrides. After inserting the values, adjust [button order](PROJECT_MENU.md#change-button-order), then check, review, apply and save. Paused menus support ordering only.

<a id="创建脚本后返回场景"></a>
## Create a script and return to first behavior setup

From first creation, **New TXT script and return** retains type/path/backend/binding IDs/instances/script choices in memory and revokes old review. This route is independent of existing-behavior source editing.

1. Choose ordinary starter content, create a TXT draft, edit, and ordinary-save; backend only seeds the starter picker.
2. Save or cancel that draft, then **Return to scene behavior setup**. Studio rereads saved catalogs and checks original scene/object/source plus actual saved script path/revision.
3. The original form and choices return; an empty script selection stays empty. Explicitly select the saved script and review/save the complete new behavior again.
4. Canceling the script picker can also return. **Discard suspended setup** requests confirmation and does not save/cancel the separate source draft for you.

Suspension is page memory, not backup/recovery metadata, and participates in close protection. Unsaved/rejected scripts, late receipts, project switches, or index-refresh uncertainty cannot authorize return. Changed source preserves settings for inspection/retry/discard; failed second catalog validation permits viewing but locks submission. See [Round-trip evidence](test-results/scene-script-return/README.md).


## Create a script and return to an existing behavior draft

The existing behavior editor also provides **Create a script and return**. This keeps the valid unsaved raw behavior JSON and the complete local multi-binding form in an in-memory continuation capsule. It is separate from first-creation setup above and does not automatically save the behavior draft.

1. Start the continuation from the existing behavior form. Studio retains the raw draft, source baseline/version/caret, selected binding, and local form inputs, while revoking the old review.
2. Use the ordinary script picker and source editor. Canceling the picker or saving a TXT does not automatically return. A script is created only by ordinary Save; a failed Save blocks return.
3. Explicitly choose **Return to scene behavior settings**. Studio rereads the original behavior's saved baseline and requires an exact match before restoring the raw draft/version/caret and retained form. A concurrent baseline change blocks return and keeps both drafts available for inspection; restoring the exact original baseline permits an explicit retry.
4. The new TXT is **not automatically referenced or bound**. Add its script reference through the ordinary management operation when needed. Recheck the restored behavior, inspect complete source, explicitly apply to draft, and ordinary-save. The pre-continuation review cannot authorize that application.

The capsule is page memory, not a new project file, persistence/recovery format, or guaranteed restart backup. Cancellation, form/source ownership, and ordinary conflict rules remain in force. No domain command, HTTP API, runtime protocol, application version, or Lese signature changes. Existing author field/property publishers stay authoritative; this GUI continuation itself is not a Lese/DOM operation.

[Existing-script continuation evidence](test-results/scene-existing-script-return/README.md) records 126 targeted passes with zero failures/skips, the new real-Chrome flow with eight screenshots, and the original first-create browser regression with three cases/17 screenshots, including one actual Godot plan/build/headless event. Those targeted checks do not replace a separately reported full-application or installed-device run.

## Legacy inbound links

These compatibility anchors retain existing links; the maintained operations are described above.

<a id="内置行为编辑010-之后的工作树"></a>
<a id="场景实例行为"></a>

## Additional historical references

These retained references describe their original execution conditions; they do not extend current support.

- [Reference 1](#bevy-rust-固定步行为)
- [Reference 2](#bevy-rust-实现与事件)
- [Reference 3](#godot-实现与事件)
- [Reference 4](#从场景首次添加行为)
- [Reference 5](#从脚本查看使用位置)
- [Reference 6](#作者文件与登记)
- [Reference 7](#内置脚本创建)
- [Reference 8](#内置行为编辑)
- [Reference 9](#冻结诊断与迁移)
- [Reference 10](#原文查找与替换)
- [Reference 11](#原文缩进编辑)
- [Reference 12](#原文诊断上下文)
- [Reference 13](#复制当前绑定到场景实例)
- [Reference 14](#官方原地重启脚本的参数起始项)
- [Reference 15](#官方暂停脚本的参数起始项)
- [Reference 16](#官方重试脚本的参数起始项)
- [Reference 17](#将动画片段编号填入行为参数)
- [Reference 18](#将音轨编号填入行为参数)
- [Reference 19](#按名称填写成员实例与输入动作)
- [Reference 20](#按状态配置片段)
- [Reference 21](#根据脚本接口修复参数)
- [Reference 22](#管理已有行为)
- [Reference 23](#试用)
- [Reference 24](#逐实例动画端口的身份边界)
- [Reference 25](#首次创建时按名称连接参数)
- [Reference 26](#首次创建时选择动画片段)
- [Reference 27](#首次创建时选择音轨)
- [Reference 28](#首次创建时配置参数)
- [Reference 29](LESELANG_CONTROL.md#动画目录与首次行为创建)
- [Reference 30](PROJECT_ASSEMBLY.md#运行中切换场景)
- [Reference 31](PROJECT_ASSEMBLY.md#项目键盘输入映射)
- [Reference 32](PROJECT_BUILD.md)
- [Reference 33](PROJECT_BUILD.md#当前项目协议选择)
- [Reference 34](PROJECT_BUILD.md#编辑器工作台)
- [Reference 35](SCENE_ANIMATION.md#为正式运行选择播放范围)
- [Reference 36](SCENE_ANIMATION.md#从状态表生成动画脚本)
- [Reference 37](SCENE_ANIMATION.md#动画自然完成与片段衔接)
- [Reference 38](SCENE_ANIMATION.md#命名动画片段)
- [Reference 39](SCENE_ANIMATION.md#用项目事件触发动画片段)
- [Reference 40](SCENE_ANIMATION.md#行为控制项目动画)
- [Reference 41](SCENE_PHYSICS2D.md#从单向平台主动下穿)
- [Reference 42](SCENE_PHYSICS2D.md#从接触到项目事件和动画)
- [Reference 43](SCENE_PHYSICS2D.md#多对象压力板与触发区占用)
- [Reference 44](SCENE_PHYSICS2D.md#用事件控制平台启停)
- [Reference 45](SCENE_PHYSICS2D.md#用平台端点事件驱动动画与声音)
- [Reference 46](SCENE_PHYSICS2D.md#用行为脚本驱动单个角色)
- [Reference 47](SCENE_PHYSICS2D.md#用行为脚本驱动自由平面角色)
- [Reference 48](SCENE_PHYSICS2D.md#用角色移动碰撞驱动项目事件)
- [Reference 49](SCENE_PHYSICS2D.md#用角色运动事件驱动动画与声音)
