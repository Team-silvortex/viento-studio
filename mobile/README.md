# Android preview host

[Retained Chinese reference](README.zh-CN.md) · [Documentation policy](../docs/DOCUMENTATION.md)

Android reuses the editor and shared Rust/WASM core with application-private workspace storage. It supports workspace/document creation, source/section/field editing, save/reopen, Chinese/English/Japanese UI, recovery drafts and complete-project archive transfer. Actual device/installation scope is separate in [Status](../docs/STATUS.md).

World commands, scene workbenches, backend builds, project-type/template configuration and asset access/management/playback are not connected. Media bytes/references can migrate without making those interfaces available. No Node or local HTTP service runs on Android.

## Library startup

The library and editor share a [small error adapter](native-error.mjs). It preserves native conflict details, including read-only results. Opening a document loads the [document adapter](platform.mjs) with specific engine imports. The mobile package has no dependency on the Node service directory. When adding a local module, include it in [preparation](prepare.mjs) and repeat the [browser check](../docs/TESTING.md#check-the-mobile-library-in-a-browser) before testing on a device.

## Storage and recovery

Native Rust owns app_data_dir()/workspaces/; frontend requests use workspace UUID and logical paths, never arbitrary directories. New workspaces use v3 and the same independent starter packages as desktop. Archive transfer accepts registered v2/v3; upgrade v1 on desktop first. Duplicate workspace identity is not overwritten.

| Limit | Value |
| --- | --- |
| Compressed archive | 1 GiB |
| Expanded archive | 4 GiB |
| Archive entries | 50,000 |
| Total source / total metadata | 32 MiB each |
| Single source or metadata file | 1 MiB |
| Registered documents per workspace | 20,000 |

Transfer uses system pickers, private staging and validation before publication. Keep the app open during export; remove an incomplete external destination before retry. Cancel/failure never replaces an existing author project.

Save checks SHA-256 revisions and atomically replaces same-directory temporary files. New source/registration are exclusively published with a recoverable .viento/mobile-create intent; reopening completes the same creation without overwriting different outside bytes. Paths reject symlinks/traversal/nonportable names. Native checks repeat frontend revision conditions.

Recovery drafts are UUID-isolated WebView storage, updated on edit and page hide/exit. Source/section/field drafts serialize source plus original revision, so normal conflicts still apply after reopening. Corrupt/failed recovery records are not silently cleared and recovery copies are not backups.

Uninstall/clear-data removes private works and drafts. Same-signature upgrade data preservation has historical emulator evidence only; do not inherit it for a new build. Different signing keys cannot update in place: export before replacing an installation. See the [compatibility ADR](../docs/adr/0001-product-version-and-data-compatibility.md).

## Build

Prepare Node/Rust, a **complete JDK 17 with javac**, Android SDK Platform 36/build tools/NDK and aarch64-linux-android. Set JAVA_HOME/ANDROID_HOME/NDK_HOME locally; never commit absolute SDK paths or credentials.

```sh
rustup target add wasm32-unknown-unknown
npm ci
npm run mobile:prepare
npm run android:build -- --debug --ci
```

Minimum API is 26, target API 36, default ABI ARM64. Debug signing is not store-release signing. The versioned Android source project already exists: only run android:init when intentionally regenerating, then preserve/review Gradle startup, window insets and ArchiveTransferPlugin customizations.

tauri.android.conf.json selects mobile/dist and excludes desktop resources/Node/plugins. YAML dependencies are packaged offline, not loaded from a CDN. Gradle/JVM proxy configuration and SDK licenses are developer-local.

## Verification and cleanup

```sh
npm run check -- --app-only
TAURI_CONFIG='{"bundle":{"externalBin":[],"resources":null}}' cargo test --manifest-path src-tauri/Cargo.toml --lib
TAURI_CONFIG='{"bundle":{"externalBin":[],"resources":null}}' cargo build --manifest-path src-tauri/Cargo.toml --example mobile-storage
VIENTO_MOBILE_STORE_BIN=/absolute/path/to/mobile-storage node --test --test-reporter=tap scripts/tests/mobile-platform.test.mjs
```

The JSON-lines helper calls actual storage code but is not included in the APK. The mobile-browser test additionally needs VIENTO_MOBILE_TEST_ROOT and substitutes IPC, not Android hardware/WebView behavior. Follow [Testing](../docs/TESTING.md) for real import/edit/recovery/upgrade/export, keyboard/IME and device records.

npm run clean -- --dry-run lists generated frontend/Rust/Gradle outputs. Cleanup preserves Android source, deliverables and author data. Source packaging retains mobile/custom Android source while excluding local paths, caches, keys and private data.

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="android-预览宿主"></a>
<a id="从旧版本切换"></a>
<a id="架构与数据"></a>
<a id="构建"></a>
<a id="验证与清理"></a>
