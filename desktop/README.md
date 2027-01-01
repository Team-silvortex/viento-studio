# Desktop host

[Retained Chinese reference](README.zh-CN.md) · [Documentation policy](../docs/DOCUMENTATION.md)

The [0.4.8 source release](../docs/RELEASE_0.4.8.md) lets you [keep a shared draft open while you edit one instance](../docs/OBJECT_PROJECTIONS.md#keep-one-instance-at-its-current-speed). Save or undo the scene change, then return to the draft and review who will be affected.

The [0.4.7 source release](../docs/RELEASE_0.4.7.md) lets you [compare saved scenes](../docs/PROJECT_BUILD.md#compare-saved-scenes) and recheck the original assembly after a source edit. [0.4.6](../docs/RELEASE_0.4.6.md) added the ability to [keep selected fields](../docs/LESE_HARNESS.md#pause-edit-and-resume) and [compare source drafts with disk](../docs/SOURCE_WORKSPACE.md#conflicts-and-recovery). [0.4.5](../docs/RELEASE_0.4.5.md) added [live field previews and reusable rules](../docs/TEMPLATE_RULES.md). [0.4.4](../docs/RELEASE_0.4.4.md) introduced a [built-in assistant](../docs/LESE_HARNESS.md) for discussion, field suggestions and template drafts. [0.4.3](../docs/RELEASE_0.4.3.md) added Linux game export. The [0.4.2 release](../docs/RELEASE_0.4.2.md) introduced source folders and existing Godot projects on Linux. See [Status](../docs/STATUS.md#versions-and-delivery) for the current installation, [source checks](../docs/test-results/release-0.4.7/README.md) for this release and [Get started](../docs/GETTING_STARTED.md) for development.

## Host and data

Tauri 2 owns windows, system pickers, library operations and process lifecycle. A pinned bundled Node sidecar runs the document/index/edit service; packaged users need no Node/Python/Rust development installation. Application identity remains io.viento.studio.

Create a blank/game/literature/theatre/film/software project, open an existing folder or import a complete archive. New projects use v3 and empty document roots with copied independent types/templates; v1/v2 remain in place. Default workspaces/backups/recent records live under OS application data. Personal source/assets never enter the installer.

Complete .viento.zip archives preserve manifest/source/templates/metadata/all assets, including external stores. Restore validates to a new folder without replacing an existing workspace. Offline/missing/mismatched registered data fails while retaining an old backup. .viento/cache is rebuildable; local bindings/recovery/compatibility markers are distinct. See [Layout](../docs/WORKSPACE_LAYOUT.md).

The Linux Library also opens [source folders](../docs/SOURCE_WORKSPACE.md) and [existing Godot projects](../docs/GODOT_PROJECT_PREVIEW.md). The desktop host passes the chosen target to the corresponding local session. These sessions stay outside the Viento recent list and workspace backup bridge.

One desktop session opens one editor at a time. Returning to the Library retains drafts. Close the current editor before opening, creating or importing another project. The host checks before picker display and before writes, avoiding creation followed by a rejected switch.

## Develop and package

Use Node.js 24, stable Rust (host minimum 1.88), wasm32-unknown-unknown and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).

```sh
rustup target add wasm32-unknown-unknown
npm ci
npm run desktop:dev
npm run desktop:build
```

Preparation pins runtime/license digests in desktop/node-runtime.json, caches verified downloads under desktop/.cache, and copies only code, generic starter packages/formats/UI and runtime dependencies into generated resources. The bundled Node pin is independent of the development Node revision. The Linux glib security-patch vendor tree must remain intact; ZIP security/source-install scope is documented in the original reports.

CARGO_BUILD_JOBS=1 reduces concurrency on small machines. Default bundles are under src-tauri/target/release/bundle, or CARGO_TARGET_DIR/release/bundle. The wrapper renames finished artifacts to VERSION. Build on each target OS; Linux supports deb/appimage, Windows nsis, macOS dmg. The manual CI installer workflow uploads artifacts without automatically releasing them. Signing/notarization credentials stay outside the repository.

Linux packaging recreates the generated AppDir to avoid stale symlink failures, without clearing Rust cache or author data. An explicitly verified AppImage runtime can be passed with LDAI_RUNTIME_FILE. The bundled Node 24 platform baseline requires Windows 10+ and macOS 13.5+; Linux library requirements depend on the build environment (CI uses Ubuntu 22.04).

## Desktop runtime inputs

[Runtime inputs](runtime-files.mjs) describe the editor files that preparation copies. Rust starts the document editor, source folder and Godot preview services. Rebuild helpers and the author-facing command line tools have explicit entries. Feature modules live under the existing adapter, backend, library, operation, standardization and vendor directories. A new top-level maintenance script stays in the source tree unless added to the runtime list. Dependencies are copied separately from the production lock entries.

When adding a desktop entry, include its path and any worker or subprocess loaded by filename. Run `node --test scripts/tests/desktop-runtime-files.test.mjs`. The test checks the Rust entries, public commands, literal imports and an actual copy into an empty directory. It cannot infer computed filenames. Verify the [staged editor](../docs/TESTING.md#linux-native-windows) and the affected workflow as well. The [source distribution](#source-delivery-and-cleanup) still carries development and testing tools.

### Stage a Linux editor without installing it

On Linux x64, start in a disposable checkout with the normal build prerequisites. Keep the same target directory throughout. For a custom target layout, set `release` to the directory containing the built executable and sidecar.

```sh
set -eu
npm run desktop:build -- --no-bundle
release="${CARGO_TARGET_DIR:-src-tauri/target}/release"
work=$(mktemp -d)
"$release/viento-node" desktop/stage-linux.mjs "$work/editor"
prefix="$work/editor/usr"
sidecar="$prefix/bin/viento-node"
export VIENTO_TEST_DESKTOP_RUNTIME="$prefix/lib/Viento Studio/runtime"
```

[Staging](stage-linux.mjs) requires a new absolute output directory under an existing parent. It refuses an existing destination. Incremental Cargo output can retain files that preparation stopped copying. The script compares the prepared tree with the declared inputs and stages only those manifest entries from the build. It checks source bytes, the generated package, pinned Node version and license, the sidecar, core receipt and executable copy. The Cargo cache stays intact.

Keep the printed receipt with the [desktop run](../docs/TESTING.md#staged-linux-build-and-run) or [source editor checks](../docs/TESTING.md#compare-source-editors-with-a-staged-build). Rebuild after changing a runtime input. A matching resource tree checks the staged files. Installer layout and an installed application's behavior need separate checks.

## Source delivery and cleanup

Installers, application source archives, author archives and generated game projects are separate outputs. Local dist/current may contain retained deliverables, not disposable cache or a public download URL.

```sh
python3 desktop/package-source.py
npm run clean -- --dry-run --scope rust --json
```

Source packaging includes current uncommitted source, tests/docs/config/locks, vendor security sources, versioned Android customization and declared synthetic examples; it excludes .git, personal works, dependencies, local devices/keys and generated targets. It rereads/validates content before replacing a previous archive. Do not infer success from an archive that has not been generated/checked.

A [managed evidence checkout](../docs/DEVELOPMENT_STORAGE.md) leaves optional historical attachments in local Git. Default source packaging reads those bytes from Git automatically. Use `python3 desktop/package-source.py --lean` for the smaller development archive with a separate filename and a recovery index. For offline handoff use the default full package.

The fixed [build-output declaration](../scripts/lib/build-output-layout.json) is shared by cleanup and source packaging. Policy selects a named group; the Node adapter owns filesystem inspection and deletion, and `clean.mjs` remains the command/export facade. Archive-only exclusions for local Android settings/signing references stay separate and are never added to deletion authority.

| Scope | Owned outputs | Recreate with |
| --- | --- | --- |
| `rust` | Default Cargo targets for Studio core, trusted Bevy runtime, Bevy author template and Tauri | The corresponding core/desktop/backend build or test |
| `packaging` | The `prepared` subset for desktop, mobile and Android, including the extracted Node sidecar. Keeps the shared WASM, its build receipt and cached downloads. | Desktop/mobile preparation or platform build |
| `prepared` | Generated WASM/receipt, Node sidecar, desktop/mobile resources and declared Android generated files | Core/desktop/mobile preparation or platform build |
| `downloads` | `desktop/.cache`, including verified runtime downloads and other preparation cache | Desktop preparation may need network access for missing downloads |
| `all` (default) | All outputs in `rust`, `prepared` and `downloads` | Relevant preparation/build steps |

After packaging, preview the staged files and apply the same scope when no build or test is running.

```sh
npm run clean -- --dry-run --scope packaging --json
npm run clean -- --scope packaging
```

`--json` reports a structured plan/result and file-size estimates; it does not make the operation read-only, so include `--dry-run` for inspection. Byte estimates do not establish reclaimed filesystem space or shared-link savings. Stop test/build processes first. The complete plan is validated before removal; linked parents, invalid local declarations and overlaps with selected/recent works or their external assets fail without deleting earlier targets.

Cleanup preserves source, versioned Android customization, `dist/`, historical evidence, author/recovery data, settings, `node_modules` and Git history. Custom `CARGO_TARGET_DIR`, temporary external builds and global SDK/Gradle/Cargo caches remain outside its scope. For space-limited local Rust work, opt into `CARGO_INCREMENTAL=0 CARGO_PROFILE_DEV_DEBUG=0` for a build; this trades incremental rebuilds and debug symbols for lower output size without changing the project's normal development profile.

## Archive CLI

```sh
npm run desktop:prepare
cargo run --manifest-path src-tauri/Cargo.toml --release --example workspace-archive -- create /existing/parent MyProject
cargo run --manifest-path src-tauri/Cargo.toml --release --example workspace-archive -- export /workspace /output/project.viento.zip
cargo run --manifest-path src-tauri/Cargo.toml --release --example workspace-archive -- verify /output/project.viento.zip
cargo run --manifest-path src-tauri/Cargo.toml --release --example workspace-archive -- import /output/project.viento.zip /existing/parent
```

Verify restores/checks a temporary copy and removes it; reserve expanded space. Import retains the new workspace. Export atomically replaces the selected old backup only after complete snapshot/registration/content checks. Case/Unicode/file-directory collisions and changed manifests/asset roots fail without losing the previous output. Native helper variables enable application round trips as described in [Testing](../docs/TESTING.md).

## Native interaction and shutdown

Close reads request-ID-scoped dirty/busy state while pausing page input. Drafts require native confirmation; cancel resumes editing. If state reading exceeds five seconds or is incomplete, a cancelable recovery confirmation is offered. Waiting for the user's decision does not time out, and other file operations cannot start during close confirmation.

Confirmed close requests Node shutdown, cancels/index/build children, waits for engine exit and temporary-copy cleanup, then releases the workspace session lock. A five-second unresponsive-service fallback can force exit. Normal close evidence is not SIGKILL/power-loss recovery evidence.

The editing service binds loopback on a random port, uses a per-launch session and HttpOnly cookie and validates origins. The editor WebView has no native filesystem/shell privilege; native library management commands accept only the built-in library window.

Run npm run desktop:prepare and npm run desktop:test for relevant host changes. Real Linux WebDriver/native-library flows, media, pickers, languages, export and optional animation/2D scenarios are in [Testing](../docs/TESTING.md) and the retained reference. New source does not certify old installers or other platforms.

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="viento-studio-桌面版"></a>
<a id="作品与数据"></a>
<a id="开发和打包"></a>
<a id="交付与清理"></a>
<a id="验证"></a>
<a id="实现边界"></a>
