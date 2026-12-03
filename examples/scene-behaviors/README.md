# Scene behavior example

[Retained Chinese reference](README.zh-CN.md) · [Documentation policy](../../docs/DOCUMENTATION.md)

Copy this workspace before using the build workbench or CLI. Two instances share one registered TXT GDScript but use independent parameters and emit checkpoint signals at initialization.

The scene explicitly selects a behavior manifest; its outgoing scene/script references preserve migration closure. Generated GD exists only in external build output. Author scripts run as local user code. This sample uses independent Node scripts, scalar exports and signals with up to four scalar arguments.

```sh
cp -a examples/scene-behaviors /tmp/my-behavior-workspace
node scripts/project-build.mjs --root /tmp/my-behavior-workspace --scene documents/scenes/demo.json
```

Choose a new destination and configure a real Godot editor as described in [Behaviors](../../docs/SCENE_BEHAVIORS.md). Expect two bindings, one source and checkpoint arguments ['east',40] and ['west',20]. Static layout preview does not execute scripts. Rebuild after changing author bindings/source; do not patch old generated output. Runtime/plan versions depend on selected facilities, not the product version.

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="场景行为样例"></a>
