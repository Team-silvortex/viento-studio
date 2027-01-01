# One OC, several projections

[Retained Chinese reference](OBJECT_PROJECTIONS.zh-CN.md) · [Documentation policy](DOCUMENTATION.md)

An OC source owns identity, background and definitions. A **projection document** is another JSON author document with its own UUID, source OC reference and purpose-specific configuration. This is distinct from the read-only **World projection** query view.

## Create and edit

Save other drafts, select a registered source object in **World and objects**, then choose **Create projection**. Pick a subtemplate to reveal its fields. Every new projection starts without a subtemplate, including those in game projects. To reuse an existing projection, select it from the same list.

Choose the document type when the project has several. Only a sole type is selected automatically. Matching display names include the type ID. Enter the name, JSON path and configuration. Image fields use registered images. Preview the projection, then save its source and registration together. The registration records source and image dependencies.

Built-in inheritance branches from character through game/RPG/player/NPC, with visual-novel, literary and theatrical alternatives. Values can be numeric/text/boolean/enum/image. A regular blank-project document may be an OC; another projection cannot be its source.

The complete expanded field/range/default/runtime-mapping snapshot, ancestry/version and SHA-256 digest are embedded. The hash is integrity, not a signature. Reopen/migration does not need the same installed template. Reusing an existing projection as a starter copies independent defaults/snapshot; images are selected again, not silently inherited as bindings.

Edit projection configuration uses its saved snapshot. Only title/configuration change; UUID, source, type, path and template lock remain fixed. Only changed source value ranges are patched, preserving BOM/CRLF/indentation/untouched literals/template. Missing image bindings are appended while other metadata remains exact. Clearing/replacing an image does not remove old bindings/files, which may still serve another use.

Preview makes no writes. An edit invalidates the previous preview. After an unknown save result, **Reload project** and compare the complete saved declaration before doing anything else. An existing UUID alone cannot establish that this change landed.

## Review a shared change

Use this route to change the default for every actor that still follows it. To move one character faster while the others keep their current speed, [edit that instance](OBJECT_ACTIONS.md#edit-one-instance) instead.

1. In **World & objects**, select the projection and choose **Edit projection settings**. Change a mapped field such as **Movement speed**.
2. Choose **Preview change**. Compare each saved value with its draft. The list identifies affected instances by scene name, path, position in the actor list and stable ID. An actor with its own speed is unaffected by a default speed change, even if the two speeds were equal. If two changed fields apply to one instance, it appears once with both fields.
3. Check any coverage warning. The list covers registered, saved, ordinary 2D scenes. Unsaved text, composition recipes and 3D scenes are outside this check. If the list is partial, counts cover only the instances Studio could verify. An unavailable list leaves the impact unknown. You can cancel without changing the project.
4. Choose **Save changes** when ready. The shared declaration changes without rewriting the instances. Rebuild to see the new values in a running project.

The same check appears before applying a mapped scalar in the property editor, including an undo preview. A title change or a design-only field such as health does not cause a scene search. [World and Lese](WORLD_PROJECTION.md#find-uses-of-a-shared-default) expose the saved uses independently of the form.

### Keep one instance at its current speed

Two travelers both move at 180. You want to raise the default to 320 while keeping the second traveler at 180.

1. In **World & objects → Edit projection settings**, enter 320 for movement speed. Choose **Preview change**. Both travelers should appear in the affected list.
2. On the second traveler's row, choose **Edit Speed for this instance only**. Check the scene path, position and instance ID. The shared draft says 320. The instance still inherits the saved 180. Leave 180 in the box and choose **Preview change**. Check that the source changes from projection to instance. Cancel here to go back without touching the scene.
3. Choose **Apply to source draft**. The scene opens in the same window. Studio keeps 320 in memory and drops the old projection preview. **Save changes** writes only the scene. If you change your mind, undo the edit until the scene is clean.
4. Choose **Return to projection review**. Studio reads the saved project again. If you saved the exception, only the first traveler should appear for speed. If you undid it, expect both. Resolve any [conflicts](#when-another-editor-saves-first) and check the new preview before you save the projection.
5. Rebuild. To bring the second traveler back to 320 later, [open that instance in the scene preview](OBJECT_ACTIONS.md#edit-one-instance), choose **Restore inheritance**, preview, apply and save the scene.

**While you are in the scene.** The return strip shows the shared draft and whether the scene still needs attention. Return waits for a clean scene and any save or refresh to finish. **Discard projection draft** asks for confirmation and leaves your scene edits alone. A change of project or loss of edit access can leave only **View projection draft**. Copy out the values you need before closing. This is one draft in the current window. It cannot survive a reload, restart or crash.

**Available fields.** This route starts in the full projection form. It covers speed, color and controls on [editable saved instances](OBJECT_ACTIONS.md#edit-one-instance). Use ↑ and ↓ to move between instance buttons, Home and End to jump, or Tab to leave. If one setting drives several properties, Studio checks the specific field before offering an edit. A traveler may inherit width but already have its own speed.

[One-window results](test-results/projection-return/README.md) show the scene before, during and after an exception. You can also [set the exception before opening the form](test-results/projection-impact/README.md#keep-one-traveler-at-180). If another editor saves a scene while the form is open, [reload the project and preview again](test-results/projection-impact/README.md#return-to-an-open-review-after-a-scene-edit).

### When another editor saves first

A stale preview cannot be saved. Choose **Reload project**. In the projection form, fields you left alone take the latest saved values. Edits that agree need no decision. For each remaining conflict compare **Saved** and **Draft**, then choose **Keep my change** or **Use saved value**. Preview the result again before saving.

For example, you enter 315 for speed while another editor saves speed 270 and health 120. Keeping your speed preserves the other editor's health change. [The desktop check](test-results/projection-impact/README.md) follows that example through reopening. The property editor still reviews one scalar at a time.

If the projection's source, template or path changes, reopen it from the object list. After a change of workspace or edit access, copy any text you still want from the old form and start a fresh review. Restoring access alone cannot authorize the earlier preview.

## Runtime scene use

In Create/Edit scene, choose an RPG player/NPC projection and explicitly enable projection defaults. It supplies size/color/speed/input/image; position belongs to the scene. Explicit overrides remain scene-owned, and imageResourceId:null explicitly disables imagery. Distinct projections of one OC create distinct runtime actors and preserve OC provenance.

Select an instance in the scene preview to [trace a field to its source](WORLD_PROJECTION.md#trace-a-saved-scene-field). Equal speeds can have different owners. An explicit speed stays with the instance when the projection changes. Width and height can point to separate configuration keys. An empty projected image keeps its link to that configuration, while an explicit `null` takes you to the scene that cleared it. Use the [saved field read](LESELANG_CONTROL.md#read-a-saved-scene-field) to inspect the same distinction across instances.

To change a single occurrence, [edit the instance in the saved scene preview](OBJECT_ACTIONS.md#edit-one-instance). Speed, color and movement controls can each follow the projection or keep a local value. Removing one override leaves the other fields alone. The preview shows what the instance would inherit before you apply the edit to the scene draft.

Only scene2d-actor mapped projections execute through this path. Level/health/interaction fields are design data unless separate behavior implements them; no automatic combat/AI is inferred. Literary/theatrical/visual-novel projections have no corresponding execution backend. Recheck/rebuild to consume saved configuration changes; source/registration disagreement blocks build.

The editor preserves the original BOM, line endings (including CR alone), escaped keys and unchanged numeric spellings. Duplicate decoded keys make a projection ambiguous. Correct them in the source before retrying. [Round-trip checks](test-results/native-scene-review/README.md) cover a preview, explicit save and fresh read.

## Format and commands

viento-object-projection/schemaVersion1 stores title, sourceObjectId, template package/version/digest/full snapshot and exact configuration keys. Runtime validation enforces types/ranges/enums/mappings/digest. Malformed recognized projections are errors, not silently ordinary actors. Manual source edits must keep source/image registration consistent.

projection.create uses world/base revision, actor, new UUID, existing type, JSON source path and complete content. Restricted intent v6 creates exactly source+registration; projection-source references and image bindings are derived and validated. projection.update adds existing object/source revisions and restricts changes to title/configuration. Intent v7 protects both existing files even if metadata is unchanged; a complete no-op produces no transaction. Recovery validates exact legal patches/dependencies/remaining registrations, never edits the OC, and does not need installed templates. Product/workspace versions are independent of these intent numbers.

## Portability

Selective export of one projection includes its source OC, needed assets and embedded template, not all sibling projections. A scene includes every selected projection and deduplicates shared OC dependencies. Retained old image bindings remain dependencies too. Complete archives preserve all source, even damaged input; selective packages require valid recognized semantics and registration closure. Receiving a complete archive does not imply a host can edit/execute projections.

See [World](WORLD_PROJECTION.md), [Transactions](WORLD_TRANSACTIONS.md), [Build](PROJECT_BUILD.md), [Packages](RESOURCE_PACKAGES.md) and the retained reference for schema/implementation and original verification links. Android has no projection editor.

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="oc-子模板与多份投影"></a>
<a id="一份-oc多种用途"></a>
<a id="创建与复用"></a>
<a id="编辑已有投影"></a>
<a id="接入场景"></a>
<a id="持久格式与命令"></a>
<a id="更新命令与恢复"></a>
<a id="导出与迁移"></a>
