# Scene tools and the source editor

The 0.3.9 working tree was checked on 13 December 2026 on Linux x86_64 with Node 24.21.0, Chrome 159 and the Rust Studio core. See the [architecture notes](../../ARCHITECTURE.md#scene-tools-and-the-source-editor) and [commands](../../TESTING.md#mainline-editor-and-lese).

## Visible editor workflows

Each [browser run](browser-checks.json.gz) used a disposable project. Four scene workflows accounted for 24 of the 143 checks across 16 workflows.

| Editor entry | Steps | Observed result |
| --- | ---: | --- |
| [2D source layout](../../../scripts/tests/scene-source-layout-smoke.mjs) | 7 | The worker completed 96 patch tasks. Dragging, undo, redo, cancellation and late worker replies preserved unrelated source. Applying changed the draft. Only Save persisted it. |
| [Composition overrides](../../../scripts/tests/scene-composition-overrides-smoke.mjs) | 6 | A clean recipe accepted a reviewed override. A later source edit invalidated a pending review. The normal save changed only `documents/scenes/recipe.json`. |
| [3D transform](../../../scripts/tests/scene3d-transform-smoke.mjs) | 7 | The reviewed transform reached the raw editor and advanced the source token. Save retained the BOM and CRLF. External edits triggered the normal conflict flow. The preview was also checked with WebGL2 disabled. |
| [Existing behavior script](../../../scripts/tests/scene-existing-script-return-smoke.mjs) | 4 | Cancel returned to the raw draft. A failed save retained both drafts. The retry registered the script once. Returning restored the original form for fresh review. A concurrent change blocked a stale return. |

Other workflows exercised source navigation, document creation, previews, project startup, build repair and a separate Lese run with one confirmed Apply through the Rust worker. The script return ticket lasts only for this editing session. WebGL used SwiftShader. These checks do not measure GPU performance or cover the installed desktop or Android applications.

## Regression coverage

The [regression run](tests.tap.gz) passed 3,714 tests across 290 files with no failures, cancellations or skips. The [focused run](focused.tap.gz) covered 561 of those tests. Controlled tests replaced the active document with another row at the same path, changed projects while a read was pending, interrupted validation and delivered two proposals against the same draft. At most one replacement took effect. Rust worker tests covered revision conflicts, permission denial and cancellation.

The [verification record](verification.json) contains the command, tool digests and evidence hashes. The [inventory](sources.json.gz) records 1,139 input hashes. The input files were checked again after the run.
