# Project and document templates

English is the maintained documentation language. The [retained Chinese reference](PROJECT_TEMPLATES.zh-CN.md) preserves the exact text before this rewrite. For everyday operations, use [Project workflow](PROJECT_WORKFLOW.md); platform and installation scope belongs to [Status](STATUS.md).

<a id="模板各自的职责"></a>
## What each template owns

| Concept | Purpose | Current support |
| --- | --- | --- |
| Document template | Initial Markdown, text, JSON, or YAML for a document type | Editable, previewable, and saved inside each project |
| [Template rule](TEMPLATE_RULES.md) | A named Lese program and an ordered list of field paths on a document type | Local preview on request in Studio 0.4.5 |
| Project starter package | A set of document types and template files copied when a project is created | Built-in selection; no third-party installation or upgrade UI |
| OC projection subtemplate | A use-specific configuration derived from a shared OC, with inherited fields and a complete saved snapshot | See [Object projections](OBJECT_PROJECTIONS.md) |
| Future type packages / project plugins | Broader object semantics and project capabilities | Not implemented by the current starter-package mechanism |

The template file supplies initial content. Authors can add fields and blocks afterward. Optional rules live on the type and leave that file unchanged during preview. The starter determines which documents a new project offers. Running a game or workflow requires its own tools. For film editing, the [Shorts preset](#film-production-presets) adds the episode document used by the [timeline](FILM_TIMELINE.md) and [local MP4 renderer](FILM_TIMELINE.md#render-an-mp4-on-linux).

<a id="内置工程模板包"></a>
## Built-in starter packages

New projects default to the blank package. Desktop and Android native hosts read the same [package catalog](../scripts/lib/project-templates.json).

| Package | Initial document types | Template formats |
| --- | --- | --- |
| `org.viento.blank` | Document | Markdown |
| `org.viento.oc-game` | Design, character, ability, item, level, quest, faction, rules | Markdown |
| `org.viento.oc-literature` | Work overview, character, outline, chapter, location, organization, setting | Markdown |
| `org.viento.oc-drama` | Play overview, character, act, scene, stage direction, prop | Markdown |
| `org.viento.oc-film` | Film overview, character, story outline, screenplay scene, storyboard, location, production plan, prop | Markdown |
| `org.viento.software-design` | Document, component, interface, workflow, verification | Markdown / YAML |

Studio 0.4.5 ships `org.viento.software-design` **1.1.0** with [a verification naming rule](TEMPLATE_RULES.md#try-the-included-rule). It reads the subject before the name even though the YAML file presents them in the opposite order. Other starters keep their original definitions. Projects created with 1.0.0 keep their local copies and provenance.

The optional [working title example](TEMPLATE_RULES.md#suggest-a-working-title) uses one program on game items, game abilities and short episodes. Each type owns the paths to its own fields.

### Film production presets

On desktop and mobile, choose Film to see **Production preset**. Keeping standard Film uses the existing eight-type package and digest. [Vertical narrative Shorts](FILM_SHORTS.md) creates `org.viento.oc-film.shorts` version 1.0.0. It adds `episode` under `documents/episodes` with the structured `episode.json` template. Both choices start with empty author and asset directories.

The catalog keeps six top-level choices. The optional `presets` list names a `baseTemplate` and contributes additional types and template files. Native creation expands and validates the package, then saves its own complete snapshot and provenance. The project has no live dependency on the parent starter. Opening an older project leaves its templates unchanged.

Character backgrounds belong to the character templates. Literature outlines and chapters, drama acts and scenes, and film outlines and screenplay scenes use `prose`, preserving colons in dialogue. Game types use generic fields and sections rather than a fixed game's statistics.

New projects initially have no source documents or registrations. Each gets its own UUID, type definitions, and template copies. Reusing a type ID or template filename across projects does not share mutable configuration or import another project's content.

<a id="包格式与实例化"></a>
## Package format and creation

Physical paths are described separately in [workspace-layout.json](../scripts/lib/workspace-layout.json); starter packages are in [project-templates.json](../scripts/lib/project-templates.json). Neither installs parser code.

| Field | Meaning |
| --- | --- |
| `format: "viento-project-template"`, `schemaVersion: 1` | Package format and schema |
| `packageId` | Namespaced ID such as `org.viento.oc-game` |
| `version` | Package's own three-part numeric version, such as `1.0.0` |
| `label`, `description` | Creation-dialog text |
| `documentTypes` | Complete type definitions |
| `templates` | Relative template path → complete source text |

Package IDs contain dot-separated segments starting with a lowercase ASCII letter, followed by lowercase letters, digits, or hyphens. Document type IDs have a different rule. Template references and file trees must be consistent and valid. The host validates the package, writes a temporary project, and publishes it to the library only after success. Missing packages, conflicting directories, or failed writes report an error instead of selecting a different package.

Creation copies all definitions and files into the project. Subsequent opening, editing, backup, and recovery depend on those local copies, even if the original package is removed.

<a id="来源摘要版本与兼容"></a>
## Provenance, versions, and compatibility

`workspace.json` records the creation source:

```json
{
  "projectTemplate": {
    "packageId": "org.viento.blank",
    "version": "1.0.0",
    "digest": "sha256:<64 hexadecimal digits>"
  }
}
```

The host calculates SHA-256 over the package's key-sorted JSON serialization and includes the `sha256:` prefix. The example digest is a format placeholder. It identifies the package used at creation, not the current project tree or its new name and UUID. Editing local types or templates does not change this provenance record.

Application version, package version, package schema, and workspace format are independent. Updating the application or built-in packages does not update existing projects. Use the explicit definition adoption procedure below.

The older `org.viento.oc-narrative` remains in `compatibilityTemplates` with its original version, types, content, and digest; it is absent from the new-project picker. Older host calls without a package ID, and historical v2/v3 projects without explicit types, retain the original six OC defaults. The current UI sends the selected package ID explicitly. Its default must exist in selectable `templates`; existing projects are not automatically converted into a game, literature, drama, or film branch.

<a id="项目类型的声明"></a>
## Declaring project document types

`workspace.json.documentTypes` is the type registry. A registered document selects rules through `documentType`; moving its source into another directory does not change its type.

```json
{
  "id": "species",
  "label": "Species",
  "directory": "species",
  "parserProfile": "structured",
  "template": "species.yaml",
  "parserOptions": { "titleField": "Name" },
  "fieldGroups": [
    { "title": "Life", "fields": ["Soul count", "Can reproduce"] }
  ]
}
```

Put that object in `documentTypes` and create `templates/species.yaml`:

```yaml
Name: New species
Soul count: 0
Can reproduce: false
Relationships: []
Notes: null
```

| Field | Constraint and behavior |
| --- | --- |
| `id` | Lowercase ASCII letter, followed by lowercase letters, digits, `_`, or `-`; at most 64 characters; not renamed in the UI after creation |
| `label` | Display name, independent of the ID |
| `directory` | Default subdirectory relative to the document root; empty means the root; does not move existing files |
| `parserProfile` | `structured` or `prose` |
| `template` | Optional path relative to the template root; Markdown, text, JSON, or YAML; new documents inherit its extension |
| `parserOptions` | Title key, allowed prose fields, multiline fields, and boundaries |
| `fieldGroups` | Display groups matching exact field names |
| `fieldRules` | Optional [ordered rule declarations](TEMPLATE_RULES.md#store-a-declaration) with a local program and typed selectors |

A project supports at most 100 types. Type IDs and default directories must be unique, and paths must remain within their root. Creation and template settings reject hidden paths, `node_modules`, reserved names, and excessive filename segments. An invalid existing definition can be opened for correction without rewriting source documents.

<a id="解析与展示规则"></a>
### Parsing and presentation

- `structured` recognizes fields and generic content blocks. `prose` preserves dialogue colons and recognizes only `allowedFieldKeys`, defaulting to `_header`.
- `titleField` uses a top-level scalar, never an object or array, as the display title.
- `multilineFieldKeys` permits colon-containing subcontent until another multiline field, a `boundaryFieldKeys` entry, or an ordinary block boundary.
- `fieldGroups` matches exact names. Arrays, objects, `0`, `false`, `null`, repeated fields, and unselected blocks remain available. Without groups, presentation follows source order.

Field names allow at most 120 UTF-16 units; each parser option list allows 200 entries. A type can have up to eight Lese rules. There are at most 50 display groups, and a field cannot occur in multiple groups. See the [type schema](../schemas/project-type-v1.schema.json). Explicit project definitions take precedence over legacy parsing configuration in registrations. `legacy-hero` is a compatibility entry only when no explicit project definition applies.

<a id="模板保存与冲突"></a>
### Saving templates and resolving conflicts

The UI accepts template content up to 1 MB and saves it as `templates/types/<type-id>/<content-fingerprint>.<extension>`. It writes the complete new template before atomically switching the manifest. After success, cleanup removes only the replaced, unreferenced automatic template whose content has not been externally changed. Handwritten and imported templates remain.

The configuration revision covers the manifest and template bytes. An external or second-window edit makes an old save fail with a conflict; reopen settings before editing again. HTTP writes use the document service's session and authentication. Full project migration includes templates. A missing referenced template produces a visible warning and an empty draft, never content from a different built-in package.

[Testing a rule](TEMPLATE_RULES.md#make-a-rule) exercises a single unsaved program on the current template values. The parse preview, definition check and project save validate field names and kinds without executing a program. A full backup preserves rules. A resource package carries the template content and parser configuration only.

<a id="统一调用路径"></a>
## Shared parsing path

```text
Project manifest + stable registration
  → resolveDocumentDefinition: type, profile, fields, groups
  → parseSourceContent: title, typed values, ordered blocks
  → buildDocumentLayout
      ├─ Editor and media draft preview
      ├─ Template preview
      └─ HTML / Markdown export
```

Normalization and indexing are derived steps. They do not overwrite saved source with templates. The parser accepts supported fields and blocks beyond those present in the initial template.

<a id="校验与已有项目采用定义"></a>
## Validate or adopt a definition

```sh
npm run workspace -- check-project --root /absolute/path/to/project
npm run workspace -- apply-definition --root /absolute/path/to/project --definition /absolute/path/to/definition.json
npm run workspace -- apply-definition --root /absolute/path/to/project --definition /absolute/path/to/definition.json --write
```

`check-project` checks sources, resource fingerprints, types, and templates. `apply-definition` defaults to validation; `--write` applies the manifest and records changes in `.viento/migrations/`. It does not move files or change source text, UUIDs, relationships, or resource bindings. Missing existing types, incomplete templates, or invalid paths prevent application. Reapplying an identical definition creates no additional migration record.

Omitting `template` generates initial Markdown; an explicit template must exist, parse, and remain within 1 MB. See the [official example definitions](examples/README.md). Both generic v3 and compatible v2 directories are supported. Adopting a definition neither relocates assets nor automatically synchronizes a source package. See [Workspace layout](WORKSPACE_LAYOUT.md).

<a id="模板声明工具需求"></a>
## Declaring tool requirements

Packages and project manifests may include `studioProfile`: schema 1 required/optional capabilities and API versions. This is an additive requirement declaration, not executable code or an execution grant. Native creation copies it; backup and restore preserve it. Undeclared legacy templates and their provenance digests remain unchanged.

Missing 3D or Rust behavior support produces local diagnostics rather than changing prose scene types. See [Studio modules](STUDIO_MODULES.md#工程和模板的增量需求). Historical release and validation records remain at their original execution versions in the retained Chinese reference.

## Legacy inbound links

These compatibility anchors retain existing links; the maintained operations are described above.

<a id="工程与文档模板"></a>

## Additional historical references

These retained references describe their original execution conditions; they do not extend current support.

- [Reference 1](FILM_WORKFLOW.md)
- [Reference 2](RELEASE_0.0.6.md)
