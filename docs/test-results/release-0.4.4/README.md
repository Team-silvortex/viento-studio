# Viento Studio 0.4.4 verification

Linux x86_64 · 28 December 2026 · [Release notes](../../RELEASE_0.4.4.md) · [Machine-readable results](verification.json)

The source candidate builds on `32ca8a41755ee27931216beb0c504cdfcab15d8a`. All runs used disposable copies. The assistant ran with local replies and synthetic providers. The [earlier four-model comparison](../lese-harness/responses.md) records its original working tree and usage. This release check made no paid requests.

## Author workflows

- [Conversation](assistant.json) covered keyboard and IME input, three languages, plain text, quoting, cancellation, late completion, one approved read and returning a suggestion to a draft. The [private desktop host](assistant-desktop.json) sent nothing before **Send** and enforced its four-request limit across reloads.
- [Template review](workload.json) covered an outline with five sections, a character and a six-field shot. Switching models retired the old review. Undo preserved unrelated edits. A Japanese session at 320 px rejected a stale proposal and preserved both the local draft and the external edit. The author explicitly saved and reopened each accepted example.
- The [prepared Node sidecar](runtime-template.json) ran the [guide example](../../LESE_HARNESS.md#replay-a-template-from-the-cli) twice against the real Rust worker. With the same Lese source, the two reviews produced `S-07 · Quay` and `S-08 · 渡口`. The values stayed out of the card. An obsolete revision and a missing draft grant were rejected. Both input files retained their exact bytes.
- [Browser checks](browser.json) cover 15 flows, including conversation, the desktop host and template review. A blank four-scene example supplied the author directory for input mapping. The editor and Lese paths created, rebound, linked and repaired input maps. Tests also returned to the original build after repairing diagnostics, selected historical Godot and Bevy builds after host restarts and cancelled two distinct preview jobs.

## Release checks

| Scope | Result |
| --- | --- |
| Version | Nine inputs agree on 0.4.4. Android version code 1004004 and macOS build 1.4.4. |
| [Application](application.tap.gz) | `npm run check -- --app-only` checked 2,560 JavaScript files and the API contract, then ran 1,112 test files. 11,195 passed, 1,020 skipped, zero failures and zero cancellations. |
| [Rust core](core.log.gz) and [desktop](desktop.log.gz) | 425 core and 67 desktop tests passed. The opt-in external-work migration stayed ignored. [Both archive helpers built](examples.log.gz). |
| [Archive compatibility](compatibility.tap.gz) | 101 passed with newly built desktop and mobile helpers. |
| [Lese](lese.tap.gz) and [editor](focused.tap.gz) | 508 and 412 passed, including the native worker, model and template handoff, input mapping, assembly, build review and release checks. |
| [Native workflows](native.tap.gz) and [cross-platform data](bridges.tap.gz) | 74 and 190 passed, including checkpoint recovery, progress, creation, import and archive exchange. |
| [Native and WASM](parity.tap.gz) | 486 passed across 39 files, including the animation, audio, scene composition and draft interfaces. |
| [Runtime controls](control.tap.gz) | 32 passed across six files, including Lese observation of a native preview and offline replay in both backends. |
| [Backend projects](backends.tap.gz) | 172 passed across 28 files. Godot and Bevy ran locally. The optional rust-analyzer case was skipped. |
| [Atlas](atlas.tap.gz) | 77 passed. The [catalog and review checks](atlas-checks.json) validated 244 workflows and 1,065 bindings. |

The suites overlap. Matching by source and case identity with `scripts/tests/remaining.mjs` recovered 457 of the baseline skips. That gives **11,652 of 12,215** baseline cases observed passing. The [remaining 563 cases](remaining.json.gz) are listed individually, mostly optional engine tests. All 388 cases in the 23 added or modified test files passed, including 30 that the baseline skipped. Browser and Cargo results are separate.

## Delivery scope

[Input digests](source-inputs.json.gz) cover 3,082 application and build files. [Source membership](source-membership.json) tracks 51 paths for eight new assistant and template bindings and the optional driver. [Desktop preparation](preparation.log.gz) used the pinned Node archive and license. The [runtime check](runtime.json) verified 1,474 files. All 50 desktop paths in the membership record matched the candidate byte for byte. The remaining path belongs to the mobile host.

These checks cover source and prepared resources. The [previous installation check](../release-0.4.2/README.md#installed-checks) still describes 0.4.2. No installer, Android device, system audio output or standalone export was accepted in this run.

## Test environment

- The sandbox denied a local Unix socket and a separate sidecar child process. The desktop suite and isolated CLI replay passed with local process access.
- The build review driver required an explicit worker path. The input creation fixture required the author directory from the blank workflow. Importing an archive adds a workspace registration file, so its initial inventory differs. Both checks passed with their documented inputs.
- The first native window run reported six audio device errors during menu, pause and two-character keyboard checks. The isolated Xvfb rerun used an ALSA null output. Keyboard, mouse, restart, pause, independent movement and relocated ZIP flows passed without changing assertions or the system volume.
