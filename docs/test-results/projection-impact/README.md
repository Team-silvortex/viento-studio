# Review a shared setting before saving

Linux working tree after [0.4.7](../../RELEASE_0.4.7.md) · 1 January 2027 · [Author guide](../../OBJECT_PROJECTIONS.md#review-a-shared-change) · [Repeat the checks](../../TESTING.md#review-a-shared-projection-edit)

A speed change can affect several scenes. Two actors that display the same speed can respond differently if one has a local override. This review follows the fields they inherit and keeps the final choice with the author.

## Keep one traveler at 180

In a [separate browser visit](exception.json), two travelers in a version 2 scene inherited speed 180 from the same player projection. The author [fixed one of them at 180](same-speed.png), saved the scene and opened the projection form. When the author entered 320, the preview listed exactly the other traveler. After saving the new default and testing the result, the author restored inheritance and saved the scene again.

| Headless Godot build | First traveler | Traveler with the exception | NPC |
| --- | ---: | ---: | ---: |
| Both inherit 180 | 45 px | 45 px | 0 px |
| Default 320, one fixed at 180 | 80 px | 45 px | 0 px |
| Both inherit 320 | 80 px | 80 px | 0 px |

Each value is horizontal displacement over the same quarter second of input, matched by instance ID. All three plans matched their respective run snapshots. Seven reads from World and the Rust Lese VM agreed, including two while the source draft was unsaved. Both VM previews predicted the saved scene hashes. The editor reopened at 320 with inheritance active. Of 14 author files, only the projection differed from the baseline. The scene matched the original bytes.

This additional check used a local driver with the [ordinary editor steps](../../OBJECT_PROJECTIONS.md#keep-one-instance-at-its-current-speed). The author finished the instance edit before opening the shared review.

### Return to an open review after a scene edit

A [second visit](two-tabs.json) started with the projection form open at 320 and both travelers listed. The author left it open, switched to another tab on the same local server and saved only the scene override. The projection still contained 180. Back in the original tab, the earlier **Save** received one HTTP 409. All 14 files still matched the state after the instance save. Focus moved to the [conflict message](stale-review.png). The field still held 320.

**Reload project** kept the draft and disabled **Save** until another preview. The proposed projection text was identical, but only the first traveler now followed speed. The author checked that list and saved. The three new runs reproduced the displacements above, and seven more World and VM reads agreed. This visit kept both tabs alive. It does not establish recovery after closing the form or switching between two tools in the same tab.

## Two editors changed the same character

In a private Linux desktop session, the author imported a copy of *Crystal Courtyard* through the Library and changed the player speed from 260 to 315. After preview, a second edit to the imported file set speed to 270 and health to 120. The first Save stopped. Reloading showed both speeds and carried over health 120. Preview and Save stayed unavailable until the speed conflict was settled.

![The desktop shows saved speed 270 and draft speed 315, with health already at 120](desktop-choice.png)

The author chose **Keep my change**, reviewed the affected instance, saved and reopened the form. Speed was 315 and health was 120. Of the 85 imported files, only the projection changed. The [desktop record](desktop.json) also verifies the committed transaction receipt, the original archive and the release of the project lock. The private session logged a document portal mount warning. File selection and import completed.

On a copy of that closed project the [World and Lese commands](../../LESELANG_CONTROL.md#find-uses-of-a-shared-default) found the same occurrence. The default Lese scope read `315` at the same revision. [Three verified reads](example.json) produced no proposals and preserved all 86 files, including the receipt. A separate regression changed only the scene between the lookup and the property read. The old revision was rejected even though the speed literal stayed `1.6e2`.

## What changed on screen

The [Chrome visit](browser.json) started from a blank disposable workspace. It created three projections of one character and used two in a scene. In a concurrent edit the author kept the draft speed of 320, took the saved level of 3 and retained a separate role edit. A subsequent property edit to 177 and its undo both identified the same instance. Undo restored the earlier author bytes, including the BOM and CRLF line endings.

| Reload after a conflict | Choose values by keyboard | Review the affected instance |
| --- | --- | --- |
| [Japanese, 390 px](reload.png) | [English, 320 px](choices.png) | [Japanese, 320 px](impact.png) |

The same scene ran twice with headless Godot. The player started at x = 160, then reached 205 at the original speed and 240 after the projection change. Its identity stayed the same. The other character finished at x = 380 both times. The two runs used different build snapshots. This visit did not measure rendered frames.

In a [separate staged editor visit](../scene-field-edit/2027-01-01/browser.json) World and the Rust Lese VM reported five verified occurrences and one unreadable candidate. Among three selected actors, only the first initially followed speed. It stopped following after the local override was saved. The link returned only after the author saved the removal of that override. The [four observations](browser.json) include the World revision at each step.

## Equal values and long lists

- [Model comparison](models.json) used the [saved fixture](../../../scripts/tests/fixtures/scene-model/legacy-plan-v1.json) in memory. For each Scene2D version 1–3, 16 combinations of local size, color, controls and speed were crossed with three image states (absent, explicit null, explicit resource). Local settings matched the defaults where possible. Each mapping used 48 single-actor v1 scenes plus one v2 and one v3 scene of 48 actors each. Native Rust and WASM agreed on 288 actors across 100 scenes.
- Each of six normal keys and five custom keys changed independently. The directory predicted exactly which resolved size, speed, color, controls or image values changed in **1,584 instance comparisons**. When width and speed shared the key `pace_2`, 144 values changed across 108 actors. The list counted each actor once.
- [Long-list check](list.json) used a separate temporary project with 48 actors in each of three scenes. The same IDs appeared in different scenes. Chrome displayed **108 affected and 36 unchanged** in English at 320 px, Chinese at 390 px and Japanese at 1280 px. The check matched every scene path and instance ID, moved between the [first](long-first.png) and [last](long-last.png) entries with Home and End and checked for horizontal overflow. This preview made no author edits.

## Scope and earlier failures

[Focused reports](checks.json) cover 505 passes across 27 distinct files on one application source fingerprint. The first run contained 26 files. The shared-reader file was checked separately after correcting its name. The [earlier attempts](attempts.json) include the CLI failure, accessibility and keyboard issues, setup errors and the desktop manifest mismatch. The [application run](../scene-field-edit/README.md#verification-scope) overlaps these tests.

This evidence covers source and staged Linux builds. The model comparison, long-list check and the two traveler scenarios used additional local drivers. Their results are separate from the application test count. The regular browser and desktop entry points are listed in [Testing](../../TESTING.md#review-a-shared-projection-edit). Only saved, registered, ordinary 2D scenes are covered. [Read limits](../../WORLD_PROJECTION.md#find-uses-of-a-shared-default) and unresolved files can make the list partial. No installed application, mobile device, recipe expansion, 3D workflow, unattended merge or release was verified here.
