# Generic projects

[Retained Chinese reference](GENERIC_PROJECTS.zh-CN.md) · [Documentation policy](DOCUMENTATION.md)

A workspace defines its own document types and source organization; it does not require fixed character, skill or game fields. New projects use workspace v3, default to Blank, and start with no documents. Game, literature, theatre, film and software-design starter packages copy their types/templates into the project for independent maintenance.

## Data ownership

| Location | Authoritative content |
| --- | --- |
| `workspace.json` | Identity, name, format, roots and document-type declarations |
| `documents/` | Author source organized into any permitted subdirectories |
| `templates/` | Project-owned document starters |
| `metadata/documents/` | Document UUID, type, source path, relations and asset bindings |
| `metadata/assets/` | Asset UUID, logical location, classification and content fingerprint |
| `assets/` | Default asset store; a local binding may select an external store |
| `.viento/` | Distinct compatibility, local, recovery, migration and derived-cache state |

See [Workspace layout](WORKSPACE_LAYOUT.md) for exact migration rules. Source owns titles, properties, background and chapters; metadata does not duplicate editable prose. Short background stays in the character document; long/shared material can use UUID-based `part-of` ownership.

## Project-owned types

`documentTypes` determines new-document menus, labels, suggested directories, parser rules and templates. Registered `documentType` selects interpretation; changing a source subdirectory does not make the parser guess a new type.

Open Project types and templates, preview, then save/apply. IDs and labels are separate and project-scoped. Template changes affect later creation; parser-rule changes affect display. Neither bulk-rewrites saved source. A missing declared template reports an error instead of inserting an unrelated built-in OC template. Default directories are suggestions, not implicit moves/renames; externally moved source must retain UUID and update its registration explicitly.

## Compatibility and parsing

Legacy v1/v2 projects retain `design-data/` and `data-template/`; opening/copying does not move data. Historical v2/v3 projects without explicit types retain the legacy defaults. Adopting a definition requires check/explicit apply and preserves source, relations and bindings; see [Templates](PROJECT_TEMPLATES.md).

The shared parser preserves fields, headings, paragraphs, lists, tables, code and typed JSON/YAML values. `structured` is for fields plus text; `prose` protects narrative/dialogue. `parserOptions` constrains interpretation and `fieldGroups` groups exact names without dropping unselected content. Editor, template preview, media draft preview and reader export share parsing/layout.

Scene declarations are ordinary registered JSON consumed by explicit build adapters. A story or a custom type named scene is not automatically an executable game. Android shares project formats but does not provide every desktop configuration/media/build editor.

Complete `.viento.zip` migration retains identities and external assets while excluding cache/local bindings. For partial reuse, use [Resource packages](RESOURCE_PACKAGES.md).

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="通用项目与起始模板"></a>
<a id="新项目的目录"></a>
<a id="项目决定文档类型"></a>
<a id="迁移与旧项目"></a>
<a id="解析与展示规则"></a>
