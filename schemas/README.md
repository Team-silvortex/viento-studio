# Schemas

[Retained Chinese reference](README.zh-CN.md) · [Documentation policy](../docs/DOCUMENTATION.md)

[Workspace layout](../docs/WORKSPACE_LAYOUT.md) · [Templates](../docs/PROJECT_TEMPLATES.md) · [Engine](../engine/README.md)

Generic schema files ship with the application; actual registrations belong to each workspace.

| Schema family | Meaning |
| --- | --- |
| workspace-v3 | Current public manifest with documents/templates/metadata and main asset store; project-owned types/parser/template rules |
| workspace-v2 | Legacy public manifest retaining design-data/data-template roots |
| asset-v1/document-v1 | Stable identity, logical source/location, fingerprints, relations and attachment registrations |
| resource-package-v1 | Selective roots/types/requirements and exact archive member digests |
| world/object/world-projection/command-descriptor/changeset | Experimental semantic view and command/proposal shapes; not persistent workspace v4 |
| transaction-receipt-v1 | Independent durable publication/recovery receipt, not a proposed ChangeSet promoted into a commit |

JSON Schema describes shape. Runtime code additionally validates filename/UUID agreement, unique identities/paths, portable names, symlink boundaries, source fidelity, exact revisions, semantic graphs and restricted transaction intent. Source business fields are not duplicated into metadata. Node workspace and native archive implementations own their respective physical validation.

CommandDescriptor publishes actual input contracts for supported property/batch/object/scene/projection/relation/resource and specialized authoring commands. Strict planners enforce full semantic content and derived dependencies beyond the JSON shape. Command, transaction intent, author format, workspace and product versions are separate: do not infer one from another.

Specialized creation/update commands publish only their documented files under bounded recovery protocols. Old supported intents retain their original strict handlers; creation/relation/resource commands do not acquire deletion or user-undo inverses. Current operations and boundaries are in [Transactions](../docs/WORLD_TRANSACTIONS.md) and the owning guides. ADRs retain original decisions rather than claiming a general mixed-command log.

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="工程格式定义"></a>
