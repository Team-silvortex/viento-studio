# Explicit object relations

[Retained Chinese reference](WORLD_RELATIONS.zh-CN.md) · [Documentation policy](DOCUMENTATION.md)

In World and objects select a saved registered source, choose Add relation, select kind/target/optional label, preview and save. references links related definitions; part-of makes source content belong under a target. One shared story may have several owners.

## Rules

Both objects must be registered with readable source; unknown document types can participate because only registration changes. Self-links and duplicate kind/target pairs fail. Ownership cycles fail, while reference cycles are allowed. Other kinds/extension fields remain intact; this UI appends references or part-of only.

Changes invalidate preview. Conflicts/errors retain the draft and require fresh review. Relation drafts cannot mix with the pending property queue and are not persistent across page restart. Saving rebuilds the full index so both ends' navigation updates; refresh failure is explicitly separate from durable success.

relation.add requests carry world/base revision, source object/revision, target object/revision, kind, optional slot and actorRef from one query. Preview is zero-write; apply locks/revalidates. Labels allow up to 200 UTF-16 units, including empty labels, but reject unpaired surrogates. Each before/after registration is at most 1 MiB; request/World read limits remain in force.

## Fidelity and recovery

The planner inserts one JSON relation token into the raw relations array or adds the missing field. Whitespace, order, unknown fields, number literals and newlines remain exact. Duplicate keys/invalid structure/non-single-insertion changes fail. Source/media/other registrations are untouched.

Semantic revisions may ignore registration-only formatting changes; apply replans against current formatting. Exact raw-byte hashes separately protect publication/recovery. Intent v3 restricts one existing source registration, exact before/after insertion and the remaining registrations/old-new relation graph. Commit-before recovery restores old; commit-after restores new. Unrelated temporary files, links, corrupt images and external conflicts block recovery without overwrite.

Use the shared recovery UI/CLI; recovery retains the relation draft for new preview and never automatically resends it. Earlier supported intents remain recoverable; an older binary that cannot understand an active intent must not bypass it. Completed relations can still migrate through compatible author archives.

No relation removal, arbitrary custom-kind write, unconditional undo or Android semantic write is implied. Resource binding is available through its separate command. See [Transactions](WORLD_TRANSACTIONS.md), [Resources](WORLD_RESOURCES.md), [Document ownership](OC_DOCUMENT_MODEL.md) and [Testing](TESTING.md).

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="可恢复的对象关系"></a>
<a id="使用"></a>
<a id="保真与恢复"></a>
<a id="兼容与验收边界"></a>
