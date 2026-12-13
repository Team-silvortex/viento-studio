# Viento Studio

[Retained Chinese reference](README.zh-CN.md) · [Documentation policy](docs/DOCUMENTATION.md)

Viento is an experimental, design-first IDE evolving toward general workloads, with original worlds, stories, and games as its first application area. Its creation pipeline is **definitions → projections → scenes → assembly and build → project delivery**. Each workspace owns its document types, templates, source, metadata, and assets. Built-in editors share semantic contracts with the command-line and Studio control interfaces.

The native direction is **Nuislang, ns-nova, and yalivia runtime**. The current Web/Tauri host uses Godot 4 to validate playable 2D workflows and Bevy headless channels to test backend boundaries. Native execution and the native GUI remain future work.

[Get started](docs/GETTING_STARTED.md) · [Documentation](docs/README.md) · [Current status](docs/STATUS.md) · [Workflow](docs/PROJECT_WORKFLOW.md) · [Roadmap](docs/ROADMAP.md)

## What works today

**[Viento Studio 0.4.0](docs/RELEASE_0.4.0.md)** takes a short film from an editable cut through sound, animated layers, rendering, review and delivery. Try [Last Train with seven saved cuts](docs/test-results/film-delivery/Last%20Train.viento.zip), or follow the [2D platformer walkthrough](docs/SECOND_2D_GAME.md). See the [source checks](docs/test-results/release-0.4.0/README.md) and [installation status](docs/STATUS.md).

For a complete example, start with the [first game from Blank](docs/FIRST_2D_GAME.md) or try [opt-in player saves](docs/GAME_PROGRESS.md) in a hosted Godot project.

| Area | Available workflow |
| --- | --- |
| Definitions and documents | Project-owned types and templates; Markdown, text, JSON and YAML source/field editing; object ownership and relations; image/video/audio references; Chinese, English and Japanese UI |
| Projections | Separate RPG, visual-novel, literary and theatrical projections of one OC, preserving identity and property provenance |
| 2D authoring | Instances, groups, layout drafts, composition recipes, behavior bindings, audio, animation, physics, runtime camera and HUD |
| Project execution | Godot scene assembly, input mapping, shared session state, events, navigation, retry, restart, pause/resume and keyboard/mouse menus |
| Film production | [Plan an episode](docs/FILM_SHORTS.md), [edit picture and sound](docs/FILM_TIMELINE.md), [render an MP4 on Linux](docs/FILM_TIMELINE.md#render-an-mp4-on-linux), [compare versions](docs/FILM_SHORTS.md#compare-two-movies) and [package a master](docs/FILM_SHORTS.md#deliver-a-saved-master). |
| Reference game | [Crystal Courtyard](examples/topdown-collect/README.md) includes collection, gates, damage, win and loss conditions, menus, retry and an optional [Save and Continue workflow](docs/GAME_PROGRESS.md#continue-crystal-courtyard). |
| Studio control | [LeseLang](docs/LESELANG_CONTROL.md) offers 32 default World operations plus separate scopes for [two object action reads](docs/OBJECT_ACTIONS.md#read-through-lese), [eight task reads](docs/LESELANG_CONTROL.md#host-task-read-scope), [four player progress reads](docs/GAME_PROGRESS.md#lese-read-scope) and [four menu operations](docs/LESELANG_CONTROL.md#menu-edit-scope). Studio also offers [32 film operations](docs/LESELANG_CONTROL.md#film-episode-scope) and a [22-entry motion, rendering and review catalog](docs/LESELANG_CONTROL.md#film-motion-scope) with eight shared reads. Writes require a reviewed proposal and explicit application. |
| Delivery | Author archives, selective resource packages, individual original media and inventoried backend source-project archives |
| Other experiments | Independent Scene3D authoring and Godot export, Bevy data/Rust headless channels |

Godot output still requires the corresponding engine tools. Bevy does not inherit Godot's graphics, audio, animation or physics support. Source 0.3.9 adds [explicit interrupted-save recovery](docs/GAME_PROGRESS.md#recover-an-interrupted-save) for the hosted Linux workflow. Embedded game viewports, external IDE/LSP integration, sustained play and standalone game distribution remain incomplete. See [the 0.5.0 acceptance gates](docs/MILESTONE_0.5.0.md).

## Run from source

Use the tested Node.js 24 line, stable Rust, and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).

```sh
git clone --depth 1 https://github.com/Team-silvortex/viento-studio.git
cd viento-studio
rustup target add wasm32-unknown-unknown
npm ci
npm run desktop:dev
```

Create a workspace, open an existing folder, or import a `.viento.zip` archive from the library. For browser editing, the first document, and disposable examples, follow [Get started](docs/GETTING_STARTED.md). See [desktop](desktop/README.md) and [Android](mobile/README.md) for host-specific preparation and limits.

```sh
npm run check -- --app-only
```

The application check uses temporary fixtures. Select additional native, browser and device checks according to the change; see [Testing](docs/TESTING.md). Lese is an optional local control tool with its own preparation instructions, not a bundled AI assistant or an enabled WASM runtime.

## Data and development

Workspaces and assets live outside the application installation. Manifest, documents, templates, metadata, local bindings, recoverable transactions and rebuildable caches have distinct ownership and migration rules; see [Workspace layout](docs/WORKSPACE_LAYOUT.md).

**Epic of Viento Line** is an independent [official content example](docs/examples/README.md). Repository examples are synthetic workflow fixtures; creating a blank or game-template workspace does not install a runnable game automatically.

For smaller local checkouts, see [development storage and source delivery](docs/DEVELOPMENT_STORAGE.md).

Read [Contributing](.github/CONTRIBUTING.md), [Architecture](docs/ARCHITECTURE.md), and [Documentation policy](docs/DOCUMENTATION.md). English is the primary language of maintained documentation; retained Chinese references and historical evidence preserve their original language. UI localization and author content are independent of documentation language.

Use [Issues](https://github.com/Team-silvortex/viento-studio/issues) for bugs and requests, and [private security reporting](.github/SECURITY.md) for vulnerabilities. The program license is [LICENSE](LICENSE). Full Git history retains early application code, works and assets; a shallow clone saves download and disk space. Release and validation records remain in the [history index](docs/history/README.md).

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="当前状态"></a>
<a id="从源码开始"></a>
<a id="工程与资料"></a>
<a id="参与开发"></a>
