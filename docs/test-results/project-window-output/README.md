# Interactive Godot project output

**Passed on Linux x86_64, 2026-12-13.** The source editor was a working tree based on [0.4.1](../../RELEASE_0.4.1.md). This check reproduces an early stop caused by cumulative process output.

The [driver](../../../scripts/tests/project-window-output-smoke.mjs) used the [Crystal Courtyard author tree](../full-blank-topdown/author-final/) in an isolated workspace. It kept the title script's parameter declarations and replaced the behavior in the copy. The probe printed 152 lines of 8,192 bytes at intervals of at least 64 ms, printed a unique Unicode marker and requested normal window closure. Chrome selected the project in World, reviewed the assembly, generated it and launched the Godot window under Xvfb with software rendering.

| Measurement | [Before](before.json) | [After](after.json) |
| --- | ---: | ---: |
| Time from Window to terminal job | 12.696 s | 15.436 s |
| Outcome | `build_process_output-limit` | Succeeded, zero diagnostics |
| Task log in UTF-16 units | 1,055,981 | 1,255,382 |
| Task log retained | 32,768 | 32,768 |
| Raw events observed | 3 | 5 |

The two runs used the same snapshot, output probe, browser, Godot and native Lese worker. The second driver added checks of the persisted session after the success assertion. The two driver hashes identify that difference.

The completed run phase received **1,247,979 bytes** of decoded UTF-8, retained 976,411 and removed 271,568. The marker occurred once in the saved run output and once in the visible task tail. The editor and `studio.task.summary` agreed on task retention. A `studio.task.logs` request from zero reported a gap of 1,222,614 UTF-16 units. Reading from offset 1,254,162 returned the same marker and suffix as the editor. The author files matched the copy taken immediately before review.

A separate [CLI build and run](cli.json) used an independent copy with the same probe and snapshot. It closed successfully with zero diagnostics and kept the end marker. Its run phase retained 976,414 of 1,247,982 bytes.

The [focused tests](../../../scripts/tests/project-window-output.test.mjs) cover sustained rotation, rapid output, a split character, protected errors, per-pipe source lookup, late cancellation, timeouts, observer failure and the finite modes. The [commands and fingerprints](verification.json) link the [regression log](window.tap.gz) and [tool probes](tool-probes.tap.gz). The probe rerun supplied the two local Bevy executables for the three initially skipped checks. See [reproduction steps](../../TESTING.md#godot-project-window-output).

The [output policy](../../BACKEND_MIDDLEWARE.md#interactive-project-output) applies only to interactive Godot project windows. This short title-screen run did not exercise actual play in either game, test a packaged installation or lift cumulative gameplay limits. The [thirty-minute milestone](../../MILESTONE_0.5.0.md) remains open.
