<a id="项目运行菜单"></a>
# Runtime project menus

Runtime menus entered source **0.3.0**; the reference-game composition dates to **0.3.3**. Source 0.4.3 includes the button form and matching Lese examples. See [installation status](STATUS.md#versions-and-delivery). Menu setup uses ordinary TXT, behavior parameters, review, and normal save, separate from [read-only HUD](SCENE_HUD2D.md). Browser authoring, real-window keys/mouse, restart, and relocated ZIP each have distinct [menu evidence](test-results/project-menu/README.md); the exact preceding document is retained in [Chinese](PROJECT_MENU.zh-CN.md).

<a id="配置入口"></a>
## Configure a menu

1. Save explicit start/play/result [assembly members](PROJECT_ASSEMBLY.md); save/reference an input map as needed. Menu uses existing engine Tab/arrows, Enter/Space, left mouse; it creates no gameplay map.
2. **New Script → Godot / Runtime menu**, normal TXT save, explicit association/binding in each desired scene. At most one menu binding per mode/scene. Default is Exit only; author chooses all commands/targets.
3. **Edit scene behavior → Script parameter interface → Fill missing parameters** adds three Strings below. Check → full Review → Apply source draft → normal Save. Apply is not save; Cancel writes nothing.
4. Check/build whole assembly, open a real window. Paused mode also needs the official [pause controller](PROJECT_PAUSE.md) in that scene; menu does not promote author nodes to pause-time execution.

| String | Default | Meaning |
| --- | --- | --- |
| title | Menu | Author title, any valid supported Unicode |
| items_json | `[{"id":"finish","label":"Exit","command":"finish"}]` | Explicit 1–8 button commands |
| display_mode | scene | scene menu or paused menu |

Existing String cap **4096 UTF-16**, menu JSON additionally **8192 UTF-8**. Title/labels **1–160 Unicode scalars**, no C0/C1 controls. Parameter helper recognizes exact full official LF/uniformCRLF with optional single initial BOM; build inference/preflight still require original official bytes, never scan arbitrary source.

<a id="按名称连接菜单按钮"></a>
## Connect buttons by scene name

For a new behavior, Studio offers this helper **before the first Save**, using the same [first-create menu workflow](SCENE_BEHAVIORS.md#connect-menu-targets-during-first-creation). Existing bindings retain the workflow below.

Select an official menu binding, fill three String parameters, explicitly choose scene mode. **Connect menu buttons by scene name** uses saved scene/assembly catalog:

1. **Load menu targets**, explicitly choose an assembly containing current scene; no automatic first selection.
2. For an existing scene/retry item choose item and a different target member, **Fill selected button target**. Preserve command/label/values.
3. To append, enter unique ID/label, scene or retry, target; **Append navigation button**. New retry explicitly has values:{}; use the typed state-value editor below to enter actual score/health overrides, with no inferred defaults.
4. Only items_json input changes; Check → full Review → Apply draft → normal Save. Read/select/cancel does not modify parameters/review, changed value requires review again.

Before fill reread/check current scene source and complete catalog. Interface recognition uses current session; final behavior check revalidates all script dependencies. Changed source/binding/parameter/assembly/revision preserves input and requires reread. Invalid JSON or missing or duplicate parameters need manual repair. Navigation targets require scene mode. Target edit changes exactly one String token; append preserves every existing byte, escapes/number spelling/newlines/initial values. All item/String/byte limits still apply. No new execution grant/host action/protocol; generic String-reference helper stays independent. See [target-authoring evidence](test-results/menu-target-authoring/README.md).

## Configure character recovery

Both new and existing official menus support recovery. Save the destination scene's 2D character body and official Godot course or health behavior first. Load the menu targets, select the assembly and follow these steps.

1. Under **Menu state initial values**, choose a retry or restart button and select **Load current button values**. Retry lists characters in the destination scene. Restart uses the current scene.
2. In **Character recovery**, select the character instance. Choose **Restore full health**, **Return to checkpoint**, or both. The options reflect the saved bindings. Before checkpoint activation, a checkpoint return starts at the original spawn.
3. Choose **Add to state draft**. Health uses the saved key and maximum. The course option sets its one-shot revive flag. Other values, including overrides from earlier edits, remain in the draft. Remove a row explicitly to drop an old override.
4. Review the rows, then choose **Insert button state values**. To abandon a pending state edit, choose **Discard state draft**. You can now move the selected button. Review and save the resulting behavior as usual.

Recovery settings copy the current values. Reapply them after changing the destination, course binding or health settings. Only exact, valid saved starters qualify for discovery. Custom scripts can still use [typed state values](#edit-retry-and-restart-state-values).

## Edit button text and actions

Use the same controls before a first save or in an existing official menu binding. Choose the script and **Add missing parameters** if the menu has no buttons yet. The starter gives you **Exit**. Choose `scene` or `paused` as the `display_mode`, then **Load menu targets** and select the saved assembly containing this scene. Changing the mode does not convert an incompatible existing list.

* Select a button under **Menu button order** and choose **Edit label**. Check the ID next to the input. Changing the label leaves the command, target and typed values intact.
* Choose **Add action button** for a local action. In a paused menu choose **Resume game** or **End game**. In a scene menu choose **End game** or **Restart with empty overrides**. For a jump to a different scene, use [Append navigation button](#connect-buttons-by-scene-name). For a restart, you can add [initial values](#edit-retry-and-restart-state-values) after inserting the button.
* Use an unused ID of up to 48 lowercase letters, digits or underscores beginning with a letter. A new or changed label needs at least one non-space character, at most 160 Unicode characters and no control characters. Menus hold one to eight buttons.
* Choose **Apply to draft** to insert the edit. To delete an action, select it, choose **Remove button**, check the name and choose **Confirm removal**. You cannot delete the last button. **Cancel** keeps both the button and the earlier review.

An open button edit or a pending state-value change pauses the outer review, binding switch and save. Apply the edit or discard it first. Applying a change invalidates the previous review. For a new behavior, review the source and save its relationships. For a saved behavior, check the full change, apply to the source draft, then use the regular **Save**. If the assembly or scene changed, keep the text you need, cancel and reload the directory before trying again.

[Build a complete menu from the starter](FIRST_2D_GAME.md#configure-start-win-and-fail-menus) · [Compare a button with Lese](LESELANG_CONTROL.md#edit-a-menu-fragment) · [Browser and Godot results](test-results/menu-buttons/README.md)

## Change button order

Select a row under **Menu button order** and choose **Move up** or **Move down**. The first button receives initial keyboard focus. Each move swaps adjacent items and keeps the selected button, including its target, label, values and original JSON spelling. A pending state draft blocks moves until you insert or discard it. Valid paused menus can reorder Resume and Finish. They have no recovery or navigation controls.

Ordering changes the current draft. Check and review the result before saving. If the saved sources change, reload the catalog and review the current values again. See the [editor and keyboard checks](test-results/menu-recovery-order/README.md) and [Lese menu editing](LESELANG_CONTROL.md#menu-edit-scope).

## Edit retry and restart state values

Studio offers **Menu state initial values** to both first behavior creation and the existing menu helper. Read/select the saved assembly as above, explicitly choose a retry or restart button, then **Load current button values**. Add rows with a key, boolean/number/text type and an explicit value. False, zero and empty text remain actual values. The editor never guesses score, health or other gameplay defaults.

Local row edits preserve the menu parameters and existing review. **Insert button state values** rechecks the saved directory and contributes only the selected item's values to the ordinary parameter draft. A changed result requires fresh review; a semantically identical result preserves original literals and review. First creation uses its explicit save; existing behavior uses Check → Review → Apply to source draft → ordinary Save. Remove/clear affects only the local rows until Fill, including an explicit empty object that removes all overrides from that button.

Only retry/restart entries in scene mode accept this helper. A script triggered by an input action uses the separate [retry and restart value table](SCENE_BEHAVIORS.md#edit-retry-and-restart-values). The existing limits remain: at most 16 keys, finite numeric/boolean/valid Unicode text scalars, no menu control characters and 4096 neutral payload bytes, plus the enclosing menu/String budgets. Other items, target IDs, labels and commands remain intact. Decoded menu source outside the selected values token stays intact; the enclosing parameter fragment changes only its `items_json` String token. Lese's pure [set_values](LESELANG_CONTROL.md#first-create-menu-catalogs-and-pure-edits) uses the same rule and returns complete parameters without saving. See [scoped acceptance](test-results/menu-state-values-authoring/README.md).

<a id="菜单项与命令"></a>
## Items and commands

Each item has unique id, label, command. ID **1–48 ASCII**, leading lowercase letter, then lowercase letters/digits/underscore as validated by the menu contract. Unknown fields, decoded duplicate JSON keys, invalid Unicode reject. Only command-specific fields:

| Command | Extra fields | Mode | Effect |
| --- | --- | --- | --- |
| scene | targetSceneId | scene | Different frozen member, preserve state |
| retry | targetSceneId, optional values | scene | Different member, explicit state overrides |
| restart | optional values | scene | New visit of current member via [restart](SCENE_RESTART.md) |
| resume | none | paused | Original release-gated resume |
| finish | none | both | Normal finite-run end |

Target is full lowercase UUID, a different member of current frozen assembly. values≤**16 keys**, shared-state valid ASCII IDs/scalars. Neutral budget≤**4096 bytes** of ASCII keys+boolean1/number8/UTF-8 text; independent of JSON printing (`1/1.0/1e0` same). Menu strings reject C0/C1 so backend parsing/output repair cannot lose semantics; common state/old retry String rules remain unchanged.

Godot's parser may round some tiny nonzero doubles to zero; menu explicitly rejects them without occupying slot/changing state/quota. The general double contract is not narrowed. All-zero mantissas, including huge exponents, normalize only in a temporary parse copy; items_json source stays. See [numeric comparison](test-results/project-menu/checks/README.md).

```json
[
  {"id":"resume","label":"Resume","command":"resume"},
  {"id":"finish","label":"Finish run","command":"finish"}
]
```

No arbitrary callback/function path/script command. Paused navigation/restart explicitly reject; waking old gameplay before switching would require a separate controlled transaction.

<a id="焦点输入与生命周期"></a>
## Focus, input, and lifecycle

Built-in controller owns real buttons/screen layer/focus. Initial display/refocus waits all registered actions and mouse released, then accepts a new press. Holds/repeats/stale-visit buttons cannot repeat-submit. Tab/up/down moves focus, Enter/Space/left mouse chooses; narrow windows scroll long labels/multiple buttons.

Selection disables menu, waits focused release, then rechecks current visit/item/target/queue safe point before calling existing port. Focus loss cancels unexecuted selection; refocus never commits it. Rejection preserves state/quota; accepted action uses original navigation/retry/restart transaction.

Scene mode is running UI: GUI-consumed input does not clear InputMap or stop ordinary polling scripts. Author title/result as separate members. To freeze gameplay use paused mode +controller; it replaces base hint, buttons disabled during release-wait. Exit/end/abort revoke menu/port/focus; old buttons cannot control next visit.

<a id="构建与迁移"></a>
## Build and migrate

Exact official bound source requires project.menu+project.pause; member/assembly/backend/output independently check. Current Godot descriptor **0.50.0**; menu layer 0.49 wraps authenticated complete pause0.48 with original entry/settings/clock. Menu-free pause stays0.48; no pause0.47. Old backend GD/text, project4/7/10/11 business wire, author formats, transaction logs stay unchanged.

New Godot assemblies wrap the selected layers with a [progress port](GAME_PROGRESS.md#run-a-godot-project-with-progress). Saving requires an explicit host grant.

Use `.viento.zip` for ordinary script/parameters/dependencies and `.viento-build.zip` for generated project (requires Godot). Neither Bevy nor ns-nova is connected. [Reference-game evidence](test-results/topdown-game-flow/README.md) adds current combined start/result/pause/restart. From-blank complete authoring, paused restart, continuous runtime, persistent saves, font closure, standalone release, candidate installation remain [Roadmap](ROADMAP.md)/[0.5.0](MILESTONE_0.5.0.md) work.
