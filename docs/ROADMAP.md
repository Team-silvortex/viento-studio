# Development roadmap

[Retained Chinese reference](ROADMAP.zh-CN.md) · [Documentation policy](DOCUMENTATION.md)

Reviewed **2026-12-03**. The mainline is a usable 2D creation pipeline: **definitions → projections → scene implementation → assembly/build → delivery**. The current source is 0.3.3; the last locally accepted Linux installation is 0.2.0. A source release, a working feature and a completed milestone are separate outcomes.

[Status](STATUS.md) · [Workflow](PROJECT_WORKFLOW.md) · [0.5.0 acceptance](MILESTONE_0.5.0.md)

## Delivery sequence

| Stage | Focus | Exit condition |
| --- | --- | --- |
| 0.3 source baseline | Configuration reuse, script round trips, restart/pause/menu and named references; parallel film templates | Describe actual source scope and continue real game-authoring tasks |
| 0.3.1–0.3.2 increments | First-create parameters, named object/action/audio/animation selection, reviewed Lese control | Independent author/VM/backend slices; not a full-game or installer gate |
| [0.3.3 source release](RELEASE_0.3.3.md) | Lese runtime/catalog separation, combined reference-game menus/pause/restart, existing dirty-behavior script return and English-primary guides | [Scoped release verification](test-results/release-0.3.3/README.md); full from-blank creation and installed acceptance remain open |
| 0.3: first complete playable game | Crystal Courtyard collection level and its complete creation workflow | Build start→play→win/loss→restart in the built-in editor from blank; save/reopen and restore to another root; repeat in real Godot windows |
| 0.4: sustained play and delivery candidate | Persistent progress, bounded sustained execution, platformer reference, standalone export and fonts | Two games each played for thirty minutes with restart recovery; clean Linux x86_64 launch without Godot/Cargo |
| 0.5.0: stable authoring and delivery | Defect convergence, full regression, interruption recovery, portability, localization and installed candidate | Every [milestone gate](MILESTONE_0.5.0.md#required-exit-gates) passes with reproducible author projects, tools, artifacts and evidence |

The dependency order is **first game → restart/pause/input lifecycle → sustained execution and saves → second game and standalone delivery → installed-candidate acceptance**. Investigate exporter/template/font feasibility early rather than discovering it at the last gate.

## Next work

1. **Finish the complete author task.** The editable reference already combines collection, health, gates, outcomes, menu, pause and restart. Rebuild it from blank in Studio and record repeated parameter lookup, diagnostics and cross-editor handoffs. A sample that already exists is not proof of blank-project creation.
2. **Remove concrete editor interruptions.** First-create script return, named references, parameter defaults and configuration copying already exist. Existing dirty behavior/script round trips must preserve the current draft, selected identities, baseline revisions and explicit review/save boundaries. The [existing dirty-behavior handoff](test-results/scene-existing-script-return/README.md) now has focused and real-browser evidence; continue applying it to the full from-blank author task. It remains an in-memory GUI continuation, not persistent multi-document recovery.
3. **Define saves and delivery as independent contracts.** Keep author source, game progress, frozen build, runtime observations and host cache separate. Do not use a larger timeout, unbounded ledger or generated-project patch as a substitute for the missing capability.

Source 0.3.3 combines existing facilities in [Crystal Courtyard](../examples/topdown-collect/README.md): start/result menus, P pause/resume and R restart while playing. The [combined-flow acceptance](test-results/topdown-game-flow/README.md) covers original and relocated offline execution. From-blank creation, persistent progress and standalone distribution remain open.

## 0.4 work packages

| Package | Contract to establish | Acceptance |
| --- | --- | --- |
| Cross-launch progress | Game/workspace/assembly identity; save version/content compatibility; branching vs recovery; independent atomic storage | Exit/relaunch recovery; missing/corrupt/foreign/incompatible/interrupted saves are diagnosable without altering author source or build cache |
| Bounded sustained execution | Separate admission, scheduling quota and retained observations; monotonic identities, FIFO, deduplication, pending requests and causal provenance | Continue beyond old cumulative budgets with bounded memory/ledgers; runaway recursion is rejected rather than hidden |
| Platformer and reuse | Checkpoint/death/retry scope; physics, animation, sound and reusable placement | A second actual author project proves level creation; add only reuse facilities required by the two games |
| Standalone distribution | Pinned exporter/tool/templates/target, cancellation and artifact inventory; fonts, licenses and runtime use | Start on clean Linux x86_64 without engine tools; display Chinese/Japanese text using declared packaged fonts |

## Native-ready architecture

Preserve stable identity, source revisions, restricted commands, dependencies, build plans, sessions, observation and recovery contracts. Current JS/Node/Web/Tauri implementations validate those contracts and can later be replaced by ns-nova. DOM owners, HTTP paths and JS object guards are host details, not permanent semantic APIs.

The shared Rust core already handles layout, drafts/history, save state, strict declarations and selected lossless patches; Web consumes the same core through WASM. Most World/build planning, full scene semantics, dependencies and projection inheritance still reside in JS. A complete Rust migration, generic RPC system or permanent dual GUI is not a prerequisite for 0.5.0.

Rendering owns drawing, hit testing, view coordinates, focus and IME. Hosts own files, processes, devices and acknowledgements. Editors exchange provenance and restricted commands without merging unrelated unsaved drafts, permissions or histories. GUI/CLI/Lese share domain services; Lese controls Studio, while game execution belongs to backend adapters.

## Scene and backend expansion

| Direction | Entry condition |
| --- | --- |
| Larger 2D scenes | Establish parsing/indexing/selection/preview benchmarks before raising current instance/group/depth limits |
| Spatial hierarchy and reusable compositions | Define transform vs organization, shared declarations, local overrides, source ownership and multi-file commit rules before nested/cross-file reuse |
| Narrative execution | Explicit time/order/conditions for dialogue, appearance and timelines, built on existing state/events/audio/animation |
| Scene3D | Separate real tasks for models, transforms, projections, behavior and assembly; must not block 2D |
| Bevy | One real shared requirement at a time; validate each declared capability independently rather than demanding Godot parity |
| LSP/external IDE | Document URI/version/source ranges, diagnostics and protected draft application; late responses and conflicts tested |
| Live build/embedded viewport | Backend patch/safe-point/session/recovery contract first; unsupported changes require an explicit rebuild |
| Scale and disk | Isolated large projects, artifact ownership and disk budgets before cache cleanup or limit increases |
| Other platforms | Actual host/toolchain/device/signing verification; no inheritance of Linux evidence |

Current behavior languages are Godot GDScript and Bevy Rust. C# is deferred; Nuislang is not a prerequisite for the current loop. Workspace format, author documents, build plans and runtime protocols evolve independently; workspace v4 remains a proposal, not an automatic migration.

## Native execution and GPU work

Start only when a real versioned ns-nova/yalivia tool is callable. Prove build, run, diagnostics and cancellation on an isolated sample, preserving object identity and rejecting unsupported plans. Dual-backend semantics require explicit time/order/numerical tolerances rather than source translation or pixel equality.

A GPU slice needs a real parallel workload, resource ownership/synchronization, device identity, GPU time, transfer volume, peak memory and failure cleanup. Device handles never enter author packages. Window, offscreen, embedded viewport and compute support are separate capabilities; WebGL or software rendering does not establish native-GUI or hardware-compute acceptance.

## Completion rules

Every slice needs an isolated author task, built-in steps, actual backend results and a portable project. Missing resources, stale source, conflicts, cancellation, timeout and process exit must be observable and recoverable. Distinguish author data, saves, tools, caches, sessions and deliverables. Keep source/browser/native/standalone/installed evidence separate and preserve older reports.

Film planning remains a parallel author template; executable shots, timelines, editing and rendering need separate contracts. Full TileMap/terrain, rigid bodies, rotating platforms, skeletal animation, networking and Bevy/3D parity are not default 0.5.0 requirements unless the reference games demonstrate a need.

Earlier staged plans and detailed iteration history remain in the [roadmap snapshot](history/roadmap-2026-10-25.md) and [long-term architecture design](NEXT_ARCHITECTURE.zh-CN.md). Their V0–V6/V-M0–V-M5 labels are design history, not replacements for the product milestones above.

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="演进路线与验收"></a>
<a id="方向与边界"></a>
<a id="主线与-lese-同步推进"></a>
<a id="studio-控制的当前纵切"></a>
<a id="050-的明确出口"></a>
<a id="内置创作到交付的推进顺序"></a>
<a id="接下来的三项开发工作"></a>
<a id="04-的独立工作包"></a>
<a id="studio-核心与界面解耦"></a>
<a id="下一阶段把文本驱动的场景接入现有构建链路"></a>
<a id="文本驱动场景的实施顺序"></a>
<a id="原生执行与-gpu-能力"></a>
<a id="后续能力及进入条件"></a>
<a id="场景声音的下一步"></a>
<a id="每个阶段共同的完成条件"></a>
<a id="0010-之后的-3d-开发阶段记录"></a>
<a id="运行菜单增量"></a>
<a id="影视创作分支"></a>
<a id="菜单目标的名称接线增量"></a>
<a id="首次行为的脚本往返增量"></a>
<a id="首次行为的音轨连接增量"></a>
<a id="首次行为的动画连接与-lese-同步增量"></a>
