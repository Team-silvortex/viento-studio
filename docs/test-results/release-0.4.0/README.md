# Viento Studio 0.4.0 source verification

13 December 2026 · Linux x86_64 · [Release notes](../../RELEASE_0.4.0.md)

The candidate builds on `fa404cdf48a4a33b68c300cf1b67d32a6586d4a5`. The [verification record](verification.json) lists tools, commands and results. Suites overlap, so their counts are reported separately.

| Check | Observed result | Evidence |
| --- | --- | --- |
| Version | Nine files agree on 0.4.0, Android code 1004000 and macOS bundle version 1.4.0. All seven tests passed. | [Audit](version-audit.json) · [Tests](version-tests.tap) |
| Studio core | All 425 tests passed offline with locked dependencies. | [Core](core.log.gz) |
| Application | Syntax checks passed for 2,169 files and the API contract preflight passed. Across 1,033 test files, 10,758 cases passed and 670 were skipped. No failures or cancellations. | [TAP](application-tests.tap.gz) · [Inputs](application-inputs.json.gz) |
| Desktop | 63 tests passed. The full-library migration test requires a separate source library and was ignored. | [Desktop](desktop.log.gz) |
| Archive exchange | All 96 cases passed with freshly built native helpers. | [Build](archive-build.log.gz) · [Tests](compatibility.tap.gz) |
| Engines | All 126 focused cases passed, including real Godot and Bevy builds, scene checks and project delivery. | [Tests](backends.tap.gz) |
| Studio | 149 checks passed across 17 Chrome workflows, including explicit application through the Rust Lese worker. | [Browser record](browser.json.gz) |
| Documentation | Checked both atlas views, local links and retained evidence from earlier runs. | [Atlas](atlas-checks.json) · [Tests](atlas.tap.gz) · [Links](doc-links.json) · [Earlier inputs](preserved-inputs.json) |

## What the browser runs established

- **Film delivery**. Rendered C006 and C007, compared playback and switched sound in the review panel. The recipient ZIP contained the chosen C007 movie, plan and three receipts. All four checksums matched. Reopening a separate author archive restored seven cuts, both movies and all five receipts byte for byte. See the [worked example](../film-delivery/README.md).
- **Editing**. Tested creation, catalog filtering, diagnostics, guarded saves, conflict handling, cross-file build review and repair. One confirmed Lese Apply changed only the selected character document.
- **Scenes**. Exercised preview, layout, composition, 3D navigation and transforms, and the return from an existing script. The composition save changed only the recipe. See the [draft handoff](../editor-scene/README.md).

The application suite uses the default optional-engine settings. A preliminary run with Godot enabled globally was stopped and excluded. The focused engine run enabled both runtimes. Browser checks used prepared helpers and temporary workspaces. The input list includes generated Studio core files. Local paths in logs are normalized. Earlier records retain their original inputs and dates.

This verifies the sources. [Installed coverage](../../STATUS.md#versions-and-delivery), Android hardware, physical audio latency and standalone game delivery remain separate. The [manifest](manifest.json) records the size and SHA-256 hash of each other file in this directory.
