# Selective resource packages

[Retained Chinese reference](RESOURCE_PACKAGES.zh-CN.md) · [Documentation policy](DOCUMENTATION.md)

A .viento-package.zip uses Viento's `viento-resource-package` version 1 format. Choose objects/assets, include dependencies, preview import and explicitly reuse them in another registered v2/v3 workspace. This is separate from a complete author archive or reader export.

## Contents and closure

The manifest records source identity, explicit root UUIDs, options, object/asset/type lists, external requirements and every file's size/SHA-256. Included source, templates, registrations and asset bytes remain exact; root workspace manifest, absolute bindings, caches/sessions and unrelated content are excluded.

Relations, source/template asset references and assetBindings form dependency edges; optional ownership collection follows reverse part-of children. UUID deduplication handles cycles. Names do not infer ownership and fenced code is not an asset reference. With dependency collection disabled, omitted direct dependencies become requirements containing UUID, registration digest and content fingerprint; the target must match them exactly.

## Derived declarations

Recipes are recognized by the actual top-level viento-scene-composition marker, not name/directory. After Rust validation, all actors/templates/overrides contribute declared object/image dependencies, including unused fragments and overridden template images. Null/omitted images add nothing. Dependencies merge/deduplicate existing relations without rewriting metadata. Definitions need readable registration/source, cannot self-reference or target another recipe, and images must be registered images.

Behavior manifests similarly derive their scene/source UUIDs from actual source. Scene→manifest behavior selection and manifest→scene/scripts use explicit non-ownership relations. Scene instances/definitions must be valid. Multiple bindings sharing a script include it once. A package contains author TXT, not generated GD, compile cache, runtime events or local tools.

Readers/import plans rederive declarations from verified actual bytes. Recomputing file hashes after omitting a dependency cannot bypass closure. An undeclared same-UUID object in the target cannot replace a required requirement record. Relevant target dependencies are locked/rechecked against changes. Invalid UTF-8, incomplete semantics or missing/mistyped dependencies make selective packaging unavailable; ordinary source saving and complete backup still preserve incomplete author bytes.

Draft previews/expanded recipe models are not package entries. Save a changed override before export. A separately generated/registered Scene2D is independent from its recipe and does not synchronize it.

## Import rules

Upload is staged/streamed in isolated cache and validated before any author change. Preview freezes target revision. Commit takes the registry lock and rechecks identities, exact content, types, dependency fingerprints and safe portable paths.

Identical identities/files are reused. Different content, UUID occupation, case/Unicode path aliases and file-directory conflicts reject the whole import; no implicit rename, replacement or new UUID. v2/v3 root mapping patches only path strings while preserving unknown fields, large integer literals and other JSON bytes. Compatible missing types/templates are appended; incompatible type rules or a legacy implicit-type transition require explicit project preparation.

External files go into the target's own store; unavailable bindings fail rather than silently selecting project assets/. Source-machine bindings never migrate. Unsaved editor drafts block package mutation. Durable success followed by preview/index failure is reported as saved, not rolled back in the UI.

| Limit | Value |
| --- | --- |
| Compressed upload / single file | 8 GiB |
| Total unpacked bytes | 64 GiB |
| Manifest / one source / one registration | 16 MiB |
| Selected source total | 64 MiB |
| File count | 200,000, also constrained by manifest size |

## Durable import and recovery

Validated intent and required content are synced before publishing .viento/package-import/active/. After publication, client disconnect does not cancel the durable transaction. New files use exclusive publication; reused files are rechecked and different existing bytes are preserved. Only compatible type append changes the target manifest, with exact before/after bytes and permissions.

A head receipt and atomic retirement finish publication. Recovery is idempotent and retains conflicts/logs rather than overwriting outside changes. World/document/export services and Rust backup honor the active-import barrier and head changes. This host transaction is not a general World ChangeSet or undo history.

Preview idle expiry is fifteen minutes with at most three held previews. In-use files are pinned. Failed cleanup retries; orphan preview/preparation/completed directories older than twenty-four hours can be cleaned, while active transactions never auto-delete. Same-filesystem hard links avoid duplicating large staged media; cross-filesystem publication streams copies.

## API and verification

GET /api/resource-packages lists registered items, edges, availability and revision; status=1 reports interrupted import. POST /api/export with kind resources uses ids/revision/includeDependencies/includeChildren. Binary POST /api/resource-packages uploads a package; JSON preview/import/release/recover actions manage its lifecycle. Import requires preview ID and target revision. Writes use existing token/origin checks; browsing supports listing/export only. Android has no selective-package interface.

The pure graph lives in engine/resource-package.mjs; host catalogue/archive/conflict/transaction/lifecycle modules are separate. Existing Export UI provides save/download/draft protection. See [Export](EXPORT.md), [Testing](TESTING.md), [schema](../schemas/resource-package-v1.schema.json) and the retained reference for exact commands and original evidence.

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="选择式资源包-v1"></a>
<a id="包内数据"></a>
<a id="场景配方的派生依赖"></a>
<a id="场景行为的声明依赖"></a>
<a id="导入规则"></a>
<a id="持久提交和恢复"></a>
<a id="接口与实现"></a>
<a id="验证"></a>
