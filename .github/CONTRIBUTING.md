# Contributing to Viento Studio

[Retained Chinese reference](CONTRIBUTING.zh-CN.md) · [Documentation policy](../docs/DOCUMENTATION.md)

Reports and discussion in English or Chinese are welcome. Maintained project documentation is **English-first**; see the [documentation policy](../docs/DOCUMENTATION.md). Begin with [Status](../docs/STATUS.md), [Architecture](../docs/ARCHITECTURE.md) and [Roadmap](../docs/ROADMAP.md).

## Development setup

Use the tested Node.js 24 line, stable Rust and the WASM target. Application checks do not require Tauri/GTK or a personal project:

```sh
rustup target add wasm32-unknown-unknown
npm ci
npm run check -- --app-only
```

For the desktop host, install the [Tauri system prerequisites](https://v2.tauri.app/start/prerequisites/) and run `npm run desktop:dev`. Use disposable workspaces for editing/media/archive checks. A shallow clone is suitable for current development; the repository retains early work and asset history.

## Changes and verification

- Supply a small synthetic reproduction. Preserve stable IDs, source bytes, relations and assets; migration/archive changes require interruption and recovery checks.
- Keep GUI, CLI and Lese on the same domain contracts. Mainline domain changes must update typed operations, permissions, input/results, revisions, diagnostics and real Rust-VM acceptance. UI-only changes explain why operations stay unchanged.
- Follow preview/review/explicit-apply, locking and revision rules. Preserve single dispatch and unknown outcomes; do not invent automatic retries for writes.
- Update Chinese, English and Japanese UI dictionaries for interface text. Documentation language does not translate user content.
- Add meaningful regressions for behavior changes and run checks appropriate to their scope. Report missing native-tool skips separately. See [Testing](../docs/TESTING.md).
- Desktop host changes additionally need preparation/native checks; Android requires its own JDK/SDK/NDK/targets and actual device/emulator evidence. Do not overwrite customized Android plugins with a fresh scaffold.
- Do not commit personal works, local selections, dependencies or rebuildable artifacts. Preserve historical records; new tests use isolated directories.

A PR should explain the concrete problem, resulting behavior, validation and unverified environments. Update the owning task guide and affected atlas relationships. Routine fixes do not need a version bump; releases coordinate versions separately.

## Documentation maintenance

Canonical guides use stable English paths and titles. Preserve old heading anchors or validate all incoming links. Retain original-language references and immutable historical evidence rather than rewriting past results. Current capabilities belong in Status, operations/contracts in subject guides, implementation boundaries in Architecture, sequence in Roadmap, release exits in the milestone, and executed results in a new evidence directory.

For the atlas, review affected coordinates, dependencies, score reasons and evidence before regenerating:

```sh
node scripts/function-atlas.mjs --write --refresh-sources
node scripts/function-atlas.mjs --check
```

Documentation-only changes preserve feature identities, relationships, scores and historic evidence objects; source fingerprints and generated views may refresh after review. Validate local links/anchors, examples/commands and retained/protected byte hashes. Do not rerun a complete native build solely for prose. New code still receives its required checks.

## Releases

Product versions are three numeric components without leading zeros; ordinary releases increment patch without single-digit carry rules. Old `b.X.Y` versions are historical compatibility only. `node desktop/version.mjs --next` previews the next version without writing it.

Synchronize `VERSION`, npm manifests/lock, Tauri/Cargo manifests and locks, web/library displays, Android installation number and macOS build number. Epoch mappings and downgrade limits are in [ADR 0001](../docs/adr/0001-product-version-and-data-compatibility.md). Write a scoped release record before committing a release.

Main/PR CI runs application checks. The manual **Build desktop installers** workflow uploads artifacts; it does not automatically create a GitHub Release. Source archives, debug APKs and installers each need their own validation/signing statements.

## Reports and licensing

Use [Issues](https://github.com/Team-silvortex/viento-studio/issues) for ordinary bugs with version, OS, reproduction and expected/actual results. Remove personal data and credentials from examples. Use [private reporting](SECURITY.md) for vulnerabilities. Preserve third-party origins/licenses; the program license is [LICENSE](../LICENSE).

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="参与-viento-studio-开发"></a>
<a id="开始开发"></a>
<a id="修改与验证"></a>
<a id="android-与文档维护"></a>
<a id="发布约定"></a>
<a id="报告问题"></a>
