# Visit matching files in a build report

13 December 2026 · working tree after 0.3.7 · [Editor guide](../../PROJECT_BUILD.md#move-between-matching-files) · [Lese reads](../../LESELANG_CONTROL.md#list-files-with-navigable-matches)

## Two scenes with the same field

The [browser session](cross.json.gz) selected **Error**, **Remaining** and `/speed`. Both assembly members reported that property. Selecting a file left all three filters intact. The first row in the report came from `demo.json`, so the order differed from an alphabetical sort.

| Start | Action | Destination | Current diagnostic index |
| --- | --- | --- | ---: |
| All files | Next file | `demo.json` | 0 |
| `demo.json` | Previous file | `audio.json` | 1 |
| `audio.json` | Next file | `demo.json` | 0 |
| All files | Previous file | `audio.json` | 1 |
| `demo.json` after fixing its last issue and reviewing again | Next file | `audio.json` | 0 |

F8 opened the selected member’s speed value. **Back to problems** focused the same row and kept the position at 2 of 2. After the final repair, the retained selection showed zero issues. **Next file** reached the remaining member, then both directions stopped. The run recorded four explicit plan requests and two guarded saves. File selection and returning from source added no requests to either total.

The protocol 4 Rust VM read the paired file table and the per-file diagnostic indices. The tests compared their combined indices with the full navigable set, including while author files were offline. A location without a revision can appear in the editor but cannot supply a navigable index. Local search, focus and cycling require no new host grant.

## Startup regression

An early World open timed out during the initial walkthrough. Pausing the first project index request in Chrome reproduced the premature entry point before the fix. The same check now verifies that the host can advertise World while the editor waits for a workspace. World becomes available after index acceptance. The check uses the real local project response.

## Recorded checks

| Run | Passed | Coverage |
| --- | ---: | --- |
| [Two scenes](cross.json.gz) | 22 | Delayed index, both directions, 390 px Chinese, English and Japanese controls, F8, focus, no-match and single-match states |
| [Mixed report](mixed.json.gz) | 21 | File counts, restored filters, return to saved locations and clean review |
| [Single repair](simple.json.gz) | 10 | Review and save with BOM and CRLF preservation |
| [Generation](generate.json.gz) | 8 | Explicit Godot generation in a separate project |
| [Editor and domain](ui.tap.gz) | 370 | Duplicate names, unversioned matches, filtered-out selection, navigation ownership and the World readiness check |
| [Lese and host](lese.tap.gz) | 103 | Rust VM file order, membership, source ranges, cancellation, permissions and replaced tasks |
| [HTTP and controls](http.tap.gz) | 102 | Local service, native worker and Godot integration |
| [Other Lese suites](extra.tap.gz) | 74 | Control UI, worker, runtime and transport |

All listed runs completed without skips. The first HTTP run ended on a termination signal after 64 tests. The table and logs use the complete rerun on identical source hashes. [Verification metadata](verification.json) includes test arguments, versions and hashes. Browser sessions used disposable projects on Linux x86_64. Screenshot names refer to local captures. Installed desktop, mobile and Bevy runtime acceptance were outside this run.

## Reproduce

Use Node 24, Chrome and a prepared Studio core. Point `VIENTO_LESELANG_WORKER` and `VIENTO_LESELANG_TEST_WORKER` to the protocol 4 worker. Leave the game engine paths unset for the first three cases.

```sh
node scripts/tests/world-build-cross-source-smoke.mjs /absolute/path/to/chrome
node scripts/tests/world-build-repair-smoke.mjs /absolute/path/to/chrome --mixed
node scripts/tests/world-build-repair-smoke.mjs /absolute/path/to/chrome
VIENTO_GODOT_BIN=/absolute/path/to/godot node scripts/tests/world-build-review-smoke.mjs /absolute/path/to/chrome --generate
```
