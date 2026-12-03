# Bevy headless example

[Retained Chinese reference](README.zh-CN.md) · [Documentation policy](../../docs/DOCUMENTATION.md)

The same image-free Scene2D v2 plan can target Godot or the Bevy data runner. Two instances share one OC; after a fixed0.25-second movement check, the first moves40 units right and the second stays still. This sample has no image/behavior declaration and does not enable Rust author scripts or rendering.

Prepare the trusted tool using [Bevy](../../docs/BEVY_BACKEND.md), copy the workspace, and write output outside author data:

```sh
npm run project:build -- --command plan --root /absolute/example-copy --scene documents/scenes/demo.json --backend org.viento.bevy
npm run project:build -- --command build --root /absolute/example-copy --scene documents/scenes/demo.json --backend org.viento.bevy --tool "$VIENTO_BEVY_BIN" --output /absolute/new-output
npm run project:build -- --command run --build /absolute/new-output --backend org.viento.bevy --tool "$VIENTO_BEVY_BIN"
```

Compare Godot using its backend/tool and another new output directory. Definition identity is shared while instance identities are distinct. Expected final positions are [240,220] and [500,220], both idle. Author bytes/registrations/UUIDs remain intact. Adding an image requires a capability the data runner does not provide; static editor preview is separate from execution.

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="bevy-无头样例"></a>
