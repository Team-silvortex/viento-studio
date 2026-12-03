# Scene3D example

[Retained Chinese reference](README.zh-CN.md) · [Documentation policy](../../docs/DOCUMENTATION.md)

An independent viento-scene3d/schema1 author file contains three blocks, a perspective camera and directional light. Coordinates are right-handed/Y-up, camera forward is local −Z, distances are meters and rotations are degrees/XYZ. Instance UUIDs are explicit; this is not a Scene2D recipe or OC definition.

```sh
npm run --silent scene:3d -- --input examples/scene3d/scene.json --emit plan
npm run --silent scene:3d -- --input examples/scene3d/scene.json --output /tmp/viento-3d-example
```

Output must not exist. Supply a trusted Godot tool for optional check or bounded headless run. source.json retains exact author bytes, plan.json is derived and scene3d-project.json inventories generated files. This does not enter the 2D backend catalogue or modify author source.

In Studio, open the content as an ordinary JSON document and choose 3D preview from source mode. View navigation does not write the author camera. See [Scene3D](../../docs/SCENE3D.md).

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="3d-原始场景样例"></a>
