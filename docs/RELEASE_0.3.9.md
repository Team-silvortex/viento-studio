# Viento Studio 0.3.9

13 December 2026 · Source release

Build a two-scene platformer from an empty project or take a short film from a screenplay to an editable cut. Both workflows keep their sources and media in the author workspace. The examples below open from a full project archive.

## Build a second 2D game

[Sky Crossing – Second Chance](test-results/menu-recovery-order/Sky%20Crossing%20-%20Second%20Chance.viento.zip) starts the player on a crossing with moving platforms and a checkpoint. The [walkthrough](SECOND_2D_GAME.md) starts from Blank and uses the built-in editors.

- Configure gravity, jumping, one-way surfaces and moving platforms during [initial physics setup](SCENE_PHYSICS2D.md#build-a-crossing-from-blank). Bind a [course](test-results/platformer-course/README.md) with a fall threshold, checkpoint, explicit respawn position and completion target.
- Give a character [health and damage feedback](test-results/character-health/README.md). Select that character for recovery and [put Retry first](SECOND_2D_GAME.md#put-try-again-first) in the menu. The selected order determines the first keyboard choice.
- In the separate Linux hosted progress workflow, [review an interrupted save](GAME_PROGRESS.md#recover-an-interrupted-save) before deciding how to recover it. The [relaunch checks](test-results/game-progress-recovery/README.md) also cover returning to Crystal Courtyard. A normal run leaves progress disabled.

## Edit and preview a Short

Choose **Film → Vertical narrative Shorts** to add an [episode brief](FILM_SHORTS.md), or import [Last Train with two saved cuts](test-results/film-timeline/Last%20Train.viento.zip). The standard Film starter remains available.

1. Plan shots with stable IDs, register picture and sound sources, check the duration budget and export the storyboard or edit manifest.
2. Open **Edit timeline**, choose a frame rate and [trim, split, move or replace clips](FILM_TIMELINE.md). Each saved cut keeps its parent. Changing a cut requires a fresh review candidate.
3. [Play across clips](FILM_TIMELINE.md#play-across-clips), drag the playhead and return to the corresponding source frame. Registered audio cues follow the cut. The preview mutes embedded video sound. Export the frame-based timeline or review an externally produced MP4.

## Inspect the same data through Lese

The default World catalog stays at 32 operations. The [menu scope](LESELANG_CONTROL.md#menu-edit-scope) supports recovery and ordering previews. The [progress scope](LESELANG_CONTROL.md#game-progress-read-scope) adds recovery inspection. The [film scope](LESELANG_CONTROL.md#film-episode-scope) provides twelve reads and six pure previews. A script can locate a frame and inspect audio offsets without starting playback or saving the project.

## Delivery scope

See [source verification](test-results/release-0.3.9/README.md) for the versioned checks and [status](STATUS.md) for installed coverage. Standalone game delivery, independent film mixing, final movie rendering and real-device audio latency remain open. This source release does not replace the installed app.
