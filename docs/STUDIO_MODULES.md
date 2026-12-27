<a id="studio-系统模块与工程需求"></a>
# Studio modules and project requirements

Studio separates project requirements, module implementations, GUI composition, host permissions, and execution backends. See [Architecture](ARCHITECTURE.md) for the system and [Project templates](PROJECT_TEMPLATES.md) for template data. The [retained Chinese reference](STUDIO_MODULES.zh-CN.md) preserves the exact document before the English-first revision; it is a dated reference, not a second current specification.

Source **0.4.2** registers **24 modules and 46 declared capabilities**, including the [Lese control workbench](LESELANG_CONTROL.md). Registration counts describe implementation composition, not installed features, available tools, or platform acceptance. The Lese runtime separation and reference-game composition included in 0.3.3 reuse this registry. See [Status](STATUS.md) for tested installations. Earlier counts and validation conditions remain in the [historical snapshot](history/studio-modules-2026-10-25.md).

## Read saved project requirements

Project settings, HTTP/World CLI and Lese now read the same [saved project capability directory](PROJECT_CAPABILITIES.md). It reuses this registry and v1 profile without introducing a new workload schema. It describes registered requirements; actual browser feature/port composition, host permission and engine/tool readiness retain independent owners. Explicit null remains an invalid declaration rather than absence.

<a id="系统的五层边界"></a>
## Five system boundaries

```mermaid
flowchart TD
  P[Project manifest and template package] -->|studioProfile data| R[Module registry and requirement planner]
  R --> P1[Module and capability plan]
  P1 --> C[Studio host composition]
  L[Project lifecycle] -->|Accepted index| C
  C --> D[Document and field editor]
  C --> W[World and projection views]
  C --> M[Media and export views]
  C --> S[Scene workspace]
  D -->|Source, draft, normal save| A[Author files and stable metadata]
  W -->|Domain commands| K[Semantic core]
  S -->|Representation and build plans| K
  K --> B[Execution adapters]
  B --> G[Godot, Bevy, future native backend]
  H[HTTP, Tauri, Android host ports] --> C
```

| Boundary | Owner | What does not cross it |
| --- | --- | --- |
| Project and template data | `workspace.json`, native template instantiation, `engine/project.mjs` | Executable module paths, loading permissions, controllers |
| Implementations and requirements | `engine/studio-modules.mjs` | File IO, DOM, engine objects, source-write authority |
| GUI composition | [Capability plan](../engine/studio-composition.mjs), [view assembly](../web/modules/app-studio-assembly.js) and [browser factories](../web/modules/app-studio-system.js) | Sibling controllers, shared mutable command arrays, document snapshots |
| Document lifecycle | [Project lifecycle](../engine/editor-lifecycle.mjs) and [module ports](../engine/editor-module-ports.mjs) | Source tools can hand back drafts. The editor owns ordinary Save. |
| Scene execution | Separate representations/plans and backend descriptors | A type name or Godot's own 3D support cannot establish Studio runtime support |

Media references may receive an optional single-resource export function. Disabling export preserves reference insertion. An assembled module does not imply writable content, a semantic command, or an installed execution tool.

<a id="已装配的模块"></a>
## Registered modules

| Stable module ID | Responsibility and boundary |
| --- | --- |
| `org.viento.document` | Read/edit Markdown, text, JSON, and YAML; the existing host owns normal save |
| `org.viento.scripts` | Preview Godot GDScript and Bevy Rust starters; create ordinary TXT drafts through `authoring.script`; depends only on document; save, registration, association, execution remain separate |
| `org.viento.scene-composition-create` | Object/2D-projection directory, initial recipe review, ordinary JSON draft handoff; `scene.authoring.composition-create`; depends only on document and requires a host query port, not build/save authority |
| `org.viento.settings` | Workbench settings and language initialization |
| `org.viento.project` | Project document types and template configuration |
| `org.viento.world` | World queries/commands, object and projection authoring. Shared scene tools are available in World and Build. World provides `scene.authoring.behavior-creation`, `scene.authoring.audio-creation`, `scene.authoring.animation-creation`, and `scene.authoring.physics2d-creation` |
| `org.viento.leselang-control` | Saved-state World/authoring queries and property/first-behavior/first-physics proposals through an external Rust VM; `workbench.leselang`; depends on document and World; explicit single-use apply uses existing World publishers |
| `org.viento.export` | Project export and resource packages |
| `org.viento.media` | Image, video, and audio references |
| `org.viento.build` | 2D preview, recipes, engine projects and execution. Reuses the World scene tools and offers an optional [build review](OBJECT_ACTIONS.md#review-the-selected-build) for the selected scene or assembly. |
| `org.viento.scene3d` | Independent box representation and read-only WebGL2 preview; depends only on document |
| `org.viento.scene3d-transforms` | Review/apply one object's position, rotation, size; `scene.authoring.transforms3d` |
| `org.viento.scene3d-objects` | Review/apply box add, copy, removal; `scene.authoring.objects3d` |
| `org.viento.scene3d-environment` | Author camera, directional light, background, optional distance fog/particle field; `scene.authoring.environment3d` |
| `org.viento.scene3d-properties` | Existing object name/color; `scene.authoring.properties3d` |
| `org.viento.scene3d-translation` | Common displacement for 1–128 existing objects; `scene.authoring.translation3d` |
| `org.viento.scene3d-alignment` | Align 2–128 selected objects on one author axis to an explicitly selected reference; `scene.authoring.alignment3d` |
| `org.viento.scene3d-distribution` | Stable coordinate/declaration-order sorting and equal spacing for 3–128 objects, preserving endpoints; `scene.authoring.distribution3d` |
| `org.viento.scene3d-copy` | One-to-one explicit new identities and a common displacement, at most 128 total objects; `scene.authoring.copy3d` |
| `org.viento.scene3d-removal` | Review selected removals and survivors, retaining at least one object; `scene.authoring.removal3d` |
| `org.viento.scene-behaviors` | Stable binding/instance/registered TXT selection, typed parameters/signals, full review and ordinary source-draft application; `scene.authoring.behaviors` |
| `org.viento.scene-audio` | Lossless track/cue field proposals and ordinary drafts; `scene.authoring.audio`; playback/save remain separate |
| `org.viento.scene-animation` | Keyframe authoring and Rust sampling; `scene.authoring.animation`, `scene.preview.animation`; optional build-page sampling requires both modules and host ports; first creation, save, and runtime stay separate |
| `org.viento.scene-physics2d` | Body list, instance UUID, kind/shape/offset/mask, local diagram and source draft; `scene.authoring.physics2d`; optional saved-target/space catalogs and offset/resize proposals retain explicitly unverified manual entry; complete runtime checks belong to build |

The nine 3D author modules and existing behavior/audio/animation/physics editors depend only on document. Their proposals never persist by themselves. Motion parameters, one-way platforms, and horizontal/vertical platform editing reuse the physics module; contact, drop-through, endpoint, and platform-control ports remain independent. Observation retention, lifecycle, budgets, clocks, frames, and requests likewise do not add Studio modules.

Descriptors are fixed `viento-studio-module` schema 1 data: ID, API version, dependencies, and contributed capabilities. Registration rejects duplicate providers, unknown dependencies, version conflicts, and cycles. Project data cannot register implementations or load code; there is no third-party module installation interface.

<a id="工程和模板的增量需求"></a>
## Project and template requirements

Project manifests, `viento-project-definition` configuration, and native `viento-project-template` packages may carry the same optional field:

```json
{
  "studioProfile": {
    "format": "viento-studio-profile",
    "schemaVersion": 1,
    "required": [
      { "capability": "document.edit", "apiVersion": 1 },
      { "capability": "scene.representation.scene3d", "apiVersion": 1 }
    ],
    "optional": [
      { "capability": "behavior.rust", "apiVersion": 1 }
    ]
  }
}
```

`behavior.rust` in this example is not a registered **Studio module** capability and produces a local missing-capability diagnostic. The separate Bevy Rust **execution backend** supports a limited Rust behavior contract; these are distinct capability layers. Core/render availability is checked separately, and ordinary text stays available. Document types named `scene`, `character`, or `level` do not become executable scenes; a drama `scene` is still prose.

Each of `required` and `optional` allows at most 128 entries, with no capability repeated across groups. API versions are integers 1–65535. New configuration is strictly validated and detached before any asynchronous lock or file read. Existing invalid/future declarations are preserved on read: the planner reports `studio_profile_invalid` without deleting author data or blocking ordinary documents. Requirements are neither a module allowlist nor a permission grant.

Old projects without this field retain their behavior. Omitting it when applying a definition preserves existing requirements; explicit empty arrays clear them. Native creation copies the field into the project. Templates without it retain their previous serialization/provenance digest; templates with it include the declaration in the whole-package digest. Digest-only JSON normalization treats `1`, `1.0`, and `1e0` identically in Node/native code, without rewriting author declarations. Backup/restore preserves the project's copy and does not consult the template catalog again.

<a id="视图接入与诊断接口"></a>
## View ports and diagnostics

The registry declares stable IDs and dependencies. The composition plan checks each feature switch, installed factory and required port before reporting a module as active. The web adapter captures callbacks before awaiting language settings, then mounts each selected view once. A missing optional view cannot advertise a service. A project profile only requests capabilities. It cannot load code or replace the mounted views.

The [page lifecycle](ARCHITECTURE.md#project-lifecycle-and-editor-views) owns the startup promise. If a view fails during mounting, the assembly releases controllers with a cleanup method in reverse order and preserves the initial error. Some older panels have no cleanup method. A failed mount requires a fresh page. A failed project read can be retried on the current page.

`setupStudioSystem({ settings, features, ports })` composes once at startup, initializes settings first, and injects independent ports. Its public result contains only `refreshMedia()`, `updateCapabilities(payload)`, `updateProject(workspace)`, and `snapshot()`. `getStudioSystemSnapshot()` exports the plan, requirement diagnostics, and host capabilities, never documents, ports, or controllers.

| Port | Contract |
| --- | --- |
| `leselang` | `getContext` / `request` / `applied` / `setBusy`; view owns source/arguments/review, host owns catalog/grants/worker/proposals; no executable path or direct write port |
| `scripts` | `getContext` / `createDraft`; host rechecks proposal brand, session, source directory, and type directory; no save/execution port |
| `compositionCreate` | Saved object/projection directory and ordinary JSON draft handoff; lack of query disables creation only |
| `sceneBehaviors` | `getContext` / `getSource` / `inspect` / `applyDraft`; dependency digest recheck is separate from field review; no Save, World, or backend call |
| `sceneAudio`, `sceneAnimation` | Own source/check/draft ports; directories, usage, audition, sampling have separate optional admission |
| `scenePhysics2D` | `getContext` / `getSource` / `applyDraft`, optional `getTargets` / `getSpace`; reread target catalog before Apply |
| `scene3d` | Read-only source, preview, optional `locateSource`; navigation/hit/selection do not grant writes |
| Nine 3D author ports | `scene3dTransforms`, `Objects`, `Environment`, `Properties`, `Translation`, `Alignment`, `Distribution`, `Copy`, `Removal`; separate `getContext` / `getSource` / `applyDraft`, feature, Rust probe, private proposal, disposal |
| First behavior/audio/animation/physics | World and Build share the same controllers for review, submission and source navigation. A missing service or command disables its own entry. |
| Other regions | Independent `world`, `build`, `project`, `export`, `media`; optional media export borrowing does not couple reference insertion to export |

Module assembly, host service availability, optional Rust operation markers, and backend execution support are four separate checks. `snapshot.plan.modules[].active`, `hostCapabilities`, Rust markers, and execution descriptors express those checks respectively. A profile replaces none of them. Disabling an editor does not delegate its proposal authority to a sibling.

The [field suggestion](LESE_HARNESS.md) uses the existing World and Lese modules. It requires `leselangControl`, `leselangPropertyDraft`, an eligible saved field and a clean, editable session. `initApp({ requestModel })` supplies an optional host driver once. The [composition root](../web/modules/app-studio-assembly.js) keeps the driver away from the general console and gives the World view a [draft factory](../engine/leselang-property-port.mjs). Neither module receives a new publication grant.

Lese composition remains boot-only. `leselangControl` means a local service exists; catalog runtime readiness, current grants, and proposal availability are separate. It calls no model and grants no remote GUI or game scripting interface. The runtime/catalog separation included in 0.3.3 is described in [Lese control](LESELANG_CONTROL.md).

Author edits share source5 capture and a final host memory guard, while each domain owns proposal brands, selection, and review. Actual draft changes invalidate review. Read-only 3D source is `{sourcePath, token, content}`; `locateSource(snapshot,{instanceId,isCurrent})` returns `false` or frozen `{located:true,focus}` after UUID resolution. Deferred `focus()` is single-use and rechecks document ownership.

3D `setViewDirection`, `setDragMode`, `setProjectionMode`, `onViewChange`, and `supportsTouchNavigation` are renderer interfaces, not registered capabilities. Temporary particle time, orientation, and hit selection do not enter the author camera, profile, or save result.

The physics renderer has mutually exclusive `view|offset|resize` modes and optional `onOffsetProposal` / `onResizeProposal`. Gestures draw temporary outlines; the controller checks exact view/body/model, source/capability generation, and raw form before filling changed fields. Zero change preserves spelling/review; a real change follows Check → Review → Apply → Save. No scene-root transform or file-write port is exposed. Earlier detailed composition records remain in the [historical interface snapshot](history/studio-modules-2026-10-25.md#section-04).

## Bounded source worker

The source-layout editor uses `sceneSourceTasks` for its initial source inspection, full-text review patch and final host apply check. This is a trusted internal port for the two existing stateless Rust source operations, not a registered module, new capability or generic RPC interface. The registry remains **24 modules / 46 capabilities**. That worker slice preserved its then-current twenty-two Lese operation signatures and grants; the current catalog has 32 saved-World operations and [eight independent task reads](LESELANG_CONTROL.md#host-task-read-scope).

One module Worker runs one active request with no queue. Missing Worker support is an explicit failure; the source-layout route does not fall back to synchronous main-thread parsing/patching. Cancellation or timeout terminates that worker, and a later request can create another. Each layout session owns its abort signal; source/session changes, close and replaced owners retire pending results before any editor-memory application.

The main-thread and worker instances consume the same cached Rust WASM bytes through the bounded browser loader. Retaining that cache and a separate worker instance has additional memory and transfer costs. Mutable layout geometry/history/save state still use the main-thread Rust/WASM instance; broader domains and the Node World/build host are not migrated by this port. Ordinary Save remains with the document owner. See [architecture](ARCHITECTURE.md#asynchronous-source-worker), [source handoff](SCENE_AUTHORING.md#asynchronous-source-layout-handoff) and [scoped evidence](test-results/scene-source-worker/README.md).

## Preview image resource port

The three layout controllers consume `imageResources` for four entrances: saved Scene2D layout, unsaved-source layout, single-instance recipe layout and batch recipe layout. Preview, temporary handoff and editor retain separate leases; each receives a shallow Map of the same read-only drawables. The receiving editor retains before asynchronous preparation and releases on failure, replacement or closure. Final release clears the browser canvas pixels, independently of renderer cleanup success.

`engine/scene-preview-image-resources.mjs` owns bounded opaque-resource lifetime; the browser adapter supplies provenance capture and canvas disposal. This adds no registered module, capability, author command or Lese grant. Registry counts remain **24 modules / 46 capabilities**. Direct legacy Map callers use centralized copies; a supplied bad or retired lease never selects that fallback. Browser decoding, resampling, rendering and tint-cache ownership remain unchanged. See [architecture](ARCHITECTURE.md#scene-preview-image-ownership) and [scoped evidence](test-results/scene-preview-image-resources/README.md).

## Task output view port

`app-project-job-output.js` owns raw task display demand, one cancelable in-flight read, cursor merging, retained view buffers and raw/behavior formatting. The build composition root injects its exact job/backend/dialog/target context and HTTP read port. Semantic runtime observers keep their existing owners and DTOs. Build-tab visibility requests raw events for the behavior list; raw logs require expanded details. Compact polls do not reformat hidden raw output; unchanged views keep their DOM nodes. Legacy full payloads remain compatible without a hidden full-status retry.

The pure cursor/receipt contract is in `engine/project-job-output.mjs`; Node owns the current slot and retention tails. This adds no registered module or author capability: registry counts remain **24 modules / 46 capabilities**. Lese task observation has its own `studio.task.read` scope and policy, separate from saved-World and proposal grants. It does not authorize execution or job cancellation. See [architecture](ARCHITECTURE.md#task-output-transport-and-read-only-control) and [evidence](test-results/project-job-output/README.md).

## Source tools and page actions

Choose the narrowest owner before editing the page.

| Change | Start here | Check |
| --- | --- | --- |
| Text navigation, search, indentation or diagnostics | [Source tools](../web/modules/app-editor-source-tools.js) | Use the shared textarea, container and live context. Read editability and source identity at the point of action. Only diagnostics receive visibility. |
| A scene tool that reads or stages a draft | [Scene tool assembly](../web/modules/app-scene-source-tools.js) and [source ports](../engine/editor-source-ports.mjs) | Bind a tool to its format and live capability checks. Keep inspection separate from applying a draft. Return through the owning editor. |
| A read from a scene form | [Scene inspection](../web/modules/app-scene-inspection.js) | Bind the domain path, payload and message to the shared transport. Import the small query module in the tool. Keep page state and draft writes in the host. |
| A keyboard route | [Editor shortcuts](../web/modules/app-editor-shortcuts.js) | Invoke the same action as the visible control. Check composition, disabled state, modal ownership and focus as appropriate. |
| A save or conflict message | [Save feedback](../web/modules/app-editor-save-feedback.js) | Translate the existing outcome. Preserve the editor's draft, revision and single write owner. |
| A change to a saved project | The relevant domain command and [Lese control guide](LESELANG_CONTROL.md) | Share grants, revision checks, preview, explicit apply and recovery across hosts. Keep the browser adapter thin. |

For the server side of a panel, use the [inspection and dispatch guide](ARCHITECTURE.md#editor-inspection-and-http-dispatch). The document service re-exports the existing queries. A new scene read should have one implementation. Use [request labels](../web/modules/app-request-labels.js) without initializing the page. Verify the route, JSON body, error handling and localization in [the query checks](test-results/scene-service-boundaries/README.md). Changing author data also requires the existing command and Lese review path.

For a host regression, use `editorHarness()` and `bindPage({ setupSourceDiagnostic, ... })` with only the leaf functions the test observes. Each call to the harness gets a separate editor, document, globals and drafts. Only compiled program text is shared. Exercise actual [page assembly](../web/modules/app-runtime.js) in the browser before making a UI claim. See [checks and limits](test-results/editor-host-boundaries/README.md).

## Build run editors

The dialog keeps its project selection and task lifecycle. [Run inputs](../web/modules/app-project-run-inputs.js) provides each editor with a way to read the current build, prepare a headless run and request a refresh. No editor receives an unrestricted task dispatcher.

| Change | Owner | Check |
| --- | --- | --- |
| Global and per-instance control input | [Control editor](../web/modules/app-project-control.js) | [Control replay](../scripts/tests/scene-control-ui.test.mjs) |
| Case generation, draft selection and save ownership | [Runtime case editor](../web/modules/app-project-runtime-case.js) | [Case documents](../scripts/tests/runtime-case-documents-ui.test.mjs) |
| Fixed-step input, case checks and sample navigation | [Physics editor](../web/modules/app-project-physics-replay.js) | [Physics cases](../scripts/tests/project-physics-case-ui.test.mjs) |
| Slot selection and profile drafts | [Playtest saves](../web/modules/app-project-progress.js) and [profile form](../web/modules/app-progress-profile.js) | [Dialog regression](../scripts/tests/project-build-ui.test.mjs) |
| Extended session readout | [Playtest panel](../web/modules/app-project-playtest.js) | [Desktop playtest](PROJECT_PLAYTEST.md) |
| Shared status and error keys | [Build labels](../web/modules/project-build-labels.js) | English and Japanese catalog checks |

**Add an editor.** Define capability and identity rules in a portable module. Place static markup next to its controller. Pass in narrow callbacks and keep the draft local. A synchronous preparation callback returns only validated run fields, or no value after displaying a local error. The window checks admission before that callback and fills the mode, action and build ID. The editor never clears polling or changes cancellation state. Keep the translated labels and live selection stable during refresh.

**Separate evidence from ownership.** [Replay scope](../engine/project-replay-scope.mjs) projects the selected scene or frozen entry. A global program can verify an individual actor even when the backend lacks per-instance input. Project drafts follow the backend, target, build, snapshot and entry. Scene case documents retain their own switching rules. [Physics review](../engine/project-physics2d-replay-review.mjs) resolves one sample per check before using the [shared scoring function](../engine/project-physics2d-replay-case.mjs). Only the panel checks whether the current draft, observer and focus still own that selection.

The split preserves the run wire format and grants. Existing Lese task reads still inspect jobs. The local run editors do not add a Lese launch operation. See [checks and measurements](test-results/build-panels/README.md).

<a id="项目运行中的声音观察"></a>
## Runtime audio observation

[Behavior-driven audio](PROJECT_AUDIO_CONTROLS.md) reuses script/build/audio author modules. `project.audio-control` belongs to execution descriptors. A separate observer consumes admitted `project.audioCommands`, displays actual play/stop receipts, and reveals frozen behavior/track sources through guarded ports. It parses no raw logs, sends no commands, and owns no player or sibling event/state controller. Observers share task ownership guards but maintain separate selection and ranges.

<a id="后续扩展的顺序"></a>
## Extension order and remaining coupling

Define author data, pure rules, host ports, and backend requirements before adding a view. New literature/drama/game/film templates first define document types, fields, and copied template snapshots; special tools then declare actual requirements. Multiple projections may represent one OC; 3D data does not run through a 2D plan.

Layout, keyboard, touch, and focus belong to interaction adapters; media, spatial hierarchy, cross-object transactions, and backend execution require separate validation. The fixed registry has no external plugin installation, dynamic code loading, hot unloading, or module permission sandbox.

The runtime still connects document widgets, caches and save services. World combines queries and commands. Build combines 2D preview and execution. Preview availability still depends on that region. Nine 3D author views have independent disposal; older regions have no unified disposal protocol. Only boot-time assembly is promised. [Progressive native ownership](ARCHITECTURE.md#progressive-native-ownership) moves reusable domain work and host services behind their existing ports. A module or renderer is not the owner of project-wide indexes, filesystem jobs or engine resources. New heavy semantics should be reusable without DOM callbacks; request/session/source guards and explicit result application remain required when execution moves to a worker or native host. This is an architectural direction, not a new module capability or transport.

<a id="验证与证据"></a>
## Validation and evidence

The [lifecycle run](test-results/lifecycle-architecture/README.md) covers repeated initialization with a dirty editor, incomplete module sets, rollback, grants revoked inside a callback and independent World and Build activity.

Registry/planner tests cover duplicate providers, dependency/version conflicts, cycles, and project requirements. Composition tests cover isolated ports, feature switches, and source guards. Browser, native host, installer, and device acceptance remain separate evidence scopes.

See [initial module evidence](test-results/studio-system-modules/results.json), [physics offset](test-results/scene-physics2d-space-edit/README.md), [physics resize](test-results/scene-physics2d-space-resize/README.md), [Testing](TESTING.md), and [Function atlas](FUNCTION_ATLAS.md). Historical reports retain their original versions/counts; [Status](STATUS.md) defines current coverage.
