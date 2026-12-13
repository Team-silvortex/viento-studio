# Viento Studio 0.4.1 source verification

13 December 2026 · Linux x86_64 · [Release notes](../../RELEASE_0.4.1.md)

The candidate builds on `cd3e0e4aa1592f04424185529a39943f3a723c33`. The [verification record](verification.json) lists the commands, versions and outcomes. The suites overlap. The counts below are reported separately.

| Check | Result | Evidence |
| --- | --- | --- |
| Version | Nine files agree on 0.4.1, Android 1004001 and macOS 1.4.1. All seven tests passed. | [Audit](version-audit.json) · [Tests](version-tests.tap) |
| Application | Syntax passed for 2,183 JavaScript files. The API contract preflight passed. Across 1,035 test files, 10,797 cases passed, 670 skipped and none failed or were cancelled. The 2,583 recorded inputs stayed unchanged during the run. | [TAP](application-tests.tap.gz) · [Inputs](application-inputs.json.gz) |
| Native | Rust core passed 425 tests. Desktop passed 63. The full-library migration test was ignored because it requires a separate source library. | [Core](core.log.gz) · [Desktop](desktop.log.gz) |
| Archive exchange | 96 compatibility and migration cases passed with freshly built helpers. | [Helpers](archive-build.log.gz) · [Tests](compatibility.tap.gz) |
| Engines | All 126 focused checks passed with Godot, Bevy and the native archive helper enabled. | [Tests](backends.tap.gz) |
| Editor | Ten Chrome workflows recorded 113 checks, including saved task reads and one explicit Apply through the Rust Lese worker. | [Browser checks](browser.json.gz) |
| Documentation | Verified the atlas, review view, earlier evidence hashes and local links. | [Atlas](atlas-checks.json) · [Tests](atlas.tap.gz) · [Links](doc-links.json) · [Earlier records](preserved-inputs.json) |

## From an edit to a playable project

- **Night Ferry.** Imported [the homepage project](../../showcase/night-ferry.viento.zip), dragged the boat, undid and redid the move, reviewed and saved. Reopening showed the new position. Only the X coordinate changed across the 14 author files. [Sample check](night-ferry.json)
- **Build review.** A delayed lookup was cancelled before its reply arrived. The previous selection and diagnostic survived. A separate four-scene run completed six repairs and seven plans. [Navigation details](../editor-navigation/README.md)
- **Input map.** Studio saved the map and assembly in separate steps. Both the generated Godot project and the relocated project passed the same keyboard sequence. Each recorded five stages and 21 events. [Native result](input-map.json) · [Workflow](../editor-input-map/README.md)

The general application suite used the default optional-engine settings. The focused engine suite ran separately with both tools and the archive helper enabled. Earlier checks retain their original versions. Local paths in logs are normalized. This source release does not update an installed application or certify physical devices. [Manifest](manifest.json)
