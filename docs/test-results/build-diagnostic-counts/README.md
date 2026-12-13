# Open a file count and return to the original filters

13 December 2026 · working tree after 0.3.7 · [Editor steps](../../PROJECT_BUILD.md#open-a-count-and-return-to-your-filters) · [Lese calls](../../LESELANG_CONTROL.md#follow-a-file-count)

## What the author saw

The [two-file run](cross.json.gz) started with a warning filter, **New**, the search `/color` and `audio.json` selected. No rows matched. Selecting **Remaining** in `demo.json` showed its speed error. Selecting the corresponding count for `audio.json` showed that file’s speed error instead. **Restore previous filters** recovered all four choices, the original empty list and focus on the first button. Neither selection required a new plan or save.

In the [mixed report](mixed.json.gz), a single file contained a new issue, a remaining issue and a resolved issue. The following current positions came from the Rust VM. F8 selected the corresponding UTF-16 ranges in the editor after line ending normalization.

| Count selected | Original report index | Field | Selection [start, end) |
| --- | ---: | --- | --- |
| New | 0 | `/actors/0/size` | [286, 320) |
| Remaining | 1 | `/actors/0/color` | [337, 346) |

Both groups showed one issue. **Back to problems** returned to the selected row each time. The previous speed error stayed read-only. Chinese, English and Japanese controls fit the 390 px viewport and passed browser hit tests.

## Recorded checks

| Run | Passed | Coverage |
| --- | ---: | --- |
| [Two files](cross.json.gz) | 17 | Equal field paths, different files, no matches, repeated count selection, manual filter changes, repair and external edits |
| [Mixed report](mixed.json.gz) | 21 | New and remaining counts, native indices, F8 selection, return focus, restored filters and a later clean plan |
| [Single repair](simple.json.gz) | 10 | Clean comparison, disabled navigation, preserved BOM and CRLF |
| [Generation](generate.json.gz) | 8 | Separate explicit Godot generation from the reviewed snapshot |
| [Editor and domain](ui.tap.gz) | 362 | Unlocated and unversioned rows, same-ID snapshot replacement, obsolete buttons and pending source requests |
| [Lese and host](lese.tap.gz) | 103 | Real Rust VM, file counts to individual diagnostics while offline, expired jobs, revoked grants and cancellation |
| [HTTP and controls](http.tap.gz) | 102 | Local service and real Godot integration |
| [Other Lese suites](extra.tap.gz) | 74 | Control UI, menu, runtime, worker and transport |

All recorded runs passed without skips. [Verification metadata](verification.json) lists source and log hashes, arguments and versions. Browser tests used disposable projects on Linux x86_64. Capture names in the browser reports refer to local screenshots. Installed desktop builds, mobile devices and Bevy were outside this run.

## Reproduce

Use Node 24 with a prepared Studio core and Chrome. Set `VIENTO_LESELANG_WORKER` and `VIENTO_LESELANG_TEST_WORKER` to the protocol 4 worker. Leave engine paths unset for the first three cases.

```sh
node scripts/tests/world-build-cross-source-smoke.mjs /absolute/path/to/chrome
node scripts/tests/world-build-repair-smoke.mjs /absolute/path/to/chrome --mixed
node scripts/tests/world-build-repair-smoke.mjs /absolute/path/to/chrome
VIENTO_GODOT_BIN=/absolute/path/to/godot node scripts/tests/world-build-review-smoke.mjs /absolute/path/to/chrome --generate
```
