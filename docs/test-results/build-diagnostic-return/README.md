# Return to a current report after inspecting a source

13 December 2026 · Linux x86_64 · Working tree after 0.3.7 · [Editor guide](../../PROJECT_BUILD.md#return-to-the-same-report) · [Lese reads](../../LESELANG_CONTROL.md#read-navigable-diagnostic-indices)

**Back to problems** restored the same plan across two assembly members. The cross-file session made two explicit plan requests and one guarded save. All five successful returns reused the current report. After an external edit in a different member, the task remained readable but the refreshed host selection and the original World request both indicated that the report was stale.

## Browser checks

| Session | Passed | Observed result |
| --- | ---: | --- |
| [Two member files](cross.json.gz) | 9 | The first return at 390 px restored the filtered row. After a save and recheck, the second member retained the Remaining filter. Three quick returns changed the search from zero to one to two matches. A hidden row focused search. F8 became available again at two matches. No return changed the source selection. |
| [Mixed problems](mixed.json.gz) | 17 | A repaired field changed the comparison totals. Clearing filters revealed the remaining issues. A draft blocked navigation and saving retired the old order. |
| [Single repair](simple.json.gz) | 9 | The non-entry scene kept its BOM and CRLF line endings. Rechecking targeted the original assembly. |
| [Godot generation](generate.json.gz) | 8 | In a separate session, explicit generation used the reviewed snapshot. No review or return started a game. |

## Regression checks

| Group | Passed | Scope |
| --- | ---: | --- |
| [Editor and domain](ui.tap.gz) | 347 | Scene and assembly review, replaced tasks, hidden rows, cancellation, delayed responses, repeated close events and translations |
| [Lese and host](lese.tap.gz) | 95 | Real Rust VM, task and selection checks after a sibling edit, grant boundaries and cancellation |
| [HTTP and controls](http.tap.gz) | 102 | Service integration, including real Godot cancellation and shutdown |

All three groups completed without failures or skips. [Verification metadata](verification.json) records arguments, file hashes and tool versions. The tests used disposable projects. The screenshot names in the browser reports refer to local captures. These runs did not test an installed desktop build, a mobile device or Bevy.

## Reproduce the browser checks

Use Node 24 and a prepared Studio core. Point `VIENTO_LESELANG_WORKER` and `VIENTO_LESELANG_TEST_WORKER` at the prepared protocol 4 worker. Run the first three checks without a configured game engine.

```sh
node scripts/tests/world-build-cross-source-smoke.mjs /absolute/path/to/chrome
node scripts/tests/world-build-repair-smoke.mjs /absolute/path/to/chrome --mixed
node scripts/tests/world-build-repair-smoke.mjs /absolute/path/to/chrome
VIENTO_GODOT_BIN=/absolute/path/to/godot node scripts/tests/world-build-review-smoke.mjs /absolute/path/to/chrome --generate
```
