# Viento Studio 0.4.8 verification

1 January 2027 · Linux x86_64 · [Source release](../../RELEASE_0.4.8.md) · [Source membership](source-membership.json)

## What changed

The nine new bindings cover 46 implementation files. They identify where an instance value came from, distinguish a scene move from a content change, preview a local exception and show which saved instances follow a shared setting.

The [source inventory](source-membership.json) also includes 19 existing bindings for changed file lists and direct consumers of the LeseLang pin or SDK. All 108 distinct files across the 28 bindings matched the source inputs of the Linux build. The 4,292 cells from 0.4.7 keep their original scores and explanations. Only the nine new bindings receive a source delivery score of 3. Installation and cross-platform acceptance remain separate.

## Keep one traveler at 180

In a [Chrome visit](travelers.json) an author changed the shared speed from 180 to 320, left the second traveler at 180 and then removed that local choice. During the [scene edit](scene-draft.png) the shared change stayed in the window. The author saved the scene and the shared setting separately.

| Saved state | First traveler | Second traveler | NPC |
| --- | ---: | ---: | ---: |
| Both follow the original setting | 45 px | 45 px | 0 px |
| Only the first follows the new setting | 80 px | 45 px | 0 px |
| Both follow the new setting | 80 px | 80 px | 0 px |

The three headless Godot runs used a quarter-second step. Both scene previews predicted the exact bytes later saved. On seven reads the LeseLang 0.5.3 Rust worker agreed with World about the two travelers. Sixteen layout observations cover the selected controls in English, Japanese and Chinese at widths from 320 to 1,024 CSS pixels.

A [separate run](projection-edit.json) used the [standard browser check](../../../scripts/tests/object-projection-edit-smoke.mjs). Escape returned focus to the affected instance. Undo restored the scene. After a competing edit the author kept the draft speed, accepted the saved level and retained a separate role edit. The same two actor IDs appeared after rebuilding. These exercises cover ordinary saved 2D scenes in one window. Closing or reloading the window discards the held draft.

## Desktop and saved projects

The Linux debug build used [3,148 input files](source-inputs.json.gz) from the Git index. The [staged editor](runtime.json) verified 1,506 runtime files. In the [Tauri window](native-window.json) the author imported a copy of Crystal Courtyard, undid an instance override and returned to the shared draft. The scene matched its original bytes. After another editor saved, the author chose speed 315 and retained health 120, saved and reopened the projection.

The [desktop tests](desktop.log.gz) passed 68 cases. The one opt-in migration test ran separately on [four copies](migration.json). All 158 author files survived the round trips. The [LeseLang checks](../leselang-0.5.3/README.md) distinguish the checkout, the staged runtime and an explicitly selected worker.

These checks used a temporary application on a private Linux display. They leave system installation, upgrade in place, production installers and launches on other platforms unverified.

## Checks on the numbered source

- The web editor, Library, npm and Tauri all report `0.4.8`. The Android version code is `1004008` and the macOS bundle version is `1.4.8`. All [20 version, module, runtime-file and mobile-platform checks](version.tap.gz) passed.
- The [Rust core](core.log.gz) passed 436 tests. The [compatibility run](compatibility.tap.gz) passed 101 cases using the desktop and mobile archive helpers.
- [The application run](application.tap.gz) checked 2,627 JavaScript files and the document API contract. Across 1,127 test files, 12,777 cases passed and 31 skipped. No cases failed or were cancelled. All 720 [Lese and source tool cases](../leselang-0.5.3/README.md#checks) passed again within this run. The overlapping counts are separate.
- [The atlas tests](atlas.tap.gz) passed 87 cases. Chrome checked both [offline pages](atlas-checks.json), including seven bindings across three widths. The 0.4.5 Git inventory remains pinned. None of the 30 gate records changed.

### Account for the 31 skips

All **12,808 application cases** passed across the baseline and three matching supplements. Each report in [the case records](cases.json.gz) carries the same application input fingerprint. The [case matcher](../../../scripts/tests/remaining.mjs) found [zero remaining](remaining.json.gz).

| Separate run | Skipped cases covered |
| --- | ---: |
| [Godot window, keyboard and mouse](window.tap.gz) | 18 |
| [Godot window capture](capture.tap.gz) | 11 |
| [Bevy offline Rust builds](cargo.tap.gz) | 2 |

The two Bevy entries contain 15 additional child tests. The matcher counts only the two entries skipped in the baseline. The compressed logs omit local bus messages and replace temporary paths with a generic directory name.

The [upgrade comparison](upgrade-comparison.json) found the same outcomes for all 12,807 earlier cases, including their skips. The new named-argument check passed. All 568 cases in the 47 files named `leselang-*.test.mjs` passed in the main run. The comparison with earlier results contributes no passes to this release.

The [earlier attempts](attempts.json) include two interrupted runs, a desktop test whose temporary socket path exceeded the system limit, and two Bevy builds that ran out of temporary disk quota. The same inputs passed with a shorter socket path and disk-backed build storage respectively.

## Earlier authoring evidence

These observations predate the version change. They retain their original source and host information.

- [Inspect a field and reopen a moved scene](../native-scene-review/README.md). Two values of 48 selected different source tokens for width and height.
- [Edit one occurrence](../scene-field-edit/README.md). The editor applied a preview to a draft. The saved revision changed only after the author saved the scene.
- [Review shared defaults](../projection-impact/README.md). The caller could distinguish a partial search from an empty result. In a conflict the author kept a new speed and accepted a separate health edit.
- [Return to a projection draft](../projection-return/README.md). Two travelers moved 45 and 45 pixels, then 80 and 45, then 80 and 80 over equal intervals in three Godot builds. The movement check covers speed. The report retains a narrow-list keyboard timeout and its successful repeats. Its [12,807 application cases](../projection-return/application.json) have a different input fingerprint.

[Installed application status](../../STATUS.md#versions-and-delivery) · [How to repeat the edit](../../OBJECT_PROJECTIONS.md#keep-one-instance-at-its-current-speed)
