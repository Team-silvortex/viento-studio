# Viento Studio 0.3.7

13 December 2026 · Source release

Start from a saved object in **World & objects**. You can export a chapter while another document is open, edit a scene with Build disabled, or review a whole assembly and return to it after fixing a problem in one member.

## Choose an action for the selected object

Expand **Actions and outputs** to see reading formats, project backup and applicable build actions. Studio distinguishes a screenplay scene from a registered Scene2D even when they share a project. Opening the list starts no tasks.

- [Export the selection](OBJECT_ACTIONS.md#export-the-selected-document) as an offline HTML or Markdown ZIP. Check the name, path and attachment options before starting. A changed revision requires a fresh selection. The workspace archive still includes the whole author project.
- [Use the scene tools independently](OBJECT_ACTIONS.md#scene-authoring-without-build). Open the scene editor, add behavior, audio, animation or physics, or edit the camera or HUD. Each tool checks its own availability and keeps its existing review and save rules.

[Six-starter and mixed-project checks](test-results/object-actions/README.md) · [Export and frozen replay checks](test-results/saved-targets/README.md) · [Scene editing with Build disabled](test-results/scene-authoring-independent/README.md)

## Review, repair and check the same target

1. Select a registered Scene2D or assembly in the local editor and choose [Review build plan](PROJECT_BUILD.md#review-from-world). The local Build service can plan even when the engine executable is missing.
2. In **Current task problems**, choose **Open source** on a diagnostic with a saved location. If it points to another scene in the assembly, Studio keeps the assembly as the review target.
3. Edit the value and use ordinary **Save**. Choose [Review target again](PROJECT_BUILD.md#fix-a-diagnostic-and-review-again) to request a fresh plan for the original target and backend. Pending edits or conflicting source changes block the shortcut.
4. With a successful plan, **Go to Build and run** carries the reviewed snapshot forward without another planning request. Generation and execution each require an explicit action. To verify a generation failure, generate the project again.

The [review checks](test-results/world-build-review/README.md) include explicit Godot generation. The [repair checks](test-results/world-build-repair/README.md) follow a field in a non-entry scene through a guarded save and recheck of both scenes. [Frozen replay](PROJECT_BUILD.md#saved-target-and-replay) retains snapshot format 1. The selector now contributes to Godot and Bevy adapter fingerprints, so a new build can have a different identity for the same snapshot.

## See what changed and move between problems

[Compare consecutive plans](PROJECT_BUILD.md#compare-consecutive-plan-reports) for the same workspace, backend and target. Studio counts resolved, remaining and new issues across both complete reports. In the [two-scene example](test-results/build-diagnostic-changes/README.md), fixing `speed` left a `color` problem and introduced a `size` problem. The previous speed location stays read-only.

[Filter the current report](PROJECT_BUILD.md#navigate-filtered-problems) by change, severity and search text. **F8** and **Shift+F8** step through matching saved locations and wrap at the ends. Unsaved edits block stepping. Saving retires the old order. [Browser and editor checks](test-results/build-diagnostic-navigation/README.md) cover exact field selection, task replacement and source changes.

## Inspect the workflow through Lese

The default registry retains **32 saved-World operations**. Three independent scopes provide read access.

| Scope | Operations | Use |
| --- | ---: | --- |
| [Object actions](LESELANG_CONTROL.md#object-action-read-scope) | 2 | `studio.object.actions` lists choices. `studio.object.build_review` prepares a revision-checked plan request. |
| [Host tasks](LESELANG_CONTROL.md#host-task-read-scope) | 6 | Current task, summary and logs gain three companion reads for a diagnostic, comparison of two plans and ordered indices filtered by change and severity. |
| [Game progress](GAME_PROGRESS.md#lese-read-scope) | 3 | A separate grant enables slot, key and value reads. |

The host submits the plan. These reads never dispatch a task, edit source or publish a save. Text search and caret navigation stay in the editor.

## Verification and remaining work

[Release verification](test-results/release-0.3.7/README.md) describes checks on the versioned source. The feature reports above retain their original working-tree dates and inputs after [0.3.6](RELEASE_0.3.6.md). The last locally accepted Linux installation remains [0.2.0](STATUS.md#versions-and-delivery).

Interrupted-save recovery, sustained play, the second reference game, standalone distribution and installed-candidate testing remain on the [roadmap](ROADMAP.md) and [0.5.0 acceptance list](MILESTONE_0.5.0.md).
