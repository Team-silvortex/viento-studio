# Recoverable object creation

[Retained Chinese reference](WORLD_OBJECT_CREATE.zh-CN.md) · [Documentation policy](DOCUMENTATION.md)

object.create creates one registered source document through the same portable planner and Node transaction executor used by GUI, CLI and HTTP. The workspace remains v2/v3.

## Author workflow

Open World and objects → Create object, select an existing project type, enter a source path and source, preview, then save explicitly. This form starts with empty text and applies the type's parser rules; it does not automatically load a project template. Supported source formats follow file extension: Markdown/TXT/JSON/YAML or extensionless text.

The form allocates one UUID and retains it across preview/save. Changed input invalidates review. Existing document drafts/pending property batches block creation. Navigation/refresh protects the in-memory create draft. After durable success the object is selected and indexes refresh; refresh failure is reported separately.

## Contract and conflicts

Requests to the World CLI or POST /api/world/commands carry command/mode, worldId/baseRevision, actorRef, new lowercase objectId, existing documentType, sourcePath and content. Use one queried world snapshot. v2 paths are under design-data/, v3 under documents/.

Existing object/asset UUIDs cannot be reused. Portable filenames, case/NFC aliases, reserved registrations and file-directory collisions are checked. Source is limited to 262,144 UTF-16 units, path to 1,024, request to 1 MiB; World source reads remain 64 MiB. Preview writes nothing; apply locks/revalidates and publishes an independent receipt. No overwrite/force/delete inverse exists. After an unknown outcome inspect/recover the **same UUID** before deciding what to do; do not automatically allocate another identity.

## Recovery

Restricted intent v2 contains exactly a new source and metadata/documents/<UUID>.json with both before states absent. Registration records identity/type/parser/source and empty relations/asset bindings; properties stay in source.

Before commit, recovery withdraws registration then source; after commit, it ensures source then registration. Exclusive publication never overwrites outside content. All images/current destinations are validated before writes and must be absent or exact after bytes. Conflicts/links/identity mismatches retain files/logs. Empty directories may remain; third-party contents are never removed. Reentrant recovery follows the same direction.

The ordinary New document editor remains its separate existing flow. Neither this command nor its intent implies a generic multi-file editor or Android semantic creation. See [Transactions](WORLD_TRANSACTIONS.md), [World](WORLD_PROJECTION.md) and [Testing](TESTING.md).

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="可恢复的对象创建"></a>
<a id="使用"></a>
<a id="正文与登记的恢复"></a>
<a id="验证与边界"></a>
