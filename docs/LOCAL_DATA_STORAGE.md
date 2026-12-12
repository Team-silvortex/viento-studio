# Local storage

[Retained Chinese reference](LOCAL_DATA_STORAGE.zh-CN.md) · [Documentation policy](DOCUMENTATION.md)

Workspaces, backups and preferences live outside the program. This page describes desktop/browser defaults; Android uses application-private storage.

## Desktop paths

Linux respects absolute `XDG_CONFIG_HOME` and `XDG_DATA_HOME` values:

```text
~/.config/io.viento.studio/
  viento.config.json     development workspace selection
  preferences.json       desktop UI language
~/.local/share/io.viento.studio/
  library.json           recent workspaces
  workspaces/            default author workspace locations
  backups/               default migration archive location
  game-progress/         persistent player slots for explicitly enabled hosted runs
~/.cache/io.viento.studio/
  builds/                generated builds and recorded sessions
  toolchains/            locally prepared engine and language tools
```

macOS uses `~/Library/Application Support/io.viento.studio/`; Windows uses `%APPDATA%/io.viento.studio/`. These match the Tauri config/data directories. Workspaces and backups may be on other disks; external assets are resolved through a workspace-local binding.

`npm run workspace -- paths` prints the actual paths. A new installation contains no previous personal work or selection: create a workspace, open a folder or import a complete archive.

## Select a workspace for development

```json
{ "version": 1, "workspace": "/absolute/path/to/workspace" }
```

Store this in the local `viento.config.json`, or select one command explicitly:

```sh
VIENTO_WORKSPACE_ROOT=/absolute/path/to/workspace npm start -- --no-open
```

Selection order is explicit environment, workspace in the current directory, an explicit legacy source-package selection, local configuration, then a recent available workspace. Without selection, the default path is the data directory's `workspaces/default`; this does not create a workspace. Invalid explicit selections fail rather than silently opening another project. Runtime data never falls back into the program directory.

`rebuild` and the full `check` use the selected workspace. Application-only work uses `npm run check -- --app-only` without a personal project.

## Migration and cleanup

A complete `.viento.zip` includes manifest, source, templates, metadata and all assets, including external assets. It excludes caches, absolute local bindings and UI preferences. Save drafts first; see [Export](EXPORT.md).

Close editors before moving a workspace folder, then reopen it from the library. Rebind external assets or migrate them through a complete archive. Only `.viento/cache/` is rebuildable cache: compatibility markers, local bindings, migration and transaction recovery records have separate duties.

`WebKitCache/` contains rebuildable responses; do not also delete `workspaces/`, `backups/`, `localstorage/` or other browser storage. `npm run clean -- --dry-run` lists the declared project build outputs it can remove. It does not remove author data, external assets, Git history, `dist/` or arbitrary external target directories.

Treat [player progress](GAME_PROGRESS.md) separately from author archives. Moving a workspace does not transport player slots. Cache entries can also carry expensive offline toolchains or session records. [Repository storage](DEVELOPMENT_STORAGE.md) explains how to reduce local source and build space without touching those directories.

## Android

Private workspaces live under `app_data_dir()/workspaces/`. The frontend uses workspace UUIDs/logical paths; the host stages/validates imports before publication and never overwrites the same workspace. Arbitrary desktop-style long-term folder binding is not available.

Recovery drafts and language preferences remain local WebView data and do not enter archives. Upgrade installation has separate data-preservation evidence; uninstall/clear-data removes private workspaces and recovery drafts. Use the library's system picker to export a complete archive before migration. See [Mobile](../mobile/README.md) for actual size/device limits.

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="本机数据目录"></a>
<a id="桌面路径"></a>
<a id="开发命令选择作品"></a>
<a id="备份迁移与清理"></a>
