# Filter current problems by source file

13 December 2026 · Linux x86_64 · Working tree after 0.3.7 · [Editor guide](../../PROJECT_BUILD.md#filter-by-source-file) · [Lese operation](../../LESELANG_CONTROL.md#filter-diagnostic-indices-by-source-file)

## Two files with the same field

The assembly reported an invalid `color` and `speed` in `demo.json` and an invalid `speed` in `audio.json`. Selecting a file used its full relative path. The file counts stayed at two and one when a search for `/speed` hid the color error. Opening a problem and returning to the same report preserved the selected file, filters and source range.

| Review | Selected source | Original indices for `/speed` | What changed |
| --- | --- | --- | --- |
| First | `demo.json` or `audio.json` | `[1]` or `[2]` | Both files remained selectable even when an extra filter hid every row. |
| After fixing the color | `demo.json` or `audio.json` | `[0]` or `[1]` | The file selection survived the recheck. Both new indices agreed with the native worker. |
| After fixing speed in `demo.json` | `demo.json` | `[]` | The file remained selected with zero problems. Clearing filters exposed the remaining error in `audio.json` without another request. |

The [cross-file run](cross.json.gz) made four explicit plan requests and two guarded saves. One recheck followed a rejected return after an external edit. During the run, filtering, stepping and returning to a current report never requested a plan or saved a file. Only `demo.json` differed from the original author files at the end.

## Checks

| Session | Passed | Coverage |
| --- | ---: | --- |
| [Cross-file browser](cross.json.gz) | 13 | 390 px source selector, comparison totals, original row numbers, returns, stale destination, empty file and filter reset |
| [Mixed errors](mixed.json.gz) | 17 | Translations, narrow controls, severity and change filters, keyboard order, draft protection and clean recheck |
| [Single repair](simple.json.gz) | 9 | Save preserves BOM and CRLF. The repair returns to the original assembly. |
| [Godot generation](generate.json.gz) | 8 | Explicit generation uses the reviewed assembly snapshot in a separate session. |
| [Editor and domain](ui.tap.gz) | 351 | Exact case, duplicate filenames, disjoint folders, whole-report counts, zero matches and delayed navigation |
| [Lese and host](lese.tap.gz) | 99 | Native Rust VM, seven task reads, oversized results, revoked grants, cancellation and a read with the project directory offline |
| [HTTP and controls](http.tap.gz) | 102 | Service integration and real Godot cancellation and shutdown |
| [Additional Lese tests](extra.tap.gz) | 74 | Control UI, menus, progress, runtime, worker tools and transport |

The four regression groups passed without skips. [Verification metadata](verification.json) records arguments, file hashes and tool versions. The browser used disposable author projects. Screenshot names in the reports refer to local captures. Installed desktop, mobile device and Bevy testing remain outside this run.

## Reproduce the browser checks

Use Node 24 and a prepared Studio core. Point `VIENTO_LESELANG_WORKER` and `VIENTO_LESELANG_TEST_WORKER` at the prepared protocol 4 worker. Run the first three checks without a configured game engine.

```sh
node scripts/tests/world-build-cross-source-smoke.mjs /absolute/path/to/chrome
node scripts/tests/world-build-repair-smoke.mjs /absolute/path/to/chrome --mixed
node scripts/tests/world-build-repair-smoke.mjs /absolute/path/to/chrome
VIENTO_GODOT_BIN=/absolute/path/to/godot node scripts/tests/world-build-review-smoke.mjs /absolute/path/to/chrome --generate
```
