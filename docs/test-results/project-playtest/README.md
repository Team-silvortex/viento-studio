# Extended playtests of both reference games

**Passed on 2026-12-26** in the Linux x86_64 source editor after 0.4.2. Both sessions lasted at least 1,800 seconds on the game and wall clocks. Both ended through the game window with zero pending work and no diagnostics.

[Reproduce the runs](../../TESTING.md#extended-godot-playtests) · [Editor and CLI guide](../../PROJECT_PLAYTEST.md) · [Measurements and source fingerprints](results.json) · [Regression totals and checksums](checks.json)

## From World to the game window

The [driver](../../../scripts/tests/project-playtest-smoke.mjs) checked the SHA-256 of each [portable author archive](../portable-author-games/README.md) and extracted a fresh copy. The editor selected the assembly in World, reviewed its saved snapshot, built it with Godot and opened **Extended playtest** once. The test switched the live interface through English, Japanese and Simplified Chinese and reopened the panel without launching a second job. The pre-upgrade Lese 0.2.3 worker on protocol 4 read the current job during play and after exit. The final editor, worker and session counts agreed.

| Final panel | Wall s | Game s | Scene entries | Events published | State revisions | Deliveries handled / skipped | Samples retained |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Crystal Courtyard](courtyard-editor.png) | 1803.734 | 1801.399 | 804 | 802 | 1,607 | 1,604 / 0 | 16 of 1,802 |
| [Sky Crossing – Second Chance](crossing-editor.png) | 1802.544 | 1802.399 | 1,215 | 3,642 | 3,036 | 4,249 / 0 | 16 of 1,798 |

- [Crystal Courtyard](courtyard-game.png) used menu selection, pause, resume, movement and same-level restart. An observed pause held game time for 1.000 wall seconds. The driver sent 2,411 key presses. Godot applied 802 audio requests.
- [Sky Crossing](crossing-game.png) used horizontal movement, damage, loss and retry. The driver sent 2,429 key presses. Godot applied 1,214 audio and 2,428 animation requests and reported 607 completions. The per-visit animation command map peaked at 1 target. The latest completion retains both the command for that target and the global command position.

The driver checked all 85 and 49 extracted files, including workspace metadata, and 138 and 155 frozen files respectively. Their content hashes matched before and after each run. Studio removed both temporary runtime copies. An earlier Crossing test ended with signal 15 after its last reading at 1,116.999 seconds. The cause was undetermined. Its on-disk record still said `running` and contained no clean exit. The rerun started from a new extraction, with a new build and session. Only uninterrupted runs with visit-local cleanup count toward the gate.

## Retention and process measurements

Each game used one session ID throughout. The observer matched publication and delivery order, subscription and binding identity, media requests and command receipts during execution. Previous visits released their per-target playback positions. Both final records retained a bounded sample tail and the latest causal references. A sample cannot reconstruct every intermediate event.

The process output limit was 1 MiB across stdout and stderr. Crystal Courtyard produced 2,941,462 bytes and retained 832,773. Sky Crossing produced 3,764,003 and retained 857,858. The final session records occupied 946,568 and 972,915 bytes including logs and metadata.

| Process | Readings | Highest observed VmHWM, MiB | Median RSS + swap, readings 6–10, MiB | Median RSS + swap, last five, MiB | Largest sampled RSS + swap, MiB |
| --- | ---: | ---: | ---: | ---: | ---: |
| Courtyard · Studio service | 30 | 343.8 | 236.4 | 232.6 | 336.1 |
| Courtyard · Godot | 30 | 293.3 | 279.7 | 158.3 | 293.3 |
| Crossing · Studio service | 30 | 330.3 | 183.1 | 181.8 | 336.6 |
| Crossing · Godot | 30 | 315.9 | 170.2 | 162.8 | 315.9 |

The driver read Linux process status at roughly one-minute intervals. Memory pressure moved some pages into swap and evicted file-backed pages. RSS plus swap gives context for changes in RSS. It cannot measure the entire heap or establish a memory ceiling for arbitrary author scripts. The table covers the Studio service and Godot process only. Queue limits, the visit-local map, final pending counts and sample retention are checked separately.

## Failure and control checks

The [limits probe](../../../scripts/tests/project-playtest-limits-smoke.mjs) used a separate modified menu in a disposable project. Its five sessions shared one frozen build.

| Case | Observed outcome |
| --- | --- |
| Editor cancellation | The editor, session record and native worker agreed on cancellation and an incomplete observation. |
| Work spread across physics ticks | 1,201 subscriptions registered, 300 publications, 300 handled deliveries and 4,200 state revisions. Clean exit. |
| Callback publishing recursively | The next same-tick publication was rejected after 128. The host reported `runtime_behavior_event_limit` with the frozen menu source. |
| Ordinary interactive preview | The same paced workload still hit `runtime_behavior_state_limit` in the finite mode. |
| No heartbeat | The host stopped the run after 20.755 seconds with `runtime_playtest_stalled`. |

A separate Godot fixture checked an animation entry caused by completion, including its actual subscription, delivery and playback identities. A simulated 45-minute reader test also checked retention. Neither fixture contributed time to the two game sessions.

| Regression run | Passed | Skipped | Failed |
| --- | ---: | ---: | ---: |
| [Application](application.tap.gz) | 10,922 | 674 | 0 |
| [Build, UI, language and task checks](focused.tap.gz) | 181 | 0 | 0 |
| [Godot completion trigger](trigger.tap.gz) | 1 | 0 | 0 |
| [Rust Studio Core](core.log.gz) | 425 | 0 | 0 |

These runs and their application check used the adapter before the [LeseLang 0.5.1 upgrade](../leselang-0.5.1/README.md). The stored file hashes identify the exact playtest sources before the later diagnostic translations.

The application run checked 2,270 JavaScript files, the API contract and 1,046 test files. The focused run overlaps the application suite. Counts are per invocation. The linked TAP logs identify optional tests that were skipped.

## Scope

Node.js 24.21.0, Chrome/159.0.8154.112, Godot 4.7.2-viento-audiofix1, adapter 0.50.0, Xvfb, Mesa software rendering and synthetic XTest input. The runs used real elapsed time and unmodified author scripts. The loops exercised repeated restarts and retries. Earlier [Courtyard](../full-blank-topdown/README.md) and [Crossing](../full-blank-platformer/README.md) checks cover the other routes.

Audio evidence ends at command application. Audio routing changed briefly during the Courtyard run. These runs do not verify continuous audible output, a physical GPU, manual usability, an installed candidate, standalone distribution or other platforms. The selected playtest mode grants no progress storage.
