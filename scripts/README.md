# Scripts and local services

[Retained Chinese reference](README.zh-CN.md) · [Documentation policy](../docs/DOCUMENTATION.md)

[Get started](../docs/GETTING_STARTED.md) · [Architecture](../docs/ARCHITECTURE.md) · [Testing](../docs/TESTING.md)

Scripts adapt files/processes for desktop/browser, standardize/index source, serve local HTTP and maintain workspaces. Shared parser/layout/field semantics live in engine/. Android uses its native storage bridge instead of Node services.

## Start a service

```sh
npm ci
npm run workspace -- paths
VIENTO_WORKSPACE_ROOT=/absolute/workspace npm start -- --no-open
```

Use tested Node.js 24. Start opens an existing selected project in edit mode; browse provides read-only service. Default is loopback port 4173; use the printed URL. Options include port/no-open/no-build/no-standardize; skip switches require suitable existing derived cache. Legacy shell launchers forward to ops/site.mjs. Workspace selection is documented in [Local storage](../docs/LOCAL_DATA_STORAGE.md).

## Ownership

| Module | Responsibility |
| --- | --- |
| ops/site and lib/site-launcher | Arguments, mode, preflight, rebuild and startup |
| ops/rebuild and lib/rebuild-workflow | Standardization/index orchestration |
| standardize-docs and build-static-doc-site | Derived documents, asset and reference indexes |
| desktop-server/doc-site-server/browse-server | Host handoff and edit/read-only service |
| adapters/node-document-storage | Physical file adaptation for shared save semantics |
| lib/doc-file-store/doc-api-service | Snapshots, atomic saves, registration/rebuild coordination |
| lib/doc-server-routes/static-routes | API/static route boundary |
| lib/project-service/project-definition | Types/templates/preview/definition adoption |
| lib/workspace and workspace CLI | Registration, verification and external binding |
| lib/export-package/export-service | Streaming archive tasks and temporary ownership |
| project-build/adapters/node-project-build | Frozen capture, planning, generation and independent runs |
| backends and project-build-service | Specific engines plus cross-request task/cancel/shutdown lifecycle |

Startup verifies the document API contract before listening. Build tools are host-configured, not author-provided executable paths. POST build/export/write actions honor their token/origin boundaries; browsing/Android do not acquire desktop build rights.

## Developer feedback

Start with the [ownership map](../docs/ARCHITECTURE.md#reading-and-extension-map). For a local change, use [related tests](../docs/TESTING.md#choose-related-tests) and [optional case reports](../docs/TESTING.md#track-skipped-application-cases). The planner and report comparison read the same application source inventory. The full check keeps its own suite discovery.

The [desktop input policy](../desktop/runtime-files.mjs) keeps developer tools in the source checkout. For a new service, review its host entry, subprocesses and production dependencies with the [packaging checks](../desktop/README.md#desktop-runtime-inputs).

## Author maintenance

```sh
npm run rebuild
npm run check
npm run workspace -- check-project --root /absolute/workspace
```

Rebuild updates derived cache, never author source. Full check intentionally reads the selected workspace; application-only development uses npm run check -- --app-only. register incrementally registers files; bind-assets changes local store binding. migrate-documents/apply-definition preview by default and require --write to apply.

World queries and JSON command requests use the common portable contracts. Preview/apply and all required revisions are explicit; CLI author commands do not automatically rebuild indexes. Transaction status/recover are explicit; the editing host recovers before startup. See [World](../docs/WORLD_PROJECTION.md), [Transactions](../docs/WORLD_TRANSACTIONS.md), [Projections](../docs/OBJECT_PROJECTIONS.md) and [Build](../docs/PROJECT_BUILD.md).

Standardization preserves generic typed content and reports malformed input without guessed repair. Custom output must be separate from source and excluded from scanning. Cache entries use full logical-path hashes. The old reorder-source-metadata-fields tool is specialized scan-by-default maintenance for extensionless/MD/TXT; it is not a JSON/YAML or ordinary generic editing step.

Project build, desktop packaging and index rebuild are distinct operations. Test syntax/contracts and temporary fixtures with the normal application checks; real Chrome, Rust archive/storage, native host and Android tests prove separate scopes. See [Testing](../docs/TESTING.md).

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="脚本与本地服务"></a>
<a id="启动"></a>
<a id="职责"></a>
<a id="转换与作品维护"></a>
<a id="测试与记录"></a>
