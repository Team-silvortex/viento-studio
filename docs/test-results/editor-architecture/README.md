# Editor sessions and workspace ownership

On 13 December 2026, the 0.3.9 working tree passed the [editor checks](../../TESTING.md#mainline-editor-and-lese) on Linux x86_64 with Node 24.21.0, Chrome 159 and the trusted Rust Lese worker. See [editor ownership](../../ARCHITECTURE.md#editor-session-and-command-ownership) for the split between portable decisions and host actions.

## Seven browser workflows

| Workflow | Reported checks | Observed result |
| --- | ---: | --- |
| Ordinary editing | 12 | Declining navigation kept the draft. Save worked with an empty filtered list. The editor reopened the saved text with its BOM and CRLF. Conflicts preserved local text until an explicit reload. A subsequent creation added one source and one registration. |
| Lese control | 9 | The worker handled 11 requests. One explicit apply changed the selected field in `traveler.md`. An unsaved editor draft prevented dispatch. The checks included Chinese, English and Japanese at 390 px. |
| Saved scene | 11 | The canvas used the registered images and respected object selection with engine execution disabled. |
| Scene draft | 5 | Unsaved positions and Unicode group names reached preview. A conflicting saved revision preserved the draft and the last valid image. |
| Composition | 7 | An explicit refresh recovered the saved recipe view while the source editor kept its draft. |
| Cross-file review | 29 | File-scoped issue counts, document navigation and filtered results tracked the selected plan. |
| Repair cycle | 8 | Four files with overlapping diagnostics returned to their original valid bytes. The seventh plan was clean. |

The [browser record](browser-checks.json.gz) retains step names, timestamps, driver paths, request summaries and hashes of the local reports. The editor issued six document writes. Two updates and one creation succeeded. Three attempts met the deliberate competing edit and returned HTTP 409. The browser never forced a write.

## Regression coverage

The final batches covered **4,710 tests in 403 different files** with no skips. An initial long run ended early, so the final runs used disjoint file lists. Only the five rows below contribute to this total.

| Final run | Files | Tests |
| --- | ---: | ---: |
| [Editor and Lese](tests.tap.gz) | 186 | 2,457 |
| [Project, source and supporting workflows](rest.tap.gz) | 205 | 2,065 |
| [Character motion and contacts](engine-a.tap.gz) | 6 | 96 |
| [Platforms and response](engine-b.tap.gz) | 5 | 76 |
| [Planar contacts and ZIP relocation](planar.tap.gz) | 1 | 16 |

The editor suite covers editor controllers, field and block drafts, document recovery, Lese, source navigation, preview and scene integration. The [33 focused tests](focused.tap.gz) are a subset. They also cover a delayed recovery followed by a second editor for the same file, a reused catalog ID with identical template text and an index from a different workspace.

An earlier, broader development run exposed placeholder revision strings in test doubles. Script, input-map and composition tests now produce versions from the submitted bytes. A separate check found an integration error in script return navigation. A verified late receipt now reaches the original navigation ticket for its own ownership check. The replacement editor stays untouched. The final suite includes these regression cases.

The [11 window checks](windows.tap.gz) also ran as a separate subset under Xvfb and software graphics. The total above counts them only in their respective backend suites. They covered Godot character motion, contact events, one-way surfaces and moving platforms. Each case produced its own capture in temporary storage. The verification record retains their hashes.

A relocation test had paired a current Godot ZIP with capabilities from a historical direct generator. The test now selects the protocol and capabilities from the actual build record. It runs the extracted project with both original directories offline and checks the completed trace, contact edges, animation completion and audio commands. The historical generator tests still run with their own descriptors.

The [verification record](verification.json) lists the test commands, tool hashes and artifact hashes. The [input inventory](sources.json.gz) covers 1,185 files. The recorded source hashes were checked again after all five batches. The browser fixtures use disposable project copies. The controls under review add no Lese operation or permission. See [console behavior](../../LESELANG_CONTROL.md#use-the-console).

## Limits

These runs used the local HTTP editor. The recovery cases used a controller harness with simulated storage and delayed reads. They do not establish installed Tauri, Android device or hardware GPU behavior. The WebView recovery format, document API and backend overwrite policy remain unchanged.
