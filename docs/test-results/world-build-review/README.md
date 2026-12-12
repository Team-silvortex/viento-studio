# Review a saved build target from World

13 December 2026 · Linux x86_64 · Working tree after 0.3.6 · [User workflow](../../OBJECT_ACTIONS.md#review-the-selected-build) · [Run records and file hashes](verification.json)

## What the author sees

Choose **Review build plan** on a saved scene or assembly. Check the source path, snapshot, counts and diagnostics. **Back to World & objects** returns to the original selection. **Go to Build and run** uses the accepted plan. The author can then choose whether to generate the engine project.

## Observed behavior

| Run | Observations |
| --- | --- |
| [Chrome without an engine](review.json.gz) | The World action fit at 390 CSS pixels in Chinese, English and Japanese. Both the scene and a two-scene assembly were reviewed. The unrelated script stayed active. Handoff preserved the snapshot with generation disabled. |
| [Chrome with Godot](godot.json.gz) | Each plan request matched the JSON returned by the Rust VM. The job IDs and outcomes matched `studio.task.summary`. One explicit click in the regular Build panel generated the Godot project with the reviewed snapshot, assembly and distinct entry scene. No game was started. |
| Member changed | Appending a newline to the non-entry scene changed the World revision while the assembly revision stayed the same. Both runs returned HTTP 409, retained the previous host job and hid the old plan. A refresh produced a new selection. The test edit was the only change to author sources. |
| [Build service and HTTP](service.tap.gz) | 51 tests passed. Cases included malformed requests, detached target data, an edit during resource capture and cancellation by job ID. |
| [Lese](lese.tap.gz) and [disabled host](disabled.tap.gz) | 85 tests passed. A separate 10-test check with Build disabled covered refusal. The default World registry stayed at 32 operations. |
| [Editor regression tests](ui.tap.gz) | 216 tests passed. The tests cover draft protection, delayed replies, replacement by a different job, failed diagnostics, cancellation and explicit handoff. |
| [Export](export.json.gz), [independent scene tools](tools.json.gz) and [project discovery](discovery.json.gz) | The three browser regressions passed 7, 17 and 41 checks respectively. |

Test groups overlap. Both review runs used temporary projects in the local browser editor. This record does not cover an installed desktop build, mobile release, game execution or Bevy generation from this entry point.

## Reproduce

Use Node 24 and a prepared Studio core. Set `VIENTO_LESELANG_WORKER` and `VIENTO_LESELANG_TEST_WORKER` to the pinned protocol 4 worker. The default browser test clears engine paths. For the second command set `VIENTO_GODOT_BIN` to the supported Godot executable. Choose a fresh temporary directory for each report with `VIENTO_WORLD_BUILD_REVIEW_REPORT` or let the test create one.

```sh
node scripts/tests/world-build-review-smoke.mjs /absolute/path/to/chrome
node scripts/tests/world-build-review-smoke.mjs /absolute/path/to/chrome --generate
```

The combined Chrome and Godot run stopped at the initial test limits of 1,150 and 1,600 MiB of sampled proportional memory. The successful four-core run used a 2,200 MiB guard. These are local test settings. The report keeps compressed output and omits temporary projects, browser profiles, screenshots and engine binaries.
