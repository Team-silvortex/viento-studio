# Viento Studio 0.3.6 source verification

12 December 2026 · Linux x86_64 · [Release notes](../../RELEASE_0.3.6.md)

The source candidate starts at commit `66600f4496d755213e25ccc03ca13d3d68dd05d6`. [Verification data](verification.json) records commands, results, input hashes and tool versions. The [manifest](manifest.json) covers this evidence directory except for the manifest itself.

| Check | Observed scope | Record |
| --- | --- | --- |
| Version consistency | Nine version files agree on 0.3.6, Android installation code 1003006 and macOS bundle version 1.3.6. Seven version cases passed. | [Audit](version-audit.json) · [Tests](version-tests.tap) |
| Rust core | 425 passed offline using the locked Studio core. The application tests used the resulting native core and a prepared Lese worker. | [Cargo output](core.log.gz) |
| Application | All 966 test files on the corrected sources. 10,089 passed, 668 conditional skips, no failures or cancellations. | [TAP](application-tests.tap.gz) · [Inputs](application-inputs.json.gz) |
| Native Godot | 26 cases passed across the two corrected files, the progress transport and the title screen. | [TAP](godot.tap.gz) |
| Player storage and Lese | 17 command-line processes and seven actual VM reads. Source hashes and the 84 author files were unchanged. | [Result](verification.json) |
| Hosted saves | Four Godot processes on a temporary display. The first ran without a grant. The next three saved scores of 1, 2 and 3 across a restart and relocation. Three Lese VM reads observed the final slot. All 32 author files and 62 frozen build files were unchanged. | [Result](verification.json) |
| Release records | Verified 155 files against three retained development manifests and matched the 32 registered documents and nine media files to the sample project. | [Preservation](preserved-inputs.json) · [Guide links](doc-links.json) |
| Function atlas | Both generators passed their checks. The release adds two evidence references without changing maturity scores or gate decisions. | [Atlas checks](atlas-checks.json) · [Regression tests](atlas.tap.gz) |

## What changed during verification

The [initial application check](initial-check.json) passed version consistency, syntax checks on 1,921 JavaScript files and the API contract preflight. Two tests still expected the Godot entry point and script inventory from before the progress adapter. The scene-switching check now follows the progress, restart, retry and original project entries. The animation check compares every generated script name against the combined inventories. Neither fix changes generated engine code.

The progress smoke test now reads the current version and repository baseline when producing new reports. The engine guide was also updated. All three changed scripts passed syntax checks. The complete application test set was rerun with four workers and a memory guard. Its recorded inputs stayed unchanged. The separate Godot pass uses one test file at a time. Counts from overlapping runs are kept separate.

## Boundaries

This record covers a source commit. Conditional tests still depend on their documented runtime, native tools and devices. The previous [browser authoring](../full-blank-topdown/README.md), [cross-project](../workload-choices/README.md), [hosted progress](../game-progress-runtime/README.md) and [reference game](../topdown-progress/README.md) records retain their original scope and dates. No installer update, Android device run or standalone game distribution is claimed.
