# Interrupted save and relaunch

13 December 2026 · Linux x86_64 · Working tree based on 0.3.8

A [reviewed recovery](../../GAME_PROGRESS.md#recover-an-interrupted-save) restored selected player data in a new hosted Godot process. The [verification record](verification.json) lists the base commit, source digests, exact test groups and hashes of the compressed logs. Local paths in the logs use `<checkout>`, `<home>` and `<run>`. The four-scene browser check below exercises a separate editor task.

## Storage and process boundaries

An isolated writer received `SIGKILL` at each boundary. No player data from an installed application was used. Ordinary gameplay could not load the blocked slot. CLI review and the [native Lese read](../../LESELANG_CONTROL.md#read-an-interrupted-save-decision) agreed and left the files intact. Only a separate CLI apply could change the outcome. Replaying either review failed without changing the slot.

| Interruption | Explicit decision | Fresh process with relocated build |
| --- | --- | --- |
| Candidate synced, prior commit intact | Publish the verified candidate at generation 4 | Loaded 42, saved 43 at generation 5 |
| Candidate already published, confirmation lost | Acknowledge generation 6 with the same file identity | Loaded 84, saved 85 at generation 7 |

[Slot checks](slot.json.gz) covered 17 CLI processes and seven native worker reads. [Hosted checks](hosted.json.gz) covered six Godot processes, 25 CLI invocations and seven native reads. The 32 author files and 62 frozen files matched their initial digests, including the relocated copy. The storage and host tests cover missing, corrupt, foreign and incompatible records, active and unknown owners, changed files, cancellation and uncertain publication.

## Continue in Crystal Courtyard

The [windowed check](menu.json.gz) ran ten sessions and three native reads. A separate writer used the game's previously earned values and stopped after syncing its candidate. After explicit recovery, the new menu showed one of three crystals and two health. Continue restored those values at spawn. Revisiting the collected crystal did not award another point or trigger a save. A competing save was protected. Invalid data and a run without the grant stayed protected as well. The 108 author files and 142 frozen files matched their initial digests.

This tests cooperating processes with a Linux `/usr/bin/flock` lease. It covers interruption of the storage writer, not a power cut. On a host without the lease, or with an unsealed lock, ambiguous evidence stays in place. The test does not establish full scene restoration, other platforms, standalone persistence or an installed Studio build.

## Four-scene repair cycle

[Chrome and Rust VM results](repair.json.gz) cover eight checks. All four members reported a problem on the same property. Each pair shared a basename, identical source bytes and range. Six saves returned to the same assembly. Seven plans reported **4 → 4 → 3 → 2 → 1 → 1 → 0** issues. The editor selected the correct full path and range, followed an unresolved issue, wrapped to a surviving issue and found a new one. When the plan was clean, no stale selection remained. All four scenes matched their original valid bytes. This exercise stopped at the plan.

## Repeat the checks

Use Node 24, a prepared native Studio core, the protocol 4 Lese worker, Godot 4.7.2-viento-audiofix1, Chrome, Python 3 and Xvfb. Bind `VIENTO_STUDIO_CORE_BIN`, `VIENTO_LESELANG_WORKER` and `VIENTO_GODOT_BIN` to trusted absolute paths. Use fresh directories under `/tmp`. The interruption probes terminate only disposable child writers.

```sh
run=$(mktemp -d /tmp/viento-recovery-XXXXXX)
export VIENTO_LESELANG_TEST_WORKER="$VIENTO_LESELANG_WORKER"
node scripts/tests/game-progress-workflow-smoke.mjs "$run/slot"
node scripts/tests/game-progress-runtime-smoke.mjs "$run/hosted" --recovery
node scripts/tests/topdown-progress-native-smoke.mjs "$run/menu" --recovery
node scripts/tests/world-build-repair-cycle-smoke.mjs /absolute/path/to/chrome
```

The focused suites passed with no skips or cancellations. [Progress](progress.tap.gz) passed 153 tests, [other Lese suites](lese.tap.gz) passed 222 and [build review and editor](editor.tap.gz) passed 200. These results cover the selected groups only.
