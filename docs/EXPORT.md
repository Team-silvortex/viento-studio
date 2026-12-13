# Export

[Retained Chinese reference](EXPORT.zh-CN.md) · [Documentation policy](DOCUMENTATION.md)

Open Export in the desktop/local browser editor. Document, resource-package and complete-project exports use **saved content**; save drafts first. Exporting one registered original file can leave a document draft open. Android offers complete archive import/export through the library, not these document/package/single-file interfaces.

Use [Actions and outputs](OBJECT_ACTIONS.md#export-the-selected-document) in **World & objects** to export another saved document without switching the active editor.

## Choose the deliverable

| Goal | Output | Preserves |
| --- | --- | --- |
| Read a document offline | HTML ZIP with index.html | Shared parsed layout, related content, referenced/bound media and exact sources |
| Exchange editable text | Markdown ZIP with document.md | Relative media links, originals, source bytes and registrations |
| Reuse selected identities in another workspace | .viento-package.zip | Objects/assets, types/templates, UUIDs and declared dependency closure |
| Back up or move the whole author project | .viento.zip | Manifest, source, templates, all metadata/assets and compatibility marker |
| Retrieve one original media/asset file | Original extension, no ZIP | Exact encoding and bytes, no UUID/relations/dependencies |
| Deliver an existing generated backend project | .viento-build.zip | Frozen generated inventory/provenance, not the full author workspace |

A generated source project is not a standalone game or Studio installer. See [Backend projects](BACKEND_PROJECTS.md).

## Export one original file

Choose Export original on a media card or resource-package row. Selection/dependency collection is unnecessary; returning to the package list retains selected items. Images/video/audio and other registered kinds, including fonts/text, use the same path.

Desktop opens a native save dialog after preparation; browser uses Download file. Cancel/error/expiry permit retry without changing document draft/caret, registrations, original files or external bindings. Names use asset name/actual extension with unsafe characters replaced and long names truncated. Empty registered files are supported.

The limit is 8 GiB per file. Streaming SHA-256 verification rejects missing files, unsafe links, fingerprint mismatch or changes during preparation. `POST /api/export` accepts `{kind:'asset',assetId}` and resolves only registered files; arbitrary disk paths are not accepted.

## Export a World selection

The local editor accepts an optional `selection` on a document export. A host can use a verified `object.actions` receipt from the World CLI, the HTTP API or [Lese](LESELANG_CONTROL.md#object-action-read-scope). Extract only the four identity fields. Submit the request separately through the existing authorized `POST /api/export` route after review.

```js
const { worldId, revision, objectId, sourceRevision } = receipt;
const request = {
  kind: 'document',
  format: 'html',
  includeChildren: true,
  selection: { worldId, revision, objectId, sourceRevision },
};
```

The service resolves the saved path itself. If the caller also sends `path`, it must match. An incomplete or extended selection returns HTTP 400. A different World, revision, object, path or source returns HTTP 409. The check includes changes elsewhere in the World since the selection was read. Refresh and review the new selection before retrying.

The service checks the World revision at the start of preparation. It verifies the selected sources and included descendants against that capture and continues to check input files, registry, configuration and media as the ZIP is written. A path-only document export keeps the original workflow. The ZIP format and manifest are unchanged.

## Reader exports

Offline HTML provides media players/downloads and print styles without autoplay; Markdown uses relative images and links for video/audio. Original encoding may not be decodable by every reader. Ownership children are included by default and can be excluded; heading levels shift together, capped at six.

Only referenced or explicitly bound media is collected, including external assets. `sources/` retains exact source bytes; `metadata/` retains selected registrations; manifest entries include size/SHA-256 and mappings. Arbitrary custom fields, lists, tables, code and JSON/YAML use the same generic parser/layout as Studio. Source paths with literal percent sequences remain distinct from URL-encoded spaces.

Export language is frozen at task start; source names/captions and bytes are not translated. Reader exports do not restore a workspace.

## Complete author archives

1. Save any drafts. Choose **Export → Complete project archive → Start export**. In a browser, choose **Download file** when preparation finishes.
2. Keep the `.viento.zip` intact. In the desktop Library choose **Import project archive**, select the ZIP and choose a parent folder. Studio checks each file and creates a new project folder. Importing the same ZIP again preserves edits in the first copy.
3. Open the restored project. For a game, select its assembly in **World & objects** and [review the build](OBJECT_ACTIONS.md#review-the-selected-build) before generating a new engine project. Try either [verified author archive](test-results/portable-author-games/README.md).

If a write stopped before registration finished, Studio blocks the export. In the current source editor, **Go to World & objects** opens a fresh check when recovery is available. Choose **Recover unfinished commit** if offered, review the saved content and start another export. Opening the panel leaves your files alone. If a recording is missing or has changed, restore the registered file or resolve the media mismatch first.

Complete archives retain the original workspace version and root layout. All external assets become portable assets/. Invalid/unfinished composition source remains exact author data; backup does not expand, repair or replace it. File/registration integrity still applies.

Caches, session locks, export temporaries, local absolute bindings and the application itself are excluded; the compatibility marker is retained. Missing registered source/assets, bad fingerprints, unsafe filenames and source changes stop export. Snapshot checks also detect directories/manifests first created during preparation. Rebuildable cache is never a substitute for author data.

## Selective packages and backend projects

Package selection supports search/filter, batched lists, selected-only view and dependency/ownership inclusion. Import is previewed and explicitly confirmed in Edit mode; conflicts stop the complete import and interrupted durable imports require recovery. See [Resource packages](RESOURCE_PACKAGES.md).

Backend export accepts an inventoried successful 2D build ID and expected snapshot/manifest digest; it does not accept an arbitrary directory. Tool/provenance/input checks precede ZIP publication. Godot output needs compatible Godot; Bevy data output needs its trusted runtime and is not a Rust author source project. Current catalogue delivery does not include Scene3D or recipes as executable projects. See [Backend projects](BACKEND_PROJECTS.md).

## Save, cancellation and temporary storage

Desktop pins the prepared file across native selection, writes/verifies fully, then replaces the chosen destination. Canceling overwrite preserves the old destination. Retry keeps a valid prepared package; expiry returns to preparation. Late results from an earlier save request cannot complete or release a newer request.

Browser verifies file availability before download. Network failures retain retryable tasks; canceled/closed/obsolete checks cannot start a late download. Active reads retain files until closure. Cancellation waits for already-started file operations and closes handles; late open results cannot restart reading. Original error/cancel reasons survive cleanup faults.

Temporary exports live only in .viento/cache/exports/. Default idle expiry is fifteen minutes. Fully downloaded idle packages can release quota; interrupted/incomplete downloads retain retry opportunities. Byte/range completion counts actual covered response ranges, deduplicates overlap/order and avoids an extra EOF wait. Failed deletion retains a cleanup record and retries every thirty seconds; quota is released only after cleanup succeeds. Already-canceled preparation does not reclaim unrelated older packages.

Directory scans/registration/source reads and final rechecks observe cancellation. Exports stream large media/archives instead of loading them whole into memory. Durable package-import state is separate and must never be cleaned as an export cache.

## Verification

Use [Testing](TESTING.md) for native archive interoperability switches and scoped checks. [Single-file tests](../scripts/tests/asset-export.test.mjs), [browser tests](../scripts/tests/asset-export-browser.test.mjs), export/registry tests and the original reports cover byte fidelity, ownership, missing/changed paths, cancel/expiry, range downloads, cleanup and native save handoff. Historical reports remain their original execution records.

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="导出作品"></a>
<a id="单个素材导出原文件"></a>
<a id="资源包跨项目复用"></a>
<a id="文档分享"></a>
<a id="完整项目包"></a>
<a id="生成工程交付包"></a>
<a id="保存和临时空间"></a>
<a id="实现与验证"></a>
