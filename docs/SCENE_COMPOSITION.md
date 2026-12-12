<a id="文件内场景片段组合实验性"></a>
# Scene composition recipes

English is the canonical guide. [简体中文：preserved original](SCENE_COMPOSITION.zh-CN.md). Current source, installed builds and platform acceptance are tracked in [Status](STATUS.md); older reports keep their original version and execution conditions.

A registered recipe defines reusable fragments inside one JSON document, places them with stable identities and local overrides, and expands through the shared Rust core into existing **Scene2D schema 3**. A recipe is an author input, not an executable backend scene. Its preview and nine editing tools use the ordinary source draft; materializing a separate scene is explicit. Generated scenes and recipes do not synchronize edits in either direction.

<a id="新建场景配方"></a>
## Create a scene recipe

1. Save a generic definition, or a compatible 2 D game projection of an OC, through **World and objects**. Return to a clean editor and open **Create scene composition**.
2. Choose an existing document type before review. Studio fills it in only when the project has a single type. In drama and film projects, use **Document** for a general JSON recipe if you want to keep the **Scene** type for screenplay text. Matching display names include the type ID. Set an unused JSON path, title, canvas/background and fragment. Add 1–64 initial actors, each with a local key, saved object/projection, position and explicit inheritance choice. One object may appear more than once.
3. Optionally preview/apply the starting layout, then review the complete JSON. Initial creation contains one fragment and one placement with all listed actors. Placement/actor IDs remain stable while switching rows, languages and reviews; deleting a row does not reidentify siblings.
4. **Create recipe draft** changes only the ordinary editor draft. Use ordinary **Save** to register it.
5. In **Build and run → Scene preview**, edit the saved recipe further or explicitly create a standalone scene from it.

Ordinary definitions start with basic visuals and arrow controls; several such actors can respond together until author controls are changed. The object directory is independent of engine installation and excludes invalid/incompatible projections and nested recipes. Source, project or destination changes require a new review. An occupied destination preserves the draft for correction. Creation does not add types/templates, allocate execution permission or resolve future dependency changes automatically. [Creation](test-results/scene-composition-create/README.md), [multiple actors](test-results/scene-composition-multi-create/README.md).

<a id="起始排布"></a>
### Arrange the initial actors

Choose horizontal, vertical or grid arrangement, origin, center-to-center spacing and grid columns. **Preview layout** compares positions without changing fields; **Apply layout** updates only local actor positions and invalidates the full JSON review. Missing/invalid input or any out-of-range result rejects the entire layout. It does not inspect sprite sizes or solve overlaps.

**Undo this layout** restores the coordinates and number spellings from before the last application. Later manual edits or actor structure changes revoke this local undo. Selection/language changes do not rearrange actors. This creation-only undo is independent of the saved recipe canvas history. [Starting layout evidence](test-results/scene-composition-create-layout/README.md).

<a id="从配方创建运行场景"></a>
## Create an executable scene from a recipe

Save the recipe and its dependencies. Select it in **Scene preview → Create scene from composition**, then choose a new scene identity, existing document type, name and unused JSON path. The helper rereads the recipe, verifies source/World revisions and all declared dependencies, including unused fragments, and shows the full expanded candidate.

Explicit preview/apply uses the existing `scene.create` transaction to save the new source and registration with derived dependencies. It selects the new scene in the build view. The new Scene2D schema 3 document has its own document UUID and retains expanded instance/group UUIDs and inheritance declarations. The recipe and its registration remain unchanged; a later creation needs a new path/identity. An uncertain result requires read-only observation before another write.

Add scripts/behaviors explicitly, check the project plan and build/run or deliver it. The ZIP is an engine project requiring compatible tools, not a standalone game installer. [2D workflow evidence](test-results/two-dimensional-workflow/README.md).

<a id="查看样例"></a>
## Try the sample

Prepare dependencies using [Contributing](../.github/CONTRIBUTING.md), then run from the repository root:

```sh
npm run scene:compose -- --input examples/scene-composition/recipe.json
npm run scene:compose -- --input examples/scene-composition/recipe.json --emit bundle
```

Input-only mode checks structure and expands to stdout. It does not validate a registered project's complete dependency graph, create a scene, save files or launch an engine.

<a id="作为工程文档保存与迁移"></a>
## Save and migrate recipes as project documents

Use an ordinary registered `.json` source and a project-defined structured document type. Register the definitions/projections and images referenced by **all fragments**, including unused ones. Full project backup and selected resource packages use the normal dependency graph; expansion results do not replace the author source.

The application contains rules/editors/adapters, while author assets remain in project resource stores. Keep the complete registered recipe and dependencies when moving a project. Materializing a separate scene or exporting that scene does not update or substitute for the recipe.

<a id="读取工程内的已登记配方"></a>
## Read a registered recipe

```sh
npm run --silent scene:compose -- --root /tmp/example-project --object <recipe-document-uuid>
npm run --silent scene:compose -- --root /tmp/example-project --object <recipe-document-uuid> --emit bundle
npm run --silent scene:compose -- --root /tmp/example-project --object <recipe-document-uuid> --revision sha256:<source-hash> --emit bundle
```

`--root` and `--object` are required together and cannot be combined with `--input`. `--revision` applies only to registered mode and must match the exact current source. This mode checks registered definitions/images and writes only stdout. Actual image bytes, effective projection values and executable viability remain subject to scene preview/build checks.

A registered bundle adds `origin` with `kind: "registered-document"`, object ID, project-relative path, World ID/revision. It identifies a read snapshot and grants no write authority; `--emit scene` still emits only schema 3 Scene2D.

<a id="在编辑器中预览配方"></a>
## Preview a recipe in Studio

**Scene preview** accepts registered Scene2D and recipe documents; build/run targets accept materialized scenes only. Saved preview expands the recipe in memory. **Preview current draft** explicitly previews the same currently edited recipe, with saved definitions/resources. Invalid input retains the last valid image with its own revision and separate diagnostics; that old image cannot navigate to newer source as though it were current.

The inspector exposes fragment, placement and local key. Source buttons distinguish template values, local overrides, placement offset and identity mappings; inherited fields still point to their projection. A multi-contribution value is not presented as one exact writable range. Navigation checks saved revisions or the exact draft session/text and preserves unsaved content.

The preview does not save, register derived relations, run a backend or grant ordinary Scene2D write authority. The following tools operate only on the same live source recipe and require complete candidate/dependency/image checks before applying to its draft. See [Scene authoring workflow](SCENE_AUTHORING.md).

<a id="编辑单个实例的局部覆盖"></a>
## Edit one instance's local overrides

Select a previewed actor and open **Edit this instance override**. Edit position, size, color, speed, controls or image; position is local **before placement offset**. Only explicitly changed values are written; displayed inherited values are not copied wholesale into the recipe.

Check the complete candidate, apply to the same source draft, then ordinarily save. Stable `placementId` plus `actorKey` identify the target. Other actors, placements, shared declarations, IDs and groups stay intact. Existing token edits and bounded insert/delete patches preserve unrelated bytes, BOM, line endings, ordering and number spellings.

**Restore inheritance** removes an existing override; position/size reset as pairs. It retains the previous input while checked, and can be combined atomically with other field changes. Removing `imageResourceId` restores inheritance; explicitly writing `null` means no image and is allowed only with projection inheritance. Deleting the last overridden field removes that actor's override row but preserves `overrides: []`. Invalid inherited dependencies keep the form and block apply. Cancel preserves the pre-existing source draft. [Overrides](test-results/scene-composition-overrides/results.json), [inheritance](test-results/scene-composition-inheritance/results.json).

<a id="从画布调整单个实例位置"></a>
## Move one instance on the canvas

Choose **Adjust this instance layout** from the same current recipe preview. Drag, use arrows for 1 unit/Shift for 10, optionally snap to a 32-unit grid, or enter expanded scene-center coordinates. Only the selected instance moves. Blank/middle/Space dragging pans the view; zoom does not change author coordinates.

An independent Rust geometry session keeps up to 100 undo/redo steps; a completed drag is one step. Escape/capture loss cancels a temporary drag. Check the full candidate, apply to the ordinary draft and save. The position becomes a local override after subtracting placement offset. Local and expanded coordinates must both remain within ±100000; invalid results are rejected before entering history. Unchanged axes retain baseline local numbers to avoid subtraction drift; returning to the original position creates no empty override. Remove an override through the separate restore form. [Canvas evidence](test-results/scene-composition-canvas/results.json).

<a id="从画布批量调整配方实例"></a>
## Move multiple recipe instances on the canvas

**Adjust composition layout** uses one separate Rust history session for multiple selected stable instances. Move the selection, snap or align in six directions, then check the complete source candidate and apply once to the ordinary draft. One interaction forms a history step; selection changes alone do not invalidate an already checked candidate. Actual coordinate/history changes do.

Only net position overrides are proposed in author order across placements. Shared fragments, placement offsets, IDs, groups and other properties remain. Each target's local and expanded position and the complete source budget are checked atomically; unchanged axes retain their original local values. Raw field signatures prevent silent value changes from bypassing review. Source/session/parent-preview changes invalidate approval while preserving the local batch. Cancel releases the local session/image copies and preserves the original draft. There is no cross-view unified undo. [Batch canvas evidence](test-results/scene-composition-batch-canvas/results.json).

<a id="编辑共享片段的演员声明"></a>
## Edit a shared fragment actor

**Edit shared fragment** edits the selected `fragmentId`/`actorKey` declaration, affecting all placements except fields masked by local overrides. The form shows raw declared values, not the chosen instance's effective override. Select **Change** for each intended field; unselected fields retain their declaration or inheritance.

| Field | Explicit setting |
| --- | --- |
| Position |local center; local and offset-expanded axes within ±100000|
| Size |width/height 1–2048|
| Color |`#RRGGBB` or `#RRGGBBAA`|
| Speed |finite 0–2000|
| Controls |arrows or none|
| Image |registered image; explicit `null` only when projection inheritance is enabled|

Review every affected instance and masking override, check full dependencies/images, apply to the source draft and save. An explicit declaration equal to the current inherited value is still a source change; retaining an already explicit value is not. Even when all placed values are masked, a declaration-only change may be saved. No placement offset, inheritance toggle, identity, definition reference or local override is changed.

<a id="恢复共享片段的投影继承"></a>
## Restore a shared declaration's projection inheritance

In the shared-actor form, **Restore inheritance** removes a permitted explicit declaration. Position is required and cannot be removed. Size/color/speed/controls can be removed only with `useProjectionDefaults: true`. Removing an image declaration restores the projection image with inheritance, or leaves no image without inheritance. Removing `null` differs from preserving an explicit no-image declaration.

Set/reset are mutually exclusive per field but may be combined across fields in one atomic review. Unselected raw inputs remain. Every referenced instance, offset, override and actual image is revalidated; the UI does not guess restored effective values. Missing optional core support disables reset alone, preserving older set tools. Check/apply only edits the source draft; Save owns disk conflicts. [Shared inheritance evidence](test-results/scene-composition-fragment-inheritance/results.json).

<a id="调整整组放置偏移"></a>
## Change a whole placement's offset

Choose **Adjust placement offset** for any instance in that placement. Edit the X/Y pair or explicitly remove an existing offset to restore omitted `[0,0]`. Omission and explicit zero are distinct author declarations; an absent offset is not silently inserted.

All actors in the placement move by `local position including override + offset`; other placements/fragments remain. Groups are organizational and add no transform. Each offset and every expanded position must be within ±100000; one invalid member rejects the complete candidate. Review all affected actor/group identities, full source and images, then apply the ordinary draft and save. Local overrides remain intact. [Offset evidence](test-results/scene-composition-placement-offset/results.json).

<a id="编辑片段的演员结构"></a>
## Edit a fragment's actor structure

**Edit fragment structure** works without a selected actor, including unplaced fragments. Each review adds or removes one actor. Add a unique local key, registered definition/projection, position and optional existing group; use explicit fields or permitted projection inheritance. Each referencing placement receives a new stable instance UUID, retained across review/language changes.

Removal lists affected identities, updates every `actorIds` map and removes that actor's local override rows while preserving other mappings/groups and empty override arrays. The last fragment actor cannot be removed. No definition or resource file is deleted. All declaration/expanded actor limits, coordinates and 128 KiB budgets apply; new identities must not collide with actors, groups, placements or the recipe. Unplaced declarations can be checked but have no rendered instances or guarantee of future effective projection values. [Structure evidence](test-results/scene-composition-structure/results.json).

<a id="管理片段定义"></a>
## Manage fragment definitions

**Manage fragment definitions** supports one add/copy/remove operation per review. Add creates an unplaced fragment with one actor and empty groups. Copy preserves actor/group declarations, order, omissions, inheritance and image `null`, changing only the fragment ID; no placement or instance IDs are created. The copy becomes independent but shares registered object/resource references.

Remove only an unreferenced fragment and keep at least one definition. Resolve blocking placements explicitly; deletion is not cascading and does not remove referenced documents/assets. New/copy append without reordering current instances. Full candidate dependency checks include unplaced definitions, while first placement separately verifies effective projection/image use. [Definition evidence](test-results/scene-composition-definition-authoring/results.json).

<a id="重命名片段定义"></a>
## Rename a fragment definition

In definition management, choose **Rename fragment definition**, enter a unique case-sensitive local ID, check the full candidate, apply and save. The atomic Rust patch changes the selected declaration's `fragmentId` and every matching placement reference. Actor/group/placement UUIDs, local keys, values, order, offsets, overrides and effective scene remain intact; BOM, CRLF, escaped keys and unrelated token spellings are preserved.

Both used and unused fragments may be renamed. An unchanged ID creates no proposal; invalid, duplicate, stale or over-budget requests retain inputs. Missing rename capability disables only this action. [Rename evidence](test-results/scene-composition-fragment-rename/results.json).

<a id="管理片段放置"></a>
## Manage fragment placements

**Manage fragment placements** is separate from actor structure and offset editing. Add chooses a declared fragment and offset. Copy preserves fragment/offset/overrides, omissions and explicit `null`/zero while allocating new stable placement, actor and group UUIDs. Remove deletes only that placement, its mappings and overrides; retain at least one placement. Objects/resources/fragments are not duplicated or deleted.

Add/copy append without reordering existing rendering. Review all affected instances/groups, then check the complete candidate, apply to the ordinary draft and save. An under-limit placement count may still exceed expanded actor/group budgets. The existing recipe remains non-executable until materialized as a scene. [Placement evidence](test-results/scene-composition-placement-structure/results.json).

<a id="编辑共享片段的组织分组"></a>
## Edit a fragment's organizational groups

**Edit organizational groups** can add a group with an optional parent, rename/reparent an existing group, explicitly assign/unassign one actor, or remove an empty group. Parent cycles/self-parenting are rejected; depth is at most 16. Groups cannot be removed while containing direct actors or direct child groups; no implicit reassignment occurs. Removing the last group leaves empty `groups`/`groupIds`.

New group UUIDs are allocated per referencing placement and remain stable during review. Existing local keys/UUIDs, positions, sizes, draw order, overrides and placement offsets are preserved. Groups have no spatial transform or runtime node. Unplaced fragments edit declarations only. Review complete identities/relations and source, apply to the draft and save. [Group evidence](test-results/scene-composition-group-authoring/results.json).

<a id="配方契约"></a>
## Recipe contract

A recipe contains only `format: "viento-scene-composition"`, `schemaVersion: 1`, `scene`, `fragments` and `placements`. `scene` contains title (1–160 UTF-16 units, nonblank, no control characters), integer viewport axes 64–4096 and six/eight-digit hex background.

| Structure | Required fields | Optional fields |
| --- | --- | --- |
| Fragment |`fragmentId`, `actors`, `groups`|none: no nesting, external fragment or script|
| Actor |`key`, `objectId`, `position`|`groupKey`, `size`, `color`, `speed`, `controls`, `imageResourceId`, `useProjectionDefaults`|
| Group |`key`, `name`|`parentKey` within this fragment|
| Placement |`placementId`, `fragmentId`, `actorIds`, `groupIds`|`offset`, `overrides`|
| Override |`actorKey`, `values`|only position/size/color/speed/controls/image in `values`|

Fragment/local keys match `[a-zA-Z][a-zA-Z0-9_-]{0,63}`. Fragment IDs are unique within the recipe; actor/group keys are unique in their separate fragment namespaces. `objectId` references an existing definition and cannot be overridden. Only `useProjectionDefaults: true` permits omission of size/color/speed/controls.

Every placement provides exact, complete local-key→lowercase-UUID maps for actors/groups. All generated actor/group UUIDs are globally distinct across those domains; placement IDs are unique. IDs are explicit author data and do not derive from titles, coordinates or array indexes. Reordering does not reidentify instances. New local members require new mappings in every referencing placement.

<a id="展开与覆盖"></a>
## Expansion and override order

Output is `viento-scene2d` schema 3. Expand in placement order, then fragment actor/group order; this preserves visual stacking. Convert local group/parent keys to that placement's UUIDs. Copy shared actor values, apply that actor's local override, then add placement offset. Missing offset means `[0,0]`; overflow rejects expansion rather than clipping.

Overrides cannot change objects, identities, grouping or inheritance switches. Omitted image means inherited declaration; explicit `null` removes the image only under permitted inheritance. Reset is a separate source patch, not an override delete instruction. Validate **all** fragments, even unused ones. Reject unknown/decoded-duplicate JSON keys, duplicate overrides, missing references and cyclic groups without partial output.

| Budget | Limit |
| --- | --- |
| Source and compact output |128 KiB UTF-8 each|
| JSON structure |64 levels;100000 value nodes; strict JSON/valid Unicode|
| Fragments |1–32|
| Declared actors/groups |128 each across all fragments; at least one actor/fragment|
| Placements |1–128|
| Expanded actors/groups |1–128 actors;0–128 groups; group depth 16|
| Coordinates |original, override, offset and final axes within ±100000|

<a id="来源结果与写回边界"></a>
## Provenance and write authority

`--emit bundle` returns `viento-scene-composition-result` v1 with raw-byte `sourceRevision`, `scene` and `sourceMap`. BOM/line endings affect revision. The `viento-scene-composition-map` v1 mirrors output actor/group order and records UUID, placement/fragment/local key, template/placement/identity pointers and field contributors. Pointers are recipe JSON Pointers, not filesystem paths or write permissions.

Positions may have template/override and offset contributors; grouping also depends on local references plus UUID mappings. CLI sidecars contain no character ranges. Studio preview independently uses the current CST for UTF-16 ranges; multi-contribution primary ranges are `exact: false`, with separate contributors. Generated scene offsets/ranges cannot masquerade as author source.

Source location never authorizes reverse writing. Dedicated proposals bind stable targets, exact source, saved baseline, complete candidate and dependencies. Generated scene edits do not flow back to recipes.

<a id="在临时工程中验证生成场景"></a>
## Validate a materialized scene in a disposable project

Copy a complete [Scene2D example](../examples/scene2d/) with registrations/resources. Feed the expanded schema 3 scene into existing `scene.create` with a new scene UUID, existing type, unused source path and current World revision. Use `mode: "preview"`, then explicit `mode: "apply"` with the same baseline/identity; see [scene creation](PROJECT_BUILD.md#场景创建命令).

The transaction checks definitions/projections/images and derives registration dependencies. Directly overwriting a scene file is not equivalent. Plan/build/run the new scene using existing commands; any later visual editing affects that scene only. Full author backup and generated-engine delivery remain separate products.

<a id="实现与验证"></a>
## Implementation and evidence

`engine/scene-composition.mjs`, the Studio core bridge and registered-document reader share Rust validation/expansion. Preview resolves a temporary model and contributor sources without returning write authority or a build snapshot. The CLI owns bounded input/read/stdout; hosts own actual draft writes and ordinary Save.

Each editing family has an independent optional core capability: expansion, override set/reset, batch positions, shared actor set/reset, placement offset, actor structure, definitions/rename, placements and groups. Older cores retain supported tools; missing optional support is not silently approximated in JavaScript. Every proposal separates captured input before asynchronous hashing and rechecks source/session/baseline/targets before an in-memory apply. Full preview checks dependencies/images; ordinary Save handles disk conflicts. [Testing](TESTING.md#场景片段组合实验).

<a id="共享片段字段的本轮验证"></a>
### Shared-fragment field evidence

[Shared field acceptance](test-results/scene-composition-fragment-editor/results.json) records native/WASM, helpers, host, browser and ordinary Save. Original counts, release conditions and prepared desktop/mobile copies remain in that report; prepared modules do not establish installed-app or Android device acceptance.

<a id="共享声明恢复的本轮验证"></a>
### Shared-declaration reset evidence

[Atomic reset/set acceptance](test-results/scene-composition-fragment-inheritance/results.json) separately records reset semantics, masking, inherited images, conflicts and earlier-tool regressions. It does not relabel old set results as a new run or sum overlapping suites into coverage.

<a id="放置偏移的本轮验证"></a>
### Placement-offset evidence

[Placement-offset acceptance](test-results/scene-composition-placement-offset/results.json) preserves exact source, all-member identity checks, omitted/explicit zero, full candidate review, ordinary Save and conflict results. Historical cleanup/installation claims retain their original scope.

<a id="共享演员结构的本轮验证"></a>
### Shared actor-structure evidence

[Actor structure acceptance](test-results/scene-composition-structure/results.json) records strict add/remove mapping changes, override cleanup, real browser flows and optional core receipts. Nested/cross-file fragments, spatial group transforms, cross-file author transactions and unified cross-view undo remain separate future work.
