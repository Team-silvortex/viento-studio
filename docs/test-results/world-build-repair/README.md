# Repair a diagnostic and review the original target

13 December 2026 · Linux x86_64 · Working tree after 0.3.6 · [Workflow](../../PROJECT_BUILD.md#fix-a-diagnostic-and-review-again) · [Control scope](../../LESELANG_CONTROL.md#host-task-read-scope)

## What happened

A two-scene assembly failed planning on the non-entry member's `/actors/0/speed`. Chrome and the native Rust VM returned the same assembly ID, saved location and revision. The ordinary editor selected only `-17` after a Chinese title and an emoji. A single guarded Save changed that value to `0`. The test compared the complete saved bytes including BOM and CRLF and checked the other author hashes.

A dirty draft blocked review. Saving refreshed the index without submitting another job. The return control passed pointer hit testing at 390 CSS pixels in Chinese, English and Japanese. A mouse click in Japanese submitted exactly the request prepared by the separate Lese object action read. The fresh plan retained the assembly and both scenes, with the other scene as entry. Closing it returned to source and cleared the obsolete diagnostic. An external change to the saved bytes blocked another review without replacing the editor, disk version or last job.

## Evidence

| Record | Coverage |
| --- | --- |
| [Repair](repair.json.gz) | Eight checks in the local editor. Two plan submissions, one guarded Save, zero generation or execution requests |
| [Selected review](review.json.gz) | Scene and assembly review with the engine executable unavailable, stale selection and explicit handoff |
| [Generation](godot.json.gz) | Separate run with one explicit Generate click using the reviewed Godot assembly snapshot |
| [Editor tests](ui.tap.gz) | 297 passed, including delayed responses, dismissal, stale sessions, disabled Build, changed picker and source navigation |
| [Task and Lese tests](lese.tap.gz) | 137 passed, including the native compiler and VM, task replacement, permission checks, invalid indices and cancellation |
| [HTTP and control tests](http.tap.gz) | 48 passed, including host admission, the control manifest and service routes |

[Verification metadata](verification.json) records test arguments, tool identities, source hashes and compressed evidence hashes. No test in these three TAP runs was skipped. The browser records retain screenshot names for reproduction. Images and generated projects stay outside the repository.

## Reproduce

Use Node 24, a local Chrome executable and the configured native protocol 4 Lese worker. Set `VIENTO_LESELANG_WORKER` and `VIENTO_LESELANG_TEST_WORKER` to the prepared worker. Leave `VIENTO_GODOT_BIN` unset for the first two commands and set it to the prepared Godot executable for the last one.

```sh
node scripts/tests/world-build-repair-smoke.mjs /absolute/path/to/chrome
node scripts/tests/world-build-review-smoke.mjs /absolute/path/to/chrome
VIENTO_GODOT_BIN=/absolute/path/to/godot node scripts/tests/world-build-review-smoke.mjs /absolute/path/to/chrome --generate
```

The repair run exercises a temporary project on the local HTTP editor. It ends at a plan. Generation was checked separately. Installed desktop, mobile, Bevy and gameplay acceptance remain outside these checks.
