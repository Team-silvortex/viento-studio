# Keep filters across an explicit source recheck

13 December 2026 · Linux x86_64 · Working tree after 0.3.7 · [Editor guide](../../PROJECT_BUILD.md#keep-filters-when-rechecking) · [Lese task reads](../../LESELANG_CONTROL.md#read-navigable-diagnostic-indices)

## What changed on recheck

| Session | Checks | Observed result |
| --- | ---: | --- |
| [Mixed problems](mixed.json.gz) | 17 | Four plan requests and two guarded saves. A size error moved from New to Remaining. The retained New, Error and `/size` filters showed zero matches. Neither F8 direction opened an old source. Clear filters exposed both current problems without another request. The older VM request returned HTTP 409. |
| [Two member files](cross.json.gz) | 4 | A single guarded edit fixed a color and left a speed error in each scene. Their zero-based indices shifted from 1 and 2 to 0 and 1. The new VM order and the editor agreed. F8 and Shift+F8 selected the two distinct values. An external destination change stopped the next move and preserved the active selection. |
| [One repair](simple.json.gz) | 9 | A non-entry member retained its BOM and CRLF bytes through Save. The explicit recheck returned to the original assembly. A clean report cleared the old order. |
| [Godot generation](generate.json.gz) | 8 | Explicit generation used the reviewed assembly snapshot. The review itself dispatched no generation or run. |

The editor retains three local values only for a comparable nonempty plan. A refresh cannot restore a cleared filter. The VM remains stateless and needs the current task identity for each read. Text matching stays in the view. The existing `studio.task.read` grant and the six task operations are unchanged.

## Regression checks

| Group | Passed | Scope |
| --- | ---: | --- |
| [Editor and domain](ui.tap.gz) | 339 | One-time transfer, pending opens, zero matches, languages, input focus, dirty drafts and interrupted or replaced jobs |
| [Native Lese and host](lese.tap.gz) | 94 | Adjacent task IDs, repeated filters, index changes, permission checks, cancellation and stale reads |
| [HTTP and controls](http.tap.gz) | 102 | Service integration, including real Godot cancellation and shutdown |

All listed suites finished with zero failures and skips. The latter two used the prepared Godot executable to include four conditional cases. [Verification metadata](verification.json) records commands, hashes and tool identities. Chrome used disposable author projects. Browser screenshot names refer to local captures. The checks do not cover an installed desktop build, a mobile device or the Bevy runtime.

## Reproduce the browser checks

Use Node 24 with the Studio core prepared. Set `VIENTO_LESELANG_WORKER` and `VIENTO_LESELANG_TEST_WORKER` to the prepared protocol 4 worker.

```sh
node scripts/tests/world-build-repair-smoke.mjs /absolute/path/to/chrome --mixed
node scripts/tests/world-build-cross-source-smoke.mjs /absolute/path/to/chrome
node scripts/tests/world-build-repair-smoke.mjs /absolute/path/to/chrome
VIENTO_GODOT_BIN=/absolute/path/to/godot node scripts/tests/world-build-review-smoke.mjs /absolute/path/to/chrome --generate
```
