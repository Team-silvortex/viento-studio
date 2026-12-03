# 2D runtime main camera

English is the maintained documentation language. The [retained Chinese reference](SCENE_CAMERA2D.zh-CN.md) preserves the exact previous guide. This is a saved runtime camera for Godot assemblies, distinct from temporary [world-workplane views](PROJECT_BUILD.md#world-workplane-and-runtime-viewport). It changes framing, not actor coordinates, physics, or animation transforms. The main editor's viewport outline remains a design reference; camera settings have their own logical composer, and actual output uses a built engine window.

<a id="设置与保存"></a>
## Configure and save

1. Save/select a Scene2D v2/v3 with stable instance UUIDs in **Build & Run → Runtime main camera**.
2. For first creation, choose an existing type and `.json` path under the document root. Defaults are fixed scene-viewport center and zoom 1.
3. Choose fixed world center X/Y, or follow an explicitly selected full instance UUID with world-unit offset. Repeated instances of one OC remain distinct.
4. **Review camera settings**, inspect complete JSON, then explicitly save. Cancel/Return discard the form. First save atomically creates source/registration/scene reference; later saves update camera source only.
5. Select an assembly containing this scene, check/rebuild, and preview. A standalone scene containing a camera is rejected; old frozen output is not rewritten.

Center/offset coordinates allow −100000…100000. Uniform zoom is 0.125…8; larger zoom sees less world (800×480 at zoom 2 sees 400×240). Follow uses the final logical instance node, not animation visuals or another actor sharing its definition.

**Enable world bounds** uses an explicit saved v2 declaration; its initial values come from the scene design viewport, not actor extents. Disabling and saving removes bounds and explicitly returns camera schema to v1. No other author document/frozen build changes.

Save guards both camera and scene source revisions and rechecks registrations/dependencies. External edits, deleted targets, scene switches, or stale responses invalidate review. Unknown outcomes require rereading/verification rather than automatic retry; reopen if still uncertain.

<a id="相机设置内的逻辑构图"></a>
## Logical camera composer

The orange frame uses the current form and resolved logical actor rectangles. Desired center is fixed center or saved followed position plus offset. Frame size is selected viewport divided by runtime zoom; bounds determine actual center as below. No image/media bytes, material, animation offset, physics motion, live state, or engine is read.

The viewport reference defaults to this scene's design dimensions. Other choices are valid saved assemblies containing the scene, using their entry viewport, matching Godot's project-window convention. This does not establish full assembly build validity. Choices show assembly/entry paths and revisions. Changing reference is local, with no request, author mutation, or entry change. The gray frame always represents this scene's design viewport and does not clip outside actors.

| Focused composer action | Result |
| --- | --- |
| Drag orange frame / arrows | Candidate fixed center or follow offset; Shift+arrows moves 10 world units |
| Blank / Alt / middle drag | Pan the temporary view |
| Wheel / + / − | View zoom, not runtime camera zoom |
| Home / Fit camera frame | Fit actual frame |
| 0 / Frame all | Include actual frame/all actors; with bounds, also bounds/desired center |
| Esc / Cancel framing drag | Cancel current gesture, not already accepted form changes |

Dragging renders a temporary candidate; only successful completion submits it to the parent form. The parent checks session/source/ownership and invalidates old review. Save still needs explicit full review. Capture loss, source switch, closure, or cancellation ends unfinished gestures. Composer has no save ticket or scene/main-canvas authority.

One camera read uses one World snapshot. Shared semantics resolve inherited sizes/positions/colors rather than inventing missing rectangles. Context allows 128 instances, 32 assembly references plus current design reference, and 64 local diagnostics, with visible truncation. Bad optional geometry/references are omitted or hide the composer; numeric authoring stays available under the same save validation. **Reload project** refreshes this context.

<a id="世界边界与期望中心"></a>
## World bounds and desired center

`limits:{left,top,right,bottom}` uses finite −100000…100000 coordinates, decimals/negative values allowed, with left<right/top<bottom. Desired center is computed first, then clamped by viewport/zoom/2. If a visible axis is wider than the world span, center that axis on its midpoint. Bounds do not clip pixels, constrain actors, or modify physics.

The composer shows cyan bounds, orange actual center/frame, a pink desired center, and their connecting line. Gestures keep editing desired center/offset, not the clamped result, while preserving zoom/bounds/target. Desired center can move beyond an edge; Frame all keeps it discoverable. Runtime uses the real current Viewport and reclamps on resize, independent of the selected design reference. See [Bounds validation](test-results/scene-camera2d-limits/README.md).

<a id="作者格式与关系"></a>
## Author format and relationships

Camera source allows 16 KiB UTF-8; its Scene2D source allows 128 KiB during save/build/package semantics. Recovery may freeze scene evidence up to 8 MiB, which does not expand runtime support.

```json
{
  "format": "viento-scene-camera2d",
  "schemaVersion": 1,
  "sceneObjectId": "11111111-1111-4111-8111-111111111111",
  "camera": { "mode": "fixed", "center": [400,240], "zoom": 1 }
}
```

Follow camera fields are `mode:"follow"`, `targetInstanceId`, `offset:[0,-40]`, and `zoom`. v1 forbids `limits`; v2 requires complete `camera.limits`. Modes cannot mix `center`/`offset`; unknown fields, duplicate keys, invalid UUIDs, and nonfinite numbers fail.

Forms replace `/camera`, and only bounds enable/disable also replaces `/schemaVersion`. Other source/BOM/line endings/order/numeric spelling remain; semantic no-op preserves all bytes. Ordinary source editing and build/package validation remain available.

Scene registration selects one `references` edge with `slot:"camera2d"`; creation writes a camera `references` back-edge with `slot:"scene"`. Pure dependency checks require exactly one matching back-reference but do not force its slot. `camera2d.create` uses a recoverable three-file transaction/intention v13. No automatic project/old-log migration, actor creation, or Scene2D upgrade occurs.

<a id="构建迁移和接替边界"></a>
## Build, migration, and native replacement

Optional frozen `camera2d` records declaration/registration provenance in existing child-plan schema 1. v1 needs `scene.camera2d`; v2 additionally needs `scene.camera2d.limits2d` in member, union, adapter, and generator admission. Removing a marker cannot silently drop bounds. No camera means no camera fields/capabilities. Business protocol/Scene2D/create-log versions stay independent.

Camera inner layers are 0.43 for v1 / 0.44 when v2 exists, not necessarily the outer project-generator version. Mixed assemblies add the independent bounds script/full sidecar only to bounded scenes and pair it with historical v1 base projection. Runtime computes world desired center then clamps with native offset zero, avoiding double offset. Exit releases camera and reentry binds the new visit's logical instance.

Old actors/physics/animation and unbounded camera output/source maps remain unchanged. Source/admission/adapter fingerprints still change when implementation changes. Strict inventories validate scripts, base/full paired declarations, and sidecars; missing/unknown/unpaired files reject run preparation.

[Resource packages](RESOURCE_PACKAGES.md) migrate source/UUIDs and full closure, independently validating reverse references/follow targets even when checksums match. External target scenes are checked against actual current bytes. [Generated delivery](BACKEND_PROJECTS.md#交付生成工程) still needs Godot.

There are no multiple active cameras, smoothing/dead zones/shake, rotation, camera timeline, or Bevy camera support. [HUD](SCENE_HUD2D.md) is separate screen space. Native ns-nova replacement should retain semantics/identity/acceptance, not JS/Tauri or current node layout. See [Camera evidence](test-results/scene-camera2d/README.md) and [composer evidence](test-results/scene-camera2d-composer/README.md) for actual environments.

## Legacy inbound links

These compatibility anchors retain existing links; the maintained operations are described above.

<a id="二维运行主相机"></a>

## Additional historical references

These retained references describe their original execution conditions; they do not extend current support.

- [Reference 1](BACKEND_MIDDLEWARE.md)
- [Reference 2](PROJECT_BUILD.md#世界工作平面与运行视口)
