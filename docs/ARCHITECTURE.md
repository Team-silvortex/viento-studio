<a id="系统架构当前实现"></a>
# Architecture: current implementation

Viento Studio connects **definitions → projections → scene implementation → assembly/build → project delivery**, with author source and stable metadata at the center. This document explains ownership, data flow, and extension boundaries. Use [Project workflow](PROJECT_WORKFLOW.md) for operations, the [portable engine API](../engine/README.md) for interfaces, and [Studio modules](STUDIO_MODULES.md) for GUI composition.

Source **0.4.8** retains boot-only assembly with **24 registered modules / 46 declared capabilities**. The host and domain contracts remain separate. [Status](STATUS.md) distinguishes source, development validation and installation. Earlier rounds remain in the [historical snapshot](history/architecture-2026-10-25.md) and the [Chinese reference](ARCHITECTURE.zh-CN.md).

The current priority is a usable end-to-end creation paradigm. A future ns-nova native Studio replaces JS/Node/Web/Tauri implementations. What survives is author meaning, stable identity, command effects, provenance/revision, build/session/delivery contracts, and acceptance fixtures—not DOM state, implementation language, or HTTP routes. Maintaining two permanent GUIs or a permanent JS platform is not the goal. See [progressive native ownership](#progressive-native-ownership) and [ADR 0009](adr/0009-progressive-native-studio.md) for the current migration decision; [ADR 0008](adr/0008-native-nuis-and-bootstrap-runtime.md) and the [long-term design](NEXT_ARCHITECTURE.zh-CN.md#04-原生-idegui-迁移与副引擎) retain the original direction.

## General workload direction

[Creative handback](adr/0010-author-direction-and-handback.md) keeps the same work available as the author changes roles. The workload identifies which choices are meaningful to protect. The host checks authority and the current version. A model can propose a program, and the local Lese worker can evaluate it. Studio owns which changes reach the draft, how the author can undo them and when the saved work changes.

The [product direction](ROADMAP.md#general-workload-direction) calls for a native, extensible IDE that an agent can operate from brief to delivery. Content creation is the first workload. The [2026-12-07 design baseline](https://chatgpt.com/space/page_a83c43d4fc3481919ac5dfb50c2d4ad1) describes the wider scope, including future robotics and device simulation.

A project owns its documents, types, templates and asset identities. A workload adds views and actions. The GUI, CLI and [Lese](#leselang-controls-studio) share domain services where those operations are available. Engine adapters own execution. Today the host assembles [registered modules](STUDIO_MODULES.md#five-system-boundaries) at startup. There is no dynamic plugin loader.

Future agents should use the same commands, revision checks, diagnostics and results as the editor. On handoff, the next participant needs the current source revision, pending changes and the last confirmed result. If an author edits the source, recheck the affected work against that revision before continuing. These rules should survive a change of GUI or backend.

The [saved capability requirements](PROJECT_CAPABILITIES.md) expose the existing registered-module plan through one revision-bound World service for settings, CLI and Lese. Scope is registered declarations, with `hostAvailabilityVerified:false`; browser ports, actual tools and permissions remain independent. No new author workload schema or template migration is introduced.

The [workload architecture audit](reports/workload-architecture-2026-12-12.md) traces six starters through registered objects, editor defaults, Lese, scene planning and document delivery. The [shared type chooser](../web/modules/document-type-choices.js) now gives projection and recipe creation the same policy. A sole type is unambiguous. With multiple types, the author chooses before review. The host remains responsible for validating each request. [Measured results](test-results/workload-choices/README.md) cover all six starters. [Action discovery](OBJECT_ACTIONS.md) now lists the applicable outputs for a saved object. [Lese can read that list](OBJECT_ACTIONS.md#read-through-lese). Starting a build or export remains a separate action.

<a id="阅读与扩展入口"></a>
## Reading and extension map

| Question | Entry |
| --- | --- |
| Where does author data live? | [Authority](#data-authority-and-lifecycle), [workspace layout](WORKSPACE_LAYOUT.md) |
| How do views avoid mutual controller calls? | [Dependencies](#modules-and-dependency-direction), [module ports](STUDIO_MODULES.md) |
| How does a panel reach its domain service? | [Editor inspection and HTTP dispatch](#editor-inspection-and-http-dispatch), [source tools](STUDIO_MODULES.md#source-tools-and-page-actions) |
| Where can I connect a new model driver? | [Model port and grants](LESE_HARNESS.md#embed-a-provider), [two desktop transports](test-results/lese-harness/embedding.md) |
| What changed in the editor and its hosts? | [Measured dependency and workflow changes](test-results/architecture-verification/README.md) |
| How do I verify a small change? | [Related tests](TESTING.md#choose-related-tests), [skipped cases](TESTING.md#track-skipped-application-cases), [desktop inputs](../desktop/README.md#desktop-runtime-inputs) |
| What do check/apply/save each own? | [Document storage](#document-editing-and-host-storage), [shared Rust](#shared-rust-boundary) |
| Which writes are recoverable transactions? | [World commands](#world-queries-commands-and-transactions) |
| What can a typed control program do? | [Lese](#leselang-controls-studio), [control guide](LESELANG_CONTROL.md) |
| How do engines and delivery connect? | [Build/run](#build-and-run), [middleware](BACKEND_MIDDLEWARE.md) |
| Who owns player progress across launches? | [Independent progress store](#independent-player-progress), [storage/control guide](GAME_PROGRESS.md) |
| What is verified/mature? | [Status](STATUS.md), [atlas](FUNCTION_ATLAS.md), [Testing](TESTING.md) |

<a id="创作与交付的接口"></a>
## Creation and delivery interfaces

Document/field authoring, OC projections, and scene workspaces connect through stable IDs, revision checks, and reviewed candidates. Shared Rust expands a Composition; a separate planner then uses existing `scene.create` to create Scene2D. Composition and Scene3D do not enter the Scene2D executable catalog directly.

`script-authoring.mjs`, an independent view, and the document host's `scripts` port provide built-in starters. `getContext` supplies session/directories; `createDraft` rechecks the private brand and full context before creating ordinary TXT draft content. Language labels grant no execution authority. Save/registration, behavior association, and backend execution remain separate. The [source workspace language contract](LANGUAGE_SERVICES.md#provider-and-host-contract) covers indexed files. World scripts and external IDE handoff still need their own identity and draft adapters.

Binding reuse is a local helper (`scene-behavior-binding-copy.mjs`): current ordinary form data, explicit target catalog, caller-assigned UUID → detached new binding draft. It preserves raw parameter text/signals and changes only binding/target identity. The view owns row/selection identity to reject stale controls. Existing source proposals, dependency recheck, draft application, normal save, author formats, and runtime contracts remain. See [binding copy](SCENE_BEHAVIORS.md#复制当前绑定到场景实例).

Existing-behavior script return uses a separate editor capsule included in source 0.3.3: the source editor retains exact raw text, saved baseline/version and caret/scroll, while the behavior view retains its multi-binding form. The composition root injects the ordinary script-creation and saved-directory ports. Return checks the original baseline/scene/script and restores the draft without writing it; it revokes old review, never automatically associates the new script, and still requires ordinary review/apply/Save. The capsule is in memory only. This GUI navigation adds no Lese domain operation, author format, transaction intent or runtime protocol; [scoped evidence](test-results/scene-existing-script-return/README.md) is distinct from the original first-create release.

Generated-project delivery consumes only a successful registered manifest. `backend-project-delivery.mjs` produces a digest-bound review DTO; Node rechecks identity/bytes and archives registered `project/*`, `README.md`, `manifest.json`, excluding author snapshots/logs/cache/tools. The shared execution slot remains held through final verification; downloading uses the frozen package. Independent views get only prepare/download/release ports. Generated edits never write back automatically. See [management](BACKEND_PROJECTS.md).

<a id="模块与依赖方向"></a>
## Modules and dependency direction

| Area | Responsibility | Boundary |
| --- | --- | --- |
| `web/` | Documents/source/section/field drafts, World/objects/projections, media/export, preview/layout, build panels, English/Chinese/Japanese UI | Host ports; no direct executor launch or output-path selection |
| `engine/` | Parsing/layout/project model, lossless edits, document workflow, World queries/command plans, resource closure, scenes/plans, layout proposals, pure support and runtime observation | No DOM, Node, HTTP, Tauri, concrete engine, filesystem/process operations |
| `scripts/adapters/` | Node storage, World IO/commands, frozen inputs, trusted registry and generic orchestration | Paths/revisions/locks/bytes/identity/inventory; engine commands remain concrete |
| `crates/viento-studio-core/` | Rust layout/history/save, source patches, composition, 3D/audio/animation/state-table/physics rules | Shared native/CLI/WASM; no author IO, DOM, Tauri, Godot; mutable GUI domains use synchronous WASM, source-layout inspect/patch use a Web Worker |
| `crates/viento-bevy-runtime/` | Pinned Bevy 0.19.1 trusted headless ECS tool; global/instance finite replay | Separate from editor core; no author Rust compilation, images/render plugins; local tool binary |
| `scripts/backends/` | Godot, Bevy data, Bevy Rust generation/phases/arguments/environment/tool identity/diagnostics/cleanup | Engine nodes/entities never replace author identity; language/media support is explicit |
| `scripts/lib/`, `scripts/ops/` | HTTP, templates/index/media/export, recovery, task/start orchestration | Routes delegate to domains/adapters |
| `desktop/`, `src-tauri/src/desktop_host.rs` | Library, bundled Node, windows/session/process lifecycle, native save/archive | Editor WebView has no general filesystem/Shell grant |
| `mobile/`, mobile Rust | Android library/request bridge/private storage/live index/draft recovery/full migration | No Node/HTTP service; independent platform scope |
| `schemas/` | Workspace/registration/experimental semantic validation | Application, author format, and command/transaction versions stay independent |

The portable engine is shared semantics, not a substitute ns-nova. Storage is injected; planners return candidate writes, hosts persist. Compatibility parser forwards and offline-bundled YAML remain separate concerns.

```mermaid
flowchart TB
  Desktop[Tauri library] --> Node[Local Node service]
  Web[Shared Web editor] --> Node
  Web --> Wasm[WASM bridge]
  Wasm --> Core[Rust domain rules]
  CLI[Native consistency CLI] --> Core
  Web --> Mobile[Android native request bridge]
  Node --> Portable[Portable engine contracts]
  Mobile --> Portable
  Node --> Lese[Control service and saved snapshot]
  Lese --> Runtime[Trusted Lese runtime port]
  Runtime --> VM[Current external Rust VM]
  VM --> Ops[Typed operations and current grants]
  Ops --> Portable
  Lese -->|Explicit validated apply| IO[Storage and transactions]
  Node --> IO
  IO --> Author[Author source, metadata, assets]
  Mobile --> Storage[Rust private storage/archive]
  Storage --> Author
  Node --> Build[Frozen build task]
  Build --> Plan[Neutral plan and capability admission]
  Plan --> Registry[Trusted backend registry]
  Registry --> Engines[Godot, Bevy data, Bevy Rust]
  Engines --> Output[Separate generated projects/sessions]
  Output --> Observation[Pure admitted observation]
  Observation --> Web
```

The editor's Rust branch is WASM, with source-layout inspect/patch in a separate Web Worker and mutable domains still on the UI thread; native CLI is a validation entry, not a new native GUI transport. Bevy is an independent runtime tool. Android adapts requests inside WebView into Tauri native commands. Engine execution/build is currently connected only to the Linux local editor service.

### Keep the editor independent of the host

Browser modules import the [document contract](../engine/document-contract.mjs), [media syntax](../engine/media-format.mjs) and [field splitting rules](../engine/document-values.mjs) directly. New code can use these same imports on mobile. The Node compatibility modules still serve older clients and supply host-specific defaults such as the Node version. Keep filesystem access and request dispatch on the host. The only UI assets imported by the Node services are the shared language catalogue and messages.

The [mobile library](../mobile/library.js) needs the template picker, translations and [error conversion](../mobile/native-error.mjs) to list projects. Opening a document loads the [storage adapter](../mobile/platform.mjs) and its specific parsing and editing modules. Keep the library independent of the editor and YAML reader. A new adapter can implement the same operations without loading every export in `engine/index.mjs`.

[Dependency checks](TESTING.md#check-import-direction) follow literal imports and re-exports, including deferred imports. On a cycle, start at the printed edge where a shared module first needs its caller. Pass the required operation through a port, or move a shared rule into a module with no caller imports. Deferring the same import changes startup timing and leaves the dependency in place.

## Development output ownership

Application source, author workspaces, generated build output, retained deliverables and historical evidence have separate lifecycles. The developer cleanup command does not reuse author-cache retention or backend-project delivery rules. A path being ignored by Git does not make it disposable: `dist/` can contain the only retained installer, and `docs/test-results/` contains versioned acceptance material.

The build-output boundary has three layers: `scripts/lib/build-output-layout.json` declares only the fixed outputs owned by application preparation/builds; a pure policy validates that declaration and selects a named group; a Node adapter inspects paths, protects selected/recent workspaces and external assets, and applies a checked cleanup plan. `desktop/clean.mjs` remains the compatible CLI/export facade. The source packager consumes the same fixed declaration, then adds its own distribution-only exclusions for machine settings and signing references. Excluding a file from an archive never grants deletion authority.

The `rust`, `prepared` and `downloads` groups let developers remove expensive compiler output without also removing the prepared WASM, sidecar or resources. JSON inspection reports file-size estimates without following links; actual recovered storage is measured separately. The whole plan is checked before deletion, linked parents and author overlaps fail, and callers must stop competing builds/tests before applying it. Custom external targets, global SDK caches, workspaces, transaction recovery, backups, retained deliverables and Git objects remain outside this tool's authority. See [developer cleanup](../desktop/README.md#source-delivery-and-cleanup).

The `packaging` selector removes only platform staging outputs from the prepared group. It preserves the shared core and verified runtime downloads. [Source evidence policy](../desktop/source_evidence.py) is a separate boundary shared by the [local checkout](../desktop/evidence-checkout.py) and the [source packager](../desktop/package-source.py). Git owns the historical bytes. A managed checkout can leave optional attachments in local objects. Full packages read them back, while explicitly lean packages provide a per-file recovery index. [Repository storage](DEVELOPMENT_STORAGE.md) covers the commands and limits.

This boundary is developer maintenance, not a new Studio authoring capability. GUI/HTTP/World/Lese contracts and the native core remain unchanged; exposing arbitrary host deletion to the control language is outside this change. Future native hosts can implement the same narrow ownership rules without adopting Node path handling.

## Progressive native ownership

The accepted direction is to make Studio's domains, project services and execution progressively backend-owned and native, with Nuis/ns-nova as the eventual carrier. This is a migration decision, not a claim that the current GUI or World/build planner already runs natively. New substantial domain computation should have one reusable implementation in the shared Rust core where its boundary fits; existing JS domains move in measured slices while the 2D authoring pipeline remains usable. [ADR 0009](adr/0009-progressive-native-studio.md) defines the sequence and acceptance.

| Concern | Ownership to preserve or establish | Current boundary |
| --- | --- | --- |
| Domain rules and state transitions | Typed values, explicit errors, stable identities and bounded operations reusable from native/CLI/WASM | Selected domains already use Rust; World, inheritance and much build planning remain JS |
| Saved project reads and indexes | A backend service captures coherent source/revisions and returns bounded query results | Node still reads/hashes full sources; the host shares only active World/creation/member captures and discards settled results |
| Tasks, storage and resources | Host owns jobs, cancellation/outcomes, transactions, file/device handles and resource lifetime | Existing Node/Rust/backend services remain authoritative; UI receives scoped results and references |
| Views and interaction | Drawing, hit testing, IME, focus, selection and unsubmitted control text | Web/Tauri remains the current carrier; reusable semantic drafts/history belong in their owning domains |

The first bounded backend slice is `createStudioWorldReadServices`: one host-owned saved-state reader supplies ordinary World queries, first-behavior context and member-reference inspection, including Lese and its CLI. Only equivalent captures that are still in flight share a detached, deeply frozen observation. Every invocation resolves the bound host path; publication rechecks its canonical target. A changed root, failed capture or completed read cannot leave a reusable cached result. Consumer cancellation remains local and grants no late result or author write.

Lese starts creation/member inspection concurrently and preserves creation-error precedence; entry/final World checks and proposal application still obtain fresh evidence. Commands, frozen builds, animation/audio directories and unrelated editors retain their own reads. This is Node backend ownership, not a Rust World rewrite or asynchronous WASM implementation. See [saved-read contracts](WORLD_PROJECTION.md#backend-saved-read-ownership) and [scoped evidence](test-results/world-snapshot-backend/README.md).

The source-layout path runs its two stateless Rust operations, `sceneSource.inspect` and `sceneSource.patch`, through an asynchronous Web Worker port. This removes those calls from the UI thread; mutable layout sessions, geometry/history/save state and other existing synchronous WASM domains keep their current execution location. Request/source/session identity, cancellation and late-result rejection remain mandatory. The [source worker boundary](#asynchronous-source-worker) is a bounded implementation slice, not a native World/build rewrite or complete GUI migration.

Portable contracts preserve declared values/effects, revisions, source coordinates, review/apply and unknown-outcome behavior. JS object brands, closures, DOM nodes, route names and WASM memory pointers are carrier details. A future host may use scoped handles internally; an arbitrary serialized handle or DTO never becomes write authority. Lese, GUI and CLI continue to use the same domain services and publishers. Backend movement alone adds no Lese grant; semantic changes require synchronized typed operations and tests.

## Scene and project editor boundaries

The editor runs a sequence of independent checks. The preview identifies a source, assembly review fixes the intended author edit, and the build host captures saved inputs. Running a build and inspecting a result each require their own identities.

| Operation | Portable decision | Host responsibility |
| --- | --- | --- |
| 2D preview | [Scene request and response model](../engine/scene-preview-model.mjs) checks draft ownership, actor identity, composition and selection. | Acquire the draft, retain images, draw, cancel old requests and navigate to the permitted source. |
| 3D preview | [3D preview model](../engine/scene3d-preview-model.mjs) captures a source token and builds an object index from the parsed scene. | Parse through Studio Core, render the viewport and handle gestures. Navigation only applies to the current document. |
| Project assembly | [Assembly editor](../engine/project-assembly-editor.mjs) handles ordered membership, entry selection, map references, reviewed source and receipt matching. | Keep the dialog session, show the exact source, dispatch a confirmed save once and reconcile an uncertain response by reading. |
| Runtime observations | [Build observations](../engine/project-build-observations.mjs) match the selected target, backend descriptor, build, snapshot, job and frozen members. | The build panel owns invalidation, polling, display and navigation. |

Returning from input-map creation may advance the World revision. The assembly editor checks the document type, original paths, member revisions and existing map before it restores the held draft. It keeps the original baseline, clears the old review and waits for the author to choose a map. An unchanged loaded assembly keeps its original bytes through review, including line endings and any byte order mark.

See the [module checks and workflow results](test-results/project-architecture/README.md).

## Which file owns an instance field?

The [Scene2D model](../engine/scene-model.mjs) inspects each definition once per observation. For a valid cast, [Rust](../crates/viento-studio-core/src/scene_fields.rs) receives the template's key mapping once per definition and the declared fields for each instance, including the distinction between absent and null images. It returns the owner and any mapped configuration key. The host keeps the original values and resolves ranges against the original text. Width and height can have different keys. An aggregate inherited size has only an approximate range.

Preview carries these labels in its source map. [Saved reads](../engine/world-scene-field.mjs) bind to one World revision, one scene, one stable occurrence and the revision of the contributing source. Neither route adds origin labels to the frozen plan. Registration recovery requires no new core. An earlier protocol-1 module can still plan scenes. The new read needs its own capability and fails explicitly when it is missing.

### Which instances follow a shared change?

The [usage query](../engine/scene-projection-uses.mjs) resolves ordinary scenes against one saved World. It reads the actual declarations, shares definition checks across scenes and asks the same Rust field resolver that serves the inspector. A registration link alone cannot prove that a scene still uses a default. The query returns a bounded list of inherited configuration keys per occurrence and reports incomplete coverage. No draft text or editing instructions enter the list.

The [receipt check](../engine/projection-uses-receipt.mjs) ties every row to a registered scene and revision before the UI or Lese sees it. A mapped scalar can expose a `configurationId`. A unique current binding links that ID to a World property path, even if two fields share a translated label. The Lese CLI can pin a separate default-scope read to the same revision. Discovering a path grants no additional access.

The [form](../engine/projection-draft.mjs) compares the last read, local draft and latest saved values by field. It keeps disjoint changes and presents divergent edits for an explicit choice. Both the projection form and scalar editor intersect the reviewed fields with the [same instance list](../web/modules/projection-impact.js). A new edit retires the old lookup. A revision conflict cancels approval. Other incomplete reads remain visibly uncertain. Save uses the existing revision-checked write path. [Evidence](test-results/projection-impact/README.md) includes a second editor saving between preview and confirmation.

The full form can keep a shared edit while the author gives one instance an exception. The [field visit](../engine/editor-scene-field.mjs) checks the scene, instance, projection, inherited field and saved source. An inherited configuration key alone is ambiguous when two fields share a key. The same Rust field preview and source editor handle both this route and the scene inspector. The preview does not carry permission to save.

[Navigation](../web/modules/projection-return.js) retains the form in this window, cancels its approval and yields to the scene draft. The [return handle](../engine/editor-projection-return.mjs) tracks one accepted editor session. A save can replace the index only through that scene's own confirmed refresh. Undo can leave the same session clean without a write. Return reads World again, merges the form and requests a new preview when possible. An unrelated workspace replacement or loss of access leaves a copyable draft. No session is persisted or passed to Lese. [Checks and limits](test-results/projection-return/README.md).

### Editing a declaration through the inspector

[Rust](../crates/viento-studio-core/src/scene_field_edit.rs) locates one declaration by stable instance ID, checks its shape and edits only the selected member. `sceneSource.editActorField` has an independent version probe. A protocol-1 core without the export can continue serving the domains it supports. Ordinary saved queries, the CLI and Lese share [one preview](../engine/world-scene-field.mjs). It hashes the original and proposed bytes and resolves the candidate with the same projection and scene resolver. Only the scene declaration changes.

The [editor visit](../engine/editor-scene-field.mjs) binds a preview to one input, actor and editor session. Applying reproduces the edit from the original source and rechecks the World. For a different document the dependency check runs after the source read and before selection. The active source keeps its native undo history when it already matches. The modal closes only for a current handoff. The text control accepts one native replacement, with no fallback retry. Saving remains an independent document action. The [control scope](LESELANG_CONTROL.md#preview-one-instance-edit) has no draft or save port.

Saving clears the dirty flag before indexing finishes. An author can reopen the saved scene in that interval. The mounted build panel listens for editor activity, so its controls become available when indexing ends. A change in availability alone keeps the preview and selected field button in place. [Local verification](test-results/scene-field-edit/README.md) covers this ordering and the resulting project.

## Scene preview image ownership

The portable image-resource owner separates decoded preview-image ownership from layout rendering. `engine/scene-preview-image-resources.mjs` owns opaque drawables through independent leases and an injected disposer; it imports no DOM, image decoder, filesystem or execution backend. `web/modules/scene-preview-image-resources.js` binds those leases to the exact `previewId`, `snapshotId`, scene UUID and source revision, and supplies browser canvas cleanup. Missing source revision is represented explicitly as `null`; conflicting available revisions are rejected.

A preview adopts its decoded images once. Opening a layout retains a temporary handoff lease before any asynchronous source acquisition, and the receiving editor retains its own lease before its first await. Saved Scene2D layout, unsaved-source layout, single-instance recipe layout and batch recipe layout all use this boundary. Each consumer receives an independent shallow Map containing the same drawables and treats their pixels as read-only. Releasing or replacing the parent, a handoff or one editor cannot clear another live consumer's pixels. The final release disposes each distinct drawable once; cancellation, stale openings, failed creation and renderer cleanup failures still release owned resources.

The owner bounds metadata to **128 image entries and 256 active references**. These are ownership limits, not increased scene or texture limits. `describe()` returns bounded lifecycle/provenance metadata without pixels or source text. The current WeakSet brand is a carrier-local identity check, not a portable permission or serializable authority. No completed image cache or cross-snapshot reuse is introduced. Direct callers without a resource port retain the old independent-copy behavior through one browser adapter; a supplied invalid, mismatched or released port fails instead of falling back to copying.

Image fetching, browser decoding, resampling and Canvas2D rendering retain their existing owners. The decoded target budget remains **16M pixels**, with the existing **32MiB per-canvas tint cache**. This slice removes redundant layout-image cloning; it does not move decoding or tinting into Rust or the source worker, establish a peak-memory reduction, or demonstrate native GPU execution. Author files, resource UUIDs, source revisions, Save and Lese contracts are unchanged. See [author handoffs](SCENE_AUTHORING.md#preview-image-handoffs) and [scoped evidence](test-results/scene-preview-image-resources/README.md).

## Native JSON source-location domain

A bounded, stateless `jsonSource.locate` operation now lives in the shared Rust core. Its pure request/receipt contract, synchronous JS carrier and host-owned saved source query remain separate modules. Native `viento-core` and WASM execute the same implementation, without a filesystem, World object store, renderer, callback registry or persistent source cache inside the core. The independent capability probe is additive to ABI 1; loading an older core does not disable its other domains.

The operation admits 128 KiB of UTF-8 source and 64 queries, with the existing depth-64/node-100,000 scanner budgets. Each Pointer is bounded to 1,024 UTF-16 units. Decoded Pointer segments cross the ABI as UTF-16 unit arrays, so escaped lone-surrogate keys remain addressable. Source is a valid Unicode string; literal isolated surrogates are rejected rather than replaced. Results contain original UTF-16 token offsets, a resolved Pointer and `exact`; a missing target may resolve to its nearest existing container. Numbers are never converted to floats or serialized back into author text. Invalid syntax and duplicate decoded keys produce no partial result.

`object.locate` uses the same fenced, content-hashed snapshot as ordinary World queries. HTTP, CLI and `studio.object.source_location` share this service and return World/object/source revisions with the range. Lese checks the frozen entry identities and final World revision, returns complete JSON within its scalar budget, and grants no new author effects. Cancellation retires a Lese consumer; this synchronous core call is not a new interruptible worker.

Saved build-plan and backend diagnostics use a document-batched range adapter. It preserves generic JS source indexing for larger sources, unsupported Pointer representations or a core without the new capability. After a native call is admitted, carrier failure is observable and is not retried through JS. Invalid/ambiguous source has no navigable range. Dirty-source/recipe preview, semantic parsing, build planning and author publication keep their existing owners.

A local twelve-case profile found the warm WASM bridge slower than generic JS indexing in every case. This slice establishes shared native semantics and source conformance, not a latency, RSS, GPU or project-capacity improvement. Native timing samples used a debug core binary and include pipe/process costs; WASM used a release build. See [World usage](WORLD_PROJECTION.md#saved-json-source-locations) and [scoped evidence](test-results/native-json-source-query/README.md).

## Source workspaces

A Linux editor window owns one target. [The desktop host](../src-tauri/src/desktop_host.rs) distinguishes a locked Viento workspace, a [source folder](SOURCE_WORKSPACE.md) and an existing [Godot project](GODOT_PROJECT_PREVIEW.md). Only the locked workspace has the workspace export bridge. All three share session authentication, settings and shutdown.

| Layer | Shared responsibility | Extension point |
| --- | --- | --- |
| [Drafts and matching](../engine/source-workspace.mjs) | Track revisions, match literal text, apply selected spans and compute changed regions. The [contract](../engine/source-contract.mjs) checks indices and limits. The [text model](../engine/source-text.mjs) preserves the UTF-8 signature and line endings. | An indexed list, a snapshot ID and text. This layer has no DOM, host path or engine dependency. |
| [Session](../scripts/lib/source-workspace.mjs) | Own one review, prepared save, receipt, previous versions and pending operations. A refresh retires the old file index, even if its digest repeats. | A store supplies inspect, read, review, publish and recovery. An optional task owner can consume a review and keep the same file index. |
| [Language services](../scripts/lib/source-language.mjs) | Bind a query and draft overlay to one review. Validate locations and edits, recheck the index, retire stale requests and drain each provider. | The [portable interface](../engine/source-language.mjs) accepts a document set and an action. [Node composition](../scripts/adapters/node-languages.mjs) supplies built-ins, an optional compiler worker and standard I/O servers. The [panel](../web/source-workspace/language.js) hands off to the existing navigator and editor. |
| [Filesystem](../scripts/adapters/node-source-index.mjs) | Walk the selected tree, capture byte digests, check a proposed overlay and verify reads. | A policy classifies files, filters entries and derives metadata. The [folder policy](../scripts/adapters/node-source-folder.mjs) has no engine requirements. A [Godot policy](../scripts/adapters/node-godot-project-source.mjs) checks configuration, scene UIDs and the entry point. |
| [Host API](../scripts/lib/source-server.mjs) | Authenticate one local session and serve a fixed list of Studio assets. The [CLI](../scripts/lib/source-cli.mjs) and browser reach the same host commands. | Hosts supply a route prefix, frame and explicit additional commands. A folder registers no job, output or execution port. |
| [Source UI](../web/source-workspace/shell.js) | Share [navigation](../web/source-workspace/view.js), [editor tabs](../web/source-workspace/edit.js), [search selection](../web/source-workspace/search.js) and [review](../web/source-workspace/review.js). | Each host provides file groups, syntax and initial selection. The [Godot extension](../web/godot-preview/app.js) mounts its own entry, configuration, diagnostics, trust prompt and optional save-and-run action. |

The [search service](../scripts/lib/source-search.mjs) verifies indexed bytes before overlaying drafts. A result digest covers the query, snapshot, draft hashes and ordered match table. The host replays the selection, then reviews the entire proposed set against one index. A delayed navigation can reveal a line without taking focus away from a newer search.

The [text model](../engine/source-text.mjs) joins independently edited spans without merging adjacent CR and LF breaks. The [editor](../web/source-workspace/edit.js) records only the tabs touched by a formatting or replacement action for undo. An unresolved save retains its submitted tabs until the author verifies the receipt or compares with disk. A language result belongs to its reviewed file index and draft revision.

The [comparison model](../engine/source-workspace.mjs) maps open tabs onto a new index by relative path. It keeps the original tab set live until the author confirms and a second inspection matches the displayed snapshot and the draft revision. Rebinding uses the new review ID. A comparison neither publishes a file nor starts a task. The [review dialog](../web/source-workspace/review.js) and [CLI](../scripts/lib/source-cli.mjs) use the same line ending summary, independent of the normalized text diff.

The [Linux writer](../scripts/adapters/node-source-store.mjs) holds a directory lock and [pinned file descriptors](../scripts/adapters/node-source-io.mjs). A file commits by rename. A batch flushes staged versions and backups before publishing a private [recovery record](../scripts/adapters/node-source-journal.mjs). External readers can observe individual renames. Failure triggers reverse restoration or explicit recovery. Closing drains admitted operations. A lost reply leads to receipt inspection, never another submission.

[Typed Lese operations](../engine/leselang-source.mjs) bind one naming profile per host. The [dispatcher](../scripts/lib/leselang-source-control.mjs) serializes observations. Saved file, search and [language reads](LESELANG_CONTROL.md#inspect-a-language-result) have independent grants and separate opt-in proposals. Host code owns path selection, saving and recovery. See [folder grants](LESELANG_CONTROL.md#inspect-a-source-folder) and [module boundary tests](../scripts/tests/project-module-boundaries.test.mjs).

## Existing engine projects

The [Godot preview service](../scripts/lib/godot-preview-service.mjs) extends the source session. The [project model](../engine/godot-project-preview.mjs) resolves the main scene against a proposed set of changes. The [runner](../scripts/backends/godot4-native-project.mjs) owns executable arguments and temporary copies. The host retains native paths. Only an acknowledged save that accounts for all dirty files can trigger a requested rerun. Admitting a job rotates the review ID without invalidating an in-flight read of that same index.

The [Godot server](../scripts/lib/godot-preview-server.mjs) preserves its public route and error names. Its [task reads](LESELANG_CONTROL.md#read-an-existing-project-preview), [selected file](LESELANG_CONTROL.md#suggest-a-godot-source-change) and [saved search](LESELANG_CONTROL.md#search-a-godot-project-and-propose-replacements) share one worker slot. Task retention and process supervision are shared with Build. Generated runtime events, World loading, metadata writes and build registration keep their own entry points.

## Editor inspection and HTTP dispatch

For a scene panel, follow the audio usage example from [browser query](../web/modules/app-scene-inspection.js) through [HTTP declaration](../scripts/lib/scene-inspection-http.mjs) to [domain service](../scripts/lib/scene-audio-usage-service.mjs). The panel may request a read. The domain validates its input and owns the result. Only a separate reviewed command can change author data.

| Change | Owner | Keep local to that owner |
| --- | --- | --- |
| Add a read for an editor panel | [Editor inspection host](../scripts/lib/editor-inspection-host.mjs) | Bind one service to the existing reader. Preserve availability checks, including the creation flags from the authoring host. |
| Share a saved-state operation with CLI and Lese | [Studio read host](../scripts/lib/studio-world-read-services.mjs) | Bind the domain service once. Pass explicit typed controls to the trusted host. [Review the permissions and worker contract](LESELANG_CONTROL.md#coverage-and-control-gaps). |
| Change one inspection endpoint | [Inspection declarations](../scripts/lib/scene-inspection-http.mjs) | Use its contract path, method, service port, origin requirement and diagnostic names. A read with a POST body retains the editor's write admission rules. |
| Change an editor command or task read | [Scene](../scripts/lib/scene-editor-http.mjs), [build](../scripts/lib/project-build-http.mjs), [World](../scripts/lib/world-http-routes.mjs), [Lese](../scripts/lib/leselang-http-routes.mjs) or [film](../scripts/lib/film-http-routes.mjs) | Map the request, cancellation and reply to the existing service. Keep the host and request out of module state. |
| Add an HTTP family | [Route table](../scripts/lib/http-route-table.mjs) and [router](../scripts/lib/doc-server-routes.mjs) | Declare all methods for a path in one group. Check the new family's admission, media types and locality explicitly. Registration rejects duplicate paths. |
| Change headers or write a response | [JSON responses](../scripts/lib/http-response.mjs) and [files](../scripts/lib/http-files.mjs) | Attach each request's trace at the response boundary. Preserve the service result even if it is frozen or reused. |

The [snapshot reader](../scripts/lib/world-snapshot-reader.mjs) belongs to one host with one workspace and capture policy. Concurrent checks can join an active read of the same resolved root. The reader detaches and freezes the data, rechecks the root before returning it and drops the pending entry on success or failure. A later call reads again. Keep writes, build freezes, locks and draft revisions on their [own paths](#snapshot-and-capture-ownership).

To verify a change, add an independent sample to the [panel fixture](../scripts/tests/helpers/inspection-fixture.mjs) and cover the request in the [HTTP contracts](../scripts/tests/scene-inspection-http.test.mjs). Check [the short feedback loop](TESTING.md#check-editor-inspection-changes) before running the browser workflow and the application gate.

## Snapshot and capture ownership

Use the smallest entry that owns the operation. Query and execution adapters both consume saved data. A read should not need to discover an executable.

| Change | Start here | Invariant |
| --- | --- | --- |
| Read source, projection and registration order | [World snapshot](../scripts/adapters/node-world-snapshot.mjs) | One fenced read. Use `readWorldWithRegistry` only when registration order matters. |
| Add a World query or inspect available actions | [World query host](../scripts/adapters/node-world-projection.mjs) | Validate the query before sharing any read. Preserve locality and source revision checks. |
| Validate a draft before asynchronous work | [Scene draft request](../engine/scene-draft-request.mjs) | Pin the scene ID, original source revision, relative path and exact text before yielding to a previous preview or the planner. |
| Check the selected build target | [Build selection](../scripts/adapters/node-build-selection.mjs) | Compare the entire saved selection against the current registration. |
| Read a bounded file, hash bytes or report a build error | [Build files](../scripts/adapters/node-build-files.mjs) | No workspace import or core initialization. |
| Capture or preview a scene | [Build entry](../scripts/adapters/node-build-snapshot.mjs) and [capture implementation](../scripts/adapters/node-build-capture.mjs) | Validate requests at the entry. Author builds use saved bytes. A draft belongs only to a preview. |
| Restore a completed build | [Frozen reader](../scripts/adapters/node-frozen-project.mjs) | Check record, snapshot and backend identity. Recompute the plan with the validators in a fresh host. No author folder is needed. |

Older generators still import the file helpers through the build entry. Several generators include their source bytes in their identity. Keep their files intact when changing the shared loader. New file-only consumers should import the narrow module directly.

The host that needs a native declaration validator loads it. [World commands](../scripts/adapters/node-world-commands.mjs) do so for audio, animation and physics creation. Their recovery readers load validators independently. Capture and reopening can run in separate processes. A warm editor can conceal a missing initialization, so exercise a fresh process for each entry. See the [measured dependency changes and cold checks](test-results/snapshot-boundaries/README.md).

## Build command and task read ownership

| Question | Entry point |
| --- | --- |
| Which fields may an action accept? | [Build request contract](../engine/project-build-request.mjs) |
| What can change while the host awaits a tool? | [Capture and bind a run](../engine/project-build-run.mjs) |
| Which service owns the saved document? | [Document router](../scripts/lib/project-build-documents.mjs) |
| Who may start, cancel, close or switch jobs? | [Build coordinator](../scripts/lib/project-build-service.mjs) |
| Which job can a view inspect? | [Detached reads](../engine/project-build-reads.mjs) and [automation adapter](../scripts/lib/project-task-reader.mjs) |

Each general action has one field definition. Case, suite, physics replay, physics case and assembly requests derive their list, load and save shapes from their family. The router calls the corresponding storage service. Its caller tracks pending operations until close. The dedicated scene-authoring and progress routes still check their own contracts.

Capture validated values **before** the first asynchronous tool read. After the host resolves the frozen build, bind replay and case inputs to its actual scene, snapshot, backend capabilities and platform. The coordinator rechecks ownership before allocating a controller. A draft displayed in the editor cannot reserve execution.

The read adapter gets a synchronous snapshot of the current job, prior plan and closed flag. A single comparison never mixes two owners. A status poll requesting only the output reference skips both streams. Bounded pages remain a separate request. Existing Lese task operations keep their names, permissions and receipts. [Regression evidence](test-results/build-service/README.md) includes the saved-assembly and case routes.

The [host](../engine/build-scene-changes.mjs) fingerprints the last successful assembly and its members. It counts the scene's path once, even where that path is repeated in actor locations. Referenced document paths still matter. [Rust](../crates/viento-studio-core/src/scene_changes.rs) matches stable IDs, compares ordered sections and validates the full receipt before serving a [bounded page](LESELANG_CONTROL.md#compare-saved-scene-inputs). Only consecutive plans for the same owner can pair. The receipt omits paths and fingerprints. The [editor handoff](../engine/build-scene-review.mjs) checks the live selection, registration and source bytes separately. A comparison grants no write authority.

The [browser playtest and progress drivers](../scripts/tests/helpers/build-workflow-inputs.mjs) fingerprint the same [panel files](../scripts/tests/helpers/build-panel-sources.mjs) as the translation tests, plus the host and control code they exercise. Add a moved panel to that one list. The [staged desktop checks](TESTING.md#staged-linux-build-and-run) independently compare the entire prepared runtime with the source before and after a session.

## Task output transport and read-only control

The editor wires [a task reader](../scripts/lib/project-task-reader.mjs) to seven read methods on the build service. The [Lese task scope](../scripts/lib/leselang-task-service.mjs) validates its nine typed operations against that reader and rechecks the task identity on completion. The shared control service admits a single request and owns VM disposal. Cancelling an inspection releases that request while the build continues.

The task-output service separates raw build-task output from the status DTO. The existing `/api/project-build` status remains unchanged by default; `?raw=0` removes only `job.logs` and `job.events` before cloning and adds an explicit output-reference marker. Catalogs, diagnostics, tool state and complete domain observations retain their current contracts. This is not a complete job-summary or runtime-observation delta protocol.

`engine/project-job-output.mjs` captures a synchronous, detached page from the host's current exact job. `GET /api/project-build?output=1&jobId=...&logAfter=...&eventAfter=...` uses absolute UTF-16 log offsets and accepted raw-event counts. It preserves the existing 32,768-code-unit / 128-record tails and reports retention gaps explicitly, including suite member resets. An enabled log page accepts 2–32,768 code units, or zero to disable that stream; event pages accept 0–128 records. Disabled streams do not advance their cursors. Each portable output DTO, including its metadata, fits 1 MiB when serialized as UTF-8 JSON, returning an event prefix when needed. The HTTP success envelope and headers add transport overhead; this is not a bound on the complete wire response or process memory. Future cursors, a missing/replaced job and an oversized individual event fail explicitly. Repeated cursors are stateless reads.

The browser output controller owns one in-flight read and bounded display buffers, independently of execution controls. Build-tab visibility requests event deltas for the existing behavior list; logs are requested only while raw details are open. Same-owner ranges merge without duplicates. New retention floors evict old view data; dialog, backend, target and job changes retire late results. Unchanged data keeps existing log/behavior nodes. Legacy full status payloads remain supported without silently retrying a failed compact request as a full read.

The [Lese host-task scope](LESELANG_CONTROL.md#host-task-read-scope) exposes twelve typed reads under `studio.task.read`. They cover current task identity, summary, logs, diagnostic details and indices, diagnostic comparisons and source groups, playtest, standalone and progress results, and saved scene comparisons. A run checks the job on entry and again before returning. Output can advance while the same job remains active. A replacement invalidates the read. This service needs no World capture and grants no ability to run a build or publish changes. See the [workflow](PROJECT_WORKFLOW.md#observe-build-task-output) and the [initial task evidence](test-results/project-job-output/README.md).

<a id="数据权威与生命周期"></a>
## Data authority and lifecycle

New v3 projects declare types/layout in `workspace.json`, normally `documents/`, `templates/`, `metadata/`, `assets/`. v1/v2 read/save compatibility does not automatically rename or rearrange content.

| Data | Authority and retention |
| --- | --- |
| Document content | Original source owns headings/fields/narrative/scene declarations; layout/index/World properties are projections |
| Identity/relations/resources | `metadata/` owns stable UUIDs, logical paths, types, ownership/references and resource-purpose bindings; names/paths are not identity |
| Types/starters | Complete copies at project creation, then project-owned; template changes do not rewrite old source |
| Asset bytes | Registration/logical storage; author references use relative logical paths or `asset:<UUID>`; external local bindings stay in `.viento/local.json` |
| Derived files | Managed normalization/index in `.viento/cache/`; Android indexes live; neither is author authority |
| Recovery | `.viento/world-transactions/` and related intent/recovery records protect consistency, are not disposable cache; active writes block inconsistent reads/exports |
| Build output | Outside source and real asset roots, normally application cache; retains frozen inputs, bytes, tool identity and sessions |
| Local preferences/drafts | Separate from the project; Android recovery draft is not backup and does not automatically enter migration |

Character background belongs to its source or explicit `part-of` child; shared stories may have multiple owners. Do not add a competing writable property database.

`scripts/lib/workspace-layout.json` defines defaults; `project-templates.json` defines starter packages. Native desktop/mobile creation copies type/template definitions plus versions/digests. Existing projects open without the original package. These are document templates, not executable project plugins or a package-upgrade framework. See [generic projects](GENERIC_PROJECTS.md), [layout](WORKSPACE_LAYOUT.md).

### Export after an interrupted write

The export service checks the World transaction state before publishing a package. On `world_recovery_required` the [export dialog](../web/modules/app-export.js) receives only a navigation option from [Studio assembly](../web/modules/app-studio-assembly.js). The [World panel](../web/modules/app-world-browser.js) checks current host support and reads the project again. Recovery still requires an explicit command there. The author starts any subsequent export. See [the two-game check](test-results/portable-author-games/README.md).

## Independent player progress

`engine/game-progress.mjs` owns bounded profiles, exact game/assembly/slot/content identity, selected scalar keys, canonical envelope integrity, inspection states and save proposals. It receives a digest port and owns no paths, processes, author World or runtime ledger. `scripts/adapters/node-game-progress.mjs` selects the persistent application `dataRoot/game-progress/<gameId>/<assemblyId>/<slotId>/progress.json`; content compatibility is checked inside the record. Native hosts can replace this IO adapter while preserving the domain contract.

The Node store publishes one fresh local proposal under a cooperating-process lock and exact raw-byte revision CAS. Private 0600 candidate/lock files, file sync, guarded rename and directory sync preserve the committed record through tested failures. Publication is a distinct boundary: pre-publication cancellation refuses the write, while uncertain publication or late cancellation returns unknown and requires rereading. Dispatched proposals never replay. Physical and link checks reject observed ownership changes. The [Node journal](../scripts/adapters/node-game-progress-journal.mjs) seals a private v2 lock after candidate sync when Linux `/usr/bin/flock` provides an exclusive lease. The save envelope stays at v1. A [recovery review](GAME_PROGRESS.md#recover-an-interrupted-save) checks directory, files, profile and exact bytes. Explicit application reacquires the lease and revalidates the decision. It either publishes that candidate or acknowledges the existing commit without rewriting it. Live, unverified and unsupported locks and orphan files remain protected. Filesystem/power-loss guarantees beyond the tested Linux host are not inferred.

The [storage CLI](GAME_PROGRESS.md#cli) exposes direct review and apply. The separate six-read Lese registry receives detached snapshots only when the trusted document service or the Lese CLI binds a profile, data root and `studio.progress.read` grant. Lese can inspect a redacted recovery decision without applying it. The 32 saved-World operations and the task reads retain their separate scopes. [Storage evidence](test-results/game-progress-storage/README.md) records this boundary.

### Hosted Godot progress

The [runtime selector](../engine/game-progress-runtime.mjs) defines `project.progress-port` protocol 1. Given a frozen assembly, the current accepted visit and an exact state revision, it verifies game, assembly, scene and binding identity, then selects the profile's keys from observed shared state. It has no filesystem, transport or rendering dependency.

The [Node run host](../scripts/adapters/node-project-build.mjs) accepts a trusted `gameProgress` option for an interactive Godot assembly. A [run-scoped service](../scripts/lib/game-progress-runtime-service.mjs) binds one loopback endpoint and a fresh bearer token to one slot. The adapter clears inherited progress variables and passes a fresh grant only to the authorized run. The generated files carry game and assembly identity, while slot selection and credentials stay with the host. A save request identifies the visit, scene, behavior binding, instance, object and state revision. The host waits briefly for the event reader to observe that exact state, derives the entries and calls the same store's review and apply operations. The caller supplies no save payload or path.

Adapter 0.50.0 wraps the existing Godot project layers with a [visit-bound port](../scripts/backends/godot4/progress-runtime.gd) and [transport](../scripts/backends/godot4/progress-transport.gd). The port defaults to disabled. The transport uses `load` for the initial snapshot and the selected key names. A behavior can check `matches_profile(content_version, keys)` before enabling writes, even for a missing slot. A host that omits the selection cannot pass that check. The reference game validates its own crystal identities and health range, derives score and gate state, and uses the normal project menu and retry overlay. The host never interprets game-specific fields. A diagnostic `inspect` reads current storage without changing that snapshot or the expected write revision. The session ledger still begins at revision zero. Explicit behavior writes restore selected values through ordinary session events. Transport processing continues during pause without enabling gameplay. The current visit and requesting behavior own the receipt.

Storage and process completion can differ. A client disconnect can leave publication in flight. The host consumes each request ID once, accepts only one write at a time and advances its expected storage revision only after a confirmed save. An uncertain publication blocks further writes in that run. On shutdown the host retires runtime access, closes the service and retains terminal receipts in the session record before removing the temporary project. [Usage](GAME_PROGRESS.md#run-a-godot-project-with-progress) and [runtime evidence](test-results/game-progress-runtime/README.md) cover the hosted route. The [reference game menu](test-results/topdown-progress/README.md) runs with an explicit CLI grant. A Studio Run grant, standalone persistence, executable recovery and a replacement native host remain open.

<a id="文档编辑与宿主存储"></a>
## Document editing and host storage

Desktop launches bundled Node via `scripts/desktop-server.mjs` on a random loopback port, guarded by per-start cookie, Host, and Origin. Browser editing uses `scripts/ops/site.mjs`; the separate browsing service exposes no source/config writes or build operations.

```text
Manifest + source + registration → normalization/static index → readers/lists
Source/section/field draft → document-store → Node or Android Rust storage
  → revision checks + atomic write/registration → view refresh
```

Editable prefixes come from validated definitions. Static `data/index.json` and live `/api/index` are different read routes sharing source/registration constraints. Save success and index refresh success are independent: retain a successful save if refresh fails, allow refresh retry. Conflicts preserve draft; field edits replace only provable source ranges.

Android `mobile/platform.mjs` passes workspace UUID/logical path to `mobile_storage`; Rust verifies SHA-256 revision, directory scope, shared lock, atomic replacement. Creation has persistent intent and refuses recovery over different existing bytes. This grants no automatic mobile World/media/build support. Desktop close checks unsaved drafts and can retain an editor when returning to library; Android keeps per-project local WebView recovery drafts. See [desktop](../desktop/README.md), [mobile](../mobile/README.md).

### Project lifecycle and editor views

Each page owns one [project lifecycle](../engine/editor-lifecycle.mjs). Concurrent calls to `initApp` share the first startup promise and feature selection. Once mounted, an editor can refresh the project or retry a failed index read without registering its modules and event listeners again.

1. A capability probe may supersede an older probe. Only the current response can change the enabled tools. A cancelled request stops before the health fallback.
2. The lifecycle checks the incoming workspace, document types and edited source before committing a replacement. A new draft keeps its selected type. An index that would remove it leaves the previous workspace and draft in place.
3. The host installs the project, rows, source lookups and edit selection together. Only then does it notify modules. If an observer starts a newer refresh, the older one stops before redrawing. A project switch clears the previous filter and preview. Template caches and authored category labels belong to one accepted index.
4. The [editor view model](../engine/editor-view.mjs) derives controls, input modes and busy states without passing document text to the renderer. The [web view](../web/modules/app-editor-view.js) updates controls in place. [Page events](../web/modules/app-editor-events.js) route interactions to the current session and guard unsaved work on exit.

The [mobile entry point](../mobile/editor.js) waits for startup and recovery before writing its per-project draft. Returning to the library before that point leaves the recovery copy in storage. A page restored from the browser cache can keep saving its draft. A discarded page cannot publish late recovery results.

See [module assembly](STUDIO_MODULES.md#view-ports-and-diagnostics) and [lifecycle checks](test-results/lifecycle-architecture/README.md).

### Editor modes, activity and source identity

The [mode coordinator](../engine/editor-mode.mjs) owns intent order per editor. A late capability response may refresh available actions. Only the current intent can change the selected mode, leave an edit session or store a preference. [The browser adapter](../web/modules/app-editor-mode.js) handles the query string, preference and optional history effects. [Shortcut dispatch](../web/modules/app-editor-shortcuts.js) selects an existing action. [Save feedback](../web/modules/app-editor-save-feedback.js) translates its result. Neither owns a write.

[Session activity](../engine/editor-session.mjs) resolves read and write state. The owner of an active World, film or automation action can exclude its own lock when checking for competing work. Outstanding reads remain visible. Build and World share the World writer.

The [Lese context](../engine/editor-control-context.mjs) uses the editor generation, document, input, draft and grant observations to identify a source. A repaint keeps that identity. Input replacement counts only while the editor owns an active or newly created draft. A passive preview may arrive during the initial catalog request without revoking its result. A normal edit followed by undo invalidates an earlier proposal even if the final text matches. A direct textarea change is also checked against the current draft at dispatch. This local identity is useful for rejecting stale interactions. Persistent writes still require the host's exact source revision and existing transaction checks.

See [where to add a tool](STUDIO_MODULES.md#source-tools-and-page-actions), the [browser and session regression](test-results/editor-host-boundaries/README.md) and the [delayed preview reproduction](test-results/scene-service-boundaries/README.md#delayed-preview-while-opening-lese).

### Opening an existing document

A directory preview can show indexed text while the source loads. **Edit** always requests the file again. The [source coordinator](../engine/editor-source.mjs) checks the project generation, editor session, selected row and source path before accepting a reply. Replacing a row releases the waiting editor even when the path is unchanged and the old request has not finished. A late reply cannot unlock the next read or change its status.

The [source cache](../engine/editor-source-cache.mjs) keeps exact author text with the revision from the same read. Empty text is valid. The display fallback and the catalog timestamp cannot authorize a save. The coordinator installs the text and baseline before the [source view](../web/modules/app-editor-source.js) gives the editor focus. Typing from the first focus event therefore belongs to the new draft.

**Reload** in a save conflict checks the original draft and the latest file revision before replacing any input. A cancelled or superseded reload keeps the draft. A successful reload installs the accepted text for display on exit, even on the first conflict. Normal reads leave structured document cards intact. A confirmed creation publishes its own directory row, count and cards before the index refresh starts. Navigation uses its own read channel and checks the same reply format before selecting a range.

See [source lifecycle checks](test-results/editor-source/README.md) for the browser workflow and controlled late responses.

### Scene tools and the source editor

Scene tools can inspect source, select a field or propose a draft change. The [module bindings](../engine/editor-module-ports.mjs) give each tool only the callbacks for its job. The read-only 3D preview receives a path, text and a token. [Navigation](../engine/editor-scene-navigation.mjs) recalculates the UTF-16 range from the selected instance and checks the editor again before moving focus. A 3D authoring tool also needs the revisions of the saved baseline and the live draft.

1. [Source selection](../engine/editor-workspace.mjs) checks the active row, registered path and input mode. Behavior, physics, animation, audio and script tools read that selection through their [source ports](../engine/editor-source-ports.mjs). The [scene source](../engine/editor-scene-source.mjs) also tracks the project, catalog generation, editing session, original version and exact text. A replacement can invalidate an in-flight review even at the same path with identical bytes.
2. The [operation coordinator](../engine/editor-scene-operations.mjs) captures plain 2D requests before the first asynchronous read. The layout tool requires a dirty source and may dispatch worker tasks. The eight composition operations can start from a clean recipe. Each of the nine 3D operations checks its own issued proposal before inspecting it. The coordinator verifies ownership after hashing, after domain preparation and after asking the originating view whether the review is still active.
3. The [editor adapter](../web/modules/app-editor-scene.js) replaces text in memory, restores selection and both scroll offsets, and refreshes the dirty state. A later focus request is valid only for the resulting draft. Ordinary **Save** still checks the original version. A new [script or composition](../engine/editor-scene-creation.mjs) goes through the normal creation flow.

The [behavior script handoff](../engine/editor-scene-script.mjs) retains one draft in memory during a trip to the script editor. A return ticket identifies the original workspace, source, saved version and selection. A changed baseline or a newer draft blocks restoration. A script save receipt only informs the return workflow. The receipt cannot issue a second save.

See the [scene tool checks](test-results/editor-scene/README.md) for the browser workflows, concurrent edits and limitations.

### Document creation and input modes

The [creation coordinator](../engine/editor-creation.mjs) opens a single draft for **New**, recovery and prepared scripts, input maps and scene compositions. Each tool checks its proposal before handing it over. A generated draft starts with an empty baseline and stays unsaved until the author chooses **Save**. The [form](../web/modules/app-document-create.js) displays the type and path, remembers a preference and handles focus. The existing [save coordinator](../engine/editor-save.mjs) owns writes and conflict handling.

- [Creation paths](../engine/editor-creation-paths.mjs) resolve the type against the current project. An explicit type tab takes precedence over the selected document and the saved preference. The editor checks the UTF-8 length with the implied extension while the author types. It appends the extension to the visible path at save time. Projects without a type registry retain their historical directories.
- [Templates](../engine/editor-templates.mjs) can supply inline text or a file. The cache belongs to one accepted index and includes successful empty reads. A failed read leaves a blank draft with a warning and can be retried. A refresh restarts a pending read only for the same untouched creation session. The previous reader preview never becomes the recovery draft.
- [Input modes](../engine/editor-input.mjs) keep source, paragraph and field edits in one session. A field response must still match the session, path, type, input mode and source. Changing the target of a field draft brings its current text back to source and leaves focus in the path box. The [input view](../web/modules/app-editor-input.js) owns the controls, labels, selection and media insertion. The [source draft](../engine/source-draft.mjs) preserves original line endings across those controls.

See the [creation and reopening checks](test-results/editor-creation/README.md).

### Catalog retry and recent errors

The [project lifecycle](../engine/editor-lifecycle.mjs) decides which read may publish. The [index view](../web/modules/app-index-load.js) presents loading, failure and recovery. After a normal retry fails, **Clear cache and retry** adds a cache-busting query parameter to each candidate URL for that read. It leaves stored projects, drafts and the source cache intact. A second click during a pending retry cannot start another read.

The [request module](../engine/editor-request-errors.mjs) interprets status codes, retry delays and service messages for both request adapters and the editor. The [diagnostic history](../engine/editor-diagnostics.mjs) keeps up to 12 recent groups. Repeated service codes share one row. Its message, status and request ID all come from the latest occurrence. Counts, three recent times and three source labels retain context.

The [error panel](../web/modules/app-editor-diagnostics.js) and [page labels](../web/modules/app-editor-labels.js) redraw independently of request execution. Filter IDs distinguish service codes, HTTP statuses and untagged errors across languages. Removing the last match releases that filter. A successful refresh of the same project keeps the history. Switching projects clears it.

See the [retry and diagnostic checks](test-results/editor-diagnostics/README.md).

### Document directory and presentation

The accepted index supplies the same row objects to the editor and the [document catalog](../engine/document-catalog.mjs). The catalog derives groups, type counts and searchable text from that snapshot. A new workspace or row array retires its query cache. A match in a nested document surfaces every reachable top-level owner. Either end of an explicit ownership link is enough to navigate both ways. Missing parents and isolated cycles keep a visible entry.

The [directory](../web/modules/app-document-directory.js) coordinates text composition, tabs and selection. The [list](../web/modules/app-document-list.js) draws up to 120 top-level rows per batch, including their child links. A new filter cancels unfinished batches. An empty result leaves the active draft and its selection intact.

The [body model](../engine/document-presentation.mjs) chooses saved source, structured blocks or plain paragraphs and accounts for values already shown in cards. The [document view](../web/modules/app-document-view.js) owns the title, links, cards, gallery and body. Shared [rendering primitives](../web/modules/app-render-parts.js) are independent of the page controller.

Project-defined types and authored layouts take priority. Only older, untyped rows with known categories use the [Viento presentation](../web/modules/app-viento-presentation.js). The [historical catalog](../engine/viento-catalog.mjs) can join an unambiguous hero and story by name when a flat index supplies no ownership information. Standalone chapters stay separate.

See the [catalog and presentation checks](test-results/document-catalog/README.md).

### Editor session and command ownership

The host supplies the selected document, exact text, input mode and pending work. The following modules can run without a browser or a storage adapter.

| Decision | Module | Host responsibility |
| --- | --- | --- |
| Which document survives a refresh | [Workspace index](../engine/editor-workspace.mjs) resolves source paths and selects a document using the visible rows and their descendants. | Prepare the next index before replacing workspace settings or list rows. Keep the previous index if a reused row ID would redirect the draft. |
| Whether an edit is pending | [Document session](../engine/editor-session.mjs) tracks input identity, edit mode, recovery, the draft's original revision and the most recent verified file contents. | Supply source, block or field input. Store v1 recovery records within the project and render the text-free status summary. |
| Which bytes a save can send | [Save coordinator](../engine/editor-save.mjs) keeps a single command through conflict resolution, confirmation, publication and refresh. | Validate inputs, prompt for decisions, send the command and update the matching document on confirmation. |
| Which preview can update the editor | [Preview coordinator](../engine/editor-preview.mjs) checks the workspace, accepted catalog, session, source and draft before returning a snapshot. It tracks rebuild completion separately from persistence. | Hash the baseline, request indexing, present the accepted catalog and draw the preview. |
| Which model reply can fill a field | [Field visit](../engine/leselang-property-harness.mjs) verifies a single response against the saved selection before a one-time handoff. | [Field panel](../web/modules/world-property-suggestion.js) shows the goal, granted actions, program and diff. |
| Which Lese result can enter review | [Control session](../engine/leselang-control-session.mjs) tracks the catalog, operation scope, caller inputs, proposal and receipt. | Supply the editor context, show the review and delegate execution and publication to the trusted host. |

A successful save may arrive after the index assigned a new ID to the same source. The editor resolves that source again before applying the receipt. Once the current workspace has an ID, a refresh that cannot establish the same owner leaves the current draft in place and suspends Save until the original index returns. Recovery checks both the source lookup and the selected row before opening the file. Only the session opened by that recovery can consume the draft. A different workspace, source or intervening draft invalidates the pending action. A malformed receipt leaves the draft intact and skips the index rebuild.

**Source 0.4.6.** The [save coordinator](../engine/editor-save.mjs) captures the full conflicting revision before the first prompt. A second confirmation authorizes one conditional request for that revision with the same path and draft. A later conflict ends the attempt. The editor retains the original baseline until a verified save or reload. The storage API still supports its existing force flag. The editor leaves it off. Lese field reviews continue to use the same draft and require the author's own save.

### Recovery, save and preview

Suppose a draft started at revision 1 and the editor reads revision 2 on reopening. Recovery keeps revision 1 for the next conditional write. A catalog refresh carries revision 2 into the replacement row so discarding the draft returns to the most recent verified file. A conflict reload can replace the draft only after a successful read for the same source with a usable version. [Editor feedback](../web/modules/app-editor-feedback.js) translates the current prompt, displays counts and owns the progress timer. Repainting the same draft leaves recovery storage alone.

Scene draft preview requires unsaved edits. Composition tools require source mode and may also inspect clean text. Both can reuse a digest of the same immutable baseline. Each checks its own live context again after hashing. A retired request cannot attach diagnostics to a different draft. The last valid image can stay visible while edits to that image remain disabled.

A successful write and its follow-up index refresh have separate outcomes. If another catalog read supersedes the refresh, the earlier request cannot announce success. After a failed refresh, retry indexing directly. The editor keeps the confirmed save revision. A workspace mismatch suspends draft previews, rebuilds and writes until the original workspace returns.

See the [document workflow checks](test-results/document-coordination/README.md) and the [earlier editor checks](test-results/editor-architecture/README.md).

### Source navigation and read cancellation

The [navigator](../engine/editor-navigation.mjs) captures the requested file, revision, field, range and diagnostic before it waits for a read. It checks the current document and caller again before applying the result. The host supplies the catalog, source text, hashing, editor activation and focus. The same decisions run in a [test without a browser](../scripts/tests/editor-navigation.test.mjs).

| Entry point | What must still match | What the editor does |
| --- | --- | --- |
| File link | The source lookup and catalog row identify the same document. | Use the ordinary document switch and its discard prompt. |
| Saved field or diagnostic | The exact saved revision and an independent [UTF-16 range](../engine/source-location.mjs) authorize selection. | Translate raw offsets to displayed text. A stale or approximate link can open the document without highlighting a guessed field. |
| Next issue in another file | Both the old editor and the reviewed task remain current until the destination revision is verified. | Read once before switching. A failed check keeps the previous file and caret. |
| Draft preview | The same editor still contains the observed text. | Hash the in-memory draft without a file read. The 3D tool derives its own declaration range and shares navigation and focus ownership. |

The initiating dialog can close after locating a field. The host then checks the editor again before and after moving focus. A newer interaction or navigation supersedes that handoff. A modal can defer focus without consuming the handoff.

The [read coordinator](../engine/editor-reads.mjs) tracks the catalog, source, navigation, template and fields independently. Replacing a request stops its transport where supported. An older result cannot update the cache or release its replacement even when the transport ignores cancellation. Changing documents leaves a catalog refresh running. Cancelling the catalog stops fallback attempts, while an individual endpoint timeout still permits fallback.

[Source ports](../engine/editor-source-ports.mjs) give behavior, audio, animation, physics and animation state scripts access to the active source and a draft handoff. Only audio gets a byte digest for media. Script usage can inspect and navigate. The host preserves selection and scrolling when replacing a draft. Saving and [Lese publication](LESELANG_CONTROL.md#use-the-console) keep their separate confirmation rules.

See [navigation checks](test-results/navigation-architecture/README.md) for the tested paths and limitations.

<a id="world-查询语义命令与事务"></a>
## World queries, commands, and transactions

[Saved object actions](OBJECT_ACTIONS.md) use a single World capture. The export planner and discovery share document eligibility. Build and discovery recognize fresh registered JSON declarations through the same classifier. Only the build catalog retains damaged targets for diagnostics after a prior read. The host supplies local access and passive tool facts. The portable directory maps them to ordered outputs and validates the response for the GUI and Lese. No build catalog refresh, tool launch or export job occurs during discovery.

[Saved target selection](../engine/saved-target.mjs) resolves an exact document ID or path within the supplied source set. World selection also binds the registered or path-derived identity to a source revision. Document sharing uses the same selection and carries the four identity fields to its own export service. The service reads the registry and World together under one transaction fence, checks the selected bytes and keeps its existing publication checks. A reading copy does not require an execution backend.

[Selected build review](PROJECT_BUILD.md#review-from-world) is an optional port from World to Build. The [portable request](../engine/object-actions.mjs) is shared with Lese. The service rechecks the saved identity before assigning a job and during snapshot capture. The [response check](../engine/build-review.mjs) binds status, diagnostics and cancellation to the same target, revision, job and backend. The review keeps the active source in place. An explicit handoff transfers the accepted plan to the normal picker without redispatch.

[Diagnostic repair](PROJECT_BUILD.md#fix-a-diagnostic-and-review-again) shares a [bounded diagnostic record](../engine/build-diagnostic.mjs) between the Problems panel and Lese. The [editor](../web/modules/app-build-repair.js) keeps a temporary link between the source session and the original job target. Only the matching Save can advance the saved revision. The [target resolver](../engine/build-repair.mjs) checks a fresh World directory for the saved source and the original registration. For a pinned assembly with an edited member it also checks the assembly revision. The host then checks object actions against this World revision and uses the existing selected review path. No navigation state enters the author files.

[Plan comparison](PROJECT_BUILD.md#compare-consecutive-plan-reports) uses a [shared matcher](../engine/build-diagnostic-changes.mjs). At plan admission the host can retain one preceding report in memory, reduced to target identity and diagnostic keys. The public job names its predecessor through `previousPlanJobId`. `diagnosticsIncomplete` disqualifies a partial report. The Problems view uses its own observed rows only when the predecessor matches. The host-task read uses the private copy and both task IDs. Only current rows support navigation. Old jobs, offsets and logs are outside the retained comparison.

[Changes by file](PROJECT_BUILD.md#compare-changes-by-file) uses the same paired occurrences as the overall comparison. The [shared grouping function](../engine/build-diagnostic-changes.mjs) counts remaining and added rows in the current plan and looks up resolved indices only in the retained predecessor. Unlocated rows form one group. The editor keeps the full table while a selected path narrows both the problem list and the read-only history. The [Lese reader](LESELANG_CONTROL.md#read-changes-by-file) validates the complete group list before returning a bounded page. A page cannot expose old ranges or start a new plan.

[Opening a count](PROJECT_BUILD.md#open-a-count-and-return-to-your-filters) applies an exact path, one change group, all severities and an empty query through the existing filter pipeline. The view keeps one temporary copy of the prior filters and the initiating button. Only active filter values can travel to a recheck. A replaced snapshot or comparison retires the buttons and any pending navigation. [Lese uses the existing task reads](LESELANG_CONTROL.md#follow-a-file-count) to obtain the same navigable indices without storing view state in the host.

[File traversal](PROJECT_BUILD.md#move-between-matching-files) takes the current report’s path order and rows that match search, change and severity. The shared navigation module computes both destinations before the view applies its exact path filter. A retained path with no match anchors the walk. Only the source editor needs a saved revision for F8. [Lese](LESELANG_CONTROL.md#list-files-with-navigable-matches) can read the ordered paths and original navigable indices with the existing task grant.

[Source editor file steps](PROJECT_BUILD.md#visit-another-file-from-the-source-editor) use the same file order, restricted to matching locations with a saved revision. The [navigation module](../engine/build-diagnostic-navigation.mjs) selects the first eligible issue per path and preserves its report index. The panel caches those destinations for the active row until the view changes. For a pinned review, Build refreshes the saved selection and checks the complete report before a file step. The source editor verifies the destination bytes before changing documents. Only a successful open can move a single-file selection. All-files navigation keeps its original F8 order.

The editor exposes World after host capability detection and acceptance of the first project index. A legacy index can supply a null workspace. A later workspace change during a projection read still invalidates that response.

[Diagnostic navigation](PROJECT_BUILD.md#navigate-filtered-problems) shares [filtering and ordering](../engine/build-diagnostic-navigation.mjs) between the Problems panel and the task reader. The [file selector](PROJECT_BUILD.md#filter-by-source-file) counts issues per saved path before filtering. The editor and `studio.task.source_diagnostic_indices` share an exact path predicate on the current rows. A filter cannot request a file read. The view also applies localized keyword search and passes a bounded list of current indices into the repair session. The Build controller checks the current task, backend, target and requested row. The editor verifies the destination bytes and the initiating session before switching documents. A new interaction during a read takes precedence. A successful Save retires the list while retaining the original review target.

[Back to problems](PROJECT_BUILD.md#return-to-the-same-report) uses a single read of `GET /api/project-build?raw=0&refresh=1`. For a job with a saved selection, a refreshed status includes `selectionCurrent`. The host checks the original selection against the World snapshot that supplied the catalog, using the same predicate as plan admission. A cached poll cannot establish freshness. The editor requires an explicit true result and compares the backend, task, target, predecessor, full plan and ordered diagnostics. It creates a fresh dialog session while retaining the problem view. Closing the report publishes the updated navigation order before the next source action. A late response cannot reclaim a different session.

On an [explicit source recheck](PROJECT_BUILD.md#keep-filters-when-rechecking), the controller captures the previous plan ID and the view’s four filter values before replacing the dialog session. It consumes the transfer at the first terminal report. Only a comparable, nonempty report naming that predecessor can apply it. The view recomputes matches and navigable indices from the new rows. Polls cannot undo a later filter edit. Filter values stay out of the plan request. The original task read grant covers the new file query.

For [continuation after a save](PROJECT_BUILD.md#continue-after-a-repair), the source controller passes the original diagnostic only to the first accepted review. The build controller verifies it against the retained job and forwards its index locally. The [comparison module](../engine/build-diagnostic-changes.mjs) pairs occurrences by code, exact source path and property path across both complete reports. It then restricts the choice to currently navigable matches. An unresolved occurrence wins, followed by surviving rows in cyclic predecessor order and finally additions in new report order. Positions and revisions come from the current task.

The problems view owns the highlight and the one-time focus change. Dialog input during a slow review suppresses focus transfer. A filter edit or replacement report retires the highlight. [Lese hosts](LESELANG_CONTROL.md#continue-after-a-saved-repair) use the same choice with retained identities and existing task reads.

[Build target resolution](../engine/build-target.mjs) runs the same planning function on a fresh observation and on a frozen snapshot. A project resolves to its assembly ID even when the entry scene changes. Scene source locations and groups stay outside the frozen plan. Preview overlays, fresh animation preflight and archive checks remain with their owners. The [acceptance report](test-results/saved-targets/README.md) records the tested boundaries.

[Scene authoring](OBJECT_ACTIONS.md#scene-authoring-without-build) joins saved scene identity, World commands and host inspection services. The seven ordered availability rows travel with the object action receipt. World and Build supply separate selection, busy state, refresh and source navigation callbacks to the same dialogs. Only Build supplies the script creation return path. A late response cannot transfer a form to another selection.

The local editor handles camera and HUD inspection and updates at `POST /api/scene-author-document`. The Build route delegates its existing actions to the same service. A save retains the scene and document revision checks. First creation still uses World preview and explicit apply for the source, registration and scene reference. With `VIENTO_DISABLE_PROJECT_BUILD=1`, the local host can serve these forms without loading a build backend.

`node-world-projection.mjs` reads source/registration; `engine/world-projection.mjs` creates in-memory World/Object/Resource views with source revisions/ranges. GUI, `GET /api/world`, and CLI `scripts/world.mjs` share query semantics. `present-unverified` means a resource was found, not its bytes verified.

Commands pass pure validation/planning, preview, shared-lock revalidation, atomic single write or persistent intent/images/commit decision, then receipt/new projection. Node and normal saves share registration locks. Active multi-record publication blocks mixed-state readers; World/edit/package/Node-Rust export honor barriers. Durable commit decides whole old/new recovery; external conflicts preserve the scene. Batches are not arbitrary mixed-command transactions; resource bytes/builds are outside author transactions. `actorRef` is a label, not authentication.

| Command | Write scope |
| --- | --- |
| `property.set` | One existing source field, lossless patch |
| `changeset.apply` | Several existing objects, currently one field/object, recoverable transaction |
| `object.create` | New source + registration |
| `projection.create` | New source/registration, embedded subtemplate snapshot, intent v6 |
| `projection.update` | Existing title/config/new image binding, two-file intent v7; retain provenance/template/unknown metadata |
| `scene.create` | New Scene2D + registration/derived dependencies, two-file intent v5 |
| `scene.update` | Existing source/registration, inheritance/overrides/dependency append, v8 |
| `relation.add`, `resource.bind` | Lossless metadata append, graph/endpoint or resource revisions; offline identity is not byte validation |
| `behavior.create`, `audio.create`, `animation.create`, `physics2d.create` | New source, new registration, existing scene association; three-file v9/v10/v11/v12, frozen dependency evidence on recovery |
| `camera2d.create`, `hud2d.create` | Corresponding first-create three-file v13/v14, independent author declarations |
| `world.recover` | Finish the durable commit decision; retain conflicts |

See [World](WORLD_PROJECTION.md), [transactions](WORLD_TRANSACTIONS.md), [object creation](WORLD_OBJECT_CREATE.md), [relations](WORLD_RELATIONS.md), [resources](WORLD_RESOURCES.md). Remote AI/collaboration authorization is not implemented.

<a id="leselang-控制-studio"></a>
## LeseLang controls Studio

### Provider-independent field suggestions

**Source 0.4.6.** [Pause and resume](LESELANG_CONTROL.md#return-selected-fields-to-a-local-rule) keep author decisions on the current binding. Pause retires pending outcomes. Resume reads the latest draft once the previous visit drains. Manual programs and named templates use the same inspector to preserve selected values before parser checks. This gives GUI and CLI the same preview semantics without changing the VM signature. The controller has no model or publishing port.

The [field harness](LESE_HARNESS.md) separates driver selection, task control, VM verification and publication. A host can inject `requestModel` or register [named provider and model choices](LESE_HARNESS.md#choose-a-model) at startup. The composition root passes a field-specific draft factory to World. The standard editor offers local replay. Provider credentials, object identity and editor commands stay outside the model request.

| Responsibility | Implementation | Boundary |
| --- | --- | --- |
| Resolve a destination | [Host catalog](../engine/assistant-models.mjs) and [private bridge](../scripts/lib/desktop-assistant.mjs) | Pin a provider and model for one turn. Keep driver functions in the host and reserve capacity across all choices. |
| Bind a template | [Field binding](../engine/workload-fields.mjs) and [editor input](../engine/editor-input.mjs) | Bind manual selections in source order and template selections in declared order. Keep source and revision with the owner. Reparse and compare every field before adoption. |
| Declare reusable rules | [Named paths and mapping](../engine/template-rules.mjs), [project service](../scripts/lib/project-service.mjs) and [native validation](../src-tauri/src/template_rules.rs) | A type owns program text and ordered path segments with scalar kinds. The host validates declarations as data. Project copies include them. Generated indexes and resource packages omit them. |
| Rehearse or activate | [Trial port](../engine/template-rule-trial.mjs) and [editor port](../engine/template-rule-port.mjs) | A sample returns a diff or a reason. The live port follows one mounted Fields session with a fresh grant. The single staged copy carries the program and selectors only. Neither port has a model adapter. |
| Run a template program | [Local inspection](../engine/leselang-workload-inspection.mjs) and [inspector](../scripts/lib/leselang-assistant.mjs) | Derive the fill signature from the selection. Local inputs additionally allow a keep reason. Require one verified operation per visit. |
| Follow draft edits | [Rule controller](../engine/leselang-field-rule.mjs) and [preview panel](../web/modules/field-rule-preview.js) | The author starts one local rule. The controller binds each complete draft to a fresh inspection, expires older reviews and verifies again at handoff. The panel owns presentation and focus. |
| Translate an SDK or local model | [Model port](../engine/leselang-model-port.mjs) and [plain values](../engine/leselang-values.mjs) | Copy a limited message card, accept one complete program and discard late progress. |
| Bound a task | [Harness](../engine/leselang-harness.mjs) and [property visit](../engine/leselang-property-harness.mjs) | At most one optional observation and one authorized compiler correction. The task has no publisher. |
| Check one intent | [VM](../scripts/lib/leselang-draft-vm.mjs) and [inspector](../scripts/lib/leselang-property-draft.mjs) | Seal one typed receipt and validate the saved selection with the ordinary planner. |
| Give control to the author | [Draft port](../engine/leselang-property-port.mjs), [suggestion view](../web/modules/world-property-suggestion.js) and [field editor](../web/modules/world-property-editor.js) | Recheck ownership, hand over a scalar and require a fresh preview. |
| Confirm a write | [Property review](../engine/world-property-review.mjs) and [edit session](../engine/world-property-session.mjs) | Match the preview, receipt and freshly read source. An uncertain outcome permits a read-only recheck. |

The [field comparisons](../web/modules/world-property-comparison.js) render the saved and proposed strings as text. The GUI owns local reset, restore and confirmation. Only an acknowledged publication plus a matching readback creates a one-step inverse. The [catalog refresh](../web/modules/app-runtime.js) returns its exact prior and accepted workspace instances. An unrelated refresh with an equal project ID cannot inherit the review. The portable verifier checks the inverse against the original source and revisions before the ordinary command can publish it. [Author checks](test-results/lese-harness/authoring.md) cover held keys, a lost response with later typing and whitespace-only external edits.

The [template workflow](test-results/lese-harness/workload.md) keeps two extension points separate. A template contributes fields through the document parser. With no scalar fields, the [section projection](../engine/section-fields.mjs) uses the same parser’s heading ranges for short text slots. Only the editor and template CLI request that projection. The World reader keeps its metadata contract. A driver supplies a Lese program through the common card contract. The [selection view](../web/modules/studio-assistant-workload.js) displays the original and candidate values. Its [editor](../web/modules/app-field-editor.js) owns batch undo and manual edits. A host can change the model without changing the template, or add a compatible document type without adding model code. Template-specific canvases, new scalar types and publishing still require explicit integration.

The [template rule workflow](TEMPLATE_RULES.md) also works without an assistant. The [project definition](../engine/template-rules.mjs) validates declarations without loading the VM or a model driver. The [binder](../engine/template-rule-binding.mjs) resolves typed paths against the current parser. The [conversation adapter](../engine/leselang-workload.mjs) can use the same inspection contract when a model is present. A span identifies where the author could apply a change in the current draft. The editor re-resolves the owner and validates the current source before handing off a reviewed change. Mount identity survives an ordinary edit. Each edit still retires its pending result. Settings and the CLI can test the same program on the template's values without a document or a write interface.

The [browser evidence](test-results/lese-harness/README.md) uses two worker discovery modes. The [desktop comparison](test-results/lese-harness/embedding.md) shows where two adapters translate their own response formats. To add a driver, keep the visit and its publication checks unchanged. To support a different author action, reuse the model port and add a visit with its own permissions, validator and handoff. The [dependency test](../scripts/tests/leselang-model-port.test.mjs) checks that the portable task loop cannot import application operations, host adapters or the UI, including through deferred imports.

### Saved-World control

The [public control contract](../engine/leselang-control.mjs) retains its original import path. Its default saved-World surface has 32 typed operations, including 23 reads, six pure parameter edits and three proposals. Other registries expose [12 task reads](LESELANG_CONTROL.md#host-task-read-scope), six progress reads, seven [object and scene reads](OBJECT_ACTIONS.md#read-through-lese) and the two [profile drafting operations](LESELANG_CONTROL.md#draft-a-playtest-profile). Each selection has its own availability and grants.

| To change | Start here | Keep separate |
| --- | --- | --- |
| Operation names, argument types and capabilities | [Operation declarations](../engine/leselang-operations.mjs) | UI strings, filesystem access and worker lifetime |
| Saved-World scope selection and proposal access | [Portable scope table](../engine/leselang-scopes.mjs) | Task, save and source-session authorities |
| Required ports and handler construction | [World scope bindings](../scripts/lib/leselang-world-scopes.mjs) | Runtime discovery and session cleanup |
| Saved object or scene logic | [World objects](../scripts/lib/leselang-world-objects.mjs), [scene queries](../scripts/lib/leselang-scene-queries.mjs) and [scene handlers](../scripts/lib/leselang-scene-handlers.mjs) | Widget state, VM callbacks and transaction ownership |
| Console examples and defaults | [Console sections](../web/modules/leselang-console.js) | Grant decisions and side effects |

[The host coordinator](../scripts/lib/leselang-service.mjs) owns saved snapshots, callback lifetime, cancellation and expiring proposals. A catalog describes a host at a point in time. The host rechecks access before dispatch. An omitted scope selects the default World registry. The string `world` belongs to the console picker only.

For a new operation, add its typed contract and domain test first. Connect the narrow handler to a host scope, state its effect in the control manifest and add a translated example if the console supports that scope. Test denial, cancellation and revision changes before testing successful publication through the same domain service used by the editor. See [comparison evidence](test-results/control-architecture/README.md) and [the acceptance checklist](LESELANG_CONTROL.md#mainline-and-lese-acceptance).

Trusted `runtime.describe()`/`createHost(options)` separate execution from domains. Default `leselang-runtime.mjs` checks local absolute executable/worker v4 before official Node SDK use. Current profile `lese.operations` follows `poll → authorize → dispatch → accept`. Requests cannot inject runtime/executable paths. Generic descriptions need no carrier-protocol number; worker v4 is the native adapter's constraint. Service still uses Node and is not browser portable. Web owns program/review only, no model or Lese WASM execution.

Property modification, first behavior creation and first physics creation form complete bounded write slices. Other commands, resource/relation catalogs, existing behavior edits, assembly/build/run/export are not fully mapped. `studio.world.read` covers reads/pure fill; `studio.property.propose`, independent `studio.behavior.propose` and `studio.physics2d.propose` gate the proposals. Directory/fill reuse existing authoring/String-token rules. Preview uses `property.set`/`behavior.create`/`physics2d.create`, then explicit apply uses existing publishers/three-file transaction.

One program may stage one proposal; publish only after clean worker exit, SDK single-use validation, saved-revision recheck. A service retains at most **16**, expiring **five minutes** after publication. Apply receives ID only and consumes it before publish. Disconnect/cancel/bad receipt gives **unknown** outcome, no automatic retry/rollback. GUI/CLI/Lese share domains; game behavior stays engine-side.

[LeseLang 0.5.3](https://github.com/Team-silvortex/leselang/blob/6c95868683adb6801d395b7c00cdc4ba7758d003/project/version.json) pins `4bf946f7304e55247e1cd7b174502834cfd5a697` for both the SDK and the registered Rust worker. The MIT package contains 39 generated runtime modules plus build provenance. Preparation verifies a clean checkout and uses locked offline Cargo dependencies. The native adapter exposes the bundled SDK version and requests compile diagnostics v2 for the revision-specific worker. It passes validated UTF-8 spans and UTF-16 editor ranges across the existing error boundary. An explicit executable has no assumed release identity.

The [language version](../engine/leselang-version.mjs) is a value with no imports. The SDK catalog and the prompts for discussion, property edits and template rules share it. The production adapter still chooses a worker by its implementation revision. Neither a prompt nor an executable name proves which release a custom host runs.

`org.viento.leselang-control` provides `workbench.leselang` at startup and depends on documents and World. Module presence, host capabilities, runtime availability and write grants are independent. The SDK also exports a WebAssembly transport for registered tasks. Studio uses the native operations adapter. See the [control guide](LESELANG_CONTROL.md#wasm-compatibility-boundary) for the host boundary.

<a id="构建与运行"></a>
## Build and run

The [build dialog](../web/modules/app-project-build.js) owns task admission, the chosen target, the matched frozen build, cancellation and polling. Its [run editors](STUDIO_MODULES.md#build-run-editors) prepare one validated request at a time. Each handler rereads the owner before acting. Drafts, control targets and observation locations have different lifetimes.

Use [related tests](TESTING.md#choose-related-tests) to select the first regression group. Keep [module boundary tests](../scripts/tests/project-module-boundaries.test.mjs) and [the full application checks](TESTING.md#application-checks) in the verification path.

Only saved source builds. Explicit registered relations select behaviors/audio/animation/physics/camera/HUD; narrative/type names/preview selection grant no executable meaning.

```text
Saved source/registration → barriers/revision recheck/resource freeze
  → strict source index/model → neutral plan/source map → support checks
  → trusted registry/selected adapter → checked manifest/bytes
  → separate run copy or generated-project delivery → admitted observations
```

Operations/platform/plans/capabilities and host implementation trust are independent. Generator `backend.sha256`, `executionAdapter`, tool version/binary digest, and every inventory byte must match. Legacy compatibility is explicit; never switch backends silently. Godot offers declared headless/window/capture; Bevy data imageless ECS; Bevy Rust separately compiles frozen TXT using temporary `--locked --offline` Cargo. Author language is not a sandbox. No embedded viewport/offscreen/GPU/native backend exists. See [Middleware](BACKEND_MIDDLEWARE.md), [Bevy](BEVY_BACKEND.md).

Saved preview has an independent lifecycle with frozen model/short-lived image bytes. `sceneEditing`, source locations, organization are preview sidebands, not executable plan/save grants. One-source `captureSceneDraftPreview` limits **128 KiB UTF-8**, SHA-256 baseline, clones observation/rederives; no executable snapshot. Failure preserves last valid view with provenance; build still reads disk.

### Review, repair and source navigation

The [navigation session](../engine/editor-navigation-session.mjs) owns the loading indicator and checks which editor still owns a draft. It advances the document session when the verified source opens. Starting a lookup keeps the current source token, so an interrupted same-file read leaves the search, selection and diagnostic attached. An open problems report retains its return action during that lookup. Changing the editing session or source revision still retires it.

The [navigator](../engine/editor-navigation.mjs) verifies content and maps source ranges. Its [read slot](../engine/editor-reads.mjs) lets the caller stop waiting for a cancelled read or digest, including a cross-file preflight. A late response cannot unlock a second request. A transport may finish later. The [navigation view](../web/modules/app-editor-navigation.js) translates notices, restores the previous status and hands focus back after the dialog closes. These lookups have no write or build port.

See [interrupted lookup checks](test-results/editor-navigation/README.md).

A scene or assembly can be the review target while a different document is open for repair. Three portable modules keep the original target separate from the current file. They run in the editor process and take host callbacks for reads, selection and focus.

| Owner | Decisions | Host boundary |
| --- | --- | --- |
| [Build review](../engine/build-review-session.mjs) | Bind the plan to the saved selection, backend and acknowledged job. Compare adjacent reports. Consume a saved-row hint and the completion callback once. | The Build window sends requests, checks the active window and shows the result. The author decides whether to enter Build and run. |
| [Report navigation](../engine/build-report-navigation.mjs) | Check the original task and row, serialize file steps and report returns, and advance the cursor only after a confirmed source open. | The problems view supplies filtered indices and file destinations. The host fetches status and opens the report or source. |
| [Source repair](../engine/build-repair-session.mjs) | Track the saved revision and each attempt independently. Resolve the original target against the current directory and request its available actions. | The source editor owns Save. The repair panel translates messages, handles shortcuts and restores focus. |

F8 validates the destination row. Returning to a pinned report or stepping between its files also refreshes all saved inputs, including sibling scenes. A successful file switch ends the old editor session. Its read guard expires at selection while the report guard still covers the new row and focus. An interrupted plan can have no comparison baseline and still deliver one completion.

See [author workflow](PROJECT_BUILD.md#fix-a-diagnostic-and-review-again) and [session checks](test-results/build-review-session/README.md).

### Generated projects and frozen builds

The [build service](../scripts/lib/project-build-service.mjs) owns the active task, tool checks, cancellation and delivery lifetime. The [artifact catalog](../scripts/lib/project-build-artifacts.mjs) owns history, selection, retention and the inventory for delivery. An entry from a prior session requires explicit selection and verification before execution. A held project stays protected while a download is active.

The [frozen project reader](../scripts/adapters/node-frozen-project.mjs) restores the saved build record and snapshot, checks the backend and digest and reconstructs the target plan without the author workspace. Both the runtime and the manifest inspector use it. This lets catalog inspection verify an existing project without importing the build dispatcher. Each backend still verifies its own generated files.

### Standalone delivery

[Linux player export](LINUX_PLAYER.md) uses a separate delivery profile. The [shared contract](../engine/standalone-player.mjs) binds the assembly, source revision, entry scene, build and snapshot, backend fingerprints and frozen manifest digest. The [producer](../scripts/adapters/node-player-delivery.mjs) consumes the same verified inventory as generated-source delivery. A provider keyed by backend owns its export preset and data-pack checks. The [Godot provider](../scripts/backends/godot4-player.mjs) applies sustained scheduling in a private copy with release ports. Changing distribution support leaves the frozen execution adapter's identity intact.

The [host task](../scripts/lib/project-player-task.mjs) owns its cancellation signal, phases and terminal receipt. The export service separately owns the expiring download ID. Only a completed ZIP that passes the streaming inventory check and a fresh frozen-input inspection becomes available. A [Lese task read](LESELANG_CONTROL.md#inspect-a-standalone-export) returns the public receipt under the same task owner. It grants no download handle, host path or dispatch permission. The CLI uses the same producer and publishes with a no-replace link.

### Runtime camera and framing

[Camera2D](SCENE_CAMERA2D.md) is distinct from editor framing: fixed center or stable-instance logical follow; first creation v13, update source checks, optional Godot layer separate from solver/animation. v1 has no limits; explicit v2 requires finite positive `camera.limits`, base and limits capabilities. Desired center is fixed/follow+offset; actual viewport/zoom clamps to bounds, centering an axis if the view is wider. Actors never move/clip because of camera bounds. Disable explicitly restores author v1.

The framing pure model returns desired versus actual center/bounds, plus all-object fit including out-of-bounds intention. One shared saved World snapshot produces projected logical geometry; strict `captureSceneCamera2DFramingContext` checks revisions/instance catalog. Independent composer owns temporary gestures only; parent checks original values/session/source, fills fields, invalidates old review. Save/create remains the normal path. Default reference is scene design viewport; at most **32** saved-assembly entry references plus it, **128 instances**, **64 local diagnostics**. A reference is not whole-project executability. Invalid geometry/context disables the optional diagram, not numeric forms. No extra request/save grant/main-canvas mutation.

Generator **0.43** handles v1 camera, **0.44** only v2 limits, mixed per member with paired historical v1/full v2 sidecars; actual viewport reclamps at runtime. Original v1 output/sourceMap stays, but implementation fingerprints may change. Project protocols remain content-selected **4/7/10/11**, independent from application/generator/author/manifest versions.

### Separate runtime evidence

Shared seven-dimensional [finite budget](BACKEND_MIDDLEWARE.md#finite-execution-budget) reserves event registrations/publishes/recipients/bytes, state changes, audio, animation atomically. Generator0.32 shares one coordinator budget; identities/queue occupancy are separate. Flush/deferred/navigation/restart do not refill it; no continuous mode.

Generator0.33 independently observes actual idle/physics frame pairs and full cost vectors, **32** retained windows, **16 KiB** lines, **8192** attempts. Valid terminal/normal run required for finished; otherwise last good incomplete. A scheduling window is not causal transaction or quota period.

<a id="独立业务帧位置"></a>
### Exact business positions

Generator0.34 envelopes original DTOs at actual output. Pure `project-execution-frames.mjs` delegates business admission and keeps **128 positions**, separately from budget windows; zero-cost receipts need no matching window. Node persists/copies snapshots, UI infers no clocks. See [contract](BACKEND_MIDDLEWARE.md#exact-business-frame-positions).

<a id="项目事件发布与投递位置"></a>
### Event positions

`project-event-positions.mjs` derives admitted publication/recipient output positions after original FIFO/subscription/source checks. Default **32 settled publications plus all pending**, including complete partial recipient snapshots after raw-tail eviction; zero-recipient events settle immediately. No new protocol/generator/capability. Node/UI only copy/query validated snapshots, retaining facts after exceptions. Pending is not proof a callback has not executed. See [event positions](BACKEND_MIDDLEWARE.md#event-publish-and-delivery-positions).

<a id="共享-rust-核心的运行边界"></a>
## Shared Rust boundary

`initializeStudioCore(loadBytes)` injects WASM; optional domains have independent markers, bounded synchronous buffers, strict receipts. Missing domains disable only their entry; malformed responses never fall back to parallel JS rules. Core has no author IO/DOM/engine objects. `LayoutDraft` has **32 sessions**, **1–128 actors each**, **100 history batches**, explicit disposal. Stateless source/audio/animation/physics checks use no layout slots; main ABI/optional domains version separately.

<a id="源码检查与坐标补丁"></a>
### Source checks and coordinate patches

`sceneSource.inspect/patch` rescan strict JSON, decoded duplicate keys/stable IDs/positions/groups. Change only changed numeric tokens, preserving BOM/newlines/unrelated spelling. Before/after **128 KiB UTF-8**, **64 depth /100000 nodes**, **1–128 instances**, v3 **0–128 groups /16 depth**. Navigation is BOM-inclusive UTF-16; patching uses UTF-8 bytes.

Source layout drafts bind preview/digest/save baseline/instance order and recompute complete candidates. The GUI routes initial inspection, review patching and final apply preparation through the asynchronous port below. After every await the owner rechecks document/scene/source mode/session before memory apply. Normal Save detects disk conflicts. No World/save port or cross-view unified undo is granted.

### Asynchronous source worker

`scene-source-tasks.js` owns one reusable module Worker and exposes only `inspect(content,{signal})` and `patch(content,changes,{signal})`. `scene-source-worker.js` initializes the same Rust WASM binary and dispatches the existing stateless source operations. Request/result guards preserve the 128 KiB source bound and existing coordinate semantics; the port owns no mutable layout session, file, World command or normal-save authority. Worker unavailability fails explicitly; this GUI path has no synchronous fallback.

The singleton admits **one active task and no queue**. A competing request is rejected as busy. Request/worker identity rejects stale receipts. Cancellation and the default **15-second** timeout terminate the worker, including a synchronous WASM call already executing there; a later admitted request can create a fresh worker. Closing or replacing a source-layout session aborts its own work. These are source-task lifecycle rules, separate from the native Lese worker and engine-run tasks.

The browser loader shares one cached byte snapshot of the core, bounded at **4 MiB**, with the main-thread core and source worker. Caller-owned copies are transferred without detaching that cache. The worker has its own WASM instance and memory; module loading, temporary byte/source/result copies and the retained cache add memory costs. The byte bound is not a bound on total process or WASM memory. No zero-copy, capacity or general responsiveness result follows from the execution move alone.

Source preview → layout → full-text review → guarded editor-memory apply → ordinary Save retains the original source revisions, save baseline, raw-source fidelity and external-conflict checks. Source/session edits, observed ABA and closure cannot authorize a late apply; operational worker failure retains the local geometry and an unchanged valid review. That source-worker slice preserved the then-current twenty-two Lese signatures/grants and existing publishers. [Scoped source-worker evidence](test-results/scene-source-worker/README.md) records verification separately from this implementation boundary.

<a id="配方创作区与宿主接口"></a>
### Authoring ports

`app-scene-authoring.js` injects source/catalog/candidate/navigation/draft ports; `scene-authoring-workflow.mjs` only orchestrates them with separate sessions/receipts. `scene-authoring-candidate.mjs` synchronously validates exact candidates/targets. No sibling controller/build directory/normal-save ownership crosses this boundary; invalid sessions release temporary preview.

<a id="文件内片段组合实验"></a>
### In-file composition

Rust `sceneComposition.expand` produces Scene2D v3 and separate source map, validating fragments/placements/overrides/groups/instances including unplaced declaration budget: **128 KiB /32 fragments /128 declared actors and groups**. It allocates no UUID and never reconstructs author declaration from effective values.

Local set/restore, shared actors, placement offset/structure, groups, definitions/rename have separate optional operations/private proposals. Default value, missing declaration, explicit null differ per field. Complete re-expansion checks every affected instance/image/source; prepare-Apply recomputes receipts and applies memory only. No cross-file commit/implicit inheritance migration/unified undo. See [engine APIs](../engine/README.md#文件内片段组合实验), [Composition](SCENE_COMPOSITION.md).

<a id="布局保存工作流"></a>
### Layout save state machine

`layoutSave.read/invalidate/begin/resolve/refreshed` share `draftId`; check/save/reconcile use monotonic request IDs, reject wrong-phase/stale completion. Geometry changes invalidate review; saving/unknown phases freeze editing. Rust owns transitions, JS retains reviewed source/request/digest, host checks async ownership. Saved layout persists via `scene.update`/barrier; source-layout only applies draft then normal save. Save success and refresh success differ. Unknown outcome must be reconciled, never blindly republished.

<a id="二维物理的编辑与执行"></a>
## Physics2D authoring and execution

The [platformer course](SCENE_BEHAVIORS.md#author-a-platformer-course) is editable behavior source. Studio and Lese use the existing parameter discovery, proposal and save paths. Assembly review checks the original starter against the character, physics declaration and destination membership. The Godot adapter repeats those checks before its internal projections remove newer motion fields. No physics schema or execution protocol changed. The existing project ports own event delivery, shared state, scene restart and pause. Checkpoint state is scoped to a binding and a running session.

[Character health](SCENE_BEHAVIORS.md#character-health-and-recovery) is another independent author script. The sensor supplies an instance ID. The matching character updates its state key and emits hurt and depletion events. Scene bindings own feedback and navigation. A shared bounded inspection helper resolves exact starter sources and author ranges. The health check collects limits by scene before inspecting retry and restart initializers, so assembly order is immaterial. The adapter checks the same rules before projecting the plan.

Rust validates declarations, pure plans derive capabilities, Godot owns real solve/trajectory/support, source forms own reviewed lossless drafts. Schema1 bodies/sensors/characters; schema2 optional stop/slide (missing=stop; explicit slide upgrades); schema3 characterMotion platformer/gravity/jump/max fall requires slide; schema4 upward static rectangular one-way margin1–64; schema5 horizontal platform; schema6 vertical. Disabling optional fields retains modern schema except the camera-specific downgrade rule. Existing creation defaults stay unchanged. Actual fields, not schema numbers, require capabilities. No rigid bodies/joints/materials/3D/Bevy physics. See [Physics2D](SCENE_PHYSICS2D.md).

Independent backend hooks report actual jumped/landed and contact differences after original movement; no second solver or trace-based gameplay. Historical no-sweep is not geometric separation; vertical-platform native support separately maintains contact ports. Author scripts filter other-instance UUIDs and publish ordinary project events. One-way only configures an upward native shape; own-instance drop-through owns queues/support/exceptions separately. Horizontal/vertical trajectories use project clock and original motion; actual jump/drop stops carrying. Endpoints notify each end at most once/step. Platform first-request boolean control applies next physics step, reports switch not displacement; retries promise no fairness. Gravity/planar intent have separate per-visit bound ports and first-request/normalization semantics in [middleware](BACKEND_MIDDLEWARE.md#physics-execution-ports).

Physics trace is separate (`project-physics2d-trace.mjs`), captures original movement returns, validates frozen identities/visit/budgets without replaying solve. Host stores `physics`, view filters/reveals source. Finite half-second trace max **256 character samples**, explicit truncation/interruption; no author or gameplay-event authority.

| Editing layer | Contract |
| --- | --- |
| Source form | `scene-physics2d-edit.mjs`, source5/generation/digest/private review; Apply writes memory |
| Saved targets | One World snapshot, Scene2D v2/v3 UUID membership/bidirectional relations; full catalog reread before applying a catalog-verified proposal; retain marked unverified manual fallback |
| Saved space | Logical root position/size/color/source only, no images or dependence on other media/physics build success |
| Offset/resize proposals | Private view/body/start-value binding, shared Rust validation; no root transform |
| Gestures | Inverse CTM, temporary shape, exact source/capability/checked model/selection/view/raw-form guard, changed-axis filling only |
| Creation/save | First-create v12 three files; existing Check → Review → Apply → normal Save; catalogs grant no transaction/build precheck |

View/offset/resize modes are exclusive. Offset each axis ±8192; full rectangle dimensions1–8192; radius0.5–4096. Resize preserves kind/center/offset, offset does not move instance. Reject out-of-range without clamp/quantization. Zero delta preserves spelling/review. Cancel/reopen/source/capability changes revoke late gestures; no format/port/protocol added.

<a id="资源复用分享与完整迁移"></a>
## Resource reuse and migration

| Output | Scope |
| --- | --- |
| Document share | Selected source/children → generic layout → HTML/Markdown plus needed media ZIP |
| Resource package | Stable dependency closure; host validates bytes/conflict preview and persistent append import |
| Complete project | Manifest/types/templates/source/metadata/actual assets; aligned Node/Rust format, Android native transfer |
| Generated project | Registered successful inventory → `.viento-build.zip`, generated files/required resource-script copies/instructions/checksums; recipient tools required |

Individual image/video/audio export preserves original bytes. Complete `.viento.zip` excludes local external bindings/cache and gathers actual external media. Export validates digest/identity/relations/source stability and blocks active transactions; restore stages/verifies before publish, never overwrites different existing content. Standalone games need a separate platform/toolchain release contract. See [Export](EXPORT.md), [packages](RESOURCE_PACKAGES.md).

<a id="验证与架构演进"></a>
## Validation and evolution

[Status](STATUS.md)/[Testing](TESTING.md) separate source, native/WASM, browser, real engines, installer/device coverage. Historical `test-results/`, releases, and [function network](FUNCTION_NETWORK.md) retain original environments/counts. Add runnable slices by defining author data, command/permission/effect ownership before views and real engine acceptance. Future heterogeneous computation/rendering needs explicit adapters; device/queue/VRAM handles remain session-local, never migration data. Roadmap and [ADR0008](adr/0008-native-nuis-and-bootstrap-runtime.md) govern next work.

<a id="0010-之后的-3d-开发切片记录"></a>
## Independent 3D and source-editor tools

3D representation/read-only preview/nine author domains have separate [module ports](STUDIO_MODULES.md#registered-modules) and [API contracts](../engine/README.md#independent-3d-representation); earlier slice versions remain [historical](history/architecture-2026-10-25.md#section-14). 3D names never enter a 2D execution plan automatically.

<a id="通用源码编辑工具"></a>
### Source editing utilities

`source-indentation.mjs` accepts bounded normalized LF text, UTF-16 selection, operation/indent unit; returns one whole-line replacement/mapped selection. DOM adapter owns toolbar/IME/shortcuts/native edit transaction; normal input drives dirty/save. Language refresh preserves source/undo, program loads renew source tokens. `source-position.mjs` provides bounded line indexing; its view only reads selection/moves cursor, without indentation/input/write/save calls. Jump dialogs bind exact text/token; a disposable full-text layout mirror handles wrapped scrolling.

`source-diagnostic.mjs` defines immutable bounded display data, not tasks/executors. Build supplies code/message/detail; host reads/revalidates source and maps ranges. Diagnostic view only displays/clears, marks old results stale on input. Shared DOM `app-source-reveal.js` uses full-text mirrors and delayed focus guarded again after dialogs/focus callbacks, busy state, and newer user actions; no old range can land in another document.

<a id="原文查找与替换"></a>
### Literal search and replace

`source-search.mjs` returns bounded literal UTF-16 matches/minimal enclosing replacement, preserving offsets under simple Unicode case matching. View owns nonmodal UI/IME/native undo, uses reveal port, and one native `insertText` through ordinary input; it never directly replaces `.value` or saves. Exact source/text/query guards before/after prevent reentrant document confusion. Media paste/drop only targets `getContext(input).input===input`; helper/search fields cannot become fallback upload or source insertion targets.

<a id="当前任务问题视图"></a>
### Current-task Problems

`project-problems.mjs` strictly captures serializable bounded task scalars/diagnostics/source; immutable literal filters have no task/files/DOM. Invalid source rejects the whole input, never hides errors. View preserves equivalent result nodes/focus and passes selected row plus ownership guard to navigation. Build owns backend/task/dialog session and friendly translation. Host rechecks source/hash/range and deferred focus; after successful navigation, source token guards focus rather than requiring the closed Problems dialog to remain visible.

<a id="配方与运行场景的显式衔接"></a>
## Materialize a recipe explicitly

`scene-composition-materialize.mjs` consumes saved preview, registered source, and the same World revision before/after read; shared Rust expansion plans separate Scene2D via `scene.create`. It neither reverse-engineers preview render data nor reads files/engines/saves. Independent view owns read/destination review/result reconciliation/session guard; parent supplies availability/selection/saved-directory handoff. Original recipe stays unchanged, stable instances/inheritance survive; behavior/build/delivery use existing contracts. No new module/Rust protocol/workspace format.

<a id="声音行为与项目组装"></a>
## Audio, behavior, and assemblies

<a id="场景声音的独立边界"></a>
### Audio declarations

`viento-scene-audio` schema1: stable scene/track/resource/cue UUIDs, **1–16 tracks /0–64 cues /0–60 seconds /volume0–1**, same-time author order. Rust inspect/sample never infers natural end. Source editing, bound resource directory, saved usage, WAV checks, player/executor are separate; form review applies draft only.

<a id="行为参数与音轨目录"></a>
### Track directories

`scene-audio-directory.mjs` binds a frozen saved track catalog to behavior source5/scene. Choice returns ordinary UUID text, no relation, WAV read, build, or save grant; await checks source/capability generation before existing review.

<a id="素材试听的独立边界"></a>
### Audition

`prepareSceneAudioAudition(source,catalog,resourceId,ports)` detaches source5 before await, compares freshly read branded directory, validates bytes. WebAudio receives admitted memory only for one-track play/pause/resume/seek/dispose; source/session changes revoke late playback. Audition time is not author cue/runtime project control.

<a id="首次场景声音创建"></a>
### First audio creation

`scene-audio-create-plan.mjs` reuses Rust validation; directory/request/receipt/unknown save are distinct. `audio.create` v10 publishes source/record/scene association with frozen recovery dependencies. Missing host command disables only this independent controller.

<a id="项目目标与运行入口的区分"></a>
### Build target versus scene entry

`build-target.mjs` dispatches scene/project plans and distinguishes target source from entry visit. Assembly plan consumes author World; Node freezes deduplicated resources together, Godot owns member paths. Session archives under project ID, delegates entry subplan to old readers. Backend manifest/catalog v2 explicitly preserve assemblies; older forms readable. Ordinary registered atomic author save is independent.

<a id="项目行为声音控制"></a>
### Behavior audio

`project.audio-control` admits current-visit bound play/stop of declared tracks. Drain events, audio, then switch/finish. `cues:[]` allows behavior-only audio. Read-only observation reveals separate frozen binding/track sources without player/command authority.

<a id="场景到组装的作者边界"></a>
### Seed an assembly from a scene

`openForScene(sceneId)` differs from `open(documentId)`. Reread `assembly-list`, check saved scene/session/token, prefill local membership/entry; full review/revision-safe save must confirm before `applied` changes build target/clears old plan. No temporary author file/fake project source/backend call. Explicit load/new/confirmed save releases seed ownership; scene-instance build rejection remains.

### Generic first-create scalar parameters

`engine/scene-behavior-create-scalar-parameters.mjs` validates fragments through the existing behavior parameter-source authority and returns lossless one-scalar set/remove candidates. It has no IO, DOM or save authority. The optional first-create UI owns incomplete typed input per binding/script, with explicit insertion and aggregate dirty guards; the parent retains complete JSON, fresh review and ordinary `behavior.create` publication. Raw JSON remains available and source changes cannot silently overwrite a typed draft.

The two typed Lese operations use the same pure functions after the existing saved creation-context/provenance checks. Complete results must fit the current 4 KiB String limit; there is no truncation or new publisher. That scalar slice preserved its preceding 27 signatures/grants, independent task scope, native worker/profile, author formats and runtime protocols. This adapter split preserves a future native GUI/domain carrier boundary without claiming that the JS helper itself has been ported to Rust. See [behavior guide](SCENE_BEHAVIORS.md#configure-parameters-during-first-creation) and [scoped evidence](test-results/behavior-scalar-authoring/README.md).

The earlier [first collection task](FIRST_2D_COLLECTION.md) exercised these boundaries across existing scene/physics/source/behavior services: ordinary authoring produces the same registered workspace later consumed by build planning and real backend execution. That integration used Lese for saved identities and shared pure parameter edits, without GUI ownership or physics/input-map/assembly write ports. It added verification and a tutorial without a domain/runtime change. The later first-physics slice below adds its own reviewed physics proposal; input-map/assembly writes remain unmapped.

### Assembly draft and new input-map continuation

Four portable modules coordinate this round trip. The [Studio wiring](../web/modules/app-studio-assembly.js) connects them through callbacks.

| Owner | Scope |
| --- | --- |
| [Document editor](../engine/editor-input-map.mjs) | Separates **Edit** from **Create**, validates the reviewed destination and returns changes to the current source draft. Ordinary Save owns publication. |
| [Return coordinator](../engine/assembly-input-map-return.mjs) | Holds a private ticket, the original workspace ID and the state of one return attempt. The [panel](../web/modules/app-assembly-input-map-return.js) receives button availability and a message. |
| [Build selection](../engine/project-build-assembly-return.mjs) | Reopens the original target and checks its ID, kind, source path and availability after a fresh directory read. An empty initial target is valid. |
| [Assembly editor](../engine/project-assembly-return.mjs) | Keeps a detached copy of the form and its saved baseline. Checks the fresh catalog against the original members, document type, source and selected map. Restores the form without reusing an earlier review. |

A successful map save can advance the World revision. It adds a candidate to the catalog. The author still chooses the map, reviews the assembly and saves it separately. Cancelling the picker preserves the previous choice. A failed save leaves the map in the source editor.

Each explicit return captures the current clean editor. A change of source, project or editing permission observed during a read retires that attempt, even if the old values reappear. The coordinator allows its own directory reads while unrelated work blocks return. Failed checks preserve the private ticket for another attempt. Once the assembly accepts the form, the two callers consume their tickets even if focus moves immediately afterwards. Closing Studio loses these in-memory settings.

See [author steps](PROJECT_ASSEMBLY.md#create-an-input-map-and-return-to-an-assembly-draft), [Lese scope](LESELANG_CONTROL.md#incremental-assistant-integration), [round-trip checks](test-results/editor-input-map/README.md) and the [original walkthrough](test-results/assembly-input-map-return/README.md).

<a id="动画创作状态表与运行观察"></a>
## Animation authoring, state tables, and observation

Rules are shared Rust; source proposals/catalogs/codecs/emitters/runtime/observations have independent contracts. Detailed requests and historical compatibility remain in the [engine index](../engine/README.md), [animation guide](SCENE_ANIMATION.md), and [pre-revision Chinese reference](ARCHITECTURE.zh-CN.md).

<a id="项目动画控制的独立边界"></a>
### Transport

Rust `sceneAnimation.transport` validates complete declaration/previous state/explicit time/command, returns checked playhead; JS owns request-ledger orchestration, not time rules. Godot ports require frozen visit/binding. Submission is not execution; observation grants no command authority.

<a id="命名片段的独立边界"></a>
### Named clips

Schema3 adds bounded UUID clips with optional `sampleClip/clipTransport`; whole-animation APIs retain old shapes. Selection/playback/completion identities remain distinct; names never infer targets.

<a id="行为参数的动画片段目录"></a>
### Clip directories

`scene-animation-directory.mjs` binds saved scene/behavior source5 to Rust-validated clips; animation **128 KiB**, behavior **32 KiB**. Old/empty catalogs stay empty; UUID choice creates no hidden relation/reference protection/save grant.

<a id="动画片段使用位置与只读来源"></a>
### Clip usage

`scene-animation-usage.mjs` matches complete UUID text in saved parameters, with private catalog and exact UTF-16 source. It cannot infer dynamic references; failed queries are not zero usage. Current form/name and saved match are separate.

<a id="事件与动画的脚本组合"></a>
### Event-animation starters

Ordinary `godot-project-animation-event` TXT combines existing subscribe/select/play; save/bind normally. Synchronous handled means request submitted, not applied. No new event/animation semantics.

<a id="动画整段时长变换的作者边界"></a>
### Retime

Rust proportionally changes duration/keyframe/clip times, retaining IDs/order/values/interpolation/grid. Precision-collapsed distinct times reject atomically. Local helper → source proposal → review → save, without JS fallback/runtime time effect.

<a id="动画轨道复制与实例目录边界"></a>
### Track copy

Rust copies/appends with only new track/instance IDs, atomically rejecting collision/budget. Host allocates UUID/checks saved targets/form; result is not approval. Structural proposal preserves bytes outside array, no runtime clone/resource binding.

<a id="动画自然完成的独立边界"></a>
### Natural completion

Ledger validates nonloop endpoint via Rust `command:null`, not a fabricated behavior event. Subscription/delivery/cutoff/source checked; loop/pause/stop/cancel/stale generation cannot complete. Runtime7 introduced the record; later target contracts revalidate it.

<a id="动画状态表与源码生成边界"></a>
### State tables and emitters

Rust validates initial/state keys/event/completion edges/references/budgets with stable indexes. Fixed Godot emitter creates ordinary author TXT; table itself reads no scripts/engine. Emitter version differs from wire version.

<a id="状态表声明与原文再次编辑"></a>
### Generated-source reediting

`animation-state-script-source.mjs` embeds versioned comments; Rust admit and full regeneration equality required. Private source5 edit proposal alone applies draft; a marker/parse/graph is not write authority and modified arbitrary scripts are excluded.

<a id="脚本参数接口与绑定修复边界"></a>
### Parameter interfaces

`script-parameter-interface.mjs` checks bounded scalars/missing/duplicates/types/reference syntax; discovery requires known codec full regeneration. Binding repair is an explicit reviewed draft, never automatic unknown-script writes.

<a id="保存态脚本使用位置与来源导航"></a>
### Script usage

`script-usage.mjs` enumerates saved script UUID/type/exact JSON ranges; Node checks registration/relations and brands catalog/navigation. Invalid source is not zero usage. Guarded source navigation neither interprets script nor grants editing.

<a id="状态表静态图与字段定位"></a>
### Static graphs

`animation-state-graph.mjs` admits the complete current table using correct unconditional/scalar/branch/source/combined Rust domain. It maps checked declarations/stable form IDs, not live paths; collapse/table/session changes revoke old location tickets.

<a id="事件载荷条件与生成器版本"></a>
<a id="显式有序事件分支"></a>
<a id="动画条件来源与后端读取"></a>
<a id="动画平面条件组合"></a>
### Conditions and source codecs v2–v5

Scalar conditions use strict Rust comparison, no coercion (v2 emitter). Explicit `eventSelection:"firstMatch"` uses declaration order and validated fallback (v3); a matched transition that fails execution does not try fallback. Optional `selector:{kind:"projectState",key}` selects existing `read_state` rather than default event payload (v4); missing/wrong type does not match. Flat `combine:"all"|"any"` allows **1–8 scalar leaves**, no nesting/extra fields, **32 KiB whole table** (v5); runtime and manual orchestration short-circuit in order, never evaluate unreached leaves. Old domains reject unknown new fields rather than strip them.

<a id="动画状态快照与冻结来源"></a>
<a id="动画状态进入记录的独立边界"></a>
<a id="动画控制器历史回看的边界"></a>
<a id="动画进入来源的独立边界"></a>
<a id="项目事件回看的独立边界"></a>
### Frozen controllers, entries, and history

Only complete exact known v1–v5 codecs enter `project-animation-states.mjs`; no current-source substitution. Runtime9 records real successful entry with visit/binding/state/clip/time/executed cutoff; self reentry gets its own sequence. State names derive from frozen directory, not adjacent select/play.

`project-animation-state-review.mjs` groups admitted visit/scene/binding history, prior/next/current entry, post-cutoff commands, terminal sample. Selection survives valid append, new session revokes source tickets. Runtime10/11 add `initial|direct|event|completed`; event/completion cause is validated sequence/subscription, not inferred contents. Godot wrapper authenticates real callback/message scope; direct calls cannot borrow unrelated deliveries. Runtime9 explicitly lacks causes; no edge ID/per-condition results/live graph exists. `project-event-review.mjs` admits p3–p11; causal linking unavailable p3–p9. Independent event/animation views connect via host ports, not sibling DOM or guessed command adjacency.

<a id="动画排队请求的独立观察边界"></a>
<a id="音频排队请求的独立观察边界"></a>
### Queued media requests

Domain readers validate frozen target/origin/track/command; `project-queued-requests.mjs` shares prefix/clock/FIFO/retention/finalization. Accepted is not applied; applied must match admitted command/current exact frame, discarded only real abort cleanup after error. Each domain independently has **256 IDs/reservations /64 pending /128 default terminal tail /512 prefix attempts /16 KiB line /128 diagnostics**. Pending means missing evidence, even if backend command already ran. Exceptions/cancel never replay or guess outcomes. Node stores independent `animationRequests`/`audioRequests`; strict known generation sidecars/copies/fingerprints prevent downgrade. Audio applied is not device sound. Full semantic-ledger pruning/event-request identity/continuous runtime remain unimplemented. See [middleware](BACKEND_MIDDLEWARE.md#animation-queued-requests).

<a id="逐实例正式动画运行边界"></a>
## Instance-scoped animation

Author schema4 explicitly stores `playbackScope:scene|instance`; read never migrates, explicit instance save upgrades, returning scene does not downgrade. Animation plan3 declares scope/ownership and requires `animation.instances2d` only where needed. Multiple bindings on one instance share playback state.

Instance projects use base generator0.20/runtime11/manifest12; same-target new commands alone invalidate completion, targetCommandSequence identifies playback and commandSequence is global cutoff. Ports authenticate original port/real behavior/frozen binding/visit/target; GDScript is not sandboxed. Scene-controller0.19/p10/11, completion0.16/p7/8, plain0.11/p4/5 remain distinct base paths. Require project assembly; single-scene/Bevy reject instance runtime. Saved instance preview is independent: formal stop retains clip/samples local0, preview stop removes temporary override.

<a id="动画目标回看的独立边界"></a>
### Target history

`project-animation-target-review.mjs` groups complete admitted visit/scene/explicit target; same-instance bindings merge, different instances/visits do not. Completion anchor comes from validated target sequence (0=null), global cutoff separate. View only selects/reveals source, not live playback or assertions.

<a id="手动试算与作者草稿的边界"></a>
## Manual trials are separate data

<a id="手动事件试算的独立边界"></a>
### One trial

`animation-state-event-preview.mjs` admits complete table/sample, rejects getters/cycles/unknown/excess input; shared values **64 keys /16 KiB**. Rust compares actual reached scalars; JS orders/short-circuits. Unreached leaves get no fabricated actual/matches. Inputs/results never affect author getValue/onChange/review signatures; real-engine NUL differences are separately recorded. No playback/save/runtime control authority.

<a id="连续手动试算的独立边界"></a>
### Trial sequence

`animation-state-trial-sequence.mjs` binds pending results to exact predecessor private brand; explicit append changes predicted state, no match retains it, self-loop remains. Prefix slicing makes new identity. Completion step states its current-playback-completed assumption. **32 steps /64 KiB normalized samples**, atomic limit failure; table change clears path, sample change only pending result.

<a id="手动试算用例的独立边界"></a>
### Trial case

`animation-state-trial-case.mjs` bounded duplicate-key-rejecting JSON saves initial state/normalized sample/manual expectations only. Only create/parse brands serialize/rerun. Admit current full table first, stop marking execution after first mismatch. No author table/project identity/trusted receipts/play commands; import does not execute, parse failure preserves old loaded object.

<a id="用例编辑缓冲与载入对象的边界"></a>
### Case editor buffer

Independent JSON raw/editor session parses a candidate; parent checks ownership then atomically replaces loaded case/clears report. Cancel retains case; late reads invalidated. Author-table changes may clear report without losing separate JSON draft. Close/reset disposes session without author onChange. Raw runtime tail retention is independent from cumulative admission/lifecycle; semantic observation uses admitted callbacks/full finite ledger, not raw array presence. See [run retention](PROJECT_BUILD.md#运行记录与留存).

<a id="2d-完整工作流目标与场景导航"></a>
## Complete 2D workflow and navigation

[0.5.0 acceptance](MILESTONE_0.5.0.md) requires two games from blank to standalone release, HUD/menus/retry/pause, cross-launch saves, sustained runtime, migration. Current HUD is a separate read-only author/display contract, revision-safe save, first-create three-file **v14**, optional Godot0.45 screen layer. It grants no command authority, and no-HUD paths/wire remain. [Reference-game composition](test-results/topdown-game-flow/README.md) validates start/win/lose menus, P pause/resume, R restart, real gameplay, and relocated generated ZIP, not the entire milestone or a new installation.

Official [navigation starters](SCENE_NAVIGATION.md) use existing visit ports. Only exact source gets frozen-member target diagnostics; action-name hints are separate, custom scripts are not scanned for inferred meaning. Ordinary TXT save/binding remain.

<a id="重试状态覆盖与成员重建"></a>
### Retry

[Different-member retry](SCENE_RETRY.md) atomically admits target plus scalar initial values through independent port, competing-navigation and budget guards; generator0.46 applies once at safe exit after queues drain. Rejected/end/abort requests apply no overrides. Project/animation ports and monotonic facts remain.

<a id="重启保留会话替换当前访问"></a>
### Restart

[Same-scene restart](SCENE_RESTART.md) adds separate `project.scene-restart`, generator0.47 over full retry transaction; original ports still reject self. Exact source derives member/assembly capability; frozen/support recheck and explicit reader allow flag prevent downgrade. Old visit revoked, new local nodes/time, same session/untouched state/total time/quotas; optional observation marker is not permission.

<a id="暂停分离控制器与玩法生命周期"></a>
### Pause

[Pause](PROJECT_PAUSE.md) has independent capability/parameters/observation, an optional 0.48 layer above the 0.47 restart layer. Both precede the [0.50 progress wrapper](#hosted-godot-progress). `ALWAYS` engine input/focus/hint/release controller configures via bound TXT; gameplay stays `PAUSABLE`. Empty queues/no competing request/outside physics/flush required; refusal changes no state/quota. Paused ports/deferred flush close again; revoke old visit before unpausing on exit. Focus return never auto-resumes; registered actions must release. Same visit/nodes/progress, frozen game/media time, continuing host wall/output/quotas. Read-only protocol1 sideband, no new HTTP business control; no Bevy support.

<a id="菜单中立声明与内置控制器"></a>
### Menu

[Menu](PROJECT_MENU.md) pure finite declaration (≤8 items, Unicode/targets/payload bounds) requires menu+pause from exact bound source. Optional0.49 `ALWAYS` GUI authenticates visit/real input/release/safe point, delegates existing scene/retry/restart/resume/finish; no arbitrary callbacks. Pause mode only resume/finish; HUD stays read-only. Neutral scalar cost avoids JS/Godot printing dependence; tiny nonzero-to-zero tokens reject in menu parse, original JSON unchanged. No business-wire/author migration.

<a id="影视模板与执行能力分离"></a>
### Film templates

[Film](FILM_WORKFLOW.md) contributes eight authoring starters through the shared catalog. Native creation copies the types, templates and provenance digest into the project. Reopening a project reads its own definitions. Scenes and outlines use prose, storyboards use structured data, and a film scene carries no game runtime identity. The [Shorts timeline](FILM_TIMELINE.md) stores each cut in the episode, separately from estimated storyboard durations.

#### Film module boundaries

| Responsibility | Entry point | Dependency rule |
| --- | --- | --- |
| Wire names and limits | [Film contract](../engine/film-contract.mjs) | A data-only module shared by the server, clients and local adapters. |
| Edit and review decisions | [Editor actions](../engine/film-editor.mjs), [handoff](../engine/film-handoff.mjs) and [delivery](../engine/film-delivery.mjs) | Plain data in and out. The host reads the World between planning and resolving an action. |
| Interactive editor | [Episode dialog](../web/modules/app-film-episode.js) and [film requests](../web/modules/app-film-service.js) | The dialog owns selection, playback, drafts and cancellation. Film and document requests share [authentication](../web/modules/app-api-auth.js). |
| Local editor | [Film host](../scripts/lib/film-host.mjs) and [HTTP routes](../scripts/lib/film-http-routes.mjs) | One episode reader per project. The document router enforces session and access policy. Each download holds a file lease until the response ends. |
| Movie output | [Render jobs](../scripts/lib/film-render-jobs.mjs) and [local binding](../scripts/lib/film-render-service.mjs) | The job service owns admission, source snapshots, progress, cancellation and cleanup. The host supplies the availability check and renderer. |
| Recipient ZIP | [Delivery service](../scripts/lib/film-delivery-service.mjs) and [output files](../scripts/lib/film-output.mjs) | Packaging reads the approved movie without an encoder. Both CLI commands stage files outside the project and asset store and refuse to replace a destination. |
| Automation | [Lese film entry](../scripts/lib/leselang-film-service.mjs) | Only the selected catalog is registered. Timeline queries share a saved snapshot within one run. The host exposes episode reads and optional live job status. |

**What stays stable across a host change**

- The editor captures the target before asynchronous work. It checks the World, episode revision and media again before returning a draft. Applying a draft still requires an explicit Save. The latest saved cut determines render and review identity. A stale cut blocks output even if its storyboard still passes.
- For [MP4 export](FILM_TIMELINE.md#render-an-mp4-on-linux), the host copies verified media to a private directory and rechecks the saved inputs after rendering. The Linux adapter samples the preview frame and gain functions, draws with Cairo and Pango, encodes with FFmpeg and checks the streams with FFprobe. A different renderer can use the same job lifecycle. The browser verifies the downloaded movie against its hash.
- [Import for review](FILM_SHORTS.md#review-the-actual-cut) registers or reuses the completed movie once under the media registry lock. The World revision can advance. The fresh source, cut, fingerprint and registered video must still match. The editor rebuilds its report from the new directory. Only an explicit review can append a receipt.
- Historical receipts resolve against the original cut fingerprints. Delivery requires a contiguous sequence from candidate through master for the same movie and sources. The host rebuilds the plan from saved content and rechecks the bytes before serving a ZIP. [Lese](LESELANG_CONTROL.md#inspect-reviews-and-delivery) can inspect eligibility. The operator controls the actual export.

[Dependency and workflow checks](test-results/film-architecture/README.md) exercise these boundaries with both enabled and disabled local rendering.

<a id="菜单按钮目标的作者辅助"></a>
### Menu-target author helper

`project-menu-item-edit.mjs` replaces one targetSceneId token, appends an explicit scene/retry item, or edits one retry/restart values object using strict menu/JSON source rules. The shared typed-value controller holds local scalar drafts; the first-create wrapper re-encodes only the enclosing items_json String token. Semantic no-ops retain original source and review. No IO/save/inferred initial values. Independent `app-scene-behavior-menu-targets.js` owns directory request/selection/row identity, rereads full saved catalog before handing one changed String back to ordinary behavior editor. Existing proposal/review/apply/save own persistence.

<a id="首次行为创建的脚本往返"></a>
### Return from script creation

Suspended behavior form retains closure draft/stable identity; cross-region data is only project/scene ID+revision/backend-language intent through restricted assembly ports. `app-scene-script-return-host.js` is DOM-free, single-use in-memory ownership, actual edit-session bound, recording path/revision only at normal save success. The receipt observes save, never changes its outcome.

Independent return prompt requires explicit action; reread directories, recheck original scene/new script, use guarded `openAuthorSource`, establish new build session, restore form/check new directory. New script's World revision is accepted but old review is revoked; empty choice never auto-selects it. Suspension holds no World write-busy lock; closed dirty form still protects exit, explicit discard clears only suspended configuration. No HTTP/format/transaction/runtime upgrade. Native replacement retains identity/source/receipt/restricted commands; current DOM focus/dialog/closures are implementation details. See [script return](SCENE_BEHAVIORS.md#创建脚本后返回场景).


## First-physics collection ownership

The first-create dialog keeps an ordered collection of raw body forms with session-reserved body UUIDs, one document identity and one active editor. Adding/removing/switching never writes author data. The pure `createScenePhysics2DCreationBodiesDraft` captures strict data. A [shared authoring rule](../engine/scene-physics2d-authoring.mjs) selects the minimum schema for every active feature across the collection. Existing edits retain at least the saved version. Rust validates the full 1–128 body declaration against that schema. The browser and Lese use the same saved-scene and source checks. `createScenePhysics2DCreationDraft` remains a strict single-body convenience. The saved creation directory owns target membership, while the existing command/transaction owns preview, source/registration/scene-relation publication and recovery. Scene motion remains a build preflight responsibility.

Two Lese reads and a separately granted first-physics proposal use that same saved service and command; the console only reviews and applies an opaque proposal ID. This brings the saved-World scope to the SDK's existing 32-operation bound, with independent task reads unchanged. It introduces no document/transaction/runtime protocol or Rust ABI change. See [control](LESELANG_CONTROL.md#first-physics-creation), [authoring](SCENE_PHYSICS2D.md) and [bounded evidence](test-results/scene-physics2d-multibody-creation/README.md).
