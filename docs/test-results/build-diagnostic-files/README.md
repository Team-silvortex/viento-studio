# Compare consecutive plans by file

13 December 2026 · Linux x86_64 · Working tree after 0.3.7 · [Editor guide](../../PROJECT_BUILD.md#compare-changes-by-file) · [Lese operation](../../LESELANG_CONTROL.md#read-changes-by-file)

## What the two-scene run showed

The editor and the Rust worker returned identical counts for each comparison. The assembly began with two errors in `demo.json` and one in `audio.json`. Each speed error had the same property path. A color repair cleared one problem. The second repair cleared the speed error in `demo.json`.

| Review | File | Resolved | Remaining | New |
| --- | --- | ---: | ---: | ---: |
| After the color repair | `demo.json` | 1 | 1 | 0 |
| | `audio.json` | 0 | 1 | 0 |
| After the speed repair | `audio.json` | 0 | 1 | 0 |
| | `demo.json` | 1 | 0 | 0 |

Selecting a filename changed the file filter and narrowed the history. The search term, severity, change filter and global totals stayed intact. After **Clear filters**, the repaired file remained available in **Changes by file**. Selecting it revealed its previous speed error without enabling a jump to the obsolete range. The [full run](cross.json.gz) recorded four explicit plan requests and two guarded saves. Only `demo.json` changed on disk.

## Recorded checks

| Session | Passed | Coverage |
| --- | ---: | --- |
| [Two files](cross.json.gz) | 15 | Two exact file identities, 390 px table selection, current and resolved-only files, source navigation and a rejected return after an external edit |
| [Mixed problems](mixed.json.gz) | 19 | One resolved, one remaining and one new issue in a single file. Chinese, English and Japanese tables fit at 390 px. A later clean plan disabled navigation. |
| [Single repair](simple.json.gz) | 10 | A clean report kept the previous file and counts for reference. The author source retained its BOM and CRLF line endings. |
| [Godot generation](generate.json.gz) | 8 | Explicit generation used the reviewed snapshot in a separate session. |
| [Editor and domain](ui.tap.gz) | 357 | Duplicate occurrences, no-file counts, 512 source groups, invalid rows outside a page, stable focus and stale buttons |
| [Lese and host](lese.tap.gz) | 103 | Real Rust VM, multi-page counts, UTF-8 path size checks, stale comparisons, cancellation and revoked reads |
| [HTTP and controls](http.tap.gz) | 102 | Service integration, including real Godot cancellation and shutdown |
| [Other Lese suites](extra.tap.gz) | 74 | Control UI, menus, progress, runtime, worker tools and transport |

All recorded suites passed without skips. [Verification metadata](verification.json) records the arguments, source hashes and tool versions. Browser checks used disposable author projects. Screenshot names in the reports refer to local captures. These runs did not cover an installed desktop build, a mobile device or Bevy.

## Reproduce the browser checks

Use Node 24 and a prepared Studio core. Point `VIENTO_LESELANG_WORKER` and `VIENTO_LESELANG_TEST_WORKER` at the prepared protocol 4 worker. Run the first three checks without a configured game engine.

```sh
node scripts/tests/world-build-cross-source-smoke.mjs /absolute/path/to/chrome
node scripts/tests/world-build-repair-smoke.mjs /absolute/path/to/chrome --mixed
node scripts/tests/world-build-repair-smoke.mjs /absolute/path/to/chrome
VIENTO_GODOT_BIN=/absolute/path/to/godot node scripts/tests/world-build-review-smoke.mjs /absolute/path/to/chrome --generate
```
