# Read and maintain the function network

The [relationship atlas](FUNCTION_ATLAS.md), [offline atlas](function-atlas.html), [COO JSON](function-atlas.json) and [dependency graph](function-atlas.mmd) locate reviewed architecture/function/implementation relationships. The [contextual review](FUNCTION_ATLAS_REVIEW.md), [offline review](function-atlas-review.html) and [review JSON](function-atlas-review.json) record the current acceptance questions separately. English is the maintained entry language; original evidence retains its recorded language.

## Current review

The [0.4.8 source checks](test-results/release-0.4.8/README.md) include [LeseLang 0.5.3](test-results/leselang-0.5.3/README.md) and the shared projection editor. The workflow evidence below identifies the source and host used for each observation. The separate [release baseline](FUNCTION_ATLAS_REVIEW.md) remains pinned to 0.4.5.

The [shared default workflow](function-atlas.html#workflow=scene-projection-uses) starts with a projection change and identifies which saved instances still inherit the changed settings. [Local evidence](test-results/projection-impact/README.md) distinguishes the read-only directory, the author's conflict choices and a separate saved read. Recipes and 3D scenes remain outside the search. The [single-window check](test-results/projection-return/README.md) links this read to a local exception, undo or save, and a new review of the original draft. The session stays in Studio.

The [single-instance workflow](function-atlas.html#workflow=scene-instance-edit) follows a selected occurrence from a saved scene to an explicit edit in the source draft. [Scope and evidence](test-results/scene-field-edit/README.md) separate the read-only World and Lese previews, the author's reversible change and the subsequent save.

The [local scene review](test-results/native-scene-review/README.md) follows two routes before the 0.4.8 version change. [Instance fields](function-atlas.html#workflow=scene-field-origin) trace one value to a contributing document. [Assembly review](function-atlas.html#workflow=assembly-scene-review) distinguishes moved members and opens the verified source. The new Rust bindings cover the two decisions. World capture, source writes and delivery have their own owners and evidence.

The [0.4.7 release checks](test-results/release-0.4.7/README.md) cover the editor and [LeseLang 0.5.2](test-results/leselang-0.5.2/README.md) on the numbered source. The [saved scene comparison](function-atlas.html#workflow=assembly-scene-review) connects the existing assembly, selected review, source return and task read functions. [Checks before the version change](test-results/assembly-review-inputs/README.md) cover saved input differences and explicit return to the same assembly. They grant no approval for unchanged scenes and do not certify the installed editor.

The [post-0.4.6 ordinary editor review](test-results/editor-draft-continuity/README.md) covers directory navigation, template failures, block labels, section resets after inserting an image or a second line, conflicts, undo and rereading in disposable projects. A [blank-line case](test-results/editor-draft-continuity/README.md#blank-lines-beside-an-edit) compares saved bytes even when the reloaded text looks correct. The [conflict checks](test-results/editor-draft-continuity/README.md#returning-to-a-conflict) follow a filtered draft, a wrapped selection and a changed title through Keep, Cancel and Reload. Chrome also checks a failed reload in three languages. Chrome and WebKitGTK have separate history, long paragraph and [selection visibility checks](test-results/editor-draft-continuity/README.md#writing-and-rereading-through-a-resize). The [history checks](test-results/editor-draft-continuity/README.md#undo-across-views-and-empty-text) include changing views, editing through the last line break, clearing text and retyping, then saving and reopening two rows after a simulated composition commit. The save shortcut checks include simulated unmarked keys during composition.

The [Find and focus checks](test-results/editor-draft-continuity/README.md#find-and-return-to-writing) distinguish a match selected by Find from a selection made by the author. They follow the next character after a search miss, a delayed field response or an edit in another view. The [editor history adapter](../web/modules/app-editor-history.js) handles search controls, native shortcuts and discarded edits. The source session still decides whether a Source shortcut can act.

Recovery checks use in-memory copies. The separate source reader checks cover indentation, tab state, focus, Find, selection handoff to Edit and format review using in-memory files. The cross-file fixture supplies two hits and checks which ones remain selected. They make no claim about folder writes or language services. Those editor checks describe the working tree before the version change. The [0.4.7 section check](test-results/release-0.4.7/README.md#drafts-and-lese) has its own Rust VM result. The installed desktop and mobile acceptance records retain their earlier scope.

The [0.4.6 field handback](function-atlas.html#workflow=lese-field-handback) adds a route through the existing field, template and Lese bindings. The [follow-up](test-results/field-rule-handback/README.md) keeps both failed positioning observations, compares the release and records the narrower scope of each passing check. The original release inventory and historical scores remain intact.

The [29 December recalibration](reports/function-network-calibration-2026-12-29.md) pins 0.4.5 source and keeps later working-tree observations separate. Open the [offline review](function-atlas-review.html) and search for a binding such as `b968`. Follow the comparison back to the exact architecture, function and implementation. The original atlas links back to all gates for that function.

The [workflow index](function-atlas-review.html#survey) groups named gaps by function. Open a group to see the affected routes. Separate lists identify missing gap assessments and functions outside any recorded workflow. A gap on one route stays open to review even when the same function works on another route.

Use **Show evidence outside gates and releases** to find observations without either kind of link. Clear the filter to return to all gates and observations. An observation can preserve a failure even after a later attempt succeeds.

## Three records with different meanings

| Record | Question it answers | What it does not imply |
| --- | --- | --- |
| Relationship and ordinal observation | Which architecture and implementation support a function, and what was its reviewed scope? | A global completion score or current acceptance in every backend |
| Contextual evidence observation | What was observed, for which workload/backend/host/control/artifact/version, and where is the original record? | A new run merely because this review was updated |
| Acceptance gate and dependency | What exact outcome must be demonstrated next, with which prerequisites and authority? | An execution grant or a promise that all unlisted work is complete |

Conceptually the relation is sparse `R ⊆ Architecture × Function × Implementation`; the four score dimensions are ordinal observations on each registered relation. Context and revision qualify evidence and acceptance. They are not extra dense Cartesian products to fill, and they do not replace the original relation identities.

## Interpret historical cells

The original model remains `T[architecture, function, implementation, maturity] = 0..5 | null`, with implementation, verification, decoupling and delivery as independent dimensions. Do not average them into a product score, a completion percentage or test coverage.

An absent tuple means no reviewed relationship was recorded. Explicit zero is an assessed absence. Legacy null conflates unassessed and inapplicable; it must not be silently converted to either zero or acceptance. The contextual review distinguishes an unreviewed gate from an explicitly reasoned not-applicable gate. Not-applicable never satisfies a dependency that requires a passed gate.

Each registered relation keeps four cells and its original reasons. A source file, test definition, executed report, installed-app acceptance and standalone game each prove their own scope. Source inclusion is recorded independently in `sourceMembership`; it does not increase an old delivery score. An unlisted feature is not classified by that membership record.

Dependency edges point from prerequisite to consumer. Existing `requires` and `planned` edges express semantic prerequisites or intended integration, not imports or runtime call order. Workflow steps index business paths. Missing `gaps` means no recorded gap review; an explicit empty list means no additional gap was registered in that review. Neither means completion.

Review schema 2 adds a sparse `verifications` list. Each entry names a gate, a dated regression observation, explicit binding IDs, a verification level and a reason. The comparison reads its historical value from the matching coordinate. The reviewed level describes only the named path and version. A new run needs a new observation. A later source refresh never expands a prior result.

The reviewer can record an isolated test (2), integration check (3) or observed workflow (4) with a passing regression gate and a shared report. Current installed-target acceptance requires its own evidence. An omitted binding remains unassessed in this review. Older schema 1 reviews remain readable.

## Context and evidence

Each review context names workload, backend, execution host, platform, control surface, artifact and version scope. Godot reference-game playback, Godot blank-project authoring, Bevy data export, Bevy Rust execution, Studio source regression and installed Studio acceptance have separate contexts. A passed observation from one cannot satisfy another context's gate. Scope and limitations still need human review within a context.

Evidence classes locally follow the candidates in the Space design and are deliberately not ordered:

| Class | Meaning | Minimum interpretation |
| --- | --- | --- |
| D | Design | Recorded intent, scope and a falsifiable acceptance condition |
| I | Implementation | Locatable source and version, with unexecuted paths explicit |
| R | Regression | An executed test or workflow record with inputs, outputs, environment and limits |
| A | Artifact | Versioned artifact identity, digest, declared deployment/import/staging and minimal use record; installation acceptance when installation is required |
| X | Joint acceptance | Pinned real producer and consumer, with positive and negative end-to-end cases |
| F | Field acceptance | Independent acceptance in real device, user or laboratory conditions |

Artifact acceptance follows the exact artifact kind and execution context. For the full blank-project game workflow, a generated Godot source-project ZIP needs a pinned engine host, verified artifact identity/digest, actual import/staging and startup; creating or inspecting the ZIP alone is insufficient. That observation cannot satisfy a current installed Studio gate or a standalone game gate requiring an engine-free recipient environment. An artifact that requires installation must have its own installation and minimal-use evidence. This clarifies the local review model without ratifying a team-wide protocol or changing runtime contracts.

The [second game](test-results/full-blank-platformer/README.md) uses the editable workspace as its artifact. The editor downloaded the archive, the desktop archive library restored it at another root and Studio built that exact snapshot and launched two previews. This supports the source authoring gate. The [two-game migration run](test-results/portable-author-games/README.md) separately checks recovery, archive identities and fresh builds at new roots. Standalone delivery and installed acceptance have their own gates.

An observation records `sourceRevision` and `sourceVersion` when known, the original observation date, outcome, provenance, evidence-file hashes, command when recorded, scope and limitations. Unknown values remain null. `reported` imports a prior report's result; `executed` records a run actually performed for that observation; `source-inspection` supplies only D/I evidence. The review date does not become the date of a historical run.

A digest confirms the referenced bytes. It does not establish current behavior, independent reproduction, report adequacy or trust. Evidence-entry counts are not independent run counts; several claims may legitimately reference the same file. A new source fingerprint cannot turn a historical test into current-version acceptance.

## Gates and next work

A gate names its exact context, related function/workflow IDs, acceptance condition, next falsifiable step, recorded permission decision, dependencies, required evidence classes and observations. Unassigned owners/reviewers stay null. The validator checks context identity, hashes and structural consistency; reviewers judge whether the actual record supports the claimed acceptance.

A passed gate requires passed observations for every requested evidence class, settled permission and passed prerequisites. Open and failed gates become eligible next tasks only after those prerequisites are passed and the permission decision is settled. Blocked, unreviewed and not-applicable gates are not recommended automatically. Eligibility is a planning decision; actual execution still uses current host grants, revisions, review/apply, lock and recovery contracts.

The [extended playtest](PROJECT_PLAYTEST.md) has a source-release function and a workflow that joins assembly review, build, execution and the current-task query. Its 30-minute evidence belongs to the Linux source-editor context. Standalone games and installed Studio have separate gates.

Passing every registered gate would still not establish overall completion. This review intentionally names a bounded set of mainline acceptance questions; omitted controls, contexts, transitions and failure cases remain unreviewed. [Status](STATUS.md), [Roadmap](ROADMAP.md) and the [0.5.0 exit gates](MILESTONE_0.5.0.md) retain their respective product and sequencing authority.

## Local and cross-project boundaries

The repository owns its detailed functional facts. The Space [Development Tensor design, section 20](https://chatgpt.com/space/page_f50918e58ea8819183fbebdc4a4d3bb1) proposes cross-project milestone, contract and acceptance edges without copying all local cells or becoming a runtime. The [Viento design baseline](https://chatgpt.com/space/page_a83c43d4fc3481919ac5dfb50c2d4ad1) retains the general, extensible workload-IDE direction.

Local `crossProjectEdges` distinguish strong dependencies for a declared path, soft dependencies with alternatives, and research collaboration. Unknown producer/consumer revisions remain null. Candidate Nuis/native and other workload interfaces are not approved APIs or delivered integrations. The local schema is a Viento review format, not a frozen team-wide interchange contract.

GUI, CLI and Lese have separate evidence scopes even when they share a domain rule. The [0.4.5 declarations](test-results/function-atlas-recalibration-0.4.5/runs.json) cover 32 World operations, [11 host-task reads](LESELANG_CONTROL.md#host-task-read-scope), [six progress reads](LESELANG_CONTROL.md#game-progress-read-scope), two [object action reads](OBJECT_ACTIONS.md), nine [menu operations](LESELANG_CONTROL.md#menu-edit-scope), 32 [film operations](LESELANG_CONTROL.md#film-episode-scope), 22 [film motion operations](LESELANG_CONTROL.md#film-motion-scope) and four preview-task reads. Operations overlap between scopes. The [control guide](LESELANG_CONTROL.md) describes the grants and remaining limits. Task dispatch, artifact acceptance and native Studio delivery require their own evidence.

The [Shorts workflow](test-results/film-shorts/README.md) tracks one episode through native creation, authoring, saved reads, edit handoff, external MP4 review and archive recovery. The working-tree observation covers a synthetic candidate. The [timeline check](test-results/film-timeline/README.md) follows two cuts through frame edits, source seeking, projected cues, Lese inspection and archive recovery. The [playback check](test-results/film-playback/README.md) covers continuous playback and samples the Web Audio signal on both versions. Hardware output latency, rendering and production master approval remain open.

## Maintain the records

To inspect a source release, pass its full local commit ID. The audit reads the atlas from that commit, checks `VERSION` and verifies each distinct implementation file against the recorded SHA-256. The output includes the sorted file-list digest, source function IDs and any working-tree labels in that release. The `--check` form also compares the baseline membership and its pinned atlas with the local Git objects. Both commands are read-only.

```sh
node scripts/function-atlas-release.mjs 375bff3fad36e9671a5e9cff06b6e8b3aa5ee942
node scripts/function-atlas-release.mjs --check
```

For a new reviewed release, save that command's output as `docs/test-results/function-atlas-recalibration-<version>/release.json`. Pin the inventory and the original committed `docs/function-atlas.json` in the same source inspection. The release regression compares the saved inventory, source membership and committed implementation bytes. Keep older receipts and observations intact.

Edit the relationship catalogue only when its relations, evidence or scores actually change. Preserve historical observations and regenerate the original views:

```sh
node scripts/function-atlas.mjs --write --refresh-sources
node scripts/function-atlas.mjs --check
```

Review the affected scope before refreshing fingerprints. Existing historical evidence and the b.4.3 network remain immutable. The legacy `meta.scope` contains an accumulated review history; use the contextual review for the current acceptance summary rather than treating every historical count in that field as today's inventory.

Edit `docs/function-atlas-review.json` for a new scoped observation, gate decision or source-membership fact. Its baseline pins the exact atlas bytes. If the original catalogue changes, inspect that change and deliberately update `baseline.atlasSha256`; the tool never refreshes this pin or promotes a score automatically. Recheck evidence paths and hashes from their real records before generating the two review views:

```sh
node scripts/function-atlas-review.mjs --write
node scripts/function-atlas-review.mjs --check
node --test --test-reporter=tap scripts/tests/function-atlas*.test.mjs
```

The review checks cover exact contexts, required evidence, dependency cycles, stale/unsafe evidence references, source-membership provenance and deterministic views. Normal application test discovery includes these tests. Such checks validate the review machinery; they are not a rerun of all application, engine, installation or device workflows.

The offline review embeds its own data and can filter contexts and gate states without a server. Gate links reveal targets hidden by filters; feature/workflow links open the original atlas. Repository evidence links require preserving the docs directory layout. Neither viewer loads remote scripts or changes author data.
