# Viento Studio 0.3.8 source verification

13 December 2026 · Linux x86_64 · [Release notes](../../RELEASE_0.3.8.md)

The source candidate starts at `6d1ce65ddab754ce71d0ae8d0d7c761e57924f58`. [Verification data](verification.json) records the commands, tool versions, counts, log hashes and timing. Each suite reports its own results. Some cases run in more than one suite.

| Check | Observed result | Evidence |
| --- | --- | --- |
| Version | Nine files agree on 0.3.8, Android code 1003008 and macOS bundle version 1.3.8. All seven version cases passed. | [Audit](version-audit.json) · [Tests](version-tests.tap) |
| Studio core | 425 Rust tests passed with the locked dependencies offline. | [Core log](core.log.gz) |
| Application | Syntax checks passed for 1,955 files and the API contract preflight passed. Across 974 test files, 10,259 cases passed and 668 were conditionally skipped. No failures or cancellations. | [TAP](application-tests.tap.gz) · [Inputs](application-inputs.json.gz) |
| Desktop | 61 Rust tests passed. One full-size migration test requires a separately selected author project and was left disabled. | [Desktop log](desktop.log.gz) |
| Archive exchange | 94 cases passed using native desktop and mobile storage helpers, including restoration and re-export of predecessor archives. | [Build](archive-build.log.gz) · [TAP](compatibility.tap.gz) |
| Engine workflows | 125 cases passed with Godot and Bevy enabled, including assembly capture, frozen replay, execution and failure handling. | [TAP](backends.tap.gz) |
| Editor and native Lese | 101 checks passed across seven Chrome sessions in disposable projects. | [Browser reports](browser.json.gz) |
| Earlier evidence | All 62 evidence files named in eight development records matched their original hashes. Source differences are listed for each earlier run. | [Evidence audit](preserved-inputs.json) |
| Function atlas and guides | Both generated atlases were checked against the versioned inputs. Prior scores and the pinned source inspection retain their scope. | [Atlas checks](atlas-checks.json) · [Atlas tests](atlas.tap.gz) · [Local links](doc-links.json) |

## Editor runs

| Session | Checks | Observed behavior |
| --- | ---: | --- |
| Scene tools | 17 | With Build disabled, the editor offered independent tools and reopened saved changes without a build request. |
| Selected export | 7 | The editor exported the selected document while another was open. A source change blocked reuse of the stale selection. |
| Review | 7 | The selected scene or assembly could be planned without an engine executable. |
| Repair | 10 | After an ordinary Save in a non-entry member, a new review kept the original assembly and entry scene. |
| Mixed diagnostics | 23 | After the speed fix, color received focus ahead of new size. F8 opened color, returning kept the filters and the next repair produced a clean plan. |
| Cross-file review | 29 | The editor followed matching fields in two scenes, kept the selected file after it cleared and stopped when another file changed externally. |
| Godot generation | 8 | Explicit generation used the reviewed assembly snapshot. |

The [browser reports](browser.json.gz) retain the check descriptions, request counts and observations. Screenshot names identify temporary captures. Images and engine binaries are excluded. The application check used the prepared native core and Lese worker. During this run only the version label in `engine/README.md` changed from 0.3.7 to 0.3.8. The input manifest records the initial digest. The verification data includes the final digest. All program and test inputs stayed unchanged. Two generated inputs, `engine/studio-core.wasm` and `engine/studio-core.build.json`, are reproduced by the core preparation step. Build outputs and the local checkout path are normalized in the Rust logs.

This is a source check. The [last locally accepted installation](../../STATUS.md#versions-and-delivery) stays at 0.2.0. Android hardware, new installers and standalone game distribution remain outside this run. The [manifest](manifest.json) records sizes and SHA-256 hashes for all other files in this directory.
