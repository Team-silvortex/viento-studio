# Bind registered resources

[Retained Chinese reference](WORLD_RESOURCES.zh-CN.md) · [Documentation policy](DOCUMENTATION.md)

resource.bind explicitly associates a registered asset with an object/purpose. In World and objects, choose Bind resource, select an existing asset, enter the role, preview and save. GUI/CLI/HTTP use one planner and revision contract.

## Semantics

assetBindings uses asset UUID and role (command resourceId/slot). Image/video/audio/font/text/other are supported without genre-specific fields. A role is 1–200 UTF-16 units, nonblank, default attachment; exact strings distinguish uses. One object can bind several assets for one role or reuse an asset for distinct roles; duplicate object/asset/role fails. Existing bindings/origin/unknown fields stay exact.

This does not insert a source marker, import/copy content, update fingerprints or rebind the external store. Objects must have readable registered source, while an asset may be temporarily offline. Presence is not fingerprint verification and resource revision describes registration, not locked build bytes. The command does not read large media files.

## Revision and save

Requests carry world/base revision, object/revision, resource/revision, slot and actorRef from one World query. Preview is zero-write; apply locks/replans and rechecks. actorRef is provenance, not authentication. Requests and each before/after registration are limited to 1 MiB.

Selection/role changes invalidate review; conflicts/recovery retain the in-memory draft and never auto-retry. A pending property queue blocks mixing commands. Save cannot reenter, and post-save index failure is reported as a refresh failure rather than a lost binding.

## Fidelity and recovery

Only one token is inserted into the existing document registration. Existing source, bindings, unknown fields, number literals, newlines and permissions are preserved; duplicate keys/invalid structure fail. Latest formatting may be retained while exact hashes protect publication.

Restricted intent v4 is not workspace v4. Validate the one legal append, images, identity/path, referenced resource and all other registrations before recovery. Before commit restore old, after commit restore new; external asset-registration changes, unrelated files or corrupt images retain the conflict/log. Older binaries must not delete active intent to proceed. Completed bindings remain portable through existing workspace formats.

Unbind/replace, user undo, resource-content lock, generic mixed ChangeSet and Android semantic writes are not implemented here. Build capture independently freezes actual media bytes. See [Transactions](WORLD_TRANSACTIONS.md), [Media](MEDIA_RESOURCES.md), [ADR 0007](adr/0007-recoverable-resource-binding.md) and [Testing](TESTING.md).

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="可恢复的资源绑定"></a>
<a id="绑定语义"></a>
<a id="命令入口"></a>
<a id="保真与恢复"></a>
<a id="后续范围"></a>
