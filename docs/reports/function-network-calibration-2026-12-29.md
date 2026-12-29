# Viento function network review, 29 December 2026

[Offline review](../function-atlas-review.html) · [Verification by workflow](../FUNCTION_ATLAS_REVIEW.md#verification-by-workflow) · [Reading guide](../FEATURE_ATLAS.md) · [Previous review](function-network-calibration-2026-12-07.md)

**Viento 0.4.5 contains 256 registered source features.** Inspection of commit `375bff3fad36e9671a5e9cff06b6e8b3aa5ee942` corrected 27 older working-tree labels. The latest authoring checks support workflow-level verification for 15 bindings previously assessed at integration level. One narrow-screen input check failed intermittently. Acceptance of the current installed Studio package remains open.

## What changed

| Record | Before this review | After |
| --- | ---: | ---: |
| Source baseline used by the review | 0.3.5 | 0.4.5 |
| Source release / working-tree labels | 229 / 27 | 256 / 0 |
| Architecture areas / functions / implementations | 11 / 264 / 854 | 11 / 264 / 854 |
| Bindings / historical scores / dependencies | 1,073 / 4,292 / 799 | 1,073 / 4,292 / 799 |
| Workflows / functions outside workflows | 246 / 10 | 250 / 5 |
| Contexts / observations / gates | 62 / 107 / 18 | 78 / 128 / 29 |
| Binding comparisons with a dated observation | 0 | 31 |

The starting point was the local catalogue after the editor fixes. The [7 December report](function-network-calibration-2026-12-07.md) describes an earlier, smaller catalogue. All previous observations, gates, workflow IDs, scores and reasons remain available. The four new entries cover [language changes during edits](../function-atlas.html#workflow=language-draft-continuity), [external media rebinding](../function-atlas.html#workflow=workspace-asset-rebinding), [local editing and read-only preview](../function-atlas.html#workflow=editor-read-only-service) and [flat Scene2D editing](../function-atlas.html#workflow=scene-v1-preservation).

The five functions outside workflows are three plans (`runtime.native_nuis`, `studio.native_gui_gpu` and `world.mixed_changeset`), the deferred C# integration and legacy tooling. All 256 source features now occur in at least one workflow step. A route records how to find the feature. It carries no automatic test result.

## Release identity and later edits

The [release inventory](../test-results/function-atlas-recalibration-0.4.5/release.json) checks 1,362 distinct implementation files in the Git tree against the atlas stored at that exact commit. All hashes matched. The 27 label corrections affect 95 bindings, including earlier film, build review and progress work. Their original delivery scores remain visible. Source inclusion alone supplies no installation evidence.

The [run record](../test-results/function-atlas-recalibration-0.4.5/runs.json) lists 20 changed implementation files with both hashes. Looking up every reference to them reaches 133 features because two shared translation files appear across the editor. The other 18 paths touch ten features. These counts describe potential impact. Only the tested paths below receive a new observation.

## How to read the new comparisons

Search `b968` in the [review](../function-atlas-review.html). Follow its **3 → 4** link to the original source workspace binding and use the link in its details to return. The left value comes from the historical verification coordinate. The right value applies only to the named workflow and evidence.

| Historical → observed | Bindings | Evidence |
| --- | --- | --- |
| 3 → 4 | 6 source folder, 4 language editor, 5 Godot preview | Chrome, local Rust worker and disposable files. A native Godot 4.5 run covered stop, diagnostic navigation, repair, rerun, conflicting drafts and undo. |
| 3 → 3 | 1 provider adapter | All 12 pipe and provider checks passed with TypeScript, rust-analyzer and clangd. The [earlier seven failures](../test-results/language-stdio/README.md) remain recorded. |
| 4 → 4 | 7 locale, storage, service and scene bindings, 8 live field and template bindings | Release route tests, native archive helpers, Chrome and the local worker. The narrow positioning check has a separate gate. |

The ordinary source browser bypasses the desktop path picker. Bindings `b963` and `b974` therefore have no new comparison. Neither the Linux mobile storage helper nor the [staged desktop window](../test-results/release-0.4.5/README.md) establishes device or installed Studio acceptance.

## What to check next

The [gate review](../FUNCTION_ATLAS_REVIEW.md#actionable-next-gates) records 25 scoped passes, one failure, one open gate and two unreviewed cross-project edges.

1. **[Template input position](../function-atlas-review.html#gate-template-input-anchor)**. At 390 × 736 the first working-tree run moved the field top from 419 to 417 CSS pixels when a suggestion changed to “keep”. Visibility, focus and the expected caret survived. Three further working-tree runs and three release runs met the unchanged one-pixel limit. Compare unrounded positions and scrolling during each transition before attributing the shift to a particular change.
2. **[Installed Studio](../function-atlas-review.html#gate-installed-current)**. Record the candidate identity. Recreate, recover, move and deliver both games in the three interface languages on the installed build. The earlier [Linux standalone launches](../test-results/linux-player/README.md) and [archive migration](../test-results/portable-author-games/README.md) retain their own evidence.

The [gap index](../function-atlas-review.html#survey) groups 35 references from 31 workflows into five functions. Standalone distribution accounts for 30 references. The [Linux export path](../function-atlas.html#workflow=linux-standalone) has its own proof. An older Bevy or scene-specific route still needs matching evidence before its gap changes. Another 74 workflows lack a gap assessment, and 145 explicitly list no additional gaps. Neither category establishes completion.

## Reproduce the evidence

Use the [source audit commands](../FEATURE_ATLAS.md#maintain-the-records) with the pinned commit available locally. Compare the generated JSON with the saved release inventory. The [run record](../test-results/function-atlas-recalibration-0.4.5/runs.json) contains input digests, exact test commands, case names, per-attempt measurements, versions and initial host restrictions. Run the release commands in a disposable copy of the commit and the working-tree commands with the listed authoring changes. Use isolated profiles, a loopback listener, local tools and synthetic author files.

| Local check | Observation |
| --- | --- |
| Release and working-tree VM suites | 60 and 61 passed respectively, including the archive and mobile storage round trip. |
| Release workflow tests | 85 passed with the archive helpers and Godot 4.5 available. |
| Release Lese registries | 146 tests passed. The eight selected declaration arrays matched the working tree in name, parameter order, result and capability. |
| Working-tree source editor | 12 transport checks passed. Folder, TypeScript and native Godot browser flows passed. |
| Working-tree live fields | One synthetic reply, 25 local checks and one explicit author save. |
| Template comparisons | Each completed run made 17 local checks, three document saves and two template saves. The failed attempt stopped at the position check. |
| [Review tools](../test-results/function-atlas-recalibration-0.4.5/review-tools.json) | 88 atlas and archive cases and 13 module checks passed. Chrome exercised the offline atlas and review, including 320, 390 and 1,100 px review layouts. |

These suites overlap. Some initial restricted-host attempts lacked loopback access, child output or native helpers. The completed command-line suites had zero skips. The [full application release record](../test-results/release-0.4.5/README.md) remains historical. This review used no model service, real author projects, installed application or Android device.

E02 now names the 0.4.5 consumer and LeseLang 0.5.1 producer `8452f423459db66140f47a055ff5073d23055693`. Local VM checks leave joint acceptance open. E09 remains research. The review changes no Studio operation, grant, runtime protocol or author file format.
