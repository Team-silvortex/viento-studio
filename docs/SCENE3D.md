# 3D scene editing and preview

English is the maintained documentation language. The [retained Chinese reference](SCENE3D.zh-CN.md) preserves the exact preceding guide. Earlier release introductions/test counts retain their original scope in that reference and linked evidence, rather than being presented as current installer validation. See [Status](STATUS.md).

The experimental `viento-scene3d` schema 1 describes box instances, a camera, directional light, optional fog, and a particle field. Rust validates semantics; a separate WebGL2 view previews it; an independent exporter produces inspectable Godot source and bounded probes. Nine independent author forms apply reviewed source drafts, then ordinary Save persists them. 3D is not automatically part of the Scene2D assembly/build workbench.

<a id="在编辑器中预览"></a>
## Preview in the editor

Create/save ordinary JSON, optionally copying [the three-box example](../examples/scene3d/scene.json). In source mode choose **3D preview**. It reads saved or unsaved current source; **Refresh current draft** recaptures it. Select objects to inspect UUID/position/rotation/size/source. View operations are temporary; **Reset view** restores the authored camera.

Invalid input retains the last valid model with diagnostics. Document/session changes invalidate late replies; closing releases GPU resources. Missing core3D or WebGL2 gives an explicit unavailable state while ordinary text/2D remain usable. Preview grants no source-save or engine-execution authority.

<a id="只读浏览导航010"></a>
## Search, inspect, and locate source

Search names/UUIDs by case-insensitive literal substring, trimming query whitespace only. Clear restores source order. Filtering preserves hidden selection/declaration with an explanation. **Focus selected** fits its rotated eight-corner bounding sphere, retaining direction and projection; perspective uses actual aspect and1.2 margin. Temporary clipping/focus-distance bounds let far or tiny objects be inspected without jumping to ordinary zoom limits on the next wheel event. Floating-origin drawing improves precision without changing displayed author coordinates.

**Locate object source** reparses complete current source by stable UUID and selects its exact UTF-16 declaration. BOM, CRLF, and non-BMP text stay unchanged; textarea LF-normalized offsets are converted only when the whole displayed source matches normalized input. Same path/token/content/session/selection/query ownership is rechecked after async boundaries. A stale visible model cannot navigate changed source until refresh. Missing locate support leaves search/available GPU focus independent; missing GPU still permits declaration inspection.

<a id="画布选择010"></a>
## Canvas picking

Click a visible box to select; blank click preserves selection; double-click focuses. List and canvas share stable IDs without clearing filters or editing/navigating source. A primary left-pointer move beyond4 CSS px starts orbit; threshold jitter does not move the camera, and returning after crossing is not a click.

Cancel/capture loss/additional pointers/wheel/resize/refresh/reset/focus/context loss/close invalidate gestures. Scroll uses the canvas's new CSS location; a scroll during gestures or between click/double-click revokes them. Normal pointer release permits native double-click. Waiting refresh/navigation disables picking; invalid new source may still show/select the last valid model without author-location authority.

Picking uses the last successfully uploaded Float32 camera/object matrices, floating origin, buffer ratio, current projection, and clipping. A near plane inside a box checks a real exit surface, not invented cut geometry. Nearest visible surface wins; exact depth ties use existing `LEQUAL` draw order, later declaration first. This is geometric picking, not antialias/depth-quantization/per-pixel-ID equivalence. GPU returns UUID/focus intent only; the host checks canvas/adapter/document/model ownership. See [Picking evidence](test-results/scene3d-picking/results.json).

<a id="选中对象的视觉反馈010"></a>
## Selection feedback

Light/dark edge hints mark the selected box on its actual occluded surface, without hidden-through-object edges, triangle diagonals, or invented clipping edges. Hidden/offscreen selections remain inspectable/focusable in the list. Filter/reset/refresh maintain stable identity or normal fallback after deletion. Invalid new source keeps the old valid view/selection. The effect changes fragment colors only, not author colors or save baseline. Approximate derivative-based edge width is not fixed-pixel or picking equivalence. See [Feedback evidence](test-results/scene3d-selection-feedback/results.json).

<a id="全场景取景010"></a>
## Frame the whole scene

**Frame all objects** fits every rotated box corner, regardless of search/selection, preserving direction/projection and giving temporary clipping/zoom bounds. Sparse scenes become discoverable; tiny objects in a huge scene may still be subpixel. Reset/successful refresh restores authored camera. Invalid new source frames the last valid model, preserving diagnostics. Unavailable/busy/closed/stale views cannot execute it. No author values/selection/permissions change. See [Framing evidence](test-results/scene3d-scene-framing/results.json).

<a id="标准观察方向010-之后的工作树"></a>
## Standard view directions

Select Front/Back/Left/Right/Top/Bottom, then explicitly **View from direction**. Selection alone does not move the view; the operation fits all current valid objects in the current projection. Pending direction is not a live orbit indicator.

| View | Camera side | Screen up |
| --- | --- | --- |
| Front / Back | +Z / −Z | +Y |
| Left / Right | −X / +X | +Y |
| Top / Bottom | +Y / −Y | −Z / +Z |

Top/bottom use exact Y alignment with temporary up vectors, not tilted pole avoidance. Subsequent orbit uses local screen axes across poles; pan/wheel/focus retain direction/up. Reset/successful refresh restores author camera and world-Y orbit. Optional missing renderer methods disable only these controls. See [Standard-view evidence](test-results/scene3d-standard-views/results.json), scoped to explicit ANGLE/SwiftShader rather than device/GPU claims.

<a id="临时镜头平移010-之后的工作树"></a>
## Temporary camera panning

Choose Pan view to left/single-touch drag; Shift-left/middle drag pans one gesture without changing the selector. Orbit mode retains click/double-click; pan mode never picks/focuses by click. Mode is fixed on press. Camera and target move together in screen axes, retaining direction/distance/FOV/clipping. Perspective motion differs by depth; orthographic motion does not.

Reset/refresh retains drag-mode choice, while closing/reopening defaults to orbit. Mode/direction/focus/reset/refresh/resize/scroll/third touch/mixed pointer/extra button/capture/context loss stops old gestures. Scale uses actual distance/FOV/CSS dimensions/drawing-buffer ratio separately. Nonfinite, overflow, unresolvable displacement, or precision-loss candidates fail atomically; Float32 preflight protects upload. Drawing failure preserves camera and invalidates incomplete hit receipts. No object transform/group/undo/runtime authority is added. See [Pan evidence](test-results/scene3d-pan/report.json).

<a id="正交观察010-之后的工作树"></a>
## Perspective and orthographic views

Choose View projection to compare depth-independent orthographic sizes or restore perspective. Switching preserves camera/target/up/distance/clipping/selection/search/mode/focus bounds. Orthographic extent derives from distance/FOV so target-plane center/scale stay; objects at other depths can change apparent size. It does not guarantee all objects fit: use Frame all.

Standard directions/focus use the selected projection; wheel changes temporary distance/extent. Reset/successful refresh keeps projection/mode, while reopen defaults to perspective/orbit. Switch cancels gestures. Clipping/occlusion remain. Matrix/Float32 preflight failure preserves projection; drawing failure reverts mode and invalidates incomplete picking. No author camera/plan/export changes. See [Orthographic evidence](test-results/scene3d-orthographic/report.json).

<a id="双指导航010-之后的工作树"></a>
## Two-finger navigation

On a valid canvas, two fingers pan and pinch together around their midpoint at target depth, in either projection. Adding a second finger cancels the old single-pointer candidate. Separation must be≥4 CSS px and one finger must move>4 CSS px from gesture start. Per-frame movement coalesces the newest two positions; zoom-limit reversal responds immediately. Existing focus limits and relative bounds for unusual authored views prevent jumps.

Lifting either finger ends both; remaining contacts cannot pick/drag/focus until all lift and a new primary starts. Normal lift commits final pending valid movement; cancellation/scroll/view change drops it. Third/mixed pointers/capture loss/resize/model/reset/projection/focus/wheel end the gesture and revoke old callbacks. No two-finger rotation, inertia, or author transform. Combined pan/zoom is one validated view candidate/draw; failure leaves camera intact and clears invalid picking/orientation receipts. Optional old renderers keep mouse/single-touch without the new hint. See [Touch evidence](test-results/scene3d-touch/report.json).

<a id="坐标方向提示010-之后的工作树"></a>
## Orientation hint

A roughly 96×96 px corner overlay shows world +X/+Y/+Z with labels/colors; hollow endpoints face away, solid face toward or lie in the screen plane, projected-center axes retain readable labels. Depth sorting and separated labels handle overlap. Accessible labels explain orientation without continuous live announcements.

It follows successful frame receipts, not polling/source reparse/save; hide on no valid frame/context/failure/stale receipt/close. Invalid new source retains the prior valid orientation. Old renderers without receipts omit it. It is pointer-transparent and not clickable view switching, a transform gizmo, ruler, or grid. No author/asset/runtime permissions change. See [Orientation evidence](test-results/scene3d-orientation/report.json).

## Shared authoring contract

All nine forms use current valid saved or unsaved source in source-edit mode. They read their own path/token/content/save-baseline/digest, validate the complete candidate, show full before/after source and actual changed paths, and explicitly apply only the in-memory draft. Ordinary Save still owns disk/conflict handling. Source/session/form/target changes revoke approval and late applications. Cancel writes nothing. No-op yields no applicable proposal except identity-creating copies. Each optional Rust capability disables only its own form when missing. Refresh preview separately after applying.

Rust validates original/final JSON and uses CST/token patches: unchanged BOM/CRLF/order/escaped keys/numeric/string spelling remain. Both sources≤128 KiB UTF-8 and object count1–128; failure is atomic. Private proposals and injected ports cannot be exchanged across editors. Forms do not receive renderer/World/filesystem/engine permissions or share unified undo.

<a id="编辑单个对象的变换010"></a>
## Transform one object

**Edit 3D transform** selects stable instance, explicitly enables position/rotationDegrees/size XYZ, then checks. Only selected fields enter the proposal; same numbers retain spelling. Net paths sort position→rotation→size, XYZ, e.g. `/objects/1/position/0`. Full-model/source checks reject invalid originals, ranges, unknown fields, or excess final text. This is not multi-object or structural editing. See [Transform core evidence](test-results/scene3d-transform-authoring/core-results.json).

<a id="管理方块对象010"></a>
## Add, duplicate, or remove a box

**Manage 3D objects** has independent operations:

- Add: explicit name/color/new stable UUID, position/rotation zero, size1, append.
- Duplicate: select source and explicit name/new UUID, preserve geometry/color, append at the same position.
- Remove: stable UUID target, retaining at least one object.

New IDs persist through rechecks within an operation. Source copies preserve CST except new UUID and semantically changed name; unchanged decoded names retain escapes. Only needed separators are reconstructed for removal. Unknown IDs/collisions/budgets fail without partial edits. See [Object core evidence](test-results/scene3d-object-authoring/core-results.json).

<a id="编辑对象名称和颜色010"></a>
## Edit object name and color

**Edit 3D properties** explicitly selects name and/or six-digit color on one UUID. Names follow1–256 Unicode-code-point rules without new trimming. Same decoded strings preserve escapes; no property delete/restore is provided. Paths sort name then color. Geometry/other objects/environment stay byte-identical. See [Property evidence](test-results/scene3d-property-authoring/core-results.json).

<a id="整体移动多个对象010"></a>
## Translate multiple objects

Select up to128 existing boxes and common XYZ offset≤±200000 m. Search filters the list but retains hidden selection; preview selection is not inferred as author selection. Rust computes in declaration order, requiring final coordinates±100000 m; one invalid target rejects all. Only changed position tokens update. Zero/rounded-no-op has no proposal; decimal inverse offsets need not restore original spelling. No batch rotation/scale/spatial hierarchy. See [Translation evidence](test-results/scene3d-translation-authoring/results.json).

<a id="对齐多个对象的位置010"></a>
## Align author positions

Select≥2 objects, explicitly select one of them as reference, then X/Y/Z. Checking copies that reference's original coordinate on one axis; this is author position, not shape edges or screen projection. No default/replacement reference is guessed. Hidden selected/reference objects still participate. Reference spelling/already-aligned values stay unchanged, avoiding subtract-add loss for tiny values. Selection/reference/axis/query/source changes revoke review. See [Alignment evidence](test-results/scene3d-alignment-authoring/results.json).

<a id="等距分布多个对象的位置010"></a>
## Distribute positions evenly

Select3–128 boxes/one axis. Sort original coordinates ascending, ties by declaration order, independent of click order. Endpoints and their spelling stay. Interior coordinates use binary64 `start + (end - start) * (i / (n - 1))`, changing one axis only. Nonzero spans whose results cannot strictly increase fail rather than merging. Same-coordinate/no-net-change yields no proposal. Review distribution order separately from source-ordered before/after declarations; whole final budget is checked after all patches. See the retained [core contract](../engine/README.md#3d-单轴等距分布未发布增量).

<a id="批量复制对象010"></a>
## Duplicate a selection

Select sources/common XYZ world offset, initially none/zero. Zero offset creates independent overlapping copies. Each source receives one new UUID per form session, reused on recheck/offset/query/deselect-reselect; reopening allocates a new mapping. Review source→copy identities/full declarations/new paths/full candidate. Names are inherited without suffixes.

Capacity is `min(original count,128-original count)`, one copy per source;64+64 is the largest one-operation batch. Hidden selection remains; overflow never truncates. Offset≤±200000 m, final positions±100000 m; ID conflicts/invalid models/count/source budget reject all. Rust inserts all copies once and validates the final model, not intermediate repeated single-copy states. Original bytes/order stay; source CST changes only new UUID/changed position tokens. Appending follows original declaration order. See [Core contract](../engine/README.md#3d-批量复制未发布增量).

<a id="批量移除对象010"></a>
## Remove a selection

Choose boxes explicitly and review removed/surviving complete declarations, original-index paths, and full candidate. Selection order is irrelevant. At least one remains, so128 may remove127; selecting all fails rather than choosing a survivor automatically. Rust removes declarations/required commas/nearby layout once, preserving survivors and bytes outside removed regions. Inter-item removed whitespace is not preserved. Invalid source cannot be repaired by this operation. Removing geometry does not delete resources. See [Removal evidence](test-results/scene3d-removal-authoring/results.json).

<a id="编辑作者环境010"></a>
## Edit the authored environment

**Edit 3D environment** explicitly selects background, camera position/target/FOV/clipping, and light direction/color/energy, plus optional fog/particles below. Vectors submit all XYZ; clipping submits near/far together. One atomic final-model patch permits combinations whose intermediate states would be invalid. Paths have fixed background→camera→light order, not original key order. Same numbers/decoded colors retain spelling.

The authored camera is distinct from preview orbit/pan/zoom. Applying updates source only; reopen/refresh preview to see it. See [Environment core evidence](test-results/scene3d-environment-authoring/core-results.json). Historic swapped-key receipt failures and their fixes remain in the original evidence.

<a id="可组合的距离雾010-之后的工作树"></a>
## Composable distance fog

Enable Distance fog in environment settings, set six-digit color and density0…1, review/apply/save:

```json
"fog": { "color": "#aabbcc", "density": 0.05 }
```

Absence/density0 means none. Remove the optional source component or use zero to disable. Amount at camera-to-surface distance `d` is `1-exp(-density*d)`, affecting object shading rather than background; selection feedback overlays it. Schema1 optional extension requires `viento_core_scene3d_fog_version()===1`. Old unsupported readers reject fog rather than discard it; missing edit capability disables only fog fields.

Rust owns semantics/faithful patches, source proposal owns review, WebGL2 uses current relative camera coordinates, and Godot maps the same plan to exponential WorldEnvironment with property probes. Different color/material pipelines are not pixel equivalence; tiny density may underflow Float32 without changing authored values. No weather presets/time/gameplay, spatial regions, or Bevy fog. See [Fog evidence](test-results/scene3d-fog/results.json), [Godot environment](https://docs.godotengine.org/en/4.6/classes/class_environment.html), and [referenced shader](https://github.com/godotengine/godot/blob/4.5-stable/drivers/gles3/shaders/scene.glsl).

<a id="通用粒子场"></a>
## Generic particle field

Enable Particle field in environment settings and explicitly save its reviewed parameters; no preset/project-template split is required. Absence/count0 disables. Example rain:

```json
"particleField": {
  "center": [0,3,0], "extent": [12,8,12], "velocity": [0,-8,0],
  "size": [0.03,0.45,0.03], "color": "#c5ddff", "count": 512, "seed": 1
}
```

Snow can use velocity `[0.25,-0.7,0]`, size `[0.11,0.11,0.11]`, white. Current particles are axis-aligned wrapping boxes, without texture/alpha/collision/accumulation/gameplay events.

| Field | Bounds |
| --- | --- |
| Center | Each axis±100000 |
| Full extent |0.01…10000 each axis |
| Velocity |±1000 scene units/s per axis |
| Size |0.001…1000 and≤corresponding extent |
| Color | Six hexadecimal digits |
| Count | Integer0…4096 |
| Seed | Integer0…4294967295; repeatable initial distribution |

Preview starts static at 0 s. Play/pause, explicit Sample time, and Reset operate on a temporary0–3600 s clock, stopping at the limit. Page/window/source/render interruption stops without auto-resume/save. Particles are not independent objects and do not affect search/picking/Frame all.

Rust validates and deterministically samples explicit times; clock, UI, GPU remain separate. Particles obey depth/fog/current camera. Godot exports the same declaration/distribution with inspectable MultiMesh/shader/bounded clock. Headless dummy rendering cannot read nonempty MultiMesh: `--check` checks source, while `--run` explicitly reports verification unavailable for that case. Actual graphical proof is separate from parameter receipts. See [Particle evidence](test-results/scene3d-particles/results.json).

<a id="作者表示"></a>
## Author representation

Required `format:"viento-scene3d"`, `schemaVersion:1`, name/viewport/background/camera/light/objects; optional fog/particleField. [JSON Schema](../schemas/scene3d-v1.schema.json) is supplemented by Rust cross-field/numeric checks. Unknown fields fail.

| Field | Semantics |
| --- | --- |
| Viewport | Two integers1–8192; preview retains aspect |
| Background | Six-digit color |
| Camera | Position/target, perspective FOV1–179°, near/far |
| Light | Nonzero direction, six-digit color, energy0–16 |
| Objects |1–128 stable `instanceId`, name, `primitive:"box"`, position/rotationDegrees/size/color |

Right-handed, Y-up, camera looks local−Z, positions/sizes in metres. Euler XYZ uses `T·Rx·Ry·Rz·S`, explicitly matched by Godot. Dimensions0.001–1000, positions±100000, rotations±36000°, names1–256 Unicode code points. Buffer uses device ratio with 2048 px maximum per edge. Float drawing precision can limit tiny/far combinations without altering author numbers.

Camera/target distance≥0.01; horizontal viewing ratio≥0.0001, and nonzero light direction has the same horizontal ratio to avoid Y-up poles. Near0.001–10000, far≤100000, gap≥0.001 and far≥1.01×near. Source≤128 KiB UTF-8; reading/export retain raw source. Model/plan retain order/IDs/numbers. Exact UTF-16 ranges/JSON Pointers apply only to their captured source. Boxes do not currently require OC/projection dependencies; models/materials/hierarchies/behaviors need separate contracts.

<a id="导出和实际引擎检查"></a>
## Export and actual engine checks

From the repository with dependencies prepared:

```sh
npm run --silent scene:3d -- --input examples/scene3d/scene.json --emit model
npm run --silent scene:3d -- --input examples/scene3d/scene.json --emit plan
npm run --silent scene:3d -- --input examples/scene3d/scene.json --output /tmp/viento-3d-export
```

Output must not exist. Explicit `--check --godot-bin /absolute/path/to/Godot` or `--run --godot-bin ...` checks/runs only output owned by that same export's source/inventory credentials; it does not scan/adopt external projects.

| Export | Contents |
| --- | --- |
| `source.json` | Exact author bytes for migration/regeneration |
| `plan.json` | Independent `kind:"scene3d"`, schema 1 plan |
| `project.godot`, `scene.tscn`, `runtime.gd` | Inspectable generated source |
| `scene3d-project.json` | Source/plan digests, fixed size/hash inventory |

Engine caches belong to derived output. 2D catalog/replay/cases/event protocols stay separate. Bounded3D probes inspect static tree/camera/light/geometry/transforms, not physics, textures/models, animation, behaviors, or an independent author save/execution transaction.

<a id="模块与验证范围"></a>
## Modules and validation scope

All 3D author modules depend on document only and receive their own source/draft ports: base `org.viento.scene3d` (representation/preview), `scene3d-transforms`, `-objects`, `-environment`, `-properties`, `-translation`, `-alignment`, `-distribution`, `-copy`, and `-removal`. Each declares its matching `scene.authoring.*3d` capability; base preview has no apply/save authority. Module declarations, host assembly, actual core/WebGL/tool support, and permissions remain independent. Earlier17-module/33-capability counts describe0.1.0, not the current whole Studio assembly.

Native/WASM/portable/UI/WebGL/Godot/prepared-resource/installer/mobile/GPU claims must be read separately. [Initial3D evidence](test-results/scene3d-primitives/results.json) and each authoring topic retain original hashes/failures/counts; overlapping runs are not added together or relabeled as current acceptance.

<a id="010-验证与浏览器限制"></a>
## Historical browser limits

The earlier default headless path showed screenshot compositing ghosts despite correct WebGL readPixels. Explicit Chrome 154 `--use-gl=angle --use-angle=swiftshader` matched the three-language 390 px pixel comparisons with the original restored CSS. The same renderer string did not establish the underlying cause. Those software checks do not prove hardware GPU, installed desktop, or Android behavior; uncollected CSP/SVG counters are not zero. Historical release validation remains in [0.1.0](RELEASE_0.1.0.md) and [0.1.1](RELEASE_0.1.1.md).

## Legacy inbound links

These compatibility anchors retain existing links; the maintained operations are described above.

<a id="3d-场景编辑与预览实验性"></a>
<a id="全场景取景未发布增量"></a>
<a id="只读浏览导航未发布增量"></a>
<a id="对齐多个对象的位置未发布增量"></a>
<a id="批量复制对象未发布增量"></a>
<a id="批量移除对象未发布增量"></a>
<a id="整体移动多个对象未发布增量"></a>
<a id="画布选择未发布增量"></a>
<a id="等距分布多个对象的位置未发布增量"></a>
<a id="管理方块对象未发布增量"></a>
<a id="编辑作者环境未发布增量"></a>
<a id="编辑单个对象的变换未发布增量"></a>
<a id="编辑对象名称和颜色未发布增量"></a>
<a id="距离雾"></a>
<a id="选中对象的视觉反馈未发布增量"></a>

## Additional historical references

These retained references describe their original execution conditions; they do not extend current support.

- [Reference 1](#双指导航010-之后的工作树)
- [Reference 2](#正交观察010-之后的工作树)
- [Reference 3](../engine/README.md#3d-单对象变换未发布增量)
- [Reference 4](../engine/README.md#3d-参照位置对齐未发布增量)
- [Reference 5](../engine/README.md#3d-只读浏览导航未发布增量)
- [Reference 6](../engine/README.md#3d-多对象整体移动未发布增量)
- [Reference 7](../engine/README.md#3d-对象属性原文编辑未发布增量)
- [Reference 8](../engine/README.md#3d-对象结构管理未发布增量)
- [Reference 9](../engine/README.md#3d-批量移除未发布增量)
- [Reference 10](../engine/README.md#3d-环境原文编辑未发布增量)
- [Reference 11](test-results/scene3d-orientation/browser/browser.json)
- [Reference 12](test-results/scene3d-orientation/preflight.json)
- [Reference 13](test-results/scene3d-orientation/prepared.json)
- [Reference 14](test-results/scene3d-orientation/targeted-tests.tap)
- [Reference 15](test-results/scene3d-orthographic/browser/browser.json)
- [Reference 16](test-results/scene3d-orthographic/preflight.json)
- [Reference 17](test-results/scene3d-orthographic/prepared.json)
- [Reference 18](test-results/scene3d-orthographic/targeted-tests.tap)
- [Reference 19](test-results/scene3d-pan/browser/browser.json)
- [Reference 20](test-results/scene3d-pan/preflight.json)
- [Reference 21](test-results/scene3d-pan/prepared.json)
- [Reference 22](test-results/scene3d-pan/targeted-tests.tap)
- [Reference 23](test-results/scene3d-touch/browser/browser.json)
- [Reference 24](test-results/scene3d-touch/preflight.json)
- [Reference 25](test-results/scene3d-touch/prepared.json)
- [Reference 26](test-results/scene3d-touch/targeted-tests.tap)
