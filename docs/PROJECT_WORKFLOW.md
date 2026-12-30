# Project workflow

English is the maintained documentation language. The [retained Chinese reference](PROJECT_WORKFLOW.zh-CN.md) preserves the exact previous guide. Start with [Getting started](GETTING_STARTED.md), and consult [Status](STATUS.md) for source, release, installation, and platform differences.

The game-creation path is **setting → projection → scene implementation → assembly and packaging → project delivery**. Documents, fields, projections, and scene forms edit author data; engines consume saved declarations. Registered Scene2D is the executable mainline. Saved compositions can create independent Scene2D documents; Scene3D has separate authoring/export. Literature, drama, film planning, and reference projects can stop at sharing or migration without a game build.

Desktop and the local browser editing service share this guide. Android supports creation, editing/saving, and full-project migration, but has not connected asset access, project-type configuration, World, or build panels; see [Mobile](../mobile/README.md). See [Status](STATUS.md) for tested versions.

<a id="日常工作流"></a>
## Everyday authoring

<a id="1-创建或打开工程"></a>
### 1. Create or open a project

Create a project in the library or import a complete `.viento.zip`. Choose blank, game, literature, drama, film, or software design; blank is the default. Packages supply types and starting templates, with no prefilled work or assets. Definitions are copied into the project and can be changed independently afterward. Application upgrades do not overwrite project data. For browser editing, explicitly select the project when starting the local service.

<a id="2-新建并编辑文档"></a>
### 2. Create and edit documents

Enter **Edit**, choose an existing type and location, then create a document. Its registered type chooses templates and parsing; another source subdirectory does not override that type.

| Editor | Best for |
| --- | --- |
| Source | Prose, added/deleted fields, JSON/YAML hierarchy |
| Fields | Existing text, numbers, and booleans; search and collapsed groups |
| Blocks | Paragraphs and fenced passages in an already saved document |

These views share one draft. Changing the interface language preserves it. New documents support **Source** and **Fields**. **Blocks** becomes available after the first save. See [Field editing](FIELD_EDITING.md).

Supported source extensions are `.md`, `.txt`, `.json`, `.yaml`, and `.yml`; omitted extensions follow the selected template. Hidden/reserved paths, `node_modules`, excessive names, unsupported extensions, and equivalent case/Unicode conflicts are rejected before writing. Choose another location instead of overwriting a registration to gain a new identity. Restore a missing registered source to retain its UUID, ownership, and asset bindings.

A failed template read explicitly offers an empty template. It does not overwrite authored text with a different built-in package.

**Source 0.4.7.** Filenames keep interior spaces while you type. An explicitly declared version 2 template without a file extension suggests `.txt`. A type with no template still suggests `.md` in projects with declared types.

Check the heading next to **New document** for the full type name when the dropdown cuts off a long label. Declining a type change keeps the previous name and draft.

A missing template (404) opens an editable blank draft, with the original request in diagnostics. An invalid or occupied filename takes precedence over the template warning. A valid new name reveals the reason for the blank draft again. Switching between Fields and Source keeps the warning for the current name, including a reminder to check an unconfirmed save. Undo can restore an earlier filename before changing the body. Check both before saving.

Tab moves from an empty directory search to the categories. With a search term, Tab reaches **Clear search** first. Enter clears the term and returns focus to the search box.

With focus on a category tab, press Left or Right to change categories. Home and End go to the first and last category. Changing languages can reorder groups. Each group keeps its expanded state within its category. **Ungrouped** follows the interface language. A group you named yourself keeps its name. On short screens, scroll the sidebar to move between recent errors and the document list.

In **Blocks**, replacing the first paragraph preserves a UTF-8 file signature. A fenced passage stays together across blank lines. Adding or removing a heading marker updates the block label as you type or undo. You can inspect the same draft in **Source** or **Fields** and return to the same block with its selection, blank lines and undo history intact. A change in another mode can alter where paragraphs begin and end. Reopening the file also rebuilds the blocks.

When a picture preview opens or you resize the window, the paragraph wraps to its new width and keeps the active end of your selection in view. On a short screen, scroll the document pane to reach the controls above and below the text. If you use an input method, finish choosing the word before pressing the save shortcut. Studio ignores that shortcut while you are choosing.

<a id="3-按需调整类型和模板"></a>
### 3. Adjust types and templates

Save or finish the source draft, then open **Project types & templates** from the toolbar or Settings. Select a type or **Add type**, edit its starting Markdown/text/JSON/YAML, optionally adjust exact-key parsing/groups, then **Preview parsing → Save and apply**.

In Studio 0.4.7, long names wrap in the type list. Use the arrow keys to move through it or **End** to select the last type. The list scrolls separately from the form. Check the selected name and fixed type ID before changing a template with a similar name.

The display name may change; a created type ID is fixed. Default directory is a creation suggestion, not a move operation. Template edits affect future documents, while parsing/group edits affect presentation of the type. Preview writes nothing; browse-only mode cannot save configuration.

**Cancel new type** returns to the previous type; **Discard changes** restores the last saved definition; **Return to editor** closes the window. Unsaved changes prompt before leaving or switching types. Esc cancels a new type, otherwise returns to the editor. Already applied changes remain. See [Templates](PROJECT_TEMPLATES.md).

A successful preview confirms that the template parses. **Save and apply** checks the type ID and directory for conflicts. In Studio 0.4.7, editing the template retires the previous preview. Undo after saving edits the open draft. New documents continue to use the last saved template. Switching types starts a new undo history even if both templates are empty or look identical.

If Studio cannot read the existing template, the empty editor is a replacement draft. Even a successful preview of that draft leaves the warning visible. Review the proposed replacement before confirming **Save and apply**, including when you only changed the type name. Cancel keeps your edits.

If Studio still cannot read the template after saving, it keeps the proposed text for review. Clearing the body at this point is also an unsaved change. Leaving or switching types asks before discarding it. In a short window, scroll the entire dialog to reach the warning, first line and actions.

Adding a field group moves focus to its name. Removing one moves to the next name or back to the add button. A keyboard save keeps the selection and undo history in the group when the saved names, field lists and order match. If saving trims spaces or removes blank lines, check the normalized list before continuing.

<a id="4-用世界与对象整理属性归属和资源"></a>
### 4. Organize properties, ownership, and resources

**World & Objects** reads saved content. Save or finish drafts before its writes. Stable IDs identify source-backed objects; property changes write back to source.

| Task | Operation |
| --- | --- |
| Inspect | Search name, identity, or source path; inspect properties and provenance |
| Create | Create object → type/source/path → preview → save |
| Change properties | Set a value, preview, save; optionally collect multiple objects into one reviewed property batch |
| Add a relation | Select reference or ownership, target, optional label → preview → save |
| Bind an asset | Select a registered resource and usage → preview → save |

A short character background belongs in the character's own source. For a longer text, save a story and add its **ownership** relation to the character, optionally labeled Background. Shared stories can belong to several characters while retaining one source. Duplicate or cyclic ownership is rejected. A reference links content without placing it in the target's child content. These additions have ordinary UI paths; relation/binding removal or editing does not yet have one. See [Document model](OC_DOCUMENT_MODEL.md).

Bindings represent attachments such as covers; inline media uses the next step. “File exists; content not yet verified” is existence only. If an unfinished submission requires recovery, recover and inspect the result before submitting again.

<a id="5-插入图片视频和音频"></a>
### 5. Insert images, video, and audio

Place the cursor in a draft and use **Insert media** to import/select registered assets, or paste/drop supported files. Text stores stable `asset:<UUID>` references; JSON/YAML uses structured media. Files belong to project asset storage, never the application installation.

Text fields accept media markers. An existing structured media `src` may be replaced with the same media kind. See [Media resources](MEDIA_RESOURCES.md) and [Audio](AUDIO_RESOURCES.md). **Export original file** in asset/insert dialogs returns one image/video/audio in its original format without transcoding. Use a resource package when identity and dependencies must migrate together.

<a id="6-保存并检查结果"></a>
### 6. Save and inspect the result

Use **Save changes**, `Ctrl/Cmd+S`, or `Ctrl/Cmd+Enter` in field editing. When a save conflicts, **Keep draft** retains the draft. **Load latest (discard draft)** replaces it with the latest verified file. Leaving the editor then shows that text. The next save uses the revision you loaded.

**Source 0.4.6.** Choose **Overwrite** only after checking the version shown. **Confirm overwrite** covers that version alone. If another editor saves again before Studio checks the write, the file and your draft stay separate. Choose **Save changes** again to see the new conflict. Press `Esc` to cancel. Shortcuts such as `Ctrl/Cmd+1` no longer select a conflict action.

**Source 0.4.7.** Undo may return to the last text Studio saw while the file on disk has changed. **File changed externally**, **Original file not found** and **Save not confirmed** stay visible for that revision. Keep your draft and check the file before retrying an uncertain save. The editor does not retry automatically. A verified read or save establishes a new baseline. In the conflict dialog, keyboard focus starts on **Keep draft** and moves to **Cancel** for the overwrite confirmation.

If you saved with the keyboard, **Keep draft** and cancelling the overwrite return you to your selection in the original text box. A failed reread leaves that draft open. The status line explains the failure and shows a request ID when available. Look in the diagnostic history for the full request details. Changing the interface language updates the explanation without sending another request.

After loading an external edit, the heading can temporarily show the source filename. This tells you which file you are editing while the directory still has an earlier title. **Refresh preview** updates the directory and its derived cards.

In **Source**, undoing a saved change updates the open draft. Save again to write the restored text. An existing undo history can preserve the previous line endings through a save. In a file with mixed line endings, a one-character edit before an LF-only blank line preserves that blank line. New lines can use the file’s first line ending or CRLF where two breaks would otherwise merge. Reopening a file starts a new history. Redo cannot carry a discarded paragraph or its blank lines into the next draft.

Use `Ctrl/Cmd+Z` in the view where you made the edit. If you switched to **Fields** or **Blocks** just to inspect the draft, return to the original view first. Close **Find** or **Go to line** with Escape to return to the text. On a new document, the filename has its own edits. After the first save, Undo leaves the saved path alone.

With the cursor in a search box, Undo applies to the search text. Return to the draft to undo a document edit. For example, after replacing *blue sky* with *path*, Undo followed by fresh typing starts a new edit. Redo should leave your new words in place.

The footer and **Go to line** count editable lines. An empty draft has one caret line and zero characters. A final newline adds another line. The count itself adds nothing to the file.

While writing in **Source**, **Blocks** or **Fields**, you can resize the window or insert a picture. Studio keeps the selected text in view when it fits. For a longer selection it follows the end you are moving. If you scroll away with the wheel or a touch gesture to reread a passage, resizing leaves you there. Move the caret or type to resume following it.

If a later read finds different text for the same file, **Return to reading** and **Browse** show the text just read and hide outdated cards. In Edit mode, choose **Refresh preview** to rebuild the cards. The directory may still show the previous title until the refresh completes.

If the old search term no longer matches, the updated document stays open beside the filtered list. Clear the term to reveal its row. If the new directory no longer contains the source file, Studio keeps the previous view and reports the mismatch. Check the document list before trying again.

If a save succeeds and the index refresh fails, retry the refresh. Studio already has the saved file. A newly created document appears in the directory with its own title and content. Within the same identified project, a later refresh of another document keeps the verified reading text for unchanged entries. Other entries and derived information can still reflect the preceding index. Template saves also wait for index refresh.

Build and export read saved content. Returning to the desktop library retains the window draft but does not save it. Android interruption-recovery copies are not complete backups.

When a new document reopens with **Save not confirmed**, check the file before trying again. A matching name alone cannot establish that your text was created. For new recovery copies the editor checks a pending creation against the registered type, exact content and a readable revision. A later edit or rename can keep the reminder without allowing the earlier save to claim your newer draft. A name collision leaves a new draft, so choose another name to keep both versions. Older copies do not record whether creation was attempted.

<a id="7-分享跨工程复用或迁移"></a>
### 7. Share, reuse, or migrate

| Goal | Result |
| --- | --- |
| Read current documents elsewhere | Editor Export → HTML / Markdown ZIP; extract to read |
| Reuse selected objects and assets | Export → resource package; review/import `.viento-package.zip` in the target |
| Extract one original media file | Export original file |
| Backup/move the complete editable project | `.viento.zip`, including definitions, templates, source, metadata, assets; rebuild caches after import |
| Deliver a generated backend project | Build & Run → Backend projects → Details → Deliver project → `.viento-build.zip`; recipient still needs its tool |

Exports exclude unsaved drafts. Full backups collect externally stored assets and exclude caches, machine-local absolute bindings, and locks. Repair offline/missing assets first. Import validates content and does not overwrite an existing same-name project. See [Export](EXPORT.md), [Resource packages](RESOURCE_PACKAGES.md), and [Workspace layout](WORKSPACE_LAYOUT.md).

<a id="8-从设定到场景再交付生成工程"></a>
### 8. Build and deliver a game project

Execution currently targets saved Scene2D in the **Linux local editing host**. A story/design document needs an explicit scene declaration before it can build.

| Stage | Author work | Saved input to the next stage |
| --- | --- | --- |
| Setting | Documents, fields, World objects and relationships | Stable registered objects |
| Projection | Use-specific [OC configuration](OBJECT_PROJECTIONS.md) | Projection and inherited values |
| Scene | [Create/edit Scene2D](PROJECT_BUILD.md), choose objects/projections/images, instances, groups, world layout | Registered scene/dependencies |
| Camera and display | [Runtime camera/bounds](SCENE_CAMERA2D.md), read-only [HUD](SCENE_HUD2D.md) | Independent declarations and scene references |
| Runtime content | [Behaviors](SCENE_BEHAVIORS.md), [audio](SCENE_AUDIO.md), [animation](SCENE_ANIMATION.md), [physics](SCENE_PHYSICS2D.md) | Saved declarations, TXT, and resources |
| Assembly | Select members/entry; optional state, events, keyboard map | [Project assembly](PROJECT_ASSEMBLY.md); simple scenes may build directly |
| Flow | [Action/event navigation](SCENE_NAVIGATION.md), [retry](SCENE_RETRY.md), [same-scene restart](SCENE_RESTART.md), [pause](PROJECT_PAUSE.md), [menus](PROJECT_MENU.md) | Explicit script bindings and parameters |
| Check/run | Check plan, build, explicitly test or preview; inspect diagnostics | Successful frozen build |
| Delivery | Review generated inventory/tool needs, prepare/save ZIP | `.viento-build.zip` and checksums |

Each editor retains its own unsaved input. Existing forms generally use **Check → review full source → Apply to source draft → ordinary Save**. First creation explicitly saves source, registration, and required links through the relevant transaction. Preview, sampling, and catalog reads never implicitly save. Rebuild after source changes.

First behavior creation supports per-binding JSON parameters, explicit missing-default filling for recognized scripts, and name-based selection of instances, members, actions, tracks, and animation clips. Existing binding editing also supports explicit configuration copying to another instance. The first-create menu helper in 0.3.5 can also replace or append an explicitly selected nested button target before saving; it preserves other menu values and uses the existing assembly directory. Selection alone does not insert defaults, change IDs inside parameter strings, or bind a script. See [Behavior workflow](SCENE_BEHAVIORS.md).

Reusable layouts use [composition recipes](SCENE_COMPOSITION.md): create actors/placements, save, then **Scene preview → Create scene from composition**, review, and save an independent Scene2D. Its instance identities and inheritance are preserved; subsequent edits do not synchronize the two sources.

| Delivery channel | Contents and recipient requirements |
| --- | --- |
| Godot 4 source | Generated project, scripts, images/WAV. Compatible Godot required |
| [Linux standalone game](LINUX_PLAYER.md) | Verified Godot assembly, release runtime, data pack, CJK font and notices. The recipient only needs a compatible Linux x86_64 desktop. Progress lasts one session. |
| Bevy data | Untextured data project; matching trusted headless runtime required |
| Bevy Rust behaviors | Untextured Cargo source/lockfile and author Rust; pinned toolchain/cached dependencies required |

See [Bevy](BEVY_BACKEND.md) for separate capabilities. Generated-source packages exclude tools, caches, binaries and original author snapshots. The Linux player has its own [verification and launch checks](test-results/linux-player/README.md). Scene3D, embedded runtime viewports, ns-nova/yalivia execution, persistent player saves and additional targets retain their own [roadmap](ROADMAP.md) gates.

Preparing delivery occupies the service task slot through ZIP writing/final verification. Canceling preparation or closing an undownloaded dialog cleans temporary output; finish/cancel a desktop file dialog first. **Return to editor** does not cancel a build task. See [Backend project management](BACKEND_PROJECTS.md#交付生成工程).

<a id="场景声音与时间提示"></a>
### Scene audio and cues

Import PCM16 WAV, select a saved scene, then **Build & Run → Scene audio**. Create timed/behavior-controlled tracks, review, and save source/links. Existing tracks, cues, assets, and volume use the dedicated editor, check/review/draft/ordinary-save flow. Audition uses a validated copy and does not run cues. See [Scene audio](SCENE_AUDIO.md) and [Project audio controls](PROJECT_AUDIO_CONTROLS.md).

<a id="9-行为编辑与外部工具方向"></a>
### 9. Scripts, bindings, and external tools

Use **New script** to choose ordinary Godot/Rust starter content, an existing document type, and a `.txt` path. Review, create a draft, then ordinary-save to register it. No special script type, template mutation, automatic relation, or execution occurs. Cancellation writes nothing.

For a saved Scene2D v2/v3, **Add scene behavior** creates 1–32 bindings using at most eight saved TXT sources. Backend/language must match the source; choosing them does not change the configured host. Initial events are empty; parameters can be filled explicitly before creation. Review the full declaration and dependencies, then save the recoverable three-file transaction. **New TXT script and return** temporarily retains the first-create form, uses ordinary script saving/cancellation, then revalidates catalogs; returning never auto-selects or binds the script.

Existing bindings use **Edit scene behavior** in source mode: add/remove stable binding IDs, choose registered instances/linked scripts, set typed scalar parameters and signal mappings, check, review, apply to draft, save. At least one binding remains. Add a new script reference through the separate **Manage existing behavior** transaction first. Track/clip/member/action helpers fill one existing String after explicit selection and source revalidation; they do not infer parameter meaning or create hidden links.

Forms do not migrate scene/backend/language or automatically repair dependencies. Changed source/session/save-baseline/dependencies require fresh capture and review. Backend execution validates actual script types and signals. [Behavior guide](SCENE_BEHAVIORS.md) describes budgets and failure handling.

An existing behavior form can also **Create a script and return** while retaining valid unsaved raw JSON and the full local binding form. After ordinary script save or picker cancellation, return explicitly; Studio checks the original saved baseline, restores the source/form, and requires fresh review. Failed saves or changed baselines block return without discarding the retained drafts. A new script is not automatically linked or bound. See [Existing-behavior continuation](SCENE_BEHAVIORS.md#create-a-script-and-return-to-an-existing-behavior-draft).

For existing sources, the [language service contract](LANGUAGE_SERVICES.md#provider-and-host-contract) binds diagnostics, locations and draft-only formatting to reviewed text. Integrating that interface into World script authoring and external IDEs remains planned. Edits to generated projects still require a separate import decision.

<a id="工程起始模板包"></a>
## Observe build task output

For repeated play, select a saved **Project assembly** in World, review it, build with Godot and choose [Extended playtest](PROJECT_PLAYTEST.md). The panel follows one frozen build through scene changes, pauses and retries. Reopen **Build and run** to inspect the same session. Close the game window to finish. **Cancel task** keeps an incomplete summary. The [Lese playtest read](LESELANG_CONTROL.md#inspect-an-extended-playtest) follows that job without starting another process.

In the local build panel, normal status polls keep domain results and omit repeated raw logs/event tails. The behavior list reads retained event pages while the build tab is visible. Expand **Raw details and logs** to read log pages; close the section to stop requesting logs. Missing retained history is reported as a gap rather than reconstructed. A bounded page may need **Continue reading output**. Refresh/reopen can retry a failed read; it does not start another build.

Execution cancellation still uses the ordinary Cancel action. Output drained during cancellation remains observable, and closing the panel stops its read without canceling the execution job. Old task responses cannot replace a new task's output. These raw tails are separate from validated runtime events, diagnostics and source navigation. The independently granted [Lese task read scope](LESELANG_CONTROL.md#host-task-read-scope) uses the same job owner through the local API, while the graphical Lese source dialog remains a saved-World editor. See [scoped verification](test-results/project-job-output/README.md).

## Starter packages

Creation copies package types/templates into an independently maintained project. Package/application upgrades do not upgrade those copies. See [Built-in packages](PROJECT_TEMPLATES.md#built-in-starter-packages).

<a id="项目类型的声明"></a>
## Type declarations

`workspace.json.documentTypes` chooses type parsing/default paths/templates through each registration's `documentType`. See [Declaring document types](PROJECT_TEMPLATES.md#declaring-project-document-types).

<a id="统一调用路径"></a>
## Shared parsing and presentation

Editor, template preview, media draft preview, and sharing consume the same resolved types, parser, and layout. Indexing never replaces saved content with new templates. See [Shared parsing path](PROJECT_TEMPLATES.md#shared-parsing-path).

<a id="校验与已有项目采用定义"></a>
## Adopt definitions in existing projects

Use `check-project` and preview `apply-definition`; `--write` is explicit. Adoption preserves source, UUIDs, relationships, and resource bindings. See [Validation/adoption](PROJECT_TEMPLATES.md#validate-or-adopt-a-definition).

<a id="在源码中查找和替换"></a>
### Find and replace source

Find literal text in the current document, select a match before replacing, or replace all in one undoable text edit. Results remain a draft until Save. Editing or undoing does not automatically resolve diagnostics or build/run code. See [Find and replace](SCENE_BEHAVIORS.md#find-and-replace).

If you change the query and the selected match no longer fits, Escape returns to the end of the old match. Your next character goes after the word. A selection you made yourself stays selected. A short visit to Fields or Blocks without changing the text keeps the search and replacement phrases.

<a id="从问题列表回到原文"></a>
### Return from a problem to its source

After plan/build/run, filter the [current task's problems](PROJECT_BUILD.md#current-task-problems), inspect details, then open guarded source locations. Task provenance does not follow a later scene-picker selection. For a plan or build, save the edit and choose **Review target again** to [check the original scene or assembly](PROJECT_BUILD.md#fix-a-diagnostic-and-review-again). Compare the [resolved, remaining and new issues](PROJECT_BUILD.md#compare-consecutive-plan-reports) and use [F8 or Shift+F8](PROJECT_BUILD.md#navigate-filtered-problems) to step through the filtered sources. Runtime issues still require an explicit run.

Even a clean plan can carry an unintended edit. For example, changing a shared character can affect two scenes. [Compare consecutive checks of the same saved assembly](PROJECT_BUILD.md#compare-saved-scenes) to see which scenes changed, then run the game to verify the result.

<a id="俯视收集参考游戏"></a>
## Top-down reference game

[Crystal Courtyard](../examples/topdown-collect/README.md) is an ordinary copyable author project: setting, player projection, four scenes, collisions/collectibles, damage, a physical gate, win/lose/retry, camera, HUD, animation, and audio. Its guide travels with author backup and assembly dependency closure.

The reference-game composition included in source 0.3.3 adds keyboard/mouse start/result menus, **P to pause/resume**, and **R for a fresh attempt in the current level**. The paused menu resumes or finishes; resume before restarting. Restart explicitly resets score, health, and gate state; pause retains progress. Existing setting, assets, and original scripts remain. [Initial evidence](test-results/topdown-collect/README.md) and [flow-composition evidence](test-results/topdown-game-flow/README.md) distinguish ordinary author save, real Lese field proposals, native windows, and relocated offline output.

This example covers a narrower task. See the [mainline evidence](MILESTONE_0.5.0.md) for from-blank authoring, cross-launch saves, sustained play and standalone distribution.

<a id="配置同一访问的暂停与恢复"></a>
### Configure pause and resume

Save a `pause` action (suggested P) in the assembly map. Create/save/link one official pause TXT per member, explicitly fill `action_name`, `paused_text`, `resume_text`, then review/save/rebuild. Duplicate official controllers block the build. The independent controller handles fresh presses, lost focus, and all-actions-release before resume while keeping the visit and nodes. Wall-clock and cumulative budgets still apply. See [Pause](PROJECT_PAUSE.md).

<a id="配置标题结果与暂停菜单"></a>
### Configure title, result, and paused menus

Create/save/link official runtime-menu TXT, explicitly fill `title`, `items_json`, and `display_mode`, choose finite commands/member targets, then review/save. One menu per scene/mode is allowed; paused mode also needs the official local pause controller. JSON declares commands rather than callbacks; the built-in controller owns keyboard/mouse focus and release gating. See [Menus](PROJECT_MENU.md).

## Legacy inbound links

These compatibility anchors retain existing links; the maintained operations are described above.

<a id="项目工作流"></a>

## Additional historical references

These retained references describe their original execution conditions; they do not extend current support.

- [Reference 1](#8-从设定到场景再交付生成工程)
- [Reference 2](PROJECT_BUILD.md#当前任务问题列表)
- [Reference 3](PROJECT_TEMPLATES.md#内置工程模板包)
- [Reference 4](PROJECT_TEMPLATES.md#校验与已有项目采用定义)
- [Reference 5](PROJECT_TEMPLATES.md#统一调用路径)
- [Reference 6](PROJECT_TEMPLATES.md#项目类型的声明)
- [Reference 7](SCENE3D.md)
- [Reference 8](SCENE_BEHAVIORS.md#从场景首次添加行为)
- [Reference 9](SCENE_BEHAVIORS.md#内置脚本创建)
- [Reference 10](SCENE_BEHAVIORS.md#内置行为编辑010-之后的工作树)
- [Reference 11](SCENE_BEHAVIORS.md#创建脚本后返回场景)
- [Reference 12](SCENE_BEHAVIORS.md#原文位置与跳转)
- [Reference 13](SCENE_BEHAVIORS.md#原文查找与替换)
- [Reference 14](SCENE_BEHAVIORS.md#原文缩进编辑)
- [Reference 15](SCENE_BEHAVIORS.md#复制当前绑定到场景实例)
- [Reference 16](SCENE_BEHAVIORS.md#官方重试脚本的参数起始项)
- [Reference 17](SCENE_BEHAVIORS.md#将音轨编号填入行为参数)
- [Reference 18](SCENE_BEHAVIORS.md#按名称填写成员实例与输入动作)
- [Reference 19](SCENE_BEHAVIORS.md#首次创建时按名称连接参数)
- [Reference 20](SCENE_BEHAVIORS.md#首次创建时选择音轨)
- [Reference 21](SCENE_BEHAVIORS.md#首次创建时配置参数)
- [Reference 22](SCENE_COMPOSITION.md#新建场景配方)
- [Reference 23](WORKSPACE_LAYOUT.md#原始数据与派生产物)
- [Reference 24](test-results/scene-retry-parameters/README.md)
