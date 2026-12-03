<a id="bevy-执行后端"></a>
# Bevy execution backends

Source **0.3.3** provides two separate Linux headless channels: `org.viento.bevy` executes data projects; `org.viento.bevy-rust` compiles registered author Rust behaviors. Each has its own tool identity, capabilities, and artifacts. They do not substitute for one another. Godot remains the default backend. The locally verified Studio installation is **0.2.0**; see [Status](STATUS.md). Earlier integration claims remain in the [historical snapshot](history/bevy-backend-2026-10-25.md) and exact [retained Chinese reference](BEVY_BACKEND.zh-CN.md).

| Goal | Entry |
| --- | --- |
| Headless input and movement without images/behaviors | [Data support](#data-channel-support), [prepare tool](#prepare-the-trusted-data-runtime), [CLI](#run-the-same-scene), [editor](#editor-configuration) |
| Rust `ready` and bounded fixed-step callbacks | [Rust author channel](#rust-author-behaviors), [toolchain](#toolchain-and-cache), [author to delivery](#author-to-delivery) |
| Frozen execution and generated projects | [Middleware](BACKEND_MIDDLEWARE.md), [artifact boundaries](#data-channel-middleware-and-artifacts), [management](BACKEND_PROJECTS.md) |
| Compare implemented backends | [2D mapping](FUNCTION_MAPPING_2D.md#当前后端映射), [validation](#validation-and-next-work) |

The data channel supports assemblies without project input maps, executes only the frozen entry, and offers finite global/per-instance control, entry-scene cases, and ordered suites. The Rust author channel does not support assemblies. Neither channel provides images, animation, audio, physics, or windows. Bevy's upstream features do not establish Studio support. Cases/suites were included in source 0.2.8; [release evidence](test-results/release-0.2.8/README.md) and earlier topic reports retain their actual versions.

<a id="场景标题的-unicode-诊断"></a>
## Scene-title Unicode diagnostics

Titles must contain complete Unicode characters and at most **160 UTF-16 code units**. Chinese, Japanese, combining characters, and emoji are preserved. JSON lone surrogates such as `\ud800` are not valid Unicode text for Rust. Neutral validation reports `build_scene_title_unicode` at `/title`; both Bevy generators also reject unchecked plans. Creation, preview, and build have English/Chinese/Japanese messages.

Open the reported source, remove/retype the invalid character, save, then check/build again. Valid text is not normalized, and old author data is never silently rewritten. This fix changed both generator fingerprints: rebuild affected frozen outputs, without migrating author formats or replacing the Bevy binary. [Unicode evidence](test-results/bevy-scene-unicode/README.md) distinguishes a real data-runtime execution from generator/UI tests; it does not imply a real Rust-author run.

<a id="rust-作者行为通道012-后工作树"></a>
<a id="rust-作者行为通道"></a>
## Rust author behaviors

`org.viento.bevy-rust`, adapter/template **0.2.0**, accepts imageless Scene2D behavior plan/runtime **3**. Registered TXT bytes become Rust module copies in a generated Cargo project. Each binding receives one `ready` callback and may explicitly register fixed-step updates, read typed parameters, move its own instance, and emit existing behavior events.

| Area | Current contract |
| --- | --- |
| Author entry | New Script: Bevy Rust empty behavior, parameters/signals example, fixed-step movement; ordinary TXT save |
| Declaration | First behavior creation chooses Bevy / Rust; all bindings in one declaration use `backendId: "org.viento.bevy-rust"`, `language: "rust"` |
| Editing | Existing script-reference management, independent binding/parameter/signal forms, normal save |
| Build | Frozen Cargo source project, locked offline compile check |
| Run | Fresh temporary compile directory each run; bounded headless execution, currently two steps of 0.25 seconds |
| Delivery | `bevy-rust-project`, entry `project/Cargo.toml`; source/lockfile, no target/cache/executable |
| Tools | Cargo/rustc **1.95.0**, Bevy **0.19.1**, pre-cached dependencies |
| Unsupported | Images, windows/capture, GPU, finite input replay, hot reload, LSP, 3D behaviors, standalone game release |

<a id="配置与缓存"></a>
### Toolchain and cache

Configure the absolute Cargo binary inside the actual selected toolchain, with matching sibling rustc; do not use a rustup proxy such as `~/.cargo/bin/cargo`.

```sh
export VIENTO_EXECUTION_BACKEND=org.viento.bevy-rust
export VIENTO_BEVY_RUST_CARGO=/absolute/toolchains/1.95.0-x86_64-unknown-linux-gnu/bin/cargo
export VIENTO_EXECUTION_TIMEOUT_MS=300000
```

The timeout allows five minutes for cold compilation. Studio uses `--locked --offline`; it neither fetches dependencies, installs tools, nor changes locks. Missing cache fails explicitly. Prepare dependencies separately in an environment where network access is intended:

```sh
"$VIENTO_BEVY_RUST_CARGO" fetch \
  --manifest-path scripts/backends/bevy-rust/Cargo.toml --locked
```

Cargo cache is local tool state, excluded from author/delivery packages. Temporary `target` is reclaimed after success, failure, cancellation, or timeout; every run recompiles frozen source.

<a id="从脚本到交付"></a>
### Author to delivery

1. Create a Bevy Rust starter in **New Script**, then normally save/register the TXT.
2. First-create a behavior for a saved scene; choose **Bevy / Rust**, instance, and script. This changes a new declaration, not the current host backend or the script language. Review the complete declaration; stable identities remain.
3. Save associations, then edit the behavior source with its independent form. The parameter example needs text `checkpoint`, number `amount`, and signal `arrived` mapped to `checkpoint`; fixed-step movement needs numbers `velocity_x`, `velocity_y`, and `moved` mapped to an external event name. Starters do not fill these declarations automatically. Add an existing Rust behavior's script reference through **Manage existing behaviors** before editing its binding.
4. In **Build & Run**, check plan, build, and run headless. Details show Cargo entry, frozen source copies, tool identity, inventory; **Deliver project** downloads a source ZIP.

Restart the service after changing host backend configuration. Godot/GDScript and Bevy/Rust cannot mix in one binding document; migration of an existing backend declaration is separate work. [Behavior examples](SCENE_BEHAVIORS.md#bevy-rust-实现与事件) describe the Rust interface. Diagnostics reveal frozen TXT UUIDs through normal revision checks. Recipients need matching tools and dependencies; source delivery is not a finished game without developer tools.

Each fixed-step callback receives only its bound instance's position interface. Bindings for the same instance execute in declaration order; later callbacks see earlier successful commits. Position/event output commits only after callback success; error/panic discards that callback's pending changes, not arbitrary Rust side effects. See [fixed-step lifecycle](SCENE_BEHAVIORS.md#bevy-rust-固定步行为), [initial Rust evidence](test-results/bevy-rust-behaviors/README.md), and [fixed-step evidence](test-results/bevy-rust-fixed-step/README.md). Adapter/template changes require rebuilding; old ready-only source remains valid. The data-channel evidence below is not Rust-author acceptance.

<a id="既有数据通道"></a>
## Data channel

The data channel runs a neutral imageless Scene2D plan in a real trusted ECS process. [Persistent catalogs and explicit run selection](BACKEND_PROJECTS.md) recover output only after physical-directory, manifest, and current adapter checks. Recovery adds no execution capability and does not compile author Rust. Generated data, source/tool/adapter identity, and inventory remain inspectable offline.

<a id="数据通道支持范围"></a>
### Data-channel support

| Area | `org.viento.bevy` |
| --- | --- |
| Adapter/runtime | **0.3.0**, Linux only |
| Dependencies | Bevy **0.19.1**, Rust minimum **1.95** |
| Plans | Imageless Scene2D 1/2; project plan 1 without input map, whose every member is supported Scene2D 1/2; author v3 organization still compiles to plan 2 |
| Capabilities | `scene2d`, `input.arrows`, `state.movement`, `runtime.control-replay`, `runtime.control-replay.instances`, `project.scenes`, `project.control-replay`, `project.runtime-case`, `project.runtime-case-suite` |
| Execution | Build/data check and separate-process headless logic; window/capture/offscreen/embedded/GPU all false |
| Unsupported | Scene switching, project input maps, image/audio/video, animation, physics, author Rust/GDScript plan 3, BRP/reflection/RPC, hot reload, standalone release |

Bevy defaults are disabled; only `std` is enabled. The trusted program uses `App`, `MinimalPlugins`, components, queries, and movement systems, without window/render/asset/physical-keyboard plugins. Controlled input and fixed-time headless tests are not keyboard/visual acceptance. Upstream plugin descriptions are background only; Studio's actual dependency and adapter declarations govern its scope.

<a id="数据通道项目组装与交付"></a>
## Data-channel assemblies and delivery

Existing author JSON selects **1–32** supported imageless/no-behavior scenes and an entry, without an input map. Plan/build validate every member; the trusted tool scene-checks each, and any unsupported/failed member blocks build. Output is `assembly.json`, `scenes/<sceneId>/scene-data.json`, and entry `scene-data.json`. Only entry runs; the host wraps real entry events as project runtime **1** visits. Other members are delivered, not automatically executed.

Use **Build & Run → Check plan → Build project → Headless test** with the data backend configured. Unsupported image/behavior/animation/audio/physics/input-map content fails rather than being deleted or translated. Old imageless assemblies need no author migration; changed adapter fingerprints still require rebuilding frozen outputs.

**Edit control replay → Control replay** drives the frozen entry: schema 1 applies global directions to enabled instances; schema 2 targets individual instance UUIDs, releasing omitted instances each step. The runtime preserves instance/definition pairing and samples all actors. It writes no author data and executes no other scene. Durations, release, and sample limits follow [finite control](RUNTIME_CONTROL.md); no scene switching or physics is implied.

Details and `.viento-build.zip` retain files/provenance and work with author storage offline. Recipients need their own trusted `viento-bevy-runtime 0.3.0 bevy 0.19.1`; it is not included. Use `.viento.zip`/dependency packages for author migration. To migrate an entry's verification case/suite, select that document or the entry scene with **Include child content**, then review export; selecting only the assembly does not guarantee inclusion. Generated edits do not write back.

<a id="验收项目入口"></a>
### Verify the frozen entry

On `project.runtime-case`, **Edit runtime verification → Run verification** supports a built project plan 1 whose frozen entry is Scene2D plan 2. Paste a case, or explicitly replace its draft with final-step expectations from a completed full control sample. Match instance/step position/state, frozen entry, program, build ID, and snapshot before execution. Other members do not participate.

Cases can be refreshed, saved, saved as, and loaded. They bind to entry **scene UUID**, reusable by different assemblies with that entry, not project-specific. Drafts/bindings are isolated by backend/project/build/snapshot/entry; returning to single-scene mode retains its separate draft. If frozen-entry versus last-read author revision differs or is incomparable, saving requires explicit confirmation. Update uses loaded revision; save-as uses refreshed directory revision. A matching scene revision does not guarantee equal dependencies. Host revision checks reject concurrent changes. After unknown write outcome, wait and explicitly load/check the target/source before retrying creation; refresh alone does not prove a disconnected write ended. Execution completion and assertion success are separate; cancellation/failure/missing samples cannot pass.

`project.runtime-case-suite` runs an explicitly saved ordered group on the same frozen entry. Groups also bind to scene UUID. Save checks current author revision; run checks frozen project/build/snapshot/entry. Assertion mismatch continues; execution failure/timeout/cancellation stops remaining members. Each completed member has its own report. No other members, switches, physics, input map, Godot-project verification, or Rust-project verification are granted. See [ordered suites](RUNTIME_CASE_SUITES.md).

<a id="数据通道准备可信运行程序"></a>
## Prepare the trusted data runtime

`crates/viento-bevy-runtime/` is an application-maintained tool separate from the editor core. Data projects never run Cargo or compile Rust text. Build the tool once, then configure an absolute binary path:

```sh
# First dependency preparation; cache stays separate from project data.
CARGO_TARGET_DIR=/tmp/viento-bevy-prototype-target \
  CARGO_PROFILE_DEV_DEBUG=0 CARGO_INCREMENTAL=0 \
  cargo build --manifest-path crates/viento-bevy-runtime/Cargo.toml --locked -j2

# Offline rebuild after caching dependencies.
CARGO_TARGET_DIR=/tmp/viento-bevy-prototype-target \
  CARGO_PROFILE_DEV_DEBUG=0 CARGO_INCREMENTAL=0 \
  cargo build --manifest-path crates/viento-bevy-runtime/Cargo.toml --locked --offline -j2

export VIENTO_BEVY_BIN=/tmp/viento-bevy-prototype-target/debug/viento-bevy-runtime
"$VIENTO_BEVY_BIN" --version
```

Expected identity: `viento-bevy-runtime 0.3.0 bevy 0.19.1`. The adapter checks exact version and binary SHA-256; replacement requires rebuilding affected outputs. `/tmp` is disposable; keep a long-lived binary in a local tool directory outside author data. Desktop resource preparation includes adapter modules, **not the Bevy executable**.

<a id="数据通道使用同一场景"></a>
## Run the same scene

The [imageless two-instance example](../examples/bevy-headless/README.md) uses one OC definition. After 0.25 seconds of right input, the enabled instance moves `[200,220] → [240,220]`; the `controls:"none"` instance stays `[500,220]`. Both become idle after release. Godot and Bevy run the same frozen plan without translating engine code.

Copy the example into a temporary author project. Replace the absolute placeholders below; output must be a **new directory outside author/assets**.

```sh
npm run project:build -- --command plan \
  --root /absolute/temporary-project --scene documents/scenes/demo.json \
  --backend org.viento.bevy

npm run project:build -- --command build \
  --root /absolute/temporary-project --scene documents/scenes/demo.json \
  --backend org.viento.bevy --tool "$VIENTO_BEVY_BIN" \
  --output /absolute/new-build-directory

npm run project:build -- --command run --build /absolute/new-build-directory \
  --backend org.viento.bevy --tool "$VIENTO_BEVY_BIN"
```

For Godot use `--backend org.viento.godot4 --tool "$VIENTO_GODOT_BIN"` and a different new output. Default headless smoke ends finitely; `--interactive` retains a headless process without a live input interface until cancellation/timeout. Bevy rejects `--window`/`--capture`.

A plan without explicit/backend environment selection remains neutral/read-only; explicit backend adds capability checking. Run selects from frozen records, while tools come from current host configuration. Explicit backend/tool avoids mixed configuration. Legacy `--godot` is Godot-only, cannot combine with `--tool`, and cannot select Bevy.

Optional `--control-program` JSON provides global schema 1 (no-behavior plan 1/2) or per-instance schema 2 (frozen plan 2) steps. Old no-program smoke remains. Adapter/runtime 0.3.0 cannot mix with old 0.1.0/0.2.0 tools/builds; rebuild with the current lockfile and regenerate output. Historical reports keep their original conditions.

<a id="数据通道编辑器入口"></a>
## Editor configuration

Before starting the Linux editor service:

```sh
export VIENTO_EXECUTION_BACKEND=org.viento.bevy
export VIENTO_BEVY_BIN=/absolute/path/viento-bevy-runtime
```

Use **Build & Run → Build tasks → Check plan → Build scene → Headless test**. A service selects one backend; there is no browser engine dropdown. The descriptor disables unsupported windows. [Runtime objects](RUNTIME_OBJECTS.md) can query instance/definition, lifecycle positions/state, and frozen source without reflection/RPC. To switch, configure `org.viento.godot4` and `VIENTO_GODOT_BIN`, restart, recheck, rebuild.

Images produce `build_capability_missing`; incompatible GDScript is rejected by plan/capability/backend checks. Static design preview can display unsupported content and does not prove runtime support. HTTP accepts only existing scene/task/artifact identities and pure `controlProgram`, never tools, modules, executable/output paths. Unsaved drafts, stale approvals, changed descriptors, and mismatched artifact identity retain existing guards.

<a id="数据通道中间层与产物"></a>
## Data-channel middleware and artifacts

```mermaid
flowchart LR
  Author[Source and metadata] --> Snapshot[Frozen snapshot and neutral plan]
  Snapshot --> Executor[Generic build/session host]
  Executor --> Adapter[Bevy adapter]
  Adapter --> Data[scene-data.json]
  Data --> Runtime[Trusted ECS process]
  Runtime --> Events[ready/state/finished]
  Events --> Admission[Neutral identity/lifecycle admission]
  Admission --> UI[Session records and views]
```

`bevy-project.mjs` generates a scene plus source map; `bevy-project-assembly.mjs` organizes members/entry. `scene-check` validates each member. Run copies verified files into a separate session and executes the entry. No Cargo target, device handle, or Bevy Entity number enters author metadata. Frozen input, source map, bytes, real tool, and execution adapter digest remain required even when author storage is offline.

`engine/scene-runtime-events.mjs` validates plan/runtime 1/2, complete actor sets, instance/definition pairs, finite coordinates, idle/moving, ready/finished order, and frame/event budgets. Source navigation only uses frozen declarations; process output cannot name arbitrary author files. Bevy imports no Godot generator/reader. Host owns paths/inventory/tool/cancellation/timeouts/records; adapter owns layout/arguments/phases; trusted runtime owns ECS/movement. Tools run as the current user and are not a code sandbox.

<a id="数据通道验证与下一步"></a>
## Validation and next work

Reproduction is in [Testing](TESTING.md#bevy-第二后端). Validate real Rust/Bevy identity, adapter, same-plan dual-engine events, offline replay, missing-capability/wrong-version refusal, cancellation, and cleanup separately. See [initial results](test-results/bevy-backend/results.json), [trusted runtime](test-results/bevy-backend/runtime-proof.json), [browser](test-results/bevy-backend/browser/browser.json), and [packaged resources](test-results/bevy-backend/packaged-resources.json). The [Chinese snapshot](BEVY_BACKEND.zh-CN.md#数据通道验证与下一步) retains exact early test counts, preservation inventories, tool/cache sizes, and cleanup records; none are relabeled as current reruns.

Initial event parity used controlled integer coordinates/fixed time, not a guarantee of arbitrary physics bitwise equivalence. [Object inspection](test-results/runtime-object-inspection/results.json), [finite replay](RUNTIME_CONTROL.md), and Rust-author reports each prove their own scope. Images/windows, BRP/reflection, hot reload, continuous sampling, typed runtime resources, large-scale performance, Android execution, and standalone release still need independent contracts and real acceptance.
