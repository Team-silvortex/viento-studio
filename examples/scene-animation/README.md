# 2D keyframe animation example

[Retained Chinese reference](README.zh-CN.md) · [Documentation policy](../../docs/DOCUMENTATION.md)

Copy the complete synthetic workspace before editing; there are no external assets. Open documents/animations/demo.json and choose Edit scene animation. Edit channels/keys, play or scrub the schematic, review/apply the draft and save normally.

Build/run documents/scenes/demo.json with Godot to observe visual offset, rotation, scale and stepped opacity over a two-second loop. The first actor still moves with arrow keys; animation does not change its logical motion coordinates. Stable instance UUIDs identify targets. An editor schematic is not real scene rendering.

The scene explicitly selects animation through its relation; the animation's scene reference preserves package/migration closure. See [Animation](../../docs/SCENE_ANIMATION.md).

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="2d-关键帧动画示例"></a>
