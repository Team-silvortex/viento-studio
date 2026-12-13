# Project assemblies and entry scenes

English is the maintained documentation language. The [retained Chinese reference](PROJECT_ASSEMBLY.zh-CN.md) preserves the exact previous guide. This page describes current source capabilities, not an installed-device claim; the local installation remains 0.2.0 unless [Status](STATUS.md) says otherwise.

An assembly makes **1–32 saved Scene2D documents** one build target with an explicit entry scene. Godot supports running and switching members. The Bevy data channel checks every simple member and runs only the entry headlessly; it cannot consume project input maps. Bevy Rust behavior projects do not support assemblies.

<a id="从当前场景开始"></a>
## Start from the current scene

Select a saved Scene2D in **Build & Run → Create assembly from current scene**. Studio rereads the catalog, checks the scene identity, and seeds a new draft with that scene as entry. Add more members or retain one.

The suggested JSON path is `documents/projects/assembly-<scene UUID>.json`, adjusted for the project's document root and existing assembly names with numeric suffixes. Title, path, and registered document type remain editable. Another file occupying the final path still prevents saving.

Choose **Review assembly**, inspect the entire JSON, then **Save assembly**. After confirmed save, the build target becomes the new assembly. Continue **Check plan → Build project → Headless test / Window preview**. Opening, review, and cancellation do not create documents or run tasks; leaving a changed draft requests discard confirmation.

Source/session/selection changes invalidate old selections. A scene disappearing from the catalog or an unsaved source prevents applying stale data. Manual **Project assembly** creation and editing remain available. Scene, animation, and behavior documents stay independent; per-instance animation still requires assembly execution. See [Entry creation validation](test-results/scene-assembly-entry/README.md) and [Animation preflight](SCENE_ANIMATION.md#构建前检查状态片段绑定).

<a id="在编辑器中使用"></a>
## Use the assembly editor

1. Save member scenes and their objects, projections, behaviors, audio, and other declarations. First [materialize a composition](SCENE_COMPOSITION.md#从配方创建运行场景) if needed.
2. Open **Build & Run → Project assembly**. Add registered scenes, reorder or remove members, and choose the entry.
3. Set the title, JSON path inside the document root, and existing type. Review the complete candidate, then explicitly save.
4. Check and build the saved assembly. One generated project includes every member and begins at the chosen entry.
5. Review assembly provenance, member revisions, resources, and generated inventory in backend project details before [delivering it](BACKEND_PROJECTS.md#交付生成工程).

Load another saved assembly or create a separate one from the same editor. Multiple assemblies may reference the same scene. Removing membership does not delete source; member order does not imply navigation.

Source, metadata, or member changes after review reject the old save while preserving inputs. Reload and review again. Creation cannot overwrite a target path. If communication leaves the save outcome unknown, reread and compare path, stable identity, source, and revisions before retrying; do not automatically repeat an unconfirmed write.

<a id="作者数据与依赖"></a>
## Author data and dependencies

An assembly is an ordinary registered author JSON document, independent of generated paths and engine nodes:

```json
{
  "format": "viento-project-assembly",
  "schemaVersion": 1,
  "title": "Two-scene project",
  "entrySceneId": "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
  "sceneIds": [
    "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
    "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee"
  ]
}
```

Limits: 32 KiB source, a title of 1–160 UTF-16 units, and 1–32 distinct lowercase member UUIDs. Entry must be a member; an assembly cannot contain itself. Members may be Scene2D v1/v2/v3 and retain their own object, projection, image, behavior, and sound rules. Their script backend must match the selected host.

`sceneIds` is authoritative membership; no duplicate metadata edge is required. Resource packaging derives member dependencies from the source, recursively collects objects/scripts/assets, and rechecks closure on import. Existing explicit relationships remain. Use `.viento.zip` for the complete editable author project, [resource packages](RESOURCE_PACKAGES.md) for selected author content, and `.viento-build.zip` for generated backend projects.

<a id="项目键盘输入映射"></a>
## Project keyboard input maps

1. Save or finish the current draft and open **Input map**. Add actions and physical keys. New maps require a JSON path and existing type.
2. **Check input map → review complete source → Apply to source draft → ordinary Save**. Applying alone does not persist it. Reopen a valid saved map to edit later.
3. In **Project assembly → Project input map**, explicitly select the saved map or **No input map**, review, and save the assembly. Saving a map and referencing it are two independent writes.
4. Fill behavior parameters with the action names the scripts require. Character intent uses `left_action`, `right_action`, `jump_action`; drop-through uses `drop_action`. The declaration does not rewrite scripts or bindings. Check and rebuild after changes.

```json
{
  "format": "viento-input-map",
  "schemaVersion": 1,
  "actions": [
    { "name": "move_left", "keys": ["KeyA", "ArrowLeft"] },
    { "name": "jump", "keys": ["Space"] }
  ]
}
```

Supported physical positions: `KeyA`–`KeyZ`, `Digit0`–`Digit9`, the four `Arrow` keys, `Space`, `Enter`, and `Tab`. Mouse, controller, and modifier-key mappings are not supported. Names start with a lowercase ASCII letter, contain lowercase letters/digits/underscores, and allow at most 64 characters; `ui_` is reserved. Each map has 1–64 unique actions and 1–16 distinct keys per action. Different actions can share a key and activate together. Godot's default `ui_*` actions may also activate; custom mappings do not replace them.

Assembly preflight recognizes only exact official character-intent, planar-intent, drop-through, and action-navigation source when checking their corresponding action parameters. A missing custom action produces a nonblocking warning, including explicit custom names when no map is selected. It never rewrites parameters or infers arbitrary modified scripts. `ui_*` is conservatively excluded; single-scene plans are not covered. At most 256 warnings are displayed, with an omission notice. No warning is not proof that an action exists.

The plan freezes the map's ID, path, revision, and validated declaration. Assembly resource-package dependency closure includes it; import rechecks it. Delivery includes generated engine configuration, while editable declarations use author backup/packages. Invalid, missing, or unsaved maps prevent an effective assembly build. Unmapped assemblies need no migration. Godot implements project maps; Bevy data accepts project plan 1 and rejects mapped plan 2, and Bevy Rust rejects project plans. Changed adapter fingerprints require an explicit rebuild of old frozen output.

### Create an input map and return to an assembly draft

From the assembly editor, start a new input map without discarding the current assembly settings. The continuation retains the draft title, location/type, ordered members, entry scene and previous input-map choice. It opens the existing input-map authoring form in **new-map mode**, even when the main editor currently shows another map.

Check the mapping, review its complete JSON and apply it to an ordinary source draft. **Save that document normally**, then explicitly return to the assembly. Returning rereads the saved catalog and restores the retained draft; it does not select the new map or change the previous choice. Any earlier assembly review is revoked. Select the saved map yourself, review the complete assembly again and save it separately.

Canceling the new map also permits an explicit return, without creating a map or navigating to a different main-editor document. A stale source, changed workspace/session, unavailable catalog or failed restore keeps the pending assembly settings for retry or explicit discard. A map already saved remains an independent author document if the continuation is discarded; discarding assembly settings does not delete it.

If **Return to project assembly** is unavailable, finish or cancel the current source draft and wait for other work to finish. After a failed map save, correct the problem and retry the ordinary save. If the project or active source changed during a return, check the original project and target before trying again. A moved or changed member may need attention before the assembly can reopen.

Keep Studio open during this round trip. The retained assembly settings live only in this session. Input-map and assembly publication remain [explicit Lese control gaps](LESELANG_CONTROL.md#coverage-and-control-gaps). See the [current verification](test-results/editor-input-map/README.md) and [original workflow](test-results/assembly-input-map-return/README.md).


<a id="构建和运行边界"></a>
## Build and runtime boundaries

`viento-build-plan` with `kind: "project"` freezes assembly provenance, entry, unchanged child plans, and deduplicated resources/capabilities. Assemblies without maps use project plan schema 1; mapped assemblies use schema 2. Scenes are not merged into one coordinate space or disguised as a scene.

One World read/commit barrier captures all members. Resources deduplicate by UUID and are checked against actual bytes. Any changed member or shared resource invalidates approval. Limits: 32 MiB per resource, 128 MiB total, 128 union resources, plus existing generated-output budgets.

The Godot project contains `project.godot`, readable `assembly.json`, member directories `scenes/<UUID>/`, and shared stable-ID images, WAV, and author script copies. Author GDScript bytes remain unchanged. Generator-internal root paths such as `scene.json` and `runtime.gd` are not author APIs. Protocol and layer versions depend on content; use the [current selection table](PROJECT_BUILD.md#current-project-protocol-selection), not old initial-layer version numbers.

Backend-project manifest v2 records assembly, entry, and all members; standalone scenes retain v1. A persistent catalog may contain both. Restored projects require explicit run selection. Delivery contains registered generated members and supported deduplicated resources, without author snapshots, run reports, caches, or tools. Recipients need the matching tool/runtime.

Godot runtime observation follows the current scene; project/task identity remains the assembly. Edit scene-level layout, behavior, sound, or replay by selecting the member scene separately. [Shared state](PROJECT_SHARED_STATE.md), [events](PROJECT_EVENTS.md), [audio control](PROJECT_AUDIO_CONTROLS.md), [retry](SCENE_RETRY.md), [same-scene restart](SCENE_RESTART.md), [pause](PROJECT_PAUSE.md), and [menus](PROJECT_MENU.md) use separate contracts. Cross-launch saves, persistent event replay, continuous debugging, assembly-wide replay, and standalone game distribution remain incomplete. Window preview is still bounded to five minutes.

Bevy data checks all untextured, behavior-free plan 1/2 members but runs only the entry. Its frozen entry supports bounded global replay; per-instance input requires entry plan 2. Entry plan 2 also supports position/state cases and ordered suites. Execution status and assertion status are separate; missing samples, failure, and cancellation never imply a pass. Assertions may continue after an assertion failure; execution failure, timeout, or cancellation stops later suite members. Every executed case has its own report.

Saved Bevy cases bind the entry scene and can be reused by another assembly using that same scene. Drafts isolate backend/project/build/snapshot/entry. Saving compares the last-read author revision against the frozen entry and requests explicit confirmation when different or incomparable. Updates use loaded revisions; Save As uses directory revisions. Refresh does not prove an interrupted server write has ended: inspect the target before creating again. To migrate cases, select the case/suite directly, or select the entry with child content and check package preview; selecting only the assembly does not guarantee them. Bevy data still lacks switching, project maps, physical keyboard input, physics replay, and windows. See [Bevy](BEVY_BACKEND.md#数据通道项目组装与交付).

<a id="运行中切换场景"></a>
## Switch scenes at runtime

Create and save **Godot / Scene switching**, bind it to a source-scene instance, and set `target_scene_id` to another frozen assembly member. Rebuild the assembly. The ready-time template requests navigation immediately; use [action/event navigation](SCENE_NAVIGATION.md) for player or gameplay triggers, or [retry](SCENE_RETRY.md) for explicit state resets before returning to another member.

```gdscript
extends Node

@export var target_scene_id: String = ""

func _ready() -> void:
    if target_scene_id.is_empty() or not has_meta("viento_project"):
        return
    get_meta("viento_project").request_scene(target_scene_id)
```

`request_scene` accepts only a frozen member UUID, never a path or node. Execution is deferred until the callback ends. The old scene stops processing, audio closes, and its visit ports are revoked before the new scene is created. A later return creates a fresh instance rather than restoring previous coordinates. Each port belongs to its originating binding and visit; retained references cannot control a later visit.

The navigation port returns `false` for the current scene, a pending transition, or stale access. Rebuilding the current member uses the distinct [restart port](SCENE_RESTART.md). An unknown member is a behavior error and stops the run. One run allows 64 scene visits; unconditionally linking two ready-time switch scripts will exhaust that budget rather than create a sustainable loop.

Headless smoke remains two steps of 0.25 seconds total across the project. Switching does not reset its budget. Ready-time and between-step requests are processed; early shutdown before the required duration makes smoke fail. Normal windows use Godot callbacks. Relocated delivery includes the same coordinator and ports. Legacy protocol readers remain supported; actual new builds select protocol 4/7/10/11 from content. See [switching](test-results/project-scene-switching/README.md), [state](test-results/project-shared-state/README.md), and [event](test-results/project-events/README.md) evidence at their original versions.

<a id="行为声音与场景退出"></a>
## Audio requests and scene exit

Current-visit behaviors may call `play_audio(trackId)` or `stop_audio(trackId)` for declared local tracks, including inside project-event callbacks. After initialization and zero-time cues, events drain before audio requests; both queues drain before normal navigation or finish. Exit stops old players, and old commands cannot control the next visit. The audio-control view shows admitted execution receipts with independent behavior/track provenance; details and budgets are in [Project audio controls](PROJECT_AUDIO_CONTROLS.md).

<a id="命令行与接口"></a>
## CLI and service interfaces

```sh
node scripts/project-build.mjs --command plan --root /path/to/project --target <assembly-uuid>
node scripts/project-build.mjs --command build --root /path/to/project --target <assembly-uuid> --tool /path/to/Godot --output /outside/source/build
node scripts/project-build.mjs --command run --build /outside/source/build --tool /path/to/Godot
```

`--target` accepts a registered UUID or project-relative source path. Legacy `--scene` is scene-only and mutually exclusive with `--target`. Run and inspect use frozen output, not current author source.

Local `plan/build` accept `targetId`; legacy `sceneId` accepts only scenes. Author actions `assembly-list`, `assembly-load`, and `assembly-save` use World/source revisions. `inspect` filters current instances or definitions and returns visit history without stale departed objects. HTTP accepts no tool paths, output paths, timeout overrides, or arbitrary commands. Domain validation, storage, UI, and adapters remain separate. The module capability is `project.authoring.assembly`.

See [Assembly validation](test-results/project-assembly/README.md) and [Function atlas](FUNCTION_ATLAS.md#build.project_assembly). Historical source-release and installed-platform claims remain scoped to their recorded reports.

## Legacy inbound links

These compatibility anchors retain existing links; the maintained operations are described above.

<a id="项目组装与启动场景"></a>

## Additional historical references

These retained references describe their original execution conditions; they do not extend current support.

- [Reference 1](SCENE_ANIMATION.md#为正式运行选择播放范围)
