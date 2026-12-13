# Cross-file navigation in the source editor

13 December 2026 · working tree after 0.3.7 · [User guide](../../PROJECT_BUILD.md#visit-another-file-from-the-source-editor) · [Lese reads](../../LESELANG_CONTROL.md#list-files-with-navigable-matches)

## What changed on screen

The [two-scene run](cross.json.gz) opened a speed issue in `demo.json`, then used **Next file** and **Previous file** in the source editor. Both directions selected the speed field. The earlier color error in `demo.json` did not match the search. A pointer click in the 390 px Chinese layout selected the value `-253` in `audio.json`. The browser checked the English and Japanese controls at the same width.

| Review | File scope | Destination order | Original row indices |
| --- | --- | --- | --- |
| Initial | All files | `audio.json`, `demo.json` | 2, 1 |
| After the color repair | One file at a time | `demo.json`, `audio.json` | 0, 1 |
| Same report | All files | `audio.json`, `demo.json` | 1, 0 |

The original diagnostic indices changed after the repair. The selected ranges remained `[385, 388)` in `demo.json` and `[396, 400)` in `audio.json`. The single-file selection followed the destination, including after **Back to problems**. The all-files selection retained the global F8 order. The browser recorded four explicit plans and two guarded saves. None came from the six file steps.

A draft disabled both file buttons and kept the caret. Saving retired the source walk. An external edit to the destination left the current source and selection intact. The direct report return also rejected the changed assembly. The host tests checked original indices and file destinations against the protocol 4 Rust VM with the author directory offline.

## Results

| Run | Passed | Coverage |
| --- | ---: | --- |
| [Two scenes](cross.json.gz) | 27 | Exact positions, forward and reverse steps, three languages, both scopes, focus, drafts and changed files |
| [Mixed report](mixed.json.gz) | 21 | Counts, matching rows, return scope, recheck and a clean report |
| [Single repair](simple.json.gz) | 10 | Source fidelity, BOM and CRLF preservation |
| [Generation](generate.json.gz) | 8 | Explicit Godot generation from a reviewed snapshot in a separate session |
| [Editor and domain](ui.tap.gz) | 378 | File ordering, revision checks, interrupted reads, focus and source-session ownership |
| [Lese and host](lese.tap.gz) | 103 | Native worker, original task indices, file grouping, cancellation and grant checks |
| [HTTP and controls](http.tap.gz) | 102 | Local service and real Godot integration |
| [Other Lese suites](extra.tap.gz) | 74 | Worker, transport, runtime, progress and controls |

All listed tests passed without skips. [Verification metadata](verification.json) lists arguments, versions and file hashes. Browser sessions used disposable projects on Linux x86_64. Screenshot names refer to local captures. The runs did not exercise installed desktop builds, mobile devices or Bevy.

## Reproduce

Use Node 24, Chrome and a prepared Studio core. Point `VIENTO_LESELANG_WORKER` and `VIENTO_LESELANG_TEST_WORKER` to the protocol 4 worker. Leave game engine paths unset for the first three cases.

```sh
node scripts/tests/world-build-cross-source-smoke.mjs /absolute/path/to/chrome
node scripts/tests/world-build-repair-smoke.mjs /absolute/path/to/chrome --mixed
node scripts/tests/world-build-repair-smoke.mjs /absolute/path/to/chrome
VIENTO_GODOT_BIN=/absolute/path/to/godot node scripts/tests/world-build-review-smoke.mjs /absolute/path/to/chrome --generate
```
