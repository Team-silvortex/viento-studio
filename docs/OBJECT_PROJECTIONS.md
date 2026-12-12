# One OC, several projections

[Retained Chinese reference](OBJECT_PROJECTIONS.zh-CN.md) · [Documentation policy](DOCUMENTATION.md)

An OC source owns identity, background and definitions. A **projection document** is another JSON author document with its own UUID, source OC reference and purpose-specific configuration. This is distinct from the read-only **World projection** query view.

## Create and edit

Save other drafts, select a registered source object in **World and objects**, then choose **Create projection**. Pick a subtemplate to reveal its fields. Every new projection starts without a subtemplate, including those in game projects. To reuse an existing projection, select it from the same list.

Choose the document type when the project has several. Only a sole type is selected automatically. Matching display names include the type ID. Enter the name, JSON path and configuration. Image fields use registered images. Preview the projection, then save its source and registration together. The registration records source and image dependencies.

Built-in inheritance branches from character through game/RPG/player/NPC, with visual-novel, literary and theatrical alternatives. Values can be numeric/text/boolean/enum/image. A regular blank-project document may be an OC; another projection cannot be its source.

The complete expanded field/range/default/runtime-mapping snapshot, ancestry/version and SHA-256 digest are embedded. The hash is integrity, not a signature. Reopen/migration does not need the same installed template. Reusing an existing projection as a starter copies independent defaults/snapshot; images are selected again, not silently inherited as bindings.

Edit projection configuration uses its saved snapshot. Only title/configuration change; UUID, source, type, path and template lock remain fixed. Only changed source value ranges are patched, preserving BOM/CRLF/indentation/untouched literals/template. Missing image bindings are appended while other metadata remains exact. Clearing/replacing an image does not remove old bindings/files, which may still serve another use.

Changes invalidate review. World/object/source revision checks reject stale saves and preserve forms. Preview is zero-write. After an unknown update, inspect actual fields: existence of the UUID alone does not prove the update succeeded. There is no bulk edit, source/template switch or unconditional undo.

## Runtime scene use

In Create/Edit scene, choose an RPG player/NPC projection and explicitly enable projection defaults. It supplies size/color/speed/input/image; position belongs to the scene. Explicit overrides remain scene-owned, and imageResourceId:null explicitly disables imagery. Distinct projections of one OC create distinct runtime actors and preserve OC provenance.

Only scene2d-actor mapped projections execute through this path. Level/health/interaction fields are design data unless separate behavior implements them; no automatic combat/AI is inferred. Literary/theatrical/visual-novel projections have no corresponding execution backend. Recheck/rebuild to consume saved configuration changes; source/registration disagreement blocks build.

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
