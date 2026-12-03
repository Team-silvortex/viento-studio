# Control Studio with LeseLang

English is the maintained documentation language. The [retained Chinese reference](LESELANG_CONTROL.zh-CN.md) preserves the exact preceding guide.

**Lese control** reads saved World/object/field/scene data, fills animation parameters, and prepares a field-change or first-behavior proposal. Explicit host application uses the existing `property.set` or `behavior.create` publisher. Execution uses the native Rust LeseLang compiler/VM; this console does not call a model.

This controls Studio authoring. Game behaviors remain Godot GDScript or Bevy Rust. The two control slices shipped in source 0.3.2. Source 0.3.3 separates the runtime adapter and exposes operation effects/readiness; there is still no AI dialog, full automation, or Lese WASM execution. The local installed app remains 0.2.0. See [Status](STATUS.md).

<a id="当前覆盖与控制缺口"></a>
## Coverage and control gaps

There are **16 VM operations: 13 reads, one pure parameter edit, and two proposal operations**. Studio domain commands are not all mapped.

| Author task | Available | Still missing |
| --- | --- | --- |
| Understand saved projects | World summary/error presence; object search/paging/provenance; bounded field reads | Detailed diagnostics, complete source, relations/resources |
| Change fields | One reviewed `property.set` proposal with explicit host apply | Multi-object batches, arbitrary source/property-path writes |
| First scene behavior | Instance/script/animation catalogs, pure clip fill, one `behavior.create` proposal | Existing behavior editing, script round trip, track/member/action helpers |
| Create setting/projection/scenes | Existing object/field reads | `object.create`, projection create/update, scene create/update |
| Link resources/subsystems | Partial behavior/animation declarations | `relation.add`, `resource.bind`, audio/animation/physics/camera/HUD authoring |
| Assemble, validate, deliver | No mapped operations | Assembly, build plan/run, task state/cancel/result, export/delivery |
| Agent and cross-host execution | Typed catalog, proposals, single-dispatch application | AI/model configuration, persistent agent sessions, auto-apply policy, WASM/native-GUI hosts |

Use the [World command contract](../engine/world-command-contract.mjs) and [local service assembly](../scripts/lib/doc-api-service.mjs). Field proposals are not a generic file-writing escape hatch. Extend by complete author tasks with context, proposals, results, and diagnostics rather than creating an alias for every button. Preserve domain identities/contracts when replacing the host with ns-nova.

<a id="准备本机执行工具"></a>
## Prepare the local execution tool

Studio vendors the official JavaScript bridge; explicitly prepare the Rust worker locally. Reading the catalog checks existence/executability only: no worker launch, download, or arbitrary version probing. Actual execution validates worker v4 strictly.

Pinned upstream: [Team-silvortex/leselang](https://github.com/Team-silvortex/leselang/tree/1122a926b1aa80973dc526dc17180d39ff1fa577), exact revision `1122a926b1aa80973dc526dc17180d39ff1fa577`. Prepare a clean checkout; initial source/toolchain/dependency acquisition is separate and explicit. From the Studio repository:

```sh
cargo +stable fetch --locked --manifest-path /absolute/path/to/leselang/hosts/registered/Cargo.toml
npm run leselang:prepare -- --source /absolute/path/to/leselang
```

The preparer validates the checkout root, exact SHA, tracked bytes, and untracked files. It builds `leselang-agent-worker` in a temporary directory with `cargo +stable build --locked --offline --profile lean`, rechecks source, then installs worker plus `receipt.json`. Failures clean temporary output. The receipt records source tree/content SHA-256, binary SHA-256, Rust version/digest, Cargo version, arguments, and platform. Reuse requires a matching receipt; mismatched installations are not overwritten.

Upstream `rust-toolchain.toml` pins **Rust 1.98.0**; local verification used **1.95.0** through the explicitly installed `+stable` override. This is not a minimum-version declaration or automatic toolchain installation. Check installed stable and cached dependencies if compilation fails.

| Platform | Application cache root |
| --- | --- |
| Linux | Absolute `XDG_CACHE_HOME/io.viento.studio`; otherwise `~/.cache/io.viento.studio` |
| macOS | `~/Library/Caches/io.viento.studio` |
| Windows | `%LOCALAPPDATA%\io.viento.studio`; otherwise user `AppData\Local\io.viento.studio` |

The worker is under `toolchains/leselang/<source-SHA>/leselang-agent-worker` (`.exe` on Windows), outside author projects. A custom final installation directory can be used:

```sh
npm run leselang:prepare -- --source /absolute/path/to/leselang --output /absolute/path/to/worker-install
```

`--output` directly contains worker/receipt; internal `cacheRoot` means the application cache root instead. Select a custom executable through trusted startup **`VIENTO_LESELANG_WORKER`**, an absolute path. Programs, HTTP, and model output cannot choose it. Preparation does not alter environment, project, or preferences.

<a id="在编辑器中使用"></a>
## Use the console

1. Open a project in the local Node editing host. Save/cancel source drafts and wait for other project operations.
2. Open **Lese control** beside World & Objects. Read the catalog and saved World revision. If the worker is unavailable, prepare it and **Reload operation catalog**.
3. Load the summary or object-list example and **Run and review**. Arguments are optional JSON with at most eight string values.
4. For a field proposal, supply real object ID, `/properties/field-N`, and replacement text. Run prepares only; inspect target/source/before/after/revisions, then **Apply proposal**.
5. For first behavior, query scene/instance/script/animation catalogs, provide complete behavior JSON, inspect the new identity/full source/two logical changes, then explicitly apply.
6. Input, source, or editor-state changes revoke the UI's old proposal. Closing retains console source/arguments only in the current page; reopening rereads the catalog. There is no automatic project-file save or cross-restart draft guarantee.

Reads/runs can stop. Once ordinary World publishing starts, the UI awaits the result and blocks repeated apply. Read-only editing policy permits queries only. Android, static browsing, and remote hosts do not gain local process execution.

<a id="十六个宿主操作"></a>
## The 16 host operations

Execution profile is `lese.operations`. SDK operation definitions contain `name`, named `parameters`, `result`, and `capability`, without handlers or grants.

| Operation | Named parameters | Result |
| --- | --- | --- |
| `studio.world.summary` | None | `string`: bounded World JSON |
| `studio.world.valid` | None | `boolean`: no saved error-level diagnostics |
| `studio.objects.page` | `search: string`, `type_ref: string`, `offset: integer` | `string_list`: object IDs; empty filters mean all |
| `studio.object.summary` | `object_id: string` | `string`: bounded object/provenance JSON |
| `studio.properties.page` | `object_id: string`, `offset: integer` | `string_list`: property paths |
| `studio.property.read` | `object_id: string`, `property_path: string` | `optional_string`; `null` if missing/unsupported |
| `studio.property.propose_set` | `object_id: string`, `property_path: string`, `value: string` | `string`: proposal ID |
| `studio.animation.clips.page` | `scene_object_id: string`, `offset: integer` | `string_list`: clip UUIDs in declaration order |
| `studio.animation.clip.summary` | `scene_object_id: string`, `clip_id: string` | `string`: name/range/loop/provenance JSON |
| `studio.behavior.creation.summary` | `scene_object_id: string` | `string`: first-create context JSON |
| `studio.behavior.creation.instances.page` | `scene_object_id: string`, `offset: integer` | `string_list`: bindable instance UUIDs |
| `studio.behavior.creation.instance.summary` | `scene_object_id: string`, `instance_id: string` | `string`: instance/definition IDs and name JSON |
| `studio.behavior.creation.sources.page` | `scene_object_id: string`, `offset: integer` | `string_list`: registered script IDs |
| `studio.behavior.creation.source.summary` | `scene_object_id: string`, `source_object_id: string` | `string`: source/name/optional parameter-contract JSON, no TXT content |
| `studio.behavior.creation.animation.fill` | `scene_object_id: string`, `parameters: string`, `parameter: string`, `clip_id: string` | `string`: complete parameter JSON, one existing String replaced |
| `studio.behavior.propose_create` | `scene_object_id: string`, `document_type: string`, `source_path: string`, `content: string` | `string`: first-create proposal ID |

All reads/pure fills require `studio.world.read`. Field proposals require `studio.property.propose`; first behavior requires `studio.behavior.propose`. Proposal grants require explicit request opt-in and host policy. Signatures, types, and grants are checked for the whole program, including cold branches, before any callback. Programs cannot grant themselves permission.

Every operation observes one frozen saved World. Reads after proposing still see its original values until explicit apply and a new capture. Catalogs reuse existing read-only domain services, verify World/scene provenance, and cache per scene. Existing World rules reject unknown objects, read-only fields, mismatched types, or values that cannot be saved faithfully.

| Budget | Limit |
| --- | --- |
| Program | 16 KiB UTF-8, entry `main` |
| Arguments | At most 8 named strings; 4096 bytes each, 16 KiB total |
| Worker | Initial 10000 Fuel; default native exchange timeout 15 seconds |
| Operation string | 4096 UTF-8 bytes |
| List | 64 entries, 4096 bytes total |

NUL, invalid Unicode, extra fields, and reserved argument names are rejected. Fuel meters VM work, not a native-callback sandbox. Saved-state reads and final World rechecks are outside worker exchange timeout. Page offsets are unsigned 64-bit integers: SDK `bigint`, decimal strings on wire/reports, avoiding Number rounding. Exceeding scalar limits fails; values are never truncated before modification.

Crystal Courtyard's menu/pause/restart composition adds ordinary author data, not new Studio commands, so it retains these signatures. Existing projected scalars such as paused-menu title use `property.read`/`propose_set`. [Real VM evidence](test-results/topdown-game-flow/README.md) covers new script lookup, grant rejection, zero-write preview, and single application through the original field publisher while preserving the other 13 binding slices. Lese edits author data; it does not issue in-game pause/restart input or run unmapped build tasks.

<a id="动画目录与首次行为创建"></a>
## Animation catalogs and first behavior creation

`behavior.creation.*` and `propose_create` apply only before a scene has a behavior relation. They do not recreate or overwrite existing bindings. The creation summary includes World ID/base revision, document root/types, scene object/source revisions, and instance/script counts. Page IDs and inspect each summary. Repeated definitions retain distinct instance IDs; script summaries omit TXT and infer no arbitrary GDScript/Rust interface.

Animation catalogs enumerate only explicitly linked saved declarations and return `clipId`, name, start/end seconds, loop, scene/animation IDs, paths, and revisions. Duplicate names remain distinct IDs. Valid schema 1/2 or empty named lists create no default clip. Invalid declarations fail. Catalog reads validate declarations without requiring images or running animation/build.

```lese
fn main(scene_object_id: string, parameters: string, parameter: string, clip_id: string) =
  studio.behavior.creation.animation.fill(scene_object_id: scene_object_id, parameters: parameters, parameter: parameter, clip_id: clip_id)
```

Pure fill returns complete JSON, without a proposal/write. The target must be an existing String and the clip must be in that saved catalog. Other source, BOM/CRLF, escapes, and numeric spelling stay unchanged; same-value fill returns original text. Both input/output have the 4096-byte bound. It creates no relation, playback permission, or deletion protection. See [First-create helper](SCENE_BEHAVIORS.md#select-animation-clips-during-first-creation).

`propose_create` accepts complete existing `viento-scene-behaviors` schema 1. Callers explicitly provide binding IDs, instance/script IDs, backend/language, parameters, and events. The trusted host assigns the new document UUID and attaches actor/World/scene revisions. Type/path/conflict/dependency rules come from ordinary `behavior.create`. Lese content allows 4096 bytes; GUI behavior documents retain their separate 32 KiB limit.

The public reviewed proposal includes full source, new/scenario identities, type/path/revisions, and `changes`: `behavior.create` plus scene `relation.add`. Those are **two logical changes across three actual files**: new source, new registration, original scene registration. Explicit apply preserves scene source, TXT, animation, and unrelated registration content. Workspace, worker 4, author/runtime formats, and the boot-only 24-module/46-capability assembly stay unchanged. See [Original slice](test-results/scene-behavior-create-animation/README.md) and [0.3.2 release checks](test-results/release-0.3.2/README.md), at their recorded versions.

<a id="运行提案与应用的边界"></a>
## Run, proposal, and apply boundaries

```text
Source + string arguments + saved World revision
  → Official SDK catalog and current grants
  → Rust compiler/VM: poll → authorize → dispatch → accept
  → Reads/pure fill or one existing domain preview
  → Clean worker exit + SDK single validation + saved-state recheck
  → Published proposal ID → explicit host apply → existing locks/rechecks/save
```

One program may prepare **one proposal total** across both types. A second proposal, later source failure, abnormal exit, invalid receipt/trailing output, cancellation, revoked permission, or revision change prevents publication. There is no program-callable `apply` operation.

A service retains at most **16 pending proposals**, each expiring **five minutes after publication**. IDs belong to that service instance and die on service restart. Revoking UI review need not immediately delete its service record; expiry reclaims it. Run and apply share one active slot.

Apply accepts only the ID, not replacement content/commands/paths. It rechecks expiry, policy, World ID/revision and consumes the ID before dispatch. Success, `unchanged`, disconnection, or exception never redispatches that ID.

After dispatch, unconfirmed cancellation/connection/receipt returns **`leselang_apply_unknown` / `outcome: unknown`**: source may already have changed. Reread and verify before further action. Cancellation does not roll back a completed ordinary World write.

<a id="命令行"></a>
## CLI

```sh
npm run leselang -- --root /absolute/path/to/project --catalog
```

Catalog reads do not execute the worker. Save a program outside the project or in an explicitly managed location:

```lese
fn main() = studio.world.summary()
```

```sh
npm run leselang -- --root /absolute/path/to/project --source /absolute/path/to/summary.lese
```

Use real IDs/paths from `world object.list` and `object.inspect`. A field example:

```lese
fn main(object_id: string, property_path: string, value: string) =
  studio.property.propose_set(object_id: object_id, property_path: property_path, value: value)
```

```sh
npm run leselang -- --root /absolute/path/to/project --source /absolute/path/to/property.lese --arg object_id=OBJECT_ID --arg property_path=/properties/field-1 --arg value=125 --allow-proposals
```

First behavior uses `studio.behavior.propose_create` with explicit scene, catalog type, unused JSON path, complete content, and `--allow-proposals`.

CLI reads or proposes only. Exiting closes its service, so another process cannot apply that proposal ID. Verified output also includes a normal World `applyRequest` for human review. Save that reviewed object separately and explicitly run `npm run world -- --root /absolute/path/to/project --request /absolute/path/to/apply.json`; this uses the ordinary World command revision contract, not cross-process proposal-ID reuse.

<a id="宿主模块与依赖"></a>
## Host interfaces and dependencies

Local routes are `GET /api/leselang`, `POST /api/leselang/run`, and `POST /api/leselang/apply`, using existing session/authentication/request checks. Run includes source, string arguments, `expectedWorldId`, `expectedRevision`, and optional `allowProposals`. HTTP never exposes full worker paths or accepts an executable.

Catalog retains SDK `operations`, `world`, `canPropose`, and budgets, and adds:

| Metadata | Meaning |
| --- | --- |
| `runtime` | Required `id`, `profile: lese.operations`, `available`; optional carrier `protocolVersion`/`reason`; default `native-worker`, no local paths |
| `control.operations` | `name`, `effect: read/pure/propose`, availability/reasons; only proposal operations name their existing World command |
| `control.proposals` | Explicit opt-in, one per program, `programApply: false` |
| `control.apply` | ID-only explicit single dispatch; unknown outcome requires refresh/verification |

Carrier `runtime.protocolVersion` is optional; native uses 4. The compatibility top-level field copies it or is `null`. Worker4 is not a universal domain protocol. The separate [control manifest](../engine/leselang-control-manifest.mjs) uses schema 1, incremental coverage, saved-world snapshots, without adding fields to strict SDK operation signatures.

Unavailable reasons may combine `runtime_unavailable`, `behavior_creation_unavailable`, `animation_directory_unavailable`, and `proposal_policy_denied`. Catalog availability describes host readiness at read time, not program grants. Dispatch still checks opt-in, permissions, revisions, and domain rules. Catalogs grant no model process/filesystem access.

Boot-only `org.viento.leselang-control` supplies `workbench.leselang` and depends on document/World modules. Module enabled, host support, worker availability, and write policy are separate; there is no new dynamic-plugin/hot-unload mechanism.

`engine/leselang-control.mjs` owns portable data contracts; the manifest owns effects/readiness; `scripts/lib/leselang-service.mjs` owns snapshots/grants/domain callbacks/proposals. The UI owns program drafts and explicit review gestures. Trusted host injection supplies runtime `describe()` and `createHost(options)`. [Native adapter](../scripts/lib/leselang-runtime.mjs) owns discovery, worker 4/absolute-path validation, and official Node operation-host creation. Requests/models cannot inject it. Service use of `node:crypto`/`node:util` means extraction alone does not make it a browser service.

The execution-boundary change included in 0.3.3 passed [130 targeted tests](test-results/leselang-execution-adaptation/README.md), including real VM/CLI, late disposal, grants, and apply; that report is not an installer/platform claim.

<a id="wasm-接入的实际边界"></a>
### WASM compatibility boundary

Upstream 0.2.4 revision `6de947fbf8558206babe231a6a9858ecbd407575` has a WASM path; see its [SDK guide](https://github.com/Team-silvortex/leselang/blob/6de947fbf8558206babe231a6a9858ecbd407575/docs/javascript-sdk.md), [transport](https://github.com/Team-silvortex/leselang/blob/6de947fbf8558206babe231a6a9858ecbd407575/packages/javascript/src/wasm/index.ts), and [Rust entry](https://github.com/Team-silvortex/leselang/blob/6de947fbf8558206babe231a6a9858ecbd407575/hosts/wasm/src/lib.rs). These are pinned-reference facts, not a claim about later upstream releases.

| Boundary | Studio pin | Referenced upstream WASM |
| --- | --- | --- |
| Profile/start | `lese.operations`, worker 4 | `javascript.registered`, registered3 / start schema 3 |
| Host entry | `createNodeOperationHost`, typed operation registry | `createWasmTransport(module, { semantics })`, registered task semantics |
| Browser | VM not currently executed there | JSPI: `WebAssembly.Suspending` / `WebAssembly.promising` |

WASM support therefore is not a drop-in replacement for the pinned SDK/contract. No new upstream artifacts are imported. A new trusted carrier must adapt operation semantics, async callbacks, budgets/cancel, and result validation, then compare the same author tasks with native execution. JSPI, module loading, and mobile WebViews need separate acceptance and unavailable states.

`scripts/vendor/leselang/` contains the pinned official TypeScript SDK compiled with locked **TypeScript 5.9.3**, preserving **27 generated runtime JS modules** without new npm runtime dependencies. Do not hand-edit vendor output. Its MIT license and input/output hashes/commands are in `LICENSE`/`provenance.json`. Pinned project version 0.2.3 and crate/SDK manifest0.1.0 are distinct. Linux native verification does not cover Windows/macOS installation, Android, native-GUI migration, or complete agents.

<a id="ai-助手的渐进接入"></a>
## Incremental assistant integration

The existing-behavior [script continuation](SCENE_BEHAVIORS.md#create-a-script-and-return-to-an-existing-behavior-draft) retains unsaved source/form state while using ordinary script saving and explicit return. This is an in-memory GUI coordination change, not a new domain operation or DOM-facing Lese command. The same 16 typed signatures, grants, saved-state revisions, and authoritative field/property publishers remain unchanged. Existing-behavior editing and script creation are still explicit control gaps in the coverage table; the new GUI route does not claim to map them. Ordinary workflow validation is recorded in [its dedicated evidence](test-results/scene-existing-script-return/README.md).


The eventual assistant should complete inspectable author tasks through these domain services. The console has no model or chat yet. Add context/diagnostics first, then a small reviewed task, task state/cancel/results, and finally an explicit trusted session policy for automation. Models cannot grant themselves permission or replay unknown writes. Dialog, provider, VM carrier, and domain services stay separate. Future ns-nova replaces host implementation while retaining task semantics, IDs, revisions, grants, and results; HTTP routes and JS object layouts are not permanent contracts. WASM does not require every feature to be mapped first.

<a id="主线能力的同步验收"></a>
## Mainline and Lese acceptance

Mainline development must evaluate Lese control in the same delivery. List the affected domain capability, GUI/CLI port, and operation or explicit gap before implementation. Existing supported semantics can reuse operations; record why no signature change is necessary.

| Deliverable | Acceptance |
| --- | --- |
| Capability/operation | Typed inputs/results, budgets, readiness, or an explicit incomplete control mapping |
| Shared domain rules | GUI/CLI/Lese use the same service/command, stable IDs/provenance; no DOM/layout dependency |
| Permissions/effects | Separate reads, proposals, author writes, build/export tasks; preserve preview, explicit apply, revisions, locks, recovery |
| Lifecycle/diagnostics | Results, source changes, grant rejection, cancellation, expiry, unknown outcomes; tasks include status/results; no automatic redispatch |
| Real validation | Same author task through ordinary workflow and real Rust VM, checking semantic agreement and side-effect-specific rejection/conflict/cancel/preservation |
| Documentation/atlas | Current catalog, examples, capability/platform limits, evidence, and explicit remaining gaps |

Only implemented field/first-behavior publishers may currently dispatch writes. New mixed/multistep writes need their own tested contract. Engine features map here through Studio author/configure/bind/build/observe operations; in-game scripts remain engine interfaces. Purely visual changes may retain existing operations with regression evidence. See [Roadmap](ROADMAP.md) and [AGENTS.md](../AGENTS.md).

## Legacy inbound links

These compatibility anchors retain existing links; the maintained operations are described above.

<a id="用-leselang-控制-studio"></a>

## Additional historical references

These retained references describe their original execution conditions; they do not extend current support.

- [Reference 1](ROADMAP.md#主线与-lese-同步推进)
- [Reference 2](SCENE_BEHAVIORS.md#首次创建时选择动画片段)
