# Single-file composition example

[Retained Chinese reference](README.zh-CN.md) · [Documentation policy](../../docs/DOCUMENTATION.md)

recipe.json defines reusable fragments and explicit placements with stable actor/group UUIDs and local configuration/position overrides. Expansion produces ordinary Scene2D v3.

```sh
npm run scene:compose -- --input examples/scene-composition/recipe.json
npm run scene:compose -- --input examples/scene-composition/recipe.json --emit bundle
```

These read the example and emit JSON to stdout; bundle also includes exact source hash and JSON-Pointer provenance. First execution prepares the shared core. Neither command registers a document or launches an engine.

The party fragment has leader/companion actors and two logical group levels. Two placements create four instances/four groups sharing one definition/image. The second offset is [360,80]; its leader override [100,140] yields [460,220], with independent color/speed/control. The companion ends at [560,260]; first-placement controls remain unchanged.

For build verification, copy the complete Scene2D workspace, register the generated scene with a new UUID/path through scene.create preview/apply, then plan/build/run outside author source. Do not overwrite an old sample scene to bypass registration.

A registered recipe can be previewed from saved or current draft source, with contribution origins, and explicitly generate an independent Scene2D. Local override editing applies only to the current source draft before ordinary Save. Expanded previews are not package entries; saved recipes derive complete package dependencies. Generated-scene edits do not write back to the recipe, and re-expansion does not merge later scene changes.

See [Composition](../../docs/SCENE_COMPOSITION.md) for current shared-fragment/structure/override capabilities and limits; this example is not a separate persistent format or engine backend.

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="单文件片段组合样例"></a>
