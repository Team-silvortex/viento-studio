# Control Studio with LeseLang

English is the maintained documentation language. The [Chinese reference](LESELANG_CONTROL.zh-CN.md) retains earlier examples and links to the current worker setup.

To inspect a project locally, [prepare the 0.5.3 worker](#prepare-the-local-execution-tool) and open **Lese control**. A fresh console starts with **Read project summary**. Check that the source reads `fn main() = studio.world.summary()`, then select **Run and review**. Compare the World ID and revision in the report with the saved World above the program. This [desktop example](test-results/release-0.4.7/native-lese.png) reads saved data without calling a model or writing a file.

The console can also inspect objects, fields and scenes, fill animation and menu parameters, and propose a field change, a first behavior or a first physics body. Applying a reviewed proposal invokes `property.set`, `behavior.create` or `physics2d.create`. The native Rust compiler and VM run Lese programs. Godot GDScript and Bevy Rust handle game behavior. The [AI assistant](LESE_HARNESS.md#chat-with-the-built-in-assistant) has its own controls for discussion and suggestions. See [Status](STATUS.md#versions-and-delivery) to check which desktop version was installed.

<a id="当前覆盖与控制缺口"></a>
## Coverage and control gaps

The [field suggestion guide](LESE_HARNESS.md#try-a-suggestion) covers manual replay, permission choices, model adapters and recovery after a lost response. The [opt-in Node driver](LESE_HARNESS.md#openai-responses-in-a-node-host) uses the same workflow.

Studio 0.3.2 introduced the first authoring controls. Version 0.3.3 separated the runtime adapter and exposed operation effects and readiness. Version 0.3.6 added independent progress reads.

The [shared read host](../scripts/lib/studio-world-read-services.mjs) provides the CLI and console with the same typed bindings. Five scene inspection services cover behavior creation and references, animation directories and creation, and physics creation. Studio 0.4.8 adds [field inspection](#read-a-saved-scene-field), [preview of instance edits](#preview-one-instance-edit) and [shared default usage](#find-uses-of-a-shared-default) through World queries in the separate `object-actions` scope. Additional panel services stay inside the [editor host](ARCHITECTURE.md#editor-inspection-and-http-dispatch). Registering a panel never adds a worker operation, a source-text grant or a write. Check the [host measurements](test-results/host-inspection-boundaries/README.md) when changing these bindings.

[Snapshot ownership](ARCHITECTURE.md#snapshot-and-capture-ownership) also applies to Lese. Saved reads can use the fenced reader directly. The World command host loads declaration validators for audio, animation and physics creation, including when the process starts with a preview. Reopening a retained build has its own initialization. This changes no operation, grant, argument, confirmation or runtime protocol. See the [cold checks and native regression](test-results/snapshot-boundaries/README.md#behavioral-checks).

The [editor control context](ARCHITECTURE.md#editor-modes-activity-and-source-identity) rejects an old proposal after an intervening edit and undo, loss of a grant or replacement of the source. Repaint alone keeps it valid. The [ordered browser check](test-results/scene-service-boundaries/README.md#delayed-preview-while-opening-lese) lets a passive preview finish while the catalog is loading. The first catalog response can enable Run. Replacing an active draft invalidates its earlier review, including a same-text replacement. Recheck the current draft and the saved source independently. The page refactor changes local admission only. It introduces no operation, argument, authority, protocol or game behavior. The [control and editor checks](test-results/editor-host-boundaries/README.md) cover the real Rust worker and the browser entry point.

The [projection and recipe choice checks](test-results/workload-choices/README.md) cover new editor forms. These choices belong to an unsaved draft. The host still requires complete requests, and Lese can read saved requirements through `studio.project.capabilities.summary()`. This change adds no VM operation, grant or implicit author write.

The default World catalog in **0.4.8** has **32 operations** with 23 reads, six pure parameter edits and three proposal operations. The separate [menu-edit scope](#menu-edit-scope) grew from four operations in 0.4.2 to nine in 0.4.3. Source 0.4.3 adds one [checkpoint plan read](#plan-a-saved-checkpoint) and a separate [retry and restart scope](#edit-retry-and-restart-values) with one read and three pure edits. The [film scope](#film-episode-scope) now includes fifteen reads and seventeen pure previews. The [film motion scope](#film-motion-scope) offers sixteen reads and six pure previews, including eight shared reads, two [render queries](#inspect-a-render-plan-or-job) and three [review and delivery reads](#inspect-reviews-and-delivery). All existing World signatures and grants remain available.

| Author task | Available | Still missing |
| --- | --- | --- |
| Understand saved projects | World summary/error presence; registered capability requirements; object search/paging/provenance; bounded field reads | Detailed diagnostics, complete source, relations/resources |
| Change fields | One reviewed `property.set` proposal with explicit host apply | Multi-object batches, arbitrary source/property-path writes |
| First scene behavior | Instance/script/animation and menu-member catalogs, pure clip/menu/scalar edits, one `behavior.create` proposal | Existing behavior editing, script round trip, track/action helpers |
| First scene physics | Saved creation status, motion counts, named targets and one complete `physics2d.create` proposal | Existing-body editing and structured advanced-motion helpers; input/output may reach VM bounds before 128 bodies |
| Inspect settings, projections and scenes | Object and field reads, [saved scene instances and field origins](#read-a-saved-scene-field) | `object.create`, projection create/update, scene create/update and recipe draft handoff |
| [First scene animation](#create-animation-tracks) | Saved types, targets and track inventory. One reviewed proposal for up to 32 tracks. | Existing animation edits, intermediate keys and controllers |
| Link resources/subsystems | Partial behavior/animation declarations | `relation.add`, `resource.bind`, audio/camera/HUD authoring and existing physics edits |
| Edit a source folder | [Inspect files and searches](#inspect-a-source-folder) or [inspect language results and propose formatting](#inspect-a-language-result) | VM save, recovery, execution or access to unsaved drafts |
| Repair an existing Godot project | [File info, paged text and line proposals](#suggest-a-godot-source-change) plus [saved matches and selected replacements](#search-a-godot-project-and-propose-replacements) | VM save, recovery and run control |
| Observe host tasks | Current task, retention, logs, individual diagnostics, plan comparisons, [counts by file](#read-changes-by-file) and [indices by file](#filter-diagnostic-indices-by-source-file) | Task start/cancel, raw event bodies, complete runtime/build results |
| Observe player progress | Three separately granted reads of a committed slot, one [recovery review](#read-an-interrupted-save-decision) and two [transfer plans](#review-a-progress-transfer), including saves from [hosted Godot runs](GAME_PROGRESS.md#run-a-godot-project-with-progress) | Lese save, recovery application, run control and GUI commands |
| Assemble, validate, deliver | Saved identity, source location, [applicable actions](OBJECT_ACTIONS.md#read-through-lese), [new input maps](#create-a-keyboard-input-map), [one new action](#add-an-action-to-a-saved-layout), [key additions and removals](#add-or-remove-a-key-on-an-existing-action), [reviewed key replacement](#rebind-a-saved-input-key) and [assembly map selection](#select-or-unlink-an-assembly-input-map) | Action removal, renaming and reordering, general assembly editing, build plan/run, export/delivery |
| Fill a template | [Draft up to eight fields](#template-field-drafts), optionally transform local values with a reusable Lese program, then review one batch | Media binding, structural edits, multi-file edits and VM save |
| Agent and cross-host execution | [Text discussion and one selected property](LESE_HARNESS.md), explicit single-exchange quotes, local replay, a [host model catalog](LESE_HARNESS.md#choose-a-model), isolated Lese verification and human handoff | Installed provider settings, persistent agent sessions, autonomous publication, WASM or native GUI drivers |

Use the [World command contract](../engine/world-command-contract.mjs) and [local service assembly](../scripts/lib/doc-api-service.mjs). Field proposals are not a generic file-writing escape hatch. Extend by complete author tasks with context, proposals, results, and diagnostics rather than creating an alias for every button. Preserve domain identities/contracts when replacing the host with ns-nova.

## Complete first-game workflow: control scope

The [full from-blank tutorial](FIRST_2D_GAME.md) and [acceptance record](test-results/full-blank-topdown/README.md) now join the ordinary GUI workflow into a complete short collection game. Its **89 real Rust VM runs** read saved identities/directories and compare exact complete pure parameter fragments against the same GUI author context. They produce **no proposal or author write**. Ordinary GUI review/Save publishes the 32 documents; native Godot execution is a separate observation of their saved result.

The original authoring check used **32 saved-World operations and three separately granted task reads**. Studio 0.4.8 offers [twelve task reads](#host-task-read-scope), including [comparison of saved scene inputs](#compare-saved-scene-inputs). The 0.5.3 SDK and registered host retain worker protocol 4, existing grants and all three reviewed publishers.

The tutorial still relies on the editor to create projections, scenes, media, audio, animations, cameras and HUDs, publish input maps and assemblies, edit existing bodies, start or cancel builds and export. It did not test independent game creation by an assistant, Lese execution in browser WebAssembly or a new native Studio host. The saved-World registry is full. Further controls need their own scope and permission checks.

The independent progress foundation below now covers typed scalar reads, identity/version compatibility, diagnostics and cancellation. The local review/apply CLI and the explicitly enabled [Godot run host](GAME_PROGRESS.md#run-a-godot-project-with-progress) can publish through the same store. Lese can inspect a committed slot under its own grant. It cannot initiate a runtime save, replay an uncertain write or recover a slot.

## Saved-source locations

`studio.object.source_location(object_id: object_id, property_path: "/actors/0/speed")` reads the same `object.locate` domain query used by HTTP and CLI. It requires `studio.world.read`, creates no proposal and writes no source. The program uses the ordinary saved-World request envelope and the existing native VM profile. Entry, callback and final checks bind the same World/object/source revisions; a same-size external edit with restored timestamps still invalidates an old context.

The result is a complete JSON String containing `worldId`, `revision`, `objectId`, `objectRevision`, `sourcePath`, `sourceRevision`, the requested `propertyPath`, and `location`. A location has `start`, `end`, `encoding: "utf-16"`, resolved `propertyPath` and `exact`; `null` means no token/container exists. Missing children may return an ancestor container with `exact: false`, not a fabricated match. Preserve the original source bytes when using these offsets; textarea CRLF normalization belongs to the editor adapter.

This path supports saved JSON up to 128 KiB UTF-8 and Pointers up to 1,024 UTF-16 units. Non-JSON, missing/ambiguous/oversized source, an unavailable core and oversized complete result scalars fail explicitly. Nothing is truncated to fit 4 KiB. Pointer validation scans linearly; VM Fuel does not protect a host callback from a pathological regular expression. Generic text/YAML source inspection and complete source delivery remain outside this operation. See [World usage](WORLD_PROJECTION.md#saved-json-source-locations) and [evidence](test-results/native-json-source-query/README.md).

## Project capability requirements

Three reads share `project.capabilities` through the saved-World port: `studio.project.capabilities.summary()`, `studio.project.capabilities.page(offset: 0)` and `studio.project.capability.summary(capability: "document.edit")`. They expose declaration requirements and registered providers only, explicitly reporting `hostAvailabilityVerified:false`. The directory is the sorted union of registered/requested IDs with at most 16 per page, so missing requested providers remain discoverable. Complete JSON scalars retain the 4 KiB limit; no proposal or author write is produced. Entry/callback/final revision checks and read grants remain. See [project requirements](PROJECT_CAPABILITIES.md#lese-control) for results and examples.

## Host-task read scope

[Task ownership](ARCHITECTURE.md#build-command-and-task-read-ownership) is checked on every read. The Lese adapter sees only read methods. The request and document split retained the existing task operations, grant checks and cancellation behavior. See the [host and VM checks](test-results/build-service/README.md).

For an interactive Godot project window, `studio.task.summary` and `studio.task.logs` follow the editor's 32,768-unit UTF-16 task tail. When a read reports a gap, resume at the returned offset. A run phase's [separate process window](BACKEND_MIDDLEWARE.md#interactive-project-output) counts UTF-8 bytes. Its counters cannot serve as task offsets. The [editor and native worker check](test-results/project-window-output/README.md) uses the existing read grant and the same job ID throughout.

The [task adapter](../scripts/lib/project-task-reader.mjs) maps these operations to the same bounded output, diagnostic and scene comparison readers used by the editor. It has no command, run, cancel, project selection or assembly save port. [Task inspection](../scripts/lib/leselang-task-service.mjs) shares the VM session limit with other scopes. Cancelling the inspection leaves the underlying build alone. The [workflow checks](test-results/project-architecture/README.md) cover the browser and Rust worker together.

Source 0.3.5 introduced three independent task reads. Source 0.3.7 added individual diagnostics, consecutive plan comparison and filtered diagnostic indices, bringing this scope to six reads. Source 0.3.8 added two file queries, bringing the total to eight. Source 0.4.3 adds [extended playtest](#inspect-an-extended-playtest), [standalone delivery](#inspect-a-standalone-export) and [playtest save](#inspect-a-playtest-save) queries. All eight earlier signatures are unchanged. Source 0.4.7 adds [scene input comparison](#compare-saved-scene-inputs), bringing the host-task total to twelve. The 32 saved-World operations keep their own registry. It does not combine their grants or create a new Lese runtime profile. `GET /api/leselang?scope=host-task` describes runtime readiness, host read policy and the current task identity, or `null`. It never inspects saved World data. The local service injects the already-owned build service; it does not create another task manager.

| Typed task operation | Result | Boundaries |
| --- | --- | --- |
| `studio.task.current()` | Optional JSON String describing the current task | `null` if no task; exact admitted identity is rechecked |
| `studio.task.summary(job_id)` | JSON String with identity, status, phase and retention counters | No complete build plan, source, runtime observation or diagnostics body |
| `studio.task.logs(job_id, offset)` | JSON String containing one validated output receipt | At most 256 UTF-16 log units; events disabled; complete JSON within 4 KiB |
| `studio.task.diagnostic(job_id, index)` | JSON String describing one diagnostic and the original target | Current completed plan or build, zero-based index 0–255 within the diagnostic count, complete JSON within 4 KiB |
| `studio.task.diagnostic_changes(job_id, previous_job_id)` | JSON String with both job IDs, backend, target ID and kind, counts and grouped indices | Two consecutive complete plan reports for the same saved target. At most 256 rows per report and 4 KiB per result |
| `studio.task.scene_changes(job_id, previous_job_id, offset)` | JSON String with assembly changes and a page of scene rows | Two consecutive successful plans for one assembly. Up to 16 rows within 4 KiB, without paths or source text. |
| `studio.task.diagnostic_sources(job_id, previous_job_id, offset)` | JSON String with counts grouped by source path and a continuation offset | Consecutive plans only. Up to 16 complete rows per page within the 4 KiB limit. |
| `studio.task.diagnostic_indices(job_id, previous_job_id, change, severity)` | JSON String with identity, filters and ordered current indices | Completed plan or build, up to 256 indices and 4 KiB per result. Change groups require comparable plans. |
| `studio.task.source_diagnostic_indices(job_id, previous_job_id, change, severity, source_path)` | The same receipt plus `sourcePath` | One exact relative path from a diagnostic. The same task, comparison and size limits apply. |
| `studio.task.standalone(job_id)` | JSON String with the source, phase, outcome and verified player receipt | Current standalone task only. No absolute paths, download capability, tool selection, start, cancellation or save request. |
| `studio.task.progress(job_id)` | JSON String with the reviewed slot identity and receipt counts | Current hosted save run only. No field values, paths, review handles or launch controls. |
| `studio.task.playtest(job_id)` | JSON String with a live or terminal playtest summary | Current extended run only, at most 4 KiB. No script text, paths, event payloads, state values or executable handles. |

Submit this request to `/api/leselang/run`.

```json
{
  "scope": "host-task",
  "expectedJobId": "00000000-0000-4000-8000-000000000001",
  "source": "fn main(job_id: string) = studio.task.logs(job_id: job_id, offset: 0)",
  "arguments": { "job_id": "00000000-0000-4000-8000-000000000001" }
}
```

Use a real current job UUID from the task catalog. `expectedJobId: null` allows an empty current-task query, not a wildcard job. This scope rejects saved-World fields and `allowProposals`. Only `studio.task.read` is granted, subject to the trusted host policy; World and proposal operations are absent. Entry/final checks bind job UUID, backend, kind and admission-time top-level build/snapshot IDs. Missing IDs stay `null`; completion never infers identity from a newly produced plan. Live status, phase and output counters may advance without a false identity conflict. Replaced/closed tasks and revoked grants reject results. Canceling the Lese read retires that read, without canceling the execution job. Author data may be offline because this path does not capture World.

A verified response has `scope: "host-task"`, task identity, the VM report and an empty `proposals` list. The native compiler/VM and its existing carrier profile remain unchanged. The standalone CLI owns no GUI task service and does not claim cross-process access. The graphical Lese source dialog remains a saved-World editor in this slice; task mode is available through the typed service/HTTP contract. Starting and canceling jobs, detailed runtime results, raw event bodies, generation and delivery remain host operations. See [transport architecture](ARCHITECTURE.md#task-output-transport-and-read-only-control) and [scoped evidence](test-results/project-job-output/README.md).

For [diagnostic repair](PROJECT_BUILD.md#fix-a-diagnostic-and-review-again), use the same request and job ID with this program.

```lese
fn main(job_id: string) = studio.task.diagnostic(job_id: job_id, index: 0)
```

The result identifies the job, backend, original target, optional pinned selection, diagnostic index and count, code and severity. Use `sourcePath`, `sourceRevision`, `propertyPath` and the optional UTF-16 `sourceRange` to locate the saved value. A missing location cannot authorize navigation. The result omits message text, logs and author bytes. Running tasks, other job types and out-of-range indices fail.

After the author saves, use `targetId` in a separate [object action request](#object-action-read-scope) with the fresh World revision. `studio.object.build_review` prepares the new plan request. The host checks and submits it. Neither read edits a file or dispatches a job. See [native verification](test-results/world-build-repair/README.md).

### Inspect a playtest save

Select [Playtest with saves](EDITOR_PROGRESS.md) on a verified Godot assembly. Use the current job UUID for both `expectedJobId` and `job` under `host-task` with the `studio.task.read` grant.

```lese
fn main(job: string) = studio.task.progress(job_id: job)
```

The result includes job, build, backend and snapshot IDs, task status, slot identity, whether the host opened the slot, initial generation and revision, counts of saved, rejected and unknown requests and the last confirmed save revision. A cancelled task can still have confirmed saves. Zero saves and a successful launch do not imply a checkpoint exists. A missing slot has null initial generation and revision.

This operation returns a bounded observation from the current run. Other modes report `leselang_task_progress_unavailable`. A replaced job or snapshot invalidates a pending read. Cancelling the query abandons its reply and leaves the game running. Only the editor can grant a launch in this workflow. The separate [game-progress reads](GAME_PROGRESS.md#lese-read-scope) require their own host binding.

### Inspect an extended playtest

Start [Extended playtest](PROJECT_PLAYTEST.md) in the editor. Use the current job UUID for both `expectedJobId` and the `job` argument of the same `host-task` request above.

```lese
fn main(job: string) = studio.task.playtest(job_id: job)
```

The result identifies the job, backend, build, snapshot, assembly, session and current scene. The session and scene may be absent during startup. Check `status` and `phase` before interpreting `wallMs`, `gameMs`, `visits`, `events`, `stateChanges`, delivery and media counts, `pending`, `samples`, `retained`, `queuePeak` and `targetPeak`. The last event and state fields contain labels only. A rejected burst can identify its dimension in `rejected`.

A cancelled run is incomplete. A different task type returns `leselang_task_playtest_unavailable`. A stale job, mismatched snapshot, invalid result or revoked grant fails the read. This operation uses the existing `studio.task.read` grant. Starting or cancelling play remains with the host. Cancelling the VM read leaves the game running.

### Inspect a standalone export

Start [Export Linux game](LINUX_PLAYER.md) in the editor. Use the current **task** UUID for both `expectedJobId` and `job` in a `host-task` call with the existing `studio.task.read` grant. Build, snapshot and temporary download IDs are separate.

```lese
fn main(job: string) = studio.task.standalone(job_id: job)
```

Parse the returned JSON string. Match the assembly, source revision, build ID, snapshot and frozen manifest hash before displaying the result. A running task reports `verify`, `export`, `package`, `check` or `cancelling`. Only `succeeded` with phase `ready` carries `result` containing the manifest, its SHA-256, the archive SHA-256 and byte length. Failed, timed-out and cancelled jobs carry an error code and a null result. A completed receipt does not renew an expired download. A storage error can report `player_storage_quota` (account limit) or `player_storage_full` (filesystem capacity). No delivery receipt is issued for either failure.

A different task type returns `leselang_task_player_unavailable`. An invalid receipt, replaced job or missing grant prevents the read. Cancelling the VM read leaves the export with the host. The [two-game acceptance](test-results/linux-player/README.md) compares Rust VM reads with live preparation, cancellation and a successful downloaded ZIP. The host owns all side effects.

### Compare saved scene inputs

Keep the first plan's job ID, then review the same assembly again. Match the second plan's `previousPlanJobId` to that ID. Use the **current** ID as `expectedJobId` and as `job`. Run this under `host-task` on the service that owns both plans.

```lese
fn main(job: string, previous: string) = studio.task.scene_changes(job_id: job, previous_job_id: previous, offset: 0)
```

Start at zero and parse the JSON String. Replace `0` with the returned `nextOffset` on the next call until it is `null`. Each call returns up to 16 complete rows within 4 KiB. A pair of 32-scene plans can have up to 64 distinct rows. Read all pages against the same job IDs. Discard a partial list if ownership changes.

- `jobId`, `previousJobId`, `backendId`, `targetId` and `targetKind` identify the comparison. `assemblyChanged`, `assemblyMoved`, `entrySceneId`, `previousEntrySceneId`, `previousEntryTitle`, `orderChanged` and `inputMapChange` describe the project. An edit to the saved assembly bytes sets `assemblyChanged`. A change to the registered source path sets `assemblyMoved` independently, without returning either path. Order compares only retained members. A new first scene can shift every number without reordering those members.
- `scenes` contains the current order followed by removals in the old order. Each row carries `sceneId`, `title`, a zero-based `previousIndex` (null for additions), `change` and `changedInputs`. Match by ID. Titles can repeat.
- `changedInputs` lists affected sections in the order `scenePath`, `scene`, `actors`, `behaviors`, `resources`, `audio`, `animation`, `physics`, `camera2d`, `hud2d`, `plan`. A member move alone yields `inputs` with just `["scenePath"]`. The summary omits paths and digests. A move of the assembly itself sets `assemblyMoved`.
- `source` takes precedence when saved bytes differ. `inputs` means the scene source is identical but some resolved inputs changed. Both can name affected areas in `changedInputs`. A formatting edit alone can have an empty list. The other values are `added`, `removed` and `unchanged`. An unchanged scene can still play differently after a project-level change.

This read requires `studio.task.read`. The host rejects a stale job, unavailable pair, malformed receipt or invalid cursor. A failed plan can still provide [diagnostics](#compare-two-plans-through-lese) but has no complete scene comparison. The query never opens a document, publishes a change or runs a build. For [opening a member and checking it again](PROJECT_BUILD.md#compare-saved-scenes), the editor separately verifies its current saved identity. A standalone CLI invocation has no access to a running editor's task history.

### Compare two plans through Lese

Retain the job ID from the first plan. After the next plan completes, check that `job.previousPlanJobId` in the Build response matches it. Use the current ID for `expectedJobId` and `job`, and the earlier one for `previous` in the host-task request.

```lese
fn main(job: string, previous: string) = studio.task.diagnostic_changes(job_id: job, previous_job_id: previous)
```

For an earlier report ordered as color, speed and a new one ordered as size, color, the response has `previousCount: 2`, `currentCount: 2`, `resolved: [1]`, `remaining: [1]` and `added: [0]`. The two indices of 1 refer to different reports. Only `remaining` and `added` address the current task through `studio.task.diagnostic`. Keep any old labels you need before submitting the next job.

The read uses `studio.task.read`. It cannot reopen earlier tasks, return historical source text or run a plan. The service rejects a replaced job, stale predecessor, incompatible target, incomplete report or revoked grant. Canceling the read leaves the plan alone. See [comparison rules](PROJECT_BUILD.md#compare-consecutive-plan-reports) and [native and browser results](test-results/build-diagnostic-changes/README.md).

### Read changes by file

Use the same `expectedJobId` and arguments as the [plan comparison](#compare-two-plans-through-lese). The first page starts at zero.

```lese
fn main(job: string, previous: string) = studio.task.diagnostic_sources(job_id: job, previous_job_id: previous, offset: 0)
```

The response identifies the same job pair, backend and target. Each row in `sources` has a `sourcePath` and three integer counts, `resolved`, `remaining` and `added`. The empty path groups problems that have no file. Paths with current problems appear in first-occurrence order, followed by paths found only in the resolved history. Include all three groups when checking the totals, even for a file that no longer has current issues.

`total` counts file groups across pages. Pass the returned `nextOffset` as the integer `offset` until it is `null`. A page has at most 16 rows and may end earlier for long paths. If one row cannot fit in the 4 KiB JSON result, the read returns `leselang_scalar_limit`. It never shortens a path. An offset equal to `total` returns an empty final page. Negative offsets and values beyond `total` are rejected.

Use [indices for one file](#filter-diagnostic-indices-by-source-file) to inspect current locations. The counts cover all rows, including entries that cannot be opened. Reading a page needs only `studio.task.read` and leaves the saved files and running tasks untouched. [Browser and Rust VM evidence](test-results/build-diagnostic-files/README.md) covers the same assembly before and after a repair.

### Follow a file count

To reproduce [opening a count in Studio](PROJECT_BUILD.md#open-a-count-and-return-to-your-filters), keep the same job pair and `expectedJobId` throughout the read.

1. Choose a `sources` row from `studio.task.diagnostic_sources` with a nonempty `sourcePath` and a positive `added` or `remaining` count.
2. Pass that path and group to `studio.task.source_diagnostic_indices`. Use `severity: "all"` to include every severity.

```lese
fn main(job: string, prior: string, group: string, path: string) = studio.task.source_diagnostic_indices(job_id: job, previous_job_id: prior, change: group, severity: "all", source_path: path)
```

3. Read each returned index with `studio.task.diagnostic` on the current job. A single match can have index `1` or higher. Counts include rows without a saved revision, so there may be fewer navigable indices than issues. Resolved counts refer to the earlier report and have no current index.

These calls use the existing `studio.task.read` grant. Search, focus and restoring a previous filter selection stay in the editor. [Browser and Rust VM results](test-results/build-diagnostic-counts/README.md) cover both groups and two files with the same field.

### Read navigable diagnostic indices

For the same job IDs as the [comparison request](#compare-two-plans-through-lese), this program returns new errors with a saved source location.

```lese
fn main(job: string, previous: string) = studio.task.diagnostic_indices(job_id: job, previous_job_id: previous, change: "added", severity: "error")
```

| Argument | Accepted values |
| --- | --- |
| `job_id` | The current job UUID, also supplied as `expectedJobId` |
| `change` | `all` for a completed plan or build, `added` or `remaining` for a comparable plan |
| `previous_job_id` | The empty string for `all`, otherwise the exact preceding plan UUID |
| `severity` | `all`, `error`, `warning` or `info` |

The result includes `jobId`, `previousJobId`, `targetId`, `targetKind`, `backendId`, `change`, `severity` and `indices`. The zero-based indices keep report order and separate duplicate occurrences. Pass each index to `studio.task.diagnostic` against the same job. An empty list is a valid result. A replaced task or missing comparison rejects the request.

To [return to the same report](PROJECT_BUILD.md#return-to-the-same-report), check both the task and the original saved project. Under `host-task`, pin the host request to the original `expectedJobId` for `studio.task.current()` and read the row with `studio.task.diagnostic`. Under `object-actions`, call `studio.object.build_review` for the original target with `expectedWorldId` and `expectedRevision` from the row’s `selection`. Compare the returned selection with the original. Discard the prepared request. These separate reads use `studio.task.read` and `studio.world.read`. A task can remain readable after a sibling file changes. The original World check then fails. [Native and editor checks](test-results/build-diagnostic-return/README.md) exercise this case.

When the host rechecks a plan, reuse `change` and `severity` with the **new** job ID. For a change group, use the new report’s `previousPlanJobId` as `previous_job_id`. An issue counted as `added` on one pass can appear under `remaining` on the next. Read the new indices even when the selection and revision are identical. Reusing an expired current job or comparing nonadjacent jobs is rejected. [Recheck examples and results](test-results/build-diagnostic-recheck/README.md) cover both cases.

The host grants `studio.task.read` and returns no document text. The [editor](PROJECT_BUILD.md#navigate-filtered-problems) also supports localized text search, cursor movement and keyboard shortcuts. Those actions belong to the view. The VM cannot move the editor caret or dispatch a job. See [verified navigation](test-results/build-diagnostic-navigation/README.md).

### Filter diagnostic indices by source file

Supply the complete `sourcePath` from a diagnostic as `path`. The following program selects the remaining errors in one assembly member. Set `expectedJobId` to the current job and supply its `previousPlanJobId` as `prior`.

```lese
fn main(job: string, prior: string, path: string) = studio.task.source_diagnostic_indices(job_id: job, previous_job_id: prior, change: "remaining", severity: "error", source_path: path)
```

For a single report, use `change: "all"` and `previous_job_id: ""`. To include all files, use `studio.task.diagnostic_indices`. An empty `source_path` is invalid. Paths are case sensitive, relative to the project and compared literally. The operation reads only task rows in memory. It does not open a file, verify its current contents or start a review.

The receipt echoes `sourcePath` and returns original zero-based indices. With identical errors in `documents/scenes/demo.json` and `documents/scenes/audio.json`, the second member can return `[1]` even when it has just one match. Pass `1` to `studio.task.diagnostic` for that job. An empty array means there are no matching navigable rows. The 4 KiB VM limit applies to the complete serialized response, including the path. An oversized result is rejected in full. [Browser and Rust VM verification](test-results/build-diagnostic-source/README.md) covers both members and a repair that clears one file.

### List files with navigable matches

For a comparable pair of plans, page through `studio.task.diagnostic_sources` in the order returned. For each nonempty path with current issues, call `studio.task.source_diagnostic_indices` with the desired severity and change. Use the same current job throughout. The index call takes the predecessor for `added` and `remaining`, and an empty predecessor for `all`.

Keep files with nonempty index lists in table order. Read a location with `studio.task.diagnostic` using its original index. After a repair, obtain a fresh pair of reports before repeating the walk. A diagnostic in the second file can move from index `1` to `0` when the first file clears.

These existing reads use `studio.task.read`. The [editor](PROJECT_BUILD.md#move-between-matching-files) also supports localized search and displays rows without a saved revision. Those rows have no navigable indices. File selection, cycling and keyboard focus are local to the view. [Rust VM and browser checks](test-results/build-diagnostic-file-steps/README.md) cover both files and the subsequent repair.

For the [source editor’s file buttons](PROJECT_BUILD.md#visit-another-file-from-the-source-editor), take the first navigable index in each retained file. The next and previous destinations are neighbors in that file order, with wraparound. The current problem can be any eligible row in its file.

Use `studio.task.diagnostic` with the destination’s original index to check its path, revision and reported range. A host that applies a keyword filter must intersect the rows with that filter before choosing the first eligible row. The VM leaves the caret and GUI filters under editor control. [Verification](test-results/build-diagnostic-editor-files/README.md) compares task reads with the shared destination calculation and the browser’s source selections.

### Continue after a saved repair

A host can reproduce the [editor’s recommendation](PROJECT_BUILD.md#continue-after-a-repair) with the existing `studio.task.read` grant. The VM reads the reports. The host keeps the author’s choice and controls navigation.

1. While the original job is current, retain the selected diagnostic index and the ordered `code`, `sourcePath` and `propertyPath` values for **every** occurrence. Use `studio.task.diagnostic` for each row. The old job expires when the next one starts.
2. After a successful save and an explicit recheck, call `studio.task.diagnostic_changes` with the new and original job IDs. Stop if the plans cannot be compared. Read every new diagnostic under the new job ID.
3. Obtain eligible current indices with `studio.task.diagnostic_indices` or `studio.task.source_diagnostic_indices`. Apply any host search to that subset. Pass the two complete row lists, original index and eligible indices to [`diagnosticContinuation`](../engine/build-diagnostic-changes.mjs).
4. The result is empty or identifies a current index and a reason (`unresolved`, `remaining` or `added`). Use only the new revision and range. Discard the choice if the job changes.

Pairing happens before filtering so that hidden duplicates still count. The [native worker checks](test-results/build-diagnostic-continuation/README.md) cover changed offsets, surviving issues, a cleared file and an expired job. No new operation or write permission is required.

The [review sessions](ARCHITECTURE.md#review-repair-and-source-navigation) keep pending lookups, editor interactions and focus local to one attempt. A cancelled or incomplete review can notify the editor once even when comparison is unavailable. The [browser and VM checks](test-results/build-review-session/README.md) reuse the existing task reads. Reopening a report, stepping through files and dismissing a return add no Lese operation or write grant.

### Read an existing project preview

An [existing Godot project](GODOT_PROJECT_PREVIEW.md) has its own local session. Discover the four available reads with `GET /api/leselang?scope=host-task` on that authenticated session. The host grants only `studio.task.read`. Use the current job UUID for both `expectedJobId` and the named `job` argument to `POST /api/leselang/run`. Discovery can return a null current task before the first run.

| Operation | Result |
| --- | --- |
| `studio.task.current()` | Optional job identity, status, phase and retained output counts |
| `studio.task.summary(job_id: job)` | Current task and output metadata |
| `studio.task.logs(job_id: job, offset: 0)` | Up to 256 UTF-16 units with cursor and gap metadata |
| `studio.task.preview_result(job_id: job, index: 0)` | Status, phase, engine version, error code and a single indexed problem with a relative source location when available |

```lese
fn main(job: string) = studio.task.preview_result(job_id: job, index: 0)
```

Check `status: "verified"` and decode `report.result.value` as JSON. A preview has `kind: "godot-preview"`, a source snapshot digest, and a null build ID. The first page can carry an early failure with zero problems. Follow `next` until it is null. Problem indices range from 0 to 63. A large message can set `truncated` to fit the 4,096-byte scalar budget while retaining the source location. Running tasks can gain more problems.

One preview host accepts one Lese inspection at a time. A stale job is rejected, and cancelling an inspection leaves the game running. This scope exposes no project path selection, source bytes, game launch, task cancellation, build comparison, proposal or apply operation. Existing saved-World and build-task registries retain their previous operations.

### Suggest a Godot source change

Use this scope in an [existing-project session](GODOT_PROJECT_PREVIEW.md#repair-a-problem-and-rerun). In the **Lese** tab choose **Read source info** or select a line and choose **Suggest line edit**. Enter the proposed line and choose **Create draft**. The host checks the expected text and opens the result in the ordinary editor for review. Saving, running and stopping stay with the host.

Discover `GET /api/leselang?scope=godot-source`. Use the authenticated `GET /api/godot/project` response to select a zero-based `index` in `project.files`. Match the current `reviewId` and `snapshotId`. Send `scope: "godot-source"`, `expectedReviewId`, `expectedSnapshotId`, `index`, `source` and named string `arguments` to `POST /api/leselang/run`. Read requests can use `arguments: {}`. A refresh, new job or successful save can replace the review even when a particular file has identical bytes.

| Operation | Grant | Result |
| --- | --- | --- |
| `studio.godot.source_info()` | `studio.godot.read` | Selected file identity, relative path, UTF-16 length and host proposal availability |
| `studio.godot.source(offset: 0)` | `studio.godot.read` | Up to 512 UTF-16 units of original text, including the signature and line endings. Use `next` until null. |
| `studio.godot.propose_line(line: 3, expected: original, replacement: revised)` | Both `studio.godot.read` and `studio.godot.propose` | One proposed replacement at a one-based line number. Supply the entire line including indentation, without BOM or line terminator. |

For a proposal opt in with `allowProposals: true`. This example takes the original and replacement as named string arguments. Pass those values separately from the Lese program.

```lese
fn main(original: string, revised: string) = studio.godot.propose_line(line: 3, expected: original, replacement: revised)
```

Check `status: "verified"`, match the returned `source` to the selection and inspect `proposals`. The host rechecks the grant, review and file after VM verification. Read-only sessions and active games disable proposals. Selection changes, permission loss or cancellation invalidate pending results. If no compatible worker is available, manual editing remains available in a writable session.

## Search a Godot project and propose replacements

Open [Find in files](GODOT_PROJECT_PREVIEW.md#find-in-files) and choose **Ask Lese** after selecting the occurrences to change. This option works on saved sources. Save or discard unsaved changes before invoking it. Manual search and replacement can also operate on drafts.

Discover `GET /api/leselang?scope=godot-search` in the authenticated session. Use the same `expectedReviewId`, `expectedSnapshotId`, `source` and named string `arguments` as the single-file scope. Set `scope` to `godot-search`. Supply a query like `{"text":"broken_call","path":"scripts/","matchCase":true,"wholeWord":true}` in place of the file index. The query is bound by the caller. The source and search grants are independent.

| Operation | Grant | Result |
| --- | --- | --- |
| `studio.godot.search_info()` | `studio.godot.search.read` | Result digest, number of matches, files matched and scanned, skipped files, truncation flag and selection count |
| `studio.godot.match(id: 0)` | `studio.godot.search.read` | Zero-based occurrence ID and file index, relative path, exact matched text, one-based line and display column, selection flag |
| `studio.godot.propose_replace(replacement: value)` | Both `studio.godot.search.read` and `studio.godot.search.propose` | One replacement for the selected IDs, returned as a draft proposal after verification |

Use `search_info` first. Read matches with IDs from zero through `count - 1`. If `truncated` is true, narrow the query before relying on a complete count. To propose, include `allowProposals: true`, the returned `expectedDigest` (the value of `digest`) and an explicit nonempty `selection` array of unique match IDs. Provide a named string argument such as `{"value":"print"}`.

```lese
fn main(value: string) = studio.godot.propose_replace(replacement: value)
```

Require a verified result and compare the returned proposal's review, snapshot, digest, selection and replacement with the request. The proposal contains affected file identities and a change count. A stale snapshot, changed match, cancelled execution or revoked permission invalidates the observation. The host rechecks the match table and prepares drafts through the ordinary replacement service. The author still reviews and confirms the save. The VM receives no unsaved buffers, filesystem paths outside the project, publication tickets or execution controls.

## Inspect a source folder

Open a [source folder](SOURCE_WORKSPACE.md) and choose **Lese** in the toolbar for **Read source info** or **Suggest line edit**. **Find in files → Ask Lese** proposes a replacement for a checked selection. Manual search can include drafts. The VM works on saved sources.

In both source folders and Godot projects, check the path and line in **Suggest line edit**. With all 32 tabs occupied you can still inspect a saved file. Close a tab before requesting a new draft. The editor reports success only after accepting the verified proposal. Switching files cancels an outstanding request and clears the previous file's result. A late response cannot replace the new selection. Saving requires separate review and confirmation. See the [browser and VM checks](test-results/source-workspace-sweep/README.md).

Use the authenticated `GET /api/workspace/project` response to capture `reviewId` and `snapshotId`. Discover each scope with `GET /api/leselang?scope=source-file` or `GET /api/leselang?scope=source-search`. A call to `POST /api/leselang/run` carries `scope`, `expectedReviewId`, `expectedSnapshotId`, program `source` and named string `arguments`. Supply an empty object for a program without arguments.

| Scope | Operation | Required grants | Verified observation or proposal |
| --- | --- | --- | --- |
| `source-file` | `studio.source.info()` | `studio.source.read` | Relative path, file index, revision and text size |
| `source-file` | `studio.source.page(offset: 0)` | `studio.source.read` | Up to 512 UTF-16 units of original text. Follow `next` until null. |
| `source-file` | `studio.source.propose_line(line: 3, expected: old, replacement: value)` | File read and `studio.source.propose` | One complete line replacement with the original checked |
| `source-search` | `studio.source.search_info()` | `studio.source.search.read` | Digest, counts, skipped files, truncation and selection size |
| `source-search` | `studio.source.match(id: 1)` | `studio.source.search.read` | One saved occurrence with relative path, line, column, text and selection state |
| `source-search` | `studio.source.propose_replace(replacement: value)` | Search read and `studio.source.search.propose` | One candidate covering the IDs selected by the caller |

For a file, send the zero-based `index` from `project.files`. Line numbers start at one. Omit the signature and line terminator from `expected`. For a search, send a complete `query` such as `{"text":"SignalLoop","path":"","matchCase":true,"wholeWord":true}`. Call `search_info`, decode `report.result.value` as JSON, then inspect zero-based match IDs. Narrow a truncated search before relying on its counts.

A proposal also requires `allowProposals: true`. A replacement needs the search digest in `expectedDigest` and the host's explicit, nonempty `selection` of unique IDs. For example, use `{"value":"StoryLoop"}` as the arguments to this program.

```lese
fn main(value: string) = studio.source.propose_replace(replacement: value)
```

Check `status: "verified"` and match the result to the reviewed selection before opening the single proposal in drafts. The host rechecks permissions and the observed source after execution. Cancellation, a changed selection or a lost grant invalidates the proposal. Read-only sessions disable proposals. A folder has no `host-task` scope, game command or programmatic apply. Godot sessions retain their independent `godot-source` and `godot-search` names.

An empty line replacement clears the text and keeps the row. A selected replacement that removes every character on a row follows the same rule. The [source draft checks](test-results/source-draft-roundtrip/README.md) compare both results with a formatter that clears the same text, including a file with mixed line endings. Each route still requires author review and confirmation to save.

After a [disk comparison](test-results/source-disk-comparison/README.md), obtain the current review ID, snapshot and file index before observing the source again. Adding a file can change indices. A fresh review can also change its ID while the snapshot stays identical. Only the author accepts the new baseline and reviews any remaining drafts. The existing proposal grants and operations are unchanged.

## Inspect a language result

Both source profiles support `GET /api/leselang?scope=source-language` with a separate read grant. Use the authenticated project's `languages` table to choose an available action. The [language service](LANGUAGE_SERVICES.md) analyzes saved indexed inputs once for the host-selected query. The program cannot pick a tool, pass arguments to it, read dirty tabs, launch an engine or apply a change.

| Operation | Required grants | Result |
| --- | --- | --- |
| `studio.language.info()` | `studio.language.read` | Result identity, action, provider, version, document and row counts, truncation and change count |
| `studio.language.item(id: 0)` | `studio.language.read` | One zero-based result ID with relative path, index, version, label, one-based UTF-16 range and severity where applicable |
| `studio.language.propose_format()` | Read plus `studio.language.propose` | One candidate based on the exact saved source, only when the formatter reports a change |

Send `POST /api/leselang/run` with the same review and snapshot fields as a file observation. For example, choose an indexed script and fill in this request with the current identifiers and index.

```json
{
  "scope": "source-language",
  "expectedReviewId": "<reviewId>",
  "expectedSnapshotId": "<snapshotId>",
  "query": { "index": 0, "action": "symbols", "line": 1, "column": 1 },
  "source": "fn main() = studio.language.item(id: 0)",
  "arguments": {}
}
```

Choose `symbols`, `definition` or `diagnostics` for observations. `format` requires `allowProposals: true` and an editable session. In the panel, choose **Preview formatting → Ask Lese** with all drafts saved. The host reproduces the candidate and the editor compares it to the preview before filling the draft. A new observation, revision change, cancellation or revoked permission can retire a result. Each VM run gets one observation, so check the returned identity on every call. A verified proposal still requires the ordinary review and confirmation.

## Object action read scope

The [two-game archive check](test-results/portable-author-games/README.md) verifies `workspace.archive` availability and the same assembly identity before and after import. This read describes a supported output. ZIP verification, export, import and recovery still belong to the host. The new recovery shortcut only opens a view, so it adds no Lese operation or write grant.

Source 0.3.7 introduced `studio.object.actions(object_id: string) -> string` and `studio.object.build_review(object_id: string) -> string`. With [field inspection](#read-a-saved-scene-field), [instance edit previews](#preview-one-instance-edit) and [shared default usage](#find-uses-of-a-shared-default), Studio 0.4.8 has seven reads in `object-actions` under `studio.world.read`. The default World registry keeps all 32 operations. Host-task and game-progress grants remain separate.

[CLI and HTTP examples](OBJECT_ACTIONS.md#read-through-lese) use a saved object ID and verify the World and source revisions. The actions result contains ordered outputs and [scene authoring availability](OBJECT_ACTIONS.md#scene-authoring-without-build). The same seven command and reason pairs appear in HTTP, CLI and native worker results for saved Scene2D objects, including when Build is disabled. Documents and assemblies return an empty `authoring` list. Discovery checks no tool version, starts no job and issues zero proposals. The host rejects `allowProposals` in this scope. Use the CLI or HTTP API for these reads.

For selected document export, the host can reuse the [four verified fields](EXPORT.md#export-a-world-selection) from the scalar JSON result. The operation signature, `studio.world.read` grant and default 32 operations stay unchanged. A separate export request rechecks the selection. The [six-starter run](test-results/saved-targets/README.md) used actual VM results to select both reading formats without an engine.

For [selected build review](OBJECT_ACTIONS.md#review-the-selected-build), `studio.object.build_review` returns the same JSON request as the UI. The host verifies the receipt against the saved World and object. Missing executables still allow review. An ordinary document, a disabled Build service or a host without local access returns `leselang_build_review_unavailable`. A mismatched receipt returns `leselang_object_actions_invalid`. The operation creates no proposal and starts no task. The host can explicitly submit the [pinned plan](PROJECT_BUILD.md#review-from-world) and observe it using `studio.task.summary` in the separate `host-task` scope. See the [native and browser checks](test-results/world-build-review/README.md).

### Read a saved scene field

Use `--scope object-actions` with the [local worker](#prepare-the-local-execution-tool). Keep the same saved World revision for both calls. Save these two programs outside the project as `instances.lese` and `field.lese`, respectively.

```lese
fn main(scene: string) = studio.scene.instances.page(scene_object_id: scene, offset: 0)
```

```lese
fn main(scene: string, actor: string, key: string) =
  studio.scene.actor_field(scene_object_id: scene, instance_id: actor, field: key)
```

For the [sample scene](WORLD_PROJECTION.md#trace-a-saved-scene-field), set the shell variable `revision` to `world.revision` from the [scope catalog](OBJECT_ACTIONS.md#read-through-lese). Use the first returned instance ID for the speed query.

```sh
scene=dddddddd-dddd-4ddd-8ddd-dddddddddddd
node scripts/leselang.mjs --root examples/scene2d --scope object-actions \
  --expected-revision "$revision" --source instances.lese --arg scene="$scene"
node scripts/leselang.mjs --root examples/scene2d --scope object-actions \
  --expected-revision "$revision" --source field.lese --arg scene="$scene" \
  --arg actor=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa --arg key=speed
```

For a verified run, read `report.result.value`. The first program returns a `string_list` of up to 64 instance IDs in scene order. Advance the integer offset by the number returned until the list is empty. The second returns a JSON string with the [effective value, origin and original source range](WORLD_PROJECTION.md#trace-a-saved-scene-field). Parse it once. The sample speed is 160.

Check each operation in `control.operations`. With the Node host, an older core can leave the two object reads available while the five scene operations report `scene_field_unavailable`. A missing worker reports `runtime_unavailable`. The scene calls require the separate field capability even if a legacy preview loads.

If the World changes during capture or between pages (`leselang_world_changed`), discard earlier pages and repeat from the current catalog. If an instance disappears (`leselang_scene_instance_missing`), choose again from the refreshed list. Cancelling inspection discards the result. Neither operation reads unsaved drafts, changes the selection or starts a task. See the [World, CLI and Rust VM test](../scripts/tests/world-scene-field.test.mjs).

### Find uses of a shared default

Before suggesting a speed change, check which saved actors still follow the projection. In `object-actions`, `studio.scene.projection_uses.page(projection_object_id: string, offset: integer) -> string_list` needs `studio.world.read` and the field resolver. Save this program as `uses.lese` outside the project.

```lese
fn main(object: string) = studio.scene.projection_uses.page(projection_object_id: object, offset: 0)
```

Set `root` to the project directory, `projection` to the saved actor projection UUID and `revision` to the catalog's `world.revision`. Select the projection itself. In a v1 scene its ID may also serve as the instance ID.

```sh
node scripts/leselang.mjs --root "$root" --scope object-actions \
  --expected-revision "$revision" --source uses.lese --arg object="$projection"
```

Parse each string in the verified `report.result.value` as JSON. The first entry at offset zero gives `total` (rows returned across pages), `unresolved`, `limited` and `propertyPaths`. Subsequent entries have the same [instance keys and coverage limits](WORLD_PROJECTION.md#find-uses-of-a-shared-default) as World. Increase the offset in the program by the number of **strings** received, including the first header. A short page can mean the 4,096-byte budget was reached before the 64-string limit. Stop on an empty page. Discard the entire result on cancellation, a stale revision or a malformed response.

Match keys by the saved configuration ID. A custom template can call its speed field `pace_2`. The header maps unambiguous, source-bound runtime scalars to World property paths. To read a value, pass that path and projection ID to `studio.property.read` in a separate default-scope run at the **same revision**. The map omits images and the projection title. A missing path does not imply a missing use.

Save the following as `value.lese`. Set `key` to the path returned for speed in this project. Avoid copying a property number from another project or revision.

```lese
fn main(object: string, key: string) = studio.property.read(object_id: object, property_path: key)
```

```sh
node scripts/leselang.mjs --root "$root" --expected-revision "$revision" \
  --source value.lese --arg object="$projection" --arg key="$key"
```

In the default World scope, `scripts/leselang.mjs` accepts one optional `--expected-revision` per run. Omitting it selects the current revision. The separate `scripts/world.mjs` queries for projection usage and instance edit previews require `--revision`. Catalog queries cannot take a revision. If another editor changes a scene after discovery, the old pin fails with `leselang_world_changed` even when the projection value stayed the same. Read the new catalog and repeat discovery.

This is a read. The worker receives no scene text, creates no proposal and cannot confirm a merge or save the form. [Checked examples](test-results/projection-impact/README.md) include a shared speed read and a local override.

### Preview one instance edit

Use the same saved scene, actor and revision as [the field read](#read-a-saved-scene-field). The two `object-actions` calls below require only `studio.world.read`. The host returns a JSON string in `report.result.value` with the same [before and after values, origins and source hashes](WORLD_PROJECTION.md#preview-a-change-to-one-instance) as the World CLI. No proposal is created.

Save this as `preview.lese` outside the workspace.

```lese
fn main(scene: string, actor: string, key: string, value: string) =
  studio.scene.preview_set(scene_object_id: scene, instance_id: actor, field: key, value: value)
```

```sh
node scripts/leselang.mjs --root examples/scene2d --scope object-actions \
  --expected-revision "$revision" --source preview.lese --arg scene="$scene" \
  --arg actor=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa --arg key=speed --arg value=125
```

For an actor that inherits from a projection, use this program to preview removing an override. Pass the same arguments except `value`.

```lese
fn main(scene: string, actor: string, key: string) =
  studio.scene.preview_inherit(scene_object_id: scene, instance_id: actor, field: key)
```

Both operations support `speed`, `color` and `controls`. The preview requires the separate Rust edit capability. Check for `scene_field_edit_unavailable` in the catalog. Inspect diagnostics for `leselang_scene_field_edit_invalid` (value or inheritance), `leselang_scene_field_edit_content_limit` (128 KiB), or `leselang_scene_field_invalid` (inconsistent result). On cancellation discard the result. After a World change, refresh and preview again. A host with no edit capability can still return the earlier field reads.

An author can [review the same change in the inspector](OBJECT_ACTIONS.md#edit-one-instance), apply it to the draft and save. While editing, Lese continues to see the saved version. After saving, read the same field at the new World revision. Compare the source hash, origin and value with the prediction. No Lese operation here can change the editor, apply the preview or save the document.

### Recheck a shared change after a local override

Suppose two travelers inherit speed 160. The author wants to raise the default to 320 and keep the second traveler at 160. The [Rust VM check](../scripts/tests/leselang-object-actions.test.mjs) runs each `object-actions` read through the same Studio host and simulates the author's two saves separately. Only `studio.world.read` is granted. This scope rejects proposal permission. Both drafts stay in the editor, outside the VM. An [author in one window](OBJECT_PROJECTIONS.md#keep-one-instance-at-its-current-speed) can make the same decisions. The [browser example](test-results/projection-return/README.md) starts at 180 and compares saved reads around actual editor saves. The return button and the in-memory draft are local to Studio.

1. Pin [the usage directory](#find-uses-of-a-shared-default) and both `studio.scene.actor_field` reads to the same saved revision. Identify the second traveler by scene and instance ID. Check its `definitionId`, `origin: "projection"` and `location.propertyPath` against the intended projection and configuration key. A key can drive both width and speed, so the directory alone cannot prove that speed is inherited.
2. Pass the saved speed `"160"` to `studio.scene.preview_set` for that traveler. Check that the value stays 160 while the origin changes to `override`. Until the author saves the scene, both travelers still inherit the saved speed.
3. After the scene save, discard the old revision and repeat the directory and field reads. Match the scene's new `sourceRevision` to the preview's `afterSourceRevision`. Only the first traveler still inherits speed. The author can now review the shared change again.
4. After the author separately saves the projection, refresh the revision again. Read both speeds to confirm 320 from the projection and 160 from the second instance. The scene hash should still match the earlier scene save.

## Draft a playtest profile

Select **Save profile draft** in the Lese console or choose `--scope progress-profile` in the CLI. Both operations require `studio.world.read` and a saved assembly reader. Neither receives the player's slot location or values. Proposal grants are invalid in this scope.

| Operation | Returns |
| --- | --- |
| `studio.assembly.progress.assemblies.page(offset)` | A string list of saved assembly rows. Decode each row as JSON for its ID, title and source revision. Start at zero. |
| `studio.assembly.progress.profile(assembly_object_id, slot_id, content_version, fields)` | A JSON string with the World ID, World revision, assembly source revision and a validated `profile` object. |

Choose **List valid assemblies**, then **Draft a save profile**. Supply the returned assembly ID, slot and comma-separated or newline-separated keys. The example uses content version 1. Use an integer literal for the version.

```text
fn main(assembly: string, slot: string, fields: string) = studio.assembly.progress.profile(assembly_object_id: assembly, slot_id: slot, content_version: 1, fields: fields)
```

The [planner](../engine/progress-profile-plan.mjs) also serves the [editor form](EDITOR_PROGRESS.md#draft-a-profile-in-the-editor), which reads the identity from a frozen build. Compare both against the same saved revision. Keep only the returned `profile` when creating a profile file. Any changed source requires a fresh query. Cancellation, a replaced document or a missing assembly reader leaves the project and local saves untouched.

See [the control extension map](ARCHITECTURE.md#leselang-controls-studio) before adding a scope. [The saved-World regression](test-results/control-architecture/README.md) checks the registry and translated console examples. The build panel split keeps the existing task reads and does not grant replay execution.

## Game-progress read scope

Source 0.3.6 introduced three reads in the independent `game-progress` registry, `studio.progress.summary()`, `studio.progress.keys.page(offset)` and `studio.progress.value.read(key)`. Only `studio.progress.read` is granted. The 32 saved-World operations and the [eight task reads in 0.3.8](#host-task-read-scope) have separate registries and grants.

The document service enables the scope only when trusted host options bind `gameProgress: {profile, dataRoot?}`. Ordinary startup grants none. Alternatively, use the independent CLI with `--scope game-progress --progress-profile /absolute/profile.json`, optional `--data-root /absolute/player-data`, and `--catalog` or `--source /absolute/program.lese`. A program cannot select paths, another identity or a grant. Exact game/assembly/slot/content identity and inspection revision are checked at entry, callbacks and final verification; `--expected-revision missing` means an absent save, never any unreadable state. Only a ready snapshot exposes keys/typed scalar values; summary retains protected diagnostics.

To verify a [hosted Godot save](GAME_PROGRESS.md#run-a-godot-project-with-progress), take the exact `revision` from its `saved` receipt. Use the same profile and the same persistent root. The run command calls that root `--progress-data-root`, while Lese and the storage CLI use `--data-root`. For the example profile, put `fn main() = studio.progress.value.read(key: "best_score")` in `/absolute/read-score.lese`, then run the following command with the saved revision.

```sh
node scripts/leselang.mjs --scope game-progress \
  --progress-profile /absolute/profile.json --data-root /absolute/player-data \
  --source /absolute/read-score.lese --expected-revision 'sha256:<64 lowercase hex>'
```

A changed slot fails the revision check. The read observes durable data and cannot access the live scene, request a save, recover a slot or start a run. That progress extension preserved the original signatures, worker protocol and author publishers. See [result shapes](GAME_PROGRESS.md#lese-read-scope), [storage and failure tests](test-results/game-progress-storage/README.md) and the [separate runtime workflow](test-results/game-progress-runtime/README.md).

[Crystal Courtyard](GAME_PROGRESS.md#continue-crystal-courtyard) uses this read scope unchanged. After the first save, the [windowed test](test-results/topdown-progress/README.md) runs the real Rust VM against that exact revision for `collected` (string of instance IDs) and `health` (number). Both calls return zero proposals. The game chooses New Game or Continue and owns the save request. Saved-World reads can separately inspect the title, controller and sensor sources.

### Read an interrupted save decision

Source 0.3.9 adds a fourth read under `studio.progress.read`. Use a trusted host with the optional `queryProgressRecovery(identity, { signal })` port, or run this program through the CLI above with the same profile and root. Omit `--expected-revision` to let the CLI observe the blocked status. An explicit `missing` still requires an absent save.

```lese
fn main() = studio.progress.recovery.review()
```

The JSON string includes the identity, status, committed inspection revision, `recoverable`, `action`, `evidence`, `commitId`, `generation` and `candidateRevision`. A blocked slot has no readable committed revision. A negative review returns null action and candidate fields. The VM receives no candidate values, paths or ability to release a lock.

For a blocked slot, a programmatic run sets `expectedRevision: null` and `expectedStatus: "busy"` or `"interrupted"`. The host checks the current observation at admission, on a recovery read and before returning a verified result. A changed transaction invalidates the read even when the slot still says `busy`. The [storage CLI](GAME_PROGRESS.md#recover-an-interrupted-save) requires its own complete review and an explicit decision. The VM result cannot authorize recovery.

<a id="准备本机执行工具"></a>
### Review a progress transfer

In a [Linux desktop session](test-results/desktop-progress/README.md) the export plan describes the same reviewed file the picker receives. The Lese read cannot open a picker, choose a destination or assert the file reached disk. Compare the plan with the saved file after the choice.

Source 0.4.3 adds two read-only operations in `game-progress`. Each requires `studio.progress.read` and the same host-selected profile as the slot. An export plan requires a ready save. The JSON result includes the selected keys present, byte count, source generation and exact source and transfer revisions.

```lese
fn main() = studio.progress.transfer.export_plan()
```

For an import plan, have the host bind one file with `--progress-transfer /absolute/level.viento-progress.json`. Pass its expected `sha256:…` receipt as `--arg rev=…`. The argument identifies the reviewed bytes. It cannot choose a path. Use the recipient profile and data root, and optionally `--expected-revision missing` or the current recipient revision.

```lese
fn main(rev: string) = studio.progress.transfer.import_plan(transfer_revision: rev)
```

Trusted document hosts can bind `gameProgressTransfer` alongside `gameProgress`. Discovery only describes capability. It does not read the transfer. Each invoked import plan checks the file again after VM verification and requires unchanged target data. The returned action is `create`, `unchanged`, `replace` or `blocked`. Key names are grouped by added, changed, removed and unchanged. Neither plan includes the destination path, player values, a proposal or a write grant. Use the [local transfer workflow](PROGRESS_TRANSFER.md) to compare actual values and explicitly export or apply. [Two hosted games](test-results/progress-transfer/README.md) exercised the same decisions.

### Compare a reviewed playtest transfer

The Linux source editor can expose just the two transfer plans under `preview-transfer`, using the separate grant `studio.progress.preview.read`. Use [Playtest with saves](EDITOR_PROGRESS.md#move-a-playtest-save-between-editors) to select a frozen build, choose a profile and review its Studio slot. A missing or ready slot can be reviewed. Only a ready one can be exported.

Use the two functions in [Review a progress transfer](#review-a-progress-transfer). Pass `scope`, `source`, `arguments`, `expectedReviewId` from the active slot review, `expectedIdentity` with `gameId`, `assemblyId`, `slotId`, `contentVersion` and `expectedRevision` with the exact target revision or explicit `null` for an empty slot. The import query also needs the full transfer revision from **Review import** as its typed argument. Use the complete `sha256:…` value. The slot review ID is distinct from the single-use import decision.

The host selects both inputs. The Rust VM can compare the export summary or import differences with the editor response. It cannot submit file contents, read a path, inspect raw values, confirm a replacement, launch a game or publish a save. Another file selection on the host, a changed target revision, loss of permission, expiry, cancellation or consumption of the approval invalidates pending reads. The general player-data grant and the task-read grant do not grant access to this review.

### Inspect a reviewed playtest recovery

The [desktop recovery check](test-results/desktop-recovery/README.md) uses the host-selected `game-progress` profile before and after a user decision. It compares the exact candidate revision through the real worker. The following editor review scope has a separate grant.

In [Playtest with saves](EDITOR_PROGRESS.md#recover-an-interrupted-playtest-save), review the blocked Studio slot. A verified interrupted transaction supplies a temporary `recoveryReviewId` and `evidence` digest. Use these as `expectedReviewId` and `expectedEvidence` for the independent `preview-recovery` scope. The request also includes the exact `expectedIdentity` of the game, assembly, slot and content version, explicit `expectedStatus: "busy"` and `expectedRevision: null`. A bare null revision denotes an empty slot in other progress reads and cannot identify an interrupted writer.

```lese
fn main() = studio.progress.recovery.review()
```

Supply empty `arguments`. The `studio.progress.preview.recovery.read` grant exposes just this operation. It returns the action, evidence, commit ID, generation and candidate revision from the same [recovery summary](#read-an-interrupted-save-decision) as the local host. It supplies no paths or candidate values. A live writer, unverified lock or orphaned temporary file cannot issue a recovery approval. The service rechecks the interrupted transaction during the read. Cancellation, a new selection, changed evidence or application of the decision invalidates the query. Calling the function never confirms the save.

## Prepare the local execution tool

Studio 0.4.8 pairs **LeseLang 0.5.3** with the official JavaScript SDK and the registered Rust host from one implementation revision. The SDK ships with Studio. Prepare the separate worker on each machine. The catalog checks for an executable without starting one. The runtime validates protocol 4 on each run. For a release review, [compare the registered version and implementation](TESTING.md#checking-the-lese-version) with the bundled manifest.

In **Lese control**, the version next to the saved World identifies the bundled SDK. The catalog exposes it as `runtime.sdkVersion`. Studio 0.4.8 and worker protocol 4 have separate version numbers. An explicit `VIENTO_LESELANG_WORKER` path overrides revision-based selection. Studio never assigns the SDK version to an unknown external executable.

The first run after switching from 0.5.1 needs the new worker. Keep the earlier cache directory if you still use an older Studio build. Run the preparation command below, then reopen **Lese control** and reload the catalog. If you have set a custom worker path, clear it to use the revision selected by Studio.

The [0.5.3 registration](https://github.com/Team-silvortex/leselang/blob/6c95868683adb6801d395b7c00cdc4ba7758d003/project/version.json) names [implementation `4bf946f7`](https://github.com/Team-silvortex/leselang/tree/4bf946f7304e55247e1cd7b174502834cfd5a697). The implementation's own version index still points to 0.5.2. Check out `4bf946f7304e55247e1cd7b174502834cfd5a697` for both builds. From the Studio repository, use a clean checkout and install dependencies explicitly on first use.

```sh
cargo +stable fetch --locked --manifest-path /absolute/path/to/leselang/hosts/registered/Cargo.toml
npm run leselang:prepare -- --source /absolute/path/to/leselang
```

The preparer validates the checkout root, exact SHA, tracked bytes, and untracked files. It builds `leselang-agent-worker` in a temporary directory with `cargo +stable build --locked --offline --profile lean`, rechecks source, then installs worker plus `receipt.json`. Failures clean temporary output. The receipt records source tree/content SHA-256, binary SHA-256, Rust version/digest, Cargo version, arguments, and platform. Reuse requires a matching receipt; mismatched installations are not overwritten.

Upstream `rust-toolchain.toml` pins **Rust 1.98.0**. Local verification used **1.95.0** through the explicitly installed `+stable` override. This is not a minimum-version declaration or automatic toolchain installation. Check installed stable and cached dependencies if compilation fails.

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

The [control session](../engine/leselang-control-session.mjs) binds a run to its operation scope, saved World revision, editor source token and input text. A read-only catalog or a read-only run cannot yield a proposal eligible for application, even if the editor becomes writable before the reply arrives. Two runs with identical input still have separate request identities.

**Apply proposal** consumes the review before the request goes out. A missing receipt, conflicting status values or a different proposal ID leaves the result unconfirmed. Check the saved project and reload the catalog before deciding what to do next. The [editor workflow evidence](test-results/editor-architecture/README.md) covers a real Rust worker and the existing publication path. Document draft recovery and ordinary Save remain local editor operations.

Catalog reads and runs use an independent [read slot](../engine/editor-reads.mjs). Editing the inputs, changing scope or cancelling a run retires the pending read. A late result cannot populate the next review. Apply has no cancellation signal. Once dispatched, it still needs a matching receipt.

The [navigation checks](test-results/navigation-architecture/README.md) exercise the console with the Rust worker. File selection, caret movement and draft focus remain local to the editor. The console retains the existing saved-source and diagnostic queries. This change adds no operation, grant or access to unsaved text.

The [project lifecycle](ARCHITECTURE.md#project-lifecycle-and-editor-views) includes the accepted catalog generation in the console's source identity. If a different workspace tries to replace a protected session, Studio retains the editor, suspends new console requests and invalidates the previous review. After the original workspace returns, read its catalog again before preparing a new proposal. A delayed capability probe cannot restore a revoked grant. The [lifecycle checks](test-results/lifecycle-architecture/README.md) cover this boundary and a real Rust worker run. Operation names, permissions and the Apply receipt contract are unchanged.

The [document coordinators](ARCHITECTURE.md#recovery-save-and-preview) preserve the console's existing source and busy checks. Local recovery, conflict decisions and unsaved scene previews remain editor actions. Lese still works through the same typed host operations and does not receive the draft or a force-save grant. The [document workflow run](test-results/document-coordination/README.md) includes the real Rust worker and one confirmed Apply.

[Directory search](ARCHITECTURE.md#document-directory-and-presentation), active tabs and the choice of cards are local editor state. Filtering rows does not narrow or extend a Lese grant. Typed operations continue to use the saved project and its revisions. The [catalog checks](test-results/document-catalog/README.md) include the Rust worker and one confirmed Apply.

The editor's [catalog retry](ARCHITECTURE.md#catalog-retry-and-recent-errors) repeats only the failed index read. Clearing recent errors affects the local display. Neither action runs a Lese program, replays Apply or changes a grant. The [diagnostic checks](test-results/editor-diagnostics/README.md) include the existing Rust worker flow.

[New and input modes](ARCHITECTURE.md#document-creation-and-input-modes) manage a local unsaved draft. Template reads, suggested filenames and switching between fields, paragraphs and source add no Lese operation or permission. Ordinary Save publishes through the existing document service. After saving, read the updated catalog and revisions before preparing a proposal. The [creation checks](test-results/editor-creation/README.md) cover the GUI and a separate confirmed Apply through the Rust worker.

[Opening a document](ARCHITECTURE.md#opening-an-existing-document) and reloading after a conflict are local editor actions. They add no Lese operation or permission. The console observes the current busy state and source token. A preview never grants access to an unsaved draft or authority to overwrite a file. The [source checks](test-results/editor-source/README.md) include a separate confirmed Apply through the Rust worker.

Cancelling a location lookup retires a local wait. It leaves the saved job, diagnostic indices and task grants unchanged. A checked reload or a confirmed creation updates the editor display without dispatching another command. The [navigation checks](test-results/editor-navigation/README.md) compare the returning report with the Rust worker’s saved task reads and verify the separate Apply flow.

[Scene draft handoff](ARCHITECTURE.md#scene-tools-and-the-source-editor) coordinates local editor actions. Applying a reviewed layout or transform changes the in-memory draft. A behavior script return ticket belongs to the current editor. Neither action grants Lese access to unsaved text or authorizes a write. The existing typed operations, grants, source revisions and explicit Apply remain in force. The [scene tool checks](test-results/editor-scene/README.md) include the separate Rust worker flow, denied reads, stale revisions and cancellation.

<a id="十六个宿主操作"></a>
<a id="the-16-host-operations"></a>
<a id="the-22-host-operations"></a>
<a id="the-23-saved-world-host-operations"></a>
<a id="the-26-saved-world-host-operations"></a>
<a id="the-27-saved-world-host-operations"></a>
<a id="the-29-saved-world-host-operations"></a>
## The 32 saved-World host operations

Execution profile is `lese.operations`. SDK operation definitions contain `name`, named `parameters`, `result`, and `capability`, without handlers or grants.

| Operation | Named parameters | Result |
| --- | --- | --- |
| `studio.world.summary` | None | `string`: bounded World JSON |
| `studio.project.capabilities.summary` | None | `string`: registered-plan counts, state and World/project provenance |
| `studio.project.capabilities.page` | `offset: integer` | `string_list`: at most 16 registered/requested capability IDs |
| `studio.project.capability.summary` | `capability: string` | `string`: provider, matched requests/diagnostics and scope; no host readiness claim |
| `studio.world.valid` | None | `boolean`: no saved error-level diagnostics |
| `studio.objects.page` | `search: string`, `type_ref: string`, `offset: integer` | `string_list`: object IDs; empty filters mean all |
| `studio.object.summary` | `object_id: string` | `string`: bounded object/provenance JSON |
| `studio.object.source_location` | `object_id: string`, `property_path: string` | `string`: saved JSON token range and complete World/object/source revisions; no source text |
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

The additional menu and scalar operations use `studio.world.read`:

| Operation | Named parameters | Result |
| --- | --- | --- |
| `studio.behavior.creation.menu.assemblies.page` | `scene_object_id: string`, `offset: integer` | `string_list`: containing assembly IDs |
| `studio.behavior.creation.menu.assembly.summary` | `scene_object_id: string`, `assembly_object_id: string` | `string`: assembly metadata, scene provenance and member count |
| `studio.behavior.creation.menu.members.page` | `scene_object_id: string`, `assembly_object_id: string`, `offset: integer` | `string_list`: saved member-scene IDs |
| `studio.behavior.creation.menu.member.summary` | `scene_object_id: string`, `assembly_object_id: string`, `member_scene_id: string` | `string`: exact member identity/name/source and assembly/scene provenance |
| `studio.behavior.creation.menu.set_target` | `scene_object_id`, `assembly_object_id`, `parameters`, `item_id`, `target_scene_id`: all `string` | `string`: complete parameter JSON with one existing navigation target replaced |
| `studio.behavior.creation.menu.append` | `scene_object_id`, `assembly_object_id`, `parameters`, `item_id`, `label`, `command`, `target_scene_id`: all `string` | `string`: complete parameter JSON with one navigation item appended |
| `studio.behavior.creation.menu.set_values` | `scene_object_id: string`, `assembly_object_id: string`, `parameters: string`, `item_id: string`, `values_json: string` | `string`: complete parameters with one retry/restart values object edited |
| `studio.behavior.creation.parameters.set` | `scene_object_id`, `parameters`, `parameter`, `value_type`, `value`: all `string` | `string`: complete parameter JSON with one typed scalar inserted or updated |
| `studio.behavior.creation.parameters.remove` | `scene_object_id`, `parameters`, `parameter`: all `string` | `string`: complete parameter JSON with one named scalar removed |

All reads/pure fills require `studio.world.read`. Field proposals require `studio.property.propose`; first behavior requires `studio.behavior.propose`; first physics requires `studio.physics2d.propose`. Proposal grants require explicit request opt-in and host policy. Signatures, types, and grants are checked for the whole program, including cold branches, before any callback. Programs cannot grant themselves permission.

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

## Create animation tracks

In **Lese control → Animation creation**, start with the saved scene ID and review its registered document types and instance IDs. The independent `animation-create` scope leaves the default World catalog unchanged. Four reads use the saved World. The fifth operation requires `studio.animation.propose` and explicit proposal access. It prepares a review without changing files.

| Operation | Arguments | Result |
| --- | --- | --- |
| `studio.animation.creation.summary` | `scene_object_id: string` | JSON string with World and scene revisions, document root, counts and any saved animation identity |
| `studio.animation.creation.types.page` | `scene_object_id: string`, `offset: integer` | JSON rows of existing document types |
| `studio.animation.creation.targets.page` | Same | JSON rows with instance ID, definition ID, name and source path |
| `studio.animation.creation.tracks.page` | Same | JSON rows of saved tracks with ID, target, property, interpolation and key count |
| `studio.animation.propose_create` | `scene_object_id`, `document_type`, `source_path`, `settings` as strings | One reviewed `animation.create` proposal for a scene without an animation |

```lese
fn main(scene: string, doc: string, path: string, settings: string) =
  studio.animation.propose_create(scene_object_id: scene, document_type: doc, source_path: path, settings: settings)
```

Pass `settings` as a single UTF-8 JSON string of at most 4096 bytes. Substitute the actual saved instance IDs from the target page. Choose an existing document type and an unused path in the document root, for example `documents/animations/crystals.json` when that root is `documents`.

```json
{
  "durationSeconds": 2,
  "loop": true,
  "tracks": [
    { "instanceId": "<crystal 1 ID>", "property": "rotation2d", "endValue": 360 },
    { "instanceId": "<crystal 2 ID>", "property": "rotation2d", "endValue": 360 }
  ]
}
```

The ordered list accepts 1–32 distinct instance/property pairs within the byte limit. Use numbers for `rotation2d` and `opacity`, and two numbers in an array for `offset2d` and `scale2d`. The host allocates track and document IDs. Check the JSON, scene and both reciprocal relationships before applying. This uses the same planner, Rust validation and three-file save as [first creation in the form](SCENE_ANIMATION.md#add-animation-to-a-scene-for-the-first-time).

```sh
node scripts/leselang.mjs --root "$project" --scope animation-create --catalog
node scripts/leselang.mjs --root "$project" --scope animation-create \
  --source "$script" --allow-proposals --expected-revision "$world_revision" \
  --arg scene="$scene" --arg doc="$type" --arg path="$path" --arg settings="$settings"
```

The CLI emits an apply request for separate review. In the editor, explicitly approve the proposal once. A changed scene, missing grant or cancelled review blocks dispatch. When the outcome is unknown after dispatch, inspect the saved animation and its registrations before taking further action. Re-run the track page to confirm the order and targets. See [editor and native VM evidence](test-results/animation-first-tracks/README.md).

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

## First-create generic scalar parameters

The `studio.behavior.creation.parameters.set` and `.remove` operations share the same pure edits as the [typed first-create form](SCENE_BEHAVIORS.md#configure-parameters-during-first-creation). They require the existing `behaviorCreation` port and validate the saved scene/creation context against the frozen World. No recognized script parameter interface is required.

```lese
fn main(scene: string, parameters: string) = studio.behavior.creation.parameters.set(scene_object_id: scene, parameters: parameters, parameter: "score_goal", value_type: "number", value: "1")
```

`value_type` is `string`, `number` or `boolean`; `value` is always a String. Numbers must be complete finite JSON numbers with safe integer values; booleans use exactly `"true"` or `"false"`. Text is decoded text, not another JSON-encoded literal. Set inserts or updates one key; remove of a missing key and same-type equal values return the exact original source. Existing `-0` and `0` compare equal without changing their spelling. Duplicate/reserved/invalid keys, nested/null values and limits reject rather than rewrite input. New-helper names require a complete identifier match, including no terminal line separator; the older global author validator has not been broadened by this slice.

All inputs and complete output remain bounded by the existing 4096-byte VM String limit; overflow rejects without truncation. BOM, existing line endings and untouched sibling token spellings remain. Both operations have effect `pure` under `studio.world.read`: they create no proposal, write no author data and do not save or execute the behavior. A caller can use the result in complete JSON for the existing separately granted `behavior.propose_create` → review → explicit apply workflow. That scalar slice preserved its preceding 27 operations, two publishers, three independent task reads, worker/profile and formats. It used 29 of 32 slots; the first-physics slice below now uses all 32, so further expansion needs deliberate scope/profile design. See [scoped acceptance](test-results/behavior-scalar-authoring/README.md).

The earlier [blank-template collection task](FIRST_2D_COLLECTION.md) exercised those existing operations for complete retry/controller/zone parameter fragments, plus saved instance/object reads. GUI and VM compare pure results over the same saved context; GUI alone performs the authoring writes. That integration added no operation, grant, writer, format or worker change. Physics publication was then a gap, now addressed by the first-physics slice below; input-map and assembly publication remain gaps. Reading their saved identities is not automatic creation. See [scoped evidence](test-results/from-blank-collect/README.md).

## First-create menu catalogs and pure edits

The `set_values` operation accepts an explicit JSON object of state overrides for one existing retry/restart item. It preserves other decoded menu tokens and enclosing parameter tokens outside `items_json`, uses the same strict domain as the typed GUI and returns the complete outer parameter string within 4 KiB. Equal values preserve original spelling; missing empty values remain omitted. Invalid keys/types/Unicode/duplicates/budgets, stale references, cancellation or unavailable grants/ports reject without a proposal or author write. State values take effect only after the ordinary behavior publisher and a fresh build/run; they are not persistent game saves.

Read assembly IDs, then one assembly summary/member page and one member summary as needed. The host uses the existing saved scene/assembly/input reference service, validates every reference against the frozen World, and caches directories by scene and explicit assembly. No first assembly or member is selected implicitly. Paging avoids returning all names in a single scalar; oversized complete summaries fail without truncation.

Both menu edits use the same [first-create helper](SCENE_BEHAVIORS.md#connect-menu-targets-during-first-creation). The complete parameters must already contain String `items_json` and `display_mode: "scene"`; target must be another saved member. `set_target` preserves existing command, label and retry values; `append` accepts only `scene`/`retry`, appends without reordering, and gives a new retry explicit empty values. Paused menus are outside this convenience operation.

```leselang
fn main(scene: string, assembly: string, parameters: string, target: string) =
  studio.behavior.creation.menu.append(
    scene_object_id: scene, assembly_object_id: assembly,
    parameters: parameters, item_id: "start", label: "Start game",
    command: "retry", target_scene_id: target)
```

The result is complete parameter JSON, never a proposal or author write. Both input/output have the existing 4096-byte bound; other raw source is retained. Callers may put the result in an explicit complete behavior declaration, then separately use the existing `behavior.propose_create` review/apply path. No new proposal capability, publisher, runtime/author format or engine tool is introduced. Missing reference ports report `behavior_references_unavailable` independently of runtime/proposal readiness. [Acceptance](test-results/scene-behavior-create-menu/README.md) distinguishes the real GUI author task, native VM and actual engine checks.

## Film episode scope

Select **Film episodes (read-only)** in Lese control. Discover the registry with `node scripts/leselang.mjs --root <workspace> --scope film --catalog` or `GET /api/leselang?scope=film`. Use the same CLI scope with `--source <program.lese> --expected-revision <revision>`. HTTP runs carry `scope` set to `film`, `expectedWorldId` and `expectedRevision`. Grant `studio.world.read` and omit `allowProposals`. Reads use saved documents and check their revisions. Restart after a conflict.

Every operation has the prefix `studio.film.`. Use the object ID from the directory, independent of the author label such as `EP01`. Offsets, frame values, frame rate components, gain percentages and fade lengths are integers. Offsets and frames start at zero. Audio and layer frame values, box percentages, font sizes and opacity are integers. The mute and backdrop flags are boolean. Other arguments are strings.

| Operation and arguments | Result |
| --- | --- |
| `episodes.page(offset)` | List of saved episode object IDs |
| `episode.summary(episode_object_id)` | JSON string with source revision, episode identity, dimensions, estimate, budget and counts |
| `episode.diagnostics(episode_object_id, offset)` | List of JSON strings containing issue code and field path |
| `shots.page(episode_object_id, offset)` | Shot IDs in saved order |
| `shot.summary(episode_object_id, shot_id)` | JSON string with zero-based index, shot and its cues |
| `shot.move(episode_object_id, shot_id, direction)` | Pure preview of the complete source with one adjacent move, `up` or `down` |

The [timeline](FILM_TIMELINE.md) operations below also use `studio.film.`. Every call starts with `episode_object_id`. A blank `cut_id` selects the active version. Use the exact clip ID for editing, since several clips can share a shot ID.

| Operation and remaining arguments | Result |
| --- | --- |
| `cuts.page(offset)` | Saved version IDs in creation order |
| `cut.summary(cut_id)` | JSON with parent ID, active flag, time base, plan status, source revision, frame and clip counts, issues and cue counts when available |
| `cut.diagnostics(cut_id, offset)` | JSON issue strings with code and path, including plan errors when blocked |
| `clips.page(cut_id, offset)` | Clip IDs in sequence order |
| `clip.summary(cut_id, clip_id)` | JSON with the clip, shot and media identity, source range and timeline frames |
| `cut.create(numerator, denominator)` | Preview a new cut from the saved plan, including the first clip |
| `clip.trim(clip_id, source_in, source_out)` | Preview a half-open source frame range |
| `clip.move(clip_id, direction)` | Preview one adjacent move using `up` or `down` |
| `clip.replace(clip_id, asset_id)` | Preview a registered image or video replacement, or an empty ID for a placeholder |
| `clip.split(clip_id, at)` | Preview both parts at an absolute interior source frame |
| `cut.frame(cut_id, frame)` | JSON with cut revision context, shot and clip ID, source and sequence position, media identity and count of recorded cues active at that frame |
| `cut.audio.page(cut_id, frame, offset)` | JSON strings with cue, clip, kind, audio asset ID, recording offset and remaining seconds in the clip. Adjusted cues include their mix and the linear gain at the requested instant. |
| `cue.summary(cut_id, cue_id)` | Read the saved cue, recording, timing and effective mix, including defaults |
| `cue.mix(cue_id, gain_percent, muted, fade_in_ms, fade_out_ms)` | Preview one override against the latest cut. Returns the proposed version, parent, source revision and effective mix. |

The frame and audio page reads use the [sequence preview](FILM_TIMELINE.md#play-across-clips) model. Supply a zero-based integer `frame` strictly below `totalFrames`. A cue is active at its exact onset and excluded at its end. Results describe scheduled intent, independent of device availability or duration of the decoded file. Neither query moves the live playhead, starts audio or writes a file. Stale plans and unavailable clip references must be corrected first.

Independent audio operations also start with `episode_object_id`. Use `dialogue`, `music`, `ambient` or `foley` for `kind`. Audio clip IDs are local to a cut.

| Operation and remaining arguments | Result |
| --- | --- |
| `audio.page(cut_id, offset)` | Saved clips, including their asset revisions, mix, track mute and ranges inside the picture. Historical placements remain readable when media changes. |
| `audio.put(audio_clip_id, kind, asset_id, start_frame, source_in, source_out)` | Preview insertion with an empty clip ID or update an existing clip. The existing mix stays in place. Source out is exclusive. |
| `audio.mix(audio_clip_id, gain_percent, muted, fade_in_ms, fade_out_ms)` | Preview level, mute and fades for a saved clip with current media. |
| `audio.remove(audio_clip_id)` | Preview removal by ID. An empty lane disappears from the saved model. |
| `audio.mute(kind, muted)` | Preview muting or unmuting an occupied lane. |

`cut.summary` includes `audioClipCount`. `cut.audio.page` reports independent entries by `audioClipId` alongside shot-based entries by `cueId`. It includes muted entries with zero gain. The [four-cut example](test-results/film-audio-tracks/README.md) returns three sounds at frame 23. To preview adding music to the three-cut example, pass the saved episode object ID and the audio asset ID.

```lese
fn main(id: string, asset: string) = studio.film.audio.put(episode_object_id: id, audio_clip_id: "", kind: "music", asset_id: asset, start_frame: 16, source_in: 1, source_out: 9)
```

For a [recorded cue](FILM_TIMELINE.md#mix-a-sound-cue), pass its exact ID and use the same ranges as the editor. Both mix operations require a valid cut with current sources. This pure example previews the settings in the [third cut](test-results/film-mix/README.md) when run on the two-cut sample.

```lese
fn main(id: string) = studio.film.cue.mix(episode_object_id: id, cue_id: "C01", gain_percent: 50, muted: false, fade_in_ms: 100, fade_out_ms: 150)
```

The five picture previews return a bounded JSON summary and the affected clips. Each call starts from saved state. Previews do not accumulate or write a version. A stale plan requires regeneration. A blocked plan needs corrections before editing. The [timeline verification](test-results/film-timeline/README.md) compares these reads and previews to saved GUI edits.

Pages return `string_list` values with up to 64 entries. Scalar results have a 4096-byte limit. An oversized draft fails explicitly. The operation never returns a truncated replacement. The caller can inspect the order and preview a move. To change the file, use the [episode editor](FILM_SHORTS.md), review the draft and save normally. Film scope provides no grant for writing, exporting, reviewing or publishing. See [verification](test-results/film-shorts/README.md).

### Captions and compositing

Use `studio.film.` with `episode_object_id` first. Read a saved cut by ID or use an empty `cut_id` for the latest. Each edit previews a single change against the latest saved cut. Supply an empty `layer_id` to add text or media, or the existing ID to edit it without changing its kind. Use the [timeline editor](FILM_TIMELINE.md#add-captions-and-overlays) to apply and save.

| Operation and remaining arguments | Result |
| --- | --- |
| `layers.page(cut_id, offset)` | Read layers in back-to-front order with zero-based index, content, placement, timing, visible duration, source revision and media pins where applicable. |
| `layer.text(layer_id, kind, text, start_frame, end_frame)` | Preview a `caption` or `text` layer. The end frame is exclusive. |
| `layer.media(layer_id, kind, asset_id, start_frame, end_frame, source_in, fit)` | Preview an `image` or `video` with `contain` or `cover`. For images use source frame 0. An explicit media selection pins the registered revision. |
| `layer.place(layer_id, x, y, width, height, opacity)` | Preview a box in whole percentages from the top left of the canvas and opacity from 0 to 100. |
| `layer.style(layer_id, font_size, color, backdrop)` | Preview text in project pixels with a `#rrggbb` color and a boolean backdrop flag. |
| `layer.move(layer_id, direction)` | Preview a single step toward the `front` or `back` within the overlay stack. Captions remain above the stack. |
| `layer.remove(layer_id)` | Preview removal and return `removedLayerId`. |

`cut.summary.layerCount` counts all authored layers. `cut.frame` returns the active `layerCount` and ordered `layerIds`. A layer result that would exceed the 4,096-byte string limit omits the entire text field and reports `textOmitted` and `textLength` in UTF-16 code units. Each preview leaves the saved source and playhead unchanged.

In the [five-cut example](test-results/film-layers/README.md), this read returns the title, inset video, image and caption in that order, with three scheduled sounds.

```lese
fn main(id: string) = studio.film.cut.frame(episode_object_id: id, cut_id: "C005", frame: 23)
```

## Film motion scope

Choose **Film motion (read-only)**, use `node scripts/leselang.mjs --root <workspace> --scope film-motion --catalog` or request `GET /api/leselang?scope=film-motion`. Use the same saved World and revision rules as [Film episodes](#film-episode-scope), with `studio.world.read`. No operation applies, saves or plays the result. Each preview starts with the latest saved cut.

The 22-entry catalog shares eight reads with Film episodes. Use `episodes.page`, `cuts.page`, `cut.summary`, `cut.diagnostics`, `clips.page`, `clip.summary`, `layers.page` and `cut.frame` with the same arguments. Counts include `keyframeCount` and `transitionCount` in the cut summary. During a blend, `cut.frame` reports `transition` with the incoming clip, outgoing clip, outgoing source frame and progress. The picture and audio counts retain their original meanings.

All names below start with `studio.film.` and take `episode_object_id` first. Page offsets count entries. Keyframe offsets count frames from the layer start. Use an empty `cut_id` to select the latest saved version.

| Operation and remaining arguments | Result |
| --- | --- |
| `keyframes.page(cut_id, offset)` | Stored layer IDs, local offsets, rectangles, opacities and easing modes, ordered by layer ID and offset. |
| `transitions.page(cut_id, offset)` | Stored transitions in picture order. |
| `poses.page(cut_id, frame, offset)` | Active layers at an absolute timeline frame, back to front, with fractional percentages and media source frames. |
| `keyframe.linear(layer_id, offset, x, y, width, height, opacity)` | Preview a new or replacement point with linear interpolation. |
| `keyframe.smooth(layer_id, offset, x, y, width, height, opacity)` | Preview smoothstep easing into the point. |
| `keyframe.hold(layer_id, offset, x, y, width, height, opacity)` | Preview a discrete switch at the point. |
| `keyframe.remove(layer_id, offset)` | Preview removal of the exact point. |
| `transition.put(clip_id, kind, duration_frames, tail)` | Preview `dissolve` or `wipe` at an incoming clip. Set the preceding picture to `hold` or `continue`. |
| `transition.remove(clip_id)` | Preview restoring a hard cut. |
| `reviews.page(offset)` | Saved receipts in document order with zero-based indices, stage, cut ID, source revision, movie ID, digest and availability. |
| `review.compare(left_index, right_index)` | Two distinct saved receipt rows with `sameEdit` and `sameMovie` flags. |
| `delivery.plan()` | Latest saved decision and movie identities when eligible, otherwise a reason or a source conflict. |
| `render.plan()` | Latest saved cut ID, timeline fingerprint, source and World revisions, World ID, canvas size, rate, frame count, duration in seconds and asset count. |
| `render.status(job_id)` | Local job status, completed and total frames, cut ID, source revision, timeline fingerprint and available result metadata. |

In the [six-cut sample](test-results/film-motion/README.md) the following read returns four active layers at the midpoint of the dissolve. The CLI uses the same `--source`, `--arg` and `--expected-revision` options as the film scope.

```lese
fn main(id: string) = studio.film.poses.page(episode_object_id: id, cut_id: "C006", frame: 23, offset: 0)
```

To preview a different target for the title at sequence frame 24, use offset 8 because the title starts at frame 16. Complete the edit through [Keyframes and transitions](FILM_TIMELINE.md#animate-layers-and-transition-between-shots).

```lese
fn main(id: string) = studio.film.keyframe.smooth(episode_object_id: id, layer_id: "L002", offset: 8, x: 10, y: 2, width: 80, height: 18, opacity: 70)
```

### Inspect a render plan or job

With **Film motion (read-only)** selected, load **Inspect render plan**. Set `episode_object_id` to the registered episode UUID and run. For the [six-cut example](FILM_TIMELINE.md#render-an-mp4-on-linux), expect C006, 68 frames and 24 fps. The CLI can run this same query without a renderer. A plan checks the saved cut and registered references. The local renderer checks media bytes and decoding when the author starts a job.

```lese
fn main(episode_object_id: string) = studio.film.render.plan(episode_object_id: episode_object_id)
```

For a live check, leave the timeline open and copy the **Render job ID**. In a second tab on the same local editor, load **Check render job status**. Supply the episode UUID and that job ID. Run again to get a fresh observation.

```lese
fn main(episode_object_id: string, job_id: string) = studio.film.render.status(episode_object_id: episode_object_id, job_id: job_id)
```

Both operations return a bounded JSON string. The status can be `running`, `completed`, `cancelled` or `failed`. A completed job supplies `bytes` and `sha256`. A failed job may supply `errorCode`. Results omit filenames, paths and download links. Lese cannot start, cancel, release or download a movie. Stopping a Lese run stops only that query.

- A changed episode revision, cut, fingerprint or frame count blocks the old result with `film_render_conflict`. Refresh the catalog after a World revision conflict.
- An unknown, released or expired job, or one belonging to another episode, returns `leselang_directory_entry_missing`.
- Without a job service, including in the standalone Lese CLI, the catalog marks the status read unavailable with `film_render_status_unavailable`. Calling it reports `leselang_domain_unavailable`.

The Film catalog does not probe the local encoder. The Film motion catalog checks job status availability when requested. Within a run, timeline reads and edit previews share one captured episode per object. Progress is read live on every status call. Closing the job service revokes status access. Saved plan and delivery queries still work with rendering disabled. See the [module checks](test-results/film-architecture/README.md).

### Inspect reviews and delivery

Select **Film motion (read-only)**, then **List review receipts**, **Compare reviewed versions** or **Check delivery eligibility**. In [the restored seven-cut project](test-results/film-delivery/README.md), use the episode registration UUID `5b0ee832-c7fe-47ee-87fb-d19225634090`. Receipt indices start at zero. The storyboard receipt is index 0 and the two cut candidates have indices 1 and 2. The editor displays record numbers starting at 1.

```text
fn main(id: string) = studio.film.review.compare(episode_object_id: id, left_index: 1, right_index: 2)
```

`sameMovie` compares registered content hashes and `sameEdit` compares edit fingerprints. Identical video bytes can belong to different edits. A blank cut ID indicates a storyboard receipt or an edit that could not be matched to a retained cut. History omits movie names, local paths, notes and URLs.

`delivery.plan` returns `eligible: true` only for a saved master or later stage in a complete current review cycle. It returns the World and source revisions, cut and movie identities, decision and review count. An earlier stage returns `eligible: false`. Stale sources or an inconsistent chain can raise a conflict. These reads check registered identities. The editor and CLI validate actual file bytes during [package creation](FILM_SHORTS.md#deliver-a-saved-master). The three queries work without a rendering service and cannot import, sign off, export or publish a movie.

## Menu edit scope

In **Lese control**, choose **Menu editing (read-only)**. The console keeps a separate source and arguments draft per scope. Switching drops the previous report and proposal. The [menu editor](PROJECT_MENU.md#configure-character-recovery) and this scope share the directory and parameter rules.

Use `node scripts/leselang.mjs --root <workspace> --scope menu-edit --catalog` or `GET /api/leselang?scope=menu-edit`. A run uses `scope: "menu-edit"`, `expectedWorldId` and `expectedRevision`. The CLI reads the World identity at the selected root and accepts `--expected-revision`. These operations require `studio.world.read`. Omit `allowProposals`. The scope has no Apply operation.

The four menu operations below have prefix `studio.behavior.creation.menu.` and start with `scene_object_id` and `assembly_object_id`. Use the scene that owns the menu. All arguments are strings except the integer page offset.

| Operation | Remaining arguments | Result |
| --- | --- | --- |
| `recovery.page` | `member_scene_id`, `offset` | A `string_list` of eligible instance IDs for that member |
| `recovery.summary` | `member_scene_id`, `instance_id` | JSON string with `instanceId`, `name`, `courseBindingId`, `healthKey` and `maxHealth`. Unavailable capabilities have null fields. |
| `recover` | `parameters`, `item_id`, `instance_id`, `mode` | Complete parameters with `health`, `checkpoint` or `both` merged into the button's overrides |
| `move` | `parameters`, `item_id`, `direction` | Complete parameters after one adjacent move `up` or `down` |

```lese
fn main(scene: string, assembly: string, parameters: string, player: string) =
  studio.behavior.creation.menu.recover(
    scene_object_id: scene, assembly_object_id: assembly, parameters: parameters,
    item_id: "retry", instance_id: player, mode: "both")
```

Pass the returned parameter string to the next edit at the same revision. Review the final fragment through the normal behavior workflow. Neither edit saves author data. Invalid members, incompatible modes, moves beyond either end, stale revisions and oversized results fail without a proposal. See the [editor and native worker checks](test-results/menu-recovery-order/README.md).

### Edit a menu fragment

Studio 0.4.3 has nine `menu-edit` operations. Four of them work with both new and already saved behaviors. Open **Lese control → Menu editing (read-only)**, choose a button example and load it. Replace the empty scene and assembly IDs with saved IDs. You can use a local parameter fragment or copy the current one from a binding. Each program requires `studio.world.read` and the current World revision. Omit `allowProposals`.

All four calls start with the String arguments `scene_object_id`, `assembly_object_id`, `parameters` and `item_id`. The parameter string contains the full object, including its `display_mode` and the encoded `items_json` string. The result is the complete edited fragment. Each input and result string has a 4,096-byte limit.

| Operation | More String arguments | Effect in the returned text |
| --- | --- | --- |
| `studio.behavior.menu.set_label` | `label` | Replace the selected label and preserve the other properties |
| `studio.behavior.menu.append_action` | `label`, `command` | Append a new ID. Paused menus allow `resume` or `finish`. Scene menus allow `restart` with empty initial overrides or `finish` |
| `studio.behavior.menu.move` | `direction` | Move the whole item one row `up` or `down` |
| `studio.behavior.menu.remove` | None | Remove the selected item while keeping at least one |

For a paused menu with an existing Exit button and no `resume` ID, try the following program.

```lese
fn main(scene: string, assembly: string, draft: string) =
  studio.behavior.menu.append_action(
    scene_object_id: scene, assembly_object_id: assembly, parameters: draft,
    item_id: "resume", label: "Resume game", command: "resume")
```

Use the returned fragment for another operation at the same revision. The [button form](PROJECT_MENU.md#edit-button-text-and-actions) checks the same commands and saved members. The service rejects missing membership, repeated IDs, invalid mode, stale input and moves beyond an end. Opening a menu after its first save does not reopen creation authority. The caller owns its local draft and must use normal review and save. [See the editor, command-line and Rust VM checks](test-results/menu-buttons/README.md).

### Edit retry and restart values

Studio 0.4.3 provides `behavior-state` for the official Godot action retry and restart scripts. Open **Lese control → Retry and restart values (read-only)** or inspect the scope with `node scripts/leselang.mjs --root <workspace> --scope behavior-state --catalog`. Request the same catalog at `GET /api/leselang?scope=behavior-state`. Set `scope` to `behavior-state` and supply the current `expectedWorldId` and `expectedRevision` for every run. Omit `allowProposals` entirely.

All four operations take two strings. `source_object_id` identifies the saved registered script. `parameters` is the caller's complete local parameter fragment for one binding. Only the saved World read grant `studio.world.read` is needed. The service checks the script revision against the two exact starters, allowing a leading BOM and uniform LF or CRLF. It does not infer a script from its filename or trust a path supplied by the program. These calls do not prove that the fragment is already bound in the saved document.

| Operation | Additional string arguments | Returned string |
| --- | --- | --- |
| `studio.behavior.state_values.read` | None | Original decoded `state_values_json` text |
| `studio.behavior.state_values.set` | `key`, `value_type`, `value` | Complete parameters after setting one key |
| `studio.behavior.state_values.remove` | `key` | Complete parameters without this key, unchanged if absent |
| `studio.behavior.state_values.replace` | `values_json` | Complete parameters with exactly the requested set of values |

```lese
fn main(script: string, draft: string) =
  studio.behavior.state_values.set(
    source_object_id: script, parameters: draft,
    key: "health", value_type: "number", value: "3")
```

Use `number`, `boolean` or `string`. A boolean uses the literal text `true` or `false`. Use `{}` with `replace` to remove all overrides. Unchanged tokens, including escaped names and numeric spelling, remain intact. See [value limits](SCENE_BEHAVIORS.md#edit-retry-and-restart-values). The VM boundary also caps **each complete input or result string** at 4,096 UTF-8 bytes. A valid inner object can exceed this limit when embedded in a larger fragment.

The worker can read a saved dependency and return text. Only the parent author workflow can review and save that text. A stale World, denied read, cancelled run or unrecognized starter yields no usable edit. Re-read the World after a source change. Use [menu-edit](#menu-edit-scope) for button commands. [Editor and worker evidence](test-results/behavior-state/README.md) covers both action variants.

### Plan a saved checkpoint

The checkpoint planner uses the same saved character recovery directory as the menu helpers. Use the scene containing the course, even if it already has a behavior list. The three inputs are saved UUID strings. Use the current World revision and the `studio.world.read` grant.

```lese
fn main(s: string, a: string, p: string) = studio.behavior.checkpoint.plan(scene_object_id: s, assembly_object_id: a, instance_id: p)
```

The JSON string contains a `viento-checkpoint-plan` v1 with World and revision, scene and instance, course binding, starter ID, `parameters.course_binding_id`, two input rows, `inputsReady` and the proposed profile. Each action reports `missing`, `shared` or `ready`. The profile binds game, assembly, slot, content version and two keys. Reload after a source, input map or World change. No eligible saved course or a conflicting owner yields no usable plan.

This read requires the behavior reference service. It works independently of first-behavior creation. It grants no access to a player's files and cannot add bindings or start the game. Use [the editor](SECOND_2D_GAME.md#add-optional-checkpoint-saves) to review and save the binding. The separate [game-progress scope](GAME_PROGRESS.md#lese-read-scope) can inspect a slot only if the host binds it. [The acceptance record](test-results/checkpoint-progress/README.md) compares the downloaded profile with the Rust VM's result.

## Select or unlink an assembly input map

Use the **Assembly input map** console scope (`assembly-input`) with a saved, valid assembly. List the assemblies and maps first. Identify each by its registered UUID. An empty ID is an error. Unlinking requires its own operation.

| Operation under `studio.assembly.input` | Inputs | Result |
| --- | --- | --- |
| `assemblies.page` | `offset` | Valid assembly IDs, paths, versions and titles in saved order |
| `maps.page` | `offset` | Registered keyboard map IDs, paths and versions |
| `summary` | `assembly_object_id` | Current map or null, entry scene and member count |
| `preview` | `assembly_object_id`, `input_map_id` | Current and proposed identity, base revision, projected source digest and `impact` |
| `preview_clear` | `assembly_object_id` | Same comparison with a null destination |
| `changes.page` | `assembly_object_id`, `input_map_id`, `offset` | Changed actions and unresolved checkpoint shortcuts, with old and new keys |
| `clear_changes.page` | `assembly_object_id`, `offset` | Same rows for unlinking |
| `propose_set` | `assembly_object_id`, `input_map_id` | One review ID to link or switch the map |
| `propose_clear` | `assembly_object_id` | One review ID to unlink and return to assembly v1 |

The first seven operations use `studio.world.read`. Start paging at zero and advance by the number returned. Results are complete JSON strings within the VM scalar budget. The last two require the separate `studio.assembly.input.propose` grant. Changing the assembly, either map or the saved World invalidates previous approvals.

```lese
fn main(assembly_object_id: string, input_map_id: string) = studio.assembly.input.preview(assembly_object_id: assembly_object_id, input_map_id: input_map_id)
```

```sh
node scripts/leselang.mjs --root "$workspace" --scope assembly-input \
  --expected-revision "$world_revision" --source preview-link.lese \
  --arg "assembly_object_id=$assembly_id" --arg "input_map_id=$map_id"
```

The preview's `impact` reports `rowCount`, `changeCount`, `removedCount`, `changedReferences`, `unexaminedBindings`, `checkpointBindings` and `checkpoint`. A still-missing or shared checkpoint action remains visible even when `changed` is false. Page by returned length until `rowCount` is reached. Hold the same expected World revision across calls. One page may stop early at the 4096-byte budget.

```lese
fn main(assembly_object_id: string, input_map_id: string) = studio.assembly.input.changes.page(assembly_object_id: assembly_object_id, input_map_id: input_map_id, offset: 0)
```

Each row has `name`, `before`, `after`, `previousStatus`, `status`, `references`, `exclusive` and `changed`. A shared checkpoint key adds `sharedKeys` with the physical `key`, first competing `action` in map order and the number of `additional` actions. Read all current users with `studio.input_map.uses.page` in the separate input-map scope. `changedReferences` counts direct uses of changed actions. One conflict disables **both** checkpoint controls. A complete plan reports `ready`, `blocked` or `not-used`. An incomplete plan reports `unavailable` with null reference counts. Unrecognized scripts stay outside the count.

Use `propose_set` instead of `preview` for a proposal. Review the map paths, IDs, versions and both complete assembly sources. **Apply proposal** submits the ID once. The publisher uses the same versioned `assembly-save` as the [form](PROJECT_ASSEMBLY.md#change-a-saved-assembly-layout). The CLI with `--allow-proposals` returns `publisher: "project-build"` and the separate `assembly-save` request. CLI review does not apply it. Never send this request to World commands.

The scope cannot change scene membership or entry, author input files, edit unsaved drafts, launch a build or run a game. A failed confirmation after dispatch requires reopening the saved assembly before taking another action. [Selection checks](test-results/assembly-input/README.md) · [Comparison, CLI and repair checks](test-results/assembly-input-impact/README.md)

When a build warning selects a saved input map, use the [input-map console](#rebind-a-saved-input-key) to review one replacement. For a missing action, use [Add input action](#add-an-action-to-a-saved-layout). After a verified addition, key edit or complete assembly-map replacement, Studio reads back the saved source. A matching, clean repair session keeps **Review target again** for the original target. A later writer or changed draft prevents adoption. A confirmed save remains confirmed even if the display cannot refresh. Reopen the file before proposing anything else.

## Create a keyboard input map

The **input-map-create** scope starts from the saved project. In the console, choose **Create input map** and run the directory and key examples first. The map needs a new path under the returned document root and an existing document type. Choose the type from this project. A blank project may use `document` and a starter game may use `input`.

| Operation under `studio.input_map` | Inputs | Result |
| --- | --- | --- |
| `creation.summary` | None | Saved World ID, revision, document root, type and key counts |
| `creation.types.page` | `offset` | Document type records as JSON strings |
| `creation.keys.page` | `offset` | Portable physical key names |
| `creation.preview` | `document_type`, `source_path`, `actions_json` | Proposed identity, source digest, byte, action and binding counts and keys shared by multiple actions |
| `propose_create` | Same three strings | One review ID for a new registered document |

The first four operations require `studio.world.read`. Use unsigned offsets starting at zero and advance by the number of returned rows. Keep `actions_json` within the 4,096-byte string limit. Provide 1–64 actions with 1–16 distinct supported keys apiece. Actions may share a physical key. If the complete list is larger than the VM input budget, use the [input form](PROJECT_ASSEMBLY.md#project-keyboard-input-maps).

```lese
fn main(document_type: string, source_path: string, actions_json: string) = studio.input_map.creation.preview(document_type: document_type, source_path: source_path, actions_json: actions_json)
```

```sh
node scripts/leselang.mjs --root "$workspace" --scope input-map-create \
  --source preview.lese --expected-revision "$world_revision" \
  --arg "document_type=$type" --arg "source_path=$documents/inputs/alternate.json" \
  --arg 'actions_json=[{"name":"pause","keys":["KeyP"]},{"name":"restart_game","keys":["KeyT"]}]'
```

For a proposal, use `studio.input_map.propose_create` with the same arguments and opt in to `studio.input_map.creation.propose` (CLI `--allow-proposals`). The CLI returns a separate `object.create` request. In Studio, review the complete map, assigned document ID, registration path and record before **Apply proposal**. The host consumes the proposal once. Refresh after an uncertain outcome and check both paths before doing anything else.

Creation leaves every assembly unchanged. To use the saved ID, [select the map in the assembly](PROJECT_ASSEMBLY.md#project-keyboard-input-maps) and save that assembly separately. Rebuild before testing. [Browser and keyboard checks](test-results/input-map-creation/README.md) cover both creation paths.

## Add an action to a saved layout

Use **Add input action** (`input-map-action`) with the registered UUID of a saved keyboard map. Each program uses one snapshot of the saved World. With `studio.world.read`, ask for a free key or inspect the effect of an explicit choice. The built-in examples accept the following arguments.

| Operation under `studio.input_map.action` | String arguments | Outcome |
| --- | --- | --- |
| `suggest` | `object_id`, `action_name` | Map ID, source revision, action name, key and reason |
| `preview` | Same plus `key` | Source identity, zero-based append index, new source revision and overlap information |
| `propose_add` | Same as preview | One expiring review with the complete original and proposed source |

```lese
fn main(object_id: string, action_name: string) = studio.input_map.action.suggest(object_id: object_id, action_name: action_name)
```

The result is JSON in a string. A successful suggestion returns a physical key and a null reason. A null key means `already_present`, `no_free_key` or `map_full`. The last case includes the source byte limit. Suggestions prefer **S** for `save_checkpoint`, **C** for `continue_checkpoint`, then the first unused supported key. This checks the layout only. Review engine defaults and any direct script input separately.

```lese
fn main(object_id: string, action_name: string, key: string) = studio.input_map.action.preview(object_id: object_id, action_name: action_name, key: key)
```

Check `sharedActionCount` and `sharedWith` (first eight names in source order). If `checkpointOverlap` is true, choose a different key for the built-in checkpoint starter. Use [the key usage query](#rebind-a-saved-input-key) to page through all names. The full review lists every competing action. An explicit shared key is allowed in ordinary layouts.

```lese
fn main(object_id: string, action_name: string, key: string) = studio.input_map.action.propose_add(object_id: object_id, action_name: action_name, key: key)
```

Proposing requires a writable host, proposal opt-in and the separate `studio.input_map.action.propose` grant. The console applies only a reviewed proposal ID. The CLI with `--scope input-map-action --allow-proposals` returns an `input-action` publisher and an `applyRequest` containing project and source identities, both source revisions, action name and key. The host reconstructs one append under the ordinary document lock. Callers cannot supply replacement text, a path or a force flag. Existing actions, their key order and source spelling survive.

A changed source or World requires a new inspection. After dispatch, a lost or inconsistent receipt leaves the outcome unconfirmed. Read the saved map before taking further action. Studio never repeats the write automatically. A verified addition from a clean diagnostic session can [return to the same assembly](PROJECT_ASSEMBLY.md#repair-a-missing-checkpoint-action). See the [editor and real VM check](test-results/input-action-add/README.md).

## Add or remove a key on an existing action

Choose **Action key bindings** (`input-map-bindings`) and identify the registered, saved map and its action. Use [Add input action](#add-an-action-to-a-saved-layout) for a missing action and [Rebind a saved input key](#rebind-a-saved-input-key) for a direct replacement. The controls below change one binding at a time.

| Operation under `studio.input_map.binding` | String arguments | Result |
| --- | --- | --- |
| `inspect` | `object_id`, `action_name` | Saved identity, zero-based action index, ordered keys, `canRemove` and `remainingKeySlots` |
| `preview_add`, `preview_remove` | Same plus `key` | Original and proposed lists, index of the changed key, overlap details and both source revisions |
| `propose_add`, `propose_remove` | Same as preview | One expiring review containing both complete source versions |

```lese
fn main(object_id: string, action_name: string) = studio.input_map.binding.inspect(object_id: object_id, action_name: action_name)
```

For example, if `pause` uses `KeyP` and `KeyS`, check whether removing `KeyS` would let `save_checkpoint` use it exclusively.

```lese
fn main(object_id: string, action_name: string, key: string) = studio.input_map.binding.preview_remove(object_id: object_id, action_name: action_name, key: key)
```

Results are JSON strings. Compare `beforeKeys` with `keys`. `keyIndex` is zero-based. `sharedWith` lists up to eight other actions using this physical key. `sharedActionCount` gives the full count. A true `checkpointOverlap` means this key still conflicts with a checkpoint shortcut in the proposed layout. Run Build review to check other keys and active behaviors. The full review includes all competing owners.

```lese
fn main(object_id: string, action_name: string, key: string) = studio.input_map.binding.propose_remove(object_id: object_id, action_name: action_name, key: key)
```

The read and previews use `studio.world.read`. Proposals require opt-in, the binding publisher and `studio.input_map.binding.propose`. Map creation, action addition and replacement grants do not authorize these operations. The CLI with `--scope input-map-bindings --allow-proposals` returns the `input-binding` publisher with a typed `input-key-add` or `input-key-remove` request. Studio reconstructs the edit, checks the saved project, map and grant inside the document lock, and requires a matching receipt for the reviewed source. An expired or superseded proposal needs a new review. An unconfirmed application is never replayed.

Duplicate keys, removal of an absent or sole key, unknown actions, more than 16 keys or a result above the input-map byte limit fail before publication. The [verified example](test-results/input-key-bindings/README.md) removes a conflict, reopens the result and adds a second continue key. It checks both keys in fresh game processes.

## Rebind a saved input key

Use the **input-map** scope when the action already exists and the player should use a different physical key. Save the source first. Choose the registered map ID, not the game assembly ID. In the [blank game](FIRST_2D_GAME.md#connect-the-input-map-and-project-assembly), the action is `restart_game`. The behavior and assembly continue to refer to the same action and map.

| Operation under `studio.input_map` | Inputs | Result |
| --- | --- | --- |
| `actions.page` | `object_id`, `offset` | Action names in source order |
| `keys` | `object_id`, `action_name` | Physical key names in binding order |
| `uses.page` | `object_id`, `key`, `offset` | Actions using that key, including the current action if already bound |
| `preview_rebind` | `object_id`, `action_name`, `old_key`, `new_key` | JSON with the replacement keys, source range, input and projected digests, field availability and shared-key summary |
| `propose_rebind` | Same four strings | A proposal ID for one ordinary `property.set`, subject to a separate review and Apply |

The first four require `studio.world.read`. Offsets are unsigned and start at zero. Advance by the returned count until the page is empty. Preview has no side effect. `mapped: false` means the editor can describe the change but the publisher cannot identify exactly one editable field. Use the [input-map editor](PROJECT_ASSEMBLY.md#replace-a-key) in that case. Preview lists up to eight other action names. Check `sharedActionCount` and use `uses.page` for the complete list. Sharing across actions is legal.

```lese
fn main(object_id: string) = studio.input_map.preview_rebind(object_id: object_id, action_name: "restart_game", old_key: "KeyR", new_key: "KeyT")
```

Run this program with `--root "$workspace" --scope input-map --source preview.lese --arg "object_id=$map_id"`. To request a proposal, change the operation to `propose_rebind` and explicitly allow proposals (`studio.input_map.propose`, CLI `--allow-proposals`). The CLI returns a review request without changing the file. In Studio, inspect the action, keys, conflicts, source position and revisions before applying. A changed World invalidates the proposal. A lost or contradictory receipt has an unknown outcome. Reload and inspect saved state before considering a new proposal. Studio does not retry the original approval.

The host checks the registered map, original key token, field identity, source revision and projected digest against the ordinary World command. Revision checks cover the World, object and source. Replacing the only key, or one of 16, works without an invalid intermediate map. Replacements cannot repeat a key in the same action. This scope cannot rename actions, change key counts, create a document, edit an assembly or start a build. The default World registry is unchanged. See the [editor and runtime checks](test-results/input-rebind/README.md).

## First physics creation

The first-physics slice appends three operations without changing the existing worker, SDK, profile, source formats or the preceding 29 signatures/grants:

| Operation | Named parameters | Result / effect |
| --- | --- | --- |
| `studio.physics2d.creation.summary` | `scene_object_id: string` | `string`: saved creation status, provenance and counts; read |
| `studio.physics2d.creation.targets.page` | `scene_object_id: string`, `offset: integer` | `string_list`: complete target JSON strings (`instanceId`, `objectId`, `name`, `sourcePath`); read |
| `studio.physics2d.propose_create` | `scene_object_id`, `document_type`, `source_path`, `content`: all `string` | `string`: one complete physics creation proposal ID; propose |

The two reads use `studio.world.read`; publication uses the distinct `studio.physics2d.propose` capability, request `allowProposals` and host proposal policy. Directory readiness reports `physics2d_creation_unavailable` independently. GUI, CLI and VM share the saved creation service and `physics2d.create` command. No identities are inferred from labels: the proposal allocator owns the document UUID and the caller supplies explicit unique body/instance IDs in complete source.

The ordinary domain preview validates all bodies/target membership, source paths, source/object/World revisions and both relationships. VM exit, grant and saved-state verification must pass before a proposal appears. **Lese control** displays complete JSON and both registration changes; only a separate host apply of its ID publishes the same recoverable three-file transaction as GUI Save. No program-callable apply exists. The one-proposal-per-run limit covers property, behavior and physics together; an unknown apply consumes the proposal and must be checked by rereading.

Existing 4 KiB String/aggregate budgets remain. Pages retain original target order and reject oversized complete entries/results rather than truncating them. A valid 128-body GUI source may exceed the VM source/result budget; a large-scene batch publisher is not implemented. Complete first-create JSON can include `characterMotion`, `oneWay` and either axis of `platformMotion`. A platformer character needs explicit `collisionResponse: "slide"` in this JSON. Existing physics editing and wider engine automation remain unmapped. The SDK's fixed 32-operation saved-World registry is now full; task reads keep their own separate scope. See [authoring guide](SCENE_PHYSICS2D.md#lese-first-creation) and [scoped acceptance](test-results/scene-physics2d-multibody-creation/README.md).

Source 0.3.9 extends `studio.physics2d.creation.summary` without allocating another World operation. `featureVersions` maps `collisionResponse`, `characterMotion`, `oneWay`, `horizontal` and `vertical` to their first supported document versions (2–6). On a saved manifest, `manifest.schemaVersion` records the actual format. `manifest.motionCounts` counts bodies with gravity, one-way collision, horizontal travel and vertical travel. A one-way moving box contributes to two counts. These fields describe data formats. Check backend support separately in the project plan.

For example, pass the saved scene UUID as `scene`.

```lese
fn main(scene: string) = studio.physics2d.creation.summary(scene_object_id: scene)
```

In [Sky Crossing](SCENE_PHYSICS2D.md#build-a-crossing-from-blank), schema 6 has counts `{"characterMotion":1,"oneWay":1,"horizontal":1,"vertical":1}`. The host checks the saved source digest before reporting counts. If the extended summary exceeds 4,096 UTF-8 bytes, it omits all new fields together and returns the complete original summary if that fits. Treat missing counts as unknown. A result that still exceeds the limit fails explicitly. [Browser and native worker verification](test-results/from-blank-platformer/README.md) covers creation, exact readback and the scope limits.

### Platformer course parameters

Before the first behavior save, read `studio.behavior.creation.instance.summary` and `studio.behavior.creation.source.summary` for the chosen character and the saved [course starter](SCENE_BEHAVIORS.md#author-a-platformer-course). The saved script revision and ten defaults identify the editable interface. Supply the complete draft parameter fragment as the second argument.

```lese
fn main(scene: string, parameters: string) = studio.behavior.creation.parameters.set(scene_object_id: scene, parameters: parameters, parameter: "spawn_x", value_type: "number", value: "296")
```

The returned fragment preserves the other fields. Recheck the whole binding before proposing `studio.behavior.propose_create`. Apply remains an explicit host action with its own grant and revision checks. After saving, use `studio.object.summary` and `studio.object.source_location` on the behavior document. In the [recorded example](test-results/platformer-course/README.md), `/bindings/0/instanceId`, `/bindings/0/implementation/sourceObjectId` and `/bindings/0/parameters/spawn_x` resolve to the exact saved literals. Use the actual binding index for other projects.

This workflow uses existing operations and permissions. The worker reads saved author data and prepares edits. Godot owns the live player, session checkpoint and scene transitions.

### Character health parameters

Use the [same first-binding flow](#platformer-course-parameters) with the saved `godot-character-health` script. Check the selected instance and source revision, fill the six declared defaults and edit the draft. For a two-point character the worker call is

```lese
fn main(scene: string, parameters: string) = studio.behavior.creation.parameters.set(scene_object_id: scene, parameters: parameters, parameter: "max_health", value_type: "number", value: "2")
```

Review the result before proposing creation. After an explicit apply, check the saved instance, script and each parameter via `studio.object.source_location`. The [native worker test](test-results/character-health/README.md) verifies the same behavior bytes as the browser, refuses changed script revisions and revoked grants, and leaves a cancelled proposal unwritten. That check covers the health binding. The [complete editor run](test-results/full-blank-platformer/README.md) independently recreated all seven bindings. Lese matched 19 parameter changes, one menu addition and one retry state edit. The restored project also verified the saved assembly selection and four task summaries. The editor performed the writes. Live health, sound and animation remain Godot operations. No new control operation or permission is required.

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

In the saved-read backend, first-create menu inspection starts its creation-context and member-directory reads concurrently through the host-owned [saved-read group](WORLD_PROJECTION.md#backend-saved-read-ownership). Both results are checked against the frozen World; cancellation is checked before use and creation errors keep precedence. Completed captures are never reused by a later request. Native acceptance counts three physical captures for a one-directory menu run rather than four: entry, one shared domain capture and final verification. CLI also retains its independent expected-revision read. That backend scheduling slice preserved its then-current twenty-two operation signatures/grants, both proposal publishers and explicit apply. See [scoped evidence](test-results/world-snapshot-backend/README.md); this backend scheduling change introduces no Lese operation or runtime/worker upgrade.

One program may prepare **one proposal total** across property, behavior and physics creation types. A second proposal, later source failure, abnormal exit, invalid receipt/trailing output, cancellation, revoked permission, or revision change prevents publication. There is no program-callable `apply` operation.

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

The GUI's [source-layout worker](ARCHITECTURE.md#asynchronous-source-worker) moves only existing stateless Rust source inspection/patching to a browser Worker. Lese continues to execute through its independent native Rust VM and existing saved-state/domain ports. That slice preserved its then-current **22 operation signatures, grants and proposal publishers**: a computation's execution location creates no new semantic operation or permission. Source-layout editing remains an explicit unmapped GUI workflow; this slice does not expose DOM calls, add a generic RPC or map layout/Save through Lese. Execution and authoring verification belong in the separate [source-worker record](test-results/scene-source-worker/README.md); moving GUI computation alone establishes no additional VM capability.

The [preview-image leases](ARCHITECTURE.md#scene-preview-image-ownership) likewise change resource ownership inside existing GUI handoffs. Preview, temporary handoff and editor share read-only drawables from one exact captured preview; lease identity conveys no author permission. No semantic command, job or author write is added, so that slice preserved its then-current **22 signatures, grants and proposal publishers**. Existing saved/source/recipe layout editing remains explicitly unmapped through Lese. Real VM acceptance continues through the existing domain ports; [image-resource evidence](test-results/scene-preview-image-resources/README.md) does not imply new automation coverage.

Local routes are `GET /api/leselang`, `POST /api/leselang/run`, and `POST /api/leselang/apply`, using existing session/authentication/request checks. Run includes source, string arguments, `expectedWorldId`, `expectedRevision`, and optional `allowProposals`. HTTP never exposes full worker paths or accepts an executable.

Catalog retains SDK `operations`, `world`, `canPropose`, and budgets, and adds:

| Metadata | Meaning |
| --- | --- |
| `runtime` | Required `id`, `profile: lese.operations`, `available`. Optional `protocolVersion`, `sdkVersion` and `reason`. The default adapter is `native-worker` and omits local paths. |
| `control.operations` | `name`, `effect: read/pure/propose`, availability/reasons; only proposal operations name their existing World command |
| `control.proposals` | Explicit opt-in, one per program, `programApply: false` |
| `control.apply` | ID-only explicit single dispatch; unknown outcome requires refresh/verification |

Carrier `runtime.protocolVersion` is optional; native uses 4. The compatibility top-level field copies it or is `null`. Worker4 is not a universal domain protocol. The separate [control manifest](../engine/leselang-control-manifest.mjs) uses schema 1, incremental coverage, saved-world snapshots, without adding fields to strict SDK operation signatures.

Unavailable reasons may combine `runtime_unavailable`, `behavior_creation_unavailable`, `animation_directory_unavailable`, `behavior_references_unavailable`, and `proposal_policy_denied`. Catalog availability describes host readiness at read time, not program grants. Dispatch still checks opt-in, permissions, revisions, and domain rules. Catalogs grant no model process/filesystem access.

Boot-only `org.viento.leselang-control` supplies `workbench.leselang` and depends on document/World modules. Module enabled, host support, worker availability, and write policy are separate; there is no new dynamic-plugin/hot-unload mechanism.

`engine/leselang-control.mjs` owns portable data contracts; the manifest owns effects/readiness; `scripts/lib/leselang-service.mjs` owns snapshots/grants/domain callbacks/proposals. The UI owns program drafts and explicit review gestures. Trusted host injection supplies runtime `describe()` and `createHost(options)`. [Native adapter](../scripts/lib/leselang-runtime.mjs) owns discovery, worker 4/absolute-path validation, and official Node operation-host creation. Requests/models cannot inject it. Service use of `node:crypto`/`node:util` means extraction alone does not make it a browser service.

The execution-boundary change included in 0.3.3 passed [130 targeted tests](test-results/leselang-execution-adaptation/README.md), including real VM/CLI, late disposal, grants, and apply; that report is not an installer/platform claim.

<a id="wasm-接入的实际边界"></a>
### WASM compatibility boundary

The [SDK source](https://github.com/Team-silvortex/leselang/blob/4bf946f7304e55247e1cd7b174502834cfd5a697/packages/javascript/src/wasm/index.ts) includes a WebAssembly transport. Studio loads only the Node operation host. The [vendored SDK](../scripts/vendor/leselang/README.md) includes 39 unmodified runtime modules, the MIT license and input/output hashes. TypeScript 5.9.3 builds the SDK. It adds no npm runtime dependency.

| Boundary | Active Studio adapter | SDK WebAssembly entry |
| --- | --- | --- |
| Contract | `lese.operations` on worker protocol 4 | Registered tasks with start schema 3 |
| Host entry | `createNodeOperationHost` with the typed operation registry | `createWasmTransport(module, { semantics })` |
| Execution | External Rust compiler and VM | Requires a separately built registered module and browser JSPI |

Studio does not bundle or run a Lese WebAssembly VM. Its separate Rust editing core already uses WebAssembly. A future Lese transport needs equivalent operation semantics, cancellation, budgets, grant checks and verified results on each supported host.

### Diagnose a Lese program

Run a draft from **Lese control**. With the worker in the pinned cache, the Node adapter requests compiler diagnostics v2. For an unknown operation or a type mismatch, the console selects the affected source range and keeps the draft. The same error in CLI or HTTP retains the `leselang_execution_failed` envelope. Its first diagnostic gives a half-open `span` in UTF-8 bytes and a half-open `utf16` range in code units. Both start at zero. Parser and control limits may provide a reason without a source range. Replacing a draft or cancelling a run retires its selection.

A manually specified worker keeps the original protocol 4 request because its release is unknown. There is no retry with another worker. A compile failure publishes no proposal. See the [Linux verification](test-results/leselang-0.5.3/README.md) for the control panel, saved-source conflict and worker evidence.

<a id="ai-助手的渐进接入"></a>
## Incremental assistant integration

Studio 0.4.4 adds an [assistant dialog](LESE_HARNESS.md#chat-with-the-built-in-assistant) with its own permission boundary. The [editor and CLI check](test-results/lese-harness/assistant.md) covers real Rust VM verification. The saved-World console, its operation count and its proposal grants stay unchanged.

| Visit | Required authority | Received data | Result |
| --- | --- | --- | --- |
| `assistant-reply` | Host `canReply`, per-turn `allowReply`, capability `studio.assistant.reply` | Goal and optional single quote. No file or World identity. | `studio.assistant.reply(text: string) → string` seals one bounded text answer. No proposal ID or apply operation. |
| `workload-draft` | Host `canFill` and turn `allowDraft`. Optional `canBindInputs` and `localInputs` | Selected descriptors and goal for the driver. Current values only as optional local VM arguments. | `studio.workload.fill` seals one ordered set of suggestions. With local inputs, `studio.workload.keep` can return a reason to leave the draft alone. |
| `property-draft` | Existing host and selection checks, `allowDraft`, optional one-read grant | Goal, field type, optional quote and optionally one saved value | Verified decision for one revision. Only the author can hand its value to the editor. |

`POST /api/leselang/run` with `scope: "assistant-reply"` accepts `step: "inspect"` or `step: "check"`, `allowReply: true` and a `source` string only for `check`. Both check live permission. The inspector reports its one operation, then checks a program in a fresh worker visit. A successful check returns `status: "verified"`, `action: "answer"` and `text`. Missing authority, an unavailable worker, invalid programs or receipts and cancellation cannot create a draft. The [CLI example](LESE_HARNESS.md#try-a-discussion-from-the-cli) uses the same inspector. No Lese program can configure the provider.

Each dialog turn starts with new grants and may quote only one local exchange. A quote contributes plain text. It conveys no read, write or recovery rights. The dialog retires pending work on dismissal or owner replacement and consumes a field offer before rechecking the origin. A late return has no authority. The [opt-in desktop driver](LESE_HARNESS.md#attach-a-private-desktop-driver) keeps its own in-flight request until settlement. The default entry never sends a paid request.

The [field suggestion harness](LESE_HARNESS.md#typed-operations-and-permissions) creates a separate `property-draft` registry with three basic operations and one optional read. The HTTP editor and CLI share the same local inspector. The driver receives a bounded action card. Only an explicit author action can take a suggestion into the active draft. The [local checks](test-results/lese-harness/README.md) cover revision changes and manual intervention across requests. The [live comparison](test-results/lese-harness/responses.md) covers a Node host on synthetic projects. A stopped reply can report validated token counts but cannot run a program, activate compiler repair or publish a change. The host controls credentials and provider selection outside the VM. All existing signatures and grants are unchanged.

For the [single-field author workflow](LESE_HARNESS.md#edit-a-title-a-description-or-a-switch), the card describes the two valid boolean strings. A rejected manual program can be corrected locally with fresh grants. The same `studio.draft.replace` signature covers text, numbers and switches. Reset, restore and undo belong to the editor. The model receives no inverse command, save authority or new operation. [The browser run](test-results/lese-harness/authoring.md) checks the boundary with the local Rust worker.

Ordinary `property.set` proposals now compare the apply response with the reviewed command and re-read the same saved field. An uncertain result consumes the ID. Do a new saved-World read before deciding how to proceed.

The existing-behavior [script continuation](SCENE_BEHAVIORS.md#create-a-script-and-return-to-an-existing-behavior-draft) retains unsaved source/form state while using ordinary script saving and explicit return. This is an in-memory GUI coordination change, not a new domain operation or DOM-facing Lese command. That slice preserved its original 16 signatures, grants, saved-state revisions and field publishers. Existing-behavior editing and script creation are still explicit control gaps in the coverage table; the new GUI route does not claim to map them. Ordinary workflow validation is recorded in [its dedicated evidence](test-results/scene-existing-script-return/README.md).


The [assembly and input-map workflow](PROJECT_ASSEMBLY.md#create-an-input-map-and-return-to-an-assembly-draft) keeps the return ticket and both drafts in Studio. The return panel receives an editor token and readiness flags. Saving the map and saving the assembly remain separate author decisions. These local steps introduce no new Lese operation, grant or publisher. The [round-trip checks](test-results/editor-input-map/README.md) exercise the existing Rust VM against the saved file.

Lese can discover an ordinarily saved map through `studio.objects.page`, inspect its registered identity/source revision with `studio.object.summary`, and locate `/actions` with `studio.object.source_location`. These calls observe saved state. The [creation scope](#create-a-keyboard-input-map) can independently propose a new registered map. The real Rust VM comparison checks those identities and ranges after ordinary document Save and keeps existing menu pure-fill behavior separate. The separate [input-map scope](#rebind-a-saved-input-key) adds one reviewed replacement for an existing key. [Assembly map selection](#select-or-unlink-an-assembly-input-map) works on a valid saved assembly. The open assembly draft and return ticket remain local. See [scoped evidence](test-results/assembly-input-map-return/README.md).

The assistant lives alongside the console. Extending it to another author task requires a scoped operation set, explicit grants, progress and cancellation, a reviewed handoff and fresh readback. Models cannot grant themselves permission or replay unknown writes. Keep task semantics, IDs, revisions, grants and results independent of the current dialog, provider, VM carrier and HTTP transport so a future ns-nova host can reuse the same boundaries.

### Template field drafts

The [post-0.4.6 editor review](test-results/editor-draft-continuity/README.md) covers changes to the shared field serializer, including clearing a section between different line endings and retaining YAML block comments. The [blank-line checks](test-results/editor-draft-continuity/README.md#blank-lines-beside-an-edit) cover ordinary source edits in the shared draft serializer. They give no additional VM coverage. The picker uses a sibling field ID to follow the current media type in an open draft. Duplicate numbering is for display only. Keep using the current model's field IDs. After a section leaves the table, the editor can retain an old reset value but always takes the field definitions and rules from the new read. The source reader keeps selection, indentation, draft format and tab focus in its renderer. Selecting text across lines can change the current line. Pressing Enter in the replacement field keeps the current occurrence set. Neither action requests a proposal or applies edits. The [keyboard history checks](test-results/editor-draft-continuity/README.md#undo-across-views-and-empty-text) concern text controls and draft notifications. Undo and Redo leave the file alone. These edits add no host operation or permission and do not change the source proposal payload. The December 29 editor review left the Rust VM section case unverified. In a [separate 0.4.7 run](test-results/release-0.4.7/README.md#drafts-and-lese), a local rule changed the neighboring section while preserving the empty one, the UTF-8 signature and mixed line endings through preview and explicit adoption into the draft.

The [template visit](../engine/leselang-workload.mjs) binds one to eight scalar fields. Manual selection uses document order. A [saved template rule](TEMPLATE_RULES.md) uses declaration order. The [section projection](FIELD_EDITING.md#edit-section-text) also exposes short text under leaf headings as string slots when a text document has no scalar fields. The author chooses them in [Fields](LESE_HARNESS.md#fill-a-template-with-lese) or by zero-based index in the [CLI](LESE_HARNESS.md#replay-a-template-from-the-cli). The [host catalog](LESE_HARNESS.md#choose-a-model) selects the driver. Neither a document nor a Lese program can select one. The request card contains the goal, slot names, group and field labels, scalar kinds and instructions. Treat these names as information you are sharing. A template visit has no quote, observation or file read operation in its registry.

The editor discovers `leselangWorkload` and, separately, `leselangWorkloadInputs`. Both host grants default to false in the service. The document server permits them outside a rebuild. The following two JSON bodies illustrate consecutive requests to `POST /api/leselang/run` with local arguments enabled.

```json
{"scope":"workload-draft","step":"inspect","allowDraft":true,"kinds":["string","string"],"localInputs":true}
```

```json
{"scope":"workload-draft","step":"check","allowDraft":true,"kinds":["string","string"],"localInputs":true,"arguments":{"f1":"S-07","f2":"Quay"},"source":"fn main(f1: string, f2: string) = studio.workload.fill(f1: f1, f2: concat(left: f1, right: concat(left: \" · \", right: f2)))"}
```

- **Inspect** returns `ready` with the signature `studio.workload.fill(f1: string, …) → string` for this selection. In Studio 0.4.6, a local-input visit additionally exposes `studio.workload.keep(note: string) → string`. Each operation uses its own name as its capability. The host checks grants on each call.
- **Check** requires `source`. With `localInputs`, only this step carries the exact set of string arguments. Omit both `localInputs` and `arguments` for a zero-argument program. Accepted kinds are `string`, `number` and `boolean`. A fresh Rust worker visit must call exactly one operation and return its receipt unchanged. Both responses include `scope` and echo `localInputs` when enabled. The receipt cannot authorize a World apply.
- **Fill** returns `status` of `verified`, `action` of `fill` and ordered `values`, here `["S-07","S-07 · Quay"]`. Validate the returned strings against the [field limits](LESE_HARNESS.md#run-a-rule-against-local-values).
- **Keep** returns `status` of `verified`, `action` of `keep` and one `note` with no `values`. The reason must be a nonempty, trimmed, single line of plain text without media, at most 512 UTF-8 bytes. The harness and CLI return `result.phase` of `keep`. The host rechecks ownership and source. There is no candidate, handoff or follow-up request to the model.
- **Review** uses the [ordinary field serializer](../engine/workload-fields.mjs) and parser. The editor checks draft ownership, row order and identity, all values, and the saved version and text for existing documents. The CLI binds path, source and parsed layout to a revision. A new document has only local draft ownership. The CLI stops at review. A single explicit handoff can update the GUI draft. Saving remains an independent editor action.
- **Stop** retires the turn and its review. The driver may still be settling. Only a granted correction of a confirmed pre-dispatch compiler error can make another request. The correction carries the failed program and compiler context. Local argument values stay within the Studio host and worker.

**[Live preview](LESE_HARNESS.md#keep-a-rule-live-while-editing)** consumes the last verified local program on explicit author request. The [session](../engine/leselang-assistant-session.mjs) hands off only source, selected indices and descriptors. The [rule controller](../engine/leselang-field-rule.mjs) rebinds the current document and checks the same slot identities and grants before each visit. An edit retires the prior review even if it restores the same text. Visits run serially and only the newest pending draft can run next. Acceptance checks the full candidate against a fresh read. The controller has no model or file-write interface. CLI replay uses the same inspection once per invocation.

| Diagnostic | Author action |
| --- | --- |
| `leselang_workload_forbidden` | Verify the host capability and grant for this turn, including local inputs when used. |
| `leselang_workload_selection` or `leselang_workload_inputs` | Choose supported rows and check argument lengths. |
| `leselang_workload_structure` | Inspect formatting and scalar kinds. The candidate did not round-trip. |
| `template_rule_invalid` | Correct the declaration, including the ID, label, parameter list and program length. |
| `leselang_template_missing` or `leselang_template_slots` | List the current type's rules. Check the format, exact path and scalar kind for every parameter. |
| `leselang_template_changed` | Stop and reopen Fields. Inspect the current rule and document registration before starting another preview. |
| `leselang_workload_source_changed` or `leselang_handoff_stale` | Keep unsaved work, reconcile the current file and reselect the fields. |
| `leselang_rule_invalid` | Fix the invalid field. The editor keeps your cursor and draft. |
| `leselang_rule_timeout` | Stop preview and inspect the draft before starting a new session. |
| `leselang_assistant_handoff` | Inspect the draft. The host could not confirm the result and will not repeat the handoff. |
| `leselang_draft_unverified` | Inspect the program and returned values. No verified batch is available. |

For the editor and `workload` CLI, `includeSections: true` opts into [section slots](../engine/section-fields.mjs) on a field read. A projected model carries `layout` of `sections`. The default `POST /api/doc/fields` response and the World metadata reader keep their existing scalar behavior. A change from section text to a list, heading or metadata invalidates review. Image, video and audio references in current field text also block selection and output.

The [offline acceptance record](test-results/lese-harness/workload.md) covers permission denial, a rule reused on different unsaved values, a stale external edit, cancellation, batch undo and exact readback. Media bindings, schema changes, multi-document publication and unattended saving remain outside this operation.

### Return selected fields to a local rule

**Source 0.4.6.** [Pause and resume](LESE_HARNESS.md#pause-edit-and-resume) belong to the live editor binding. The CLI can replay the same restriction with `--local-inputs --preserve f1,f2` and the existing draft grant and expected revision. The host resolves badges in source order for a manual selection and in parameter order for a named rule. Repeated, unknown and all-selected lists are rejected. At least one field must remain open.

The [controller](../engine/leselang-field-rule.mjs) discards the old review, cancels any pending readback and waits for the previous visit to settle. Resume captures the latest draft after text composition. The original owner, authority, timeout and 64-check budget still apply. A permission loss, changed source or uncertain adoption cannot be repaired by resuming.

The [inspector](../engine/leselang-workload-inspection.mjs) validates the complete VM reply, then substitutes the captured originals for the protected slots. A protected input may itself be blank. Every proposed output still needs to meet the normal scalar rules. The parser and final handoff check the effective candidate. A fill with protection includes ordered `result.preserved` alongside the effective `result.values` in local CLI output. Keep replies are unchanged. The UI offers only actual differences. The mask never travels to the model, VM, saved declaration or project archive. No new Lese operation, permission or write path is granted.

See the [author, CLI and Rust VM evidence](test-results/field-rule-handback/README.md).

### Template rule ownership

**Source 0.4.5.** The [type declaration](TEMPLATE_RULES.md#store-a-declaration) supplies an ordered program signature. The [field editor](../engine/editor-input.mjs), [sample preview](../engine/template-rule-trial.mjs) and [CLI](TEMPLATE_RULES.md#inspect-and-test-from-the-cli) all call the [`workload-draft` inspector](../engine/leselang-workload-inspection.mjs). Binding by path changes how the host selects values. It leaves the typed operation contract unchanged.

| Boundary | Contract |
| --- | --- |
| Discover | The field host opts into `includeRules: true`. It resolves the registered owner first. The default field endpoint and generated indexes omit programs. The CLI lists the mapping with `--list-rules` and reveals the source on `--rule ID --show-rule`. |
| Resolve | The [binder](../engine/template-rule-binding.mjs) matches literal path segments and kinds. An ambiguous, unsupported or missing slot cannot fall back to an ordinal. A copied rule gets an independent mapping and no active grant. |
| Authorize | The host must offer `leselangControl`, `leselangWorkload` and `leselangWorkloadInputs`. Each run requires draft and local input consent. The CLI also pins `--expected-revision` to the chosen source. A driver or reply cannot be supplied in named-rule mode. |
| Execute | `inspect` checks the ordered kinds and local catalog. `check` binds string arguments directly to the VM. A single verified `studio.workload.fill(f1, …)` returns the full ordered batch. `studio.workload.keep(note)` returns a reason. There are no World reads, template installation calls or file writes in this scope. |
| Retire | Recheck the workspace, path, registration, owning type and rule, draft revision, field layout and saved source at the relevant handoff. Cancelling or changing an input retires pending results. A failed recheck clears the earlier candidate. A trial has no adoption method. |
| Retry | A missing worker or `rate_limited` pauses the live binding until the author requests a fresh check. The host withdraws the old candidate. It never repeats an adoption attempt. A source or ownership conflict ends eligibility for the binding. |
| Publish | Only the author can take a fresh review into an undoable document draft. Template publication uses the existing project settings lock, revision and atomic manifest replacement. Neither publication nor document saving is a program effect. |

The [local HTTP host](../scripts/lib/doc-server-routes.mjs) accounts separately for field and template parsing, document reads and Lese runs. Each group keeps the configured request limit. Document writes, type publication and Lese apply share the ordinary allowance. A refused request still counts in its own group. The [acceptance record](test-results/lese-harness/template-rules.md) covers these limits, named rules in the editor, a template-only CLI run, changes to the registered owner, rejected capabilities, an interrupted trial and recovery of a full workspace through the native stores.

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

Only implemented field, first-behavior and first-physics publishers may currently dispatch writes. New mixed/multistep writes need their own tested contract. Engine features map here through Studio author/configure/bind/build/observe operations; in-game scripts remain engine interfaces. Purely visual changes may retain existing operations with regression evidence. See [Roadmap](ROADMAP.md) and [AGENTS.md](../AGENTS.md).

## Legacy inbound links

These compatibility anchors retain existing links; the maintained operations are described above.

<a id="用-leselang-控制-studio"></a>

## Additional historical references

These retained references describe their original execution conditions; they do not extend current support.

- [Reference 1](ROADMAP.md#主线与-lese-同步推进)
- [Reference 2](SCENE_BEHAVIORS.md#首次创建时选择动画片段)
