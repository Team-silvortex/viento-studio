# Build review and source repair sessions

13 December 2026 · Linux x86_64 · 0.4.0 working tree based on `cd3e0e4a`

[Author workflow](../../PROJECT_BUILD.md#fix-a-diagnostic-and-review-again) · [Session boundaries](../../ARCHITECTURE.md#review-repair-and-source-navigation) · [Lese task reads](../../LESELANG_CONTROL.md#continue-after-a-saved-repair)

## Chrome and native task reads

Five local editor runs used temporary author workspaces, Chrome 159 and the Rust Lese worker. Each driver prepared a fixture and opened the ordinary Studio interface. The [browser records](browser.json.gz) retain checks, job requests, source hashes and selection details. Screenshot names identify captures from the run. The images stay outside the repository.

| Driver and mode | Observed result |
| --- | --- |
| `world-build-repair-smoke.mjs` | A click in the source editor while Studio was looking up the target kept the new selection. No extra save or plan was sent. A later explicit review used the original assembly after a guarded save in a non-entry member. |
| Same driver with `--mixed` | The same interaction check passed with multiple issues. The new plan compared the reordered fields, kept the filters and offered the next eligible location. An external edit blocked another review. |
| `world-build-cross-source-smoke.mjs` | File buttons and F8 followed their own filters. Returning to the same report kept the selected row. The native task reads matched the reported source order and counts. The file controls were checked at 390 pixels in Chinese, English and Japanese. |
| `world-build-repair-cycle-smoke.mjs` | Four scenes shared a field and two pairs also shared filenames and byte ranges. Six explicit edits and seven plans restored all four sources to their expected bytes. |
| `world-build-review-smoke.mjs` with `--generate` | A stale selection failed before allocating a job. One explicit generation used the reviewed snapshot, target and entry scene in Godot. |

Run each driver under `scripts/tests/` with Node, the Chrome executable as its first argument and any mode flag after it. Set `VIENTO_LESELANG_WORKER` to the prepared worker and `VIENTO_GODOT_BIN` for generation. Run the drivers sequentially because each prepares the editor output.

## Automated regression checks

The [focused run](focused.tap.gz) passed 686 checks across 51 files. The [expanded run](tests.tap.gz) includes those tests and passed 4,419 checks across 351 files with zero skips. These cover late replies from a replaced review, cancelled or incomplete plans, overlapping file and report requests, transfer of a saved row once and rejection of changed task, target or snapshot identities.

The [verification record](verification.json) contains commands, tool digests and [source hashes](sources.json.gz). The browser repair driver gained the pending-click check after the Node runs and was then run in both modes. Studio code stayed unchanged throughout these checks. Build generation was tested separately from runtime play. Installed clients, Android devices and persistence of review state across restarts are outside these results.
