# Interrupted source navigation and editor display

13 December 2026 · Linux x86_64 · 0.4.0 working tree based on `cd3e0e4a`

[Author steps](../../PROJECT_BUILD.md#fix-a-diagnostic-and-review-again) · [Ownership](../../ARCHITECTURE.md#review-repair-and-source-navigation) · [Reproduce](../../TESTING.md#mainline-editor-and-lese)

## Reproduction

The [cross-file driver](../../../scripts/tests/world-build-cross-source-smoke.mjs) selected the second file in an assembly report, returned to the filtered report and clicked the same speed diagnostic. It held one real source response after the local server answered. Before the fix the problem button remained disabled after Tab and the driver timed out. With the fix, the button became usable before the driver released the response. Closing the list restored the previous selection and diagnostic. **Previous file** still worked. The interrupted action sent no save or new plan.

The [controlled cases](../../../scripts/tests/source-location-ui.test.mjs) also held back saved reads, draft and saved revision hashes, and a file step. Each interrupted caller returned before the test settled the old operation. Late errors left the active revision and caret alone. The editor can stop waiting even when the underlying work continues. Direct clicks on another document still select it before reading.

## Confirmed source changes

- **Conflict.** The [editor workflow](../../../scripts/tests/editor-workflow-smoke.mjs) exercised three conflicts. After accepting the external revision, leaving the editor displayed the external text. Reopening showed a clean draft. The next explicit save used the new revision. No forced write occurred. The [first-conflict test](../../../scripts/tests/editor-source-lifecycle.test.mjs) also covers a document with no previous display override.
- **Creation.** With the index unavailable, the [directory test](../../../scripts/tests/editor-index-refresh.test.mjs) checked the saved title, body, cards, list and count. The old cards had remained visible before the fix. The test counted one write and no extra source reads. The real browser creation used a successful refresh.

## Scope

Nine local Chrome workflows recorded 108 checks in disposable projects. They covered 2D drafts, 3D source selection, script return, editor diagnostics and repeated assembly reviews. The Rust Lese worker read the saved job and diagnostic locations. A separate explicit Apply changed one reviewed value while preserving the BOM, line endings and other files. An unsaved draft blocked control requests. No new Lese operation or permission was added.

The selected regression suite passed 3,765 tests across 293 files with zero skips. Its scope overlaps the focused run. The [verification record](verification.json) identifies commands, tools and source hashes. See the [browser checks](browser-checks.json.gz) and [TAP log](tests.tap.gz). This run covers source builds on Linux. Installed desktop packages and physical devices were outside the run.
