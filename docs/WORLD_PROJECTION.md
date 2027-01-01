# World queries and sourced properties

[Retained Chinese reference](WORLD_PROJECTION.zh-CN.md) · [Documentation policy](DOCUMENTATION.md)

World is a repeatable saved-state semantic view, not a new persistent object store or a frozen build. Existing project source remains authoritative. Queries preserve registered UUIDs, ownership, assets and property source ranges across legacy formats.

## Query

Open World and objects on desktop/local editor to search objects and inspect fields, source, ownership, resources and diagnostics. Refresh after an external change. Android/static browsing do not expose these semantic capabilities.

```sh
npm run world -- --root /absolute/workspace
npm run world -- --root /absolute/workspace --command object.list --search Traveler
npm run world -- --root /absolute/workspace --command object.inspect --object <UUID>
npm run world -- --root /absolute/workspace --command world.validate
```

`node scripts/world.mjs` writes JSON to stdout. Errors go to stderr with a nonzero exit. `GET /api/world` accepts only declared query parameters. The default `world.inspect` returns objects, types, relations, resources, diagnostics and command descriptors. Studio 0.4.8 has eleven `world.read` queries. Four cover scenes, with [instance listing and field lookup](#trace-a-saved-scene-field), [an edit preview](#preview-a-change-to-one-instance) and [shared default usage](#find-uses-of-a-shared-default). Author commands have separate permissions.

## Backend saved-read ownership

Studio gives the local document host and Lese CLI one `createStudioWorldReadServices` group for World queries, first-behavior creation context and saved member-reference inspection. Equivalent concurrent captures share one immutable observation; completed observations are discarded. The helper binds a trusted root/capture policy, checks the current canonical root on invocation and again before publication, and detaches/freezes source/projection data before sharing it. No HTTP caller selects a reader, root or capture policy.

Full content hashes, inventory/registration checks, transaction fences and raw-source provenance still come from `readWorldSnapshot`. External equal-length edits with restored timestamps remain visible. Later queries capture again, including resource availability changes that may leave the semantic World revision unchanged. A failed read does not poison a later attempt. Cancellation belongs to each consumer; it does not cancel another consumer's shared I/O.

Lese menu operations overlap creation/member inspection while preserving existing diagnostic priority and the frozen World contract. Run entry/final checks, review/apply and command/build validation remain separate fresh boundaries. GUI/CLI/Lese operations, grants, author formats, runtime protocol and adapter versions are unchanged. Other domain readers are outside this first group. This establishes backend ownership and reduces repeated work; it does not establish a persistent cache, whole-project capacity or native World implementation.

The [acceptance record](test-results/world-snapshot-backend/README.md) separates deterministic capture counts, a small alternating-order profile, ordinary browser authoring, native VM/CLI, engine regression and full source checks.

## Project capability requirements

`--command project.capabilities` and the equivalent GET return the existing saved `studioProfile` requirement plan with World/project identity and revision. The result explicitly uses `scope: "registered-studio-requirements"` and `hostAvailabilityVerified: false`; registered support does not verify tools or authorize execution. Project settings and Lese consume the same directory. See [usage, bounds and control](PROJECT_CAPABILITIES.md) for absent/invalid profiles, required/optional gaps, pagination and source-preservation evidence.

## Actions and outputs

Use [object.actions](OBJECT_ACTIONS.md) with a saved object ID and an optional expected World revision. The host inspects fresh source and current tool availability. A projection alone cannot answer this query. The list carries no write, job or execution authority.

## Trace a saved scene field

Start with a registered Scene2D document. From the repository root, list the actors in [the sample scene](../examples/scene2d/documents/scenes/demo.json).

```sh
scene=dddddddd-dddd-4ddd-8ddd-dddddddddddd
node scripts/world.mjs --root examples/scene2d --command scene.instances --object "$scene"
```

`instanceIds` follows scene order. Version 1 uses the actor's object ID. Versions 2 and 3 keep a distinct ID for each instance, even after reordering. Set the shell variable `revision` to the returned World `revision`, then read the sample's first instance.

```sh
node scripts/world.mjs --root examples/scene2d --command scene.actor_field \
  --object "$scene" --instance aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa \
  --field speed --revision "$revision"
```

Expect `value: 160` and `origin: "scene"`. Choose `position`, `size`, `size/0` (width), `size/1` (height), `color`, `speed`, `controls` or `imageResourceId`.

| `origin` | Where the effective value comes from |
| --- | --- |
| `scene` | A local scene value. Position always belongs to the scene. |
| `projection` | The instance inherits a mapped projection setting. An empty image setting returns `null`. |
| `override` | The instance supplies its own value for a mapped setting, even when the values match. |
| `cleared` | With inheritance enabled, the instance explicitly sets the image to `null`. |
| `unset` | No local image or inherited image mapping applies. The value is `null`. |

Both results identify the World (`worldId`, `revision`) and the scene (`objectId`, `sourceRevision`). The field result names the `instanceId`, its referenced `definitionId` and the `field`. Inside `location`, check `objectId`, `sourcePath`, `sourceRevision` and `propertyPath`. An inherited setting belongs to the projection. Its revision can change while the scene file stays identical.

Read `location.sourceRange` as UTF-16 offsets in that original file, counting the BOM and CRLF. The end is exclusive. Check `exact` before highlighting. Inherited `size` points to the enclosing `/configuration` object. Query each dimension for an exact range. For an unset image, `location.propertyPath` names the missing field and `sourceRange.propertyPath` names its actor. Both enclosing ranges have `exact: false`.

For `GET /api/world`, use `command`, `objectId` and optional `expectedRevision`. Add `instanceId` and `field` for the field query. On `world_revision_conflict` or `scene_instance_missing`, refresh and check the IDs again. Both queries require a valid saved Scene2D and the Studio core's field resolver. Drafts and composition recipes are outside their scope. See [Scene preview](OBJECT_ACTIONS.md#trace-a-saved-scene-value) and [Lese](LESELANG_CONTROL.md#read-a-saved-scene-field).

## Find uses of a shared default

Use the saved actor projection ID and the current World revision. This read requires an exact revision. For example, in a restored [Crystal Courtyard](test-results/portable-author-games/README.md) project, use the player projection.

```sh
projection=33f9d7b7-b290-494f-b5be-427d037453d8
node scripts/world.mjs --root "$root" --command scene.projection_uses \
  --object "$projection" --revision "$revision"
```

For `GET /api/world`, send `command=scene.projection_uses`, `objectId` and `expectedRevision`. The result includes the World and projection IDs, World `revision`, projection `sourceRevision`, `instances`, `unresolved` and `limited`.

Each instance identifies its `sceneId`, `sceneRevision`, zero-based `actorIndex` and `instanceId`. Use the scene and instance IDs together. The sorted unique `keys` are **configuration IDs inherited by this instance**. Intersect them with the keys you plan to change. An empty array identifies a fully local instance. Equal values, matching display names and old registration links cannot establish inheritance. A mapped image can still be inherited while empty. A local `null` clears it.

Only registered, saved, ordinary Scene2D v1–v3 documents are in scope. The search examines up to 1,024 other registered JSON candidates and 8 MiB of their UTF-8 text. It returns at most 512 occurrences. `limited` signals that the search or output stopped early. `unresolved` counts candidates that could not be verified, including unreadable JSON. Either condition prevents a claim of complete coverage. Composition recipes, 3D scenes and unsaved drafts are outside the search.

Refresh the entire result after a World or source conflict. A change to a scene alone can invalidate an earlier result. See the [form](OBJECT_PROJECTIONS.md#review-a-shared-change), [read-only Lese pages](LESELANG_CONTROL.md#find-uses-of-a-shared-default) and [recorded example](test-results/projection-impact/example.json).

During an [instance edit from a shared review](OBJECT_PROJECTIONS.md#keep-one-instance-at-its-current-speed), this query continues to report saved uses. Confirm the specific inherited field with `scene.actor_field` before treating a matching key as evidence. Once the author saves a local override, read at a new World revision and check whether the remaining keys still include a changed setting. The editor keeps the unsaved shared values privately.

## Preview a change to one instance

Use the saved World `revision` from [the list above](#trace-a-saved-scene-field). This query predicts the source revision of a local edit without writing a file.

```sh
node scripts/world.mjs --root examples/scene2d --command scene.actor_field_preview \
  --object "$scene" --revision "$revision" --instance aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa \
  --field speed --action set --value 125
```

For `GET /api/world`, pass `command=scene.actor_field_preview`, `objectId`, `instanceId`, `expectedRevision`, `field` and `action`. A `set` requires one text `value` of at most 64 characters. Use unsigned decimal speed from 0 to 2000, a color such as `#84aabb` or `#84aabbcc`, or `arrows` or `none` for `controls`. Quote colors in a shell and encode the hash in URLs. Use `inherit` without a value on an actor with `useProjectionDefaults` enabled. The plain sample actor above only supports `set`.

Check `worldId`, `revision`, `objectId`, `sourceRevision`, `definitionId` and `instanceId`. The `propertyPath` identifies the **scene declaration** that would change, even when the current field comes from the projection. The result includes the requested `action` and `field`, effective `before` and `after` values with their origins, `changed` and `afterSourceRevision`. Equal numbers with different origins count as a change. A no-op keeps the same source hash. This prediction contains no source text or write grant.

Refresh IDs and revisions after a conflict. A changed projection can invalidate the preview even when the scene file is identical. Use [the editor](OBJECT_ACTIONS.md#edit-one-instance) to put a reviewed change into the draft.

## Change one existing property

In **World & objects**, select a registered object and choose **Edit property**. Expand long values with **Show full text**. Type a new value, pick a boolean or [review a Lese suggestion](LESE_HARNESS.md#edit-a-title-a-description-or-a-switch). **Revert to saved value** and **Restore draft** work locally. **Preview change** displays the exact source diff. Only **Apply change** saves a single edit.

After a confirmed save, **Preview undo** shows the inverse before **Confirm undo** can write. It lasts for one single-field change in this open World. A changed revision or a difference in source formatting stops undo. If the response was lost, choose **Check saved value** to reconcile without retrying. Copy any conflicting draft before refreshing. Finish existing document or creation drafts first. Use the source editor for structural changes.

property.set uses worldId/baseRevision, objectId/objectRevision, sourceRevision, propertyPath and a **string** value from one saved-state query. This preserves large numbers. actorRef is provenance, not authentication. Preview writes nothing and returns exact before/after text plus a proposed change. Apply rechecks every condition and reports applied or unchanged. An optional inverse command requires fresh revisions and is not unconditional undo.

GUI, CLI JSON requests and POST /api/world/commands share planner/executor/auth/request limits. Missing revisions, extra fields, unknown types and unsafe changes fail. world_read_conflict/revision_conflict mean changed inputs; world_write_busy means a held writer lock. GUI refreshes indexes after durable save; CLI does not automatically rebuild them.

## Saved JSON source locations

Use the ordinary World service for a revision-bound location without copying the complete source into a control result:

```sh
npm run world -- --root /absolute/workspace --command object.locate \
  --object <registered-object-id> --property-path /actors/0/speed \
  --revision sha256:<current-world-digest>
```

The equivalent local GET is `/api/world?command=object.locate&objectId=…&propertyPath=…&expectedRevision=…`. Root uses the empty Pointer; escape a key's `~` as `~0` and `/` as `~1`. Queries return World, object and source identities/revisions plus `location: {start,end,encoding:"utf-16",propertyPath,exact}` or `null`. Offsets refer to the original source, including BOM and CRLF. A missing leaf returns the nearest existing container with `exact:false`; callers must not present that as an exact field match.

The shared Rust source domain handles saved `.json` documents up to 128 KiB UTF-8, not the whole World projection or the generic 8 Mi UTF-16 source parser. Invalid JSON, duplicate decoded keys, missing/non-JSON source, oversized content and missing native capability fail explicitly. No author text is returned, canonicalized or changed; large numeric lexemes remain untouched. A later request rechecks file content and transaction fences. This is a saved observation, not authority to edit a draft or bypass normal Save.

The same query powers the [Lese source-location read](LESELANG_CONTROL.md#saved-source-locations) and range enrichment for saved build diagnostics. [Acceptance](test-results/native-json-source-query/README.md) distinguishes actual native/WASM agreement, normal editor navigation and negative local timing results.

## Boundaries

The portable core depends on injected hashing rather than Node/DOM/HTTP/local paths. Unknown/unparsed content remains diagnosable. Single-property writes preserve untouched source bytes; batch and creation/relation/resource commands have separate recoverable transactions. ChangeSets remain proposals; persistent receipts are distinct.

Application locks coordinate participating writers, not arbitrary external edits in the last-check/replace window. See [Transactions](WORLD_TRANSACTIONS.md), [Engine](../engine/README.md), [Lese](LESELANG_CONTROL.md) and [Testing](TESTING.md).

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="世界与对象v-m1--v-m2-第一条纵切"></a>
<a id="使用"></a>
<a id="属性命令"></a>
<a id="已交付范围"></a>
<a id="验证"></a>
