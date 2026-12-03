# Official content example: Epic of Viento Line

[Retained Chinese reference](README.zh-CN.md) · [Documentation policy](../DOCUMENTATION.md)

Epic of Viento Line is an independent author work demonstrating character design, owned background, independent chapters, rules and assets using the same generic parser/layout as other projects.

The [project definition](epic-of-viento-line.project.json) contains ten types, template locations, declarative legacy-long-text rules and the official-example marker. It contains no source, media, cache or local absolute paths; it is not a complete migration archive and the application does not bundle the work.

An existing copy retains its v2 design-data/data-template roots. Blank projects use v3 and do not inherit the work's game-specific types. The historical definition-adoption check counted 885 documents and 1,155 assets; 127 backgrounds belonged to 128 heroes (one shared), while 364 independent stories stayed independent. Adoption changed only the public definition, preserving source/templates/UUIDs/ownership.

To migrate the actual work, export a new complete .viento.zip from its own workspace. Earlier backups do not update with the application. The current source tree/installer neither includes nor automatically uploads/downloads the work; early public Git history still retains its content.

```sh
npm run workspace -- apply-definition --root /absolute/epic-of-viento-line --definition docs/examples/epic-of-viento-line.project.json --write
npm run workspace -- check-project --root /absolute/epic-of-viento-line
```

Preview definition adoption before explicit write. Maintain work-specific fields in its definition/templates, not engine defaults. See [Workflow](../PROJECT_WORKFLOW.md).

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="官方示范epic-of-viento-line"></a>
