# Viento Studio 0.3.9 source verification

13 December 2026 · Linux x86_64 · [Release notes](../../RELEASE_0.3.9.md)

The candidate builds on `693f77419874c5034b7994b703ee3c22b561c75b`. [Verification data](verification.json) records the tools, commands, results and log hashes. Each suite reports its own results because some cases run in multiple suites.

| Check | Observed result | Evidence |
| --- | --- | --- |
| Version | Nine files agree on 0.3.9, Android code 1003009 and macOS bundle version 1.3.9. All seven version cases passed. | [Audit](version-audit.json) · [Tests](version-tests.tap) |
| Studio core | All 425 Rust tests passed with locked dependencies offline. | [Core log](core.log.gz) |
| Application | Syntax checks passed for 2,016 files and the API contract preflight passed. Across 988 test files, 10,412 cases passed and 670 were skipped. No failures or cancellations. | [TAP](application-tests.tap.gz) · [Inputs](application-inputs.json.gz) |
| New test files | Across 14 files, 72 tests passed and 12 were skipped with optional tools disabled. With Godot and the native Lese worker enabled, all 84 passed. | [Without optional tools](new-light.tap.gz) · [With tools](new-full.tap.gz) |
| Desktop | 63 Rust tests passed. The full migration test requires a separately selected author project and stayed disabled. | [Desktop log](desktop.log.gz) |
| Archive exchange | 96 cases passed with freshly built desktop and mobile storage helpers, including restoring, exporting and restoring predecessor archives again. | [Build](archive-build.log.gz) · [TAP](compatibility.tap.gz) |
| Engine workflows | 476 cases passed with Godot and Bevy enabled. Tests covered assembly, physics, health, recovery, progress and menu control. | [TAP](backends.tap.gz) |
| Editor | Seven Chrome sessions passed in disposable workspaces, including two live Godot runs after native archive restoration. | [Browser reports](browser.json.gz) |
| Earlier evidence | All 84 files named in nine development records matched their recorded hashes. The audit lists source changes since each run. | [Evidence audit](preserved-inputs.json) |
| Function atlas and guides | Both generated atlases matched the versioned inputs. The pinned source inspection retains its original scope. | [Atlas checks](atlas-checks.json) · [Atlas tests](atlas.tap.gz) · [Local links](doc-links.json) |

## What we verified in Studio

| Session | Observations |
| --- | --- |
| Template selection | Six steps covered the Shorts preset, language changes and native workspace creation. System pickers and window launches were simulated. |
| From Blank | Thirteen checks covered creating [Second Chance](../../SECOND_2D_GAME.md), adding motion and damage, binding a checkpoint, setting respawn values and putting Try again first. Lese agreed with the editor drafts. |
| Restored game | Studio opened the exported project, planned, built and launched it twice. Eleven captures covered play and recovery before and after checkpoint activation. All 48 author files and 155 frozen files retained their hashes. |
| Episode | Ten checks covered script and media entry, validation, reordering shots, linking a cue, exporting the storyboard and reviewing imported video. |
| Timeline | Eight checks covered building and saving two versions, trimming, splitting, moving, replacing clips, undo, redo and export. |
| Playback | Nine checks on [Last Train](../film-timeline/Last%20Train.viento.zip) covered pause, dragging, crossing cuts and replay. Sequence frame 25 selected source frame 5. The audio resumed at 5/24 seconds and played the remaining 3/24 seconds. Samples after the gain control confirmed the cue and silence when muted. History playback reached frame 131. All 20 author files and the original archive retained their hashes. |
| Native Lese console | Eight steps covered World, Film and menu catalogs, diagnostics, draft review and explicit application. |

The archive helper also restored and verified each of the seven example ZIPs in a temporary directory. The browser runs used prepared native helpers. The browser reports identify temporary captures, and the archive suite separately exercised helpers built from the candidate. The application input list includes generated `engine/studio-core.wasm` and `engine/studio-core.build.json`. Local build paths in logs are normalized.

This run covers source workflows. [Installed coverage](../../STATUS.md#versions-and-delivery), Android hardware, standalone delivery, physical speaker latency and movie rendering remain separate. The [manifest](manifest.json) records the size and SHA-256 hash of every other file in this directory.
