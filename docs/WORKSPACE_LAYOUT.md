# Workspace layout and data ownership

[Retained Chinese reference](WORKSPACE_LAYOUT.zh-CN.md) · [Documentation policy](DOCUMENTATION.md)

New projects use **workspace v3**. Existing v1/v2 projects and archives retain their paths and formats; a product upgrade does not silently move author data. Product versions and persistent formats are independent.

## Program, workspace and cache

| Location | Responsibility |
| --- | --- |
| `engine/`, `crates/viento-studio-core/`, `schemas/` | Semantic code, shared Rust/WASM core and formats |
| `web/`, `scripts/` | Editors, local service, file adapters and backend generation |
| `desktop/`, `src-tauri/`, `mobile/` | Host code, resource preparation and packaging |
| `crates/viento-bevy-runtime/` | Separately prepared trusted headless runtime source |
| `examples/` | Synthetic author fixtures; copy before editing |
| `docs/`, `docs/test-results/` | Maintained guides and preserved historical evidence, never ordinary cache |
| Independent workspace | Author manifest, source, templates, registrations, assets and distinct local/recovery state |
| OS config/data/cache directories | Preferences, recent/default projects, backups and rebuildable build/run output |

Application resources contain code, starter packages, format definitions, UI resources and runtime dependencies. Starter definitions/templates are copied on project creation; the project then owns them independently. Personal works and original media are outside the installation and source repository.

`VIENTO_WORKSPACE_ROOT` selects an author root; `VIENTO_APP_ROOT` selects application code. Defaults are described in [Local storage](LOCAL_DATA_STORAGE.md).

## Standard v3 directory

```text
workspace/
  workspace.json
  documents/
  templates/
  metadata/
    documents/<UUID>.json
    assets/<UUID>.json
  assets/
    media/images/
    media/videos/
    media/audio/
  .viento/
    workspace.json          legacy-program refusal marker
    local.json              local asset binding
    session.lock
    registry.lock
    migrations/
    legacy/
    world-transactions/
    package-import/
    cache/
      docs-standard/.entries/
      indexes/
```

Legacy v1/v2 source/template roots remain `design-data/` and `data-template/`. v3 fixes `documents`, `templates`, `metadata`, with one logical asset store `main`, normally `assets`. Unsupported root declarations fail rather than being ignored. Documents can use subdirectories named assets/templates/metadata/tmp; hidden directories and node_modules still follow creation exclusions.

v1's manifest is `.viento/workspace.json`. Registration upgrade to v2 publishes the root manifest, retains exact old bytes under `.viento/legacy/`, and writes a refusal marker at the old path so older programs cannot create incomplete backups. The marker is portable and must be retained. A missing public manifest must not turn a refusal marker into workspace identity.

## Authoritative and derived data

| Data | Authority and migration |
| --- | --- |
| Workspace identity/roots/types | Root manifest; included in complete archives |
| Titles/properties/rules/background/chapters | Original document bytes, not duplicate editable metadata |
| Templates | Project-owned template files, included |
| Document identity/type/path/relations/bindings | Document registration, included |
| Asset identity/classification/location/fingerprint | Asset registration, retained even when a file is offline |
| Original assets | Default or external store; complete archives include even unregistered store files |
| Standardized documents/indexes | Rebuildable `.viento/cache/`, excluded |
| Local absolute bindings/session locks | Local state, excluded |
| Active import/World recovery | Must recover/check first; active transactions block ordinary reads or archives |
| Generated backend projects/runtime copies | Host cache outside author root, separately delivered |

Only `.viento/cache/` is cache. Local bindings, compatibility markers, recovery intents and migration logs have different duties. Notes inside an asset store may be author material, not disposable cache. Git history, test evidence, workspaces and backups are not cleanup targets.

Standardized entries use SHA-256 of the **complete logical source path** at `docs-standard/.entries/<hash>.json`. Extension and Unicode bytes participate, allowing same stems in different formats and legal long names. This is a cache address, not document identity. Legacy mirrored caches remain readable and are rebuilt by recorded source path. Save uses independent short temporary names to support long legal filenames.

## Registrations and identity

Asset/document UUIDs match registration filenames. Asset records include name, kind, tags, `location.store/path`, content size/SHA-256 and legacyPaths. UUID identifies an asset; hash identifies file content. Renaming/moving/replacing preserves identity, but replacement requires an explicit fingerprint update. Rebuild does not silently bless changed bytes. `content:null` means unverified content.

Document records contain sourcePath, documentType, parserProfile, relations and assetBindings. A registered type remains stable when a save location changes. Rebuild may register externally added source using project directory rules; deletion/movement does not silently delete old registration. Update the source path explicitly to retain identity. Legacy attachment import is marked `origin:legacy-index`, not interpreted as human confirmation; similar names never expand associations automatically.

Old asset paths remain owned through legacyPaths. Batch registration checks alias collisions before writing; another asset cannot take an old alias until references/aliases are explicitly updated.

## References and external asset stores

Use `asset:<UUID>` in source and `assetId` in attachment bindings. Resolution is registration → logical main/path → default or bound asset directory. `/asset-files/<UUID>` serves resolved files; compatible old `/assets/...` references remain readable. Original images/video/fonts do not enter the application installation.

New imports use `media/images`, `media/videos` or `media/audio` with UUID filenames. Metadata preserves original names. Logical paths retain actual filenames; URL encoding of spaces, `#` or `%` must not change filename identity. Media supports range reads.

Close the workspace's editors before rebinding:

```sh
npm run workspace -- bind-assets --root /absolute/workspace --directory /absolute/assets
VIENTO_WORKSPACE_ROOT=/absolute/workspace npm run rebuild
npm run workspace -- verify --root /absolute/workspace
```

Binding updates only the main location in `.viento/local.json`, preserves other fields and shares the registry lock. Busy writes fail without replacing the old binding. The config/parent cannot be symlinks; a chosen directory alias resolves to its real directory. Offline bindings are preserved, never silently replaced with a same-named local folder. Binding does not move files, allocate new IDs or rewrite source. Complete archives collect external files into portable `assets/`; restore does not carry the original machine's absolute path.

## Safe cleanup

`npm run clean -- --dry-run --scope rust --json` previews only the four default Cargo target directories, with file-size estimates. Apply with `npm run clean -- --scope rust` to retain prepared WASM, sidecars and resources. Stop builds and tests before applying any cleanup.

After producing desktop or mobile packages, run `npm run clean -- --dry-run --scope packaging --json` to check what can be removed. Apply with `npm run clean -- --scope packaging`. This removes the extracted Node sidecar, staged resources and declared platform outputs. It keeps the shared WASM and its build receipt, compiler caches and verified downloads. The broader `prepared` scope also removes the WASM pair. The `downloads` scope clears the desktop download cache. Omitting `--scope` selects all declared outputs.

Cleanup and source packaging share one fixed [build-output declaration](../scripts/lib/build-output-layout.json). The Node adapter validates selected and recent workspace roots, their external asset bindings and linked parents before deleting anything. Distribution-only exclusions such as local Android settings/signing references do not become cleanup targets. Dependencies, custom external targets, author roots, recovery, backups, Git history, historical evidence and `dist/` are preserved. Generated resources may be needed for packaging, and `dist/current/` may be the only retained deliverable. See [developer cleanup](../desktop/README.md#source-delivery-and-cleanup).

See [Export](EXPORT.md), [Templates](PROJECT_TEMPLATES.md), [Schemas](../schemas/README.md) and the retained reference for detailed compatibility/verification procedures.

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="作品库布局与数据契约"></a>
<a id="程序与作品"></a>
<a id="源码仓库与运行数据"></a>
<a id="目录标准"></a>
<a id="原始数据与派生产物"></a>
<a id="清单与身份"></a>
<a id="引用与素材目录"></a>
<a id="索引与验证"></a>
<a id="提交恢复与本机状态"></a>
<a id="完整迁移"></a>
