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

The post-0.3.3 working tree gives the local document host and Lese CLI one `createStudioWorldReadServices` group for World queries, first-behavior creation context and saved member-reference inspection. Equivalent concurrent captures share one immutable observation; completed observations are discarded. The helper binds a trusted root/capture policy, checks the current canonical root on invocation and again before publication, and detaches/freezes source/projection data before sharing it. No HTTP caller selects a reader, root or capture policy.

Full content hashes, inventory/registration checks, transaction fences and raw-source provenance still come from `readWorldSnapshot`. External equal-length edits with restored timestamps remain visible. Later queries capture again, including resource availability changes that may leave the semantic World revision unchanged. A failed read does not poison a later attempt. Cancellation belongs to each consumer; it does not cancel another consumer's shared I/O.

Lese menu operations overlap creation/member inspection while preserving existing diagnostic priority and the frozen World contract. Run entry/final checks, review/apply and command/build validation remain separate fresh boundaries. GUI/CLI/Lese operations, grants, author formats, runtime protocol and adapter versions are unchanged. Other domain readers are outside this first group. This establishes backend ownership and reduces repeated work; it does not establish a persistent cache, whole-project capacity or native World implementation.

The [acceptance record](test-results/world-snapshot-backend/README.md) separates deterministic capture counts, a small alternating-order profile, ordinary browser authoring, native VM/CLI, engine regression and full source checks.

## Change one existing property

Select a registered object, modify a property, preview and explicitly apply. Unsaved document/create drafts block this path. Conflicts retain the property draft; refresh/reselect/review rather than forcing overwrite. Structural edits belong in the source editor.

property.set uses worldId/baseRevision, objectId/objectRevision, sourceRevision, propertyPath and a **string** value from one saved-state query. This preserves large numbers. actorRef is provenance, not authentication. Preview writes nothing and returns exact before/after text plus a proposed change. Apply rechecks every condition and reports applied or unchanged. An optional inverse command requires fresh revisions and is not unconditional undo.

GUI, CLI JSON requests and POST /api/world/commands share planner/executor/auth/request limits. Missing revisions, extra fields, unknown types and unsafe changes fail. world_read_conflict/revision_conflict mean changed inputs; world_write_busy means a held writer lock. GUI refreshes indexes after durable save; CLI does not automatically rebuild them.

## Boundaries

The portable core depends on injected hashing rather than Node/DOM/HTTP/local paths. Unknown/unparsed content remains diagnosable. Single-property writes preserve untouched source bytes; batch and creation/relation/resource commands have separate recoverable transactions. ChangeSets remain proposals; persistent receipts are distinct.

Application locks coordinate participating writers, not arbitrary external edits in the last-check/replace window. See [Transactions](WORLD_TRANSACTIONS.md), [Engine](../engine/README.md), [Lese](LESELANG_CONTROL.md) and [Testing](TESTING.md).

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="世界与对象v-m1--v-m2-第一条纵切"></a>
<a id="使用"></a>
<a id="属性命令"></a>
<a id="已交付范围"></a>
<a id="验证"></a>
