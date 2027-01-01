# 2D feature mapping

English is the maintained documentation language. The [retained Chinese reference](FUNCTION_MAPPING_2D.zh-CN.md) preserves the exact preceding table; release-by-release notes remain in [history](history/function-mapping-2d-2026-10-25.md).

This map follows **setting → projection → scene → assembly → build/run → generated project delivery**. It describes source 0.4.3, including the [first game from Blank](FIRST_2D_GAME.md) and [hosted player progress](GAME_PROGRESS.md). See [Status](STATUS.md) for installed coverage. Feature IDs, bindings, evidence, and maturity cells remain authoritative in the [atlas](FUNCTION_ATLAS.md) and [JSON](function-atlas.json); this page does not introduce a completion score or infer Studio support from an engine's native features.

Task entry: [Project workflow](PROJECT_WORKFLOW.md), [Build guide](PROJECT_BUILD.md). Interactive routes: [OC to runtime](function-atlas.html#workflow=oc-projection-composition-runtime), [Author to delivery](function-atlas.html#workflow=author-to-delivery), [Composition to delivery](function-atlas.html#workflow=composition-to-delivery), [Bevy data](function-atlas.html#workflow=bevy-data-delivery), [Bevy Rust](function-atlas.html#workflow=bevy-rust-fixed-step-delivery).

[Crystal Courtyard](../examples/topdown-collect/README.md) combines setting/projection, four scenes, collectible/damage physics, a physical gate, win/lose/retry, camera/HUD/animation/audio. Menu/pause/restart composition included in 0.3.3 has separate [ordinary author/Lese/native/offline evidence](test-results/topdown-game-flow/README.md). Initial [gameplay/migration evidence](test-results/topdown-collect/README.md) retains its original scope. The [blank-template collection pilot](FIRST_2D_COLLECTION.md) proves moving collection with one first-physics transaction, not the full game. Full blank-to-game GUI reconstruction, cross-launch saves, prolonged play, and standalone distribution remain incomplete.

<a id="从入口到实现"></a>
## Authoring handoffs

These are optional business paths, not a mandatory API sequence or one transaction spanning the entire project. No-behavior scenes can build directly. First creation, existing reference changes, draft editing, and ordinary save retain independent review/write boundaries.

| Capability | Author handoff | Implementation boundary |
| --- | --- | --- |
| Setting and relationships | Documents/fields/World → saved identity and provenance | Source-backed objects; ownership differs from reference |
| Object projections | OC → chosen use/subtemplate → review/save independent config | One OC supports multiple inherited projections, not engine-node metadata |
| [Instance field origins](WORLD_PROJECTION.md#trace-a-saved-scene-field) | Select instance → distinguish default, override, cleared or missing image → inspect scene or projection | The Rust core resolves bindings per instance. Preview and saved World/Lese reads keep source ranges outside the runtime plan. |
| [Instance field edit](OBJECT_ACTIONS.md#edit-one-instance) | Select a saved actor → preview a local value or restore inheritance → apply to draft → undo or explicitly save → check the saved field | Rust edits one declaration. The CLI and Lese predict the same source hash under a read grant. The ordinary document editor owns the write. |
| [Shared defaults](OBJECT_PROJECTIONS.md#keep-one-instance-at-its-current-speed) | Preview a shared edit → choose one inherited field → apply a local exception to the scene draft → undo or save → return and review the affected list again → save the projection | [World and Lese](WORLD_PROJECTION.md#find-uses-of-a-shared-default) report saved uses with explicit coverage limits. One projection draft stays in the editor window. Each save has its own approval. |
| Scene creation/edit | Registered objects/projections → instance form → full preview → explicit transaction | `scene.create` / `scene.update`; stable IDs, source/registration recovery |
| Reusable compositions | Recipe actors/fragments/placements → saved expansion → independent Scene2D | Rust semantics, source provenance, separate saved outputs |
| Composition editors | Nine independent views → full candidate → source draft → ordinary save | Separate geometry/patch/candidate/workflow/browser/host layers; no cross-view save authority |
| Source scripts | New TXT starter → review → draft → ordinary save/register | No execution, type-template mutation, or automatic binding |
| First behavior | Instance/TXT/backend →1–32 bindings,≤8 scripts → full review → three-file save | Neutral `behavior.create`, exact identities/dependencies; host backend does not switch |
| First parameters | Per-binding JSON or typed scalars → explicit recognized defaults/name/track/clip fill → review | Scalars/32-key/32-KiB budgets; no arbitrary export inference or implicit links |
| Existing behavior | Typed parameters/signals/bindings → check/review → draft → save | Lossless source patches; source/session/dependency guards |
| Script references | Saved TXT → inspect usage → explicit `relation.add` | Registration only; removing/migrating references still separate |
| Copy binding | Current form → explicit target instance → independent binding ID → review/save | Literal parameter UUIDs remain; no hidden retargeting |
| Name helpers | Saved local instance or explicitly selected assembly/member/action → existing String | Independent catalogs/revisions; no inferred semantics/deletion protection |
| Script usage | Saved registered references → exact captured source → guarded navigation | No dynamic-code scan or automatic migration |
| Parameter repair | Recognized state-table/official source → explicit missing defaults or rename-preserve | Current binding only; no arbitrary language service |
| Physics | Saved scene → multi-body first creation or existing body editor → review/save | [Physics guide](SCENE_PHYSICS2D.md); separate author and solver contracts |
| Physics diagrams | Actual observed step → requested/actual endpoints/contact normals | Pure model/SVG; no inferred swept path, author geometry, or expected-data substitution |
| Physics acceptance source | Failed/passed assertion → exact task/visit/instance/step sample → physics source | Read-only frozen provenance; stale UI actions revoked |
| Animation | Tracks/keyframes/clips → review/save → saved-state preview | Logical position/physics shape unaffected by visual transforms |
| Animation playback scope | Explicit whole-scene/instance field → review/save → assembly build | Instance scope initially stopped; same-instance controllers share state without arbitration |
| State-table source | Table → Rust validation/index → independent GDScript generation → TXT save/bind | Exact generated v1–v5 supports re-edit; custom code is not overwritten |
| State conditions/graph | Typed payload/state comparisons → static transition view/navigation | No real runtime highlight, breakpoint, or implicit condition parameter |
| State simulation | Explicit events/completions/state samples → pure rules → manual expected cases | No engine/playhead execution or copying actual outcomes into expectations |
| State completion | Natural completion → independent subscription → next ordinary command | Loop/seek/stop are not completion; new commands/exit invalidate old notices |
| Copy animation track | Valid target catalog → explicit source/target → Rust copy → review/save | New track/target only; duplicate property/target/budget conflict is atomic |
| Retime animation | Current form → explicit duration → proportional Rust transform → review/save | Distinct times preserve ordering; failure/no-op retains review |
| Scene audio | Saved scene → WAV/tracks/cues → first transaction or existing draft editor |1–16 tracks,0–64 cues; cue-reference-protected deletion; binding save separate |
| Audio/clip parameter catalogs | Saved declaration → explicit selection → fill one existing String | No asset bytes/playback/full build, static relation, or deletion guard |
| Asset audition | Validated WAV copy → play/pause/resume/seek/stop | WebAudio snapshot, current volume/loop; no cues/save; separate32-MiB/128-MiB decode estimates |
| Static preview/layout | Saved/current source → geometry canvas; separate saved/draft position editors | No behavior execution; explicit save/revision/unknown-outcome checks |
| Runtime camera | Saved fixed/follow/bounds → full review → project layer | Editing view differs from runtime viewport; no physical solver authority |
| Screen HUD | Saved text/state bars/anchors → temporary samples → review/save | `scene.hud2d`; read-only runtime display, no buttons/icons/font assets |
| Project flow | Ordinary navigation/retry/restart TXT + explicit parameters → assembly build | Visits and reset scope explicit; cumulative budgets never reset |
| Pause | Official controller/input/messages → Godot assembly → real window | `project.pause`; same visit frozen, independent input/release controller |
| Runtime menus | Finite JSON commands → built-in buttons → existing ports | `project.menu` plus pause capability; no callback code; paused resume/finish only |
| Assembly/input map | Saved scenes/entry + optional saved physical actions → review/save | Member-derived package closure; mapping does not fill behavior strings |
| Project audio controls | Saved tracks/bindings → queued request → execution receipt/source links | `runtime.project_audio_controls`; acceptance is not sustained playback |
| Plan/build | Saved scene/assembly → check → explicit frozen build | Neutral planning and backend capability admission before tools |
| Run/diagnostics | Explicit headless/supported window → current-task observation → guarded source | Separate execution/semantic acceptance and retained raw detail |
| Runtime animation observation | Commands/completions/entry/snapshots → controller/target provenance | No full failed-condition log, active-state highlighting, or debugger |
| Backend project management | Persistent catalog → inventory/details → explicit run selection | Generated output/cache never writes back to author data |
| Generated delivery | Successful inventory → prepare → save/download ZIP | Tool/runtime remains a recipient requirement; editable migration is separate |
| Lese control | Saved catalogs → bounded typed operations → one proposal → explicit host apply | 32 saved-World operations, eight [task reads](LESELANG_CONTROL.md#host-task-read-scope) and two [object action reads](OBJECT_ACTIONS.md#read-through-lese). The host submits jobs. |

<a id="当前后端映射"></a>
## Backend support

The host chooses one backend on startup. Author declaration selection does not switch it. Capabilities are checked against [Godot](../scripts/backends/godot4-adapter.mjs), [Bevy data](../scripts/backends/bevy-adapter.mjs), and [Bevy Rust](../scripts/backends/bevy-rust-adapter.mjs). Godot's current descriptor is 0.50.0. [Content and layer selection](PROJECT_BUILD.md#current-project-protocol-selection) determines actual output, separately from application/author/protocol versions.

| Capability | Godot 4 | Bevy data | Bevy Rust |
| --- | --- | --- | --- |
| Backend ID | `org.viento.godot4` | `org.viento.bevy` | `org.viento.bevy-rust` |
| No-behavior Scene2D | Plan1/2, images supported | Plan1/2, untextured only | Current channel targets behavior plan 3 |
| Author v3 groups | Organization, no transforms; no-behavior→plan 2 | Same, untextured | Behavior→plan 3, untextured |
| Assembly | Project plan 1/2; child plans1/2/3, switching | Project plan 1, all members checked, entry-only headless | Rejected |
| Physical keyboard map | `project.input-map`, generated settings | Mapped project plan 2 rejected | Projects rejected |
| Navigation/retry/restart | Frozen visit ports, explicit reset values | No switching | No project execution |
| [Selected progress](GAME_PROGRESS.md#run-a-godot-project-with-progress) | Interactive Node host with an explicit profile, assembly layer 0.50, [Crystal Courtyard in-game Continue](test-results/topdown-progress/README.md). Studio Run has no grant | Not connected | Not connected |
| Pause/menu | Optional0.48/0.49 layers, exact controller admission, release/focus guards | Not connected | Not connected |
| Camera/HUD | Explicit independent declarations; project runtime | Not connected | Not connected |
| Images/sprite frames | Supported image assets/equal-grid integer frames/holds | Rejected | Rejected |
| Named clips/controls | UUID time ranges; play/pause/stop/seek | Rejected | Rejected |
| Instance animation | Explicit animation schema 4 instance scope; protocol 11, assembly only | Rejected | Rejected |
| State-table/completion | Exact ordinary GDScript, natural completion/entry provenance | No emitter/runtime | No emitter/runtime |
| Physics bodies/sensors | `physics.bodies2d` / `character2d` / `sensors2d`, assembly only | Rejected | Rejected |
| Stop/slide/gravity/jump | Explicit physics schema 2/3, observation/events | Not connected | Not connected |
| Motion intent | Own-character gravity/planar requests; explicit actions | Not connected | Not connected |
| One-way/drop-through | Static schema 4 rectangle/upward collision; explicit local drop request | Not connected | Not connected |
| Platforms | Horizontal schema 5, vertical schema 6; native carry, endpoints/control | Not connected | Not connected |
| Contacts/occupancy | Move-blocking-set changes vs sensor first/last occupancy | Not connected | Not connected |
| Physics observations | Bounded requested/actual motion, collisions/normals, protocol 1 | Not connected | Not connected |
| Audio/cues | PCM16 WAV,1–16 tracks/0–64 cues, independent gain/loop | Rejected | Rejected |
| Project audio control | Visit-local queued play/stop, dual source receipts | Rejected | Rejected |
| Author scripts | Node GDScript, typed scalar exports/signals, plan 3 | No author code | Rust ready + explicit bounded fixed-step self-position/events, plan 3 |
| Headless | Supported declared content | Trusted matching runtime | Frozen Cargo source, offline temporary compile |
| Simple replay/cases | Restricted no-behavior single-scene plan 1/2; per-instance/cases plan 2 | Same plus frozen project entry; per-instance/cases require entry plan 2 | Not connected |
| Physics replay | Restricted Godot assembly, single scene/no behavior/audio/animation;30×1/60 s, five actions, optional≤8 per-instance targets | Not connected | Not connected |
| Window/capture | Supported declared content | Not connected | Not connected |
| Embedded viewport/GPU API | Not declared | Not declared | Not declared |
| Delivery | Generated source with scripts, images and WAV needs Godot. A verified assembly can also produce a [standalone Linux ZIP](LINUX_PLAYER.md) with a bundled player. | Scene/project JSON; trusted matching runtime needed | Cargo source/lockfile; matching toolchain/cached dependencies needed |

Author Scene2D v3 does not imply runtime plan 3: explicit behavior does. Static 2D/3D preview does not imply equivalent backend execution.

<a id="映射出的下一步"></a>
## Explicit remaining work

Priorities are maintained in [Roadmap](ROADMAP.md) and the atlas, not inferred from neighboring features:

- Repeat both authoring, migration, sustained play and [Linux distribution](test-results/linux-player/README.md) workflows on the installed candidate. Verify standalone storage separately before claiming cross-launch progress in a player.
- Expand physics replay beyond restricted single-scene/no-behavior/audio/animation scope; preserve real samples, explicit input/expected documents, and incomplete outcomes. Cross-platform byte-identical determinism is not promised.
- Add physics contracts for persistent geometric contacts, rotation/dynamic rigid bodies, forces/impulses, materials/joints,3D, and Bevy. Existing motion contacts are step-blocking changes, not generic contacts.
- Design animation blending, skeletons, packed atlases, keyframe events, breakpoints/live activity, and multiple-controller ownership separately.
- Add per-track runtime pause/seek, buses, spatial audio, natural-end observation, and Bevy audio. Asset audition and project lifecycle pause are different systems.
- Extend Bevy Rust to images/windows/continuous runtime/hot update/assemblies using explicit contracts and evidence.
- Define reference removal/migration, cross-binding repair, spatial parent transforms, unified cross-view undo, multi-file recipes, scale/performance, and IDE/LSP interfaces.
- Extend Lese along complete author tasks and shared services; no claim that all UI/domain capabilities already map.

Workflow `gaps` are separately recorded extra gaps. An absent field means not yet audited, not gap-free; an empty array means no extra items registered in that audit. Gaps do not increase implemented-stage counts or inherit nearby maturity scores.

<a id="验证边界与图谱维护"></a>
## Evidence and atlas maintenance

Evidence belongs to its actual source revision, inputs, host, platform, and task. Browser components, Rust/WASM rules, native engine behavior, installer, mobile device, physical audio output, offline migration, and full author tasks are separate claims. Native mixed samples prove engine output, not a physical speaker. A prepared fixture is not a full blank-project GUI creation task.

Key evidence families remain independently linked in the subsystem guides and the [retained Chinese reference](FUNCTION_MAPPING_2D.zh-CN.md): audio/first audio/behavior controls, Bevy ready/fixed-step, first binding/references, composition create/actors/layout,2D workflow, physics creation/target/space/response, per-instance animation, camera composition/bounds, parameter/copy helpers, and current reference-game composition. Earlier installed 0.1.1 or release reports are not relabeled as a current installer run.

Atlas edges mean **prerequisite `from` → consumer `to`**. Optional follow-on tasks belong in workflows, not universal prerequisite edges. Register unique feature identity before implementation/evidence binding. Catalog consistency checks verify references/derived files, not the correctness of human scores or product acceptance. [Functional-mapping evidence](test-results/functional-mapping/README.md) and [catalog review](test-results/functional-mapping/catalog-review.json) retain the original scores, evidence, and F01–F50 network.

<a id="运行菜单映射"></a>
### Runtime menu mapping

Ordinary three-String TXT → finite neutral commands → `project.menu`/`project.pause` admission → Godot buttons → release/focus/visit checks → existing navigation/retry/restart/resume/finish ports. Paused menus permit resume/finish only. No old protocol or author ALWAYS permission is inferred. See [Menu guide](PROJECT_MENU.md).

<a id="菜单按钮的成员名称接线"></a>
### Named menu-target wiring

Saved scope → explicit assembly/member → replace/append one scene/retry JSON target → original review/save. The helper preserves other raw entries and bindings; its blank-structure pilot is not entire-game reconstruction. See [Guide](PROJECT_MENU.md#按名称连接菜单按钮) and [evidence](test-results/menu-target-authoring/README.md).

<a id="首次行为与普通脚本创建的往返"></a>
### Script round trip from first behavior setup

Suspended first-create form → ordinary TXT draft/save/cancel → explicit return → catalog/source revalidation → explicit script selection → complete review. No automatic binding. [Round-trip evidence](test-results/scene-script-return/README.md) covers success/cancel/source rejection and a real second-instance event, not a complete game from blank or existing-behavior unsaved-source round trips.

The current [Crystal Courtyard composition](test-results/topdown-game-flow/README.md) expands one ordinary game with existing menus/pause/restart and real Lese field proposals. It does not retroactively raise old evidence scope or maturity scores.

## Legacy inbound links

These compatibility anchors retain existing links; the maintained operations are described above.

<a id="二维功能对接表"></a>

## Additional historical references

These retained references describe their original execution conditions; they do not extend current support.

- [Reference 1](#从入口到实现)
- [Reference 2](#当前后端映射)
- [Reference 3](#映射出的下一步)
- [Reference 4](#验证边界与图谱维护)
- [Reference 5](../engine/world-scene-create.mjs)
- [Reference 6](BEVY_BACKEND.md)
- [Reference 7](PROJECT_ASSEMBLY.md#项目键盘输入映射)
- [Reference 8](PROJECT_AUDIO_CONTROLS.md)
- [Reference 9](PROJECT_BUILD.md#世界工作平面与运行视口)
- [Reference 10](PROJECT_BUILD.md#当前项目协议选择)
- [Reference 11](PROJECT_PAUSE.md)
- [Reference 12](ROADMAP.md#接下来的三项开发工作)
- [Reference 13](SCENE_ANIMATION.md)
- [Reference 14](SCENE_AUDIO.md)
- [Reference 15](SCENE_BEHAVIORS.md#创建脚本后返回场景)
- [Reference 16](SCENE_BEHAVIORS.md#复制当前绑定到场景实例)
- [Reference 17](SCENE_BEHAVIORS.md#官方重试脚本的参数起始项)
- [Reference 18](SCENE_BEHAVIORS.md#将音轨编号填入行为参数)
- [Reference 19](SCENE_BEHAVIORS.md#按名称填写成员实例与输入动作)
- [Reference 20](SCENE_CAMERA2D.md)
- [Reference 21](SCENE_CAMERA2D.md#世界边界与期望中心)
- [Reference 22](SCENE_PHYSICS2D.md#从单向平台主动下穿)
- [Reference 23](SCENE_PHYSICS2D.md#从验收条目定位物理样本)
- [Reference 24](SCENE_PHYSICS2D.md#多对象压力板与触发区占用)
- [Reference 25](SCENE_PHYSICS2D.md#查看位移与碰撞示意)
- [Reference 26](SCENE_PHYSICS2D.md#查看角色的物理步与碰撞)
- [Reference 27](SCENE_PHYSICS2D.md#用事件控制平台启停)
- [Reference 28](SCENE_PHYSICS2D.md#用行为脚本驱动自由平面角色)
- [Reference 29](SCENE_PHYSICS2D.md#用角色运动事件驱动动画与声音)
- [Reference 30](SCENE_PHYSICS2D.md#逐角色输入)
- [Reference 31](SCENE_PHYSICS2D.md#配置垂直往返平台)
- [Reference 32](SCENE_PHYSICS2D.md#配置水平往返平台)
- [Reference 33](SCENE_PHYSICS2D.md#配置角色的重力与跳跃)
- [Reference 34](SCENE_PHYSICS2D.md#配置静态单向平台)
- [Reference 35](test-results/animation-instance-runtime/README.md)
- [Reference 36](test-results/bevy-rust-behaviors/README.md)
- [Reference 37](test-results/bevy-rust-fixed-step/README.md)
- [Reference 38](test-results/native-installed-0.1.1/README.md)
- [Reference 39](test-results/release-0.3.0/README.md)
- [Reference 40](test-results/release-0.3.1/README.md)
- [Reference 41](test-results/scene-audio-creation/README.md)
- [Reference 42](test-results/scene-audio/README.md)
- [Reference 43](test-results/scene-behavior-audio-picker/README.md)
- [Reference 44](test-results/scene-behavior-binding-copy/README.md)
- [Reference 45](test-results/scene-behavior-links/README.md)
- [Reference 46](test-results/scene-behavior-multi-create/README.md)
- [Reference 47](test-results/scene-behavior-reference-picker/README.md)
- [Reference 48](test-results/scene-camera2d-composer/README.md)
- [Reference 49](test-results/scene-camera2d-limits/README.md)
- [Reference 50](test-results/scene-composition-create-layout/README.md)
- [Reference 51](test-results/scene-composition-create/README.md)
- [Reference 52](test-results/scene-composition-multi-create/README.md)
- [Reference 53](test-results/scene-physics2d-creation/README.md)
- [Reference 54](test-results/scene-physics2d-response/README.md)
- [Reference 55](test-results/scene-physics2d-space-edit/README.md)
- [Reference 56](test-results/scene-physics2d-space-resize/README.md)
- [Reference 57](test-results/scene-physics2d-space/README.md)
- [Reference 58](test-results/scene-physics2d-targets/README.md)
- [Reference 59](test-results/scene-retry-parameters/README.md)
- [Reference 60](test-results/two-dimensional-workflow/README.md)
