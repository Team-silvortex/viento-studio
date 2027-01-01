# What can I do with this object?

**Source 0.4.8** · [World queries](WORLD_PROJECTION.md) · [Export](EXPORT.md) · [Lese control](LESELANG_CONTROL.md) · [Earlier action checks](test-results/object-actions/README.md)

Open **World & objects**, select a saved object, then expand **Actions and outputs** under its identity and source revision. The first click reads the list. Collapse and reopen it to check again after changing tools. The panel leaves the current draft alone.

Type a title or path in the World search box. When the filter hides the current selection, its actions disappear and the previous path stays visible. **Clear search and return to selection** brings the same object back. To switch, click a result or press Enter with exactly one match after finishing text composition. Filtering alone keeps the draft. [See the desktop check](test-results/prepared-editor/README.md).

A chapter and a playable scene can live in the same project. The chapter offers two reading formats and a backup of the entire author project. An explicitly saved Scene2D or project assembly adds planning, generation and execution. A screenplay scene, a composition recipe and a JSON snippet inside a chapter remain ordinary documents.

| Choice | Output | Where to proceed |
| --- | --- | --- |
| `document.html` | `html-zip` with `index.html` | Export the saved document as an offline web page |
| `document.markdown` | `markdown-zip` with `document.md` | Export the document as Markdown |
| `workspace.archive` | `author-zip` with the whole author workspace | Choose the complete project in Export for backup or transfer |
| `build.plan` | `build-plan` for a registered scene or assembly | Choose **Review build plan** to inspect the selected target and its diagnostics |
| `build.generate` | `engine-project` for the configured backend | Build a reviewed target with the required tools |
| `build.run` | `runtime-session` | Run a valid frozen build using a supported mode |

## Export the selected document

1. Choose a saved object under **World & objects**. You can leave a different document open in the editor.
2. Expand **Actions and outputs** and choose **Export offline HTML (ZIP)** or **Export Markdown (ZIP)**.
3. Review the selected name and source path. Choose whether to include attached documents such as a character’s backstory. You can change the format here.
4. Choose **Start export**. In the browser, select **Download file** once the archive is ready. Closing before Start prepares nothing. Closing restores the choices in the regular Export dialog.

Save or finish pending edits first. During a document save or index rebuild, **World & objects** waits for the editor to finish updating its index. Select it again when it becomes available. The [delayed-index check](test-results/input-key-bindings/README.md) exercises this handoff. If the saved version changes, close the dialog, refresh **World & objects**, then select the object again. The original selection cannot silently switch to a newer revision or to the active document.

A registered Scene2D can produce a reading copy while Build is disabled. A document identified by its path can also be shared. Sharing keeps its registration status unchanged. Workspace backup, project generation and game execution still use their own entry points.

See the [request contract](EXPORT.md#export-a-world-selection) and [browser and engine checks](test-results/saved-targets/README.md).

## Review the selected build

1. In the local editor, save pending changes and choose a registered **Scene2D** or **project assembly** in **World & objects**. You can keep a different source open.
2. Expand **Actions and outputs**. Choose **Review build plan** to check this saved version once. A missing engine executable still allows this check. Ordinary chapters, compositions and screenplay scenes have no build target.
3. Check the source path, counts, snapshot and any diagnostics. For an assembly, check the entry scene too. Studio plans the whole assembly, even when a different scene was selected last time.
4. Use **Back to World & objects** to return to your selection. If the plan succeeded, **Go to Build and run** keeps the target and snapshot without submitting another plan. Choose generation and execution separately.

While a plan is running, **Cancel task** addresses that job only. Closing the dialog leaves the host task running. If a response is lost, refresh the status in **Build and run** before trying again. If any saved input changed, including another member of an assembly, refresh **World & objects** and start a fresh review.

When two consecutive plans for the same assembly succeed, [compare saved scenes](PROJECT_BUILD.md#compare-saved-scenes). A row can take you to the current scene source even when there are no problems. After an explicit save, **Review target again** keeps the assembly selected.

If a problem points into another document, choose **Open source**, fix the value and save. **Review target again** [returns to the original scene or assembly](PROJECT_BUILD.md#fix-a-diagnostic-and-review-again) with a fresh plan.

See the [planning contract](PROJECT_BUILD.md#review-from-world) and [browser results](test-results/world-build-review/README.md).

## Trace a saved scene value

Two instances of the same character can both show a speed of 160. If one reads **Inherited from projection** and the other **Overridden by this instance**, changing the projection's speed affects only the first.

In **Build and run → Scene preview**, choose **Preview saved scene** and select the instance. Check the label beside the value and choose **View field source**. For an inherited size, use **Width** or **Height** to find the exact setting. **Open projection source** opens the document containing both settings.

Use the scene ID and instance ID to check the same saved value from the [World CLI](WORLD_PROJECTION.md#trace-a-saved-scene-field) or [Lese](LESELANG_CONTROL.md#read-a-saved-scene-field). These reads skip unsaved drafts and start no build.

## Edit one instance

Suppose three guides use the same character. Give the first one a speed of 37.5 and leave the other two alone.

1. In **Build and run → Scene preview**, open the saved scene. Select the guide on the canvas or in the object list. Check the instance ID if the names match.
2. Beside **Speed**, choose **Edit this instance only**. Enter `37.5` and choose **Preview change**. Check the value and the source on each side. Confirming an unchanged inherited value pins it locally, so the guide keeps that speed when the shared default changes.
3. Choose **Apply to source draft**. The source editor opens at the change. Undo and redo work here. Choose **Save changes** to write the scene. Reopen the saved preview to see the result.
4. To follow the shared speed again, open the same field, check **Restore inheritance**, preview, apply and save. This removes the local setting. A scene-only actor has no inheritance option.

The same controls work for **Color** and **Controls**. When you are already changing a shared default, use [the instance button in the projection review](OBJECT_PROJECTIONS.md#keep-one-instance-at-its-current-speed). It keeps the shared draft while you visit the scene. Finish or cancel unrelated document edits first. The shortcut applies to ordinary saved Scene2D files up to 128 KiB. Composition recipes and draft previews use their own tools. **View field source** can still take you to the shared projection.

If the project changes during review, cancel and refresh the preview. If a save reports a conflict, [keep the draft and inspect the disk copy](PROJECT_WORKFLOW.md#6-save-and-inspect-the-result). See [the local checks](test-results/scene-field-edit/README.md).

## Read the status

- **Available** means the host offers the operation for this selection. Export checks related documents, media and size when you request a package. Planning checks the scene and dependencies when you ask for a plan.
- **Blocked** identifies a missing export or build service, a local-only operation, or a missing tool. With a local build service, a missing engine still leaves planning available.
- **Check required** means the host found an executable candidate. Discovery never starts it. Use the tool check in Build and Run to verify compatibility before building. Discovery deliberately reports only passive file availability, even after a separate successful probe.

The list runs no jobs and grants no permission. Opening a document export dialog only prepares the review. Each service checks the current request, inputs, permissions and ownership when you proceed. Tool availability can change independently of the saved World revision. Refresh the World if the source changes.

## Scene authoring without Build

In edit mode, choose **World & objects → Create 2D scene**, or select a saved Scene2D and expand **Actions and outputs → Scene authoring**. Open the scene editor, add behavior, audio, animation or physics, or edit the main camera or HUD. Opening a tool leaves the project unchanged. Review the proposed change before saving. After a successful save the inspector reloads the World and selects the saved scene.

Resolve an active draft or pending change before opening another editor. If the project, selection or saved source changes during a read, refresh the World and reopen the tool. Keep any unsaved work until you have checked the new source.

Each Scene2D receipt includes seven ordered `authoring` rows. Ordinary documents and assemblies return an empty array. A row names the World `command` and its `reason`. A null reason means the host offers the tool. A missing command (`command-unavailable`) or inspection service (`service-unavailable`) blocks only the affected entry. Camera and HUD also require local editor access (`local-access-required`). The command owner still checks the current author session, inputs and revisions.

To check the boundary, start the local editor with `VIENTO_DISABLE_PROJECT_BUILD=1` in its environment. You can also inspect the same selection from a shell.

```sh
VIENTO_DISABLE_PROJECT_BUILD=1 node scripts/world.mjs --root examples/scene2d \
  --command object.actions --object dddddddd-dddd-4ddd-8ddd-dddddddddddd
```

Disabling Build blocks planning, generation and execution. Preview, assembly and the guided return from script creation remain in Build and Run. A missing engine executable alone still permits planning when the host offers Build. See the [independent editor checks](test-results/scene-authoring-independent/README.md).

## Query a saved object

Run this example from the repository root to compare an author document and a Scene2D in the same sample.

```sh
node scripts/world.mjs --root examples/scene2d --command object.list
node scripts/world.mjs --root examples/scene2d --command object.actions \
  --object aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa
node scripts/world.mjs --root examples/scene2d --command object.actions \
  --object dddddddd-dddd-4ddd-8ddd-dddddddddddd
```

Use `--revision` with the exact `revision` from `object.list` to pin the selection. The equivalent GET is `/api/world?command=object.actions&objectId=…&expectedRevision=…`. Only the object ID is required. The host derives local access and tool configuration. Clients cannot supply a path, backend, permission or action to execute.

A `viento-object-actions` v1 result includes `worldId`, `revision`, `objectId`, `sourceRevision`, `targetKind` and ordered `actions` and `authoring` lists. Each output row includes `id`, `output`, `status` and `reason`. A mismatched World returns `world_revision_conflict`. A missing object returns `world_object_not_found`. A missing saved source returns `object_actions_unavailable`. GUI and Lese check all four identities before showing a response.

## Read through Lese

Use the separate [`object-actions` scope](LESELANG_CONTROL.md#object-action-read-scope) in the CLI or HTTP API. It offers seven reads under `studio.world.read` and no proposals. The default World registry keeps its 32 operations. The two field reads, [shared default usage](LESELANG_CONTROL.md#find-uses-of-a-shared-default) and two [instance edit previews](LESELANG_CONTROL.md#preview-one-instance-edit) are separate from the action list and build review below.

Save this program as `actions.lese` outside your author workspace.

```text
fn main(object: string) = studio.object.actions(object_id: object)
```

With the [native worker configured](LESELANG_CONTROL.md), run the following commands from the repository root.

```sh
node scripts/leselang.mjs --root examples/scene2d --scope object-actions --catalog
node scripts/leselang.mjs --root examples/scene2d --scope object-actions \
  --source actions.lese --arg object=dddddddd-dddd-4ddd-8ddd-dddddddddddd
```

Pass `--expected-revision` to pin a run. The local HTTP equivalent is `GET /api/leselang?scope=object-actions` followed by `POST /api/leselang/run` with `scope`, `source`, `arguments`, `expectedWorldId` and `expectedRevision`. Omit `allowProposals`. For this program a verified response carries the complete directory as a JSON string in `report.result.value` and an empty `proposals` array.

A host that receives a verified `studio.object.actions` result can copy `worldId`, `revision`, `objectId` and `sourceRevision` into a document [export selection](EXPORT.md#export-a-world-selection). The script itself remains read-only. The host must separately request the export through its authorized service.

To prepare a review request, save the following program as `review.lese`. Use the same CLI command with `--source review.lese` and the registered scene or assembly ID.

```text
fn main(object: string) = studio.object.build_review(object_id: object)
```

The verified JSON string contains the [plan request](PROJECT_BUILD.md#review-from-world). It has no job ID until the authorized local host submits the request. The [host-task scope](LESELANG_CONTROL.md#host-task-read-scope) can then read the task by its actual ID.

## Scope

Discovery covers saved documents and the current build catalog. Asset export, resource packages, delivery of a generated project and unsaved draft operations retain their own selection and validation rules. [Project requirements](PROJECT_CAPABILITIES.md) describe registered Studio modules. They cannot determine which actions a selected object offers on this host.
