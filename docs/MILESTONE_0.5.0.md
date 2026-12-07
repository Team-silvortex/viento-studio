# 0.5.0: create and deliver small 2D games

[Retained Chinese reference](MILESTONE_0.5.0.zh-CN.md) · [Documentation policy](DOCUMENTATION.md)

These are acceptance gates, not a claim that the work is complete or a promised release date. Reviewed 2026-12-07: source 0.3.5, last locally accepted Linux installation 0.2.0. The [roadmap](ROADMAP.md) owns sequence; this page owns release acceptance.

## Two reference games

- **Top-down collection:** movement, collisions, collection, scoring, a gate and victory, damage/failure, start/level/result scenes, HUD, audio, animation and restart.
- **Platformer:** gravity/jump, static and moving platforms, damage/death triggers, checkpoints and completion, reusing menus/HUD/audio/animation and proving physics/instance identity together.

Both must be created mainly in Studio. Writing GDScript or other supported behavior in its built-in text editor is allowed; external IDE/LSP is optional. Hand-editing generated projects cannot satisfy a gate. Preserve portable author projects, from-blank steps and corresponding build/run records.

## Required exit gates

| Gate | Required result | Current boundary |
| --- | --- | --- |
| Definitions and reuse | Clear provenance for OC, projection, instance and resource; reusable objects/fragments with identifiable edit targets/order | Existing definitions/projections/recipes still need complete level-authoring acceptance |
| 2D scene and camera | Off-viewport editing, correct player framing and combined collision/trigger/animation/audio/HUD | A blank-template movement/collection pilot exists; both complete games must prove full composition |
| Game flow | Start→play→win/loss→restart, same-scene restart, pause/resume, keyboard/mouse menus and clear focus/resize behavior | Combined Crystal Courtyard works in real and relocated windows; from-blank and candidate acceptance remain |
| Persistent progress | At least one progress item survives exit/relaunch; missing/corrupt/foreign/incompatible/interrupted writes have defined outcomes | Shared state is session-only; independent save identity/version/storage/recovery is still required |
| Sustained execution | Each game actually played for at least thirty minutes, beyond old 128-event/1024-state cumulative thresholds; bounded memory and ledgers, runaway logic blocked | Current previews and cumulative semantic budgets remain finite; short smoke tests or longer timeouts do not qualify |
| Save and migration | Real save/reopen/cancel/conflict/missing-resource/interruption paths; both author archives restored and rebuilt at new roots | Existing archive/transaction slices must be repeated for complete games, checking UUIDs, references, media and font bytes |
| Standalone distribution | Games start on clean Linux x86_64 without Godot/Cargo; pinned tools/templates, complete inventory/digests, cancellation/failure never produce false success | `.viento-build.zip` is a generated source project and does not meet this gate |
| Installed candidate and regression | Repeat both creation/delivery tasks in the current installed Studio candidate; both generated games again receive thirty-minute sessions; three languages and recovery paths work | Prior 0.2.0 installation and browser/native development evidence are independent, earlier scopes |

The first standalone target is **Linux x86_64**. Windows/macOS/Android and other backends require separate scope and evidence. Studio's Chinese, English and Japanese UI must be checked. Games must declare, package, actually use and have permission to distribute their Chinese/Japanese fonts; development-machine fonts cannot stand in for this closure.

## Sequence and replaceable implementation

Finish the first game's complete author task in 0.3; establish saves, sustained play, the second game and an export candidate in 0.4; converge regression/recovery/migration/installed acceptance for 0.5.0. A feature count or average maturity score cannot offset a failed gate.

Stable identities, revisions, commands, plans, observations and recovery are migration assets. Current Web/Node/Tauri code is replaceable by the future ns-nova implementation. GUI, storage/process host and Godot/Bevy adapters retain distinct responsibilities. Native rewrite, generic RPC and permanent dual GUI are not prerequisites.

Placement/reuse must prove usable in the reference levels; a complete TileMap/automatic terrain system is not predetermined. Dynamic rigid bodies, rotating platforms, skeletal animation, networking, full Bevy parity and complete 3D are not default gates. Pause-menu restart is a separate transaction and is not implied by working in-play restart.

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="050可完成并交付小型-2d-游戏"></a>
<a id="两款参考游戏"></a>
<a id="必须通过的出口"></a>
<a id="实施顺序"></a>
<a id="可替换的实现"></a>
