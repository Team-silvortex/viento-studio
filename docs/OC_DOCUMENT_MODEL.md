# Document model

[Retained Chinese reference](OC_DOCUMENT_MODEL.zh-CN.md) · [Documentation policy](DOCUMENTATION.md)

Source structure determines content layout. Document types classify content without fixing fields such as strength, skill or price, or assigning hard-coded card positions.

```mermaid
flowchart LR
    S[Markdown / TXT / JSON / YAML] --> P[Project-configured parser]
    P --> L[Ordered sections and content blocks]
    M[UUID / type / ownership / assets] --> I[Index]
    L --> I
    I --> E[Reader and editors]
```

## Source and layout

`engine/parser.mjs` recognizes headings, fields, prose, lists, tables, code and typed JSON/YAML; the old standardization parser forwards to it. `engine/layout.mjs` produces ordered `viento-layout-v1` sections. Arbitrary names, nested objects/arrays, zero, false and null survive. The frontend consumes shared layout, while editing reads current source. Templates are starting text, not an exhaustive field schema. Unchanged source ranges/line endings remain exact; derived display cache never overwrites author content.

## Identity and ownership

`metadata/documents/<UUID>.json` retains id, sourcePath and assetBindings, with documentType, parserProfile and relations. Types are open project-defined strings. Profiles include structured, prose and the legacy-hero import compatibility profile.

A relation `{kind:'part-of',targetId:'<registered-document-UUID>',slot:'Background'}` expresses ownership within one workspace. A document may belong to several parents; shared background has one source. Duplicate/cyclic/unknown ownership is rejected. If a registered parent's source temporarily disappears, its child remains visible. Character→background→episode nesting and parent-aware search retain each source's normal read/write/revision/draft protection.

Short personal background belongs directly to a character document. Long/shared material may remain a separate source with explicit ownership. Project-level stories need no character owner. Use World and objects → Add relation, preview and save. Current `relation.add` appends; it is not a bulk historical ownership editor.

## Explicit historical migration

```sh
npm run workspace -- migrate-documents
npm run workspace -- migrate-documents --shared-owners /absolute/owners.json --write
npm run rebuild
```

Default migration is a plan only. Write holds the registry lock, records before/after descriptions under `.viento/migrations/`, atomically replaces registrations and preserves document IDs, source paths/bytes and asset bindings. Repeated execution is idempotent; logs never overwrite earlier recovery records. Linked workspace directories or lock files are not valid write destinations.

Explicit shared-owner maps can update only listed documents' part-of targets while retaining other relations and existing target names/notes. Preview first; invalid/cyclic maps fail. Automatic old-background matching requires a unique same-filename character in the same attribute directory. Ambiguous, missing or standalone stories stay visible and unresolved. Names are project data, never hard-coded identities. The old merge-backstory option is accepted for compatibility but does not determine ownership or duplicate editable background in cache.

Complete archives retain metadata; standardized layout/indexes are rebuildable. See [Relations](WORLD_RELATIONS.md), [Workspace layout](WORKSPACE_LAYOUT.md) and [Testing](TESTING.md).

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="通用-oc-文档模型"></a>
<a id="原文与布局"></a>
<a id="可迁移的文档身份和归属"></a>
<a id="旧元数据整理"></a>
<a id="验证"></a>
