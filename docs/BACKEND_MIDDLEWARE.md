<a id="执行后端中间层"></a>
# Execution backend middleware

The boundary is **portable data/plan contracts → trusted host orchestration → concrete execution adapter**. Source **0.3.5** has three limited Linux adapters: Godot 4, Bevy data, and Bevy Rust. [Status](STATUS.md) tracks source releases, installed builds and development checks separately. Earlier integration narratives remain in the [history](history/backend-middleware-2026-10-25.md) and exact [retained Chinese reference](BACKEND_MIDDLEWARE.zh-CN.md).

The current Godot descriptor is **0.50.0**, Bevy data **0.3.0**, Bevy Rust **0.2.0**. These adapter identities are not application, author-format, runtime-wire, or content-selected generator versions. No native ns-nova/yalivia/Nuis execution, offscreen render, embedded runtime viewport, GPU compute interface, or frozen public plugin ABI is implemented.

| Need | Read |
| --- | --- |
| Ownership and trust | [Three layers](#three-layers), [Architecture](ARCHITECTURE.md) |
| Plan admission | [Descriptors](#descriptors-and-support-checks), [2D mapping](FUNCTION_MAPPING_2D.md#当前后端映射) |
| Frozen replay and inventory | [Host adaptation](#host-adaptation-and-frozen-replay), [tool checks](#tool-identity-checks), [project management](BACKEND_PROJECTS.md) |
| Costs versus retained evidence | [Execution budget](#finite-execution-budget), [clock](#execution-clock-observation), [run retention](PROJECT_BUILD.md#运行记录与留存) |
| Author operations | [Build & Run](PROJECT_BUILD.md), [Bevy](BEVY_BACKEND.md), [protocol selection](PROJECT_BUILD.md#当前项目协议选择) |

<a id="三层职责"></a>
## Three layers

```mermaid
flowchart LR
  UI[Build workbench] --> Admission[Portable support checks]
  UI --> Service[Local task service]
  Service --> Executor[Frozen build and session orchestration]
  Executor --> Registry[Trusted fixed registry]
  Registry --> Godot[Godot adapter]
  Registry --> Bevy[Bevy data adapter and trusted ECS tool]
  Registry --> Rust[Bevy Rust adapter and temporary Cargo compilation]
  Godot --> Reader[Strict event and observation readers]
  Bevy --> Reader
  Rust --> Reader
  Executor --> Records[Snapshots, artifacts, source maps, sessions]
```

| Owner | Implementation and responsibility |
| --- | --- |
| Portable capability contract | `engine/backend-capabilities.mjs`: strict descriptors; independent operation/platform/plan/capability checks; no files/processes/DOM/engine |
| Portable tool status | `engine/execution-tool-status.mjs`: strict status/version/digest data; no path or execution authority |
| Finite control | `engine/scene-control-program.mjs`: global/per-instance boolean directions, frozen targets, time/input/actor budgets, trace/lifecycle admission; no motion simulation |
| Execution budget | `engine/project-execution-budget.mjs`: seven-dimensional atomic reservation; no sequences, queues, raw records, reset clock |
| Shared queued observation | `engine/project-queued-requests.mjs`: prefix routing, clock, FIFO result correlation, retention, exception finalization; no domain admission |
| Animation/audio domains | `engine/project-animation-requests.mjs`, `project-audio-requests.mjs`: frozen origins/targets/tracks/commands; an audio receipt does not prove hardware sound |
| Event positions | `engine/project-event-positions.mjs`: exact admitted publish/recipient positions, settled tail plus every pending publish |
| Business frames | `engine/project-execution-frames.mjs`: exact envelope, delegated business admission, 128-position tail; no inferred clock |
| Scheduling observations | `engine/project-execution-clock.mjs`: real frame pairs, full cost vectors, bounded merged windows; no scheduling or budget refill |
| Runtime objects | `engine/scene-runtime-query.mjs`: immutable identity/source views from validated plan 1/2/3 and admitted events; no reflection |
| Generic host | `scripts/adapters/node-execution-backends.mjs`, `node-project-build.mjs`, `scripts/lib/project-build-service.mjs`: saved-state capture, trusted registry, output/frozen checks, tasks, cancellation, results, records |
| Concrete adapters | `scripts/backends/godot4-adapter.mjs`, `bevy-adapter.mjs`, `bevy-rust-adapter.mjs`: tool identity, generation layout, phases, arguments/environment, diagnostics, event reading, known cache cleanup |

The trusted local program constructs the registry and freezes descriptors, phases, and call targets. HTTP/project files cannot register code, load modules, or supply executable/output paths. Each service selects one backend; the browser has no backend dropdown. CLI may explicitly select a registered backend/tool. Cargo compilation is internal to the fixed Rust adapter, not a generic dynamic-compile/executable-delivery hook.

[Persistent management](BACKEND_PROJECTS.md) separates inventory/provenance checks, explicit run selection, and creator cleanup credentials; it adds no engine capability. [Suites](RUNTIME_CASE_SUITES.md) are host orchestration: assertion mismatch may continue, execution failure/cancellation stops; [reports](RUNTIME_CASE_REPORTS.md) consume admitted samples/terminal facts. Backends receive no report queue or file-transfer interface.

<a id="描述符与能力检查"></a>
## Descriptors and support checks

`viento-execution-backend` schema 1 has exact fields:

| Field | Contract |
| --- | --- |
| `id`, `label`, `version` | Dotted namespace, display label, `x.y.z` without leading zeros; current Godot `org.viento.godot4` / `Godot 4` / `0.50.0` |
| `platforms` | Unique platform IDs; all current adapters declare Linux only |
| `plans` | Unique `{kind,schemaVersion,runtimeProtocolVersion}` per kind/schema; Godot scene plans 1/2/3 map to runtime 1/2/3, project plans 1/2 declare runtime 11; actual project output is content-selected. Generic descriptor validation permits project runtime 1–11; each adapter must declare its own supported pairs |
| `capabilities` | Unique feature IDs, independently checked against frozen declarations; complete current Godot list is in its adapter source |
| `execution` | Exactly the seven boolean operations below |
| `extensions` | `{id,version}` data in the backend's own namespace, no code/path; current adapters have no extensions |

| Operation | Godot | Bevy data | Bevy Rust |
| --- | --- | --- | --- |
| `build` | true: import/script check | true: data check | true: Cargo check |
| `headlessLogic` | true | true | true |
| `windowPreview` | true | false | false |
| `windowCapture` | true; requires preview | false | false |
| `offscreenRender` | false | false | false |
| `embeddedViewport` | false | false | false |
| `gpuCompute` | false | false | false |

Bevy data declares scene plan/runtime 1/2 and project plan/runtime 1, movement, global/instance replay, entry replay/cases/suites; no images/behaviors. Bevy Rust declares imageless scene plan/runtime 3 and `scene2d`, `input.arrows`, `state.movement`, `behavior.bindings`, `behavior.rust`; fixed-step callbacks are template-local instance APIs, not generic host Rust function calls. See [Bevy](BEVY_BACKEND.md) for exact tool/channel limits.

`validateExecutionBackendDescriptor(input)` detaches/deep-freezes valid data. Unknown fields, non-data members, custom prototypes, accessors, cycles, sparse arrays, and exceeded budgets fail without invoking getters: `TypeError`, `errorCode: build_backend_invalid`.

`checkExecutionBackendSupport(descriptor,{operation,platform?,plan?})` returns diagnostics, empty on support. Unsupported/missing operation: `build_execution_unsupported`; platform: `build_platform_unsupported`; invalid plan/kind/version: `build_backend_plan_unsupported`; absent feature: `build_capability_missing`, retaining scene UUID, logical source, and original empty JSON Pointer. Invalid DTO/unknown operation is `build_backend_invalid`. `canExecuteBackend(...)` returns false on invalid/unsupported UI checks and neither finds nor starts tools. Headless support, native extension names, and descriptor versions do not imply rendering/native execution or replace historical generator identities.

<a id="宿主适配与冻结回放"></a>
## Host adaptation and frozen replay

Adapter contract **1** provides descriptor, build/run phases, and `availability`, `identify`, `generate`, `fingerprint`, `executePhase`, `diagnostics`, `createEventReader`, `cleanupProject`. Functions exist only in trusted host implementations. The generic executor knows no Godot arguments, environment variables, cache names, or generated filenames.

`cleanupProject(directory,context)` may receive trusted relative `generatedFiles`/`resourceFiles`. Godot only cleans matching known UID/import helpers; unknown files remain for inventory/retention checks. Generated results contain `files`, neutral resource UUID→relative-path `resourceFiles`, `sourceMap`, historical `backend`, and `artifact`. Before creating output, the host copies/validates results and rejects absolute/escaping paths, file/resource conflicts, file/directory collisions, missing entries, and excess budgets. Output is outside author and real asset directories.

`build.json`/`session.json` separately record `executionAdapter:{id,contractVersion,sha256}`. `fingerprint()` covers declared contracts/generator/runtime implementation; generator `backend.sha256` remains a separate check. Before running, restore the plan from frozen source and compare backend/protocol, tool version and binary digest, inventory, every file byte, then create a separate run copy. Author storage may be offline; changed tool/adapter requires rebuilding. Initial fingerprint lists remain in [history](history/backend-middleware-2026-10-25.md#中间层首次接入的指纹说明).

Only an explicitly compatible known Godot adapter may read historical records lacking `executionAdapter`, still checking old generator/tool/artifact contracts. A present field must match exactly; other backends cannot infer compatibility from absence. Read compatibility never promises unchanged old build hashes or silently migrates author UUID/source/assets.

Status exposes platform/descriptor and `job.backendId`/`latestBuild.backendId`. Descriptor changes invalidate old plan/artifact approval; mismatched backend tasks authorize nothing. Views preserve translations, dirty-draft guards, navigation, and background task observation. Paths come from host config, never HTTP.

<a id="工具身份检查未发布增量"></a>
<a id="工具身份检查"></a>
## Tool identity checks

**Check tool identity** and CLI `--command tool-check` share `node-execution-tool-probe.mjs`: check configured candidate, call trusted `identify`, recheck candidate. Adapter version compatibility remains local to Godot/Bevy; probing adds no execution operation/protocol.

`viento-execution-tool-status` schema 1 contains exactly `format`, `schemaVersion`, `backendId`, `status`, `reason`, `identity`. Status is `unchecked|checking|ready|unavailable`; only ready contains `{version,sha256,platform,arch}`, with full-binary lowercase 64-hex SHA-256. Reasons are `tool_missing`, `platform_unsupported`, `tool_version`, `tool_timeout`, `tool_output_limit`, `tool_failed`, `tool_cancelled`, `tool_changed`. Strict detached/frozen DTOs exclude paths/raw output/errors, unknown fields/accessors/prototype pollution.

`GET /api/project-build` observes permissions/resolution/stat only. Explicit `POST {"action":"tool-check"}` accepts no scene/backend/path/extra field and uses existing local edit authentication. One probe/build task slot; probing creates no job and replaces no artifact, approval, or runtime observation. Dirty drafts do not block it. Panel close leaves it running; service close cancels/waits for cleanup.

Default total probe budget **12 seconds**, including file identity; adapter version process remains **10 seconds / 1 MiB combined output**. CLI may shorten to 1–12000 ms. Cancellation cleanup may finish later. Cache is service-local and invalidated by private candidate digest, file/permission/link-target changes. Failure disables build/run, not planning/static preview. Ready is a past fact: build/run identify and compare frozen tool digests again. Automatic discovery/graphical tool configuration/installation remain future work. [Initial probe evidence](test-results/runtime-tool-probe/results.json) retains its old 0.0.8 conditions.

After a successful author-directory read and owned frozen build, author-offline status preserves the prior directory and adds path-free `catalogDiagnostic:{code:"build_catalog_unavailable"}`. Existing frozen run/inspect/cancel/tool checks remain available; new plan/build reread author content. A first directory-read failure cannot fabricate a valid catalog. Reconnection clears the diagnostic.

<a id="运行验收用例未发布增量"></a>
<a id="运行验收用例"></a>
## Runtime verification cases

[Finite cases](RUNTIME_CASES.md) combine control replay and portable assertions within existing operations. Pure admission checks direction program, frozen plan 2 targets/steps, explicit position tolerance/state; host supplies real admitted trace and completion. Independent `verification` distinguishes assertion mismatch from process failure; cancellation/protocol error cannot pass. HTTP data is admitted before task allocation. Godot/Bevy execute existing programs, without a new plan/trace/engine object interface. Bevy entry-project support has the extra bounds in [Bevy](BEVY_BACKEND.md#verify-the-frozen-entry).

## Interactive project output

For an interactive Godot assembly window, the adapter opts the run phase into a [bounded output window](../scripts/lib/process-output-window.mjs). Both pipes draw from one 1 MiB allowance. A monotonic clock restores up to 256 KiB of credit per second, capped at 1 MiB. A burst beyond the available credit stops the process with `output-limit`. Discarding stored lines earns no credit. Probes, imports, checks, headless runs, single scenes, smoke runs, captures and other backends keep their cumulative limits.

The host sends every admitted complete character to the live observers. The run phase in `session.json` keeps at most 1 MiB of decoded UTF-8 text across both pipes. On overflow it trims complete ordinary lines toward 75% capacity, starting with the larger pipe. Godot errors and their next three lines stay together. Source lookup stops at the pipe boundary. If these records or an unfinished line leave no room, the phase fails. A byte cutoff discards any incomplete trailing character on that pipe.

`outputRetention` records `unit` (`utf8-bytes`), `limit`, `total`, `retained`, `dropped` and `bytesPerSecond`. Counts describe decoded text. Admission measures raw bytes. The [editor and Lese task log](LESELANG_CONTROL.md#host-task-read-scope) has its own tail and offsets. Neither retention policy changes gameplay admission, elapsed time limits or lifecycle validation. See the [measured run](test-results/project-window-output/README.md).

## Extended assembly playtests

The optional `preparePlaytest` adapter hook receives a verified generated file map, assembly ID and session ID. The [Godot adapter](../scripts/backends/godot4-playtest.mjs) returns just the changed files for a temporary project. Any unexpected template layout fails before launch. The [host](../scripts/adapters/node-project-playtest.mjs) checks paths, sizes and ownership before applying the complete map. It owns timeout, heartbeat, cancellation and cleanup through the ordinary project session.

The [playtest reader](../engine/project-playtest-reader.mjs) accepts a separate observation stream. It checks aggregate feasibility across samples. Godot enforces the exact sequence of charges and receipts at the point of use. The [summary projection](../engine/project-playtest-task.mjs) feeds both the editor and the read-only Lese service. The window execution capability, tool identity checks and finite preview protocol stay in force. See [playtest semantics and evidence](PROJECT_PLAYTEST.md#what-the-counters-prove).

<a id="有限执行预算"></a>
## Finite execution budget

`PROJECT_EXECUTION_BUDGET_POLICY` in `engine/project-execution-budget.mjs` fixes cumulative session limits:

| Dimension | Limit |
| --- | --- |
| `eventRegistrations` | 1024 registrations |
| `eventPublishes` | 128 publishes |
| `eventDeliveries` | 1024 reserved recipients |
| `eventBytes` | 524288 bytes of names/payload cost |
| `stateMutations` | 1024 changes |
| `audioRequests` | 256 requests |
| `animationRequests` | 256 requests |

`reserve(costs)` validates the full vector then reserves every dimension atomically. Unknown/negative/non-safe-integer/over-limit costs reject without mutation/getter execution. Identity/input/current-capacity checks precede reservation. Duplicate subscriptions, same-value writes, deleting absent keys cost nothing. Event bus owns sequences/token/FIFO; the shared policy reserves publishes/recipients/bytes.

Godot's coordinator holds one budget instance. `sequence`, `state_revision`, audio/animation `reserved_count` are monotonic identities, not resettable quotas. Active subscriptions, pending queue count/bytes, raw retention, semantic ledgers, and lifecycle have independent bounds.

Generator **0.32.0** transforms known templates into checked `execution-budget.json`, helper, and scripts; sidecar/helper deletion cannot downgrade an otherwise wired build. Historical no-budget inventories remain readable, while frozen templates/author source stay unchanged. Tool/adapter/frozen checks still apply. **Flush, deferred callbacks, scene switches, retry/restart, and retained-tail eviction do not refill session costs. No continuous mode exists.** See [budget evidence](test-results/runtime-execution-budget/README.md).

<a id="执行调度观察"></a>
## Execution-clock observation

Optional `runtime.execution-clock`, generator **0.33.0**, uses independent `VIENTO_EXECUTION_CLOCK:` protocol **1**, not extra business ledger frames. A new autoload entry preserves `execution-clock-original.godot`; two scripts and policy sidecar are inventoried. Host installs an observer around the frozen 0.32 budget before project coordination; old physics/runtime/budget scripts remain.

It samples real `Engine.get_process_frames()`/`get_physics_frames()` as `{idleFrame,physicsFrame}`, seven-dimensional total/used vectors, and reason `sample|rejected|finished|aborted`. Same frame-pair records merge; idle/physics monitors emit changed snapshots, budget rejection emits immediately, termination emits final state. Zero-cost success creates no cost.

`createProjectExecutionClockReader({runtimeReader,onSnapshot,retainedWindows=32})` accepts limits 1–8192; requires `push/finish`, preserves getters/optional physics snapshot. Strict protocol checks full nonnegative in-policy vectors, monotonic frame pairs and `total=baseline+used`; invalid input preserves the last valid state. Lines are **16 KiB UTF-8**, attempts **8192/session**, diagnostics **128**. Other prefixes delegate immediately.

`executionClock` has format `viento-execution-clock-observation`, schema/policy 1, limits, phase, total, totalWindows, windows, retention counts/range. Default **32 windows**; updates in one window do not increase count. `waiting|recording|finished|incomplete` require valid terminal evidence and normal execution for finished. Failure/cancellation/timeout/missing terminal/diagnostic preserve data as incomplete. Node stores it in session/task, without a dedicated UI control. Windows are observation groups, not causal transactions or refill periods. See [clock evidence](test-results/runtime-execution-clock/README.md).

<a id="业务回执的精确引擎帧"></a>
## Exact business-frame positions

Generator **0.34.0**, capability `runtime.execution-frames`, transforms only known coordinator output copies. `execution-frame-emitter.gd` captures actual counters at output and emits `VIENTO_EXECUTION_FRAME:` protocol 1 `{protocol,index,clock,frame}`; `frame` is the complete original project runtime 4/7/10/11 DTO, index continuous from 1. Wired builds reject bare `VIENTO_PROJECT:` rather than emitting both. Ordinary scenes/historical readers keep their paths.

`createProjectExecutionFramesReader({runtimeReader,onSnapshot,retainedFrames=128})` permits 1–4096. Validate envelope/monotonic clock, delegate original business admission, then retain `{index,clock,reference}` without payload/actors/author paths. `executionFrames` (`viento-project-execution-frames` schema 1) contains phase, totalFrames, frames, and limit/total/retained/dropped/firstIndex/lastIndex. **4096 envelopes/session**; line limit after CRLF/LF removal is original `PROJECT_RUNTIME_MAX_LINE + 512` UTF-16 units, while restored business lines keep original newline-inclusive budgets.

Notifications that throw after admission, cancellation, or no-newline tails preserve accepted facts once; buffers are not replayed. Session/task retain the snapshot and explicit incomplete state. Exact frames are independent of 32-window budget observation: zero-cost finished may have no budget window. No adjacent-clock inference is allowed.

Sidecar/helper/original copies and uniquely transformed bytes are regenerated and checked; missing/link/oversize files or edited originals+hashes cannot downgrade inventory. Host checks complete backend and fingerprint too. Old protocol readability does not guarantee old frozen SHA compatibility. See [frame evidence](test-results/runtime-execution-frames/README.md).

<a id="项目事件发布与投递位置"></a>
## Event publish and delivery positions

`createProjectEventPositionsReader({runtimeReader,onSnapshot,retainedEvents=32})` consumes admitted `event-publish`/`event-delivery` and exact frames. It requires existing `projectEvents`/`executionFrames`; 1–128 settled-tail limit. No new prefix, request ID, capability, helper, wire protocol, or generator version is introduced. Godot selects it only with project protocol ≥3 and authenticated frame capability; old/other readers keep their fields, while changed execution fingerprints still require rebuild.

`eventPositions`, `viento-project-event-positions` schema 1, contains phase, counts, retention, items. Counts are published/settled/pending/deliveries/handled/skipped/pendingDeliveries; deliveries means recipients captured at publish. Items preserve original sequence/name/value/origin/recipient records, with `published:{clock,executionFrameIndex}` and `delivered` only for handled/skipped. Source comes only from frozen ledger bindings. Default **32 latest settled publishes plus all pending**, sorted by publish sequence. Zero-recipient publish settles immediately; partial delivery preserves all recipients and observed positions after raw-tail eviction.

Positions prove receipt output, not callback start. Pending does not prove unexecuted work; callbacks may already have side effects. Failure/cancel adds no invented discarded result. Exceptions and final tails preserve admitted facts; copied snapshots cannot mutate internal state. Mismatches add `runtime_event_position_invalid`. No ledger pruning, subscription retirement, or quota refund occurs.

The read-only [event-position UI](test-results/runtime-event-positions-ui/README.md) validates bounded query snapshots and matches backend/project/task/build/member sources before display; invalid/old/unsupported views hide rather than fabricate positions. It sends no commands and grants Bevy no events. English/Chinese/Japanese labels distinguish publication, recipient receipt, and retention. Historical test counts remain in [topic evidence](test-results/runtime-event-positions/README.md), not current reruns.

<a id="动画排队请求观察"></a>
## Animation queued requests

Generator **0.35.0** adds `runtime.animation-requests` only to animation projects. `VIENTO_ANIMATION_REQUEST:` protocol 1 observes accepted/applied/discarded separately from project commands. `createProjectAnimationRequestsReader(plan,{runtimeReader,protocolVersion=7,onSnapshot,retainedRequests=128})` requires framed business reading, supports protocols 5–11 (instance scope requires 11; product selection uses 7/10/11), terminal-tail limit 1–256.

| Record | Exact evidence |
| --- | --- |
| accepted | After successful reservation/enqueue; continuous requestId, actual clock, origin `{visitIndex,sceneId,bindingId,instanceId,objectId}`, target, command; frozen plan supplies paths. Seek first checks full duration, selected-range validity stays with drain |
| applied | After original admitted `animation-command`; FIFO head, command/origin/target, commandSequence, current executionFrameIndex, and exact same clock must match |
| discarded | Only `reason:"abort"`, after a valid business error, synchronous abort-cleanup marker before FIFO-head removal; an already executed receipt lacking complete applied evidence cannot be relabeled discarded |

`animationRequests` format `viento-project-animation-requests`, schema 1, has phase, counts accepted/applied/discarded/pending, requests, retention. Rows preserve request identity, accepted clock, frozen source/target/command and explicit terminal evidence; order is requestId. Keep **128 terminal rows plus every pending**, **64 pending maximum**. Each domain independently allows **256 request IDs/reservations**, **512 prefix attempts**, **16 KiB line**, **128 diagnostics**. Invalid admission leaves accepted queue unchanged.

Pending means incomplete evidence, even after a real business receipt; cancellation/disconnection/notification error may prevent the later applied marker. No replay or guessed outcome. Finished requires business finish, no pending, no diagnostics; host failure/cancel/timeout marks incomplete. Node stores separate session/task snapshots. Known queue transformations, original copies, helper/sidecar, full generation inventory/fingerprint prevent downgrade. See [animation request evidence](test-results/runtime-animation-requests/README.md).

<a id="音频排队请求观察"></a>
## Audio queued requests

Generator **0.36.0** adds `runtime.audio-requests` for tracks, wrapping animation when present; no-track projects retain 0.35 or 0.34 base output. `createProjectAudioRequestsReader(plan,{runtimeReader,protocolVersion=4,onSnapshot,retainedRequests=128})` supports project 4–11 over exact frames. `VIENTO_AUDIO_REQUEST:` protocol 1 has the same independent lifetime/limits/retention as animation, without merging IDs/queues/budgets or changing audio-before-animation drain order.

Accepted includes requestId/clock/origin five identities, trackId, action play/stop; frozen plan adds binding/track/resource sources. Applied matches FIFO head, admitted audio-command, sequence, exact frame index/clock. Discarded requires a real business error and synchronous FIFO abort marker, proving cleanup only. An applied receipt proves backend call/receipt, **not device sound**. Missing applied evidence remains pending; cancellation cannot imply discarded.

`audioRequests` uses `viento-project-audio-requests` schema 1 with phase/counts/requests/retention as above, track `{trackId,resourceId,source}`, origin/source, action, terminal evidence. Diagnostics are `runtime_audio_request_invalid` / `runtime_audio_request_limit`. `project-queued-requests.mjs` shares routing, monotonic clock, FIFO correlation, retention/finalization, while each domain owns frozen admission.

`godot4-audio-requests.mjs` transforms only known `project-audio.gd` copies at enqueue/original receipt/clear. Full original/transformed inventory, actual resource Buffers through inner layers, sidecar, and helper are reverified. The fixed emitter `.uid` is metadata only: regular file, ≤64 bytes, valid UID syntax; orphan UID or same-prefix foreign files are rejected. Whole backend regeneration rejects missing layers or removed capability markers. See [audio evidence](test-results/runtime-audio-requests/README.md); no new device acceptance, UI commands, event-request sideband, semantic-ledger pruning, or continuous mode follows.

<a id="运行对象观察"></a>
## Runtime object observation

[Runtime objects](RUNTIME_OBJECTS.md) use adapter contract 1 and existing protocols. After tool/artifact checks, executor builds observation, publishes detached view, then raw-event notification. Service keeps a complete semantic view independent of its 128-event ring; terminal sessions retain the last valid snapshot. Frozen sources only; state events do not update position; failure/cancel never fabricate finished coordinates.

HTTP inspect accepts current run-task UUID and optional instance/definition UUID only. It reads that owned task without allocating one or requiring a new tool check. UI filters `status.job.runtime` locally; no reflection, engine query, mutation, Entity, RPC, or rendering interface. Both real existing Godot/Bevy events validate the common contract.

<a id="因果锚点投影"></a>
## Causal-anchor projection

`createProjectCausalAnchors(observation,{recentPerKind=16})` consumes complete admitted project 1–11 observations. `recentPerKind` is 0–64. Frozen `viento-project-causal-anchors` schema 1 preserves four node kinds (events, animation commands/completions/state entries), original `kind:sequence`, frozen source, and deduplicated recursive reference closure.

Roots are recent records, pending deliveries, current visit target baselines (playing/paused/stopped/finished), and latest controller entry. Edges distinguish trigger, global watermark, actual playback command. Per-target `targetCommandSequence` identifies playback separately from global `commandSequence`. Exited visits cease contributing baselines but remain if referenced. Per-kind/aggregate retention counts distinguish projection omission from the unchanged complete ledger.

Node stores top-level session/task `causalAnchors` before publishing observation; failure/cancel cannot erase last valid facts. It grants no reverse authorization and cannot infer clocks from adjacent budget records. Latest entry is not a claim of active controller; executed command is not queued request. Exact business/event/request positions remain separate. See [engine API](../engine/README.md#项目因果锚点) and [causal evidence](test-results/runtime-causal-anchors/README.md).

<a id="声音领域的具体适配"></a>
## Audio adaptation

Rust validates track/play-stop cues and explicit-time sampling: schema 1 allows **0–64 cues**, including behavior-only empty cues. Host resource freeze checks hashes and **PCM16 WAV, mono/stereo, 8–96 kHz, ≤32 MiB each**. Document player support for other formats grants no backend support.

Godot copies separate audio paths; one `AudioStreamPlayer`/stream copy per track handles volume/loop/play/stop. Headless smoke samples 0, 0.25, 0.5 seconds; windows use real scene time. Music/effect labels are not buses/spatial nodes. `VIENTO_AUDIO` protocol 1 combines with actor/behavior readers under frozen identity/order/budgets/source; final audio time cross-checks fixed actor steps. IEEE-754 timing distinctions, including adjacent doubles around 0.5, are preserved.

Inventories/ZIPs include original WAV bytes, audio manifests/scripts. Isolated real Godot mixer buffers prove nonzero PCM, zero gain, stopping, independent loops, **not speakers**. Audio plus finite direction replay is currently rejected. Project behavior audio uses protocol 4 audio-command and command counts, separate track/behavior source, due-cue prefix/local clock/visit-end checks. Events drain before audio, then navigation/finish. Empty cues do not require fabricated timing. See [scene audio](SCENE_AUDIO.md), [evidence](test-results/scene-audio/README.md), [project controls](PROJECT_AUDIO_CONTROLS.md).

Godot 4.7.2 shutdown could retain WAV/PlaybackWAV references after players stopped/free; fixed frame waits did not prove AudioServer cleanup. A local independent toolchain backports a five-line cleanup fix: [investigation](test-results/godot-audio-shutdown/README.md), [patch evidence](test-results/godot-audio-shutdown-patch/README.md). No adapter delay or hidden warning was added. Changed tool version/SHA still requires rebuilding. Spatial sound, buses, Bevy audio, standalone games remain separate work.

<a id="逐实例动画的后端准入"></a>
## Instance-animation admission and generator layers

Author animation schema **4** explicitly declares playbackScope; animation subplan **3** carries scope/track ownership. Only instance scope requires `animation.instances2d`, rechecked from frozen data so deleting markers cannot downgrade. Scene/project parents keep their own formats; animation plans 1/2 remain readable. A standalone scene build rejects instance scope with `build_animation_instances_require_project`; saved-state preview is independent. Both Bevy channels reject it.

Protocol **11**/base Godot generator **0.20.0**/assembly manifest **12** carry per-target execution. Completion stores targetCommandSequence plus global commandSequence cutoff; only a newer command for that target invalidates completion. Runtime ports authenticate original port object, actual behavior, binding, visit, and target; changing declaration fields cannot redirect them. Arbitrary GDScript remains unsandboxed. Existing state-table v1–v5 source is not migrated; generated wrappers/target code enter inventory/fingerprints/delivery.

The execution descriptor identifies the adapter. The following layers describe the generated project.

| Layer | Generator identity and scope |
| --- | --- |
| Base project | 0.11/p4/manifest5 without completion; 0.16/p7/8 with completion; 0.19/p10/11 for strict scene controllers; 0.20/p11/12 for instance scope |
| Physics | 0.21 bodies; 0.22 explicit slide; 0.23 observation; 0.24 motion; 0.25 motion events; 0.26 one-way; 0.27 historical contacts/0.28 general contacts; 0.29 drop-through; 0.30 horizontal platforms; 0.31 endpoints |
| Budget/observations | 0.32 budget, 0.33 clock, 0.34 business frames, optional 0.35 animation and 0.36 audio requests |
| Input/platform extensions | 0.37 eligible gravity intent, 0.38 project input map, 0.39 vertical platforms, 0.40 moving-platform control, 0.41 planar intent |
| Per-instance physics replay | Descriptor capability introduced at 0.42; temporary run driver, no permanent generator/wire change |
| Camera/HUD | Optional 0.43 camera, 0.44 explicit v2 limits, 0.45 HUD |
| Navigation/lifecycle | 0.46 retry; 0.47 same-scene restart; optional 0.48 pause; optional 0.49 menu |
| Hosted game progress | 0.50 outer layer on new assemblies, independent port protocol 1 |

The authoritative content/protocol matrix is [Build & Run](PROJECT_BUILD.md#当前项目协议选择). Frozen old scripts remain verified; any changed implementation fingerprint still requires rebuilding even if generated inner bytes/protocol are unchanged.

## Physics execution ports

Author schema 1 bodies/character/sensors are distinct from schema 2 stop/slide, schema 3 platformer motion, schema 4 static upward one-way rectangles (`margin` 1–64), schema 5 horizontal platforms, schema 6 vertical platforms. Capabilities derive only from actual fields; schema numbers alone grant nothing. Rust validates declarations; Godot owns solver/trajectory/support, source editors own reviewable drafts. Neither Bevy channel has physics.

Motion hooks report actual jumped/landed after original motion; contact differences reuse native movement results, not a second solver/trace replay. Historical contacts do not equate no sweep collision with separation; vertical platform native support probes separately maintain platform-port contact. Ordinary bound scripts select/filter project events. Drop-through is an own-instance access port with separate queue/support/exception lifecycle. Endpoints coalesce each end once/project-step. Platform control accepts the first valid per-platform boolean request/receiving-step for next physics step; reads reflect applied author switch, not motion. The starter retains/retries latest rejected desire without fairness guarantees.

Gravity intent is available to eligible `controls:none` platformer characters, first finite axis/jump request per project step, zeroed without resubmission, no buffered airborne jump. Pause refuses new requests; accepted ones are revalidated after resume. Planar intent is separate for no-characterMotion `controls:none` characters; first next-step 2D request, unit-length normalization, original sole stop/slide solver. These script ports are authenticated by visit/instance; arbitrary source scanning does not infer support. See [physics](SCENE_PHYSICS2D.md).

<a id="逐实例物理回放的边界"></a>
### Per-instance physics replay

`physics.input-replay-instances2d` adds bounded input schema 2 admission, not a permanent generator/project-wire change. Pure frozen-target checks and backend capabilities run before allocating task/session, including inputs embedded in cases. Catalog selection is not admission; author save checks scene membership only.

After full inventory authentication, Godot derives a temporary recognized inheritance-chain entry and replaces only known input hooks. Each instance has its own input/jump edge, omitted rows release; original solver/motion/platform/observation paths remain. Unknown inheritance, cross-scene scripts, or derived budget overflow reject. Driver/derived entry/UID clean in finally; original schema 1 and permanent output/delivery remain unchanged. Limits include **30 steps**, fixed **1/60**, **eight targets**, final release and no behavior/media under the complete [physics replay rules](SCENE_PHYSICS2D.md#逐角色输入). See [evidence](test-results/physics-instance-replay/README.md).

<a id="2d-完整工作流目标与-hud-增量"></a>
## 2D workflow composition and HUD

[0.5.0 acceptance](MILESTONE_0.5.0.md) requires two games from blank authoring through standalone release, menus/restart/pause/HUD, cross-launch save, sustained runtime, migration. Current [HUD](SCENE_HUD2D.md) has separate author/pure-display contracts, revision-safe save, first-create three-file transaction **v14**, optional Godot **0.45** screen layer; no HUD preserves old output and wire. This is not standalone/installed acceptance. The [reference-game composition](test-results/topdown-game-flow/README.md), included in source 0.3.3, connects existing facilities without upgrading these contracts.

<a id="关卡重试的独立访问接口"></a>
### Retry and a different member

Godot **0.46** adds `viento_project_retry`, preserving project/animation ports. One request admits a different member plus bounded scalar initial values, reserves switch budget, and applies all overrides once after old queues drain and before exit. Rejection/end/abort applies none. Old state-event provenance/continuous revisions and cumulative budgets remain. See [retry](SCENE_RETRY.md).

<a id="同场景的新访问"></a>
### Same-scene restart

`project.scene-restart`, Godot **0.47**, wraps the complete retry layer for the current member through a separate visit-bound port. Exact bound official TXT derives member/assembly capability; support rechecks prevent marker deletion downgrade. Historic navigation/retry still reject self-target.

Reader defaults reject self transitions; authenticated producer capability enables `allowSceneRestart`. Optional `project.sceneRestart:true` is a consistency marker, not execution permission. Query checks repeated visits and exit/entry gap. Only local scene time/nodes reset; state outside explicit overrides, visit identity, total time, and cumulative budgets remain. Author/transaction and project 4/7/10/11 wire stay unchanged. See [restart](SCENE_RESTART.md).

<a id="暂停与恢复的独立会话控制"></a>
### Pause and resume

`project.pause` derives only from actual exact official bound TXT; member/assembly/frozen/adapter checks are independent. Without a menu, pause content uses optional Godot **0.48** over full 0.47; no pause preserves old output. Standalone scenes/Bevy do not support it.

A real engine `ALWAYS` controller owns input/focus/hint and release gating; author scripts only configure the visit-bound port, gameplay remains `PAUSABLE`. Enter only outside physics/flush at an empty-business-queue safe point with no pending navigation/overrides/finish. Rejection changes no state/queue/budget. Business ports and deferred flush guard paused access again. Exit revokes the old visit before clearing tree pause.

Focus loss requests pause; focus return never resumes automatically. Resume waits for all registered actions released. Same visit/nodes/progress/sequences continue; game/media clocks freeze, host wall/output/cumulative limits do not. Independent read-only `VIENTO_PROJECT_PAUSE` protocol 1 validates identity/sequence/transitions/game time with bounded retention; no HTTP pause command or old business-frame change. See [pause](PROJECT_PAUSE.md).

<a id="可选运行菜单"></a>
## Optional runtime menus

`project.menu` requires pause. Exact bound official TXT, frozen member/assembly, descriptor, and generated output each verify it. Godot **0.49** adds an authenticated `ALWAYS` GUI layer; menu-free pause stays 0.48, no-pause 0.47. Pure declarations allow **at most eight items**, Unicode text, bounded payloads, and finite scene/retry/restart/resume/finish commands; no arbitrary callbacks. Pause menus allow only resume/finish. Real GUI inputs, current visit, release gating, and safe-point checks precede original navigation/state transactions.

Neutral values budget counts keys plus scalar payload, independent of JS/Godot number printing. The common double contract stays; menu parsing explicitly rejects tiny nonzero tokens Godot rounds to zero and only normalizes all-zero tokens in a temporary parse copy. Author JSON is unchanged. No new business wire/HTTP command or HUD execution permission. See [menus](PROJECT_MENU.md).

<a id="验证与下一步"></a>
## Hosted game progress

The [progress selector](../engine/game-progress-runtime.mjs) verifies the current visit, behavior and exact observed state revision. The [run host](GAME_PROGRESS.md#run-a-godot-project-with-progress) owns slot selection, publication and shutdown. The generated outer layer keeps the original entry and settings available for inner inventory checks. Without an explicit interactive host grant, the port stays disabled. A relocated build needs the same external profile and data root to resume progress. [Runtime evidence](test-results/game-progress-runtime/README.md) covers Linux Godot only.

## Validation and next work

Finite direction replay adds only optional pure `controlProgram` to `executePhase`; global/per-instance plan checks, temporary drivers, original engine movement, strict trace/lifecycle, frozen tool/adapter/source/output validation remain. No stdin/RPC/Entity interface is implied. Saved cases use stable scene identities and pure data; author packaging/registration belongs to hosts, never backends.

[Initial middleware evidence](test-results/backend-middleware/results.json) separates pure descriptors, Godot wrapper, generic executor, real engine, browser, and packaged resources. Its substitute adapter is a fixture, not a second product engine or native/GPU proof. [Testing](TESTING.md#执行后端中间层), [behavior](SCENE_BEHAVIORS.md), [Bevy](BEVY_BACKEND.md), and each independent topic define real coverage. Observers do not grant execution, retained tails do not prune full ledgers, and continuous runtime still needs its own contract. Native replacement should retain identity/source/revision/command/session/delivery semantics while replacing current JS/Node/Tauri/GDScript carriers.
