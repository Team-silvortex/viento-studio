# Viento Studio 0.4.6 verification

Linux x86_64 · 29 December 2026 · [Release notes](../../RELEASE_0.4.6.md) · [Results and checksums](verification.json)

The candidate builds on `375bff3fad36e9671a5e9cff06b6e8b3aa5ee942`. The checks used synthetic projects, a pinned LeseLang 0.5.1 Rust worker and local model fixtures. No request went to an external model service.

## Keep the outline and write a new line

In [Harbor Light](../field-rule-handback/story.md), a local rule offers two edits. The first would shorten the outline and lose the reason Ahe stays behind. The author pauses, protects the outline and dialogue, writes `总得有人替他们留盏灯。` and resumes. [Only the prose is offered](native-review.png). The new line remains part of that prose.

| Entry point | What the run established |
| --- | --- |
| [Linux desktop](native-window.json) | A staged Tauri window opened the original from a private Library. Undo kept the new dialogue. After the second adoption the file still matched the original. Explicit Save produced the exact revised chapter. [A separate process reopened it](native-reopen.png) with four saved fields and no active rule. |
| [Staged CLI](runtime-template.json) | Eleven calls covered listing, inspection, invalid syntax, an absent worker, each missing grant, an obsolete revision and fresh reviews of both drafts. Each review used its own line. Both project inventories matched byte for byte after every call. |
| [Native archive migration](migration.json) | The desktop helper imported [two reference games](../portable-author-games/README.md) and the two chapters in separate projects. The opt-in Rust migration test exported and restored each copy. All 158 files matched their archive payloads. |
| [Browser](browser.json) | The field walkthrough ran 27 local checks, one synthetic model request and one explicit save. During the paused change no check ran. Resume checked once without another model request. The named template runs used 18 checks normally and 19 with an injected HTTP 429. A manual retry used the latest text. |

A helper imported the original and seeded the recent project entry. The desktop window used a private Xvfb display and isolated data directories. No system file picker was exercised. The rule combines existing text with the current dialogue. Readers still judge whether the new scene preserves the character’s motive.

## Draft and source protection

- [Document saving](../editor-draft-guard/README.md) ties overwrite permission to the version the author saw. A later change stops another write. A missing acknowledgement calls for checking the saved state before deciding what to do next.
- The [seven release browser runs](browser.json) include three prepared source tools. The folder run checked mixed line endings, selection, comparison after external edits and interrupted saves. The language run covered stale formatting, undo across tabs, cancellation and Chinese, English and Japanese interfaces. The Godot 4.5 run used dummy audio and covered diagnostics, reviewed batch edits and rerun.
- The [earlier position failures](../field-rule-handback/README.md#why-the-focused-input-moved) and [pipe failures](../language-stdio/README.md) remain under their original revisions. The current checks below have their own source fingerprint.

### What an interruption changes

The [focused run](changed.tap.gz) checked these decisions in the editor. Test numbers refer to that run only.

| Decision | Evidence and boundary |
| --- | --- |
| Can an old result still apply? | [Field preview](../../../engine/leselang-field-rule.mjs) retires the old offer on pause. Cases 194–201 covered composition, timeout and a late readback. The next check waited for outstanding work and then read the current values once. These observations establish slot reuse in the editor. They do not measure operating system cleanup. |
| Who owns the next edit? | [Save dispatch](../../../engine/editor-save.mjs) checks the current draft and the reviewed revision. Cases 88–94 rejected intervening edits and a second conflict. [Field adoption](native-window.json) left the file untouched until the separate save. |
| What survives a lost reply or a restart? | [Source comparison](../../../engine/source-workspace.mjs) and the folder walkthrough distinguished an already saved draft from work that still needed review. The [Godot run](browser.json) kept the outstanding draft after a partial save. A [fresh process](native-reopen.png) opened the chosen chapter with no live preview. |

## Release checks

| Check | Result |
| --- | --- |
| [Version and source packaging](version.tap.gz) | Eight tests passed. Nine version files agree on 0.4.6, Android code 1004006 and macOS build 1.4.6. |
| [Application](application.tap.gz) | `npm run check -- --app-only` with a case report checked 2,584 JavaScript files, the API contract and 1,116 test files. 11,570 passed and 711 skipped. No failures or cancellations. |
| [Changed suites](changed.tap.gz) | All 253 cases across 16 affected files passed with the required tools. The baseline ran 540 Lese cases. A further template migration required both archive helpers and passed in the changed suite. Across both runs all 541 Lese cases in 47 files passed. |
| [No worker](without-worker.tap.gz) | The same 16 files in a separate profile yielded 233 passes and 20 expected worker skips. |
| [Language services](languages.tap.gz) | All 34 passed with local TypeScript, rust-analyzer and clangd, including the seven [pipe cases](../language-stdio/README.md). |
| [Rust core](core.log.gz) and [desktop](desktop.log.gz) | 425 core and 68 desktop tests passed. The desktop run ignored one opt-in migration test. It [passed separately on four small project copies](migration.json). [Both archive helpers built](examples.log.gz). |
| [Compatibility](compatibility.tap.gz) and [project integration](bridges.tap.gz) | 101 archive and predecessor checks passed. 194 project and storage checks passed across 16 files. |
| [Runtime control](control.tap.gz) and [project replay](replay.tap.gz) | 32 runtime tests and 53 project checks passed. The latter include offline Bevy and Godot delivery and independently runnable ZIPs with the original script declaration. |
| [Native and WebAssembly](parity.tap.gz) | 486 tests passed across 39 files. [30 additional checks](projection.tap.gz) exercised text queries, projection edits, archive migration and Godot rebuilds. |
| [Atlas tests](atlas.tap.gz) and [offline review](atlas-checks.json) | 87 tests passed. The offline review fit 320, 390 and 1,100 px. The catalog has 264 functions, 1,073 bindings and 251 workflows. All 4,292 historical cells retain their values and reasons. The earlier source inventory stays pinned to 0.4.5. |

The suites overlap. Matching [case identities](cases.json.gz) on the same source with [remaining.mjs](../../../scripts/tests/remaining.mjs) covered 112 baseline skips. This gives **11,682 of 12,281** application cases observed passing. The [599 remaining cases](remaining.json.gz) are optional checks with their own requirements. To reproduce the comparison, decompress the case map, save each top-level value as a JSON file, and pass `app` first followed by the eight supplements. The native compatibility suite runs another 50 tests in two files when the archive helpers are available. They stay outside the baseline count. Browser, desktop and Cargo observations stay separate.

## Earlier attempts and limits

The [first application run](application-interrupted.tap.gz) ended with signal 15 after TAP entry 8,983. It supplied no case receipt and contributes no passes. The [first Rust copy](incomplete-fixture.log.gz) lacked required examples. The [restricted desktop test](desktop-restricted.log.gz) could not open its loopback listener. The restricted CLI driver could not launch its child process. The completed runs used the full source inputs and local process access. The [first analyzer attempt](language-proxy.tap.gz) reached a rustup proxy without the analyzer component. The successful run used the installed rust-analyzer 0.3.3121 binary.

[Input hashes](source-inputs.json.gz) cover 3,109 files shared by the checkout and the temporary build source. [Source membership](source-membership.json) identifies 161 paths for 29 affected bindings. Of these, 156 matched the service byte for byte, four were outside its manifest and the minimal desktop package manifest was verified separately. [Preparation](preparation.log.gz) and the [Linux development build](desktop-build.log.gz) produced a [1,487-file staged runtime](runtime.json) with Node 24.20.0.

These checks cover a source release. They leave the installed application, large personal projects, physical Android devices, distribution packages and [full installed-game acceptance](../../MILESTONE_0.5.0.md) outside the claim.
