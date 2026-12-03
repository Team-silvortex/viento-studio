<a id="系统架构当前实现"></a>
# Architecture: current implementation

Viento Studio connects **definitions → projections → scene implementation → assembly/build → project delivery**, with author source and stable metadata at the center. This document explains ownership, data flow, and extension boundaries. Use [Project workflow](PROJECT_WORKFLOW.md) for operations, the [portable engine API](../engine/README.md) for interfaces, and [Studio modules](STUDIO_MODULES.md) for GUI composition.

Source is **0.3.3**, with **24 registered modules / 46 declared capabilities** and boot-only assembly. Source 0.3.3 includes the separated Lese runtime/control catalog, reference-game menu/pause/restart composition and existing-behavior script-return continuation; the host and domain contracts remain separate. The locally verified **0.2.0 Linux** installation does not establish installation of newer features. [Status](STATUS.md) separates source, development validation, and installation. Earlier rounds remain in the [historical snapshot](history/architecture-2026-10-25.md); this revision preserves its exact preceding text in [Chinese](ARCHITECTURE.zh-CN.md).

The current priority is a usable end-to-end creation paradigm. A future ns-nova native Studio replaces JS/Node/Web/Tauri implementations. What survives is author meaning, stable identity, command effects, provenance/revision, build/session/delivery contracts, and acceptance fixtures—not DOM state, implementation language, or HTTP routes. Maintaining two permanent GUIs or a permanent JS platform is not the goal. See [progressive native ownership](#progressive-native-ownership) and [ADR 0009](adr/0009-progressive-native-studio.md) for the current migration decision; [ADR 0008](adr/0008-native-nuis-and-bootstrap-runtime.md) and the [long-term design](NEXT_ARCHITECTURE.zh-CN.md#04-原生-idegui-迁移与副引擎) retain the original direction.

<a id="阅读与扩展入口"></a>
## Reading and extension map

| Question | Entry |
| --- | --- |
| Where does author data live? | [Authority](#data-authority-and-lifecycle), [workspace layout](WORKSPACE_LAYOUT.md) |
| How do views avoid mutual controller calls? | [Dependencies](#modules-and-dependency-direction), [module ports](STUDIO_MODULES.md) |
| What do check/apply/save each own? | [Document storage](#document-editing-and-host-storage), [shared Rust](#shared-rust-boundary) |
| Which writes are recoverable transactions? | [World commands](#world-queries-commands-and-transactions) |
| What can a typed control program do? | [Lese](#leselang-controls-studio), [control guide](LESELANG_CONTROL.md) |
| How do engines and delivery connect? | [Build/run](#build-and-run), [middleware](BACKEND_MIDDLEWARE.md) |
| What is verified/mature? | [Status](STATUS.md), [atlas](FUNCTION_ATLAS.md), [Testing](TESTING.md) |

<a id="创作与交付的接口"></a>
## Creation and delivery interfaces

Document/field authoring, OC projections, and scene workspaces connect through stable IDs, revision checks, and reviewed candidates. Shared Rust expands a Composition; a separate planner then uses existing `scene.create` to create Scene2D. Composition and Scene3D do not enter the Scene2D executable catalog directly.

`script-authoring.mjs`, an independent view, and the document host's `scripts` port provide built-in starters. `getContext` supplies session/directories; `createDraft` rechecks the private brand and full context before creating ordinary TXT draft content. Language labels grant no execution authority. Save/registration, behavior association, and backend execution remain separate. External IDE/LSP integration is not implemented; its future interface should explicitly carry URI, language, version, diagnostics, source ranges, and version-conditioned `applyDraft`.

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

## Progressive native ownership

The accepted direction is to make Studio's domains, project services and execution progressively backend-owned and native, with Nuis/ns-nova as the eventual carrier. This is a migration decision, not a claim that the current GUI or World/build planner already runs natively. New substantial domain computation should have one reusable implementation in the shared Rust core where its boundary fits; existing JS domains move in measured slices while the 2D authoring pipeline remains usable. [ADR 0009](adr/0009-progressive-native-studio.md) defines the sequence and acceptance.

| Concern | Ownership to preserve or establish | Current boundary |
| --- | --- | --- |
| Domain rules and state transitions | Typed values, explicit errors, stable identities and bounded operations reusable from native/CLI/WASM | Selected domains already use Rust; World, inheritance and much build planning remain JS |
| Saved project reads and indexes | A backend service captures coherent source/revisions and returns bounded query results | Node still reads/hashes full sources; the working-tree host shares only active World/creation/member captures and discards settled results |
| Tasks, storage and resources | Host owns jobs, cancellation/outcomes, transactions, file/device handles and resource lifetime | Existing Node/Rust/backend services remain authoritative; UI receives scoped results and references |
| Views and interaction | Drawing, hit testing, IME, focus, selection and unsubmitted control text | Web/Tauri remains the current carrier; reusable semantic drafts/history belong in their owning domains |

The first working-tree backend slice is `createStudioWorldReadServices`: one host-owned saved-state reader supplies ordinary World queries, first-behavior context and member-reference inspection, including Lese and its CLI. Only equivalent captures that are still in flight share a detached, deeply frozen observation. Every invocation resolves the bound host path; publication rechecks its canonical target. A changed root, failed capture or completed read cannot leave a reusable cached result. Consumer cancellation remains local and grants no late result or author write.

Lese starts creation/member inspection concurrently and preserves creation-error precedence; entry/final World checks and proposal application still obtain fresh evidence. Commands, frozen builds, animation/audio directories and unrelated editors retain their own reads. This is Node backend ownership, not a Rust World rewrite or asynchronous WASM implementation. See [saved-read contracts](WORLD_PROJECTION.md#backend-saved-read-ownership) and [scoped evidence](test-results/world-snapshot-backend/README.md).

The working tree moves the source-layout path's two stateless Rust operations, `sceneSource.inspect` and `sceneSource.patch`, through an asynchronous Web Worker port. This removes those calls from the UI thread; mutable layout sessions, geometry/history/save state and other existing synchronous WASM domains keep their current execution location. Request/source/session identity, cancellation and late-result rejection remain mandatory. The [source worker boundary](#asynchronous-source-worker) is a bounded implementation slice, not a native World/build rewrite or complete GUI migration.

Portable contracts preserve declared values/effects, revisions, source coordinates, review/apply and unknown-outcome behavior. JS object brands, closures, DOM nodes, route names and WASM memory pointers are carrier details. A future host may use scoped handles internally; an arbitrary serialized handle or DTO never becomes write authority. Lese, GUI and CLI continue to use the same domain services and publishers. Backend movement alone adds no Lese grant; semantic changes require synchronized typed operations and tests.

## Scene preview image ownership

The working tree separates decoded preview-image ownership from layout rendering. `engine/scene-preview-image-resources.mjs` owns opaque drawables through independent leases and an injected disposer; it imports no DOM, image decoder, filesystem or execution backend. `web/modules/scene-preview-image-resources.js` binds those leases to the exact `previewId`, `snapshotId`, scene UUID and source revision, and supplies browser canvas cleanup. Missing source revision is represented explicitly as `null`; conflicting available revisions are rejected.

A preview adopts its decoded images once. Opening a layout retains a temporary handoff lease before any asynchronous source acquisition, and the receiving editor retains its own lease before its first await. Saved Scene2D layout, unsaved-source layout, single-instance recipe layout and batch recipe layout all use this boundary. Each consumer receives an independent shallow Map containing the same drawables and treats their pixels as read-only. Releasing or replacing the parent, a handoff or one editor cannot clear another live consumer's pixels. The final release disposes each distinct drawable once; cancellation, stale openings, failed creation and renderer cleanup failures still release owned resources.

The owner bounds metadata to **128 image entries and 256 active references**. These are ownership limits, not increased scene or texture limits. `describe()` returns bounded lifecycle/provenance metadata without pixels or source text. The current WeakSet brand is a carrier-local identity check, not a portable permission or serializable authority. No completed image cache or cross-snapshot reuse is introduced. Direct callers without a resource port retain the old independent-copy behavior through one browser adapter; a supplied invalid, mismatched or released port fails instead of falling back to copying.

Image fetching, browser decoding, resampling and Canvas2D rendering retain their existing owners. The decoded target budget remains **16M pixels**, with the existing **32MiB per-canvas tint cache**. This slice removes redundant layout-image cloning; it does not move decoding or tinting into Rust or the source worker, establish a peak-memory reduction, or demonstrate native GPU execution. Author files, resource UUIDs, source revisions, Save and Lese contracts are unchanged. See [author handoffs](SCENE_AUTHORING.md#preview-image-handoffs) and [scoped evidence](test-results/scene-preview-image-resources/README.md).

<a id="数据权威与生命周期"></a>
## Task output transport and read-only control

The working tree separates raw build-task output from the status DTO. The existing `/api/project-build` status remains unchanged by default; `?raw=0` removes only `job.logs` and `job.events` before cloning and adds an explicit output-reference marker. Catalogs, diagnostics, tool state and complete domain observations retain their current contracts. This is not a complete job-summary or runtime-observation delta protocol.

`engine/project-job-output.mjs` captures a synchronous, detached page from the host's current exact job. `GET /api/project-build?output=1&jobId=...&logAfter=...&eventAfter=...` uses absolute UTF-16 log offsets and accepted raw-event counts. It preserves the existing 32,768-code-unit / 128-record tails and reports retention gaps explicitly, including suite member resets. An enabled log page accepts 2–32,768 code units, or zero to disable that stream; event pages accept 0–128 records. Disabled streams do not advance their cursors. Each portable output DTO, including its metadata, fits 1 MiB when serialized as UTF-8 JSON, returning an event prefix when needed. The HTTP success envelope and headers add transport overhead; this is not a bound on the complete wire response or process memory. Future cursors, a missing/replaced job and an oversized individual event fail explicitly. Repeated cursors are stateless reads.

The browser output controller owns one in-flight read and bounded display buffers, independently of execution controls. Build-tab visibility requests event deltas for the existing behavior list; logs are requested only while raw details are open. Same-owner ranges merge without duplicates. New retention floors evict old view data; dialog, backend, target and job changes retire late results. Unchanged data keeps existing log/behavior nodes. Legacy full status payloads remain supported without silently retrying a failed compact request as a full read.

A separate Lese `host-task` request scope exposes three typed reads under `studio.task.read`: current task, task summary and at most 256 UTF-16 log units per call. It uses the same host-owned job service, with entry/final admission identity checks and no World snapshot reads. Status and output may advance during a verified run; replacing the job invalidates it. The default saved-World scope keeps its 22 operations and grants. The native worker/profile, author/runtime formats, existing command/cancel publishers and Save remain unchanged. See [control](LESELANG_CONTROL.md#host-task-read-scope), [workflow](PROJECT_WORKFLOW.md#observe-build-task-output) and [scoped evidence](test-results/project-job-output/README.md).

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

<a id="world-查询语义命令与事务"></a>
## World queries, commands, and transactions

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

`engine/leselang-control.mjs` declares **22 working-tree saved-World typed operations** and opaque proposal IDs: **17 reads, three pure parameter edits and two proposals**. A separately granted host-task scope adds the three read operations described above. Source 0.3.3 retains its sixteen-operation release scope. The control manifest records effects/unavailability; the source-worker execution change adds no operation or grant. `leselang-service.mjs` owns frozen saved state, callbacks, grants, expiring proposals; catalog `runtime`/`control` are discovery, never dispatch authority.

Trusted `runtime.describe()`/`createHost(options)` separate execution from domains. Default `leselang-runtime.mjs` checks local absolute executable/worker v4 before official Node SDK use. Current profile `lese.operations` follows `poll → authorize → dispatch → accept`. Requests cannot inject runtime/executable paths. Generic descriptions need no carrier-protocol number; worker v4 is the native adapter's constraint. Service still uses Node and is not browser portable. Web owns program/review only, no model or Lese WASM execution.

Only property modification and first behavior creation form complete write slices. Other commands, resource/relation catalogs, existing behavior edits, assembly/build/run/export are not fully mapped. `studio.world.read` covers reads/pure fill; `studio.property.propose` and independent `studio.behavior.propose` gate the proposals. Directory/fill reuse existing authoring/String-token rules. Preview uses `property.set`/`behavior.create`, then explicit apply uses existing publishers/three-file transaction.

One program may stage one proposal; publish only after clean worker exit, SDK single-use validation, saved-revision recheck. A service retains at most **16**, expiring **five minutes** after publication. Apply receives ID only and consumes it before publish. Disconnect/cancel/bad receipt gives **unknown** outcome, no automatic retry/rollback. GUI/CLI/Lese share domains; game behavior stays engine-side.

Pinned upstream SHA `1122a926b1aa80973dc526dc17180d39ff1fa577`, MIT vendored SDK with **27 generated runtime JS modules**/input-output digests, no added npm runtime dependencies. Worker preparation explicitly populates application cache; discovery checks file/executable permission only, no download/compile. Preparation uses `cargo +stable --locked --offline` over upstream Rust1.98 pin; local Rust1.95 receipt is separate.

`org.viento.leselang-control` / `workbench.leselang` depends on document+World and is boot-only. Module/host/runtime/write-policy are separate. Upstream Lese 0.2.4 WASM uses `javascript.registered`/start3/JSPI, incompatible with current pinned profile/worker; runtime separation is not an SDK upgrade or WASM connection. [Lese guide](LESELANG_CONTROL.md) defines actual coverage and real VM validation, including current reference-game parameter reading/review.

<a id="构建与运行"></a>
## Build and run

Only saved source builds. Explicit registered relations select behaviors/audio/animation/physics/camera/HUD; narrative/type names/preview selection grant no executable meaning.

```text
Saved source/registration → barriers/revision recheck/resource freeze
  → strict source index/model → neutral plan/source map → support checks
  → trusted registry/selected adapter → checked manifest/bytes
  → separate run copy or generated-project delivery → admitted observations
```

Operations/platform/plans/capabilities and host implementation trust are independent. Generator `backend.sha256`, `executionAdapter`, tool version/binary digest, and every inventory byte must match. Legacy compatibility is explicit; never switch backends silently. Godot offers declared headless/window/capture; Bevy data imageless ECS; Bevy Rust separately compiles frozen TXT using temporary `--locked --offline` Cargo. Author language is not a sandbox. No embedded viewport/offscreen/GPU/native backend exists. See [Middleware](BACKEND_MIDDLEWARE.md), [Bevy](BEVY_BACKEND.md).

Saved preview has an independent lifecycle with frozen model/short-lived image bytes. `sceneEditing`, source locations, organization are preview sidebands, not executable plan/save grants. One-source `captureSceneDraftPreview` limits **128 KiB UTF-8**, SHA-256 baseline, clones observation/rederives; no executable snapshot. Failure preserves last valid view with provenance; build still reads disk.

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

Source layout drafts bind preview/digest/save baseline/instance order and recompute complete candidates. The working-tree GUI routes initial inspection, review patching and final apply preparation through the asynchronous port below. After every await the owner rechecks document/scene/source mode/session before memory apply. Normal Save detects disk conflicts. No World/save port or cross-view unified undo is granted.

### Asynchronous source worker

`scene-source-tasks.js` owns one reusable module Worker and exposes only `inspect(content,{signal})` and `patch(content,changes,{signal})`. `scene-source-worker.js` initializes the same Rust WASM binary and dispatches the existing stateless source operations. Request/result guards preserve the 128 KiB source bound and existing coordinate semantics; the port owns no mutable layout session, file, World command or normal-save authority. Worker unavailability fails explicitly; this GUI path has no synchronous fallback.

The singleton admits **one active task and no queue**. A competing request is rejected as busy. Request/worker identity rejects stale receipts. Cancellation and the default **15-second** timeout terminate the worker, including a synchronous WASM call already executing there; a later admitted request can create a fresh worker. Closing or replacing a source-layout session aborts its own work. These are source-task lifecycle rules, separate from the native Lese worker and engine-run tasks.

The browser loader shares one cached byte snapshot of the core, bounded at **4 MiB**, with the main-thread core and source worker. Caller-owned copies are transferred without detaching that cache. The worker has its own WASM instance and memory; module loading, temporary byte/source/result copies and the retained cache add memory costs. The byte bound is not a bound on total process or WASM memory. No zero-copy, capacity or general responsiveness result follows from the execution move alone.

Source preview → layout → full-text review → guarded editor-memory apply → ordinary Save retains the original source revisions, save baseline, raw-source fidelity and external-conflict checks. Source/session edits, observed ABA and closure cannot authorize a late apply; operational worker failure retains the local geometry and an unchanged valid review. The same twenty-two Lese signatures/grants and existing publishers remain. [Scoped source-worker evidence](test-results/scene-source-worker/README.md) records verification separately from this implementation boundary.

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

[Pause](PROJECT_PAUSE.md) has independent capability/parameters/observation, optional0.48 wrapper; no pause retains0.47. `ALWAYS` engine input/focus/hint/release controller configures via bound TXT; gameplay stays `PAUSABLE`. Empty queues/no competing request/outside physics/flush required; refusal changes no state/quota. Paused ports/deferred flush close again; revoke old visit before unpausing on exit. Focus return never auto-resumes; registered actions must release. Same visit/nodes/progress, frozen game/media time, continuing host wall/output/quotas. Read-only protocol1 sideband, no new HTTP business control; no Bevy support.

<a id="菜单中立声明与内置控制器"></a>
### Menu

[Menu](PROJECT_MENU.md) pure finite declaration (≤8 items, Unicode/targets/payload bounds) requires menu+pause from exact bound source. Optional0.49 `ALWAYS` GUI authenticates visit/real input/release/safe point, delegates existing scene/retry/restart/resume/finish; no arbitrary callbacks. Pause mode only resume/finish; HUD stays read-only. Neutral scalar cost avoids JS/Godot printing dependence; tiny nonzero-to-zero tokens reject in menu parse, original JSON unchanged. No business-wire/author migration.

<a id="影视模板与执行能力分离"></a>
### Film templates

[Film](FILM_WORKFLOW.md) contributes eight ordinary author starters via the shared declarative catalog. Native creation copies types/templates/provenance digest; opening never rereads app catalog. Scenes/outlines use prose, storyboards generic structured data. Type `scene` grants no game identity; estimated duration is not a timeline. Stable media IDs/export/import and character-owned background remain. No old package/digest/schema/transaction/runtime capability is changed. Shot execution/render delivery need independent contracts.

<a id="菜单按钮目标的作者辅助"></a>
### Menu-target author helper

`project-menu-item-edit.mjs` losslessly replaces one targetSceneId token or appends explicit scene/retry item, using strict menu/JSON source rules. No IO/save/inferred initial values. Independent `app-scene-behavior-menu-targets.js` owns directory request/selection/row identity, rereads full saved catalog before handing one changed String back to ordinary behavior editor. Existing proposal/review/apply/save own persistence.

<a id="首次行为创建的脚本往返"></a>
### Return from script creation

Suspended behavior form retains closure draft/stable identity; cross-region data is only project/scene ID+revision/backend-language intent through restricted assembly ports. `app-scene-script-return-host.js` is DOM-free, single-use in-memory ownership, actual edit-session bound, recording path/revision only at normal save success. The receipt observes save, never changes its outcome.

Independent return prompt requires explicit action; reread directories, recheck original scene/new script, use guarded `openAuthorSource`, establish new build session, restore form/check new directory. New script's World revision is accepted but old review is revoked; empty choice never auto-selects it. Suspension holds no World write-busy lock; closed dirty form still protects exit, explicit discard clears only suspended configuration. No HTTP/format/transaction/runtime upgrade. Native replacement retains identity/source/receipt/restricted commands; current DOM focus/dialog/closures are implementation details. See [script return](SCENE_BEHAVIORS.md#创建脚本后返回场景).
