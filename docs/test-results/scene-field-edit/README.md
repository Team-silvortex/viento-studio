# Edit a single scene instance

Linux working tree after [0.4.7](../../RELEASE_0.4.7.md) · 1 January 2027 · [Author guide](../../OBJECT_ACTIONS.md#edit-one-instance) · [Repeat the checks](../../TESTING.md#trace-and-edit-one-instance)

Three travelers started at the same speed. One followed the shared projection, another overrode it, and the third used a scene value. The editor showed who owned each value. Setting the inherited speed to its current value would still create a local override. Cancel left it inherited.

![Narrow inspector showing the selected traveler, the inherited speed of 0 and a proposed local override of 37.5](2027-01-01/preview.png)

## What the author could do

| Visit | Observed result |
| --- | --- |
| [Chrome at 390 pixels](2027-01-01/browser.json) | Previewing 37.5 and applying it to the first traveler changed the source draft. Undo and Redo restored the full text and dirty state without a write. Two explicit saves first wrote the override and then removed it. The final scene hash matched the original. The other two travelers kept their values. |
| [Additional 320-pixel visit](2027-01-01/more-fields.json) | A separate local driver extended the Chrome visit. The author changed color and movement controls on the third traveler, restored its original values, then set and removed overrides on the first. Each of eight changes went through VM and World preview, the editor, Undo, Redo, one Save and reopen. All predicted hashes matched. The English, Japanese and Chinese dialogs fit the viewport. The final source matched the starting text. |
| [Staged Linux desktop](2027-01-01/desktop.json) | A fresh Library import of *Sky Crossing* showed Runner at 220. WebKitGTK exposed both 220 and 237.5 in the review. Apply, Undo and Redo left all 49 author files unchanged. After Save, the field reopened at 237.5. The checked assembly and generated Godot files agreed with the saved source. The other scene stayed at 0. This visit ended before play. |
| [Separate assembly regression](2027-01-01/review.json) | Another import exercised a moved scene, a blocked review while dirty, a manual position edit, Save and recheck. The generated project opened in a Godot window. The observed health values were 2, 1 and 0. This visit did not run the speed edit above. |

A projection change between review and confirmation prevented the old edit from taking effect. Cancelling while confirmation was waiting also preserved the open source. A delayed response could neither select a new file nor insert text.

The first staged browser run [exposed a timing bug](attempts.json). A saved scene could reopen at the new speed while the index was still refreshing. The edit buttons stayed disabled after the refresh. The regression holds the index response until the author selects the instance. All five controls must recover on the same preview, with the original instance button still mounted. The check passed from source and with the staged sidecar, including a separate browser visit without the Lese worker.

## Does the character move differently?

Yes. With the same quarter-second of rightward input, Runner traveled **55 pixels** at 220 pixels per second and **59.375 pixels** at 237.5. These are the distances rounded to three decimal places. The four other actors ended in the same places across all four runs.

| Source | Headless final x | Window final x | Captured frame |
| --- | ---: | ---: | --- |
| Original archive | 175.00006 | 175.00006 | [Before](before-run.png) |
| Explicit desktop save | 179.37494 | 179.37494 | [After](after-run.png) |

The 30 December [comparison](playback.json) used two fresh CLI builds. The 49 author files matched the archive except for the one saved speed. The original build reproduced the [reference snapshot](../portable-author-games/results.json). The edited build reproduced the desktop snapshot. Each of the four sessions identified the same Runner and the expected source revision. Godot reported 30 samples and no diagnostics in each session. Of the 960 × 540 pixels in each capture, 864 differed, all inside the 34 × 40 area around Runner. The comparison used the project’s fixed input and a private Linux display. It did not exercise a physical keyboard or play the entire level. The 1 January desktop visit reproduced the archive identity, instance ID, saved source revision and edited snapshot. The movement captures date from the earlier visit.

## What the controls could predict

- On 30 December, the [documented Lese program](example.json) and the World CLI agreed on a speed change from 160 to 125 in a disposable copy of `examples/scene2d`. The hashes of all 12 files stayed the same and the VM issued no proposals.
- In the staged browser, the VM, World API and editor agreed on 24 field reads before and after the manual edit to the second traveler. A read while the draft was dirty still returned the saved speed. An obsolete World revision was rejected. The VM then predicted both source hashes for the first traveler’s override and return to inheritance. The author saved each change separately.
- The 30 December [Rust comparison](parity.json) exercised 936 pairs of set and inherit operations. It covered Scene2D versions 1–3, 3 and 128 actors, first, middle and last positions, compact JSON, LF, CRLF with BOM and CR, plus escaped keys. All 1,872 native and WASM replies matched independently serialized before and after text and the single changed path. This is a local comparison over fixed inputs.

## What moved into the core

[Rust](../../../crates/viento-studio-core/src/scene_field_edit.rs) owns declaration lookup, typed changes and source preservation. [The host](../../../engine/editor-scene-field.mjs) owns the saved observation and the handoff to the editor. The web view displays the review and uses the active text control’s native undo history.

The [script inventory](2027-01-01/footprint.json) counts each `.js`, `.mjs` and `.cjs` path once, including new files. The same desktop selection rules were applied to both versions.

| JavaScript in the checkout | Files | Current bytes | Change since 0.4.7 |
| --- | ---: | ---: | ---: |
| First-party desktop editor | 1,035 | 9,963,378 | +68,621 |
| Test code under `scripts/tests` | 1,562 | 22,859,395 | +202,795 |
| Archived checks under `docs/test-results` | 366 | 7,159,160 | 0 |
| Other files outside the desktop editor | 36 | 277,637 | 0 |
| **Total** | **2,999** | **40,259,570** | **+271,416** |

Tests and archived checks account for 74.6% of JS bytes in this checkout. Neither ships with the editor. The editor’s own JS grew by 0.69%, with 39,947 added bytes in the web view. Studio core Rust source grew by 30,781 bytes.

The staged runtime resources contain 10,642,912 bytes of JS including 679,534 bytes from dependencies, out of 15,808,214 uncompressed bytes. The desktop and Node executables are excluded. These file counts do not measure execution cost or reproduce GitHub’s language statistics.

## Verification scope

The [current application report](2027-01-01/checks.json) covers **12,779 cases across 1,126 files**. The main run passed 12,748 and skipped 31, with no failures, cancellations or tests marked TODO. The repository's [case matcher](../../../scripts/tests/remaining.mjs) matched all 31 skips to passes on the same source fingerprint. The report records each matched file, test identity, reason and supplemental run under `matchedCases`.

| Supplemental run | Passes in that run | Previously skipped cases covered |
| --- | ---: | ---: |
| Offline Bevy builds and related checks | 17 | 2 |
| Godot window input on a private display | 18 | 18 |
| Window captures on a private display | 11 | 11 |

The focused selection covers 497 passes in 26 files and eight in a separate reader file. All 505 used the same source fingerprint, including the [shared defaults checks](../projection-impact/README.md). These counts overlap the application suite. The VM checks include cancellation, denied grants, malformed receipts and external changes. The [30 December record](checks.json) covers formatting, Clippy, 436 Rust tests and an earlier 351-test selection. The native core and WASM hashes are unchanged.

The [December attempts](attempts.json) and [subsequent runs](2027-01-01/attempts.json) include the failed checks and interrupted runs. In particular, a window lookup failed during startup. The navigation check now waits for the first scene sample before looking up the game window. The [earlier script inventory](footprint.json) and [earlier browser](browser.json) and [desktop](desktop.json) records remain separate.

The editor shortcut handles speed, color and movement controls in ordinary saved scenes up to 128 KiB. The checked-in browser test cancels color and control changes. The extra visit saved them. Only speed was checked through project generation and runtime movement. Lese can only preview these operations against a saved revision. Compositions, automated writes, installed applications, Android and distribution were outside these checks.
