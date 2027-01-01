<a id="可移植引擎"></a>
# Portable engine API

`engine/` contains portable rules, models, planners, and observation contracts without DOM, Node, HTTP, Tauri, or a concrete execution engine. Hosts provide IO, digests, asset bytes, processes, and persistence. Shared Rust/WASM owns migrated domain rules; JavaScript captures provenance, validates receipts, and orchestrates ports.

This index describes source **0.4.2**, including the separated Lese runtime and control catalog, saved capability requirements, reviewed authoring helpers and [player progress](../docs/GAME_PROGRESS.md). The portable progress contract defines saved values and revisions. Host services own persistence and the separate read-only Lese scope. [Status](../docs/STATUS.md) tracks source releases, tested installations and platform evidence. The exact previous document is retained in [Chinese](README.zh-CN.md); the [historical interface snapshot](../docs/history/engine-2026-10-25.md) retains earlier requests, compatibility details, and validation conditions. Native ns-nova replacement should preserve semantics/contracts/fixtures, not require the current JS carrier.

<a id="调用边界"></a>
## Call boundaries

| Data | Contract |
| --- | --- |
| Source/logical paths | `sourcePath` is project-relative with `/`; author content uses logical paths or `asset:<UUID>`, never absolute paths or `content://` handles |
| Proposals | Source revisions, private in-process brand, exact target/start values bind them; JSON cloning cannot copy authorization |
| Async ports | Detach before await; recheck source/session/capability generation after return; complete candidate validation never replaces the final memory guard |
| Domain/view | Frozen data/proposals versus local selection/raw input/temporary clock; field fill, Apply, Save are separate |
| Execution | Backend support and host permission checked separately; plans/samples/observations carry no process/general file permission |

<a id="数据与解析"></a>
## Data and parsing

| Module/API | Responsibility |
| --- | --- |
| `parseSourceContent(content,sourcePath,descriptor)` | Parse Markdown/text/JSON/YAML by declared document type |
| `buildDocumentLayout(parsed)` | Generic sections, field groups, content blocks; metadata follows type layout |
| `createDocumentFieldDraft`, `serializeFieldDraft` | Lossless source-range editing, preserve untouched bytes/BOM/newlines/comments; host still checks `fieldValueValid` |
| `prepareMediaDraft` | Insert registered `{type,src:'asset:<UUID>',caption}` image/video/audio reference; no import |
| `createProjectModel(defaults)` | Host-injected layout/template defaults; explicit project definitions do not fall back by builtin filename; no template reads |
| `document-model.mjs`, `document-contract.mjs` | Registration/ownership, compatibility assembly, shared DTO; presence does not imply platform support |
| `resource-package.mjs` | Cycle-safe dependency closure by stable IDs; ZIP/byte checks/import transaction belong to host |
| Projection module family | Subtemplate inheritance/embedded snapshot/config/dependency and two-file create/update planning |
| `json-source.mjs` | JSON.parse values, dependency-free bounded UTF-16 source scanner, decoded duplicate-key refusal; independent from YAML CST |
| `world-scene-field.mjs`, `scene-field-receipt.mjs` | [Saved Scene2D instance and field reads](../docs/WORLD_PROJECTION.md#trace-a-saved-scene-field) in Studio 0.4.8. Rust binds each occurrence to a scene or mapped projection field. The host checks original source revisions. |
| `scene-field-preview.mjs`, `editor-scene-field.mjs` | [One-instance edit preview](../docs/WORLD_PROJECTION.md#preview-a-change-to-one-instance) backed by Rust. The editor separately checks the selected occurrence, current World and exact source before a single undoable change. |
| `scene-projection-uses.mjs`, `projection-uses-receipt.mjs` | [Saved projection uses](../docs/WORLD_PROJECTION.md#find-uses-of-a-shared-default) share the Rust field resolver with inspection. The receipt binds inherited keys to the scene, instance and source revision. |
| `projection-draft.mjs` | [Shared edits](../docs/OBJECT_PROJECTIONS.md#review-a-shared-change) compare typed draft and saved values, identify conflicting fields, validate the returned preview and select affected instances. |
| `build-scene-changes.mjs`, `build-scene-review.mjs` | Rust pairs saved assembly members, classifies paths and inputs, and pages a validated receipt. [Opening a source](../docs/PROJECT_BUILD.md#compare-saved-scenes) requires fresh registration and bytes. |
| `scene-model.mjs`, `scene-identity.mjs` | Scene2D v1/v2/v3, effective projection/source; v2/v3 instanceId distinguishes instances, objectId remains definition |
| `scene-groups.mjs`, `scene-structure.mjs` | Stable organization groups/outline/preview envelope, no transform/visibility/behavior semantics |
| `scene-draft-preview.mjs` | One registered source override, 128 KiB UTF-8 and SHA-256 baseline, clone/rederive observation; no executable snapshot/save authority |

Parsed/index/World fields are source projections, not another writable database. JSON ranges are BOM-inclusive UTF-16 half-open spans; scanner size/depth/node and transaction-version compatibility rules remain bounded. See [historical parsing detail](../docs/history/engine-2026-10-25.md#section-01).

<a id="场景创作工作流"></a>
## Scene authoring workflow

`validateSceneAuthoringCandidate(kind,proposal,payload,{sourceRevision})` synchronously checks full candidate/source/target/ordered changes, returns a small frozen receipt, no save grant. `createSceneAuthoringWorkflow(options)` orchestrates source/catalog/preview/digest/apply/notify ports; each entry owns a session/receipt and disposes temporary preview. See [authoring](../docs/SCENE_AUTHORING.md).

`listScriptStarters()` / `prepareScriptDraft(context,request)` in `script-authoring.mjs` yield Godot GDScript/Bevy Rust ordinary TXT proposals. `prepareScriptDraftApply` rechecks current session/source/type directories; no UUID/relation/file/execution. Existing behavior/audio/animation/physics edit/source domains apply ordinary drafts; host owns Save.

`proposeSceneBehaviorBindingCopy({bindings,sourceBindingId,targetInstanceId,bindingId,instances,sourceObjectIds})` validates current raw form/data/count/existing source/target, returns detached editable binding. Caller allocates UUID. Preserve raw parameter strings (incomplete numbers/empty/newlines), signal order, UUID text inside parameters. At most **32 bindings** per document. Semantic/source/dependency/save checks stay with original workflow; no renderer/IO/random/backend dependency. See [copy](../docs/SCENE_BEHAVIORS.md#复制当前绑定到场景实例).

First-create helpers are separate: `scene-behavior-create-parameters.mjs` validates raw per-binding values and explicitly fills recognized missing interface fields; `scene-behavior-create-references.mjs` binds strict create source and proposes String replacements for instance/member/action; `scene-behavior-create-audio.mjs` owns a track-directory brand and uses native/WASM audio validation for String replacement. No code evaluation/IO/save/hidden relation/play grant. Missing core has no JS rule fallback. Async fill rechecks session/source/whole reviewed declaration budget before existing full `behavior.create` validation/transaction. See [first parameters](../docs/SCENE_BEHAVIORS.md#首次创建时配置参数).

## Scene preview image resources

`createScenePreviewImageResources(images,{provenance,disposeImage})` in `scene-preview-image-resources.mjs` adopts opaque drawables and returns a lease with `retain(expectedProvenance)`, `getImages()`, `release()` and `describe()`. Exact provenance contains `previewId`, `snapshotId`, `sceneId` and `sourceRevision` (SHA-256 or explicit `null`). Each lease returns independent shallow Maps, rejects use after release and binds new consumers to that same provenance. The owner admits at most **128 entries / 256 active references**; these bound ownership metadata, not author-scene or texture capacity. The final release disposes each distinct drawable once and retires the pool even if disposal fails. `describe()` contains bounded lifecycle/provenance metadata and disposal-failure counts, no pixels or author source.

The pure module opens no files and imports no DOM, decoder or renderer. The browser adapter captures provenance from an admitted preview, injects canvas cleanup and centrally preserves independent copying for legacy bare-Map callers. A supplied invalid, mismatched or released lease fails rather than selecting that fallback. The in-process weak brand is not portable authority; a future host needs an equivalent scoped lifetime contract, not serialized JS object identity.

Saved/source Scene2D and single/batch recipe layout retain their own reference before asynchronous opening and release on close, failure or replacement. Preview, temporary handoff and editor can release independently without clearing another live consumer's pixels. Browser decoding/resampling, per-view tinting, mutable Rust layout/history and ordinary Save remain with their established owners. No author format, protocol or Lese operation changes. See [architecture](../docs/ARCHITECTURE.md#scene-preview-image-ownership), [author handoffs](../docs/SCENE_AUTHORING.md#preview-image-handoffs) and [scoped evidence](../docs/test-results/scene-preview-image-resources/README.md).

<a id="rust-布局草稿"></a>
## Rust layout drafts

`studio-core.mjs` receives WASM via `initializeStudioCore(loadBytes)`. `dispatchStudioCore` handles geometry; `dispatchStudioCoreDraft` uses protocol1 `layoutDraft.*`; `dispatchStudioCoreSave` uses protocol1 `layoutSave.*`; `dispatchStudioCoreSource` uses stateless `sceneSource.inspect/patch`. Bounded shared buffers and strict per-domain request/receipt checks run synchronously. Optional `viento_core_scene_source_version()===1` distinguishes source-capable cores; old layouts stay usable without source patching.

`createSceneLayoutDraft(payload)` validates source/preview, retains author fields/revisions, creates Rust state. For v2/v3, instance UUID is the layout protocol's opaque selection key named `objectId`; author objectId remains a definition. v1 selects definition UUID. Rust owns setPositions/undo/redo/reset, JS caches returned positions/status. `command()` plans `scene.update`; `matches()` checks author semantics. Idempotent `dispose()` is mandatory; all other methods reject afterward.

Saved/source variants share `createSceneGeometryDraft`. `createSceneSourceLayoutDraft(model,source,{digest,sourceTasks,signal})`, where source is `{sourcePath,baseSourceRevision,content}`, verifies lowercase 64-hex SHA-256, save baseline/plan/instance order+positions/v3 group sidebands. It detaches source/model before asynchronous preparation and exposes geometry/history plus `propose()` and additive `proposeAsync({signal}={})`, **not command/beginSave/persistence**. Stateless source operations allocate no layout session; the accepted mutable geometry/history still belongs to its existing Rust session.

Optional trusted `sourceTasks` supplies `inspect(content,{signal})` and `patch(content,changes,{signal})`, each returning a Promise of the existing Rust **source payload**, not the complete core envelope. Inspection returns `{schemaVersion,actorCount}`; patching returns `{afterContent,changedPaths}`. The domain validates detached results and preserves existing source/coordinate limits. Ports grant no IO, author write or layout-session authority.

With `sourceTasks` configured, initial inspection and `proposeAsync` use the port; synchronous `propose()` rejects with `scene_source_layout_async_required`. A failed or unavailable async port never falls back to the synchronous core. Without `sourceTasks`, the legacy direct Rust path and synchronous `propose()` remain available. Calling `proposeAsync` without a port returns a Promise but still performs its Rust patch synchronously; the method name alone does not move computation off the caller's thread.

The factory's `signal` governs **opening preparation only**. Each `proposeAsync({signal})` receives an independent proposal signal; it does not inherit the factory signal. The host owns and aborts the appropriate lifecycle signal. Aborted preparation rejects with `AbortError` / `scene_source_layout_cancelled`; mutation, undo/redo ABA or disposal rejects an obsolete proposal before it can acquire the current geometry. The GUI supplies the bounded [Web Worker port](../docs/ARCHITECTURE.md#asynchronous-source-worker), while mutable Rust geometry/history/save operations remain synchronous on the UI thread.

`patchSceneSourcePositions(content,changes)` replaces only changed coordinate numeric tokens at Rust UTF-8 ranges; returns `{afterContent,changedPaths}`, preserving unrelated bytes/BOM/newlines/number spelling. Before/after **128 KiB UTF-8**, **64 depth/100000 nodes**, **1–128 instances**, v3 **0–128 groups/16 depth**. This validates required source structure, not the entire projection/resource/runtime model; those remain with existing planners.

`prepareSceneSourceLayoutApply(current,proposal,{digest,sourceTasks,signal})` detaches the current source/proposal, verifies baseline and recomputes the full candidate. With the trusted async port it awaits a fresh patch and digest under this apply signal; without the port it retains the legacy synchronous patch path. After every await, the host must still check current scene/source-mode/session and caller ownership before memory replacement. Apply preserves save version and reads no disk; external edits are detected by subsequent preview/save baseline checks. No cross-view undo/multi-file transaction or new Lese operation is introduced. See [source-worker scope and evidence](../docs/test-results/scene-source-worker/README.md).

Rust `LayoutSaveWorkflow` owns read/invalidate/begin/resolve/refreshed transitions, same draftId and monotonic check/save/reconcile request IDs. Wrong-phase/stale completion rejects; edits invalidate review; pending-save/unknown phases freeze geometry. JS holds reviewed source/request/receipt/digest/re-read evidence and guards async ownership. Save-success versus refresh-success are separate; unknown outcomes reconcile before republishing.

Native `LayoutDraft` undo/redo/reset return `Result<bool,CoreError>`, explicitly rejecting frozen save phases. **32 sessions /1–128 objects each /100 history batches**; handles are nonpersistent and grant no permission. Responses do not serialize full history/source. No persistent undo/cross-restart layout recovery/native GUI/Android scene entry is implied. See [architecture](../docs/ARCHITECTURE.md#shared-rust-boundary).

<a id="文件内片段组合实验"></a>
## In-file composition experiment

`expandSceneComposition(content)` uses optional Rust `sceneComposition.expand` → detached `{scene,sourceMap}`, no UUID/World/file access. `resolveSceneCompositionPreview(observed,recipeId,{digest})` maps sources/preview to recipe without synthesized observation/build snapshot/sceneEditing; caller retains ordinary Scene2D handling for other formats.

| Module | Draft / Apply API |
| --- | --- |
| `scene-composition-layout.mjs`, `scene-composition-batch-layout.mjs` | Single/batch positions, retaining template/override/placement provenance |
| `scene-composition-overrides.mjs` | `createSceneCompositionOverrideDraft`, `prepareSceneCompositionOverrideApply`: set/restore local fields |
| `scene-composition-fragments.mjs` | `createSceneCompositionFragmentDraft`, `prepareSceneCompositionFragmentApply`: shared declaration propose/proposeEdit; never fill undeclared fields from effective values |
| `scene-composition-placement.mjs` | `createSceneCompositionPlacementDraft`, `prepareSceneCompositionPlacementApply`: set/remove whole placement offset; zero differs from absent |
| `scene-composition-placements.mjs` | `createSceneCompositionPlacementsDraft`, `prepareSceneCompositionPlacementsApply`: add/copy/remove placements with caller-provided IDs |
| `scene-composition-structure.mjs` | `createSceneCompositionStructureDraft`, `prepareSceneCompositionStructureApply`: add/remove shared actor, check all affected placements |

Every proposal binds source/preview/save baseline/full target/ordered changedPaths. Rust executes atomically and re-expands; host rechecks candidate/images/digest/session, writes memory only. Restore/null semantics are field-specific; shadowed shared declarations remain explicitly editable. **128 KiB /32 fragments /128 declared actors and groups**, including unplaced fragments, with independent expanded budgets. No cross-file commit/implicit inheritance migration/unified undo. [Historical requests](../docs/history/engine-2026-10-25.md#section-04).

<a id="组织分组原文创作"></a>
### Organization groups

`createSceneCompositionGroupsDraft` / `prepareSceneCompositionGroupsApply` in `scene-composition-groups.mjs`, optional `viento_core_scene_composition_groups_version()===1`: add group, edit name/parent, assign actor, remove empty leaf. Detach before await, revalidate full effects/exact patch. Each placement's group UUID stays stable/distinct. Organization changes neither positions nor executable plan; normal save. [Guide](../docs/SCENE_COMPOSITION.md#编辑共享片段的组织分组).

<a id="片段定义原文创作"></a>
### Fragment definitions

`createSceneCompositionDefinitionsDraft(model,source,{digest})` yields raw definition/placement snapshots; propose add/copy/remove/rename, then `prepareSceneCompositionDefinitionsApply` rederives source/full intent/exact patch. Add needs full declaration, copy changes definition identity only, removal requires no references, rename updates all matching placements. No instance allocation; targets empty. Independent optional definition/rename markers, original composition budgets. Same-name no-op cannot become edit approval.

`dispatchStudioCoreCompositionDefinitionLocations` maps ordered pointers to UTF-16 ranges, max **4096 pointers /4096 UTF-8 bytes each**; missing path falls back to nearest container with explicit exact flag. No write grant. [Historical detail](../docs/history/engine-2026-10-25.md#section-09).

<a id="配方到独立运行场景"></a>
## Materialize a standalone Scene2D author document

`scene-composition-materialize.mjs` consumes registered source/projection/saved preview and matching World revision before/after read, injected digest and shared Rust expansion → existing `scene.create`. Original recipe/metadata remain untouched; views orchestrate read/review/save/reconcile, not rendering/engine dependencies. “Standalone” here means a separate Scene2D author document, **not a distributable executable**. [Guide](../docs/SCENE_COMPOSITION.md#从配方创建运行场景).

`project-runtime-contracts.mjs` defines project identities/visits/event limits; `project-runtime-events.mjs` delegates per-visit scene/behavior/audio admission; `project-runtime-query.mjs` combines current objects/history. No engine/source edits. `project-audio-commands.mjs` records bounded real play/stop receipts with separate frozen behavior/track sources from project4 onward; it cannot infer device state. See [assembly](../docs/PROJECT_ASSEMBLY.md#运行中切换场景).

<a id="声音动画与二维物理"></a>
## Audio, animation, and Physics2D

| Family | Pure responsibility |
| --- | --- |
| `scene-audio-*` | Rust declaration/sample, source proposal, track/resource directories and audition preparation; bytes/WebAudio/runtime are host-side |
| `scene-animation-core.mjs` | Rust inspect/sample/transport/clip/retime/copyTrack, optional ABI gates, no JS fallback |
| `scene-animation-edit.mjs` | Retime/copyTrack helpers produce local candidates; only `createSceneAnimationProposal` creates source proposal; Apply/Save separate |
| Animation directory/usage | Saved clips, parameter UUID literal matches, private source catalog; no dynamic script inference |
| `animation-state-*.mjs` | Full-table admission, source codecs v1–v5, static graph, strict scalar/shared/flat conditions, manual trials |
| `project-animation-*`, `project-event-review.mjs` | Finite ledgers, full observation admission, frozen provenance, independent reviews; never substitute latest author files |
| Physics declaration/edit | Rust validation, explicit relation subplan, lossless source proposals; target/space catalogs and runtime separate |
| `project-physics2d-trace.mjs` | Separate identity/source/visit/budget admission, **256 samples**; no author edits or rewriting runtime coordinates |
| `project-physics2d-observation-selection.mjs` | Exact owner/visit/scene/instance/step/sequence → temporary selection; no execution/navigation/IO |
| `project-physics2d-sample-diagram.mjs` | Frozen relative endpoints/contact points/unit normals from exact admitted sample, not inferred trajectory/author geometry |
| `scene-physics2d-targets.mjs` | Saved stable target/source5/all-body membership, reread by host before Apply |

First-create `world-audio-create.mjs`, `world-animation-create.mjs`, `world-physics2d-create.mjs` plan source/record/scene relation images only; host publishes three-file transactions v10/v11/v12. Animation instance runtime/compatibility is [architecturally separate](../docs/ARCHITECTURE.md#instance-scoped-animation).

`inspectScenePhysics2D(document)` detaches then selects independent versioned Rust operation/marker:

| Author schema | Domain and actual capability |
| --- | --- |
| 1 | `scenePhysics2D.inspect`, ordinary body/sensor/character; default creation |
| 2 | `inspectResponse`, optional response marker; character stop/slide, absent=stop; only actual slide requires `physics.character-slide2d` |
| 3 | `inspectMotion`, motion marker; explicit platformer/gravity/jump/max-fall, requires slide; `physics.character-motion2d` |
| 4 | `inspectOneWay`, `viento_core_scene_physics2d_one_way_version()===1`; complete inherited response/motion validation without older optional markers; static rectangle `oneWay:{margin}` 1–64; actual field requires `physics.one-way-platform2d` |
| 5 | `inspectPlatformMotion`; static rectangle `{kind:"horizontal",offsetX,speed}`, `physics.platform-motion2d` |
| 6 | `inspectPlatformVertical`, independent marker; static rectangle `{kind:"vertical",offsetY,speed}`, only actual vertical requires `physics.platform-vertical2d`; stationary/horizontal remain representable |

`scenePhysics2DCapabilities` derives from actual fields; frozen scene/project/backend/output checks prevent capability deletion downgrade. Edit only affected leaves/schema/optional members; first explicit feature upgrades, disabling removes it without downgrading the schema. Geometry DTOs intentionally omit runtime response/motion parameters, and geometry patches preserve them. Godot supplies independent real solver/one-way/trajectory/support wrappers, while both Bevy channels reject physics. Physics plan1, creationv12, observer and project-wire versions are independent. No core velocity/grounding/engine-node state, arbitrary one-way direction, dynamic rigid bodies/joints/materials, 3D physics is implied. See [Physics2D](../docs/SCENE_PHYSICS2D.md).

<a id="物理空间视图与字段提案"></a>
### Physics-space proposals

`captureScenePhysics2DSpace(source,raw)` captures saved space; `createScenePhysics2DSpaceView(space,document)` combines checked body declaration with saved instance root geometry into a private-brand view, without images/solver/DOM/IO/write grant.

| API | Result/guard |
| --- | --- |
| `createScenePhysics2DOffsetProposal(view,bodyId,delta)` | Frozen `{bodyId,instanceId,fromOffset,offset,center,delta}`, finite 2D delta, final each-axis offset ±8192 |
| `createScenePhysics2DResizeProposal(view,bodyId,delta)` | Box full width/height delta or circle radius delta; frozen `{bodyId,instanceId,fromShape,shape,center,delta}` |
| `isScenePhysics2DOffsetProposal`, `isScenePhysics2DResizeProposal` | Original in-process branded objects only; clones/forgeries reject |
| `scenePhysics2DOffsetProposalMatches(...)` | Same view/body/exact starting offset |
| `scenePhysics2DResizeProposalMatches(...)` | Same view/body/kind/exact starting shape |

Rust final inspect enforces box1–8192/radius0.5–4096. Resize preserves center/offset/kind; offset never moves scene root. Reject unknown/unresolved/hostile/out-of-range/stale input without clamp/quantization; zero delta legal. Renderer inverse CTM computes delta; controller checks raw form/session and fills changed fields before Check → Review → Apply → Save.

<a id="world-只读投影"></a>
## World projection and command planners

`createWorldProjection(input,{digest})` maps read author content/metadata into World/Object/Resource; injected digest, no file reads. `queryWorldProjection` and `worldCommandDescriptors` share revision preconditions, execute no ChangeSet. Properties require source range/revision, never second authority. [World](../docs/WORLD_PROJECTION.md), [ADR0002](../docs/adr/0002-world-projection-and-property-authority.md).

| Planner | Scope |
| --- | --- |
| `world-command-contract.mjs` | Lightweight property request/descriptor/writeability without parser dependencies |
| `preparePropertySet(projection,content,request,{digest})` | World/object/source revisions, one lossless field patch + parse-roundtrip; host locks/publishes ([ADR0003](../docs/adr/0003-single-property-command.md)) |
| `prepareChangeSet(source,projection,request,{digest})` | Whole multi-existing-object field plan/inverse commands; host intent/barrier/recovery ([ADR0004](../docs/adr/0004-recoverable-source-changesets.md)) |
| `prepareSceneCreate(...)` | Explicit Scene2D/new source and actor/image-derived registration through same neutral planner, host two-file v5 |
| `prepareSceneUpdate(source,projection,recordContent,request,{digest})` | Lossless v1/v2/v3, field inheritance/overrides, missing dependency append; UUID-based reuse after reorder, explicit v1→v2 initializes instanceId from objectId, no downgrade; group UUID matching; shared dependencies once; same transform for v8 recovery |
| `prepareObjectCreate(...)` | Explicit UUID/type/path/content, source+record, predicted object/World revision; no template read/random ID/create; host exclusive conflict/publish/recovery ([ADR0005](../docs/adr/0005-recoverable-object-creation.md)) |
| `prepareRelationAdd(...)` | Endpoint versions/graph, one lossless metadata JSON insertion, preserve unknown number spelling; host v3 metadata transaction ([ADR0006](../docs/adr/0006-recoverable-relation-registration.md)) |
| `prepareResourceBind(...)` | Object/resource record revisions, append purpose to assetBindings via `world-record-edit.mjs`, preserve bytes; no asset read/copy/offline validation; host v4 intent ([ADR0007](../docs/adr/0007-recoverable-resource-binding.md)) |

All planners return candidates/proposals, not IO authority. Resource-binding workspace versions remain v2/v3; transactions version separately. See [scene creation/update](../docs/PROJECT_BUILD.md), [object creation](../docs/WORLD_OBJECT_CREATE.md), [relations](../docs/WORLD_RELATIONS.md), [resources](../docs/WORLD_RESOURCES.md).

<a id="文档存储接口"></a>
## Document storage ports

`createDocumentStore({storage,editablePrefixes,onWrite})` exposes `getDocByPath(path)` / `writeDoc(payload)` with existing response/conflict semantics. Host validates prefixes (trailing `/`), never takes request directories as authorization. `onWrite` invalidates cache after successful save.

| Async storage port | Required behavior |
| --- | --- |
| `transaction(path,operation)` | Serialize a logical document and compatible aliases, across service instances too; release lock after exceptions |
| Optional `writeTransaction(path,operation,{create})` | Write coordination, fallback to transaction; Node existing writes take registration lock inside document queue, creates use registration workflow; read does not create lock |
| `resolve(path,{create})` | Scope/permission, null or `{path,exists,handle}`; canonical logical path, private locator; allowed create may return nonexistent target |
| `read(reference)` | Same-snapshot `{content,version,lastModified,writeState}`; ISO time, `sha256:<64 lowercase hex>` or decimal revision, not mtime-only |
| `write(reference,content,{create,previous,documentType})` | Persist → `{version,lastModified}`; previous is exact read snapshot, exclusive create preserves original on failure, registers type/stable ID consistently |

Core treats `handle`/`writeState` as opaque and assumes no filesystem rename. Platform guarantees write/registration consistency. Memory test adapter is not Android persistence. Host errors may carry statusCode/errorCode/payload; ENOENT/EEXIST map to existing API diagnostics without leaking raw local paths. Node storage keeps scoped paths/shared queues/content fingerprints/atomic replacement/registration lock. Media/index/export/preferences stay host responsibilities.

<a id="构建执行能力与运行观察"></a>
## Build, execution support, and observations

| Module | Contract |
| --- | --- |
| `build-plan.mjs` | Scene2D v1→plan1, v2/v3→plan2, explicit behaviors→plan3; organization not execution geometry |
| `backend-capabilities.mjs` | Strict descriptor, seven operations, platform/plan/features; no tool probing/fallback |
| `execution-tool-status.mjs` | unchecked/checking/ready/unavailable; ready version/binary digest, no path/permission |
| `scene-control-program.mjs` | Global/per-instance directions, **1–64 steps /≤0.25 seconds each /≤8 seconds total /actor×step≤1024 /final release** |
| Verification case/document | Finite data/IDs/assertions for no-behavior plan2; completion/mismatch/missing samples differ; no simulation |
| Execution budget/clock/frames | Separate atomic costs, real scheduling windows, exact business output positions |
| Queued animation/audio | Frozen domain admission + shared routing/clock/FIFO/retention, not device state |
| Event positions | Original admitted event ledger + exact output frame, settled tail/all pending |
| Runtime events/query | Frozen identity/lifecycle/positions/steps, immutable observation; process cannot name author paths |
| `backend-project-delivery.mjs` | Complete-manifest/digest-bound review DTO; host validates members/bytes |

Concrete asset/language/runtime support comes from each [backend](../docs/BACKEND_MIDDLEWARE.md), never Studio module registration.

<a id="项目有限执行预算"></a>
### Finite project budget

`PROJECT_EXECUTION_BUDGET_POLICY` is frozen; `createProjectExecutionBudget()` returns frozen `reserve(costs)->boolean` and detached frozen `snapshot()`. Dimensions: eventRegistrations1024, eventPublishes128, eventDeliveries1024, eventBytes524288, stateMutations1024, audioRequests256, animationRequests256. Plain/null-prototype enumerable own data fields only; empty/zero valid; unknown/accessor/negative/non-safe-integer/excess rejects atomically without evaluating getters. Instances independent, no reset/sequences/clock.

Event bus reserves after identity/token/current capacity checks. Godot0.32 generates same policy/helper and transforms known copies, preserving old template source/inventory branches. Business sequence/state_revision/reserved_count remain identity; subscriptions/queues/raw retention separate. Single scenes get no project-budget layer. Flush/deferred/switch/restart never reset costs; no continuous switch. [Evidence](../docs/test-results/runtime-execution-budget/README.md).

<a id="项目执行调度观察"></a>
### Execution-clock API

`PROJECT_EXECUTION_CLOCK_PREFIX='VIENTO_EXECUTION_CLOCK:'`; `createProjectExecutionClockReader({runtimeReader,onSnapshot,retainedWindows=32})`, range1–8192; downstream push/finish required, getters/optional physics snapshot forwarded. Independent protocol1 exact sample includes index, `{idleFrame,physicsFrame}`, full used/total vectors and sample/rejected/finished/aborted. New pairs advance at least one axis; same pair merges, totals equal baseline+delta; invalid input preserves prior state.

Snapshot `viento-execution-clock-observation` schema1/policy1: limits, phase, total, totalWindows, windows, retention limit/count/range. waiting/recording/finished/incomplete; finish without valid terminal or with diagnostics is incomplete. **16 KiB UTF-8 line /8192 attempts /128 diagnostics**. Prefix router buffers only possible prefix and delegates other content. `finish()` original result preserved; getter/callback separate. Session/task save executionClock, failure/cancel/timeout mark incomplete, no dedicated UI. Godot0.33 samples actual counters around old0.32 policy; observation is not causal/refill scope. [Evidence](../docs/test-results/runtime-execution-clock/README.md).

<a id="项目因果锚点"></a>
### Causal anchors

`createProjectCausalAnchors(runtimeObservation,{recentPerKind=16})` validates complete project1–11 observations → detached deep-frozen `viento-project-causal-anchors` schema1. Range0–64, unknown options/accessors reject; absent ledgers create no fake nodes.

Four collections: events/animationCommands/animationCompletions/animationStateEntries, original `kind:sequence`, frozen record. Roots: recent/pending-delivery/target-baseline/latest-controller-entry. Current ready visit targets include playing/paused/stopped/finished; latest entry is not active-controller state. Edges distinguish trigger/global-watermark/playback-command; per-target completion uses targetCommandSequence, not global cutoff. Recursively retain/deduplicate references. Retention per-kind/aggregate total/retained/dropped means projection omission, not ledger deletion. Exited visits release baseline roots but remain when referenced. Top-level session/task causalAnchors do not extend old project DTO or authorize old-sequence admission. No raw-log clock inference/queue/budget ownership; queued requests remain separate. [Evidence](../docs/test-results/runtime-causal-anchors/README.md).

<a id="独立-3d-原始表示"></a>
## Independent 3D representation

`parseScene3DSource(content)` in `scene3d.mjs` → frozen `{model,sourceLocations}` through optional `viento_core_scene3d_version()===1`, `supportsStudioCoreScene3D`, `dispatchStudioCoreScene3D`, `scene3d.parse`. Rust checks strict fields/budgets/stable IDs/camera/light/clipping and original UTF-16 object ranges. `createScene3DPlan` → kind scene3d/schema1, independent of 2D. WebGL2 preview and Godot export separately consume the model/plan; no automatic 2D build admission. Source remains ordinary save authority. [3D guide](../docs/SCENE3D.md).

All nine 3D author domains have separate optional Rust probes/private proposal brands/create/prepare APIs, source5/exact patch receipt/final host session guard. Missing one disables only that domain; proposals cannot cross domains.

<a id="3d-双指导航接口010-之后的工作树"></a>
### Two-touch navigation

`touchCamera(camera,startPoints,currentPoints,viewport,distanceLimit=200000,distanceMinimum=0.01)` returns frozen detached temporary camera/null. Two local CSS points each, CSS width/height plus real drawing aspect, both distances≥4px. Scale valid basis directly without Euler pitch clamp, then pan to preserve starting-center target-depth anchor under current center using actual representable bounded ratio. Preserve direction/up/FOV/clipping. Perspective/orthographic both supported; perspective other depths retain parallax. Invalid/degenerate/overflow/unrepresentable/material precision loss rejects, no input mutation.

<a id="3d-坐标方向观察接口010-之后的工作树"></a>
### Orientation axes

`orientationAxes(camera)` → frozen three `{axis:'X'|'Y'|'Z',x,y,depth}` or null; positive world axes in screen-right/screen-down/toward-viewer components. depth>0 faces viewer. Independent of FOV/projection/translation/distance; explicit temporary up supports exact poles/free roll.

<a id="3d-正交投影视图接口010-之后的工作树"></a>
### Projection

`cameraProjection4(camera,aspect,projectionMode='perspective')` → frozen column-major16 matrix/null, excluding lookAt4; only perspective/orthographic. Perspective retains existing perspective4 output. Orthographic height `2*distance*tan(FOV/2)`, width height×real buffer aspect, original near/far right-handed OpenGL. Switching preserves target-depth center/scale, not all-depth size.

<a id="3d-临时镜头平移接口010-之后的工作树"></a>
### Temporary pan

Pure `web/modules/scene3d-math.js` `panCamera(camera,deltaX,deltaY,{width,height,aspect})` uses CSS movement/size and real buffer aspect → detached frozen camera/null. Moves position+target in current basis, tracks pointer at target depth (all depths orthographic), preserves orientation/distance/FOV/near/far/up. Zero returns detached unchanged; no author-coordinate or default orbit-distance clamp. Reject overflow/disappearing drag/material precision loss; ordinary rounding for far small geometry is allowed.

<a id="3d-标准方向的视图接口010-之后的工作树"></a>
### Standard directions

`standardViewCamera(camera,direction)` accepts front/back/left/right/top/bottom, explicit temporary up. Top is +Y with screen-up−Z; bottom−Y/up+Z; others up+Y. lookAt4/focus/orbit share basis. Author cameras without up retain world-Y orbit/pole rejection; explicit up uses continuous screen-local axes, preserving exact poles on zero orbit/scale. Snapshots copy up against external mutation.

<a id="3d-只读浏览导航未发布增量"></a>
<a id="3d-只读浏览导航010"></a>
### Object directory

`createScene3DObjectIndex(parsed)` / `queryScene3DObjects(index,query)` reuse parsed Rust model/source. Deep-frozen declaration-order rows; case-insensitive literal name/UUID search, trims query not author names. No schema/new Rust operation/edit probe/authorization.

<a id="3d-全场景取景010"></a>
### Fit scene

`sceneBounds(objects)` uses actual eight rotated corners → frozen min/max/center/radius/null. `frameSceneCamera(camera,objects,aspect)` preserves direction/FOV, uses actual aspect. Enclosing all geometry cannot promise visible pixels for tiny distant objects.

<a id="3d-画布选择未发布增量"></a>
<a id="3d-画布选择010"></a>
### Canvas picking

Pure `pickScene3DObject(frame,clientX,clientY)` in `web/modules/scene3d-picking.js` uses actual `{rect,width,height,viewProjection,objects:[{instanceId,model}]}`, Float32 uploaded matrix, nearest visible box UUID/null. Map actual client rect, build finite near/intermediate ray, test actual box surfaces/homogeneous clipping rather than unstable infinite far points. Equal depth follows LEQUAL: later declaration wins. No Rust/edit/schema/index export/host permission.

<a id="3d-选择反馈未发布增量"></a>
<a id="3d-选择反馈010"></a>
### Selection feedback

Renderer `setSelectedObject(instanceId|null)->boolean` owns temporary UUID only. Invalid/unknown/unloaded/lost-context/disposed returns false unchanged; valid/null succeeds, same value avoids redraw. setModel clears, preview resyncs; resetView retains. snapshot selectedInstanceId contains no range/write grant.

<a id="3d-单对象变换未发布增量"></a>
<a id="3d-单对象变换010"></a>
<a id="3d-对象结构管理未发布增量"></a>
<a id="3d-对象结构管理010"></a>
<a id="3d-环境原文编辑未发布增量"></a>
<a id="3d-环境原文编辑010"></a>
<a id="3d-对象属性原文编辑未发布增量"></a>
<a id="3d-对象属性原文编辑010"></a>
<a id="3d-多对象整体移动未发布增量"></a>
<a id="3d-多对象整体移动010"></a>
<a id="3d-参照位置对齐未发布增量"></a>
<a id="3d-参照位置对齐010"></a>
<a id="3d-单轴等距分布未发布增量"></a>
<a id="3d-单轴等距分布010"></a>
<a id="3d-批量复制未发布增量"></a>
<a id="3d-批量复制010"></a>
<a id="3d-批量移除未发布增量"></a>
<a id="3d-批量移除010"></a>
### Nine independent 3D author APIs

Every family provides `createScene3D<Name>Proposal(source,edit)`, `isScene3D<Name>Proposal`, and `prepareScene3D<Name>Apply(source,proposal,{digest})`, with full source/target/exact receipt regeneration before ordinary in-memory draft application. Save/external conflicts stay host-side; unrelated original bytes persist.

| Module / Name | Specific contract |
| --- | --- |
| `scene3d-transform.mjs` / Transform | Existing UUID position/rotation/size; approved numeric tokens only, no full reserialization |
| `scene3d-objects.mjs` / Objects | Add/copy/remove one box, caller explicit identity, preserve unrelated order, no media/hierarchy |
| `scene3d-environment.mjs` / Environment | Author camera/light/background/optional fog/particles; full candidate/clipping checks; temporary camera excluded |
| `scene3d-properties.mjs` / Properties | Existing name/color; missing its ABI leaves other domains usable |
| `scene3d-translation.mjs` / Translation | 1–128 selected objects, one shared displacement/full final-boundary check; not repeated single-transform or preview-selection authority |
| `scene3d-alignment.mjs` / Alignment | 2–128, one axis, explicit reference within selection, original values → one complete candidate |
| `scene3d-distribution.mjs` / Distribution | 3–128, stable coordinate/declaration order, retain endpoints; Rust rounding/range/no-op |
| `scene3d-copy.mjs` / Copy | One-to-one provided fresh IDs/common displacement, lossless appended source fragments, ≤128 total; no internal UUID allocation |
| `scene3d-removal.mjs` / Removal | Compute all deletion spans together, retain≥1; reject all-selected, no silent subset/resource deletion |

Full request keys/degenerate cases and previous slice versions are in [historical engine sections20–28](../docs/history/engine-2026-10-25.md#section-20), not current installation claims.

<a id="可选距离雾010-之后的工作树"></a>
### Optional fog

Author/plan schema1 optional `fog:{color,density}`: six-hex color, density0–1 per-scene-unit attenuation; absent/zero disabled, never implicitly inserted. `supportsStudioCoreScene3DFog()` checks independent `viento_core_scene3d_fog_version()===1`; parsing/editing fog requires it without disabling original environment support.

<a id="通用粒子场010-之后的工作树"></a>
### General particle field

`supportsStudioCoreScene3DParticles()` checks optional marker1. Schema1/plan1 `particleField` requires exactly center/extent/velocity/size/color/count/seed; absent stays absent, count0 disables. `prepareScene3DParticleField` / `sampleScene3DParticleField` reuse deterministic Rust distribution/explicit-time offsets. Temporary playback, render, author edits, backend export are independent. Rain/snow are parameter combinations, not fine-grained template types.

<a id="字面源码查找与替换规划"></a>
## Literal source search and replace

`findSourceMatches({text,query,matchCase})` → frozen nonoverlapping UTF-16 spans; empty query empty, default case-sensitive, otherwise simple Unicode case matching preserving source offsets. `planSourceReplacement({text,query,replacement,matchCase,selectionStart,selectionEnd,all})` → frozen changed/start/end/replacement/selectionStart/selectionEnd/count. Single mode needs selection exactly one match; all mode replaces minimal enclosing span retaining intervening source. Literal replacement only; no-op needs no edit transaction.

LF input/output ≤**4 Mi UTF-16**, query4096, replacement65536, matches10000. Invalid=`source_search_invalid`, excess=`source_search_limit`; never truncate as complete. Host owns current token/text guard, native editor transaction, normal save; module reads no file/language/DOM/disk revision.

<a id="当前任务诊断快照与筛选"></a>
## Task diagnostic snapshots

`createProjectProblemsSnapshot({task,diagnostics})` → frozen task/rows with original zero-based index. `filterProjectProblems(snapshot,{severity,query,messages})` → rows/total/matched/counts; counts use whole snapshot, optional localized messages follow all-row order. Case-insensitive literal query does not concatenate fields; order/duplicates retained.

**256 rows**; core query4096 UTF-16 (UI512), message key2000/translation4000/detail8192/path4096/field pointer2048. Task uses bounded scalars. Source ranges require integer UTF-16 endpoints, original field path, explicit exact, SHA-256 revision; actual character/source checks are host-side. Adapters explicitly supply missing scalar empty strings, omit absent sourceRange. Malformed/getter/sparse/excess/invalid source rejects whole `project_problems_invalid`. Filter revalidates serialized data, no private brand needed, suitable for future native adapters.

<a id="项目业务帧位置"></a>
## Exact business-frame API

`PROJECT_EXECUTION_FRAME_PREFIX='VIENTO_EXECUTION_FRAME:'`; `createProjectExecutionFramesReader({runtimeReader,onSnapshot,retainedFrames=128})`, 1–4096. Forward downstream push/finish/getters/physics snapshot. Protocol1 envelope adds continuous index/monotonic actual clock around unchanged DTO; new wired builds reject bare frames. Snapshot `viento-project-execution-frames` schema1: phase/totalFrames/frames/retention limit-total-retained-dropped-firstIndex-lastIndex; compact references, no payload/path. Save admitted facts once after notification error/no-newline tail. Node session/task store independently from clock; zero-cost cannot be forced into budget window, old causal clocks cannot be inferred. **4096 envelope attempts** and original business-line limit+512 UTF-16; old line budgets still apply. [Middleware](../docs/BACKEND_MIDDLEWARE.md#exact-business-frame-positions), [evidence](../docs/test-results/runtime-execution-frames/README.md).

<a id="动画排队请求观察"></a>
<a id="共用队列与音频请求观察"></a>
## Queued animation/audio request APIs

`createProjectAnimationRequestsReader(plan,{runtimeReader,protocolVersion=7,onSnapshot,retainedRequests=128})` supports project5–11, instance requires11; `PROJECT_ANIMATION_REQUEST_PREFIX='VIENTO_ANIMATION_REQUEST:'`. `createProjectAudioRequestsReader` defaults protocol4, supports4–11; `PROJECT_AUDIO_REQUEST_PREFIX='VIENTO_AUDIO_REQUEST:'`. Both require exact business-frame reader; terminal-tail option1–256, original getters/results/physics snapshot forwarded. Shared `project-queued-requests.mjs` owns routing/clock/FIFO/result/retention/finalization, each domain separately owns admission/identity/queue/quota.

Protocol1 accepted: continuous requestId/clock/five-identity origin, animation target+command or audio trackId+play/stop, paths derived only from frozen plan. Applied: FIFO head + already admitted commandSequence/current executionFrameIndex/exact clock, matching original source/target/command. Discarded: only real business error then synchronous abort-cleanup head marker with reason abort. Animation seek accepted against whole duration; selected range remains drain validation.

Snapshots `viento-project-animation-requests` / `viento-project-audio-requests`, schema1: waiting/recording/finished/incomplete; counts accepted/applied/discarded/pending; request rows and retention limit/total/retained/dropped/pending/terminal/firstRequestId/lastRequestId. Rows sorted by requestId retain accepted clock, frozen origin/source, target+command or track `{trackId,resourceId,source}`+action, and explicit terminal evidence.

Independently **256 continuous IDs/reservations /64 pending /128 default terminal tail /512 prefix attempts /16 KiB UTF-8 line /128 diagnostics**. Full business ledgers remain. Pending means incomplete evidence, not necessarily unexecuted; cancellation never invents discarded, backend receipt never proves speakers. No replay after notification exceptions; tails/clock finalize independently. Finished needs business terminal/no pending/no diagnostics; failure/cancel/timeout incomplete. Audio diagnostics `runtime_audio_request_invalid/limit`. Node stores separate task/session fields.

Godot optional generation0.35 animation/0.36 audio transforms known original copies at enqueue/receipt/abort; sidecars/helper/full original-derived byte inventory/fingerprint prevent downgrade and preserve source templates. Fixed audio-emitter UID is metadata only (regular/≤64 bytes/valid text), no orphan/same-prefix foreign file. No event-request identity/ledger pruning/continuous mode/new controls implied. [Animation evidence](../docs/test-results/runtime-animation-requests/README.md), [audio evidence](../docs/test-results/runtime-audio-requests/README.md).

<a id="项目事件发布与投递位置"></a>
## Event-position API

`createProjectEventPositionsReader({runtimeReader,onSnapshot,retainedEvents=32})` requires original projectEvents ledger+executionFrames; settled limit1–128. Delegates original lines, no new prefix/request. Original FIFO/subscriptions/cumulative policy remain. Snapshot `viento-project-event-positions` schema1: phase, counts published/settled/pending/deliveries/handled/skipped/pendingDeliveries, retention limit/total/retained/dropped/pending/settled/firstSequence/lastSequence. Deliveries means reserved recipients, not executed count.

Items preserve sequence/name/value/origin/deliveries, add publication clock/frame index, handled/skipped delivered clock/frame index; pending has no delivered. Source frozen-ledger only. Default32 latest settled by publish sequence plus all pending; zero recipient settles immediately, partially delivered item retains complete recipient set/positions after raw-tail eviction. Receipt output position is not callback start; pending can already have side effects. Failure/cancel never fabricates discarded. Final tails/notification errors preserve admitted facts once, copies cannot mutate state. Invalid ledger/position adds `runtime_event_position_invalid`; existing diagnostics retained.

Only authenticated Godot project protocol≥3+execution-frames composes it. No new backend capability/generator/GDScript, but changed reader fingerprint still requires frozen rebuild. [Evidence](../docs/test-results/runtime-event-positions/README.md).

<a id="二维作者工作平面的取景模型"></a>
## 2D author workspace framing

`scene-workspace-view.mjs`: `fitSceneWorldView(viewport,actors,width,height)` fits runtime viewport plus logical rectangles; `focusSceneWorkspaceView(actors,width,height)` fits caller-selected geometry/null when empty; `sceneWorldGrid(view,width,height)` → frozen bounds, power-of-two step, ≤256 x/y lines.

At most128 `{position,size}`, sizes1–2048, centers±100000. Caller owns instance selection, never substitutes definition ID. View `{scale,offsetX,offsetY}`, scale1e-6–16, 24px margin. Grid minimum32 world units, coarser only for distant view/budget, not author snapping. No DOM/storage/engine/camera/save. [Workspace](../docs/PROJECT_BUILD.md#世界工作平面与运行视口).

<a id="逐实例物理输入的纯合同"></a>
## Per-instance physics input

`project-physics2d-input-replay.mjs` strictly parses globalv1/per-instancev2. v2 each step has unique UUID input rows, **30 steps /fixed1/60 /≤8 targets /explicit booleans /final release**. Own data/prototype/sparse/symbol/serialization-hook checks; detached frozen result.

`getProjectPhysics2DReplayTargets(plan)` → frozen eligible arrow-controlled characters `{instanceId,objectId,bodyId}`. `validateProjectPhysics2DReplayTargets` checks program targets; `validateProjectPhysics2DReplayPlan(plan,{backendId,capabilities,program})` adds v2 capability `physics.input-replay-instances2d`. Host calls before task allocation; UI directory grants nothing. `physics-replay-target-dependencies.mjs` checks author scene membership only.

`convertProjectPhysics2DInputReplayToInstances(program,instanceIds)` copies v1 actions to given instances; v2 only validates/detaches, never remaps. `setProjectPhysics2DInputReplayRange(program,action,start,end,pressed,instanceId?)` uses inclusive zero-based steps; v2 edits target only. `clearProjectPhysics2DInputReplay(program,instanceId?)` clears all/one, preserving others. No execution/UI/file save; temporary Godot derivation and target view separately consume it. [Guide](../docs/SCENE_PHYSICS2D.md#逐角色输入).

<a id="物理验收结果的只读样本定位"></a>
### Exact physics sample selection

`resolveProjectPhysics2DObservationSelection(observation,request,owner)` validates full owner/visit/scene/instance/step/sequence → frozen `{instanceId,stepKey,sequence}` or null. Own bounded scalar records only; no serialization/getters. Temporary session selection, no author/wire change. Build verifies case/actual assertion/frozen source then calls observer `selectSample`; observer checks captured owner/current session. View owns focus/scroll, separate source guard navigation. Stale draft/task/session buttons revoke; equivalent polling/language changes preserve focus. [Guide](../docs/SCENE_PHYSICS2D.md#从验收条目定位物理样本).

<a id="物理样本的只读示意模型"></a>
### Physics sample diagram

`createProjectPhysics2DSampleDiagram(observation,sequence)` fully admits exact sample → deep-frozen DTO/null, never falls back. Original precision in sample; before at relative0, requested/actual from verified vectors, contact position minus pre-position, normals independently unitized, no travel/remainder invented path.

`relative-uniform` scale divides by `2^scaleExponent`; exponent integer metadata, renderer finite points. No infinite multiplier from overflow/subnormals; lost nonzero projection sets degraded, original sample preserved. Pure model no DOM/IO/solver; SVG handles drawing/fixed displayed normals/localization, observer owns sample/focus. [Guide](../docs/SCENE_PHYSICS2D.md#查看位移与碰撞示意).

<a id="二维运行主相机"></a>
## Camera2D and framing APIs

`scene-camera2d.mjs` validates independent **16 KiB** author document, bidirectional scene relation/follow target, frozen plan and stripping for old generator. Authorv1 no bounds; explicitv2 requires limits and both `scene.camera2d`/`scene.camera2d.limits2d`. Finite edges±100000, increasing spans. Frozen subplan remainsv1, full capability union required; strip removes both. `scene-camera2d-edit.mjs` replaces `/camera`, and `/schemaVersion` only when enabling/disabling bounds; disabling explicitly returnsv1, semantic no-op preserves source. `world-camera2d-create.mjs` plans three images, host v13 publishes/recovers.

`resolveSceneCamera2DFrame({camera,actors,viewport})` (≤128 exact instanceId/position/size) → frozen mode/center/size/bounds, follow target identity/position. World size viewport/zoom, desired fixed or target+offset. No-bounds shape unchanged; bounded adds desiredCenter/limits and clamps actual center by visible half-size; oversized axis centers. No actor clip/move/material/media/physics sampling.

`fitSceneCamera2DFrame(frame,actors,width,height,{scope:'camera'|'all'})` → temporary scale/offset (1e-6–16,24px margin), camera actual frame only or all logical actors/limits/desired point. `moveSceneCamera2DFrame(camera,[dx,dy])` changes only declared center/offset, clamps author coordinate limit, preserves limits/target/zoom; never writes runtime-clamped center as intent.

`captureSceneCamera2DFramingContext(framing,catalog)` rejects accessors/unknown/duplicates/bad geometry, verifies World/scene revisions/instance catalog/first design reference. Frozen DTO: scene source, actors, viewports, local diagnostics. Display name/color/definition IDs stripped before pure geometry. Each viewport has objectId/objectRevision/sourcePath/sourceRevision; assembly adds entryScene provenance.

Host `scene-camera2d-framing.mjs` uses the same camera-inspect World snapshot and `resolveScene2DModel`, no second live read/assets/tool. First viewport is design; ≤32 valid saved-assembly entry references, not whole-assembly run proof. ≤64 diagnostics; truncation indication retained even if diagnostics full. Unavailable geometry actors:null; optional context failure framing:null/local diagnostic leaves normal numeric forms working.

Independent composer owns temporary view/gestures, parent rechecks initial values/ID/session then fills numbers and invalidates review; save/conflict/create stay parent/host. No main-canvas/HTTP/action-parameter change. World-boundary/desired/actual colors visualize explicit v2 only. Godot base camera0.43, limits0.44 only for v2 members, mixed inventories pair originalv1/fullv2 sidecars and actual viewport reclamping. SourceMap/v1 inner bytes retained, implementation fingerprints still change. Current descriptor0.49 is independent; transactionv13/project wire unchanged. [Camera guide](../docs/SCENE_CAMERA2D.md).

<a id="二维屏幕-hud"></a>
## Screen-space HUD

`scene-hud2d.mjs`: **64 KiB**, **0–32** text/bars, nine anchors, one HUD per scene with bidirectional relation, frozen hud2d subplan. `scene-hud2d-view.mjs` `{document,viewport,state:[{key,value}]}` → read-only ordered rect/text/ratio; missing/0/false/empty differ, numbers deterministically quantized to three decimals, no state writes. `world-hud2d-create.mjs` plans source/record/scene association and frozen recovery evidence; host v14 persists. Member/assembly/provider/producer derive capability independently. Godot CanvasLayer0.45 stays out of pure modules; no-HUD paths/old wire retained. [HUD](../docs/SCENE_HUD2D.md), [0.5.0 gate](../docs/MILESTONE_0.5.0.md).

<a id="官方导航行为的静态建议"></a>
## Official navigation diagnostics

`godot-scene-navigation-scripts.mjs` holds two ordinary starters using existing ports. `project-scene-navigation-diagnostics.mjs` checks only exact official bytes, assembly member targets/parameters, with bounded revision/binding/parameter ranges. Independent input-action diagnostics are nonblocking hints. Arbitrary edited code is not inferred; string targets do not auto-add dependency members. [Navigation](../docs/SCENE_NAVIGATION.md).

<a id="关卡重试的显式初始值"></a>
## Retry initial values

`project-scene-retry-diagnostics.mjs` checks exact official TXT and strict bounded JSON scalar initial values with source ranges. Starter handles input-edge/focus; normal TXT/behavior/save unchanged. Godot0.46 separately admits different-member switch+overrides, reserves once, applies atomically at safe exit after queues drain; original project/animation identities and cumulative counters stay. [Retry](../docs/SCENE_RETRY.md).

<a id="同场景重启的能力与观察准入"></a>
## Same-scene restart

`scene-restart-capability.mjs` derives `project.scene-restart` only from valid IDs, unique actual binding, exact full official source, no accessor evaluation. Member/assembly/frozen/support recheck independently. `project-scene-restart-diagnostics.mjs` checks two parameters/ranges. Helper accepts four whole newline/BOM forms, but build derivation still matches official raw bytes only.

Godot0.47 wraps full0.46 retry with `viento_project_restart.request_restart(values)`, preserving old self-rejection/86 original GD/text files. Reader defaults reject self; trusted authenticated producer passes boolean `allowSceneRestart`. Query optional `project.sceneRestart:true` strictly admits repeated visits and clears old objects during exit gap. New nodes/local time, same session/unlisted state/monotonic identities/total budgets. No author/transaction/project4/7/10/11-wire change. [Restart](../docs/SCENE_RESTART.md).

<a id="项目暂停的可选能力与独立观察"></a>
## Optional pause

`scene-pause-capability.mjs` uses exact bound official source/valid IDs/unique binding; independent member/assembly/frozen/backend checks. `project-pause-diagnostics.mjs` checks three String parameters and duplicate official controller with exact source ranges. Four text representations in parameter helpers are editing assistance, not execution/save permission.

Current descriptor0.49; pause-only projects use optional0.48 outer layer over complete0.47, no pause unchanged. Bound narrow config/request/query port; engine ALWAYS controller owns focus/input/hint/release/close, gameplay PAUSABLE. Safe point/outside physics/flush/empty queues/no navigation-overrides-finish required; reject without effects. Paused business ports/deferred flush refuse gameplay; revoke visit before releasing tree pause. Loss focus pauses, return focus never auto-resumes; all actions release before progression.

`project-pause-observation.mjs` validates independent `VIENTO_PROJECT_PAUSE` protocol1 identities/continuous sequence/transitions/frozen game time and bounded retention, read-only host/UI. Same visit/nodes/progress/counters; gameplay/media clock frozen, wall/output/cumulative costs live. No Bevy/single-scene implementation or author/transaction/business-wire upgrade. [Pause](../docs/PROJECT_PAUSE.md).

<a id="项目运行菜单"></a>
## Runtime menus

`project-menu.mjs` owns pure **≤8 items**, finite commands/Unicode/member targets/neutral scalar-payload budgets. `project-menu-diagnostics.mjs` locates exact official TXT parameters/mode/dependencies; `scene-menu-capability.mjs` derives menu plus pause. Ordinary script/three String defaults use normal authoring; arbitrary functions are never parsed as semantics.

Godot0.49 optional ALWAYS GUI authenticates current visit/real input, waits release/safe point, delegates existing scene/retry/restart/resume/finish transactions. Pause mode only resume/finish; HUD/old GD/text/business protocol retained. Numeric payload cost is independent of JS/Godot printing; tiny nonzero tokens rounded to zero by Godot reject, all-zero normalization only affects temporary parsing, not source. Independent author target helper preserves unrelated String bytes and rereads saved catalog before original proposal/review/apply/save. [Menus](../docs/PROJECT_MENU.md).

<a id="验证与下一步"></a>
## Host-task output cursors

`project-job-output.mjs` captures request bounds, an admission-time task head and detached raw-output pages, and validates returned receipts. Drawables, DOM, filesystem, HTTP, concrete execution engines and persistent job ledgers are outside this contract. Log cursors count UTF-16 units; raw-event cursors count accepted records. Existing retained tails remain 32,768 units and 128 records, with explicit gaps and suite-reset floors. Enabled log pages accept 2–32,768 units (zero disables); event pages accept 0–128 records. The complete portable receipt DTO stays within 1 MiB of UTF-8 JSON, returning an event prefix when necessary. The HTTP envelope and headers add overhead. This bounds the DTO, not the whole wire response, host/browser memory or project capacity.

The separate [Lese task scope](../docs/LESELANG_CONTROL.md#host-task-read-scope) uses `studio.task.read`. The [original three reads](../docs/test-results/project-job-output/README.md) expose current identity, bounded metadata and up to 256 UTF-16 log units. Five further reads expose one diagnostic, a comparison of consecutive plans, [counts by file](../docs/LESELANG_CONTROL.md#read-changes-by-file) and ordered diagnostic indices for all files or [one exact source path](../docs/LESELANG_CONTROL.md#filter-diagnostic-indices-by-source-file). A complete result must fit a 4 KiB scalar. Task reads use in-memory rows, with no execution, cancellation or file access. Top-level admission IDs stay fixed while progress may advance. See [architecture](../docs/ARCHITECTURE.md#task-output-transport-and-read-only-control).

## Validation and future hosts

`portable-engine.test.mjs` runs without Node globals for parsing/fields/media/storage conflicts/dependency direction; `portable-engine-scenarios.mjs` can run in a real static browser page. Native/WASM consistency, source guards, GUI, real engines, installers/devices are separate. [Testing](../docs/TESTING.md)/[atlas](../docs/FUNCTION_ATLAS.md) index evidence without relabeling history.

Android reuses portable rules through `mobile/platform.mjs`; Rust private storage executes atomic IO/live indexing/recovery and shared package format. Resource build is not desktop workbench/engine execution acceptance; [mobile scope](../mobile/README.md) governs. Implement injected ports without changing logical paths or bypassing source/save contracts.

Ordinary author starters remain separate from solver/storage: character contacts validate v1 port/signals and publish started/ended with other-instance UUID/optional filter; platform controls retain latest denied desire for next-step retry; sensor occupancy reads actual Area2D overlaps/body lifecycle, deduplicates bodies and emits empty/nonempty edges with sensor UUID, not private actor directories; planar intent submits four actions to own bound port; drop-through sends only own `request_drop`; endpoint scripts validate v1 zero-argument signals and optional names, publish platform UUID once/end/step. Original source/save/bind domains own delivery, runtime owns support/collisions/trajectories, event/media domains own their budgets/effects.

`project-runtime-events.mjs` separates raw retained tail from cumulative admission/lifecycle; callbacks and each push return every new accepted frame. `project-runtime-query.mjs` retains last raw frame but full finite semantic result. Tail eviction does not remove 4096-frame/session or business limits. Complete 2D author-to-game and continuous runtime remain roadmap work, with native replacement preserving these contracts rather than this implementation language.

## Bounded native JSON source queries

`json-source-query-contract.mjs` owns data-only admission/receipt validation; `json-source-query.mjs` is the synchronous Rust carrier, and `world-source-query.mjs` binds the result to a captured saved World/source. The Rust `jsonSource.locate` domain accepts up to 64 Pointers and 128 KiB UTF-8 source, using decoded UTF-16 segment arrays and original UTF-16 token ranges. It returns no parsed semantic value and writes nothing. An independent capability probe extends ABI 1 without changing old core domains.

`diagnostic-source-locations.mjs` groups saved diagnostic requests by document and uses pages of 32 to leave room for ABI JSON escaping. Its explicit pre-admission compatibility path retains the existing generic parser for larger source/Pointers or absent capability; native carrier failure is not silently retried. Dirty-source and recipe preview rules are unchanged. The native source query itself has no JS fallback. The source-query slice exposed it under the original World read grant, then bringing the catalog to 23 World operations plus three independent host-task reads; later slices extend saved-World coverage to 32.

[Architecture](../docs/ARCHITECTURE.md#native-json-source-location-domain), [usage](../docs/WORLD_PROJECTION.md#saved-json-source-locations) and [evidence](../docs/test-results/native-json-source-query/README.md) distinguish native/WASM conformance from timing: the measured warm bridge was slower than generic JS in all twelve local cases. No async worker, full native World, source rewrite, installed-host or speedup claim follows.

## Saved project capability directory

`project-capabilities.mjs` reuses the existing Studio registry/profile planner and strictly captures its data-only result. `project.capabilities` binds that plan to the same saved World/project revision and fence used by ordinary queries. Its `registered-studio-requirements` scope and `hostAvailabilityVerified:false` distinguish declaration support from runtime tools, mounted views and permission. Project settings, CLI and three Lese reads share the service. That capability slice brought the catalog to 26 World operations; source 0.3.5 has 32 saved-World operations (23 reads, six pure edits and three proposals), plus three independent host-task reads. No author schema, template package, write publisher or Rust/runtime protocol changes. [Contract and usage](../docs/PROJECT_CAPABILITIES.md) describe bounds, errors and evidence.
