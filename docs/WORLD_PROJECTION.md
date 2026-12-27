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

Direct node scripts/world.mjs emits JSON on stdout; errors use stderr and nonzero exit. An expected revision may reject world_revision_conflict. GET /api/world accepts only declared query parameters; default world.inspect returns objects/types/relations/resources/diagnostics/command descriptors. Projection and command support are separately declared capabilities.

## Backend saved-read ownership

Studio gives the local document host and Lese CLI one `createStudioWorldReadServices` group for World queries, first-behavior creation context and saved member-reference inspection. Equivalent concurrent captures share one immutable observation; completed observations are discarded. The helper binds a trusted root/capture policy, checks the current canonical root on invocation and again before publication, and detaches/freezes source/projection data before sharing it. No HTTP caller selects a reader, root or capture policy.

Full content hashes, inventory/registration checks, transaction fences and raw-source provenance still come from `readWorldSnapshot`. External equal-length edits with restored timestamps remain visible. Later queries capture again, including resource availability changes that may leave the semantic World revision unchanged. A failed read does not poison a later attempt. Cancellation belongs to each consumer; it does not cancel another consumer's shared I/O.

Lese menu operations overlap creation/member inspection while preserving existing diagnostic priority and the frozen World contract. Run entry/final checks, review/apply and command/build validation remain separate fresh boundaries. GUI/CLI/Lese operations, grants, author formats, runtime protocol and adapter versions are unchanged. Other domain readers are outside this first group. This establishes backend ownership and reduces repeated work; it does not establish a persistent cache, whole-project capacity or native World implementation.

The [acceptance record](test-results/world-snapshot-backend/README.md) separates deterministic capture counts, a small alternating-order profile, ordinary browser authoring, native VM/CLI, engine regression and full source checks.

## Project capability requirements

`--command project.capabilities` and the equivalent GET return the existing saved `studioProfile` requirement plan with World/project identity and revision. The result explicitly uses `scope: "registered-studio-requirements"` and `hostAvailabilityVerified: false`; registered support does not verify tools or authorize execution. Project settings and Lese consume the same directory. See [usage, bounds and control](PROJECT_CAPABILITIES.md) for absent/invalid profiles, required/optional gaps, pagination and source-preservation evidence.

## Actions and outputs

Use [object.actions](OBJECT_ACTIONS.md) with a saved object ID and an optional expected World revision. The host inspects fresh source and current tool availability. A projection alone cannot answer this query. The list carries no write, job or execution authority.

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
