# <img src="desktop/icon.svg" alt="" width="38" height="38" align="top"> Viento Studio

**Tell every story well. Bring designs to life. Take software from idea to delivery.**

Viento Studio is an experimental multipurpose IDE. Today you can write a character once and give them a role in a game, a novel or a play. You can also turn a storyboard into a finished short film.

[Our goal](docs/ROADMAP.md#general-workload-direction) is a native, extensible IDE where you can delegate an entire project to an agent, from the first brief to testing and delivery, and step in at any point.

**[Run from source](#run-from-source)** · [Try Night Ferry](#move-the-ferry) · [Games](#build-a-2d-game) · [Film](#cut-a-short-film) · [Docs](docs/README.md) · [简体中文](docs/zh-CN/README.md)

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="docs/showcase/ferry-en.webp">
  <img src="docs/showcase/ferry-en-still.webp" alt="Night Ferry in the scene editor. Drag the boat toward the lighthouse, undo the move, then redo it. Only the boat’s X position changes.">
</picture>

[Replay 9 seconds](docs/showcase/ferry-en.webp) · [Still image](docs/showcase/ferry-en-still.webp) · **[Download the editable scene](docs/showcase/night-ferry.viento.zip?raw=true)** (54 KB)

## Move the ferry

*The last passenger is a bag of letters.* That's how the story starts in `documents/characters/ferry.md`. Try moving the boat without touching its story.

1. In the [desktop library](#run-from-source), choose **Import project archive**. Pick `night-ferry.viento.zip` from `docs/showcase/` and import it into a fresh folder.
2. Open **Build and run → Scene preview → Edit scene layout**. Select **Ferry** and drag it toward the lighthouse.
3. Press <kbd>Ctrl</kbd> + <kbd>Z</kbd> to undo, then <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Z</kbd> to redo. The move is still a draft.
4. Choose **Review layout changes → Save layout**. Reopen the scene to see the new position in `documents/scenes/harbor.json`.

The clip shows the local [0.4.0 editor](docs/RELEASE_0.4.0.md) with key prompts added. You can do this entire edit without a game engine.

<a id="what-works-today"></a>
<a id="当前状态"></a>

## Build a 2D game

A [player projection](docs/OBJECT_PROJECTIONS.md) gives a character game-specific values while their backstory stays in the original document. Place the player in a scene, bind controls and assemble the levels.

[Change the shared speed but keep one traveler slow](docs/OBJECT_PROJECTIONS.md#keep-one-instance-at-its-current-speed). Preview who will change, edit one exception and come back to your draft in the same window.

| [Crystal Courtyard](examples/topdown-collect/README.md) | [Sky Crossing](docs/SECOND_2D_GAME.md) |
| --- | --- |
| [![The player faces three gold crystals and a red hazard. The HUD shows zero points and three health.](docs/test-results/topdown-collect/native-final/keyboard/frames/visit-02-state-0003-frame-000001.png)](docs/test-results/topdown-collect/native-final/keyboard/frames/visit-02-state-0003-frame-000001.png) | [![A runner approaching platforms, spikes and a checkpoint](docs/test-results/full-blank-platformer/early.png)](docs/test-results/full-blank-platformer/early.png) |
| Copy the [example folder](examples/topdown-collect/) before editing. Collect three crystals to open the gate. | Import [Second Chance](docs/test-results/menu-recovery-order/Sky%20Crossing%20-%20Second%20Chance.viento.zip?raw=true) and try returning to a checkpoint with full health. |

Changed a scene? [Compare two saved build plans](docs/PROJECT_BUILD.md#compare-saved-scenes), open the affected scene and return to the assembly after saving. [See the edited retry screen](docs/test-results/assembly-review-inputs/edited-scene.png) in *Sky Crossing*.

[Start with a blank project](docs/FIRST_2D_GAME.md) or [add Save and Continue](docs/GAME_PROGRESS.md). You can hand off an editable **Godot 4** project or [export a standalone Linux x86_64 game](docs/LINUX_PLAYER.md). Both reference games [started without development tools](docs/test-results/linux-player/README.md). In the source editor you can [resume a playtest and send a save to another tester](docs/EDITOR_PROGRESS.md#move-a-playtest-save-between-editors) or [recover an interrupted save](docs/EDITOR_PROGRESS.md#recover-an-interrupted-playtest-save).

[Follow a desktop export](docs/test-results/prepared-editor/README.md) from the World search field to a downloaded ZIP. The test used an isolated Linux editor build. The last [installed Linux check](docs/test-results/release-0.4.2/README.md#installed-checks) used 0.4.2.

Working with code and configuration? Choose **Library → Open source folder** on Linux. [Search across files, review a batch and undo a save](docs/SOURCE_WORKSPACE.md) directly in an existing directory. [Follow declarations and check diagnostics](docs/LANGUAGE_SERVICES.md) with built-in and optional local tools.

Already have a Godot 4 game? Choose **Library → Open Godot project** on Linux. [Follow errors across files, search drafts, review selected fixes and run again](docs/GODOT_PROJECT_PREVIEW.md). Confirmed saves change the selected files. Runs use a temporary copy. Only run projects you trust.

## Cut a short film

What changed between *LAST TRAIN* and *NEXT STOP*? Import [Last Train](docs/test-results/film-delivery/Last%20Train.viento.zip?raw=true), open `documents/episodes/platform.json` and choose **Source → Episode brief**. There are seven saved cuts and two rendered movies. The sample uses simple graphics and a short tone.

| [Edit the timeline](docs/FILM_TIMELINE.md) | [Compare two movies](docs/FILM_SHORTS.md#compare-two-movies) |
| --- | --- |
| [![Last Train timeline with picture, title and subtitle layers](docs/test-results/film-layers/layers-en.png)](docs/test-results/film-layers/layers-en.png) | [![Synchronized review of two cuts with different titles](docs/test-results/film-delivery/master-en.png)](docs/test-results/film-delivery/master-en.png) |
| Choose **Edit timeline** to trim a shot, move a sound cue or animate a title. | Choose **Check episode → Review and delivery**. Set **Version A** to C007 and **Compare with B** to C006. |

Pause both movies at **0.960 s** to spot the new title. The first shot in C007 is also four frames shorter.

[Render locally on Linux](docs/FILM_TIMELINE.md#render-an-mp4-on-linux) with FFmpeg and the listed dependencies. To see what a recipient gets, [download the delivery ZIP](docs/test-results/film-delivery/EP01-C007-delivery.zip?raw=true) with the MP4, timeline, review records and checksums.

## Write one line of a scene

In [Harbor Light](docs/test-results/field-rule-handback/story.md), the last boat is leaving. Keep the outline, write a line of dialogue and let a local rule work it into the prose. [Pause and resume](docs/LESE_HARNESS.md#pause-edit-and-resume) lets you undo that suggestion without losing your own line. You can try both drafts with the local Lese worker, without a model account.

[Original chapter project](docs/test-results/field-rule-handback/Harbor-Light.viento.zip?raw=true) · [Revised project](docs/test-results/field-rule-handback/Harbor-Light-Revision.viento.zip?raw=true) · [See the change](docs/test-results/field-rule-handback/story.png)

<a id="从源码开始"></a>

## Run from source

Prepare **Node.js 24**, **stable Rust** and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/). A shallow clone skips the large early history of works and assets.

```sh
git clone --depth 1 https://github.com/Team-silvortex/viento-studio.git
cd viento-studio
rustup target add wasm32-unknown-unknown
npm ci
npm run desktop:dev
```

[Create your first project](docs/GETTING_STARTED.md) or import one of the examples above. The interface supports English, Simplified Chinese and Japanese.

[Browser editing](docs/GETTING_STARTED.md#open-an-existing-workspace-in-a-browser) · [Desktop](desktop/README.md) · [Android limits](mobile/README.md) · [Source and installation status](docs/STATUS.md)

<a id="工程与资料"></a>

## Data and development

- **Authoring.** [Edit source or fields](docs/FIELD_EDITING.md) and [link media](docs/MEDIA_RESOURCES.md). Each [workspace](docs/WORKSPACE_LAYOUT.md) owns its types, templates, documents and assets outside the app. [Epic of Viento Line](docs/examples/README.md) is a separate example world.
- **Sharing.** [Export a project or selected resources](docs/PROJECT_WORKFLOW.md#7-share-reuse-or-migrate). Choose `.viento.zip` for someone who will keep editing and `.viento-package.zip` for reuse in another project.
- **Assistant.** [Discuss an idea](docs/LESE_HARNESS.md#chat-with-the-built-in-assistant) or [fill a character, outline or shot template](docs/LESE_HARNESS.md#fill-a-template-with-lese). [Save a Lese rule on a type](docs/TEMPLATE_RULES.md), watch suggestions update as you edit and choose what to keep. Try [one naming rule across games and film](docs/TEMPLATE_RULES.md#suggest-a-working-title). Manual verification needs no online account. A host can [offer a choice of models](docs/LESE_HARNESS.md#choose-a-model).
- **Architecture.** The [Web/Tauri host](docs/ARCHITECTURE.md) offers [LeseLang control](docs/LESELANG_CONTROL.md#coverage-and-control-gaps) for selected tasks. Try a [field suggestion](docs/LESE_HARNESS.md#try-a-suggestion) with local replies or a host-supplied model driver. [Bevy](docs/BEVY_BACKEND.md) is headless. A native GUI and runtime with Nuislang, ns-nova and yalivia are [future work](docs/ROADMAP.md).

<a id="参与开发"></a>

For a local edit, [find the owning module](docs/ARCHITECTURE.md#reading-and-extension-map) and [choose related tests](docs/TESTING.md#choose-related-tests). Run `npm run check -- --app-only` for the [application checks](docs/TESTING.md) with temporary projects. [Track conditional cases](docs/TESTING.md#track-skipped-application-cases) when an engine or another local tool is required.

[Contributing](.github/CONTRIBUTING.md) · [0.5.0 goals](docs/MILESTONE_0.5.0.md) · [Issues](https://github.com/Team-silvortex/viento-studio/issues) · [Security](.github/SECURITY.md) · [GPLv3](LICENSE)

[0.4.8 release notes](docs/RELEASE_0.4.8.md) · [Source checks](docs/test-results/release-0.4.8/README.md) · [History](docs/history/README.md) · [Documentation policy](docs/DOCUMENTATION.md) · [Archived Chinese README](README.zh-CN.md)
