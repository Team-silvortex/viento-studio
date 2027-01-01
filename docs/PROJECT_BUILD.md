# Build and run 2D scenes

English is the maintained documentation language. The [retained Chinese reference](PROJECT_BUILD.zh-CN.md) preserves the exact previous guide; earlier selection experiments remain in [history](history/project-build-2026-10-25.md).

This experimental workflow builds **saved Scene2D or project assemblies** in the Linux local editing host. See [Status](STATUS.md), [Project workflow](PROJECT_WORKFLOW.md), and [2D feature mapping](FUNCTION_MAPPING_2D.md).

**Deliver project** exports generated source. Its recipient needs compatible Godot, a trusted Bevy data runtime or the configured Bevy Rust toolchain and cache. For a verified Godot assembly, Studio 0.4.3 also offers **View project details → [Export Linux game](LINUX_PLAYER.md)**. This separate ZIP includes a runtime for Linux x86_64 and uses session-only progress. Static preview and actual engine execution remain separate capabilities.

For a project already authored in Godot, [open its project.godot file](GODOT_PROJECT_PREVIEW.md) from the Linux Library. Follow errors between drafts, find occurrences across files, review a batch and rerun a disposable copy. A confirmed save writes the reviewed files to the selected project.

## Review from World

The [selected-object review](OBJECT_ACTIONS.md#review-the-selected-build) opens the Build tab on one saved target. The editor and the `object-actions` Lese scope use the same plan request. The local host sends it to `POST /api/project-build` only after an explicit request. The placeholders below stand for values from one verified result.

```json
{
  "action": "plan",
  "targetId": "<registered object ID>",
  "selection": {
    "worldId": "<World ID>",
    "revision": "<World revision>",
    "objectId": "<same registered object ID>",
    "sourceRevision": "<source revision>"
  }
}
```

| Situation | Result |
| --- | --- |
| Missing or extra selection field, invalid hash, different target ID, legacy `sceneId` with a selection or a selection on another action | HTTP 400 with `build_request_invalid` |
| Different saved World, edited source, deleted registration or non-buildable target | HTTP 409 with `build_selection_conflict` before job allocation |
| Input changes during snapshot capture | The admitted plan fails with a conflict diagnostic and supplies no usable plan |
| A previous task, different backend or another client replaces the review | The dialog discards the result and disables the handoff |
| Successful review | `job.selection` echoes the four fields. An assembly keeps its own `targetId` and returns the entry in `job.plan.entrySceneId`. Explicit generation uses `job.plan.snapshotId` as `expectedSnapshotId` |

Track status through `GET /api/project-build?raw=0`. The existing `cancel` action requires the current `jobId`. The normal Build picker still accepts plans without a selection. A read-only Lese program can prepare the payload and observe a submitted task through separate scopes. The host owns submission, cancellation and permission checks.

**Go to Build and run** reads the saved catalog again before leaving the review. The editor checks the same task, backend, selection, plan and diagnostics, including rows hidden by filters. The read uses `GET /api/project-build?raw=0&refresh=1` and requires `selectionCurrent: true`. It starts no task. If you close the review or begin editing while the read is pending, its reply cannot move you into Build.

An edit to another assembly member can invalidate the plan even when the assembly file itself is unchanged. Return to **World & objects**, refresh and review the target again. In the ordinary Build picker, choose **Check plan**. Once the host reports a changed selection or rejects a snapshot, a cached poll or a reopened panel cannot approve that job again. A fresh plan can still produce the same snapshot. Cancelling an in-progress check remains tied to its own job.

## Compare saved scenes

To see where a change landed, start in **World & objects**. Select a project assembly and choose **Actions and outputs → Review build plan**. After a successful plan, edit and save one scene, refresh the World and review the same assembly again. **Since the previous review** is available even when both plans have no problems.

For example, moving the actor in *Out of health* changes that scene's source and actor data. Expand **Unchanged inputs** to check the other scene. Changing a shared actor can affect both scenes without changing either scene file.

The assembly has its own change summary. Renaming or moving the assembly file is reported separately from editing its contents. Both notices can appear together. Moving only the assembly leaves all scene inputs unchanged.

| What you see | What to check |
| --- | --- |
| **Scene source changed** | Saved bytes differ, including formatting. Listed areas identify resolved inputs that also changed. |
| **Scene file moved or renamed** | The same registered member has a different path. A move by itself leaves actor data and scene settings unchanged. A simultaneous edit can show both the move and the affected areas. |
| **Related inputs changed** | The source stayed the same. Inspect the listed areas, such as actors, resources, behavior bindings or audio. |
| Added or removed scenes | Numbers belong to the corresponding plan. A removed scene has no shortcut into the current project. |
| **Unchanged inputs** | The scene source and its resolved inputs match. The entry, ordering or input map may still have changed for the assembly. |

Use **Open scene source** on a current row to inspect it. The editor verifies the saved selection and the scene again before switching documents. An unsaved edit keeps **Review target again** disabled. Save explicitly, then choose that action to check the original assembly. You can also recheck without editing. The ordinary **Check plan** view can display the comparison. To open a scene from it, begin a review from **World & objects**.

If another tool moves a member, refresh **World & objects** and review the assembly again. You can open the new path directly from that review. Studio checks the registration and saved bytes before updating the member's catalog row. If another document occupies the new path in the editor, keep your draft and review again after using **Refresh preview** in Edit mode to update the document list. Opening a source never recreates the old file.

Only consecutive successful plans for the same assembly, World, project and backend count. An intervening task or a closed workspace breaks the pair. If the target or source has changed, refresh and choose it again. A comparison carries no author approval. Build and play the result to check what the audience will see and hear.

[Initial results](test-results/assembly-review-inputs/README.md) · [Member moves and field origins](test-results/native-scene-review/README.md) · [Read the same comparison through Lese](LESELANG_CONTROL.md#compare-saved-scene-inputs)

## Fix a diagnostic and review again

1. In **Current task problems**, choose **Open source** on a completed plan or build diagnostic with a saved location. Check the highlighted value and the original build target above the editor. A problem in a member scene can belong to the entire assembly.
2. Edit the source and use the ordinary Save action. **Review target again** stays disabled while the editor has unsaved changes. Saving alone starts no task.
3. Choose **Review target again**. Studio checks the saved file, original target and backend, then requests a fresh plan. For example, fixing `/actors/0/speed` in a non-entry scene checks the whole assembly again, including its entry scene. A later picker selection has no effect.
4. Check the new problems or choose **Back to source**. A clean plan clears the previous highlight. **Go to Build and run** transfers a successful plan for explicit generation and execution.

If you resume working in the source editor while Studio is checking the saved file or looking up actions, Studio drops the pending lookup. Choose **Review target again** when ready. Once the review opens, the Build panel owns the task. Refreshing an interrupted review keeps the source status from that attempt.

If **Open source** is still locating a field in the current document, press Tab to cancel the lookup. Close the problems list to return to the original diagnostic and selection. You can continue with F8 or the file buttons without waiting for the old reply. F8 and the file buttons check the destination before switching files. Clicking another document directly in the list selects that document first.

If another editor changes the saved source, inspect both versions before saving again. Refresh **World & objects** and select the original target again if its identity or registration changes. Studio keeps this shortcut only for the current editor session. **Dismiss**, switching documents or disabling Build clears it. Runtime problems, frozen-only targets and rows without a saved location do not offer this shortcut.

See the [browser and native VM checks](test-results/world-build-repair/README.md), [review session checks](test-results/build-review-session/README.md) and the [read-only task interface](LESELANG_CONTROL.md#host-task-read-scope).

## Compare consecutive plan reports

After **Review target again**, check the totals in **Current task problems**. These totals cover the entire plan even when filters hide some rows.

| Group | What it means | What to do |
| --- | --- | --- |
| Resolved | The previous plan reported an issue that the new plan no longer reports. | Expand **View issues no longer reported** to check the old code, file and field. These locations are read-only. |
| Remaining | The new plan still reports the same code for the same file and field. | Use **Open source** on the current row to inspect its latest location and severity. |
| New | The current report has an additional occurrence. | Inspect the new row. Fixing one problem can expose another check. |

For example, suppose a scene has invalid `speed` and `color` values. You fix `speed` and introduce an invalid `size`. The next plan shows **1 resolved, 1 remaining and 1 new**. If the next edit fixes both values, the following plan shows **2 resolved**. It compares against the immediately preceding plan.

Studio matches the diagnostic code, saved source path and property path. Repeated matches pair in report order. Changes to messages, severity, line numbers, offsets or the file revision do not by themselves create a new issue. Moving a file or reordering an array can change the path. Resolved means absent from this report. It does not certify every possible runtime path.

The local editor needs both consecutive reports for the same workspace, backend and target. A missing previous report, an intervening task, cancellation, conflict or truncated result can leave the comparison unavailable. Rechecking after a **generation** failure checks the plan only. Generate the reviewed project explicitly to verify that failure.

[Reproduction and results](test-results/build-diagnostic-changes/README.md) · [Lese task reads](LESELANG_CONTROL.md#host-task-read-scope)

### Compare changes by file

Expand **Changes by file** under the report totals after a second review of the same scene or assembly. Each row shows how many problems disappeared, remained or first appeared in that file. Repeated reports at the same field count separately. The table covers both complete reports even when you narrow the list below it.

| Source file | Resolved | Remaining | New |
| --- | ---: | ---: | ---: |
| `demo.json` | 1 | 1 | 0 |
| `audio.json` | 0 | 1 | 0 |

In this example, fixing the color in `demo.json` left a speed error in each file. Select **demo.json** to narrow the current list and the read-only history to that file. Select it again to see all files. Both actions preserve your search, severity and change filters.

Files with current problems appear first, followed by files with only resolved issues. Choose a resolved file to expand its history while other files still have problems. No historical entry can open an outdated source range. If the entire report is clean, the table stays available for reference and the file buttons disappear. **No file** groups problems without a source path. Its counts are included in the totals.

[Browser and native verification](test-results/build-diagnostic-files/README.md) · [Read changes by file in Lese](LESELANG_CONTROL.md#read-changes-by-file)

### Open a count and return to your filters

1. In **Changes by file**, choose a nonzero **Remaining** or **New** count. For example, select the **1** under **Remaining** for `audio.json` to see its speed error. Studio selects that file and change, clears search and includes all severities. Focus moves to the results summary.
2. Press **F8** for the first matching saved location or **Shift+F8** for the last. A problem without a saved revision appears in the list but has no source shortcut. Use **Back to problems** after inspecting an unchanged source.
3. Choose **Restore previous filters** to return to the original file, change, severity and search. You can follow several counts and still return to the first button you used. **Clear filters** shows the entire current report.

Restore is available when the count changes your filters. Editing a filter, selecting a filename, clearing the filters or replacing the comparison ends that return path. A [comparable recheck](#keep-filters-when-rechecking) can carry over the active filters only. Resolved counts, zeros and the **No file** row are read-only.

[Count navigation checks](test-results/build-diagnostic-counts/README.md) · [Follow the same count in Lese](LESELANG_CONTROL.md#follow-a-file-count)

## Navigate filtered problems

In **Current task problems**, combine severity and a search term with the **Change** filter. **New** and **Remaining** appear when two consecutive plans can be compared. **All changes** removes the change condition and leaves the other filters in place. Search also matches translated messages. The comparison totals always refer to the entire report.

| Action | In the problems panel | In the source editor |
| --- | --- | --- |
| **F8** or **Next problem** | Open the first matching saved source. F8 confirms a [focused recommendation](#continue-after-a-repair) when present. | Move forward in the captured order |
| **Shift+F8** or **Previous problem** | Open the last matching saved source | Move backward in the captured order |
| **Open source** on a row | Start at that specific problem | The position label counts only eligible rows |

The order follows the report, wraps at either end and skips resolved entries and rows without a source path and saved revision. For example, search for `/color` under **Remaining** to focus on the outstanding color issue. Clear the filters to include a newly reported size issue too. With two or more eligible results you can use the buttons below the source or press the shortcuts again while the editor has focus.

The editor checks the task and destination revision before moving. If either has changed, review the target again. A location without an exact, current range can open the document without selecting a field. Unsaved edits block stepping. Saving retires the old order and keeps **Review target again** available. Navigation alone never saves, submits another plan or generates a project.

### Filter by source file

Choose **Source file** to see problems for one document. For instance, both `demo.json` and `audio.json` can report an invalid `/speed`. Choose `demo.json`, search for `/speed` and press F8 to open the first matching saved location in that file. Choose **All files** to widen the search while keeping the other filters. **Clear filters** resets all four controls.

- The number beside a file counts all its problems in the current report. The selector stays populated when other filters match nothing. Rows without a source path appear under **All files** only.
- Matching uses the complete, case-sensitive path. The selector shows the parent directory when names repeat. A location without a saved revision still contributes to the count. F8 skips it.
- A comparable recheck keeps your file selection. If the selected file has no reported problems left while another file still has issues, Studio shows a zero count and names the file. Use **Next file** to continue with the same filters when another file matches. The comparison table still covers the whole report. The read-only history follows the selected file.

[Two-scene verification](test-results/build-diagnostic-source/README.md) · [Read the same file through Lese](LESELANG_CONTROL.md#filter-diagnostic-indices-by-source-file)

### Move between matching files

In **Current task problems**, select **Remaining**, **Error** and search for `/speed`. If two scene files match, choose **Next file** to inspect the first one. The position shows **File 1 / 2**. Choose **Next file** again to inspect the other scene without changing your search, severity or change group.

| Starting point | Next file | Previous file |
| --- | --- | --- |
| All files | First matching file | Last matching file |
| A selected file | Next match in report order, wrapping at the end | Previous match, wrapping at the start |
| A file that disappeared after a repair | First remaining match | Last remaining match |

The controls appear when the picker contains at least two paths, including a retained file with zero issues. The order follows the first appearance of each path in the complete current report. Multiple matching issues in a file count once. A path without a saved revision can still show problems. Entries with no path stay under **All files**. Both buttons are disabled when there is no other matching file.

In the problems panel, the file buttons change the list only. Press **F8** to open the first eligible problem in the selected file. **Back to problems** returns to that row. If you started from a [file count](#open-a-count-and-return-to-your-filters), stepping between files keeps **Restore previous filters** available until you reach the original selection or edit a filter manually.

[Two-file walkthrough](test-results/build-diagnostic-file-steps/README.md) · [Check the file order in Lese](LESELANG_CONTROL.md#list-files-with-navigable-matches)

### Visit another file from the source editor

Open a problem from a review and look for **Previous file** and **Next file** beside the source. Both buttons open the first matching saved location in the destination file. Hover over either button to see the full path. The file order follows the report and wraps in both directions.

For example, search for `/speed` in a two-scene assembly. Open the error in `demo.json` and choose **Next file**. Studio selects the speed value in `audio.json` when the report has an exact range. **Previous file** takes you back to the speed issue in `demo.json` even when a color problem appears earlier in that file.

| Starting scope | File buttons in the source editor | F8 and Shift+F8 |
| --- | --- | --- |
| All files | Keep **All files** and visit the adjacent matching file | Continue through matching problems across all files |
| One file | Move the file filter to the destination after it opens | Step through the destination file’s matching problems |

Search, severity and change stay in effect. If two files each have one eligible issue, you can switch files even when the problem buttons are hidden. A file with only unversioned issues remains visible in the problems panel but has no source destination.

**Back to problems** returns to the current issue in the same verified report. Unsaved edits block both kinds of navigation. Saving ends the old walk. Choose **Review target again** to check the original scene or assembly with the active filters. If the destination changed externally, Studio keeps the current source and selection.

[Browser and Rust VM checks](test-results/build-diagnostic-editor-files/README.md) · [Read the same destinations through Lese](LESELANG_CONTROL.md#list-files-with-navigable-matches)

### Return to the same report

Choose **Back to problems** above an unchanged source to inspect the same report again. Studio checks the saved project and current task without saving, planning or generating anything. The list keeps its file selection, search, severity, change filter and comparison totals. Focus returns to the row you opened. If a filter hides that row, focus goes to search.

Choose **Back to source** to resume at the same selection. The next F8 or Shift+F8 uses the latest filters. The problem buttons need two eligible rows in the current scope. The file buttons need two eligible files across the matching report. Hiding the current row disables both groups. You can still return to the list and widen the search.

This shortcut needs a complete, finished plan for a saved scene or assembly selected in World. A draft blocks it. Saving, a changed project revision (including a change to another scene), a replaced task or a changed backend invalidates the old report. Use **Review target again** to request a fresh plan. A generation error or a plan without a saved World selection also requires a fresh review.

[Browser and native checks for returning to a report](test-results/build-diagnostic-return/README.md)

### Keep filters when rechecking

From a plan problem, open the source and choose **Review target again** after inspecting or saving your edits. When Studio can compare the two consecutive plans for the same target and the new report still has problems, it carries over **Source file**, **Change**, **Severity** and your search text. If you only inspected the source, F8 starts with the first eligible match. After a save, see [Continue after a repair](#continue-after-a-repair). Source ranges, positions and expanded rows from the previous plan are discarded.

For example, filter for **New** errors containing `/size`. Recheck without changing that value and the same error now counts as **Remaining**. You will see zero matches even though the report still has errors. Use **Clear filters** to show all current problems and return focus to search. This makes no build request and leaves the source untouched.

Starting a new review from World, switching backends, receiving an incomplete report or finishing with a clean plan resets the filters. A normal refresh leaves your latest choices alone. Filters stay in the editor and are never stored in the project or sent with the plan.

[Recheck and cross-file verification](test-results/build-diagnostic-recheck/README.md) · [Browser and native VM checks](test-results/build-diagnostic-navigation/README.md) · [Read matching indices in Lese](LESELANG_CONTROL.md#read-navigable-diagnostic-indices)

### Continue after a repair

Open a problem from a saved scene or assembly plan. Edit the source, **Save**, then choose **Review target again**. Studio highlights one matching problem and focuses **Open source**. Press **Enter** or **F8** to open it at the new location. The review stays open until you choose where to go.

| Label | How Studio chooses a location |
| --- | --- |
| **Still reported** | The issue you edited still appears in the new plan. Check it first, even if its line moved. |
| **Next to review** | Follow the old report from the edited issue, wrapping once. Take the first surviving match with a saved location. |
| **New issue to review** | No earlier issue qualifies. Take the first eligible new issue in the new report. |

For example, you fix speed while color is still invalid. The new report lists a new size error first and color second. Studio highlights color. Press **F8** to inspect color or choose size directly. The list stays in report order.

- The four filters still apply. If a selected file has no matches and another file does, focus moves to **Next file**. Choose it to switch files. **Clear filters** widens the search.
- If you interact with the dialog while the check runs, Studio leaves focus alone. Editing a filter clears the highlight. A refresh never moves focus back.
- A clean report, an unrelated or incomplete plan, or a recheck without a save has no recommendation. Saving does not start a review, and a review never opens a source automatically.

[Browser and VM results](test-results/build-diagnostic-continuation/README.md) · [Four-scene repair cycle](test-results/game-progress-recovery/README.md#four-scene-repair-cycle) · [Follow the same issue through Lese](LESELANG_CONTROL.md#continue-after-a-saved-repair)

## Saved target and replay

A saved Scene2D and a project assembly can each be selected by registered ID or exact source path. Capture and replay use the same target resolver. Replay reconstructs the plan from the frozen source without opening the author project, then compares the complete plan. The snapshot format remains at version 1. Godot and Bevy include the selector in adapter fingerprints, so a newly generated project can have a different build identity for the same source snapshot.

To share the selected JSON as a reading copy, use [World document export](OBJECT_ACTIONS.md#export-the-selected-document). That path handles owned documents and referenced media independently of runtime validation.

<a id="运行记录与留存"></a>
## Runtime records and retention

To verify a checkpoint across launches, use [Playtest with saves](EDITOR_PROGRESS.md). Select a compatible JSON profile and review a Studio slot before each run. Ordinary preview and Extended playtest keep that slot closed.

For a longer interactive session with repeated restarts, select a Godot assembly, build it and choose [Extended playtest](PROJECT_PLAYTEST.md). The CLI equivalent is `--command run --build "$BUILD_DIRECTORY" --godot "$VIENTO_GODOT_BIN" --playtest`. It records periodic observations and final counts for up to 45 minutes. Use the ordinary modes below for full event inspection and verification cases.

For a Godot assembly, **Window preview** in the editor or `--window --interactive` on the CLI can now run past 1 MiB of cumulative output. The [run log](BACKEND_MIDDLEWARE.md#interactive-project-output) retains up to 1 MiB across both pipes, including earlier errors. Excessive bursts can still stop the process. The editor's five-minute window timeout and gameplay budgets still apply. If a frozen build reports `runtime_adapter_changed`, regenerate it from the saved project.

The UI keeps the latest 32,768 UTF-16 log units and 128 raw event summaries with total, retained and removed counts. Cropping avoids splitting surrogate pairs. Removing older detail preserves the execution outcome and the effects of admitted events.

Ordinary interactive project sessions (`smoke:false` without `--playtest`) retain 128 raw frames plus `eventRetention`/independent `lifecycle`; bounded smoke/replay retains complete records within 4096 frames. Pure readers default to4096 but hosts may choose smaller windows. Current callbacks still receive every newly admitted frame. Semantic state/event/audio/animation/causal ledgers do not disappear with raw tails. Suite transitions clear the previous case's detail, preserving removal counts. Legacy hosts without retention metadata make no completeness claim.

Ordinary Godot project sessions expose the following observations.

| View | Meaning and retention |
| --- | --- |
| `executionClock` | Actual idle/physics frame pairs, seven cumulative budgets/window deltas; latest 32 windows with removed count |
| `causalAnchors` | Unsettled deliveries and referenced entry/completion provenance, separate from raw-frame/time-window retention |
| `executionFrames` | Exact admitted business-receipt engine counters, consecutive position, business identity; latest 128 |
| `animationRequests` | Request IDs, acceptance clock, binding/target, evidenced apply/discard;128 terminal tail plus all pending |
| `audioRequests` | Independent audio IDs/budgets/terminal tail; actual playback/stop receipt, not speaker output |
| `eventPositions` | Exact publication and handled/skipped receiver frame positions; latest 32 settled publications plus all pending |

Cancellation/notification failure keeps the last valid incomplete snapshot. `pending` means insufficient outcome evidence; a callback may already have executed. Do not infer cancellation/non-execution or invent discarded results. Removed frame positions are not reconstructed from older anchors. Event positions have a separate read-only UI tied to the frozen task/backend. See [Middleware observation contracts](BACKEND_MIDDLEWARE.md).

The finite modes retain cumulative limits of 128 event publications, 1,024 state changes, 256 audio commands, 256 animation commands and 64 visits, plus frame, output and time limits. Shared budget accounting does not reset business IDs, queues, or causal ledgers. Historical validation counts remain in their respective reports.

<a id="从内置编辑到工程交付"></a>
## From authoring to generated delivery

Create setting documents/fields, explicit [projections](OBJECT_PROJECTIONS.md), and scene instances. Save optional behavior/audio/animation/physics/camera/HUD declarations, then check/build a scene or [assembly](PROJECT_ASSEMBLY.md). Successful output can be reviewed in **Backend projects → Details → Deliver project** and exported as `.viento-build.zip`.

Delivery includes inventory-approved generated scripts/assets, not original author snapshots, logs, tools, caches, or binaries. Use `.viento.zip` for the complete editable source project. Scene3D has a separate path. Source TXT and generated state-table editing are built in; external IDE/LSP is still separate work.

<a id="文件内片段组合实验"></a>
## Composition recipes

`scene:compose` expands repeated file-local fragments into existing Scene2D v3 using explicit instance/group IDs and overrides. Default CLI output is stdout; `--emit bundle` adds original recipe digest/JSON-Pointer provenance. It neither writes/registers documents nor starts an engine.

Saved/current-draft recipe previews locate templates, overrides, offsets, and IDs. [Composition editors](SCENE_COMPOSITION.md) review and apply source drafts independently. A recipe preview does not authorize Scene2D layout writes. Materialize a new ordinary scene before runtime building; generated scene edits do not write back to its recipe.

<a id="编辑器工作台"></a>
## Build workbench

Configure trusted local startup environment, never through HTTP/model input:

| Backend | Configuration | Execution |
| --- | --- | --- |
| Default Godot 4 | `VIENTO_GODOT_BIN=/absolute/path/to/Godot` | Build, headless, supported windows |
| Bevy data | `VIENTO_EXECUTION_BACKEND=org.viento.bevy`, `VIENTO_BEVY_BIN` | Trusted headless data runtime |
| Bevy Rust | `VIENTO_EXECUTION_BACKEND=org.viento.bevy-rust`, `VIENTO_BEVY_RUST_CARGO`; cold compile may need `VIENTO_EXECUTION_TIMEOUT_MS=300000` | Offline Cargo build/check and bounded headless run |

One backend is fixed per service start; author backend choices do not switch it. No configured tool still permits static preview/neutral plan checks. **Check tool identity** explicitly probes compatibility/version without a build task or source write; refresh never launches it automatically. Failed probes do not disable neutral planning. Actual build/run rechecks identity. See [Bevy](BEVY_BACKEND.md) and [Middleware](BACKEND_MIDDLEWARE.md).

1. Save drafts, open **Build & Run**, select a registered scene or assembly.
2. **Check plan**; inspect source/resource/binding counts and snapshot identity. Then explicitly build. Changed author input invalidates old approval.
3. Explicitly **Headless test** or **Window preview** the successful frozen output. Later author edits require another build.
4. Inspect [runtime objects](RUNTIME_OBJECTS.md), events, diagnostics, logs, and source mappings. State changes without new position samples are labeled.
5. Inspect backend-project inventory/provenance, then explicitly prepare/download delivery. Later author edits cannot leak into it.
6. **Cancel task** requests a stop for the displayed job ID. **Back to editor** or **Esc** closes the panel and leaves the job running. Reopen it to check progress. Shutting down the service or project stops the job and waits for exit. Delivery has separate cancellation and cleanup controls. Finish or cancel an open desktop save dialog first.

While the host is stopping a job, a second click cannot send another cancellation. If a reply is lost, wait for the next status check or choose **Refresh status**. A failed check keeps the button locked until a valid status arrives. If the job is still running and the host reports no cancellation in progress, you can try again. When another client starts a new job, the panel shows the new job's own controls even if it missed the previous job's final status. [Lese task reads](LESELANG_CONTROL.md#host-task-read-scope) remain read-only. Cancelling an observation leaves the engine job running.

One service has one task slot, including delivery until ZIP writing and final verification end. Window stages allow five minutes. Headless execution defaults to 30 seconds. The host accepts `VIENTO_EXECUTION_TIMEOUT_MS` from 1 to 300000 ms. Browser requests cannot override it. Successful projects persist in a local catalog across service starts but require revalidation and explicit run selection. Auto-cleanup retains the latest three service-owned unchanged ordinary outputs; external changes/new files/links/reports prevent deletion and are explained. Other sessions/CLI output are not silently adopted or cleaned. See [Backend projects](BACKEND_PROJECTS.md).

If saved source goes offline after a successful capture, existing frozen tasks/builds remain inspectable/runnable and the last scene list gets a separate source warning. New plans/builds need source restored; an initially invalid project still fails.

Only Linux local edit service exposes the build routes. Loopback connection, Host/Origin, and write authentication are enforced. Clients submit scene/build/task IDs, not executable/output paths or commands. Inspection accepts optional instance/definition filters. Source CLI can choose a registered backend/tool explicitly; `--godot` is a legacy Godot alias. Neutral `plan` is read-only; backend-specific `plan` also checks capability admission.

```sh
node scripts/project-build.mjs --command tool-check --backend org.viento.bevy --tool /absolute/path/to/viento-bevy-runtime
node scripts/project-build.mjs --command tool-check --godot /absolute/path/to/Godot --timeout-ms 12000
```

Tool-check needs no project/output, permits1–12000 ms, exits0 on success/1 otherwise, and omits local paths from `toolStatus`.

<a id="运行验收用例"></a>
### Runtime cases

Supported frozen plan 2 can combine control input with expected position/state in [runtime cases](RUNTIME_CASES.md). CLI `run --runtime-case /absolute/path/to/case.json` is mutually exclusive with `--control-program`. Execution success and assertion pass differ: failed assertions are failures; cancel/timeout/missing samples are incomplete. Explicit save/load/Save As registers scene-bound cases, packaged with dependencies; CLI reads wrappers or original pure cases. [Suites](RUNTIME_CASE_SUITES.md) and [reports](RUNTIME_CASE_REPORTS.md) are separate. Behavior/audio/animation/physics support must not be inferred from simple plan 2 replay.

<a id="有限控制回放"></a>
### Bounded control replay

For supported behavior-free plans, **Edit control replay → Control replay** edits four directional booleans and bounded steps. Schema1 remains global; schema 2 targets frozen plan 2 instance IDs, with omitted instances released each step. **Generate input example** explicitly replaces JSON with global/single-instance input. Run uses approved frozen output, shows samples/completed steps, and writes no author source. Normal headless smoke remains unchanged.

CLI `--control-program` cannot combine with windows/capture/interactive. Limits:1–64 steps,≤0.25 s each,≤8 s total, final release, object-count×steps≤1024. Schema2 also≤128 rows/step and1024 rows total; unknown targets fail before run. Files≤16 KiB for schema 1/256 KiB for schema 2. HTTP accepts pure `controlProgram`, never paths/commands. See [Runtime control](RUNTIME_CONTROL.md).

<a id="物理输入回放与验收"></a>
### Physics replay and acceptance

Separate editors provide five-action,30-step fixed physics input for restricted Godot single-scene assemblies without behavior/audio/animation. Version1 is global; version 2 targets up to eight qualified `arrows` characters. **Convert to per-character input** and the target selector change editing scope without dropping other targets. Frozen-plan eligibility and budgets are checked before task creation, including embedded case input.

Replay and acceptance documents save independently and migrate with scene dependencies; rebuild after import. HTTP/Node use `physicsControlProgram` or `physicsReplayCase`; no CLI physics-file option is provided. See [Physics replay](SCENE_PHYSICS2D.md#物理项目输入回放).

<a id="场景预览选项卡"></a>
## Static scene preview

Select a scene in **Build & Run → Scene preview** without launching/configuring an engine. Saved declarations provide background, decoded images, centers, effective sizes/colors/draw order, and projection inheritance. Zoom/fit/pan/grid and object selection affect views only. **View field source** locates scene overrides or projection inheritance using checked revisions/UTF-16 ranges; stale/approximate ranges preserve the current cursor/draft.

**Edit scene layout** opens position-only drafts; **Edit scene** opens the full form. Save then refresh, or explicitly **Preview saved scene** after external edits. Invalid saved source clears the old image; invalid current draft retains the last valid image with separate image/diagnostic provenance. Scene switches clear results; closing cancels requests and releases resources. Switching tabs does not cancel builds.

Static preview never advances movement/state/behavior. A valid geometry image may coexist with invalid bindings. Browser image/font/SVG rendering is not pixel-identical Godot proof. Rust/WASM owns layout geometry/history and strict source coordinate patches; unavailable core leaves saved preview working, and an old layout-only core cannot patch source.

`POST /api/scene-preview` captures the same source/registration/resource hashes and returns portable data plus session resource URLs. GET reads frozen images, DELETE releases. Local auth applies. At most two snapshots/128 MiB images,10-minute expiry, service-exit cleanup; no project/disk preview cache.

<a id="预览当前场景原文草稿"></a>
### Preview the current source draft

For a registered Scene2D v1/v2/v3 in source mode, modify JSON and **Preview current draft** for that same scene. Valid content updates canvas/outline/provenance; partial JSON retains the last valid view but shows current diagnostics. Returning to the same scene reparses the current page draft; page reload does not restore preview cache.

Source navigation requires an exact draft digest; inheritance still navigates saved projection source with normal unsaved-draft protection. Drafts≤128 KiB UTF-8. Resources/relations/projections remain saved inputs; missing registrations produce diagnostics, not auto-links. Changed external save baselines reject preview while preserving input. New unregistered scenes, multi-file drafts, and shared cross-view undo are absent.

API accepts `{sceneId,draft:{sourcePath,baseSourceRevision,content}}`; path must match, base revision is `sha256:`. Reply includes base/draft revisions and ranges but no executable snapshot or scene-edit permission. Invalid/oversize draft returns400, overall JSON>1MiB413, baseline conflict409. Nothing is written.

<a id="调整当前文本草稿的布局"></a>
### Adjust layout in the text draft

After a matching valid draft preview in source mode, **Adjust draft layout** supports drag/nudge/numeric/group movement/alignment with existing Rust geometry and100-batch history. **Preview layout changes** shows complete candidate text; explicitly **Apply to text draft** replaces changed coordinate tokens only, preserving IDs/groups/inheritance/BOM/CRLF/unmodified text. Later gestures invalidate review.

Application closes/repreviews. Ordinary Save persists; returning exactly to the saved baseline clears dirty state. Cancel discards only unapplied positions. Changed text/path/session/save-baseline rejects old application; refresh before trying again. No field/section/other-document/stale-image application, cross-view undo, or layout-history restoration. Result remains≤128 KiB.

Patching does not read disk. External edits are caught by later preview/ordinary Save using the original baseline, preserving conflicts. This path uses no World command, metadata/asset/projection write, or build task. It is separate from the saved-scene transaction below.

<a id="编辑场景布局"></a>
### Edit saved scene layout

From a loaded saved preview, **Edit scene layout** requires edit permission, `scene.update`, matching source/revision, no other draft, and no running build task.

1. Click a canvas actor; Shift/Ctrl/Cmd toggles selection. Clicking an already-selected actor preserves the group; a list name selects only one. List checkboxes, Select all/Clear, or focused Ctrl/Cmd+A also work. Blank click clears selection.
2. Drag selected actors together or nudge1 unit with arrows/10 with Shift. Relative offsets stay; bounds±100000 clamp common movement. Fractions survive unsnapped movement.
3. Single selection exposes center X/Y, including decimals.32-unit snap uses the grabbed actor center as anchor, preserving spacing; coordinate bounds take priority. Grid display is independent; numeric/nudge editing ignores snap.
4. Two or more selections enable left/center/right/top/middle/bottom alignment by effective logical rectangles and union bounds. It changes one axis; out-of-range batches fail together.
5. Blank/Space/middle drag or Pan mode moves the view; Esc cancels a temporary drag. View movement/selection/zoom does not edit author coordinates.
6. Undo/redo retains100 batches; group drags/nudges/alignment count as one. Ctrl/Cmd+Z, Shift+Ctrl/Cmd+Z, Ctrl/Cmd+Y work.
7. **Preview layout changes → inspect complete saved scene → Save layout**. Any further position edit invalidates review. Save refreshes preview/invalidates the plan; rebuild to run it.

Only existing actor positions change. Sizes/images/projection inheritance/null/omitted fields/groups remain. Scene v1/v2/v3 is preserved. Save uses `scene.update` revision checks, lossless transform, and recovery. Selection/history are page-local, not author/package/build data. External changes preserve draft and reject old baseline. Reload requests discard confirmation.

An unknown save locks resubmission. **Check save result** rereads World/source, verifies identity/path/revisions and complete declaration semantics; matching content confirms, otherwise retain/reload/inspect. A successful save followed by preview failure is reported separately. Panel/page/desktop close guards include this draft/busy state; crash recovery is not guaranteed.

<a id="世界工作平面与运行视口"></a>
### World workplane and runtime viewport

Actors outside `[0,0]…viewport` remain visible/selectable/editable in world coordinates. **Fit runtime viewport** (0/Home), **Frame all objects** (viewport plus all logical rectangles), and **Frame selection** change view only. Search does not change framing membership. Resize keeps the framing mode; manual pan/zoom keeps world center.

Grid extends into negative visible coordinates,≤256 lines/axis, doubling spacing at distance; snapping stays32 units. Zoom ranges0.0001%–1600%. Logical position/size determines framing, not temporary animation offsets/rotation/scale. This is not the [runtime camera](SCENE_CAMERA2D.md) or an author/protocol upgrade. See [World-workspace evidence](test-results/scene2d-world-workspace/README.md).

<a id="屏幕-hud"></a>
### Screen HUD

Select a saved scene → Scene HUD; author fixed/state text and bars, anchors, temporary samples, full review, explicit save. First creation atomically saves source/two registrations. Runtime requires an assembly and adds a read-only 0.45 display layer without a business-protocol upgrade. Preview reads no running state. See [HUD](SCENE_HUD2D.md).

<a id="创建场景"></a>
## Create a scene

In **Build & Run → Create scene**, choose an existing type, JSON path, title, viewport/background, and registered object actors. New scenes default to v2. Set instance position/size/color/speed/arrows-or-none and optional image; no image displays a rectangle. Reuse an object or **Duplicate instance** for a new instance UUID; reorder to change drawing order while retaining identities.

For blank projects, first **World & Objects → Create object**, using the ordinary `document` type if desired. Import images through its Insert media, then save/finish drafts. Neither characters nor scenes require a fixed type name; drama's prose scene type is not automatically executable.

**Preview scene → inspect complete JSON/dependencies → Save scene** publishes source/registration plus derived object links/image bindings in a recoverable transaction. It never auto-runs. Changed input or saved state invalidates preview; reload/review while retaining inputs. Cancel/Esc/close/page departure guards drafts; no crash recovery is promised. Real resource bytes/decoding are checked during capture/import.

<a id="使用同一-oc-的不同投影"></a>
### Use different projections of one OC

Only [projections](OBJECT_PROJECTIONS.md) with Scene2D runtime mappings enter the picker. **Use projection defaults** inherits size/color/speed/controls/image; position remains scene-owned. v2 supports repeated projection instances; v1 still identifies actors uniquely by referenced object. Non-runtime literary/drama/visual-novel projections are not listed.

Enable individual overrides as needed. Omitted image inherits; `imageResourceId:null` explicitly removes it. `useProjectionDefaults:true` works in handwritten source too. Old explicit scenes retain behavior. Build provenance records the original OC and routes inherited/local diagnostics to their real source.

<a id="编辑已有场景"></a>
## Edit an existing scene

To change one actor's speed, color or controls, [select that instance in the saved preview](OBJECT_ACTIONS.md#edit-one-instance). Preview the edit, apply it to the original source draft, then save. Check the instance ID when two actors share a name. Restore inheritance to follow a projection again. An assembly uses the saved scene on its next review and build.

To change the shared projection, [review the instances that inherit the edited fields](OBJECT_PROJECTIONS.md#review-a-shared-change). A local override can have the same speed as the default and still stay fixed when that default changes. Check the coverage notice before relying on an empty list. You can [keep a shared draft in the window](OBJECT_PROJECTIONS.md#keep-one-instance-at-its-current-speed) while you give one instance an exception. Rebuild after both saves to run the final combination.

Select saved scene → **Edit scene**. The form checks saved World/source and fixes UUID/type/path. Change title, viewport/background, actor references/configuration; add/remove/reorder/duplicate instances without deleting definitions, retaining1–128. v1 stays object-unique until explicit **Enable scene instances**, which seeds instance IDs from old object IDs; only reviewed save upgrades to v2.

Inheritance/overrides/null/omitted fields are preserved. **Preview changes → inspect actual source → Save changes** updates only current source and necessary metadata. Unchanged JSON tokens/BOM/line endings/format survive, matched by object(v1)/instance(v2/v3). No-op creates no transaction. Stale review rejects with inputs retained; an unknown outcome must verify content, not merely UUID existence.

Added references/images append missing dependencies. Removed actors/replaced images do not automatically remove old metadata; packages may retain historical dependencies while runtime uses current declarations. No downgrade/type/path migration or arbitrary code execution. Unknown fields/invalid data that cannot be represented losslessly require source repair. Save invalidates old plans; refresh does not reauthorize them.

<a id="场景分组与大纲"></a>
## Groups and outline

**Enable scene groups** explicitly upgrades a v2 draft to v3; v1 enables instances first. Preview/save is required; cancellation does not convert disk. Groups have stable IDs, names, optional parents, and instance assignments. Only empty groups without child groups can be removed. Outline collapse/search is view-local, retaining matching ancestor paths/descendants. Layout group selection selects descendants in actor order for existing batch movement/alignment/undo.

Groups are organization, not transforms/visibility/events. Coordinates remain absolute, actor array retains draw order, changing parents does not move actors, and collapsing does not hide canvas objects. v3 requires `groups`,0–128 entries,≤16 levels; names1–160 nonblank units/no controls. IDs cannot collide with groups/instances; missing parents/cycles/dangling membership fail with source paths. Root membership omits fields, not `null`. Groups migrate in source but create no World objects. Behavior-free v3 still compiles plan 2; independent `sceneStructure` supplies preview organization. Saving changes the source/snapshot and requires rebuild.

<a id="场景命令"></a>
## Scene commands

<a id="场景创建命令"></a>
### `scene.create`

GUI, HTTP, and `world.mjs --request` share `mode`, `worldId`, `baseRevision`, `actorRef`, new `objectId`, existing `documentType`, `sourcePath`, complete JSON `content`. Path must be `.json` inside the document root. Review/save share UUID/revision. The service derives metadata dependencies; callers cannot inject registrations. Invalid scenes return planner diagnostics through `world_scene_invalid`; ordinary object conflict rules apply.

Restricted transaction intent5 adds one source/registration and validates derived metadata, other registration hashes, and both targets during recovery. Older intents keep their rules. It does not widen property-only `changeset.apply`. See [Transactions](WORLD_TRANSACTIONS.md).

<a id="场景更新命令"></a>
### `scene.update`

Updates include existing `objectId`, `objectRevision`, `sourceRevision`, full candidate and ordinary World/actor fields. UUID/type/path stay fixed; same-version edits or explicit upgrades only. `changes[0].afterText` is the actual source-preserving output.

Valid original/metadata and complete candidate planning are required. Restricted intent8 guards source/registration even if metadata is unchanged; no-op is `unchanged`. Recovery replays the restricted transform/dependency additions and other-registration hashes without rewriting other actor source. Legacy v1 recovery retains old duplicate-key handling; v2/v3 rejects duplicates/index over-budget. This is not an arbitrary mixed-command transaction.

<a id="运行样例"></a>
## CLI example

Use Node24 and `npm ci`, plus an explicitly supplied executable Godot 4. Tools belong in application tool caches, not each project; builds do not download them. Actual tested binary/version/hash belongs to its evidence report.

```sh
export VIENTO_GODOT_BIN=/absolute/path/to/Godot
npm run project:build -- --command plan --root examples/scene2d --scene documents/scenes/demo.json
npm run project:build -- --command build --root examples/scene2d --scene documents/scenes/demo.json
npm run project:build -- --command run --build /previous/buildDirectory
npm run project:build -- --command run --build /previous/buildDirectory --window --capture
npm run project:build -- --command run --build /previous/buildDirectory --window --interactive --timeout-ms 300000
```

`--scene` accepts registered UUID/relative path; `--target` also accepts assemblies. `--godot` overrides environment. Default output is `$XDG_CACHE_HOME/io.viento.studio/builds/<UUID>/` (fallback `~/.cache`). Explicit `--output` must not exist and must be outside project/actual asset roots. CLI stages default 30 s, maximum one hour; cancellation/timeout terminates the process group, reclaims temporary run copies, and retains diagnostics.

Default smoke injects `ui_right` through the interactive input path, advances0.25 s, releases, and checks position/state; it does not prove a physical keyboard. Capture requires window smoke, not interactive. Copy [the example](../examples/scene2d/README.md) before editing; generated `project/` is not author source.

<a id="场景与引用"></a>
## Scene data and references

Scene2D is ordinary registered JSON with a stable document ID, independent of workspace versions. Core actor fields:

```json
{
  "format": "viento-scene2d", "schemaVersion": 2,
  "title": "Example", "viewport": [800,480], "background": "#0d1829",
  "actors": [{
    "instanceId": "11111111-1111-4111-8111-111111111111",
    "objectId": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    "position": [200,220], "size": [80,80], "color": "#ffffff",
    "speed": 160, "controls": "arrows"
  }]
}
```

v2 instance IDs are unique lowercase UUIDs, stable across edits/reorders; duplication allocates new ones. v1 rejects instance IDs and repeated definitions. `objectId` references readable registered definitions/projections with explicit scene dependencies. Image UUIDs must reference registered/hash-matched PNG/JPEG/WebP/SVG bound to the scene or definition; engine import separately proves decoding.

Limits:1–128 actors, positions±100000, dimensions1–2048, speed0–2000 pixels/s, viewport integer64–4096, controls `arrows`/`none`; images 32 MiB each/128 MiB selected total. Runtime state never overwrites author data. Unknown fields, missing objects/links, or unsupported capability fail preflight with stable source ID/path/JSON Pointer. Engine node paths are not author metadata.

<a id="数据与适配边界"></a>
## Domain and adapter boundaries

```mermaid
flowchart LR
  Source[Registered author data] --> Snapshot[Revision and resource capture]
  Snapshot --> Geometry[Portable scene geometry]
  Geometry --> Preview[Static preview and layout]
  Preview --> Review[Source review and explicit save]
  Review --> Source
  Geometry --> Plan[Explicit subsystem build plan]
  Plan --> Admission[Capability admission]
  Admission --> Host[Trusted execution orchestration]
  Host --> Backend[Godot or Bevy adapter]
  Backend --> Output[Frozen inventory and source map]
  Output --> Session[Isolated run copy and evidence]
```

`engine/scene-model.mjs` owns portable semantics/identity/inheritance/dependencies; `build-plan.mjs` emits geometry plan 1/2 or explicit behavior plan 3. `backend-capabilities.mjs` admits operations/platforms/versions/capabilities. Node snapshot adapters reuse the World barrier and verify exact source/registration/image bytes. Trusted backend registration and generic project-build orchestration validate files/resources and sessions; adapters own actual parameters/stages/cache/generation. Process management enforces groups/output limits.

Preview lifecycle, canvas, layout gestures, source-draft host, transactions, runtime queries, and backend execution remain distinct modules. Rust/WASM owns bounded geometry/history and stateless strict `sceneSource.inspect/patch`; JS retains digest/session checks and complete current model/planner. Instance IDs are opaque geometry selection keys even where a DTO calls them `objectId`; definition identities do not change. Sources/ranges are provenance sidecars, not new frozen-plan fields.

Scene author v1/v2/v3, plan/runtime 1/2/3, workspace, snapshots, sessions, generator layers, and execution descriptors are different interfaces. No batch migration occurs; old text editors are not automatically read-only for newer formats. Current adapters are limited Godot 4, Bevy data, and Bevy Rust; no frozen plugin ABI or implied ns-nova/GPU interface exists.

<a id="当前项目协议选择"></a>
### Current project protocol selection

For **new Godot assemblies**, [project generator](../scripts/backends/godot4-project.mjs) chooses by frozen content:

| Priority/content | Project protocol | `assembly.json` schema | Base generator without physics |
| --- | --- | --- | --- |
| Any instance animation scope | 11 | 12 | 0.20.0 |
| Otherwise recognized animation state controller | 10 | 11 | 0.19.0 |
| Other whole-scene animation | 7 | 8 | 0.16.0 |
| No animation | 4 | 5 | 0.11.0 |

Source 0.4.3 uses execution descriptor **0.50.0**. New assemblies wrap the content-selected inner layers with a dormant progress port. The application, single-scene output and business protocols have independent versions.

| Layer | Purpose / admission |
| --- | --- |
| 0.21 physics /0.22 response /0.23 observation | Existing body/stop-slide branches; independent `VIENTO_PHYSICS2D` protocol 1 |
| 0.24 motion /0.25 events | Explicit gravity/jump; real takeoff/landing |
| 0.26 one-way | Actual static rectangle `oneWay.margin`1–64(default 1), fixed upward native collision |
| 0.28 movement contacts | Unified planar stop/slide and gravity collector, not stacked over historical 0.27 |
| 0.29 drop-through | Gravity character and one-way platform together; local controller/port, no extra native moves |
| 0.30 horizontal platform /0.31 endpoints | Explicit motion, native-support carry, per-step endpoint coalescing |
| 0.32 budgets /0.33 clock /0.34 exact frames | New assemblies share seven-dimensional cumulative accounting and observations |
| 0.35 animation requests /0.36 audio requests | Applied only when corresponding content exists; independent request budgets/queues |
| 0.37 character intent | `controls:none` gravity characters; no script scanning required |
| 0.38 input map | Explicit assembly map generates settings |
| 0.39 vertical platform /0.40 platform control | Actual vertical motion / actual moving platforms; explicit strict inventories |
| 0.41 planar intent | Qualified no-gravity `controls:none` characters, original stop/slide solver |
| 0.42 per-instance physics replay | Restricted frozen input replay |
| 0.43 camera /0.44 bounds | Optional camera, explicit v2 bounds without business-protocol change |
| 0.45 HUD | Read-only screen display |
| 0.46 retry /0.47 restart | New assemblies' different-member and current-member reset ports |
| 0.48 pause | Optional `project.pause` over 0.47 |
| 0.49 menu | Optional `project.menu` over 0.48 with `project.pause` |
| 0.50 progress | All new Godot assemblies wrap 0.47, 0.48 or 0.49. Only an explicitly authorized [interactive run](GAME_PROGRESS.md#run-a-godot-project-with-progress) can use storage. |

`execution-budget.json`, scripts, and converted inventories must match; removing partial files cannot downgrade into an older branch. Qualified content decides layers. A disabled newer author schema does not force its feature; vertical-disabled schema 6 is normalized only in a private generated copy, never in author/frozen source. Moving-platform controllers preserve old horizontal files and authenticate normalized inner inventories.

Author Scene2D 1–3, assemblies1/2(input map), animation1–4, and physics1–6 are independent. Only explicit saves enable newer author fields; disabling does not downgrade schema. Physics and instance animation require assemblies; this table does not redefine single-scene builds. Old protocols remain readable at their own conditions, but changed adapter/tool/host fingerprints require explicit rebuilding. Compatibility reads neither migrate author data nor update installed programs.

<a id="记录与清理"></a>
## Build records and cleanup

| Path | Contents |
| --- | --- |
| `backend-project.json` | Successful source/tool/inventory/lifecycle manifest locking its three evidence files; old missing manifests are derived read-only |
| `snapshot.json` | Source, definitions, registrations, plan; SHA-256 identity |
| `project/` | Generated backend configuration/data/scripts/assets |
| `source-map.json` | Definition/instance/behavior/script mappings and frozen source ranges/revisions |
| `build.json` | Tool version/hash, generator `backend`, execution-adapter fingerprint, inventory/logs/status |
| `sessions/<UUID>/session.json` | Build/snapshot/backend/mode, events/logs/diagnostics/runtime/physics observations |
| `sessions/<UUID>/preview.png` | Explicit window screenshot |

Run rechecks snapshot/plan/inventory/adapter/tool before making an isolated copy. Offline author source is supported after build; changed output/tool/adapter requires rebuild. Physical author asset paths do not enter the portable snapshot.

The current Godot adapter includes its [script checker](../scripts/backends/godot4-script-check.mjs) in the adapter fingerprint. Rebuild a project produced by the earlier adapter before trying it again. After import, Linux checks inventories of at least 16 scripts with two concurrent processes. Smaller inventories and other platforms use one process at a time. Every script still needs a successful check. The phase shares a single time limit (30 seconds by default) and a combined 1 MiB output limit. Cancellation and errors stop further checks and wait for the active processes to exit before cleanup.

Known Godot legacy records may omit specific newer fingerprint fields only under explicit compatibility rules; present fields still must match, and other backends do not inherit it. See [Frozen replay](BACKEND_MIDDLEWARE.md#宿主适配与冻结回放).

Normal success/failure cleans engine caches/work copies and redirected Godot user/config/cache directories, retaining compact generated evidence. Build/tool caches can be deleted without deleting author projects. SIGKILL/power-loss process/session recovery is not implemented; orderly signal cancellation does not prove it.

<a id="验证"></a>
## Verification

```sh
VIENTO_GODOT_BIN=/absolute/path/to/Godot node --test --test-reporter=tap scripts/tests/project-build.test.mjs scripts/tests/project-build-service.test.mjs scripts/tests/project-build-http.test.mjs scripts/tests/build-runtime-protocol.test.mjs scripts/tests/project-build-ui.test.mjs
VIENTO_GODOT_BIN=/absolute/path/to/Godot npm run check -- --app-only
VIENTO_GODOT_BIN=/absolute/path/to/Godot node scripts/tests/project-build-smoke.mjs /absolute/path/to/chromium
```

Missing tools explicitly skip native tests; mocked processes are not engine evidence. Browser/window testing needs Linux graphics. Refer to [initial build](test-results/scene2d-build/results.json), [workbench](test-results/build-workbench/results.json), [creation](test-results/scene-authoring/results.json), [projections](test-results/oc-projections/results.json), [editing](test-results/scene-edit/results.json), and [static preview](test-results/scene-preview/results.json) at their recorded versions. [Godot CLI](https://docs.godotengine.org/en/stable/tutorials/editor/command_line_tutorial.html) is the external interface; standalone export needs presets/templates not supplied by this delivery path.

<a id="场景实例行为"></a>
## Scene instance behaviors

Registered JSON selects instances/TXT/typed parameters/signals through explicit scene/behavior links. Build freezes source and dependencies, maps diagnostics to exact source, and emits real instance events. Static preview cannot prove behavior validity. No workspace/actor-field migration or author-execution sandbox is implied. See [Behaviors](SCENE_BEHAVIORS.md), [example](../examples/scene-behaviors/README.md), and [Bevy](BEVY_BACKEND.md).

<a id="行为绑定选型历史预研"></a>
## Historical language evaluation

Current behavior channels use limited GDScript and Rust. C# is deferred; Nuislang/ns-nova remains long-term work. The2026-10-03 comparison/probes live in [history](history/project-build-2026-10-25.md#行为绑定选型与独立探针) and are not current product acceptance.

<a id="当前任务问题列表"></a>
## Current task problems

The panel lists only the current plan/build/run diagnostics, not continuous project-wide analysis. Task scene identity does not change with the picker. Empty task/no diagnostics/no filter match are distinct. Filter severity or literal path/field/code/message, matching translated and raw text. Expand original details; missing-source rows remain without navigation. Duplicates remain. Limit256 diagnostics.

Equivalent refreshes retain the search term, focus and expanded rows. New tasks start with default filters except for a [comparable source recheck](#keep-filters-when-rechecking). Use the [navigation buttons or shortcuts](#navigate-filtered-problems) on completed plan and build reports. After a saved edit, [review the original target again](#fix-a-diagnostic-and-review-again). Filtering/details/language changes never save/run anything.

<a id="配方接入二维构建"></a>
## Materialize a recipe for 2D building

Select a saved recipe in Scene preview → **Create scene from composition**. Review expansion and save to a new JSON path/type through `scene.create`. Its build page opens, but execution still requires a fresh plan. Recipe source/registration stay unchanged and do not synchronize later edits. See [Composition](SCENE_COMPOSITION.md#从配方创建运行场景) and [2D workflow evidence](test-results/two-dimensional-workflow/README.md).

<a id="项目声音命令与构建身份"></a>
## Project audio controls and build identity

Saved member audio plus behavior binding is built as an assembly. `play_audio`/`stop_audio` accept frozen tracks in the current visit. Actual command receipts provide behavior/track source links; queued requests are not completed playback. Protocol depends on animation/state/physics content, not audio presence alone. Normal finish drains audio; cancel/failure preserves only received evidence. See [Audio controls](PROJECT_AUDIO_CONTROLS.md).

<a id="项目整体暂停与恢复"></a>
## Pause and resume projects

Save a mapped action and one official pause TXT binding per member, fill action/messages, review/save/rebuild. Duplicate controllers or marker removal cannot bypass capability checks. Only Godot assembly supports it.

Same-visit nodes/state/monotonic IDs stay; gameplay/media/game clock freeze. The independent controller owns fresh input, GUI consumption, focus loss, all-actions-release, and close. Safe-point refusal leaves queues/state/budgets intact. Wall timeout/output/cumulative limits remain; pause is not continuous-run mode. Read-only observation shows admitted pause/wait/resume or last incomplete state, without browser remote control. Independent pause protocol 1 leaves business4/7/10/11 unchanged. See [Pause evidence and guide](PROJECT_PAUSE.md).

<a id="运行菜单生成与输入边界"></a>
### Runtime menus and input boundaries

[Menus](PROJECT_MENU.md) require `project.menu` and `project.pause`, adding Godot 0.49 only to assemblies needing them. JSON finite commands reuse existing ports/budgets; scene mode does not suspend InputMap polling. Paused mode freezes gameplay and permits resume/finish only. Focus/held keyboard/mouse release gating prevents repeated selections; loss of focus cancels an unexecuted choice, and old-visit GUI cannot act. See [Menu evidence](test-results/project-menu/README.md) and [reference-game composition](test-results/topdown-game-flow/README.md).

## Legacy inbound links

These compatibility anchors retain existing links; the maintained operations are described above.

<a id="二维场景构建与运行实验性"></a>
<a id="场景实例行为008-源码"></a>
<a id="行为绑定选型预研尚未接入"></a>
<a id="运行验收用例未发布"></a>

## Additional historical references

These retained references describe their original execution conditions; they do not extend current support.

- [Reference 1](#使用同一-oc-的不同投影)
- [Reference 2](#创建场景)
- [Reference 3](#场景与引用)
- [Reference 4](#场景分组与大纲)
- [Reference 5](#场景预览选项卡)
- [Reference 6](#当前任务问题列表)
- [Reference 7](#当前项目协议选择)
- [Reference 8](#数据与适配边界)
- [Reference 9](#编辑器工作台)
- [Reference 10](#编辑场景布局)
- [Reference 11](#编辑已有场景)
- [Reference 12](#记录与清理)
- [Reference 13](#调整当前文本草稿的布局)
- [Reference 14](#运行样例)
- [Reference 15](#运行验收用例)
- [Reference 16](#配方接入二维构建)
- [Reference 17](../scripts/backends/godot4-execution-budget.mjs)
- [Reference 18](../scripts/backends/godot4-physics-drop-through.mjs)
- [Reference 19](../scripts/backends/godot4-physics-movement-contacts.mjs)
- [Reference 20](../scripts/backends/godot4-physics-observation.mjs)
- [Reference 21](../scripts/backends/godot4-physics-one-way.mjs)
- [Reference 22](../scripts/backends/godot4-physics-platform-vertical.mjs)
- [Reference 23](../scripts/backends/godot4-physics-response.mjs)
- [Reference 24](../scripts/backends/godot4-physics.mjs)
- [Reference 25](BACKEND_MIDDLEWARE.md#业务回执的精确引擎帧)
- [Reference 26](BACKEND_MIDDLEWARE.md#动画排队请求观察)
- [Reference 27](BACKEND_MIDDLEWARE.md#工具身份检查未发布增量)
- [Reference 28](BACKEND_MIDDLEWARE.md#执行调度观察)
- [Reference 29](BACKEND_MIDDLEWARE.md#音频排队请求观察)
- [Reference 30](BACKEND_MIDDLEWARE.md#项目事件发布与投递位置)
- [Reference 31](BACKEND_PROJECTS.md#交付生成工程)
- [Reference 32](SCENE_ANIMATION.md)
- [Reference 33](SCENE_AUDIO.md)
- [Reference 34](SCENE_BEHAVIORS.md#原文诊断上下文)
- [Reference 35](SCENE_COMPOSITION.md#编辑单个实例的局部覆盖)
- [Reference 36](SCENE_PHYSICS2D.md)
- [Reference 37](SCENE_PHYSICS2D.md#从单向平台主动下穿)
- [Reference 38](SCENE_PHYSICS2D.md#用事件控制平台启停)
- [Reference 39](SCENE_PHYSICS2D.md#用行为脚本驱动自由平面角色)
- [Reference 40](SCENE_PHYSICS2D.md#配置水平往返平台)
- [Reference 41](SCENE_PHYSICS2D.md#配置静态单向平台)
- [Reference 42](SCENE_RESTART.md)
- [Reference 43](SCENE_RETRY.md)
- [Reference 44](test-results/runtime-animation-requests/README.md)
- [Reference 45](test-results/runtime-audio-requests/README.md)
- [Reference 46](test-results/runtime-causal-anchors/README.md)
- [Reference 47](test-results/runtime-event-positions-ui/README.md)
- [Reference 48](test-results/runtime-event-positions/README.md)
- [Reference 49](test-results/runtime-execution-budget/README.md)
- [Reference 50](test-results/runtime-execution-clock/README.md)
- [Reference 51](test-results/runtime-execution-frames/README.md)
- [Reference 52](test-results/runtime-observation-retention/README.md)
- [Reference 53](test-results/rust-scene-source/results.json)
- [Reference 54](test-results/scene2d-build/preview.png)
