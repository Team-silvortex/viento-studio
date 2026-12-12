# Hosted Godot progress acceptance

**Passed on 2026-12-12 for the 0.3.5 working tree on Linux x86_64.** This run used a saved two-scene fixture, the public build/run CLI, generated Godot project code and an isolated external player directory. The [guide](../../GAME_PROGRESS.md#run-a-godot-project-with-progress) explains how to opt in. The [summary](verification.json) pins the exact inputs. The [full record](workflow.json.gz) contains CLI arguments, outputs, events and before/after inventories. Paths in it refer to disposable test data.

## What the player data did

| Process | Startup slot | Observed behavior | Published result |
| --- | --- | --- | --- |
| No grant | Disabled | No restore or save request, no player directory | None |
| First grant | Missing | Ordinary shared-state writes, including a transient key | Generation 1, best score 1 |
| New process | Ready, score 1 | Gameplay paused after a normal tick. A gameplay write was refused. The save was acknowledged during pause. | Generation 2, best score 2 |
| Relocated build | Ready, score 2 | Original build and author paths unavailable during this run, same external slot | Generation 3, best score 3 |

Each session began at state revision zero. The behavior restored values explicitly and only `best_score` reached disk. Paused gameplay stayed at one tick across eight process frames with unchanged game time. All three saved receipts matched the inspected storage revisions. Visit exit denied further access. Smoke mode and a foreign assembly were rejected without changing the slot. Three independent Rust VM calls read the final summary, key page and typed value at the same revision with zero proposals.

The [fixture](../../../scripts/tests/helpers/game-progress-runtime-author-fixture.mjs) and [workflow](../../../scripts/tests/game-progress-runtime-smoke.mjs) use the ordinary saved-project path. A test behavior drives the round and requests completion through the project coordinator. This scope excludes physical input, the [first full game](../full-blank-topdown/README.md), GUI Continue, a full scene checkpoint, automatic repair, player migration, standalone games, Bevy, installation and sustained play. The broader progress gate stays open. The [storage record](../game-progress-storage/README.md) covers disk failures separately.

## Lifecycle and evidence

| Concern | Boundary checked |
| --- | --- |
| L · Lifetime | One explicitly granted run, one frozen assembly and slot. Only the current admitted visit and binding can request a save. A new writer cannot change the pinned load. |
| E · Execution | Cancellation, timeout and process stop retire admission. Pending state capture loses permission to publish. An opaque callback may still finish late. |
| R · Resources | Closing retires the run endpoint and sockets and settles owned requests before the temporary runtime copy is removed. A client disconnect alone cannot revoke an in-flight publication. |
| C · Commit | The host selects the exact observed revision and reviews a replacement against the expected disk revision. A confirmed receipt advances that head. An uncertain result requires inspection and blocks automatic replay. |
| S · Side effects | The isolated slot changed. Hashes matched for 30 source inputs, 32 author files and 62 frozen files including the relocated copy. Lese only observed committed data. |
| I · Input | The physical keyboard, editor focus and IME are outside this fixture. The pause case checks gameplay time independently of transport processing. |

The [native transport probe](../../../scripts/tests/godot4-progress-transport-native.test.mjs) uses a competing writer and a real loopback load to verify the startup snapshot and binary64 precision. It injects ambiguous replies through a test double to check receipt ownership and refusal to retry. The live game run above uses the original generated transport.

## Reproduce

Use Node 24, the Godot and Rust worker binaries identified in [verification.json](verification.json) and an unused output directory. Set `VIENTO_GODOT_BIN` and `VIENTO_LESELANG_WORKER` to their absolute paths. From the repository root run

```sh
export VIENTO_LESELANG_TEST_WORKER="$VIENTO_LESELANG_WORKER"
export NODE_OPTIONS=--max-old-space-size=448
node scripts/tests/game-progress-runtime-smoke.mjs "$(mktemp -d /tmp/viento-progress-XXXXXXXX)"
```

[Run arguments and resource samples](resources.json) list separate serial commands. The workflow used 11 CLI invocations including four gameplay processes and three real VM reads. The sampled peak for the workflow was about 1,061 MiB. The monitor is external to the application and offers no system-wide memory guarantee.

| Selection | Passed | Skipped | Failed |
| --- | ---: | ---: | ---: |
| [39 files with Godot disabled](regression.tap) | 167 | 136 | 0 |
| [Targeted Godot cases with the tool enabled](native.tap) | 10 | 0 | 0 |
| [Lese progress control and host](lese.tap) | 23 | 0 | 0 |
| [Atlas and review fixtures](atlas-tests.tap) | 75 | 0 | 0 |

These commands overlap in scope. They do not represent a complete suite or all display-dependent cases. [Earlier memory incident](oom-diagnosis.json), [bounded comparison test](oom-fix-tests.tap) and [earlier samples](oom-fix-resources.json) retain their original scope. The two `interrupted-*.tap` fragments predate this acceptance and contribute no passing result.
