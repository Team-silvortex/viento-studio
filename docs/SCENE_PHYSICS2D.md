<a id="二维物理声明与运行"></a>
# 2 D physics authoring and runtime

English is the canonical guide. [简体中文：preserved original](SCENE_PHYSICS2D.zh-CN.md). See [Status](STATUS.md) for source/installed/platform acceptance, and [Build protocol selection](PROJECT_BUILD.md#当前项目协议选择) for the current adapter. Historical reports retain their original versions.

This guide covers source **0.4.1** and the initial motion controls. The last locally accepted Linux installation remains **0.2.0**.

Physics is an independent declaration linked to a saved Scene2D scene. Rust validates it, the neutral plan pins identities/capabilities, and Godot maps it to native physics nodes. Static obstacles, characters, sensors, stop/slide, gravity/jump, one-way/drop-through, horizontal/vertical moving platforms, per-character intent ports and gameplay event bridges are supported. Both Bevy channels explicitly reject these physics capabilities.

Existing declarations follow **edit → Check physics changes → complete before/after review → Apply to source draft → ordinary Save → recheck the project plan**. Spatial gestures do not skip review/Save. First creation has its own explicit source-and-relations transaction. Static preview, runtime observations, author input replay and assertion cases are separate facilities.

<a id="从现有场景开始"></a>
## Start with an existing scene

1. Save/register Scene2D schema 2/3 with stable instance UUIDs. Characters may use `controls: "arrows"` and scene `speed`; static/sensor instances must effectively have `controls: "none"`, `speed: 0`.
2. Choose **Build and run → Scene physics**. Select an instance, existing document type, unused JSON path, body kind, shape, offset and layer/mask. Defaults are a character, 32×32 box, zero offset and layer/mask 1. Use **Add initial body** for another unbound saved instance; switch the initial-body list to edit its own settings. **Remove selected body** affects only this unsaved collection. Review requires 1–128 bodies with unique body and instance IDs.
3. Set [movement and platform options](#build-a-crossing-from-blank) on each body. Choose **Review 2D physics**, inspect the complete JSON and both relations, then **Save physics and relations** once. It atomically creates the physics source/registration and updates the scene registration, preserving scene source/resources.
4. Open the physics source and **Edit 2 D physics** to add/remove bodies or edit fields. Existing edits apply only to the ordinary draft until Save.
5. Add the scene to a [project assembly](PROJECT_ASSEMBLY.md), check/build and run. The build canvas is static; the physics spatial view displays geometry without solving physics.

### Build a crossing from Blank

Source 0.3.9 lets you configure the first set of bodies before saving the physics document. Try the [Sky Crossing workspace](test-results/from-blank-platformer/Sky%20Crossing.viento.zip) or start in **Blank** and create two definitions named Runner and Platform. In a 960 × 540 scene, place one Runner and three instances of Platform. Give Runner arrow controls and speed 220. Leave each Platform at zero speed with controls disabled. Save the scene.

Open **Scene physics** and use **Add initial body** for each additional instance. All four bodies use boxes, zero offset and layer and mask 1. Match their dimensions to the scene instances. Each list entry identifies an independent body. Check the full instance ID in the selector when a definition appears more than once.

| Instance | Center | Box size | First physics settings |
| --- | --- | --- | --- |
| Runner | 120, 388 | 32 × 40 | Character, **Gravity and jumping**, gravity 980, jump speed 420, maximum fall speed 1100 |
| Ground | 180, 456 | 360 × 32 | Static body, solid and stationary |
| Crossing | 460, 388 | 144 × 20 | Static body, **One-way platform**, margin 3, **Horizontal back-and-forth**, X offset 128, speed 64 |
| Lift | 760, 348 | 156 × 24 | Static body, solid, **Vertical back-and-forth**, Y offset −96, speed 48 |

Selecting gravity also selects slide. One-way and travel fields apply only to static boxes. The list shows each instance's active motion. Switching rows keeps the draft. Changing a reviewed value requires another review, even on a row you later leave.

Save the reviewed collection, create a project assembly from this scene, then build with Godot and open the game window. Wait for Runner to land. Move right, jump with Space near the edge and land on the green moving platform. Release the direction key to observe carriage. The [recorded check](test-results/from-blank-platformer/README.md) covers this crossing and independent lift motion. Continue with [checkpoint, fall recovery and finish](SCENE_BEHAVIORS.md#author-a-platformer-course) or [open the playable version](test-results/platformer-course/Sky%20Crossing.viento.zip).

<a id="首次创建的保存边界"></a>
### First-creation save boundary

The first declaration uses the lowest schema required by its active fields. Stop uses 1, slide 2, gravity 3, one-way 4, horizontal travel 5 and vertical travel 6. Editing an existing declaration never lowers its version. The complete source must fit 64 KiB. The form reduces indentation before falling back to compact JSON and never drops a body to fit.

Creation needs registered Scene2D schema 2/3, stable instances and definitions, not an installed engine or pre-existing audio/animation/behaviors. Preview/cancel writes nothing. An existing declaration provides navigation, not duplicate creation. Uncertain replies require **Reload project** and checking the same identity, exact source and relations before another write.

The recoverable three-file transaction checks declaration and saved/World revisions. Effective static/sensor motion requirements remain a full build preflight responsibility; the helper does not modify scene controls. Manual JSON plus two separately saved World relations remains possible, but lacks that transaction. Scene→physics has `physics2d` purpose, and physics references its scene. [Creation evidence](test-results/scene-physics2d-creation/README.md). The [multi-body creation record](test-results/scene-physics2d-multibody-creation/README.md) verifies a Player and sensor in one first Save, then actual collection. The earlier single-body record remains historical. The strict pure multi-body draft helper reuses Rust whole-document validation; document, command, transaction and runtime versions are unchanged. Unfinished/inactive rows and disappeared targets cannot be skipped during review.


### Lese first creation

`studio.physics2d.creation.summary` and `studio.physics2d.creation.targets.page` inspect the same saved directory. Target pages contain complete JSON strings with instance/definition IDs, names and source paths. `studio.physics2d.propose_create` takes explicit scene identity, document type, source path and complete physics JSON. It needs `studio.physics2d.propose`, request opt-in and host proposal policy; it never applies during VM execution. Review source, identity and both registration changes in **Lese control**, then explicitly apply the proposal ID. See [control contract](LESELANG_CONTROL.md#first-physics-creation).

The existing 4 KiB String/aggregate budgets remain, so this control path does not promise the GUI's 128-body maximum. The [motion summary](LESELANG_CONTROL.md#first-physics-creation) reports schema and active feature counts when space allows. A first-creation proposal can include all four motion settings. Editing existing bodies through Lese remains outside this scope. Full static/sensor motion validation remains a build check.

<a id="编辑已有物理声明"></a>
## Edit an existing declaration

Open valid physics JSON in source mode, including a valid unsaved draft, then **Edit 2 D physics**. Body/scene IDs remain stable. Add generates one new body UUID; remove retains at least one body and other relative ordering. Choose/manual-fill a target instance, body kind, box/circle, dimensions, offset and bitmasks.

Check validates the complete candidate, shows changed JSON paths and before/after source, and renders a checked local shape sketch. Further edits invalidate approval. Apply rechecks any used saved target directory, updates only the owning source draft and closes; ordinary Save writes disk. Cancel/Escape confirms dirty local form loss and preserves the earlier raw draft. Late replies cannot write after closure or source/session/baseline change.

The optional target directory verifies saved identity/membership. Without it, manual editing checks declaration rules only; effective inherited controls/speed, relations and full project dependencies are still build checks. Token edits preserve BOM, line endings and unrelated number spellings; shape/array structure patches stay bounded to their changed containers. Visual recognition does not imply registration or linkage.

<a id="选择角色的碰撞响应"></a>
## Choose character collision response

Characters default to `stop`. Explicit **Slide along collision surface** adds `collisionResponse: "slide"` and upgrades older author data to at least schema 2 through full review/Save. Returning to `stop` does not downgrade; unrelated edits do not upgrade. Static/sensor bodies cannot retain response fields.

Godot projects requested movement onto contact tangents for at most four native slide iterations; stop has at most one. Free-plane response has no implicit gravity, friction, bounce or slope policy. Missing optional schema support disables that change rather than claiming validation. [Response evidence](test-results/scene-physics2d-response/README.md).

<a id="配置角色的重力与跳跃"></a>
## Configure gravity and jumping

Set a character to **Gravity and jumping**, which selects slide and explicitly upgrades to at least schema 3. Scene `speed` remains horizontal speed; positive Y is downward. Example fields:

```json
"collisionResponse": "slide",
"characterMotion": {"kind":"platformer","gravity":980,"jumpSpeed":360,"maxFallSpeed":1200}
```

`gravity` is 1–20000 units/s², `jumpSpeed`0–4000 units/s (zero disables jump), `maxFallSpeed`1–4000 units/s. All must be finite. This object belongs only to a sliding character. Returning to free-plane removes it without downgrading format or changing response.

Arrow-controlled characters move horizontally with left/right and jump on a fresh `ui_accept` press (Space/Enter). Holding does not repeat, air presses do not double-jump, and up/down do not directly move the character. `controls: none` still receives gravity and may use the separate behavior intent port. Real upward support with normal Y≤−0.7 enables the next jump; initial ground contact must occur first. There is no coyote time, buffered jump, ground snap or general slope policy.

The ordinary half-second/30-step headless smoke may not cover a full default jump. Rebuild and inspect actual displacement/collisions, or use the bounded replay/window workflow. Only actual motion fields require `physics.character-motion2d`. [Motion evidence](test-results/scene-physics2d-character-motion/README.md).

<a id="配置静态单向平台"></a>
## Configure a static one-way platform

For a static **box**, select **One-way platform**, margin 1–64 (default 1), review the explicit upgrade to schema 4, apply/save and rebuild. The surface faces −Y regardless of visual rotation/scale:

```json
"oneWay": {"margin":1}
```

The object contains only `margin`, not a boolean. Omitting it means normal collision. Disabling it or changing kind/shape removes the field but preserves schema 4. A larger native margin changes collision tolerance, not box height, and cannot guarantee against arbitrarily large steps. Start-overlap can push a character upward. Only actual declarations require `physics.one-way-platform2d`. [One-way evidence](test-results/scene-physics2d-one-way/README.md).

<a id="配置水平往返平台"></a>
## Configure a horizontal moving platform

Select a static box with scene `controls: none`, `speed: 0`, then **Horizontal round trip**. Set signed `offsetX` (absolute 1–8192) and `speed`1–2000 units/s; defaults 120/60. Review upgrades to at least schema 5:

```json
"platformMotion": {"kind":"horizontal","offsetX":120,"speed":60}
```

Constant-speed motion alternates origin/destination and resets each scene visit; ordinary or one-way boxes work. Only gravity characters with confirmed native upward support are carried. Platform displacement joins the character's one actual movement request, so `requestedMotion` includes carry. An actual jump or executed drop detaches without inherited horizontal inertia. Other/ambiguous support is not guessed. The platform does not avoid obstacles, push sideways or simulate crush damage/rigid-body inertia. [Horizontal evidence](test-results/scene-physics2d-platform-motion/README.md).

<a id="配置垂直往返平台"></a>
## Configure a vertical moving platform

**Vertical round trip** uses signed `offsetY` (positive down), the same offset/speed limits, and explicit schema 6:

```json
"platformMotion": {"kind":"vertical","offsetY":-120,"speed":60}
```

Horizontal/vertical forms are mutually exclusive; switching changes only that body's motion object and never downgrades saved schema 6. Only actual vertical motion requires `physics.platform-vertical2d`. The spatial view still shows the saved start geometry.

Godot's independent vertical controller uses synchronous native static-mode transforms, checks swept platform travel and confirmed passenger clearance, and pauses the whole platform phase if either is blocked. Removing an obstacle resumes without catching up paused distance. Confirmed gravity passengers use the original single movement solver with a temporary exception for their supporting platform and a separate native support probe.

Observation `contacts` still describes **movement sweeps only**; support probes are not fabricated as sweep collisions/displacement. Contact/event support may therefore remain while the recorded sweep list is empty. Actual admitted phase movement drives endpoint signals; blocked steps do not falsely report arrival. Ordinary/one-way and separate horizontal platforms may coexist. Rotation, diagonal trajectories, stacking-force transfer, side push/crush and inertia are excluded. [Vertical evidence](test-results/scene-physics2d-platform-vertical/README.md).

<a id="用事件控制平台启停"></a>
## Control platform pause/resume with events

Create/save **Godot / Event-controlled platform**, explicitly link it to the behavior manifest and bind it to the **moving platform instance**. `initial_running` defaults true; `resume_event`/`pause_event` default `platform.resume`/`platform.pause`. Empty names disable a subscription; two nonempty names must differ. Optional `instance_id` filters payload equality, not authenticated publisher identity.

A separate sensor can publish those names. Pausing retains position/phase; resume continues from them. The binding-local `viento_platform_control` v1 provides `request_running(bool)` and `read_running()`. Only the first valid request per platform/receive step is queued for the next physics step. Acceptance does not prove movement: a vertically obstructed platform may be logically running but blocked.

The starter retains the **latest desired state** after a rejected competing request and retries in later physics callbacks; a new event supersedes it. Exit invalidates ports/requests/subscriptions. Multiple controllers have no fairness/ownership arbitration. This optional engine port adds no author field or wire protocol. [Control evidence](test-results/scene-physics2d-platform-control/README.md).

<a id="多对象压力板与触发区占用"></a>
## Multi-body pressure plates and sensor occupancy

**Godot / Sensor occupancy** aggregates actual bodies into empty/nonempty transitions. Configure a saved sensor's layer/mask, save the ordinary TXT, explicitly link/bind to that sensor, and optionally set `occupied_event`/`vacant_event` (defaults `physics.occupied`/`physics.vacant`). Bind the platform controller with `initial_running=false`, matching resume/pause names and `instance_id` equal to the **sensor's own instance UUID**.

Occupancy payload is the sensor UUID, not entering-body UUID/count. Initial empty state publishes no vacancy. Bodies are tracked by actual identity, including initial overlaps and removed bodies; duplicates do not recount. A deferred batch publishes only its final occupancy change, avoiding an empty pulse when one body leaves as another enters. Last occupant leaving triggers vacancy.

Only actual `PhysicsBody2D` objects with valid scene-instance IDs participate, not other areas, TileMaps or unnumbered custom bodies. Pause suppresses intermediate changes and resume reconciles the final state. Exit clears without a synthetic vacant event. Rejected publication reports failure and stops the script rather than retrying infinitely. Multiple plates' AND/OR needs separate author logic. [Occupancy evidence](test-results/scene-physics2d-sensor-occupancy/README.md).

<a id="用平台端点事件驱动动画与声音"></a>
## Drive animation/audio from platform endpoints

Save **Godot / Platform endpoint events**, explicitly link it and bind to the moving platform (not passenger/sensor). `origin_event`/`destination_event` default `physics.platform_origin`/`physics.platform_destination`; empty disables that direction. Payload is the platform instance UUID.

`viento_platform_events` v1 signals `origin_reached`/`destination_reached` at most once per endpoint per actual step. Initial/zero-duration positions do not notify. Repeated crossings in a large step merge per endpoint, ordered by first arrival; this is not an exact crossing-count timeline. Signal facts come from admitted trajectory motion, not screenshots or bounded observation traces. A starter's conversion to project events still consumes the cumulative 128-publication budget. No infinite long-session claim is made. [Endpoint evidence](test-results/scene-physics2d-platform-events/README.md).

<a id="从单向平台主动下穿"></a>
## Drop through a one-way platform

Bind **Godot / Drop through one-way platform** to a gravity/jump character in a project with static one-way boxes. `drop_action` defaults `ui_down`; reference an existing registered action, since the starter creates no mapping. A fresh press after release requests once; starting held, air requests and support including ordinary solid ground do not qualify.

Binding-local `viento_character_drop` v1 `request_drop()` returns only queued acceptance. One pending/active request per character is rechecked next physics step against actual support. Execution adds collision exceptions only for the requesting character/supporting one-way platforms, clears grounded state, and lets existing gravity/movement perform the descent. Other bodies, layers and author exceptions remain.

Static/horizontal exceptions clear after actual world shape bounds plus margins are fully separated; vertical-platform exceptions wait until below or horizontally outside. No fixed timer prematurely restores collision. Very low gravity, thick platforms or a solid obstacle below can retain the exception until the character moves clear or the scene closes. No teleport or forced fall velocity occurs. [Drop-through evidence](test-results/scene-physics2d-drop-through/README.md).

<a id="用行为脚本驱动单个角色"></a>
## Drive one gravity character from a behavior

Save/link **Godot / Character motion intent** to a gravity character with `controls: none`. Optional `left_action`, `right_action`, `jump_action` default `ui_left`, `ui_right`, `ui_accept`. Custom actions must be saved in the [project input map](PROJECT_ASSEMBLY.md#项目键盘输入映射), selected by the assembly and rebuilt; the starter does not register them. Missing/empty actions stop that script's callbacks.

`viento_character_intent` v1 `submit(axis, jump)` accepts finite axis−1…1 and strict boolean jump. The first valid request per character/project step is consumed next step. No new request means zero horizontal input; jump is neither retried nor buffered in the air. True means accepted, not moved/jumped. Multiple bindings have no fairness guarantee. Pause rejects new submissions; previously accepted input is consumed after resume only if the binding remains valid. Exit/reentry creates fresh ports. Arrow-controlled, free-plane, static/sensor, direct single-scene and Bevy targets do not receive this port.

<a id="用行为脚本驱动自由平面角色"></a>
## Drive a free-plane character from a behavior

Configure a character body **without** `characterMotion`, scene `controls: none` and desired `speed`. Save/link/bind **Godot / Planar motion intent**. Four optional actions default `ui_left/right/up/down`; custom names follow the same explicit project-map/rebuild route.

`viento_planar_intent` v1 `submit(x,y)` accepts finite components−1…1; positive X is right, Y down. Consumption normalizes length>1, retains shorter analog magnitude, and treats `(0,0)` as no movement. First accepted per-instance request is consumed once next step; missing input becomes zero. Rejection does not replace an existing request or imply runtime failure, and the starter does not retry.

Intent enters the existing stop/slide solver; acceptance is not proof of displacement, sensor entry or collision absence. Gravity characters, arrow characters and non-character bodies do not receive it; free-plane characters do not gain gravity-platform carry semantics. Pause/exit invalidate submissions as above. Different instances of the same OC have separate queues. [Planar intent evidence](test-results/scene-physics2d-planar-intent/README.md).

<a id="用角色运动事件驱动动画与声音"></a>
## Drive animation/audio from jump and landing events

Save/link/bind **Godot / Character jump and landing** to a gravity character. Optional `jumped_event`/`landed_event` default `physics.jumped`/`physics.landed`; empty disables a direction. Payload is the character instance UUID. `jumped` means an actual accepted jump; `landed` means a real ungrounded→grounded transition, including first ground contact, not every standing frame.

The visit-local `viento_character_motion` v1 zero-argument signals are injected before behavior `_ready()` and dispatched after all character moves. Ordinary author scripts then publish through their own project binding. The formal gameplay bridge does not consume bounded observation samples.

An event-animation starter defaults to the shared scene playhead; select instance scope explicitly and author filtering when needed. **Godot / Project event plays audio** uses `event_name` (default `physics.landed`), explicit `track_id` and optional payload `instance_id`; it creates no track and does not authenticate publishers. Inspect project-event delivery and animation/audio command results separately. [Character event evidence](test-results/scene-physics2d-character-events/README.md).

<a id="用角色移动碰撞驱动项目事件"></a>
## Drive project events from character movement contacts

Save/link/bind **Godot / Character movement contacts** to a free-plane or gravity character. `started_event`/`ended_event` default `physics.contact_started`/`physics.contact_ended`; empty disables publication. `other_instance_id` filters the **other scene instance**, not OC object/body ID. Payload is that other instance UUID; publication source is the real character binding.

`viento_character_contacts` v1 emits `started(body_id,instance_id)`/`ended(...)` for set differences between actual reported contacts, ending old pairs before starting new ones in stable order. Repeated contacts within a step count once. Stopping movement into a wall can end this set without geometric separation; this is not continuous overlap or sensor/ground lifecycle. Vertical support probes may maintain platform port support without adding movement-sweep observation contacts.

Unmapped native bodies do not claim registered identity. Each behavior/visit owns its port; exit clears without synthetic ended events. Event-animation/audio subscribers retain their own payload/filter semantics. The unified collector does not add another solver or expose author paths from arbitrary metadata. [Motion contacts](test-results/scene-physics2d-contact-events/README.md), [free-plane extension](test-results/scene-physics2d-planar-contacts/README.md).

<a id="查看角色的物理步与碰撞"></a>
## Inspect character physics steps and collisions

Rebuild a Godot physics project and run the half-second/30-step headless smoke or screenshot test. The read-only panel selects instance, scene visit and sample, showing before/after positions, requested/actual motion and stop/slide. Contacts include other identity, global position, native normal and traveled/remainder values. Source buttons use the frozen declaration and ordinary dirty-draft protection.

`moving` means input intent, not successful displacement. Native safety correction may produce small zero-input displacement. Stop records at most one collision and slide at most four. Unmapped bodies are labeled, not assigned guessed UUIDs. Independent `VIENTO_PHYSICS2D` protocol 1 / `viento-physics2d-observation` v1 stores at most 256 character samples per test; overflow is explicitly partial while gameplay continues. Cancellation retains partial records. This does not cover continuous window runs, all custom movement, overlap/ground state or contact lifecycle. [Observation evidence](test-results/scene-physics2d-observation/README.md).

<a id="查看位移与碰撞示意"></a>
### Read the displacement/contact diagram

The cross marks the pre-move position; dashed endpoint is requested motion and solid endpoint actual motion. Numbered contact points/normals come only from that checked sample. Equal axis scaling and per-sample fit mean lengths across samples are not directly comparable. The actual line joins endpoints, not the full slide path. Normal arrows have fixed drawing length 20 and show direction only.

Raw precision, numeric details and declaration sources remain available. Extreme scale warns rather than inferring zero; geometry is not reconstructed from current author scenes. Viewing does not start another run or save. [Diagram evidence](test-results/physics-sample-diagram/README.md).

<a id="物理项目输入回放"></a>
## Replay physical project input

For an eligible current frozen Godot assembly, open **Edit physics input replay**. This is separate from the older limited-control replay, which still rejects physics.

Edit the 30-step, five-action timeline (`left/right/up/down/jump`) by pointer/keyboard or inclusive 1-based action ranges. The final step must release everything; a press range cannot include step 30. Timeline and JSON edit one draft; invalid JSON is preserved and disables timeline actions until fixed. Loading/generating a replacement asks before discarding dirty input.

Global `viento-physics2d-input-replay` schema 1 uses `fixedDelta: 1/60`, exactly 30 steps and five explicit booleans per step. It drives built-in arrow characters; `controls: none` ignores it. Jump still requires real support/fresh edges. The example moves right for 18 steps and jumps on step 7; it is not an automatic gameplay assertion.

Run the draft without saving, or explicitly save/load/update/Save As a registered `viento-physics2d-replay-document` v1 with `sceneObjectId` and `replay`. Changed scene/source rejects overwrite and retains input; uncertain replies require refresh/explicit load. A different entry scene cannot reuse/overwrite the original document until switched back or explicitly **As new replay**. Full backup/resource packages preserve registered dependencies, but migration requires preparing/rebuilding an eligible assembly; generated delivery is not author backup.

<a id="逐角色输入"></a>
### Per-character replay input

Explicit **Convert to per-character input** copies the global program to every eligible saved frozen target after confirmation. Target switching edits only that instance and preserves all other input. Schema 2 keeps exactly 30 steps and fixed 1/60, with each step `{inputs:[...]}`; each row has `instanceId` and all five booleans. At most 8 distinct targets across the whole program/step, no duplicate instance per step; omitted targets release all actions. Final listed actions must all be false.

Eligible targets are frozen-plan `character` bodies with `controls: arrows`. Object IDs, static/sensor/unphysical/none-controlled targets are rejected before task allocation. Save/migration checks scene membership; execution separately checks actual frozen physics eligibility. Wrapper document/case versions remain 1, and old inputs are not converted automatically. **Generate sample** explicitly restores global schema 1.

Replay currently requires **one entry scene, at most 8 physical characters, complete physics observation, and no author behaviors/audio/animation**. An isolated execution copy injects each input through real native frame barriers and the existing solver. Host checks every character produced all 30 correctly sourced steps; partial/interrupted/over-budget observation is not complete success. No cross-engine/platform byte determinism is promised. Frozen permanent files remain unchanged and temporary files are cleaned. [Global replay](test-results/physics-input-replay/README.md), [instance replay](test-results/physics-instance-replay/README.md).

<a id="物理输入验收"></a>
## Physical input acceptance cases

**Edit physics acceptance** uses its own 30-step program and expectations, independent of the ordinary replay draft. Explicitly copy input between them; running acceptance requires matching programs. Generating expectations from a complete replay creates final-position checks with default per-axis tolerance 0.01; observed values are a starting point, not proof of intended gameplay.

For an instance and step 1–30, check end position with nonnegative X/Y tolerances and/or whether a movement-sweep collision occurred, optionally with `bodyId`. At most 128 checks; each instance/step pair is unique and needs at least one check. Execution complete, assertions passed, assertions failed and incomplete are separate outcomes. Sweep collisions do not establish grounded/overlap/persistent contact; unspecified body checks include unmapped contacts, specified IDs match that frozen body only.

Explicitly save/load/update/Save As `viento-physics2d-replay-case-document` v1 with `sceneObjectId` and `case`; its `viento-physics2d-replay-case` contains input/checks, not results. Migration/save membership is not a guarantee that a body still exists in the rebuilt frozen plan. The same restricted one-scene/no-behavior/audio/animation Godot scope applies.

<a id="从验收条目定位物理样本"></a>
### Locate a physics sample from a case result

**Inspect this step's physics sample** selects the verified run's exact instance, visit, step and actual sample, including failing assertions. It does not substitute expectations for observations, navigate the main editor, save or rerun. Use a separate declaration-source button to edit, then ordinarily save/rebuild/retest.

Changed input/case, task/build/snapshot, panel reopen or invalid source revokes old actions. Polling/language changes preserve a valid selection. Missing/incomplete records do not fall back to another sample. [Inspection evidence](test-results/physics-case-inspection/README.md).

<a id="按名称选择已有场景实例"></a>
## Choose existing scene instances by name

The optional saved target directory lists names plus full instance UUIDs; two copies of one definition remain distinct. Selection fills only the local form. Missing old IDs remain visible for explicit repair; manual UUID entry remains available.

Check verifies every body's target, not only the selected row. Refresh preserves incomplete input/focus but revokes directory-based approval; apply rereads it and refuses changed source/World/membership. Without the optional port or after failure, manual declaration checks remain with **target not verified**. It does not lock other files until Save. The independent `POST /api/scene-physics2d-targets` checks stable saved instances and reciprocal links, not image bytes or engine execution.

<a id="在场景空间中查看与选择碰撞体"></a>
## View and select bodies in scene space

The optional saved spatial view shows viewport, logical instance extents/roots and **checked** shapes with proportional scaling and distinct kinds. It includes off-viewport geometry, not images/animation or native simulation. Select by shape or keyboard/list; names are paired with full instance/body IDs. Selection alone changes no author data.

The center is `saved instance position + declared offset`. After geometry edits, Check produces the new view. **Refresh scene positions** changes only spatial reference, unlike target refresh which revokes approval. Missing instances are listed without guessed positions and must be repaired explicitly. Late replies/source/capability/session changes cannot repaint a new session. [Spatial evidence](test-results/scene-physics2d-space/README.md).

<a id="在空间图中调整碰撞偏移"></a>
## Adjust collision offsets spatially

Select a checked body and **Adjust collision offset**. Zoom/fit/focus only change the view. Drag from the actual grab point; release hands valid X/Y to the form. Arrow buttons/keys nudge 1 unit, Shift 10; input fields retain their normal keys. Recheck after every accepted adjustment, review complete source, apply and ordinarily save.

Only the selected body's `offset` changes; scene instance position, shape/size and other bodies remain. Each axis stays−8192…8192; invalid values reject rather than clamp. Unchanged axes keep raw spelling, zero movement is unchanged. Escape during drag cancels the gesture while keeping the panel; capture loss, multitouch, blur, selection/mode/reference changes or closing also cancel. Missing/unchecked/stale/busy targets cannot accept gestures. [Offset evidence](test-results/scene-physics2d-space-edit/README.md).

<a id="在空间图中调整碰撞尺寸"></a>
## Resize collision shapes spatially

**Adjust collision size** is exclusive with offset mode. Box right/bottom/corner handles change full width/height around a fixed center: one unit of edge movement changes size by two. Circle right handle changes radius by horizontal scene displacement, preserving the grab point. Buttons nudge dimensions/radius 1 unit, Shift 10; spatial keyboard controls mirror the shown dimension controls.

Release updates only changed numeric fields, not kind/offset/other bodies/scene position. Recheck/review/apply/save remains mandatory. Box dimensions 1–8192 and circle radius 0.5–4096 reject rather than clamp/flip. Invalid provisional outlines are hidden until valid again. Gesture cancellation and stale-session guards match offset mode; zoom/fit/focus are view-only. [Resize evidence](test-results/scene-physics2d-space-resize/README.md).

<a id="字段与映射"></a>
## Fields and backend mapping

| Declaration | Meaning |
| --- | --- |
| `static` |native fixed obstacle; horizontal motion uses an animatable body; vertical uses its explicit synchronous controller|
| `character` |native CharacterBody2D; free-plane stop/slide or explicit gravity/jump|
| `sensor` |native Area2D body enter/exit, without blocking or area-to-area events|
| `box.size` / `circle.radius` |full dimensions 1–8192 / radius 0.5–4096|
| `offset` |instance-root-relative axes−8192…8192|
| `layer` / `mask` |integer bitmasks 0–65535; e.g.1, 2 and combined 3|
| `oneWay.margin` |static-box optional tolerance 1–64|

`viento-scene-physics2d` accepts 1–128 bodies, at most one per instance, and source≤64 KiB. Required fields are complete; unknown fields are rejected. Schema 1 supplies basic bodies;2 adds character response;3 motion;4 one-way;5 horizontal platform;6 vertical platform. Only explicit reviewed edits enable/upgrade capabilities; absence retains defaults. Visual size/rotation/animation does not infer or move collision geometry; visual animation acts on a separate child layer.

<a id="从接触到项目事件和动画"></a>
## Connect sensor contact to project events and animation

Save/link/bind **Godot / Physics sensor** to a sensor. It connects native body enter/exit and publishes `physics.entered`/`physics.exited`, configurable through `entered_event`/`exited_event` (empty disables). Payload is the touching body instance UUID; source is the sensor's real binding.

Other behaviors subscribe through [Project events](PROJECT_EVENTS.md), select animation clips/state transitions or issue audio commands. Confirm publication, delivery and actual media execution separately. Exit disconnects/revokes the old visit. The finite headless smoke advances real native frames over half a second; concrete gameplay and longer sequences require explicit replay/window tests.

<a id="构建交付与边界"></a>
## Build, delivery and limits

Shared Rust optional inspectors independently cover basic/response/motion/one-way/horizontal/vertical declarations without replacing the main ABI. Neutral `viento-physics2d-plan` v1 pins scene identities and saved sources. Capability requirements are added only for actual body kinds/fields: `physics.bodies2d`, `character2d`, `sensors2d`, `character-slide2d`, `character-motion2d`, `one-way-platform2d`, `platform-motion2d`, `platform-vertical2d`, with their documented prefix.

Godot's independent generators compose validated native scripts, source maps and strict file inventories. Current adapter/animation-driven project protocol selection is centralized in [Project build](PROJECT_BUILD.md#当前项目协议选择); physics observation remains its own protocol 1. Changed adapter fingerprints require explicit rebuilding of older frozen builds before current execution/delivery checks. Exported standalone Godot projects do not depend on Studio's fingerprint store.

Generated project ZIPs contain the frozen declarations/scripts/resources and can run in compatible Godot outside the author directory. Full author migration uses `.viento.zip`; generated metadata such as `physics-project.json`, response/one-way/platform inventories are not author configuration. Static preview/source repair do not require a successful native build.

Dynamic rigid bodies, forces/impulses, joints, physics materials, rotating platforms, general3D and Bevy physics are not implemented. Bounded replay is not a continuous mixed gameplay runner, and an accepted intent/event is not an actual-motion receipt. Historical tests/installed builds are not relabeled by this English documentation update.
