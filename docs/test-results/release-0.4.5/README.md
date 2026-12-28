# Viento Studio 0.4.5 verification

Linux x86_64 · 28 December 2026 · [Release notes](../../RELEASE_0.4.5.md) · [Results and checksums](verification.json)

The candidate builds on `97f22454b2c718c03935b8d709480d71bffecd5f`. Tests used disposable projects, synthetic model replies and the pinned LeseLang 0.5.1 Rust worker. No request went to an external model service.

## Author workflow

- [Seven browser runs](browser.json) covered live editing, template setup, model selection and recovery. A live rule observed 25 local checks after one synthetic request. The author saved once. The template run used 17 local checks, two type saves and three document saves. It sent no model requests. A separate run injected a rate limit and verified manual retry on the latest draft.
- A [staged Linux Tauri window](native-window.json) opened the Software design starter from the Library, reopened it and displayed [the included program and its ordered arguments](verification-rule.png). Both the Library and the editor reported 0.4.5. On first open the existing registration step reordered the three keys under `paths` in `workspace.json`. A byte comparison caught that change. A fresh project reproduced only that reordering. The parsed manifest, template bytes, document inventory and rule revision were unchanged. On the second open the manifest also matched byte for byte.
- The [staged CLI](runtime-template.json) listed and showed the rule without a worker, rejected execution without a worker or either required grant, and rejected an obsolete revision. A fresh review suggested `验证 · 晨雾`. The rule kept a handwritten title. Each of the eleven calls left the whole test project unchanged.
- The earlier [live rule walkthrough](../lese-harness/field-rule.md) and [cross-template walkthrough](../lese-harness/template-rules.md) retain their development fingerprints. The runs above use the 0.4.5 inputs.

## Release checks

| Check | Result |
| --- | --- |
| [Version and source packaging](version.tap.gz) | Eight tests passed. Nine files agree on 0.4.5, Android version code 1004005 and macOS build 1.4.5. |
| [Application](application.tap.gz) | `npm run check -- --app-only` with a case report checked 2,578 JavaScript files, the API contract and 1,115 test files. 11,646 passed, 652 skipped, zero failures and zero cancellations. |
| Lese and changed cases | All 536 Lese cases across 47 files passed with the real worker available. All 146 cases in the 11 changed test files passed. Both groups are included in the application totals. |
| [Without optional tools](without-worker.tap.gz) | In a separate empty profile, 120 of those 146 cases passed. The 25 worker-dependent cases and one mobile storage case skipped as expected. |
| [Rust core](core.log.gz) and [desktop](desktop.log.gz) | 425 core tests and 68 desktop tests passed. The opt-in full-size migration test stayed ignored. [Both archive helpers built](examples.log.gz). |
| [Compatibility](compatibility.tap.gz) | 101 tests passed with desktop and mobile archive helpers. |
| [Project and storage integration](bridges.tap.gz) | 190 tests passed across 16 files, including film templates, resource packages, scene editing and project migration. |
| [Runtime control](control.tap.gz) | 32 tests passed across six files, including Godot and Bevy offline replay. |
| [Native and WebAssembly](parity.tap.gz) | 486 tests passed across 39 files. |
| [Function atlas and review](atlas-checks.json) | 264 functions, 1,073 bindings, 4,292 cells and 246 workflows. Only the eight live preview and template rule delivery scores advanced to source release. |

The suites overlap. Matching by source and case identity with `scripts/tests/remaining.mjs` recovered 31 of the baseline skips. That gives **11,677 of 12,298** application cases observed passing. The [remaining 621 cases](remaining.json.gz) list the optional checks still outstanding. Browser and Cargo results are separate.

## Packaging and limits

[Input digests](source-inputs.json.gz) cover 3,103 files. [Source membership](source-membership.json) covers 58 files for the eight new bindings. [Desktop preparation](preparation.log.gz) used the pinned Node archive. The [Linux development build](desktop-build.log.gz) and [staged runtime](runtime.json) matched the 1,487-file prepared manifest. The runtime contains 55 of the indexed files and the native build uses the remaining three Rust sources.

The sandbox denied local loopback listeners in the first export checks and child process reporting in the first staged CLI run. The tests passed with local process access and isolated directories. Build logs abbreviate machine-specific paths. This run did not replace the installed editor, build installers, exercise a physical Android device or certify a standalone game.
