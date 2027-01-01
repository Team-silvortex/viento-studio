# Development roadmap

[Retained Chinese reference](ROADMAP.zh-CN.md) · [Documentation policy](DOCUMENTATION.md)

Progress scope updated **2027-01-01**. The mainline follows **definitions → projections → scene implementation → assembly/build → delivery** for 2D projects. The current source release is [0.4.8](RELEASE_0.4.8.md). See [installation status](STATUS.md#versions-and-delivery). A source release, a working feature and a completed milestone are separate outcomes.

[Status](STATUS.md) · [Workflow](PROJECT_WORKFLOW.md) · [0.5.0 acceptance](MILESTONE_0.5.0.md)

## Delivery sequence

| Stage | Focus | Exit condition |
| --- | --- | --- |
| 0.3 source baseline | Configuration reuse, script round trips, restart/pause/menu and named references; parallel film templates | Describe actual source scope and continue real game-authoring tasks |
| 0.3.1–0.3.2 increments | First-create parameters, named object/action/audio/animation selection, reviewed Lese control | Independent author/VM/backend slices; not a full-game or installer gate |
| [0.3.3 source release](RELEASE_0.3.3.md) | Lese runtime/catalog separation, combined reference-game menus/pause/restart, existing dirty-behavior script return and English-primary guides | [Scoped release verification](test-results/release-0.3.3/README.md); full from-blank creation and installed acceptance remain open |
| [0.3.5 source release](RELEASE_0.3.5.md) | Bounded backend/native services, saved requirements and reviewed authoring helpers; blank-template moving collection and multi-body first creation | Scoped browser/VM/Godot and regression evidence; full-game, installation and standalone gates remain open |
| [0.3.6 source release](RELEASE_0.3.6.md) | Explicit choices across starters, [first game from Blank](FIRST_2D_GAME.md), [hosted save and Continue](GAME_PROGRESS.md#continue-crystal-courtyard) and scoped Lese reads | [Scoped author/VM/Godot acceptance](test-results/full-blank-topdown/README.md); generated-source ZIP relocation passes separately from still-open author-archive, sustained-play and installed gates |
| [0.3.7 source release](RELEASE_0.3.7.md) | [Saved object actions](OBJECT_ACTIONS.md), independent scene tools, selected export and build review, [diagnostic repair](PROJECT_BUILD.md#fix-a-diagnostic-and-review-again), comparison and navigation | [Source verification](test-results/release-0.3.7/README.md) and scoped browser, native VM and Godot checks. Generation and execution stay explicit. |
| [0.3.8 source release](RELEASE_0.3.8.md) | [Cross-file review](PROJECT_BUILD.md#visit-another-file-from-the-source-editor), [continuation after repair](PROJECT_BUILD.md#continue-after-a-repair) and two file queries in Lese | [Source verification](test-results/release-0.3.8/README.md). Source navigation and task submission remain explicit. |
| [0.3.9 source release](RELEASE_0.3.9.md) | [Second game from Blank](SECOND_2D_GAME.md), recovery, named retry and [Film timeline preview](FILM_TIMELINE.md) | [Source verification](test-results/release-0.3.9/README.md) with separate installation and sustained-play gates |
| [0.4.0 source release](RELEASE_0.4.0.md) | [Film editing and rendering](FILM_TIMELINE.md), [review and delivery](FILM_SHORTS.md#deliver-a-saved-master) and [scene draft handoff](ARCHITECTURE.md#scene-tools-and-the-source-editor) | [Source verification](test-results/release-0.4.0/README.md). The sustained-play and standalone game delivery gates remain open. |
| [0.4.1 source release](RELEASE_0.4.1.md) | [Source editing](ARCHITECTURE.md#opening-an-existing-document), [interrupted lookups](PROJECT_BUILD.md#fix-a-diagnostic-and-review-again) and [input-map drafts](PROJECT_ASSEMBLY.md#create-an-input-map-and-return-to-an-assembly-draft) | [Source verification](test-results/release-0.4.1/README.md) and an [editable example](../README.md#move-the-ferry) |
| [0.4.2](RELEASE_0.4.2.md) | [Source folders](SOURCE_WORKSPACE.md), [existing Godot projects](GODOT_PROJECT_PREVIEW.md) and [language providers](LANGUAGE_SERVICES.md) | [Linux desktop and source checks](test-results/release-0.4.2/README.md) cover editing and project handoff. Standalone game delivery remains open. |
| [0.4.3 source release](RELEASE_0.4.3.md) | [Field suggestions](LESE_HARNESS.md), [input mapping](PROJECT_ASSEMBLY.md#project-keyboard-input-maps), [playtest saves](EDITOR_PROGRESS.md), [extended play](PROJECT_PLAYTEST.md) and [Linux game export](LINUX_PLAYER.md) | [Source verification](test-results/release-0.4.3/README.md). Installed acceptance of both games remains open. |
| [0.4.4 source release](RELEASE_0.4.4.md) | [Assistant and model selection](LESE_HARNESS.md#choose-a-model), [template rules and undo](LESE_HARNESS.md#fill-a-template-with-lese) and [build review](PROJECT_BUILD.md) | [Source verification](test-results/release-0.4.4/README.md). The author reviews drafts and saves explicitly. |
| [0.4.5 source release](RELEASE_0.4.5.md) | [Live field previews](LESE_HARNESS.md#keep-a-rule-live-while-editing), [template rules and field remapping](TEMPLATE_RULES.md) | [Source verification](test-results/release-0.4.5/README.md). Projects retain the programs. Authors grant each preview separately. |
| [0.4.6 source release](RELEASE_0.4.6.md) | [Pause a rule, keep selected fields and resume](LESE_HARNESS.md#pause-edit-and-resume), [source review and recovery](SOURCE_WORKSPACE.md#conflicts-and-recovery) | [Source verification](test-results/release-0.4.6/README.md) covers a single open draft. Cross-scene continuity remains a design question. |
| [0.4.7 source release](RELEASE_0.4.7.md) | [Compare saved scenes and return to an assembly](PROJECT_BUILD.md#compare-saved-scenes), inspect the same plan pair in [LeseLang 0.5.2](LESELANG_CONTROL.md#compare-saved-scene-inputs) and keep [save warnings across undo](PROJECT_WORKFLOW.md#6-save-and-inspect-the-result) | [Source verification](test-results/release-0.4.7/README.md). An author still decides when to build, play and accept the result. |
| [0.4.8 source release](RELEASE_0.4.8.md) | [Review shared changes](OBJECT_PROJECTIONS.md#review-a-shared-change), [edit one instance](OBJECT_ACTIONS.md#edit-one-instance) and resume the original draft. [LeseLang 0.5.3](LESELANG_CONTROL.md#recheck-a-shared-change-after-a-local-override) can check the saved result. | [Source verification](test-results/release-0.4.8/README.md). One window holds one projection draft. Scene and projection saves remain separate. |
| 0.4.x sustained play and delivery candidate | Persistent progress, bounded sustained execution, platformer reference, standalone export and fonts | Two games each played for thirty minutes with restart recovery; clean Linux x86_64 launch without Godot/Cargo |
| 0.5.0: stable authoring and delivery | Defect convergence, full regression, interruption recovery, portability, localization and installed candidate | Every [milestone gate](MILESTONE_0.5.0.md#required-exit-gates) passes with reproducible author projects, tools, artifacts and evidence |

The dependency order is **first game → restart/pause/input lifecycle → sustained execution and saves → second game and standalone delivery → installed-candidate acceptance**. Keep the distribution profile and its delivered files independently verifiable.

## General workload direction

**Current author handoff.** [Edit one occurrence](OBJECT_ACTIONS.md#edit-one-instance) with a clear constraint. Change the first guide's speed and preserve its two siblings, their shared projection and the story. The author and [Lese](LESELANG_CONTROL.md#preview-one-instance-edit) can preview the same result. The editor can put the reviewed change in the draft for the author to undo or save. A new saved observation can verify the outcome. Reusing an agent's preview directly, granting unattended saves and resuming a larger assignment remain future work.

The goal is a **native, extensible IDE for storytelling, design and software development**. An author should be able to give an agent a goal, the permitted scope and a way to judge the result. Within that scope the agent should be able to plan, edit, run checks, fix problems and deliver the result on its own. The author can inspect the work, take over in the same project and hand it back.

**How a person can come and go.** [ADR 0010](adr/0010-author-direction-and-handback.md) treats directing, writing, editing, reviewing and watching as choices the author can make at any time. Another agent may use the same creative capability without opening Studio. The person should only need to explain what to change, what to keep and what outcome they want. Keep exact controls available when the author wants them.

**First check in 0.4.6.** An author can [pause a local rule](LESE_HARNESS.md#pause-edit-and-resume), write a title, keep it and return the remaining field. [Local evidence](test-results/field-rule-handback/README.md) covers one open draft.

**Source 0.4.7.** The [saved assembly comparison](PROJECT_BUILD.md#compare-saved-scenes) shows which scene inputs changed. [Local checks](test-results/assembly-review-inputs/README.md) cover an assembly rename, a direct scene edit, a shared change and a return to the original assembly. The staged editor also built the reviewed snapshot and reached the edited retry screen through normal play. Choosing which earlier decisions still stand and resuming a specific moment without replaying the route remain open. Matching inputs alone cannot establish that the intended result survived. Story equivalence, unattended multi-document work and delivery still require separate demonstrations. The installed two-game gate keeps its priority.

**Source 0.4.8.** A pre-release browser check traced a local speed override in preview, edited it and saved. [Lese](LESELANG_CONTROL.md#read-a-saved-scene-field) saw the prior value during typing and needed the new revision after save. Two other instances of the same projection kept their speeds. In an [assembly visit](test-results/native-scene-review/README.md), Lese located one instance in a moved scene. The editor used the returned range to change its position, saved explicitly and rechecked the original assembly. The other instance kept its position. The [inspector checks](test-results/scene-field-edit/README.md) now cover editing one occurrence and restoring inheritance.

**Shared edits.** An author can [keep the projection draft in one window](OBJECT_PROJECTIONS.md#keep-one-instance-at-its-current-speed), visit one affected instance, save or undo the exception and return to a new review. [Local checks](test-results/projection-return/README.md) follow the same two travelers through three builds and distinguish a private draft from saved values visible to [Lese](LESELANG_CONTROL.md#recheck-a-shared-change-after-a-local-override). The [earlier two-tab case](test-results/projection-impact/README.md#return-to-an-open-review-after-a-scene-edit) still covers concurrent saves. This route covers registered ordinary saved 2D scenes. Recovering a draft after restart, reviewing recipes or unsaved buffers and handing a larger creative task back to an agent remain open.

**How we will test that goal.** Give an agent a new music mix and ask it to make a review copy of *Last Train* while keeping the picture edit intact. It should save a separate cut, check sync and deliver a rendered movie with an editable timeline and a record of the checks. Reopen the original cut to verify it is unchanged. Repeat with the author moving the music two frames later before rendering. The agent must use that revision. Verify the two-frame shift in both the new timeline and the rendered audio while every picture cut stays on its original frame.

**Where specialist tools fit.** Workload templates should describe the project structure, views, actions and build steps for each kind of work. Specialized modeling belongs in Kyuubiki and music production in Pavosava DAW. Studio should track which version of a model or mix a project uses and show which scenes or cuts need review when it changes. Editing, rendering and delivery stay in Studio. Direct connections to those tools and the broader template format are future work.

**What works today.** Authors can already [place music on a timeline](FILM_TIMELINE.md#place-independent-audio-tracks) and [deliver a saved master](FILM_SHORTS.md#deliver-a-saved-master). [Lese control](LESELANG_CONTROL.md#coverage-and-control-gaps) exposes selected operations. The end-to-end agent workflow is a design target. The [0.5.0 gates](MILESTONE_0.5.0.md#required-exit-gates) still focus on creating and delivering complete 2D games. Robotics and device integration need separate designs and tests.

### Shared capabilities in the current editor

The [capability requirements query](PROJECT_CAPABILITIES.md) exposes the existing profile planner to the GUI, CLI and Lese without changing template packages.

The first change from the [six-starter audit](reports/workload-architecture-2026-12-12.md#proposed-implementation-order) is [verified across six starters](test-results/workload-choices/README.md). Authors choose a projection subtemplate, and both creation dialogs request a document type when several exist. Source 0.3.7 offers [actions and outputs for the saved selection](OBJECT_ACTIONS.md). [Mixed-project checks](test-results/object-actions/README.md) cover a chapter with an explicitly added Scene2D and a drama scene alongside a playable one.

[World scene authoring](OBJECT_ACTIONS.md#scene-authoring-without-build) now checks the selected scene and each editor service independently. [Disabled-Build checks](test-results/scene-authoring-independent/README.md) exercise all seven entry points and a complete camera edit. The existing command owners retain checks and recovery.

[Saved target selection](test-results/saved-targets/README.md) now connects World discovery and document export. Scene2D and assemblies share a planner across capture and frozen replay. The six starter projects use the same saved identities for reading copies. The persisted formats stay unchanged.

[Review from World](test-results/world-build-review/README.md) now checks the selected scene or assembly and transfers its plan to Build and run. The native VM prepares the same request. Generation and execution stay explicit.

[Diagnostic repair](test-results/world-build-repair/README.md) now connects a completed plan or build to the affected source and back to the original scene or assembly. A saved edit enables an explicit recheck against the latest World. Lese can inspect a diagnostic and prepare the same plan request.

[Consecutive plan comparison](test-results/build-diagnostic-changes/README.md) now separates resolved, remaining and newly reported issues. The editor and native Lese worker agree on the three groups even when a saved edit moves the reported field.

[Filtered problem navigation](test-results/build-diagnostic-navigation/README.md) connects new and remaining issues to saved source locations. F8 and Shift+F8 follow the current selection. The native worker returns the same eligible row indices for change and severity.

In 0.3.8, [source rechecks](PROJECT_BUILD.md#keep-filters-when-rechecking) retain the author’s filters on comparable plans. A [two-file browser check](test-results/build-diagnostic-recheck/README.md) follows the same field across two scenes after the row numbers change. Authors can now [return to the same report](test-results/build-diagnostic-return/README.md) after inspecting an unchanged source. A changed project requires a new review. The [source file filter](test-results/build-diagnostic-source/README.md) narrows the list to one saved document. The editor and Lese keep the report’s original row numbers even when two scenes report the same field. [Changes by file](test-results/build-diagnostic-files/README.md) groups new, remaining and resolved issues. Selecting a file narrows current problems and historical labels together. Selecting a [new or remaining count](test-results/build-diagnostic-counts/README.md) opens the full group. Authors can inspect its source and restore their earlier filters.

[File navigation](test-results/build-diagnostic-file-steps/README.md) now preserves search, severity and change filters when switching between matching files. After a repair clears one file, the author can proceed to the next match. [Source editor file steps](test-results/build-diagnostic-editor-files/README.md) now open the first eligible match in another file and preserve the original review target.

[Rechecking after a save](test-results/build-diagnostic-continuation/README.md) now highlights the edited issue if it remains, then prioritizes surviving matches over new ones. Enter or F8 opens the suggested location. A selected file that clears keeps its scope and offers **Next file**.

The [four-scene repair cycle](test-results/game-progress-recovery/README.md#four-scene-repair-cycle) follows duplicate reports to a clean plan. Source 0.3.9 also verifies [interrupted saves and Continue](test-results/game-progress-recovery/README.md) on the Linux host. The CLI requires an explicit review and apply. Lese can inspect a decision. Unverified files remain protected.

The [second game](SECOND_2D_GAME.md) now passes [ordinary Studio creation, export and restored preview](test-results/full-blank-platformer/README.md). A new Blank project produced the level, feedback, menu and checkpoint loop through editor controls. The desktop archive library restored the same snapshot for two preview sessions.

The [two-game archive check](test-results/portable-author-games/README.md) now covers conflicts, cancellation, missing and changed media, interrupted writes and repeated import. Both restored workspaces rebuilt from the same saved identities on Linux. Repeat this check in the installed candidate.

The [Godot window output check](test-results/project-window-output/README.md) first verified log rotation. Source 0.4.3 adds [Extended playtest](PROJECT_PLAYTEST.md). Both restored games passed [thirty minutes on both clocks](test-results/project-playtest/README.md) in the Linux source editor. Tick-based scheduling, bounded queues, continuous identity and periodic observations let normal play continue while a recursive same-tick callback still reaches a hard limit.

Both games also passed [standalone distribution](test-results/linux-player/README.md) from the Linux source editor. The [release profile](LINUX_PLAYER.md) includes the runtime, font and notices. A clean process with no editor, Cargo or system fonts exercised both games. The standalone player keeps progress for one session.

The [second game checkpoint run](test-results/checkpoint-progress/README.md) verifies the editor profile and both recovery paths in hosted Sky Crossing. Both hosted games relaunch after verified interruptions. The author workspace and player data remain separate.

The [progress transfer](PROGRESS_TRANSFER.md) now has [round trips in both hosted games](test-results/progress-transfer/README.md). A player can review changes to one compatible slot before explicitly importing it. Each destination owns its generation, lock and recovery record. No progress travels with an author archive or standalone ZIP.

The [editor save preview](EDITOR_PROGRESS.md) connects an explicitly reviewed slot to a frozen Godot assembly. The [two-game check](test-results/editor-progress/README.md) observes live commits through Lese, cancels after saving, resumes the recorded state and refuses a stale review. Ordinary sessions and standalone players retain their separate behavior.

The [playtest transfer](EDITOR_PROGRESS.md#move-a-playtest-save-between-editors) now has a [two-way editor check](test-results/editor-transfer/README.md). Each recipient compares the file with a reviewed Studio slot before import. Lese can read the same two plans. Regular player storage, standalone games and author archives stay separate.

[Interrupted Studio saves](EDITOR_PROGRESS.md#recover-an-interrupted-playtest-save) can now be reviewed in the same panel. [Two games](test-results/editor-recovery/README.md) resumed from both a restored save and a previously published one. A separate Lese read checks the pending decision. An active writer retains its lock.

The [temporary application check](test-results/prepared-editor/README.md) exercises desktop import, selection and delivery. The staged editor files and bundled Node also passed separate browser checks for playtest saves, recovery and sustained play.

The [Linux picker checks](test-results/desktop-progress/README.md) also cover both reviewed save files on a disposable Tauri build. They verify the native save result and Lese summary after cancellation and a fresh user action.

The same private desktop path now has [two sustained runs](test-results/desktop-playtest/README.md) and [four interrupted-save decisions](test-results/desktop-recovery/README.md). Preserve the exact build identity when comparing results. Each installed candidate still needs separate verification.

## Next work

1. **Repeat the workflow on the installed candidate.** Create, migrate, deliver and play both games for thirty minutes each. Check recovery and all three interface languages on that build.

The [complete tutorial](FIRST_2D_GAME.md) joins **32 ordinarily saved documents, nine imported assets, four scenes, fourteen instances, eleven physics bodies, three animation tracks and seventeen bindings**. It covers real collection/gate/damage/outcomes, keyboard/mouse menus, pause/focus/release and in-play restart. Three reference TXT programs are explicitly entered in the ordinary source editor; five scripts use existing official starters. Actual native execution uses the same fresh author closure, with seven visits/eighteen stages in each original and relocated generated-source ZIP window. The [author-archive check](test-results/portable-author-games/README.md) covers both source projects separately.

Repeat the [input review and repair check](test-results/assembly-input-impact/README.md) on the next installed candidate. The source editor now compares saved layouts, identifies missing or competing checkpoint keys and retains the original review target after a verified input repair. A [missing-action shortcut](test-results/input-action-add/README.md) now fills the existing form from an exact warning. A separate Lese scope can append one action to a saved layout. Repeat the repair with a secondary key already occupied, then relaunch and verify the in-game prompt.

On the next desktop candidate, repeat the [draft and conflict checks](test-results/editor-draft-guard/README.md) with a second editor saving during confirmation. Reopen the file and verify the version and paragraph breaks. In the [source workspace](test-results/source-draft-roundtrip/README.md), check formatting undo across tabs and compare the exact bytes after clearing and refilling a row.

Repeat the [disk comparison](test-results/source-disk-comparison/README.md) on that candidate. Change an already matching file while the comparison is open. Verify that both drafts survive, then confirm that only outstanding edits enter the next save.

Continue improving concrete author interruptions as repeated game tasks expose them. The editor and Lese can now [create multiple animation tracks in one review](test-results/animation-first-tracks/README.md). [Menu buttons](test-results/menu-buttons/README.md) can be composed before and after the first Save. [Action-based retry and restart](test-results/behavior-state/README.md) now use typed values in both editors and a dedicated Lese scope. A [one-key edit](test-results/input-rebind/README.md) now keeps the untouched JSON and the action identity intact through a rebuild and offline play. [Alternate maps](test-results/input-map-creation/README.md) can now be created independently through the form or Lese. A separate [assembly review](test-results/assembly-input/README.md) can link, replace or remove the reference. Preserve each editor's draft, source revisions, review and save owner. The [smaller collection tutorial](FIRST_2D_COLLECTION.md) and earlier helper reports retain their original limited scopes; none is relabelled as this complete run.

The [working-tree menu run](test-results/menu-buttons/README.md) compares the initial UI and Lese fragments and reopens the saved menus. The earlier complete game run performed **89 saved reads/pure edits** against the GUI-authored project. The [0.3.9 control surface](LESELANG_CONTROL.md) keeps 32 saved-World operations and separates two `object-actions` reads, eight `host-task` reads, four `game-progress` reads, four `menu-edit` operations and eighteen `film` operations. Source 0.4.0 adds two cue mix, five independent audio and seven [caption and overlay operations](LESELANG_CONTROL.md#captions-and-compositing), bringing the Film catalog to 32. The separate [Film motion scope](LESELANG_CONTROL.md#film-motion-scope) includes eight shared reads, nine motion-specific operations, two [render queries](LESELANG_CONTROL.md#inspect-a-render-plan-or-job) and three [review and delivery reads](LESELANG_CONTROL.md#inspect-reviews-and-delivery). Separate review scopes cover keyboard layout creation, action addition, key replacement, [alternate key management](test-results/input-key-bindings/README.md) and saved assembly map selection. General assembly, scene, media and facility publication and build or delivery control still require the editor or host. The task scope subsequently added [extended playtests](LESELANG_CONTROL.md#inspect-an-extended-playtest), [standalone export](LESELANG_CONTROL.md#inspect-a-standalone-export) and [playtest saves](LESELANG_CONTROL.md#inspect-a-playtest-save). Source 0.4.7 adds [saved scene comparisons](LESELANG_CONTROL.md#compare-saved-scene-inputs), bringing the total to twelve under the same read grant. The build host continues to own launch and cancellation.

## 0.4 work packages

| Package | Contract to establish | Acceptance |
| --- | --- | --- |
| Cross-launch progress | Hosted Crystal Courtyard and [Sky Crossing](GAME_PROGRESS.md#continue-sky-crossing) reload selected values. The editor does not grant progress by default. | Exercise explicit progress in the editor and check standalone storage independently. |
| Bounded sustained execution | Separate admission, scheduling quota and retained observations; monotonic identities, FIFO, deduplication, pending requests and causal provenance | [Passed on the Linux source host](test-results/project-playtest/README.md) for both games, with separate cancellation, stall and runaway probes. Repeat on the installed candidate. |
| Platformer and reuse | Checkpoint/death/retry scope; physics, animation, sound and reusable placement | A second actual author project proves level creation; add only reuse facilities required by the two games |
| Standalone distribution | Pinned exporter/tool/templates/target, cancellation and artifact inventory; fonts, licenses and runtime use | [Passed on Linux x86_64](test-results/linux-player/README.md) with both games and bundled Chinese/Japanese faces. Repeat from the installed candidate. |

## Native-ready architecture

The [AI assistant](LESE_HARNESS.md#chat-with-the-built-in-assistant) in 0.4.4 supports discussion, an optional quoted exchange, a single-field suggestion and a [reviewed template draft](LESE_HARNESS.md#fill-a-template-with-lese). The [editor check](test-results/lese-harness/assistant.md) covers the local workflow and a private driver with two models. The [local driver checks](test-results/lese-harness/README.md) exercise the real editor and Rust VM with offline replies. A [four-model comparison](test-results/lese-harness/responses.md) exercised an opt-in Responses host on disposable projects. The standard editor still runs offline. Before enabling a provider in an installed editor, verify credential storage, explicit per-task consent, spending controls across restarts, cancellation and source readback in that build.

The [template workflow](test-results/lese-harness/workload.md) connects two independent extension points. A host registers [model choices](LESE_HARNESS.md#choose-a-model). A document template supplies the visible groups, field names and types. Authors can run one Lese rule on local values, compare the output, undo a batch and verify the saved document. The current scope covers one to eight scalar fields or [short sections](FIELD_EDITING.md#edit-section-text) in a single document.

**Source 0.4.5.** [Live preview](LESE_HARNESS.md#keep-a-rule-live-while-editing) follows a single field draft until the author stops it, saves or leaves Fields. A local rule can explain why it kept the current text. Each edit retires the earlier result. The [source workflow](test-results/lese-harness/field-rule.md) checks takeover, undo, conflict and reopening without persisting a rule.

A [template-owned rule](TEMPLATE_RULES.md) can now travel with the project and be reused across documents. The author grants each new binding independently. The [editor walkthrough](test-results/lese-harness/template-rules.md) reuses one program across YAML fields and Markdown sections, checks separate saved identities and tests a backup round trip. The staged Linux service passed the same author workflow in Chrome. A separate WebKitGTK check kept the active field visible through review and verified undo, save and reopen. Its CLI could still list and show rules with an empty worker cache and declined execution. The [staged Tauri window](test-results/lese-harness/template-rules.md#linux-desktop-walkthrough) also passed the missing-worker and restart checks. The installed package remains a separate delivery check.

The [saved-World extension map](ARCHITECTURE.md#leselang-controls-studio) separates typed operations and policy from the JS host and console. The [build panel boundary](STUDIO_MODULES.md#build-run-editors) gives each editor a fresh owner and a narrow task interface. For the next editor change, exercise the corresponding domain contract and [focused test plan](TESTING.md#choose-related-tests) first. Keep engine, browser, installation and migration evidence separate.

Preserve stable identity, source revisions, restricted commands, dependencies, build plans, sessions, observation and recovery contracts. Current JS/Node/Web/Tauri implementations validate those contracts and can later be replaced by ns-nova. DOM owners, HTTP paths and JS object guards are host details, not permanent semantic APIs.

The shared Rust core handles layout, draft history, save state, strict declarations, selected lossless patches, assembly comparisons and 2D instance field origins. JS still owns most World and build planning, dependency checks, validation of effective scene values and host integration. [ADR 0009](adr/0009-progressive-native-studio.md) guides the next moves. Evaluate a representative author operation, its source fidelity and its total cost before changing the boundary. A complete Rust migration, generic RPC system or second GUI remains outside the 0.5.0 prerequisites.

Rendering owns drawing, hit testing, view coordinates, focus and IME. Hosts own files, processes, devices and acknowledgements. Editors exchange provenance and restricted commands without merging unrelated unsaved drafts, permissions or histories. GUI/CLI/Lese share domain services; Lese controls Studio, while game execution belongs to backend adapters.

### Progressive backend/native sequence

Each functional slice should leave its reusable domain logic, job/resource ownership and diagnostic contract behind a narrow service. Prefer shared Rust for new substantial computation where practical; keep rendering and local control text in the current view. Nuis/ns-nova integration follows verified toolchain capabilities, rather than copying JS object semantics into a permanent API.

| Step | Bounded work | Exit condition |
| --- | --- | --- |
| Establish a baseline | Measure an actual author task: World reads/hashes, response bytes, UI long tasks/frame times, cold/warm latency and total process memory | Fixed legal fixtures, tool/host identity and phase-level results; correctness tests and old unit timings are not capacity benchmarks |
| Consolidate saved reads | Consolidate capture ownership and coalesce equivalent concurrent saved reads; retain independent later rechecks | Identical results/diagnostics, counted duplicate work avoided, fresh next request and unchanged external-edit/transaction rejection |
| Schedule pure core work | Studio routes source-layout inspect/patch through one Web Worker, capacity one with no queue | Verify source/session/request ownership, stale/ABA rejection, cancellation/timeout termination and actual carrier responsiveness; ordinary Save and main-thread mutable history remain |
| Reduce transport and resource churn | Studio shares decoded preview images across layout handoffs through bounded leases; compact build status and bounded raw event/log cursors use the existing host-owned job; broader section deltas remain separate work | Exact snapshot provenance, independent cleanup and measured avoided image copies; unchanged/append/gap and late-result acceptance; broader section deltas and peak-memory claims require their own evidence |
| Grow native domains and carrier | Move measured parsing/index/query/planning hotspots, then connect an actual Nuis/ns-nova host | GUI/CLI/Lese domain conformance, raw-source fidelity, recovery and real-host acceptance; no mandatory simultaneous GUI rewrite |

The first bounded backend slice is included in source 0.3.5: a host-owned group coalesces active World/first-behavior/member captures, and Lese overlaps creation/member reads. [Scoped acceptance](test-results/world-snapshot-backend/README.md) distinguishes work counts, a small-fixture profile, ordinary authoring, real VM and engine regression. No completed-capture cache is implemented; longer-lived reuse needs separately specified freshness and cancellation rules. Keep `readWorldSnapshot` content hashes, inventory/registration checks and transaction fences. Insert/review/apply/build and later requests still obtain fresh evidence. A watcher, file size/mtime or a previous command receipt cannot prove that external author edits did not occur; persistent cache admission needs a separate correctness contract.

The next bounded slice is included in source 0.3.5: the source-layout path runs stateless Rust inspection/patching in a real Web Worker through a capacity-one port with no queue. Cancel/timeout terminates its worker and permits recreation; unavailable hosts fail explicitly. Initial inspection, review and final guarded memory apply use that port, while ordinary Save and mutable layout/history still run through their existing owners. The shared byte cache and additional worker/WASM instance have memory costs. [Source-worker evidence](test-results/scene-source-worker/README.md) is separate from the implementation description; measure the actual carrier before claiming responsiveness or moving broader domains. This is not a whole-project native migration. Use the complete first-game author task for continued regression while advancing the next progress and execution contracts.

The image-resource slice is included in source 0.3.5: saved/source Scene2D and single/batch recipe layout borrow the same decoded preview drawables through independent preview, handoff and editor leases. Final release disposes pixels; stale openings, cancellation and failed renderer cleanup cannot leave an owned reference behind. The pure owner and browser disposer remain separate. [Scoped evidence](test-results/scene-preview-image-resources/README.md) tracks avoided copies and lifetime correctness; this is neither a native decoder nor a cross-snapshot cache. Existing pixel and tint budgets remain. The [task-output slice](test-results/project-job-output/README.md) now separates raw tails and adds three independent Lese task reads; full runtime-observation deltas, broader resource transport and actual peak-process-memory measurement remain open. Use complete game author tasks to check these architecture slices while advancing progress and sustained execution.

The next bounded native domain is now present: [saved JSON source-location queries](WORLD_PROJECTION.md#saved-json-source-locations) use Rust in both native and WASM carriers, with one saved-source service for HTTP/CLI/Lese and a bounded adapter for saved build diagnostics. Generic JSON/text/YAML parsing and larger files retain their current paths. The [local profile](test-results/native-json-source-query/README.md) found the strict warm WASM bridge slower in all twelve cases; keep that cost visible and optimize the boundary before using native ownership as a performance claim. This is a source-conformance and control-reuse slice; the separate full from-blank game record does not make it a native World/build implementation or a performance improvement.

## Scene and backend expansion

| Direction | Entry condition |
| --- | --- |
| Larger 2D scenes | Establish parsing/indexing/selection/preview benchmarks before raising current instance/group/depth limits |
| Spatial hierarchy and reusable compositions | Define transform vs organization, shared declarations, local overrides, source ownership and multi-file commit rules before nested/cross-file reuse |
| Narrative execution | Explicit time/order/conditions for dialogue, appearance and timelines, built on existing state/events/audio/animation |
| Scene3D | Separate real tasks for models, transforms, projections, behavior and assembly; must not block 2D |
| Bevy | One real shared requirement at a time; validate each declared capability independently rather than demanding Godot parity |
| LSP/external IDE | [Source sessions](LANGUAGE_SERVICES.md) now check document identity, ranges, diagnostics, draft-only formatting, late replies and conflicts. Extend this to World scripts and external editor handoff. |
| Live build/embedded viewport | Backend patch/safe-point/session/recovery contract first; unsupported changes require an explicit rebuild |
| Scale and disk | Isolated large projects, artifact ownership and disk budgets before cache cleanup or limit increases |
| Other platforms | Actual host/toolchain/device/signing verification; no inheritance of Linux evidence |

Current behavior languages are Godot GDScript and Bevy Rust. C# is deferred; Nuislang is not a prerequisite for the current loop. Workspace format, author documents, build plans and runtime protocols evolve independently; workspace v4 remains a proposal, not an automatic migration.

## Native execution and GPU work

Start only when a real versioned ns-nova/yalivia tool is callable. Prove build, run, diagnostics and cancellation on an isolated sample, preserving object identity and rejecting unsupported plans. Dual-backend semantics require explicit time/order/numerical tolerances rather than source translation or pixel equality.

A GPU slice needs a real parallel workload, resource ownership/synchronization, device identity, GPU time, transfer volume, peak memory and failure cleanup. Device handles never enter author packages. Window, offscreen, embedded viewport and compute support are separate capabilities; WebGL or software rendering does not establish native-GUI or hardware-compute acceptance.

## Film editing and rendering

The goal is to take an episode through **built-in final editing, mixing and rendering**. Film shares author identities, media storage, review, tasks and handoff with Studio. It has its own timing and composition model. Keep the model independent of Scene2D, any particular codec or renderer, and the eventual native host. No change to the two-game 0.5.0 acceptance criteria.

1. **Episode planning in 0.3.9.** [Shorts](FILM_SHORTS.md) captures causal shots, planned milliseconds, dialogue, prop continuity and sound cues. A verifiable [example](test-results/film-shorts/README.md) crosses handoff, playback of an externally made MP4, candidate review and archive restore. Static checks cannot judge a film.
2. **Rough cuts in 0.3.9.** The [editable timeline](FILM_TIMELINE.md) derives a linear picture track from the saved plan. The [two-cut check](test-results/film-timeline/README.md) preserves the source shots, previous version and neighbors when replacing the middle clip. It covers explicit rational time, source seeking, trimming, splitting, reordering, undo, projected cues and archive recovery.
3. **Preview and finish the edit.** [Continuous playback checks](test-results/film-playback/README.md) cover two cuts, seeking, pause, mute and registered audio offsets in Chrome. The [three-cut check](test-results/film-mix/README.md) adds per-cue volume, mute, fades, source-relative seeking and versioned export in 0.4.0. The [four-cut check](test-results/film-audio-tracks/README.md) covers independent audio placement, overlapping tracks and a guarded save. The [five-cut check](test-results/film-layers/README.md) covers timed captions, title styling, overlapping pictures, video source offsets and v4 handoff. The [six-cut check](test-results/film-motion/README.md) adds layer keyframes, picture dissolves and wipes, measured frame positions and timeline v5. Next, add proxies, precise decoder frame stepping, sound crossfades and track automation. Compare the same time selections in preview and output, including phone readability, sync at cut boundaries and audio levels.
4. **Render a saved cut in 0.4.0.** The [local Linux renderer](FILM_TIMELINE.md#render-an-mp4-on-linux) freezes verified inputs for the latest cut, composites the pictures and text, mixes the audio and encodes an H.264/AAC movie. The editor offers progress, cancellation and a verified temporary download. The CLI writes a new MP4. [Lese](LESELANG_CONTROL.md#inspect-a-render-plan-or-job) reads the plan and job status. The author can register a result for review.
5. **Review and deliver.** Studio [returns a verified result to review](FILM_SHORTS.md#review-the-actual-cut), compares two versions and packages the designated master with its review history and checksums. The [seven-cut check](test-results/film-delivery/README.md) also restores the separate author archive. Next test longer productions and additional platforms, then add recovery for interrupted renders. Approval and publication remain explicit decisions.

Real-production acceptance remains open. Use the QD EP03 three-beat prop continuity case to test a middle-shot replacement, then EP04 to test reality versus imagination and changing music. Review each actual export muted and with sound. Keep production footage, characters and branding out of the preset.

## Completion rules

Every slice needs an isolated author task, built-in steps, actual backend results and a portable project. Missing resources, stale source, conflicts, cancellation, timeout and process exit must be observable and recoverable. Distinguish author data, saves, tools, caches, sessions and deliverables. Keep source/browser/native/standalone/installed evidence separate and preserve older reports.

Full TileMap/terrain, rigid bodies, rotating platforms, skeletal animation, networking and Bevy/3D parity are not default 0.5.0 requirements unless the reference games demonstrate a need.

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


### First-physics authoring continuation

Source 0.3.9 brings [gravity, one-way boxes and moving platforms](SCENE_PHYSICS2D.md#build-a-crossing-from-blank) into the first collection review. The existing Lese summary can show the saved format and motion counts. The proposed source still requires review and explicit application.

Source 0.3.5 removes the moving-collection pilot's required first-physics Save/Open/append detour. Create Player and Token bodies in one initial form, review the complete collection, then publish one existing transaction. The same bounded capability is available through two Lese directory reads and one reviewed first-physics proposal. [Scoped acceptance](test-results/scene-physics2d-multibody-creation/README.md) joins the revised ordinary author task to a real Godot collection run; it does not close full victory/loss, gate, restart/menu, sustained-play or delivery gates. Existing-body field editing remains its own review/draft/ordinary-Save workflow. The saved-World operation registry now reaches 32 entries; plan further control scopes before adding more.
