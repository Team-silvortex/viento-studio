# Viento Studio 0.4.7 verification

30 December 2026 · Linux x86_64 · [Release notes](../../RELEASE_0.4.7.md) · [Run record and checksums](verification.json)

## Review a scene and see the result

In a temporary Linux desktop build, the Library imported a [Sky Crossing archive](../portable-author-games/Sky%20Crossing%20-%20Second%20Chance.viento.zip) through the system file pickers. The [desktop run](native-window.json) compared three saved plans. A pending draft blocked another review. Saving `documents/scenes/retry.json` let the author return to the original assembly, review again and reopen the member. The subsequent Godot build showed [Runner beside the retry menu](edited-scene.png) after health went from 2 to 1 to 0.

The [browser run](browser.json) compared the visible rows with the task service and the native Lese VM across seven checks. Moving the assembly file, changing a member and changing a character shared by two scenes had different results. A stale jump stopped before it could open another revision. Only one explicit save changed a file. Three languages fit a 390 px viewport. The [VM cases](../../../scripts/tests/leselang-task-service.test.mjs) also checked both job IDs, backend identity, stale results and UTF-8 titles across page boundaries.

## Drafts and Lese

- Four Chrome visits covered the document catalog, source text input, editing and creation. Their [observations](browser.json) include 10, 63, 33 and 82 steps respectively. The [earlier editor review](../editor-draft-continuity/README.md) records the original defects and its own scope.
- In [case 578 of the focused run](../leselang-0.5.2/focused.tap.gz), the author cleared the first section. The real 0.5.2 worker proposed changing the last section from *Night* to *Dawn*. Preview left the draft alone. Adoption preserved the empty section, UTF-8 signature and mixed line endings. The [test](../../../scripts/tests/leselang-template-sections.test.mjs) ends at draft adoption. The [separate browser check](../leselang-0.5.2/control.json) exercised an explicit field save.
- A second desktop visit imported a fresh copy and ran **Lese control → Read project summary → Run and review**. The [window](native-lese.png) showed SDK 0.5.2 and confirmed that nothing was saved. The [typed result](native-lese.json) matched the visible World ID and revision. It reported 20 objects, three resources and three diagnostics. All 49 archived files matched after exit. The first observer missed the status text. The repeat checked the result section and the visible message separately. Screen reader behavior remains unverified.
- [LeseLang 0.5.2 checks](../leselang-0.5.2/README.md) include the staged CLI, diagnostic locations, external edits, seven assistant visits and local protocol 4 worker discovery. Assistant responses came from fixtures. No paid model was used.

## Dialog timing

An [application run](application-before-dialog.tap.gz) failed four assertions while testing scene behavior dialogs. Each test gave a real asynchronous digest about 6 ms to complete. Save could still be disabled and a preview request could still be absent when the test inspected it.

A [controlled delay](dialog-timing.json) returned the same digest bytes 50 ms later. It reproduced all four failures. Across seven suites, [70 of 188 checks failed](dialog-delayed-before.tap.gz) with this delay. The test helper now waits for the digest and yields to its continuation. It leaves simulated host replies under the test's control. Review also checks that one new preview request appeared. With the same delay, [all 188 passed](dialog-delayed-after.tap.gz). This measures a test timing assumption. The original delay on the machine is unknown.

Only [eight test files](dialog-timing.json) changed between the browser run and the final application run. The [earlier graph review](before-dialog-atlas-checks.json) and [earlier graph tests](before-dialog-atlas.tap.gz) retain their own scope. All 188 passed again under normal conditions in the final application run. The current graph includes the updated control guide.

## Release checks

The [upgrade comparison](upgrade-comparison.json) kept the optional tools fixed. All 12,530 shared application outcomes matched between 0.5.1 and 0.5.2, including skips. The additional prompt version check passed. After these runs, three browser test files changed to wait for layout. The [browser input list](before-dialog-source-inputs.json.gz) identifies the subsequent browser run. Enabling the native archive and language integrations also changes which cases Node discovers. Only receipts with the final [test source](../../../scripts/tests/helpers/app-test-source.mjs) count toward its coverage.

| Check | Observed result |
| --- | --- |
| [Version and packaging](version.tap.gz) | 20 passed. Source and Tauri 0.4.7, Android 1004007, macOS 1.4.7. |
| [Application](application.tap.gz) | 2,607 JavaScript files and the API contract passed preflight. Across 1,122 test files, 11,897 passed and 684 skipped. No failures or cancellations. |
| [Matching supplements](cases.json.gz) | [Engine bridges](bridges.tap.gz), [control](control.tap.gz), [native parity](parity.tap.gz), [runtime replay](replay.tap.gz), [projection](projection.tap.gz) and [assembly builds](assembly.tap.gz) covered 101 additional skips. The combined count is **11,998 of 12,581 passed**, with [583 still skipped](remaining.json.gz). |
| [Targeted checks](changed.tap.gz) | 715 passed across 43 files. [Lese and source tools](../leselang-0.5.2/focused.tap.gz) passed 699 across 63 files. [Without a worker](without-worker.tap.gz), 15 passed and 54 explicitly skipped. These earlier runs share the product code and precede the browser and dialog test edits. |
| [Rust core](core.log.gz) and [Tauri](desktop.log.gz) | 425 core tests and 68 desktop tests passed. The one opt-in migration test ran separately against [four archives](migration.json). All 85, 49, 12 and 12 files matched their respective originals. [Desktop and mobile compatibility](compatibility.tap.gz) passed 101 tests. |
| [Atlas](atlas.tap.gz) and [offline pages](atlas-checks.json) | 87 passed. Chrome checked the catalog and review at narrow widths. All 4,292 existing scores and 30 gate records were preserved. The 0.4.5 source baseline retains its original scope. |

All 547 cases across the 47 files named `leselang-*.test.mjs` passed in the final application run. The [earlier focused run](../leselang-0.5.2/README.md#checks) also includes source and host suites outside that prefix. All 699 of its passing case identities passed again on the final inputs. The 583 optional cases left open across 108 files comprise 581 Godot checks and two Rust behavior checks for Bevy. The [case list](remaining.json.gz) identifies each test and its requirements.

The [3,134 input hashes](source-inputs.json.gz) match the candidate copy. [Source membership](source-membership.json) traces 60 bindings to 261 files. The [staged editor](runtime.json) contained 1,494 files. We ran the [desktop build](desktop-build.log.gz) under a private virtual display. These results cover a source release. They leave installed upgrades, production installers, physical devices, speaker output and long runs on this exact version unverified.

[Earlier attempts](attempts.json) retain interrupted checks and fixture corrections. The [earlier game visits](../assembly-review-inputs/README.md#an-intermittent-window-check) include a window that stayed on the start screen after Enter. Repeats passed. The cause remains open.
