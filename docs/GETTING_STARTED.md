# Get started

[Retained Chinese reference](GETTING_STARTED.zh-CN.md) · [Documentation policy](DOCUMENTATION.md)

Choose a host, then create or open a workspace. The application, workspaces, assets and generated builds are stored separately.

[Status](STATUS.md) · [Daily workflow](PROJECT_WORKFLOW.md) · [Documentation](README.md)

## Choose an entry point

| Need | Entry point |
| --- | --- |
| Use an existing desktop installation | Open the library from the application icon; its installed version determines its features |
| Use current source features or create/import workspaces | Start the desktop development host below |
| Edit a folder of existing source files on Linux | [Open source folder](SOURCE_WORKSPACE.md) in the Library or use `npm run source:open -- --folder /path/to/code` |
| Edit and run an existing Godot 4 game on Linux | [Open Godot project](GODOT_PROJECT_PREVIEW.md) and choose its `project.godot` |
| Edit an existing workspace in a browser | Start the local editing service below |
| Try Android | Follow the separate [Android host guide](../mobile/README.md) and its device limits |

For the current source version, local Linux installation and platform checks, see [Status](STATUS.md#versions-and-delivery). In [0.4.7](RELEASE_0.4.7.md), [compare an assembly before and after a saved edit](PROJECT_BUILD.md#compare-saved-scenes) to see which scenes use the changed inputs. In [0.4.6](RELEASE_0.4.6.md), [write one line](test-results/field-rule-handback/story.md) and let a rule suggest changes to the prose. Try the [live naming rule](TEMPLATE_RULES.md#try-the-included-rule) introduced in [0.4.5](RELEASE_0.4.5.md). [0.4.4](RELEASE_0.4.4.md) introduced the [AI assistant](LESE_HARNESS.md). [Linux game export](LINUX_PLAYER.md) arrived in [0.4.3](RELEASE_0.4.3.md). The two Linux Library entries for existing code first shipped in [0.4.2](RELEASE_0.4.2.md).

## Start the desktop host

Prepare tested Node.js 24, stable Rust and the [Tauri system prerequisites](https://v2.tauri.app/start/prerequisites/). From the repository root:

```sh
rustup target add wasm32-unknown-unknown
npm ci
npm run desktop:dev
```

Preparation downloads and verifies a pinned Node sidecar, prepares resources, and compiles the host. In the library, choose New, enter a name and location, and select a starter package. For an existing Viento project, choose **Open library** or import its archive.

Blank, game, literature, theatre, film and software-design packages are available. Blank is the default and starts without documents. Types and templates are copied into the workspace and become independently editable. These packages do not replace existing content or automatically create a runnable game. Packaging and cleanup are covered by the [desktop guide](../desktop/README.md). A packaged desktop application includes Node; its users do not need the development toolchain.

To try a first edit, import [Night Ferry](showcase/night-ferry.viento.zip?raw=true) into a new directory. Follow [the scene walkthrough](../README.md#move-the-ferry) to drag, undo and save a layout without installing Godot.

## Open an existing workspace in a browser

The source setup needs Rust and the WASM target to prepare the shared core. Running a prepared application does not need Rust.

```sh
rustup target add wasm32-unknown-unknown
npm ci
VIENTO_WORKSPACE_ROOT=/absolute/path/to/workspace npm start -- --no-open
```

Open the printed URL, normally `http://127.0.0.1:4173/web/?mode=edit`. Startup builds derived indexes. This command opens an existing workspace; it does not create a blank one. For read-only access, select the same root and run `npm run browse -- --no-open`.

Use `npm run workspace -- paths` to inspect local defaults. Environment selection is per command; preferences and external asset bindings are described in [Local storage](LOCAL_DATA_STORAGE.md).

## Create your first document

1. Enter Edit mode and open Project types and templates. Inspect an existing type or add your own; preview before applying.
2. Create a document, select its type/location, and enter its title and content. Source and field editors share a draft. Section editing becomes available after the first save.
3. On desktop/browser, use Insert media for images, video or audio. Save before exporting.
4. In World and objects, explicitly add references, ownership or registered asset bindings. A character's own background belongs in its document; long/shared background can be linked by ownership.
5. Export HTML/Markdown for readers, a selective resource package for reuse, or `.viento.zip` to continue editing elsewhere.

Mode changes and conflicts protect the draft. Exports read saved content. A successful source save followed by an index-refresh error is reported separately; retry the refresh instead of blindly saving again.

## Try 2D creation and execution

For a small authoring exercise, follow [Your first 2D collection scene](FIRST_2D_COLLECTION.md): create a moving player and collectible from the blank package, then verify real engine collection. This is a bounded pilot, not a complete-game or standalone-delivery acceptance.

Copy an entire example outside the repository before editing it. [Scene2D](../examples/scene2d/README.md) is a small introduction; [Crystal Courtyard](../examples/topdown-collect/README.md) is an editable game reference with collection, damage, menus, pause and restart.

```sh
npm run core:build
npm run project:build -- --command plan \
  --root examples/scene2d --scene documents/scenes/demo.json
```

Planning is read-only and does not require Godot. Actual build/run currently needs a local Linux host and a trusted Godot 4 editor executable outside the author project:

```sh
VIENTO_GODOT_BIN=/absolute/path/to/Godot \
VIENTO_WORKSPACE_ROOT=/absolute/path/to/example-copy \
npm start -- --no-open
```

Open Build and run. Scene preview displays saved layout without launching Godot; Build tasks provides plan, build, headless test and window preview. The window needs a graphical session. Generated projects still require their matching engine tool; artifacts and observations live in host cache outside author source. See [Build and run](PROJECT_BUILD.md) for diagnostics, cancellation and bounded-session limits.

Bevy is a separate trusted headless tool with narrower capabilities; see [Bevy](BEVY_BACKEND.md).

## Check a development change

```sh
npm run check -- --app-only
```

This checks application syntax, versions, contracts and temporary-fixture tests. Missing optional native tools produce explicit skips. Browser, engine, installed-app and device verification remain separate; see [Testing](TESTING.md).

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="快速开始"></a>
<a id="选择入口"></a>
<a id="从源码启动桌面版"></a>
<a id="从浏览器打开工程"></a>
<a id="完成第一份文档"></a>
<a id="体验二维场景构建"></a>
<a id="参与开发前的检查"></a>
