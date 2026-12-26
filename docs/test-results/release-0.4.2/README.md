# Viento Studio 0.4.2 verification

Linux x86_64 · 26 December 2026 · [Release notes](../../RELEASE_0.4.2.md)

The candidate builds on `2a35172987b3b1dc98ded79492b195e1ec88d83a`. The Linux build uses the pinned embedded Node.js 24.20.0 and a locally built Rust core. Application, focused and desktop checks overlap. Counts are reported independently.

## Earlier development checks

The [source workspace](../source-workspace/README.md), [Godot preview](../godot-project-preview/README.md) and [language service](../language-services/README.md) records describe pre-release work on the same features. [Testing](../../TESTING.md#source-language-services) includes repeatable commands. Only the installed checks below exercise the packaged application.

## Release checks

| Scope | Observed result |
| --- | --- |
| Version and packaging | The nine version inputs agree on 0.4.2. Android version code 1004002 and macOS bundle version 1.4.2 advance independently. All [eight version and source archive checks](version.tap.gz) passed. |
| Application | `npm run check -- --app-only` checked 2,260 JavaScript files, validated the API contract and ran 1,045 test files. [10,871 tests passed](application.tap.gz), 705 were skipped, none failed or were cancelled. |
| Focused | [207 checks](focused.tap.gz) passed with the native Lese worker, TypeScript, rust-analyzer, clangd and Studio Core CLI available. The [record](verification.json) lists the selected tests. |
| Rust | [Studio Core](core.log.gz) passed 425 tests. [Desktop](desktop.log.gz) passed 63 and ignored the opt-in migration of an external full-size project. |
| Archive compatibility | [96 checks](compatibility.tap.gz) passed with newly built desktop and mobile storage helpers. These are host tests. |
| Package | All 1,335 extracted runtime files matched the prepared resources. The embedded Node executable reported v24.20.0. The core WASM matched its build record. No test suite, workspace or personal asset root was included. [Source input hashes](source-inputs.json.gz) cover 2,763 files checked against the build tree. |

The local Linux x86_64 AppImage was built with `npm run desktop:build -- --bundles appimage`. Its SHA-256 is `3a67fe02e2914ab736687663eae4378f5fa6e40ed4401536e50f0b98f4985d4a`. The binary stays outside the Git repository. Logs in this directory replace local build and home paths with placeholders.

## Installed checks

The existing application menu entry launched [the 0.4.2 Library](library.png) with an isolated profile. The tests used a virtual X11 display, real file pickers and disposable folders.

1. **Open source folder.** With the local TypeScript provider enabled, the [diagnostic](source-location.png) selected `value`. F12 selected `score` in the imported file. Preview, draft handoff and [review](source-review.png) preserved both files on disk. Only confirmation updated the formatted file. The other file retained its UTF-8 signature and CRLF line endings.
2. **Open Godot project.** The existing local Godot 4.7.2 audiofix1 editor ran a disposable project. The first run printed `STATION_READY`. The [review](godot-review.png) showed a one-line change. **Save and run** printed [the new marker](godot-rerun.png). Undo restored the old text to a draft. Confirming again restored the three original files byte for byte and [the original output](godot-restored.png). Software graphics reported a VSync warning on the virtual display.
3. **Close and launch normally.** Both isolated sessions closed without creating a recent World. The normal user desktop entry then started the same installed executable and WebKit processes. The earlier 0.2.0 application, launcher, desktop entry and installation record were backed up. Workspaces, existing backups, the library list and configuration matched their pre-update hashes.

Direct FUSE mounting was unavailable in the restricted test session. The local launcher uses AppImage's extract-and-run mode there. A normal FUSE mount, a clean-machine installation, physical GPU performance, every earlier editor workflow and non-Linux packages remain outside this check. The optional toolchain stays external. The screenshots contain only synthetic examples. See the [verification record](verification.json) for exact counts and file identities.
