# Play a built game for longer

Use **Extended playtest** to exercise a saved 2D game through repeated room changes, restarts and retries. Studio opens a separate Godot window and follows the same build for up to 45 minutes. The [Linux reference runs](test-results/project-playtest/README.md) use two games built from their portable author archives.

Studio 0.4.3 supports this workflow for generated Godot assemblies. A single scene, an existing external `project.godot`, a Bevy build and the installed 0.4.2 release have different run paths.

A separate [Linux desktop run](test-results/desktop-playtest/README.md) reached 1,803 seconds of play in Sky Crossing and 1,801 in Crystal Courtyard. Both closed with zero pending work. The [repeat instructions](TESTING.md#staged-linux-build-and-run) distinguish a quick wiring check from a full session.

## Start from the editor

1. Save the documents you want to test. In **World**, select the **Project assembly**, open [Build review](PROJECT_BUILD.md#review-from-world) and check its members and entry scene.
2. Continue to **Build and run** with the Godot backend and choose **Build project**. Use **Extended playtest** beside **Window preview**. The button needs a matching frozen build and a ready tool. If an older build fails the adapter check, build a fresh copy.
3. Play in the game window. The panel shows elapsed and in-game time, the current scene and visit number, published events, state revisions, pending work and the most recent event and state key. The visit number counts all scene entries across this run.
4. Close and reopen the build panel to check the same task. A game pause holds game time while observations continue. Closing the panel leaves the game running.
5. Close the game window normally to finish. Wait for the final status and zero pending items. **Cancel task** interrupts the run and leaves an incomplete observation. The last valid counts remain useful when diagnosing a failure.

The launch uses the selected build's frozen inputs. Save and rebuild to include later edits. Extended playtest has no save access. To check Continue or checkpoints, choose [Playtest with saves](EDITOR_PROGRESS.md) in the editor or start a [hosted run](GAME_PROGRESS.md#run-a-godot-project-with-progress) from the CLI.

## Start from a terminal

Use the directory containing `build.json` and the trusted tool used for that build.

```sh
node scripts/project-build.mjs --command run --build "$BUILD_DIRECTORY" \
  --godot "$VIENTO_GODOT_BIN" --playtest
```

`--playtest` selects an interactive window. To cap the run earlier, add `--timeout-ms` with a value from 1 to 2700000. Import has its own ceiling of 30 seconds. Replay programs, verification cases, capture, progress profiles and live author targets are rejected in this mode. Use the [finite run](PROJECT_BUILD.md#runtime-records-and-retention) when you need exact frame positions or a case verdict.

## Read the result

The editor issues one run request for the selected build with `mode` set to `playtest`. The build service owns the process and cancellation. The CLI reports the session directory. Under `sessions/<session-id>/session.json`, inspect these fields after the process exits.

| Field | Meaning |
| --- | --- |
| `status`, `lifecycle`, `diagnostics` | Process outcome, observed start and clean closure, and errors with frozen source references when available |
| `playtestOverlay.files` | Paths and hashes of the session-only adapter files, including the original hash for each replacement |
| `playtest.latest` | Session, assembly, scene, visit, time, monotonic totals, last publication and state key, latest delivery and media receipts, queue peaks and any rejected budget |
| `playtest.recent`, `playtest.retention` | Up to 16 compact observations with total, retained and dropped counts |
| `playtest.pending` | Outstanding event deliveries, completion deliveries, audio requests and animation requests |
| Run phase `outputRetention` | Byte counts for the separate [rotating process log](BACKEND_MIDDLEWARE.md#interactive-project-output) |

For automation, the [typed Lese query](LESELANG_CONTROL.md#inspect-an-extended-playtest) returns the same bounded summary that the editor uses. It requires the current job ID. The editor resolves the scene title from the matching frozen build.

[Two complete timed runs](test-results/prepared-editor/README.md) used this path with the desktop resources and the bundled Node. The editor window for these two runs was Chrome. The report keeps a separately interrupted attempt out of the totals.

## What the counters prove

The host verifies the frozen build and prepares a temporary runtime copy. The session overlay substitutes an observer and a scheduling budget in that copy. It records the file hashes and removes the playable copy on exit. The saved project and generated source artifacts keep their original bytes.

The [policy](../engine/project-playtest.mjs) separates three kinds of state.

- **Work per burst.** Admission uses integer credits. One burst admits up to 128 publications, 1,024 state mutations, 256 audio requests, 256 animation requests or 64 scene visits on their respective counters. Each dimension replenishes linearly over 60 physics ticks. All dimensions of a request must fit together. Recursive callbacks in the same tick receive no new credit.
- **Live work and identity.** Subscription IDs, publication sequences, revisions, request IDs and command sequences continue across replenishment. Event and completion queues keep up to 64 messages each with up to 64 live recipients. Each media queue holds up to 64 requests. The observer checks delivery order, binding and scene ownership, matching applied commands and pending work at exit. Per-instance playback positions belong to the current visit. A completion can refer to an earlier command than the most recently issued one.
- **Retained observations.** Godot emits a start, approximately one sample per second and a terminal observation. The reader checks identity, order and counters and keeps the latest causal references independently of the rolling samples. A missing heartbeat for 20 seconds stops the owned process. A malformed observation, rejected burst, cancellation or missing clean close cannot earn a successful result.

The summary cannot reconstruct intervening frames, state values or every callback. The session leaves `events` empty and `runtime` null. An applied sound command records the engine action only. The limits cover Studio's gameplay services and retained data. A trusted game script can still allocate its own memory or block the engine. Run only projects and tools you trust.
