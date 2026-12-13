# Continue a review after a saved repair

13 December 2026 · working tree after 0.3.7 · [Editor guide](../../PROJECT_BUILD.md#continue-after-a-repair) · [Lese reads](../../LESELANG_CONTROL.md#continue-after-a-saved-repair)

## What the author sees

In the [mixed report](mixed.json.gz), the author saved a speed fix and introduced a size error. The refreshed list put size first and color second. The editor kept the search and severity filter, scrolled to color and focused **Open source**. At 390 px the label and button fit in Chinese, English and Japanese. **F8** selected the invalid color in the new text. **Back to problems** returned to that row. Neither action started a plan or saved a file. Changing the search cleared the highlight.

In the [two-scene assembly](cross.json.gz), a save fixed color while the selected speed error remained. The editor followed speed to its new position and marked it **Still reported**. A recheck without a save made no recommendation. Fixing the only matching problem in the selected file kept its zero count and focused **Next file**. The other member opened only after an explicit navigation action.

The editor tests also cover input during a running plan, stale or changed locations, and the fallback to a new match. The comparison tests pair duplicates before filtering and wrap in previous report order. The Rust VM supplied current locations and matching indices to the shared host rule. No additional task operation, permission or write was introduced.

## Results

| Run | Passed | Coverage |
| --- | ---: | --- |
| [Mixed report](mixed.json.gz) | 23 | Surviving issue ahead of a new one, F8, return focus, localization, clean report |
| [Two scenes](cross.json.gz) | 29 | Unresolved issue, empty file, draft and external edit checks |
| [Single repair](simple.json.gz) | 10 | Source fidelity including BOM and CRLF |
| [Generation](generate.json.gz) | 8 | Separate explicit generation from a reviewed Godot snapshot |
| [Editor and domain](ui.tap.gz) | 388 | Saved review admission, matching, focus and filter lifetime |
| [Lese and host](lese.tap.gz) | 103 | Task identity, native worker reads, grants and cancellation |
| [HTTP and controls](http.tap.gz) | 102 | Local services and Godot integration |
| [Other Lese suites](extra.tap.gz) | 74 | Worker, transport, runtime, progress and controls |

All listed checks passed without skips. [Verification metadata](verification.json) records the test arguments, versions, and source and output hashes. Browser tests used disposable projects on Linux x86_64. Screenshot names point to local captures. A narrow browser viewport covers layout only. Installed desktop builds, mobile devices and Bevy were outside this run.

## Reproduce

Use Node 24, Chrome and a prepared Studio core. Set `VIENTO_LESELANG_WORKER` and `VIENTO_LESELANG_TEST_WORKER` to the same protocol 4 worker. Leave game engine paths unset for the first three runs.

```sh
node scripts/tests/world-build-repair-smoke.mjs /absolute/path/to/chrome --mixed
node scripts/tests/world-build-cross-source-smoke.mjs /absolute/path/to/chrome
node scripts/tests/world-build-repair-smoke.mjs /absolute/path/to/chrome
VIENTO_GODOT_BIN=/absolute/path/to/godot node scripts/tests/world-build-review-smoke.mjs /absolute/path/to/chrome --generate
```
