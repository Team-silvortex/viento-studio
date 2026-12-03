# Scene2D example

[Retained Chinese reference](README.zh-CN.md) · [Documentation policy](../../docs/DOCUMENTATION.md)

A synthetic v3 workspace verifies author source/metadata → build plan → Godot project → independent execution. The SVG image is defined in this repository, with no external work assets.

The 800×480 demo has one image actor, arrow-key movement and idle/moving state. Its character source owns name/history; metadata records stable scene/image identity. A blank scene template has no reusable sample UUID: choose your own registered definition.

```sh
npm run project:build -- --command plan --root examples/scene2d --scene documents/scenes/demo.json
VIENTO_GODOT_BIN=/absolute/path/to/Godot npm run project:build -- \
  --command build --root examples/scene2d --scene documents/scenes/demo.json
```

Copy the entire workspace before editing. Outputs default to external host cache. Open the copy in Studio's Build and run panel with a host-configured Godot. See [Build and run](../../docs/PROJECT_BUILD.md).

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="scene2d-独立样例"></a>
