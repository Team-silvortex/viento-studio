# Saved object actions and outputs

12 December 2026 · Linux x86_64 · 0.3.6 working tree · [Using the list](../../OBJECT_ACTIONS.md) · [Verification data](verification.json)

## What an author can discover

The [starter matrix](matrix.json) used temporary Blank, Game, Literature, Drama, Film and Software Design workspaces. Each received one saved document through ordinary preview and apply. All six offered HTML, Markdown and whole-project backup. The test separately exported all 18 ZIPs, checked their entries and matched saved source bytes, registration and identity. The Rust Lese worker returned the same action directory in every workspace without proposing edits.

Adding a Scene2D to the literature workspace left the chapter's three outputs unchanged. The new target offered planning, generation and execution. Snapshot capture produced a Scene2D plan and the original chapter exported again. No engine was needed for this step.

## Agreement and stale reads

The [Chrome run](browser.json.gz) opened a drama project with a text scene and an explicit Scene2D. For both objects, inspector rows matched the actual HTTP response and the CLI result. The browser transport also ran the isolated Lese operation in the native Rust worker. The complete directory matched each saved selection and all proposals were empty. No engine tool was configured. Planning stayed available while generation and execution were blocked.

The driver held a successful text-scene request, switched selection, then released the old response with transport cancellation masked. The Scene2D rows stayed visible. Chinese, English and Japanese fit a 390-pixel viewport without additional directory reads. All 13 tracked fixture files matched at the end, including dialogue with a BOM, CRLF, repeated text and timecodes. The report also covers the existing project requirements view. Screenshot names refer to temporary driver output.

## Focused regressions

| Run | Outcome |
| --- | --- |
| [World, exports, build service, UI, translations and Lese](regressions.tap.gz) | 457 passed, four environment-dependent cases skipped initially |
| [Godot HTTP](godot.tap.gz) | Nine passed with the local Godot tool, including the three skipped member and shutdown cases |
| [Desktop archive exchange](archive.tap.gz) | 27 passed, including the skipped editor and native v2/v3 round trip |

All 461 distinct cases in the focused selection passed across these runs. The two follow-ups overlap with the first group. The engine and native archive tests exercise the existing owners separately. Discovery never launches an engine or writes a package.

The first archive helper build expected bundle resources from the desktop packaging step. The successful build used the repository's CI configuration for the archive example, with bundling inputs disabled. The temporary target directory was removed. No installed application, mobile host, complete application suite or standalone distribution was tested here.

## Reproduce

Use Node 24, a prepared Studio core, the pinned Rust Lese worker and Chrome. Set `VIENTO_LESELANG_TEST_WORKER` and `VIENTO_LESELANG_WORKER` to the worker. Run the checks serially. The verification file lists exact test selections and digests. Set `VIENTO_GODOT_BIN` and `VIENTO_TEST_ARCHIVE_BINARY` for the separate engine and native cases.

```sh
node scripts/tests/workload-architecture-smoke.mjs
node scripts/tests/project-capabilities-smoke.mjs /absolute/path/to/chrome
node --test --test-concurrency=1 scripts/tests/object-actions.test.mjs \
  scripts/tests/leselang-object-actions.test.mjs scripts/tests/world-browser.test.mjs
```
