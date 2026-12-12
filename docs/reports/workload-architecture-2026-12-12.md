# Workload architecture audit

**12 December 2026 · 0.3.5 working tree · Linux x86_64**

[Measured results](../test-results/workload-architecture/README.md) · [Six-starter matrix](../test-results/workload-architecture/matrix.json) · [Design baseline](https://chatgpt.com/space/page_a83c43d4fc3481919ac5dfb50c2d4ad1) · [Team design, section 09](https://chatgpt.com/space/page_f50918e58ea8819183fbebdc4a4d3bb1)

## Decision to make

**Keep a single project model. Let the author choose an operation on a specific object, and show the outputs that operation can produce.** A literature chapter and a playable scene can already coexist in one project. Making a starter select one exclusive workspace mode would break a working path.

The largest gap is discovery. The editor knows the saved project requirements, the host knows which services it exposes, and individual services know which inputs they accept. Today the author must connect these facts by trying different tools. A chapter has two working delivery routes even when the build picker is empty.

This is an audit and a proposed sequence. No new project schema, plugin loader, host permission, native interface or release decision is implied. Existing [2D acceptance gates](../MILESTONE_0.5.0.md) retain their scope.

## What we reproduced

> **Follow-up on 12 December.** The table and findings below record the original behavior. [Follow-up tests](../test-results/workload-choices/README.md) cover the first change in the proposed order. The projection and recipe dialogs now require explicit choices when the project offers multiple types. The other helpers mentioned below retain their own policies.

Each disposable workspace copied one built-in package and received one ordinary document through World preview and apply. The probes opened the actual projection and recipe controllers with test DOM ports. They stopped at review. A separate pair of Chrome tests exercised the full editor with drama projects.

| Starter | Representative author source | Initial projection | Suggested type for a 2D recipe | Executable targets | Verified outputs |
| --- | --- | --- | --- | ---: | --- |
| Blank | Document, Markdown | RPG player | document | 0 | HTML, author ZIP |
| OC game | Level, Markdown | RPG player | document | 0 | HTML, author ZIP |
| Literature | Chapter, Markdown | RPG player | document | 0 | HTML, author ZIP |
| Drama | Scene, Markdown | RPG player | **scene, prose** | 0 | HTML, author ZIP |
| Film | Screenplay scene, Markdown | RPG player | **scene, prose** | 0 | HTML, author ZIP |
| Software design | Component, YAML | RPG player | document | 0 | HTML, author ZIP |

All six recipe reviews offered `documents/scenes/new-composition.json`. Drama and film would label that draft with the local type used for screenplay text. The test did not apply a recipe or find author data loss. All six ordinary documents correctly failed direct scene capture with `build_scene_format`. The UI's executable target list was measured through the host service, which filters those documents before capture.

**Mixed-project check.** The literature fixture then created a Scene2D declaration referencing the chapter's registered object through `scene.create`. Discovery returned only `documents/scenes/stage.json`. Snapshot capture resolved a Scene2D plan without starting an engine. A second chapter export retained the original source bytes and document identity. This establishes coexistence and planning. It does not establish literary semantics for an actor or a playable result.

## Where the decisions live

```mermaid
flowchart LR
  P[Starter snapshot] --> W[Workspace and registered objects]
  W --> Q[World queries and reviewed commands]
  W --> R[Saved Studio requirements]
  R --> D[Registered support and diagnostics]
  H[Host ports and features] --> V[Mounted editor views]
  Q --> V
  Q --> L[Lese saved-World operations]
  W --> E[Document, resource and workspace exports]
  W --> T[Recognized scenes and assemblies]
  T --> F[Frozen build plan]
  F --> B[Execution adapters]
  B --> Z[Generated source project delivery]
```

### 1. Keep the author model and the separation of permissions

- [Starter packages](../../scripts/lib/project-templates.json) supply six choices and 35 type definitions across packages. None declares `studioProfile`. [Native creation](../../src-tauri/src/project_templates.rs) and [workspace publication](../../src-tauri/src/workspace.rs) copy definitions and template sources into a workspace with its own identity. The audit checked this code path by inspection. The new matrix constructs equivalent inputs for the supported author services and does not exercise the native creation dialog.
- [World projection](../../engine/world-projection.mjs) keeps a registered ID, source revision, type and parser provenance. [Projection creation](../../engine/world-object-projection.mjs) preserves a source relationship and template snapshot. Keep those guarantees across workloads.
- [Studio modules](../../engine/studio-modules.mjs) resolve enabled modules and dependencies before checking additive requirements. [Saved requirements](../../engine/project-capabilities.mjs) report 24 modules, 46 contributions and zero explicit requests in each fixture. A satisfied empty request list grants nothing. The [browser composition root](../../web/modules/app-studio-system.js) mounts views at boot. Refreshing requirements can change diagnostics without replacing a draft. Chrome verified continued editing with missing requirements and a future profile version.

### 2. Correct misleading defaults first

| Finding | Decision point | Consequence and recommended change |
| --- | --- | --- |
| A project-local type ID is used as a cross-project role | [Recipe dialog](../../web/modules/app-scene-composition-create.js) selects `scene` by ID. Its [creation directory](../../scripts/lib/scene-composition-create-service.mjs) provides IDs and labels. | The drama and film collisions reproduced above reach review. Prefer a compatible explicit choice. When the role is ambiguous, ask the author to select a type before review. Keep the proposed type, path and representation visible. |
| The first listed projection becomes the default | [Projection dialog](../../web/modules/app-object-projection.js) takes `templates()[0]` from the [ordered definitions](../../engine/object-projection-template.mjs). | A software component opens as an RPG player. Start with an explicit choice when there is no established intent. Preserve existing projection edits. Visual novel is a game-family template with no actor mapping. Only two of the five built-ins currently map to Scene2D actors. |
| Other dialogs also infer roles from local names | [Scene](../../web/modules/app-scene-create.js), [materialization](../../web/modules/app-scene-materialize.js), [camera](../../web/modules/app-scene-camera2d.js) and [script](../../web/modules/app-script-create.js) helpers look up IDs such as `level`, `camera` or `script`. | Source review only. Add renamed and deliberately conflicting local types to the next UI checks. A parser choice alone cannot prove an object's purpose. |
| The shell retains legacy categories | [Top bar](../../web/index.html), [page text](../../web/modules/app-state.js) and [runtime](../../web/modules/app-runtime.js) retain character, item and unit links. | Source review only. Derive useful navigation from actual project types. Keep legacy browsing available for projects using it. |

### 3. Separate deciding what to show from deciding what may execute

The browser takes the host's `projectBuild` flag and the module plan into [Build and Run](../../web/modules/app-project-build.js). Its `setAvailable` also gates first-create views for behaviors, animation, audio, physics, camera and HUD. [The document host](../../scripts/lib/doc-api-service.mjs) enables project builds by default on Linux. This couples some editing entries to the presence of a build service. **An absent engine executable is a different condition.** Planning can proceed on a supported host without that tool. Some editors obtain their data through the build service itself, so removing a visibility check alone would leave dead controls.

The build module declares ten capabilities together. Camera and HUD creation have distinct World commands without corresponding per-command module declarations. The input-map editor is wired through the document controller. Neither a module count nor an author template can answer which actions are meaningful, mounted and allowed for a particular selection.

### 4. Let exports and executable builds share discovery

| Stage | Current behavior |
| --- | --- |
| Discover | [Project build service](../../scripts/lib/project-build-service.mjs) lists registered JSON scenes and assemblies. Composition recipes are preview inputs. Its empty state directs authors toward a 2D scene. |
| Plan and replay | [Snapshot capture](../../scripts/adapters/node-build-snapshot.mjs) and [frozen plan reconstruction](../../engine/build-target.mjs) each branch between assemblies and Scene2D. The build service summary accesses actors and bindings. A new general output would otherwise require coordinated changes at all three points. |
| Execute | [Backend descriptors](../../engine/backend-capabilities.mjs) accept Scene2D and project plans with Scene2D members. [The host registry](../../scripts/adapters/node-execution-backends.mjs) requires execution and event ports. Adding an adapter alone cannot introduce a document output. |
| Deliver | [Export planning](../../scripts/lib/export-package.mjs) already supports document sharing, original assets, resource packages and author archives. [Export service](../../scripts/lib/export-service.mjs) routes generated backend projects separately. Keep their different checks for freshness, membership and portability. |

A general output list can describe a reading copy, an editable archive and an engine source project as distinct choices. Each existing service should retain its own validation, job lifecycle and publication authority. A reading ZIP does not restore the author workspace. A generated source project still needs its toolchain.

### 5. Keep automation aligned with actual operations

[World command descriptors](../../engine/world-command-contract.mjs) list 15 mutations. [Lese policies](../../engine/leselang-control-manifest.mjs) list 32 saved-World operations, comprising 23 reads, six pure helpers and three proposals. Their proposal targets are `property.set`, `behavior.create` and `physics2d.create`. These counts measure different things. They cannot be divided into a coverage percentage.

The six actual Rust VM reads matched the saved requirements and revisions without proposals. The [three task reads](../../engine/project-job-output.mjs) observe the current build host's plan, build, run or suite. They do not report ordinary export jobs. [Three progress reads](../../engine/leselang-progress-control.mjs) have their own grant. The current [console](../../web/modules/app-leselang-control.js) centers on the saved World. This audit introduces no new Lese operation or grant.

## Proposed implementation order

| Priority | Smallest useful change | Evidence required before expanding it |
| --- | --- | --- |
| First | Remove unconfirmed RPG and screenplay defaults. Keep existing choices when editing. | All six starters, renamed and conflicting types, explicit mixed-media choices, cancel, dirty draft, reopen and reviewed save. Verify the source and registration after Save. |
| Next | Offer a **read-only list of actions and outputs** for a saved selection. Reuse current document export and scene discovery. | A chapter offers a reading copy and author archive without an engine. An explicitly added Scene2D exposes planning. A missing tool blocks only dependent execution. GUI, CLI and an authorized Lese read agree on the same revision. |
| Then | Give authoring views independent readiness checks. Keep actual command guards and rollback with the owning service. | With build disabled, preserve editing where author ports exist. Explain missing ports locally. Switch project or revision during a read and discard stale results without losing a draft. |
| Later | Extract a common target selection boundary for capture and replay, keeping plan validators specific to each output. | Existing frozen 2D plans still reconstruct. Document exports keep their source checks. Demonstrate a second workload before committing to a new persisted format. |

The proposed read should explain **what applies to this object, what this host can do now, and what permission or tool is still missing**. Limit it to discovery. Any later execution needs a fresh owner and independent checks. Keep the 2D reference game as a consumer of these services. Nuis migration, third-party loading, robotics, devices and external solvers remain separate design and acceptance work.
