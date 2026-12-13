# Source navigation and editor reads

On 13 December 2026, the 0.3.9 working tree passed [navigation and control checks](../../TESTING.md#mainline-editor-and-lese) on Linux x86_64 with Node 24.21.0 and Chrome 159. The [architecture guide](../../ARCHITECTURE.md#source-navigation-and-read-cancellation) describes what the editor, source tools and host each own.

## Browser workflows

All eight workflows ran through the Studio UI in disposable workspaces. The [browser record](browser-checks.json.gz) preserves 89 checks, the driver paths, report digests and selected observations.

| Workflow | Checks | Observed result |
| --- | ---: | --- |
| Document editing | 12 | Cancelled switches and conflicts preserved text. The editor saved and reopened a document and registered one new script. |
| Saved scene preview | 11 | The editor displayed saved images and scene objects with the runtime preview disabled. |
| Draft preview | 5 | The preview used unsaved text. A conflicting saved revision left the draft intact. |
| Composition preview | 7 | Refreshing the saved recipe restored its result and kept the current draft. |
| Cross-file review | 29 | Filtered file traversal returned to the same report. A repaired file could remain selected with zero matches. |
| Repair and recheck | 8 | Repeated names and properties across four scenes resolved to their own source ranges. The seventh plan had no outstanding issue. |
| 3D declarations | 8 | The host located Unicode declarations, rejected stale previews and kept selection tied to object identity through reordering. |
| Lese console | 9 | The Rust worker read project data and generated a proposal. One explicit Apply changed only the expected character file. A dirty document blocked further execution. |

## Regression coverage

[All 2,489 tests](tests.tap.gz) in the selected 190 files passed with no skips. The [120 focused tests](focused.tap.gz) are a subset. They cover source ownership, the six tool interfaces, cancellation through the document service, drafts, selection, 3D and Lese. The browser count is separate.

Controlled transports delayed reads and delivered results after cancellation. Tests also started a third navigation from an abort handler, changed caller data during a read and moved the caret while a digest was pending. The tests checked the final document, text, selection, status and whether a replacement read still owned the loading indicator. A separate host fixture exercised a verified cross-file step without the browser.

The [verification record](verification.json) lists the selected tests, tool hashes and artifact hashes. The [input inventory](sources.json.gz) records 979 files checked against the final working tree. The browser checks used local HTTP and the 3D test used SwiftShader. Timing races used controlled callbacks. This run did not exercise an installed desktop build, physical Android device or hardware GPU.
