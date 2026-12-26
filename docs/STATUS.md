# Current status

[Retained Chinese reference](STATUS.zh-CN.md) · [Documentation policy](DOCUMENTATION.md)

Progress scope updated **2026-12-26**. This page describes implemented scope and delivery boundaries; the [roadmap](ROADMAP.md) and [0.5.0 gates](MILESTONE_0.5.0.md) describe work still required.

## Versions and delivery

| Layer | Current scope |
| --- | --- |
| Source release | [0.4.2](RELEASE_0.4.2.md) adds [source folders](SOURCE_WORKSPACE.md), [existing Godot projects](GODOT_PROJECT_PREVIEW.md) and [shared language services](LANGUAGE_SERVICES.md). See [release verification](test-results/release-0.4.2/README.md). |
| Author migration | [Both games](test-results/portable-author-games/README.md) preserved all 132 author files and rebuilt at new roots. The editor now [links interrupted exports to recovery](EXPORT.md#complete-author-archives). |
| Editor source | [Opening an existing document](ARCHITECTURE.md#opening-an-existing-document) now installs the source and revision before focus. A replaced directory entry releases the pending editor read. See [source checks](test-results/editor-source/README.md). |
| Source navigation | [Cancel a same-file lookup](PROJECT_BUILD.md#fix-a-diagnostic-and-review-again) and continue inspecting the original report. Verified conflict reloads and new files stay visible on exit. [Local checks](test-results/editor-navigation/README.md) cover the editor and native Lese reads. |
| Assembly drafts | [Create an input map and return](PROJECT_ASSEMBLY.md#create-an-input-map-and-return-to-an-assembly-draft) keeps the editor, build target and assembly form separate. [Source checks](test-results/editor-input-map/README.md) include Chrome, the Rust Lese worker and the generated Godot project after relocation. |
| Object actions | The [Actions and outputs panel](OBJECT_ACTIONS.md) compares document exports, author backup and applicable build operations for a saved object. [Checks](test-results/object-actions/README.md) cover six starters, three UI languages, CLI and a real Rust VM. [World scene tools](test-results/scene-authoring-independent/README.md) also open with Build disabled, including camera creation and revision-checked edits. |
| Saved selection | [Export a World object](OBJECT_ACTIONS.md#export-the-selected-document) as HTML or Markdown while another document remains active. [Checks](test-results/saved-targets/README.md) cover six starters, native Lese, source conflicts and frozen scene and assembly replay. |
| Build review | [Check a selected scene or assembly](OBJECT_ACTIONS.md#review-the-selected-build) and keep its plan when entering Build and run. [Local checks](test-results/world-build-review/README.md) include an edited member, native task reads and explicit Godot generation. |
| Build repair | [Open a problem and review the original target again](PROJECT_BUILD.md#fix-a-diagnostic-and-review-again). [Local checks](test-results/world-build-repair/README.md) cover a non-entry member, a guarded save, external changes and native Lese diagnostic reads. [Review session checks](test-results/build-review-session/README.md) cover overlapping actions, stale replies and a four-scene repair cycle. |
| Plan comparison | [Review diagnostic changes](PROJECT_BUILD.md#compare-consecutive-plan-reports) after each saved edit. [Browser and native VM tests](test-results/build-diagnostic-changes/README.md) cover a two-scene assembly and consecutive repairs. |
| Problem navigation | [Filter and step through saved problems](PROJECT_BUILD.md#navigate-filtered-problems) with F8 and Shift+F8. [Verification](test-results/build-diagnostic-navigation/README.md) covers a two-scene assembly, source guards and native task indices. |
| Compare files | [Changes by file](PROJECT_BUILD.md#compare-changes-by-file) keeps resolved files visible and groups issues without a path. Choose a [new or remaining count](PROJECT_BUILD.md#open-a-count-and-return-to-your-filters) to view that group, open its source and restore the previous filters. [File comparisons](test-results/build-diagnostic-files/README.md) and [count navigation](test-results/build-diagnostic-counts/README.md) have browser and Rust VM coverage. |
| After a saved repair | [Review the next matching problem](PROJECT_BUILD.md#continue-after-a-repair) in the original target. [Browser and VM checks](test-results/build-diagnostic-continuation/README.md) cover a surviving issue ahead of a new one and an empty selected file. |
| Source editor | [Switch files directly from source](PROJECT_BUILD.md#visit-another-file-from-the-source-editor) while retaining the original review target. [Browser and VM checks](test-results/build-diagnostic-editor-files/README.md) cover single-file and all-files navigation, exact selections, draft protection and changed destinations. |
| File navigation | [Previous file and Next file](PROJECT_BUILD.md#move-between-matching-files) keep the current filters, including after a repair clears the selected file. [Browser and VM checks](test-results/build-diagnostic-file-steps/README.md) cover the two-file order, F8, return focus and a delayed initial project index. |
| Source file filter | [Narrow problems to one file](PROJECT_BUILD.md#filter-by-source-file) and keep the selection across comparable reviews. [Browser and VM checks](test-results/build-diagnostic-source/README.md) verify the original row numbers and a file with no remaining issues. |
| Return to a report | [Back to problems](PROJECT_BUILD.md#return-to-the-same-report) restores a verified plan and its filters without replanning. [Return checks](test-results/build-diagnostic-return/README.md) cover rapid reopening, changed filters and external edits in a sibling scene. |
| Recheck filters | [Rechecking from source](PROJECT_BUILD.md#keep-filters-when-rechecking) keeps filters on comparable plans. [Browser and native checks](test-results/build-diagnostic-recheck/README.md) cover zero matches, clearing filters and navigation across two files. |
| Cross-project authoring | [Verified across six starters](test-results/workload-choices/README.md). A new projection requires a subtemplate choice. Projection and 2D recipe creation select a document type automatically only in single-type projects. Saved projections retain their original template and type. |
| Current authoring and backend scope | [First-game authoring from Blank](FIRST_2D_GAME.md); first-create menu targets, typed retry/restart state overrides and scalar parameters; multi-body first physics; separate Lese scopes for saved World, object actions, tasks and player progress, host-owned concurrent captures; asynchronous Worker source-layout operations; shared preview-image leases; bounded task output and scoped build cleanup |
| Studio control scope | The default World registry retains 23 reads, six pure edits and three proposals. Separate scopes offer two object action reads, eight task reads, four opt-in game-progress reads, four menu operations and 32 film operations. The separate [Film motion catalog](LESELANG_CONTROL.md#film-motion-scope) shares eight film reads and adds three motion reads, six previews and two [render queries](LESELANG_CONTROL.md#inspect-a-render-plan-or-job), plus three [review and delivery reads](LESELANG_CONTROL.md#inspect-reviews-and-delivery). Only explicit application can publish a proposal. |
| Last locally accepted Linux installation | [**0.4.2** on Linux x86_64](test-results/release-0.4.2/README.md#installed-checks), upgraded from [0.2.0](test-results/native-installed-0.2.0/README.md). The existing launcher opened the Library, a source folder and a Godot project. |
| Godot adapter | **0.50.0** in source 0.4.2, with independent progress port 1 for project builds. The 0.3.5 source release used adapter 0.49.0. |
| Lese execution | Explicitly prepared native Rust worker, carrier protocol 4; no enabled official WASM/JSPI integration or AI chat assistant |

The [0.4.2 release notes](RELEASE_0.4.2.md) and [verification record](test-results/release-0.4.2/README.md) describe this delivery. Previous [0.4.1](RELEASE_0.4.1.md), [0.4.0](RELEASE_0.4.0.md), [0.3.9](RELEASE_0.3.9.md), [0.3.8](RELEASE_0.3.8.md), [0.3.7](RELEASE_0.3.7.md), [0.3.6](RELEASE_0.3.6.md), [0.3.5](RELEASE_0.3.5.md) and [0.3.3](RELEASE_0.3.3.md) reports retain their original scope. The installation listed above remains unchanged.

The [first backend ownership slice](test-results/world-snapshot-backend/README.md) shares only active saved captures, preserving fresh later reads, cancellation ownership and source/transaction checks. It remains a Node implementation; that saved-read slice does not implement a native World rewrite, asynchronous core or persistent cache.

## Asynchronous source-layout boundary

Source 0.3.5 routes initial source-layout inspection, review patching and final apply preparation through a real Web Worker running the same Rust WASM source operations. The source-task port admits one active request and no queue; unavailable Worker support fails explicitly. Cancel/timeout terminates the worker and allows a later request to recreate it. This preserves guarded source preview → layout → review → editor-memory apply → ordinary Save; source/owner changes and observed ABA cannot authorize a stale apply.

The bounded cached module bytes and separate worker/WASM instance add memory costs. Mutable geometry/history/save state and other synchronous core calls remain on the UI thread, and World/build orchestration remains in Node/JavaScript. This changes execution location for two stateless operations, not the whole project's native implementation, installed scope or Lese's preceding signatures/grants. Implementation details and verification scope are separated in [architecture](ARCHITECTURE.md#asynchronous-source-worker) and [source-worker evidence](test-results/scene-source-worker/README.md).

## Preview image ownership

Source 0.3.5 shares decoded preview images with saved/source Scene2D layout and single/batch recipe layout through separate parent, temporary handoff and editor leases. An editor retains before asynchronous opening; replacement, cancellation, failure and closure release only that owner. Final release clears each distinct drawable, including when renderer cleanup fails. Exact preview/snapshot/scene/source provenance prevents a lease from being used for a different capture.

The portable owner handles opaque resources and bounded metadata; the browser adapter still owns canvas disposal. Browser fetching, decoding/resampling, the 16M target-pixel budget and per-view 32MiB tint caches remain. This removes layout-image copies without claiming native image processing, GPU execution, a cross-snapshot cache or a measured peak-memory reduction. Author formats, Save, module/capability counts and Lese's preceding operations/grants remain unchanged. See [architecture](ARCHITECTURE.md#scene-preview-image-ownership) and [scoped evidence](test-results/scene-preview-image-resources/README.md).

## Source folders

Studio 0.4.2 on Linux can [open a source folder](SOURCE_WORKSPACE.md) from the Library or CLI. Source folders and Godot projects share tabs, literal search, selected replacements, file and batch review, recovery and session undo. The [folder checks](test-results/source-workspace/README.md) cover a desktop debug build, browser, local service and [Lese file and search proposals](LESELANG_CONTROL.md#inspect-a-source-folder). Engine execution remains specific to the Godot entry.

Both windows offer [language services](LANGUAGE_SERVICES.md) for indexed files and drafts. The built-in declaration index and JSON tools work without configuration. Local TypeScript, rust-analyzer and clangd are opt-in. [Linux checks](test-results/language-services/README.md) cover the development build and local tools. [Installed checks](test-results/release-0.4.2/README.md#installed-checks) cover the TypeScript workflow. External editor control and World script integration remain open.

## Existing Godot projects

Studio 0.4.2 on Linux supports [editing and running existing Godot 4 projects](GODOT_PROJECT_PREVIEW.md) from the Library and CLI. [Local checks](test-results/godot-project-preview/README.md) cover linked diagnostics, multiple drafts, literal cross-file search, selected replacements, one-file or batch review, rollback, interrupted-save recovery, session undo and reruns. Lese can propose a line or a replacement for an approved set of saved matches. The [installed Linux run](test-results/release-0.4.2/README.md#installed-checks) reproduced a script change and undo with the local Godot editor. Conversion and external platform integration remain outside this check.

## Bounded task output and Lese reads

Compact build status omits only raw logs/events before cloning; domain observations and catalogs remain complete. An exact-job, bounded cursor port returns detached log/event pages with explicit dropped-history gaps. The browser owns its in-flight read and bounded view, reading logs only when raw details are open. Closing or replacing an owner retires late responses. These are display tails, not the validated runtime event ledger.

Lese adds three independently granted `host-task` reads beside the saved-World scope; the task slice left its 22 operations unchanged, and the later source-location slice adds a 23rd. Its catalog and entry/final checks use the same owned task slot without reading author World; task identity is fixed while status/output may advance. No start/cancel execution, author write or proposal authority is added. The graphical Lese console remains World-only; CLI does not access another process's in-memory job. [Evidence](test-results/project-job-output/README.md) separates real HTTP/Chrome controlled-output checks, native VM control and real-engine regression. Broader summary/section deltas, native GUI and peak-process-memory acceptance remain open.

## Native saved-source query

Source 0.3.5 adds shared Rust JSON Pointer batch lookup, using the same implementation in the native core and release WASM. A narrow saved-World `object.locate` query serves HTTP/CLI and the 23rd Lese World operation, `studio.object.source_location`. It binds World/object/source revisions, returns original UTF-16 token ranges, and preserves source bytes. Saved plan/backend diagnostics use the bounded document-batch adapter; other semantic parsers and large-source indexing stay on their existing paths.

This is a synchronous domain computation, not native Studio ownership of the full World/build service. Twelve local profile cases all showed a slower warm WASM bridge than generic JS; no speedup or memory/capacity claim is made. The [scoped record](test-results/native-json-source-query/README.md) includes the ordinary browser source jump, native/WASM conformance, real VM reads, malformed-input correction and source preservation. Author/runtime formats, old 22 operation signatures, the three independent task reads and publishers remain unchanged.

## Saved project capability requirements

The source `project.capabilities` query uses the same saved World snapshot for project declarations and registered-module planning. Project settings display the read-only requirements lazily; CLI and three new Lese World reads share the service. The previous 23 World signatures and three independent task reads remain intact. Required/optional, missing providers, unsupported API versions and absent/invalid profiles remain distinct. Registered support does not establish engine/tool or actual view readiness, and grants no write/execution authority. [Usage and acceptance](PROJECT_CAPABILITIES.md) describe the current Node/browser/native-VM source scope. The six starter packages and author schemas are unchanged; general workload packages, robotics and native-host execution remain future work.

## Creation capabilities

| Area | Implemented | Current boundary |
| --- | --- | --- |
| Workspace and documents | Project-owned types/templates; Markdown/TXT/JSON/YAML; source, section and field editing; stable document/asset identity | New workspaces use v3; legacy formats retain their own paths. No automatic broad rewrite |
| Media and portability | Image/video/audio insertion and references; reader exports; complete author archives; selective packages; individual original files | Browser decoding and Android media support remain host-specific |
| World and projections | Read-only World view, property changes, recoverable commands, explicit relations/resources, multiple purpose-specific OC projections | Not an automatic conversion of arbitrary stories into executable games |
| 2D scene authoring | Instances/groups/layout, composition recipes, behavior bindings, sound, animation, physics, camera and HUD editors | Each editor has its own draft/revision boundary; organizational groups are not transform hierarchy |
| Project execution | Assembly, input mapping, session state, events, scene switching, retry/restart, optional pause and keyboard/mouse menus | Finite preview sessions and cumulative execution budgets remain |
| Studio automation | 32 default World operations, [two object action reads](OBJECT_ACTIONS.md#read-through-lese), eight task reads and four [player progress reads](GAME_PROGRESS.md#lese-read-scope) in separate scopes | Partial coverage. Proposal review and explicit application remain mandatory for publication. |
| Film | [Shorts](FILM_SHORTS.md) planning, [picture editing and continuous preview](FILM_TIMELINE.md#play-across-clips), synchronized registered cues, edit exports and versioned MP4 review | Source 0.4.0 adds [per-cue mixing](FILM_TIMELINE.md#mix-a-sound-cue) and [a three-version check](test-results/film-mix/README.md). [Independent audio tracks](FILM_TIMELINE.md#place-independent-audio-tracks) support overlapping clips across shots. [Timed captions, text and picture overlays](test-results/film-layers/README.md) share the preview clock and export as timeline v4. [Keyframed layers, dissolves and wipes](test-results/film-motion/README.md) use v5. |
| Movie output | [Render the latest saved cut on Linux](FILM_TIMELINE.md#render-an-mp4-on-linux) from the local editor or CLI. H.264 video and stereo AAC audio share the saved timeline. | [Synthetic example](test-results/film-render/README.md). Requires local tools. Windows, mobile, installed builds and production mastering are outside this scope. Review and publication remain separate. |
| Movie review and delivery | [Import for review, compare versions and package a saved master](FILM_SHORTS.md#review-the-actual-cut). The CLI can export the same ZIP. | [Seven-cut check](test-results/film-delivery/README.md) covers paired playback, saved decisions, two archives and native Lese reads on Linux. External distribution remains manual. |
| 3D | Independent Scene3D blocks, camera/light/environment/fog/particles, preview and Godot source project | Not part of 2D project assembly; no general imported-model pipeline |
| Bevy | Data and Rust headless channels, limited data-project execution and source delivery | No graphics/audio/animation/physics parity; Rust channel lacks project assembly |

## Reference-game verification

[Crystal Courtyard](../examples/topdown-collect/README.md) combines real collection, scoring, a gated exit, damage, win/loss, retry, start/result menus, P pause/resume and R in-play restart using ordinary author documents and the existing runtime.

The [combined-flow report](test-results/topdown-game-flow/README.md) records real Chrome authoring, native Rust Lese control, original Godot windows and a standard generated-project ZIP run offline after moving roots. Each new native route has seven visits, fifteen stages and 137 admitted events. Its non-overlapping application/atlas phases passed **9,337 tests**, with **700 conditional skips** and zero failures. Separate native tests are not added to that total. Original author data and historical evidence remained intact.

This verifies an existing editable reference project, not a full from-blank creation task, a cross-launch save, thirty-minute play, standalone distribution or acceptance in a current installed candidate. The original [gameplay report](test-results/topdown-collect/README.md) remains an earlier independent record.

## Typed first-create behavior parameters

The source generic Text/Number/Boolean form fills or removes individual parameters before the first behavior Save, including for custom scripts without recognized defaults. Unfinished values stay local and block review/save until inserted or discarded. GUI and two new pure Lese operations share lossless edits; the original proposal and transaction remain the save owner. [Scoped acceptance](test-results/behavior-scalar-authoring/README.md) separates focused checks, actual Chrome creation/save/reopen, exact Rust VM fragments and real Godot retry/HUD execution. This bounded two-scene route does not prove a complete moving/collecting game from blank, installed acceptance or delivery.

## Moving collection from a blank template

A [bounded author task](FIRST_2D_COLLECTION.md) now joins definition, scene, ordinary TXT, input-map, assembly, HUD, physics and first-behavior editors. It produces a Player that moves into a real collectible sensor, increments the live score once and consumes the collectible. Explicitly reused reference TXT is entered through the ordinary source editor; no prepared scene or registration is seeded.

[Scoped acceptance](test-results/from-blank-collect/README.md) separates actual Chrome creation/reopen, real Rust VM pure-result parity and a separately built Godot keyboard run. That earlier record kept 29 saved-World operations and three task reads unchanged. The subsequent [multi-body creation slice](test-results/scene-physics2d-multibody-creation/README.md) removes the first-physics Save/Open/append interruption, verifies one two-body first Save and adds three physics Lese operations (32 saved-World total). Those earlier records do not establish a complete game. The separate full author task below now covers its own GUI/gameplay and relocated generated-source scope; standalone and current installed acceptance remain open.

## Complete platformer from Blank

[Sky Crossing – Second Chance](SECOND_2D_GAME.md) passes the Linux source-editor workflow. Studio created 20 documents, imported three assets and saved seven bindings across two scenes. The native Lese worker matched 21 parameter and menu edits. The [restored workspace](test-results/full-blank-platformer/README.md) kept all 48 author files and the reviewed snapshot. Two editor-launched previews verified both retry positions, fall recovery, completion and menu exit. Project-library dialogs, sustained play and installed delivery remain separate checks.

The [menu workflow](test-results/menu-recovery-order/README.md) now covers selecting a character, staging full health and checkpoint return, and moving Retry above Exit. The same assembly stays selected after inserting values. The independent Lese menu scope offers discovery and read-only edits.

### Earlier checks

Source 0.3.9 adds [gravity and moving platforms at first creation](SCENE_PHYSICS2D.md#build-a-crossing-from-blank). The [Sky Crossing check](test-results/from-blank-platformer/README.md) covers two browser-authored definitions, four instances, one reviewed physics save, reopening, Lese readback, a one-scene assembly, repeatable Godot replay and a windowed landing on a moving platform. The [course check](test-results/platformer-course/README.md) adds a checkpoint, falls on either side of activation, position-specific restart and an in-place result. A second fixture tested a different destination scene. The [Second Chance integration check](test-results/character-health/README.md) combines a browser-authored health binding with that course, sensor damage, HUD, animation, sound commands and a retry menu. That earlier check used a helper for composition. The complete editor run above starts from an empty workspace.

## Complete first game from blank

Source **0.3.6** includes a [complete first-game tutorial](FIRST_2D_GAME.md) and [scoped acceptance](test-results/full-blank-topdown/README.md), with a [machine-readable result](test-results/full-blank-topdown/verification.json). Actual Chrome creates **32 documents, nine registered assets, four scenes and fourteen instances** from official blank boilerplate. It joins a player projection, eleven physics bodies, camera, HUD, declared audio, three animation tracks and seventeen behavior bindings. Level uses fourteen bindings and eight distinct scripts, the existing source limit.

Three public gameplay TXT files are explicitly entered through the ordinary source editor; five other scripts use existing official starters. The harness does not copy a prepared reference scene, behavior declaration or metadata tree. Save/reopen, GUI plan/build, Chinese/English/Japanese at 390 pixels and **89 real Rust VM read/pure runs** use that same saved author closure. Those VM calls publish no proposal or author write; this is shared-semantic comparison, not an independently automated Lese project.

The separately built Godot route consumes that exact closure and derives its fresh identities. Original and relocated generated-source ZIP windows each record **seven visits and eighteen stages** covering physical gate blocking/opening, collection, damage, victory/failure, menus, pause/focus/release and same-scene restart. The separate observer entry inherits the unchanged generated runtime; it does not patch business code or invoke gameplay ports. Actual admitted pickup, damage and victory audio commands remain distinct from physical speaker audibility.

This uses the cached **Godot 4.7.2 audiofix1** tool. No product domain, runtime protocol, control operation or grant changes, independent native-core acceptance, new source version or installation are introduced. Full author-archive restoration, persistent progress, thirty-minute play, the platformer, packaged fonts, standalone games and a current installed candidate remain separate gates.

## Independent player-progress foundation

Source **0.3.6** adds a [portable progress contract and local store](GAME_PROGRESS.md), independent of author source, frozen builds and runtime ledgers. Stable game/assembly/slot identity, content version and a sorted key whitelist select bounded scalar values. Node stores them below the persistent application `dataRoot/game-progress`, with private 0600 files, exact revision CAS, a synced candidate, rename publication and directory sync. The local CLI separates inspect, review and apply; unknown publication requires rereading rather than replaying a dispatched proposal. An unknown lock or an unverified candidate keeps the slot blocked.

[Scoped acceptance](test-results/game-progress-storage/README.md) and its [result](test-results/game-progress-storage/verification.json) record seventeen CLI invocations, seven real Rust VM reads, actual process interruption and 140 combined tests across ten files, without skips or failures. The independent `game-progress` scope now exposes [four reads](LESELANG_CONTROL.md#read-an-interrupted-save-decision) only under a trusted profile/root binding and read grant; the 32 World operations and [eight task reads](LESELANG_CONTROL.md#host-task-read-scope) retain their separate catalogs.

## Hosted Godot progress

The [interactive project run](GAME_PROGRESS.md#run-a-godot-project-with-progress) accepts an explicit profile and optional external data root. Generated project behaviors can read selected values at startup, restore them with ordinary session writes, then request a save and poll for a receipt. Node validates the live visit, behavior binding and exact observed state revision before taking the selected entries. Ordinary editor and smoke runs have no player storage grant.

The [runtime record](test-results/game-progress-runtime/README.md) and [results](test-results/game-progress-runtime/verification.json) cover an authored fixture across process restarts, a relocated frozen build and independent Rust VM reads of the same slot. A [separate windowed run](test-results/topdown-progress/README.md) covers the reference game. The player can save with **S**, relaunch, collect the remaining crystals, save again and continue through the open gate. Source 0.3.9 adds [explicit recovery](GAME_PROGRESS.md#recover-an-interrupted-save). The `progress-contract` gate passes for the [tested Linux host](test-results/game-progress-recovery/README.md), including relaunch after interruption and Continue with the recovered values. A full scene checkpoint, standalone game storage and installed Studio acceptance remain unverified.

## Existing behavior script handoff

The existing behavior editor now retains dirty raw JSON and local multi-binding edits while creating an ordinary TXT script, then explicitly returns after source/dependency checks. Previous approval is revoked; normal review, draft application and Save remain required. No script is selected or linked automatically. Its [separate acceptance](test-results/scene-existing-script-return/README.md) records 126 focused passes, 8 new Chrome screenshots and the original three-case/17-screenshot regression with one real Godot run. The continuation is in-memory, GUI-only and does not add a persisted format or Lese operation.

## First-create menu handoff

The source [menu slice](test-results/scene-behavior-create-menu/README.md) lets an author select saved assembly/member names and edit nested menu targets before first behavior Save. It uses the existing directory and pure menu rules; the six new read/pure Lese operations add no write capability. Its three-scene blank-template authoring pilot remains a bounded handoff task, not complete Crystal Courtyard creation, persistent progress, installed or standalone acceptance.

The source [menu state-value slice](test-results/menu-state-values-authoring/README.md) adds explicit boolean/number/text overrides for retry/restart buttons to first-create and existing-menu forms. It preserves unrelated source and normal review/save ownership; one pure Lese operation uses the same rule. It does not add a game-state format, persistent save, runtime protocol or native computation, and does not complete the whole game-from-blank gate.

## Assembly input-map continuation

The source [assembly/input-map handoff](PROJECT_ASSEMBLY.md#create-an-input-map-and-return-to-an-assembly-draft) retains an unsaved assembly while creating an input map through its existing form and ordinary source Save. Explicit return rereads the catalog, restores the old draft and map choice, and revokes the earlier review. The author still selects a map and reviews/saves the assembly separately. Failed return retains the pending settings; this is in-memory coordination, not persistent multi-document recovery or an atomic combined save.

This continuation retained its then-current 27 saved-World and three task Lese operations. The later generic scalar form independently adds two pure operations. Real VM validation can read the new saved map's identity, revision and exact `/actions` location; it does not create the map or publish the assembly. Those write mappings remain gaps. The [scoped evidence](test-results/assembly-input-map-return/README.md) records actual checks separately; this handoff does not complete the full from-blank game, installed-candidate or standalone-delivery gates.

## Platform scope

| Host or backend | Evidence and limits |
| --- | --- |
| Linux desktop | [Installed 0.4.2](test-results/release-0.4.2/README.md#installed-checks) covers the Library, a TypeScript diagnostic and reviewed format, and a Godot script edit, rerun and undo. Clean-machine delivery, physical GPU testing and a repeat of both full authoring workflows remain open. |
| Local browser | Main authoring and build service; read-only browsing is separate. Requires an existing workspace and host-configured tools |
| Windows/macOS | Packaging configuration exists; native interaction, signing and current installer acceptance need their own machines |
| Android preview | Private workspace storage, editing, migration and three-language UI have separate device/emulator records; not the desktop Node/build/media workflow |
| Godot | Primary 2D verification backend. Native tests may use Xvfb/Mesa and injected input; this is not hardware-GPU or physical-input evidence |
| Bevy | Independently prepared trusted headless tools and separate declared capabilities |
| ns-nova/yalivia | Native target architecture; no claim that current execution or GUI already runs on it |

## Remaining release gates

[Interactive Godot window output](test-results/project-window-output/README.md) passed the Linux source-editor check beyond 1 MiB. The session preserved the end marker and the editor and Lese agreed on the remaining task log. The run used a temporary title script and measured log handling only.

Both from-blank author tasks pass in their Linux source-editor and Godot contexts. Next demonstrate bounded sustained execution, package standalone Linux x86_64 games with font/license closure, and repeat both full creation/delivery tasks in a current installed Studio candidate. Both games still require actual thirty-minute sessions before 0.5.0 acceptance.

Author archives, generated source-project ZIPs, standalone games and Studio installers are distinct deliverables. A backend audio acknowledgement does not prove sound reached a speaker; an unresolved callback request does not prove the callback has not executed. Use the [middleware contracts](BACKEND_MIDDLEWARE.md) and scoped evidence to interpret observations.

For earlier iteration counts and results, use [validation history](history/VALIDATION.md) and the original reports. The [feature atlas](FEATURE_ATLAS.md) locates implementations and maturity evidence without treating them as an overall completion percentage.

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="当前能力与平台"></a>
<a id="版本与交付"></a>
<a id="已实现的能力"></a>
<a id="平台接入"></a>
<a id="验证边界"></a>
<a id="尚未实现的目标"></a>
<a id="0010-之后的-3d-开发验证记录"></a>
<a id="菜单目标作者辅助"></a>
<a id="首次行为的脚本创建往返"></a>
