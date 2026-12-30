# 0.5.0: create and deliver small 2D games

[Retained Chinese reference](MILESTONE_0.5.0.zh-CN.md) · [Documentation policy](DOCUMENTATION.md)

These are acceptance gates, not a claim that the work is complete or a promised release date. Progress scope updated 2026-12-30. See [Status](STATUS.md#versions-and-delivery) for source and installation versions. The [roadmap](ROADMAP.md) owns sequence; this page owns release acceptance.

## Two reference games

- **Top-down collection:** movement, collisions, collection, scoring, a gate and victory, damage/failure, start/level/result scenes, HUD, audio, animation and restart.
- **Platformer:** gravity/jump, static and moving platforms, damage/death triggers, checkpoints and completion, reusing menus/HUD/audio/animation and proving physics/instance identity together.

Both must be created mainly in Studio. Writing GDScript or other supported behavior in its built-in text editor is allowed; external IDE/LSP is optional. Hand-editing generated projects cannot satisfy a gate. Preserve portable author projects, from-blank steps and corresponding build/run records. Source 0.3.6 records the [complete first-game author task](FIRST_2D_GAME.md) and [scoped browser/VM/Godot acceptance](test-results/full-blank-topdown/README.md); this is one gate context, not completion of the milestone.

## Required exit gates

| Gate | Required result | Current boundary |
| --- | --- | --- |
| Definitions and reuse | Clear provenance for OC, projection, instance and resource; reusable objects/fragments with identifiable edit targets/order | The first from-blank game uses fresh definitions, a player projection and registered media; the [second game](SECOND_2D_GAME.md) reuses one definition for three decks and imports three original media resources. Installed acceptance remains open |
| 2D scene and camera | Off-viewport editing, correct player framing and combined collision/trigger/animation/audio/HUD | The first from-blank game joins camera, physics, triggers, animation, audio and HUD; [Sky Crossing](test-results/from-blank-platformer/README.md) verifies platform motion and instance reuse. The full [platformer run](test-results/full-blank-platformer/README.md) joins triggers, animation, audio commands and HUD in a fixed viewport. Installed checks remain open |
| Game flow | Start→play→win/loss→restart, same-scene restart, pause/resume, keyboard/mouse menus and clear focus/resize behavior | The first blank-authored game passes original/relocated source-project windows, menus, pause/focus/release and restart; [Sky Crossing](test-results/platformer-course/README.md) verifies fall recovery and completion. [Second Chance](test-results/full-blank-platformer/README.md) passes full editor authoring, loss, retry on both sides of activation, menu exit and completion. Installed acceptance remains open |
| Persistent progress | At least one progress item survives gameplay exit/relaunch and missing, corrupt, foreign, incompatible and interrupted writes have defined outcomes | A [hosted Godot fixture](test-results/game-progress-runtime/README.md) uses the [progress port](GAME_PROGRESS.md#run-a-godot-project-with-progress) for selected values across launches. The [reference game](test-results/topdown-progress/README.md) adds in-game Continue and protects competing saves. Source 0.3.9 verifies [interruption and relaunch](test-results/game-progress-recovery/README.md) on the Linux host. [Both hosted games](test-results/checkpoint-progress/README.md) now exercise explicit recovery. The second also checks both publish and acknowledge after an interrupted save. [Separate player transfers](test-results/progress-transfer/README.md) cover both games and interrupted import on Linux. |
| Sustained execution | Each game actually played for at least thirty minutes, beyond old 128-event/1024-state cumulative thresholds; bounded memory and ledgers, runaway logic blocked | [Passed on the Linux source editor](test-results/project-playtest/README.md) for both real-time game windows. Periodic samples, queue peaks, retained output, process memory, same-tick rejection and clean exits are recorded. Installed repetition remains open. |
| Save and migration | Real save/reopen/cancel/conflict/missing-resource/interruption paths; both author archives restored and rebuilt at new roots | [Passed on the Linux source editor](test-results/portable-author-games/README.md) for both Blank games, including interrupted writes, repeat import, rejected incomplete packages and exact reconstruction. Installed-candidate acceptance remains separate |
| Standalone distribution | Games start on clean Linux x86_64 without Godot/Cargo; pinned tools/templates, complete inventory/digests, cancellation/failure never produce false success | [Passed for two Linux x86_64 players](test-results/linux-player/README.md) exported from the source editor, including Chinese/Japanese font use, task cancellation, digest validation and isolated launch. Generated source ZIPs remain a separate channel. |
| Installed candidate and regression | Repeat both creation/delivery tasks in the current installed Studio candidate; both generated games again receive thirty-minute sessions; three languages and recovery paths work | [Linux 0.4.2 source editing](test-results/release-0.4.2/README.md) covers a narrower workflow. Both full creation and delivery runs remain open. |

The first standalone target is **Linux x86_64**. Windows/macOS/Android and other backends require separate scope and evidence. Studio's Chinese, English and Japanese UI must be checked. Games must declare, package, actually use and have permission to distribute their Chinese/Japanese fonts; development-machine fonts cannot stand in for this closure.

[A staged desktop build](test-results/prepared-editor/README.md) covers native delivery from restored copies. Its bundled host also completed both sustained runs through Chrome. The [check before the 0.4.7 version change](test-results/assembly-review-inputs/README.md) also takes one saved scene change through a new assembly build and reaches that scene in the running game. It exercises interruption recovery on dedicated checkpoint and collection fixtures. The installed gate still requires both complete creation and delivery runs, including recovery, transfer and all three interface languages.

## Sequence and replaceable implementation

The first game's authoring workflow, [storage tests](test-results/game-progress-storage/README.md) and [hosted runtime checks](test-results/game-progress-runtime/README.md) have separate evidence. The `progress-contract` gate passes for the hosted Linux path. Standalone and other platform saves require separate checks. Both games now pass the source-editor [sustained play gate](test-results/project-playtest/README.md). Both passed the [Linux standalone gate](LINUX_PLAYER.md) with session-only state. The hosted thirty-minute runs and the shorter standalone checks are recorded separately. Release 0.5.0 also requires regression and a repeat of recovery and migration on the installed candidate. A feature count or average maturity score cannot offset a failed gate.

Stable identities, revisions, commands, plans, observations and recovery are migration assets. Current Web/Node/Tauri code is replaceable by the future ns-nova implementation. GUI, storage/process host and Godot/Bevy adapters retain distinct responsibilities. Native rewrite, generic RPC and permanent dual GUI are not prerequisites.

Placement/reuse must prove usable in the reference levels; a complete TileMap/automatic terrain system is not predetermined. Dynamic rigid bodies, rotating platforms, skeletal animation, networking, full Bevy parity and complete 3D are not default gates. Pause-menu restart is a separate transaction and is not implied by working in-play restart.

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="050可完成并交付小型-2d-游戏"></a>
<a id="两款参考游戏"></a>
<a id="必须通过的出口"></a>
<a id="实施顺序"></a>
<a id="可替换的实现"></a>
