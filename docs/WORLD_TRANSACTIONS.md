# Recoverable author transactions

[Retained Chinese reference](WORLD_TRANSACTIONS.zh-CN.md) · [Documentation policy](DOCUMENTATION.md)

changeset.apply saves existing sourced properties across registered documents using shared GUI/CLI/HTTP planning. It remains a restricted property batch, not workspace v4, a generic object store or mixed-command transaction.

## Preview and apply

In World and objects, preview a property and add it to the pending queue, then preview the complete batch and explicitly submit. One property per object, at most 32 objects. Queue changes invalidate review; individual Apply is disabled while queued. Draft/queue participate in close protection but are not persisted across page restart.

Requests carry world/base revision, actorRef and property commands with object/source revisions, path and string value. Preview is zero-write; apply revalidates the whole batch before publication. Invalid/stale/duplicate/oversized batches publish nothing. An unchanged batch does not replace files or write a transaction. Reversed proposals still need current revisions.

HTTP preview/apply/recovery share write authentication, JSON limits and rate limiting. Requests are limited to 1 MiB, each source to 8 MiB, combined before/after images to 32 MiB, and World source reading to 64 MiB. actorRef is a label, not a credential.

## Publication and recovery

The executor holds the cross-process registry lock, rereads inputs, and avoids acquiring a document queue while holding that lock. Private staged images precede an atomically published active intent under .viento/world-transactions/. Before a valid commit marker, recovery restores the complete old state; after it, recovery completes the new state. A head receipt and atomic retirement finish the transaction.

Before any recovery write, validate intent/version/workspace/manifest, exact images/digests, registration paths and every current file. Current bytes must match the expected before or after image. Corrupt, truncated, unsafe-link, over-limit or externally changed state is retained as a conflict; there is no force recovery. Temporary-file cleanup targets only names derivable from the validated intent.

```sh
node scripts/world.mjs --root /absolute/workspace --transaction-status
node scripts/world.mjs --root /absolute/workspace --recover
```

The editing host recovers before register/rebuild/start. GUI offers explicit recovery; browsing never recovers itself. GET /api/world/transaction reports status; the command endpoint accepts world.recover/apply. Never delete active merely to bypass a barrier or steal an active writer's lock.

## Read barriers and specialized commands

Active transactions block World/registry/document/source/derived-data reads and writes, Node exports and native author archives. Head-digest checks detect a commit/rollback occurring during a read, even if final source returns to old bytes. Already-frozen completed download packages can remain readable. The last receipt is neither durable idempotency history nor a substitute for actual reread revisions.

Specialized intent versions cover object creation, relation insertion, resource binding, scene/projection creation/update, first behavior/audio/animation/physics/camera/HUD authoring according to their strict handlers. Their version numbers are **not workspace versions** and do not turn changeset.apply into a generic mixed transaction. Keep old handlers' validation boundaries intact; consult actual command descriptors/source and the owning guide for each current intent, rather than inferring a version from the product number.

Indexes rebuild after durable saves; an index failure does not undo author publication. Existing property.set retains its single-file executor but honors the same barriers. User deletion/undo history, cross-device collaboration and Android semantic transactions are not provided by this mechanism.

## Guarantee and verification

Participating current application writers on local filesystems obey locks/barriers. Uncoordinated external/old writers retain a last-check/replace race. Linux process-kill/reentrant recovery evidence is not hardware-power-loss, network-filesystem or Windows/macOS certification. Hosts without required directory sync reject before altering author source.

See [object creation](WORLD_OBJECT_CREATE.md), [relations](WORLD_RELATIONS.md), [resource binding](WORLD_RESOURCES.md), [projections](OBJECT_PROJECTIONS.md), the transaction receipt/ChangeSet schemas and [Testing](TESTING.md). Historical intent-specific reports retain exact original scope.

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="可恢复的批量属性提交v-m3-第一条纵切"></a>
<a id="使用"></a>
<a id="发布与恢复"></a>
<a id="读取屏障与边界"></a>
<a id="验证"></a>
