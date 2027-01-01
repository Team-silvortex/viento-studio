# Documentation

[Studio homepage](../README.md) · [简体中文主页](zh-CN/README.md) · [Retained Chinese reference](README.zh-CN.md) · [Documentation policy](DOCUMENTATION.md)

Start with the task you want to complete. A **workspace** is an independent author project; older UI labels may call it a work or library. The mainline is **definitions → projections → scenes → assembly/build → delivery**.

[Get started](GETTING_STARTED.md) · [Workflow](PROJECT_WORKFLOW.md) · [Status](STATUS.md) · [Roadmap](ROADMAP.md) · [0.5.0 gates](MILESTONE_0.5.0.md) · [Documentation policy](DOCUMENTATION.md)

English is the primary language of the maintained guides. Linked `*.zh-CN.md` companions preserve earlier Chinese references. The [0.4.8 source release](RELEASE_0.4.8.md) lets you [change a shared default and make an exception](OBJECT_PROJECTIONS.md#keep-one-instance-at-its-current-speed) in the same window. Check the [source verification](test-results/release-0.4.8/README.md) and [installation status](STATUS.md).

Previous release notes cover [saved scene comparison and document history](RELEASE_0.4.7.md), [author control over previews and draft recovery](RELEASE_0.4.6.md), [local previews and template rules](RELEASE_0.4.5.md), [the assistant and host model selection](RELEASE_0.4.4.md), [field suggestions, playtest saves and Linux game export](RELEASE_0.4.3.md), [existing source trees and Godot projects](RELEASE_0.4.2.md), [editor navigation and Night Ferry](RELEASE_0.4.1.md), [film rendering, review and delivery](RELEASE_0.4.0.md), [the second platformer and rough cuts](RELEASE_0.3.9.md), [cross-file review](RELEASE_0.3.8.md), [saved object actions](RELEASE_0.3.7.md), [the first game from Blank](RELEASE_0.3.6.md) and [the initial control workbench](RELEASE_0.3.3.md).

## First use and project data

| Task | Guide |
| --- | --- |
| Start a host, create a project, try a disposable example | [Get started](GETTING_STARTED.md) |
| Work with an existing source tree | [Source folders](SOURCE_WORKSPACE.md), [language services](LANGUAGE_SERVICES.md), [Godot projects](GODOT_PROJECT_PREVIEW.md) |
| Configure project-owned types and templates | [Generic projects](GENERIC_PROJECTS.md), [templates](PROJECT_TEMPLATES.md), [reusable Lese rules](TEMPLATE_RULES.md) |
| Edit and save source or individual values | [Workflow](PROJECT_WORKFLOW.md), [field editing](FIELD_EDITING.md) |
| Insert images, video and audio | [Media](MEDIA_RESOURCES.md), [audio reference syntax](AUDIO_RESOURCES.md) |
| Switch Chinese/English/Japanese UI | [Languages](LANGUAGES.md) |
| Navigate current problems | [Compare changes by file](PROJECT_BUILD.md#compare-changes-by-file), [open a count and restore filters](PROJECT_BUILD.md#open-a-count-and-return-to-your-filters), [filter by file](PROJECT_BUILD.md#filter-by-source-file), [move between matching files](PROJECT_BUILD.md#move-between-matching-files), [move with F8](PROJECT_BUILD.md#navigate-filtered-problems), [switch files from source](PROJECT_BUILD.md#visit-another-file-from-the-source-editor), [return to the same report](PROJECT_BUILD.md#return-to-the-same-report), [keep filters on recheck](PROJECT_BUILD.md#keep-filters-when-rechecking), [Task indices](LESELANG_CONTROL.md#read-navigable-diagnostic-indices) |
| Compare consecutive build plans | [Resolved, remaining and new issues](PROJECT_BUILD.md#compare-consecutive-plan-reports), [Verified examples](test-results/build-diagnostic-changes/README.md) |
| Repair a build problem | [Open the source, save and review the same target](PROJECT_BUILD.md#fix-a-diagnostic-and-review-again), [continue at the next problem](PROJECT_BUILD.md#continue-after-a-repair), [Browser and VM checks](test-results/world-build-repair/README.md) |
| Review a selected scene or assembly | [From World to Build](OBJECT_ACTIONS.md#review-the-selected-build), [Plan request](PROJECT_BUILD.md#review-from-world), [Test results](test-results/world-build-review/README.md) |
| Inspect outputs and export a selected document | [Actions and outputs](OBJECT_ACTIONS.md), [World document export](EXPORT.md#export-a-world-selection) |
| Export a document, whole project or original media | [Export](EXPORT.md) |
| Reuse selected objects, assets and dependencies | [Resource packages](RESOURCE_PACKAGES.md) |
| Locate project files, metadata, assets and caches | [Workspace layout](WORKSPACE_LAYOUT.md), [local storage](LOCAL_DATA_STORAGE.md) |
| Plan characters, scripts, shots and production | [Film workflow](FILM_WORKFLOW.md) · [Shorts, handoff and review](FILM_SHORTS.md) · [Edit a timeline](FILM_TIMELINE.md) · [Mix cues](FILM_TIMELINE.md#mix-a-sound-cue) · [Arrange audio tracks](FILM_TIMELINE.md#place-independent-audio-tracks) · [Captions and compositing](FILM_TIMELINE.md#add-captions-and-overlays) · [Keyframes and transitions](FILM_TIMELINE.md#animate-layers-and-transition-between-shots) · [Six-cut example](test-results/film-motion/Last%20Train.viento.zip) |
| Render a saved cut on Linux | [Render an MP4](FILM_TIMELINE.md#render-an-mp4-on-linux) · [Inspect a job through Lese](LESELANG_CONTROL.md#inspect-a-render-plan-or-job) · [Import for review](FILM_SHORTS.md#review-the-actual-cut) |
| Compare versions and hand off a master | [Compare two movies](FILM_SHORTS.md#compare-two-movies) · [Download a delivery package](FILM_SHORTS.md#deliver-a-saved-master) · [Seven-cut example](test-results/film-delivery/README.md) |

## 2D authoring

| Task | Guide |
| --- | --- |
| Author a complete first game from blank: definitions, projection, media, scenes, menus and gameplay | [First complete 2D game](FIRST_2D_GAME.md), [scoped acceptance](test-results/full-blank-topdown/README.md), [verification](test-results/full-blank-topdown/verification.json) |
| Build a moving Player, one collectible and a live score from a blank template | [First 2D collection prototype](FIRST_2D_COLLECTION.md), [scoped evidence](test-results/from-blank-collect/README.md) |
| Create and play a complete platformer from Blank | [Second 2D game](SECOND_2D_GAME.md), [editable workspace](test-results/menu-recovery-order/Sky%20Crossing%20-%20Second%20Chance.viento.zip), [restored previews](test-results/menu-recovery-order/README.md) |
| Create a platformer scene from Blank | [Sky Crossing walkthrough](SCENE_PHYSICS2D.md#build-a-crossing-from-blank), [portable workspace](test-results/from-blank-platformer/Sky%20Crossing.viento.zip), [checks](test-results/from-blank-platformer/README.md) |
| Add damage, a health bar and a loss menu | [Character behavior](SCENE_BEHAVIORS.md#character-health-and-recovery), [playable workspace](test-results/character-health/Sky%20Crossing%20-%20Second%20Chance.viento.zip), [checks](test-results/character-health/README.md) |
| Add a checkpoint, fall recovery and completion | [Course walkthrough](SCENE_BEHAVIORS.md#author-a-platformer-course), [playable workspace](test-results/platformer-course/Sky%20Crossing.viento.zip), [verification](test-results/platformer-course/README.md) |
| Create all initial physics bodies in one reviewed Save, or propose through Lese | [2D physics](SCENE_PHYSICS2D.md#first-creation-save-boundary), [scoped evidence](test-results/scene-physics2d-multibody-creation/README.md) |
| Study an editable game with menus, pause, restart and outcomes | [Crystal Courtyard](../examples/topdown-collect/README.md), [combined-flow evidence](test-results/topdown-game-flow/README.md) |
| Navigate the scene tools and their write boundaries | [Scene authoring](SCENE_AUTHORING.md), [function mapping](FUNCTION_MAPPING_2D.md) |
| Inspect a plan, preview a draft, build, run and locate problems | [Build and run](PROJECT_BUILD.md) |
| Adjust unsaved Scene2D positions through review and guarded text-draft application | [Source-layout handoff](SCENE_AUTHORING.md#asynchronous-source-layout-handoff) |
| Author reusable fragments and generate an independent scene | [Scene composition](SCENE_COMPOSITION.md) |
| Attach scripts, configure parameters/signals and pick named references | [Scene behaviors](SCENE_BEHAVIORS.md) |
| Configure fixed/follow runtime framing and screen state | [Camera2D](SCENE_CAMERA2D.md), [HUD2D](SCENE_HUD2D.md) |
| Author tracks, cues and playback | [Scene audio](SCENE_AUDIO.md), [behavior audio control](PROJECT_AUDIO_CONTROLS.md) |
| Author keyframes, sprite frames, clips and state logic | [Scene animation](SCENE_ANIMATION.md) |
| Author collision, sensors, character motion and platform behavior | [Physics2D](SCENE_PHYSICS2D.md) |
| Navigate start/result scenes or retry a level | [Navigation](SCENE_NAVIGATION.md), [retry](SCENE_RETRY.md) |
| Restart in place, pause/resume and operate menus | [Restart](SCENE_RESTART.md), [pause](PROJECT_PAUSE.md), [menu](PROJECT_MENU.md) |
| Assemble members, entry scene and input mapping | [Project assembly](PROJECT_ASSEMBLY.md) |
| Share state and publish/receive events | [Shared state](PROJECT_SHARED_STATE.md), [events](PROJECT_EVENTS.md) |
| Test Continue or checkpoints in the editor | [Playtest with saves](EDITOR_PROGRESS.md), [slot results in Lese](LESELANG_CONTROL.md#inspect-a-playtest-save), [two-game evidence](test-results/editor-progress/README.md) |
| Save and restore selected player values across hosted Godot runs | [Play Crystal Courtyard](GAME_PROGRESS.md#continue-crystal-courtyard), [windowed run](test-results/topdown-progress/README.md), [runtime evidence](test-results/game-progress-runtime/README.md), [storage evidence](test-results/game-progress-storage/README.md) |

## Runtime, backends and delivery

| Task | Guide |
| --- | --- |
| Inspect frozen runtime objects and samples | [Runtime objects](RUNTIME_OBJECTS.md) |
| Give someone a playable game without development tools | [Export a Linux game](LINUX_PLAYER.md) · [Two-game check](test-results/linux-player/README.md) |
| Play a Godot assembly through repeated restarts and inspect the result | [Extended playtest](PROJECT_PLAYTEST.md) |
| Replay bounded global/per-instance control | [Runtime control](RUNTIME_CONTROL.md) |
| Author expected runtime cases and ordered suites | [Cases](RUNTIME_CASES.md), [suites](RUNTIME_CASE_SUITES.md), [member reports](RUNTIME_CASE_REPORTS.md) |
| Inspect generated projects, provenance, inventory and retention | [Backend projects](BACKEND_PROJECTS.md) |
| Understand tool trust, lifecycle and observations | [Backend middleware](BACKEND_MIDDLEWARE.md) |
| Prepare the patched local Godot tool | [Godot toolchain](GODOT_TOOLCHAIN.md) |
| Use the data/Rust headless alternatives | [Bevy](BEVY_BACKEND.md) |
| Try independent 3D authoring and Godot source export | [Scene3D](SCENE3D.md) |

To move a player slot independently of a project, use [Export, review and import progress](PROGRESS_TRANSFER.md). Keep the file and review private.

Generated source-project ZIPs require their engine tools. The first complete from-blank game has source/browser/Godot acceptance. Generated Godot projects can opt into player progress during interactive CLI runs. Lese can inspect the same slot with a separate read grant. Crystal Courtyard offers Continue in that hosted run. [Sky Crossing](SECOND_2D_GAME.md#add-optional-checkpoint-saves) can save and resume a checkpoint with a separate profile. On Linux, source 0.3.9 adds [review and recovery](GAME_PROGRESS.md#recover-an-interrupted-save) for verified interruptions, with [relaunch evidence](test-results/game-progress-recovery/README.md). The [Roadmap](ROADMAP.md) tracks portable author archives, both reference games, sustained play, standalone games and installed acceptance separately.

## World semantics and Studio control

[Saved project capability requirements](PROJECT_CAPABILITIES.md) — one registered-plan query for settings, CLI and Lese, independent of workload template and host readiness.

| Task | Guide |
| --- | --- |
| Understand document identity and a character's owned background | [Document model](OC_DOCUMENT_MODEL.md) |
| Query objects and modify a sourced property | [World projection](WORLD_PROJECTION.md) |
| Create an object, add a relation or bind an existing asset | [Object creation](WORLD_OBJECT_CREATE.md), [relations](WORLD_RELATIONS.md), [resources](WORLD_RESOURCES.md) |
| Review multi-source proposals, commit and recover | [Transactions](WORLD_TRANSACTIONS.md) |
| Create several purpose-specific projections of one OC | [Object projections](OBJECT_PROJECTIONS.md) |
| Discuss an idea or fill a template | [AI assistant](LESE_HARNESS.md#chat-with-the-built-in-assistant), [template review and undo](LESE_HARNESS.md#fill-a-template-with-lese), [local inputs](LESE_HARNESS.md#run-a-rule-against-local-values) |
| Review a Lese suggestion before adopting a field edit | [Field suggestions](LESE_HARNESS.md#try-a-suggestion), [author takeover](LESE_HARNESS.md#taking-over) |
| Query saved state and explicitly review/apply supported proposals with Lese | [LeseLang control](LESELANG_CONTROL.md) |
| Inspect schemas and extra runtime validation | [Schemas](../schemas/README.md) |

Read-only live build-task inspection uses a [separate Lese task scope](LESELANG_CONTROL.md#host-task-read-scope) and [bounded output view](PROJECT_WORKFLOW.md#observe-build-task-output); its [scoped evidence](test-results/project-job-output/README.md) does not imply task execution/cancel control or a native Studio host.

## Development and verification

| Topic | Guide |
| --- | --- |
| Current implemented layers and dependencies | [Architecture](ARCHITECTURE.md), [Studio modules](STUDIO_MODULES.md) |
| Compare authoring defaults, action discovery and outputs across six starters | [Workload architecture audit](reports/workload-architecture-2026-12-12.md), [original measurements](test-results/workload-architecture/README.md), [explicit choices](test-results/workload-choices/README.md) |
| Understand the bounded asynchronous source-layout execution path | [Source worker](ARCHITECTURE.md#asynchronous-source-worker), [scoped evidence](test-results/scene-source-worker/README.md) |
| Understand shared scene-preview image lifetime across layout editors | [Image ownership](ARCHITECTURE.md#scene-preview-image-ownership), [handoffs](SCENE_AUTHORING.md#preview-image-handoffs), [scoped evidence](test-results/scene-preview-image-resources/README.md) |
| Locate saved JSON source across editor diagnostics, CLI and Lese | [Source query](WORLD_PROJECTION.md#saved-json-source-locations), [native domain](ARCHITECTURE.md#native-json-source-location-domain), [evidence](test-results/native-json-source-query/README.md) |
| Portable semantic APIs | [Engine](../engine/README.md) |
| Connect and test a model driver | [Host interface](LESE_HARNESS.md#embed-a-provider), [offline desktop comparison](test-results/lese-harness/embedding.md) |
| Review LeseLang integration experience and proposed improvements | [Registry selection, paging and final verification, 2026-12-13](reports/viento-leselang-feedback-2026-12-13.md) · [Earlier feedback, 2026-12-07 (Chinese)](reports/leselang-usage-feedback-2026-12-07.md) |
| Local Node service and maintenance commands | [Scripts](../scripts/README.md) |
| Desktop preparation, packaging and cleanup | [Desktop](../desktop/README.md), [repository storage and source delivery](DEVELOPMENT_STORAGE.md) |
| Android private storage, import/export and device limits | [Mobile](../mobile/README.md) |
| Select meaningful checks and preserve evidence | [Testing](TESTING.md), [architecture and workflow verification](test-results/architecture-verification/README.md) |
| Interpret function relationships, contextual evidence and mainline acceptance gates | [Reading guide](FEATURE_ATLAS.md), [0.4.5 recalibration](reports/function-network-calibration-2026-12-29.md), [earlier baseline](reports/function-network-calibration-2026-12-07.md), [contextual review](FUNCTION_ATLAS_REVIEW.md), [offline review](function-atlas-review.html), [original atlas](FUNCTION_ATLAS.md) |
| Contribute or privately report security issues | [Contributing](../.github/CONTRIBUTING.md), [security](../.github/SECURITY.md) |

## Design, examples and history

[ADR 0010 · Returning creative work after an author edit](adr/0010-author-direction-and-handback.md) follows an author from directing a rewrite to changing one line and reviewing the result. Try [Harbor Light](test-results/field-rule-handback/story.md) to compare two importable Literature snapshots. This 0.4.6 example uses a local rule and one open chapter.

The [long-term architecture](NEXT_ARCHITECTURE.zh-CN.md) is a design record. [ADRs](adr/0001-product-version-and-data-compatibility.md) document product/data compatibility, property authority, recoverable commands and the native Nuis direction; current implementation is described by the guides above. [ADR 0009: progressive native Studio](adr/0009-progressive-native-studio.md) records the current backend/native migration decision and its staged acceptance; implementation order lives in the [roadmap](ROADMAP.md#progressive-backendnative-sequence).

[Official content example](examples/README.md) · [Scene2D](../examples/scene2d/README.md) · [Composition](../examples/scene-composition/README.md) · [Animation](../examples/scene-animation/README.md) · [Audio](../examples/scene-audio/README.md) · [Behaviors](../examples/scene-behaviors/README.md) · [Scene3D](../examples/scene3d/README.md) · [Bevy](../examples/bevy-headless/README.md)

[History index](history/README.md) and [validation history](history/VALIDATION.md) retain release, defect, platform and migration records. `test-results/` contains immutable scoped reports/logs/screenshots/digests. The old b.4.3 feature network is historical; use the current atlas to locate implementations. Prior reports establish only their own version, environment and acceptance scope.

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="文档中心"></a>
<a id="第一次使用"></a>
<a id="二维创作运行与交付"></a>
<a id="工程格式与语义操作"></a>
<a id="开发与平台"></a>
<a id="架构演进"></a>
<a id="示例与历史"></a>
<a id="2d-完整工作流目标与导航入口"></a>
