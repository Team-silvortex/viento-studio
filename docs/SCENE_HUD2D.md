# Scene HUD: screen text and bars

English is the maintained documentation language. The [retained Chinese reference](SCENE_HUD2D.zh-CN.md) preserves the exact previous guide. HUD is an independent saved declaration for fixed/shared-state text and numeric bars, rendered by a Godot assembly CanvasLayer. Runtime menus and project pause now have [separate](PROJECT_MENU.md) [guides](PROJECT_PAUSE.md); they are not HUD controls. HUD itself has no buttons/pointer events/icons/custom fonts or persistent saves. See [0.5.0 milestone](MILESTONE_0.5.0.md).

<a id="从内置编辑到运行"></a>
## Author and run

1. Select a registered Scene2D v1/v2/v3 in **Build & Run → Scene HUD**, without changing its format.
2. Add text/bars, reorder/remove, choose one of nine screen anchors, pixel offset/size, content/state key/colors.
3. Use temporary samples to inspect missing/0/false/empty/numeric values. Samples are editor-only, unsaved, and read/write no game state. Preview uses design viewport with illustrative font metrics.
4. **Review HUD settings**, inspect full source, explicitly save. First creation atomically writes HUD source/registration plus scene registration reference, preserving scene source. Existing updates guard the HUD revision and retain source outside elements/BOM/line endings.
5. Build an assembly containing the scene. Standalone scene builds reject HUD; rebuild changes to affect frozen runtime.

Leaving changed forms asks to discard. Conflicts preserve inputs and require reload/review. Unknown saves allow reread/verification rather than immediate retry; stale scene/HUD revisions invalidate old approval.

<a id="独立作者文件"></a>
## Independent author document

```json
{
  "format": "viento-scene-hud2d", "schemaVersion": 1,
  "sceneObjectId": "11111111-1111-4111-8111-111111111111",
  "elements": [{
    "id": "22222222-2222-4222-8222-222222222222", "kind": "label",
    "anchor": "top-left", "offset": [16,16], "size": [240,40],
    "fontSize": 24, "color": "#ffffff",
    "content": {"kind":"state","key":"score","prefix":"Score: ","suffix":"","missing":"—"}
  }, {
    "id": "33333333-3333-4333-8333-333333333333", "kind": "bar",
    "anchor": "top-right", "offset": [-16,16], "size": [200,20],
    "key": "health", "min": 0, "max": 100, "fallback": 0,
    "fillColor": "#80d9b6", "backgroundColor": "#102030ff"
  }]
}
```

Source≤64 KiB UTF-8,0–32 ordered elements with unique UUIDs. Unknown fields, duplicate keys, accessors, sparse arrays, invalid Unicode, and excess data fail without silently filling defaults. Authors choose an independent `.json` path under the document root.

| Item | Rule |
| --- | --- |
| Scene edge | One `references` to HUD UUID, `slot:"hud2d"` |
| HUD edge | One bound scene, `references` to `sceneObjectId`, `slot:"scene"` |
| Anchors | `top-left/top-center/top-right/center-left/center/center-right/bottom-left/bottom-center/bottom-right` |
| Offset/size | Integer±8192 / integer1–2048 |
| Font/color |8–72 / `#RRGGBB` or `#RRGGBBAA` |
| Literal text | `content:{kind:"literal",text:"..."}`,≤256 Unicode code points |
| State text | Prefix/suffix≤64 each; missing text≤256; existing shared-state key rules |
| Bar | Finite min/max/fallback within±1e9, min<max |

<a id="状态显示与布局"></a>
## Display semantics and layout

Missing differs from0/false/empty. Text supports prefix/suffix; booleans are `true/false`, deterministic numbers allow at most three decimals and remove negative zero. Text beyond256 code points receives an ellipsis. Non-displayable state C0/DEL controls become U+FFFD only in display; TAB/LF/CR remain. This neither changes state nor aborts play. Authored text rejects other controls. Missing/nonnumeric bars use fallback and clamp the visual ratio to[0,1], preserving actual state.

For anchor ratio `a` of 0/0.5/1, top-left is `a × viewport + offset − a × elementSize`. Runtime uses real viewport and relayouts after resize. Text has no automatic wrapping and clips to its rectangle. World-camera position/zoom/follow/bounds never enter HUD coordinates. Read-only controls ignore mouse and focus, preserving gameplay input.

<a id="合同宿主与后端"></a>
## Contracts, host, and backend

`engine/scene-hud2d.mjs` owns declaration/dependency/frozen plans; `scene-hud2d-view.mjs` computes display geometry/text/ratio; `world-hud2d-create.mjs` plans author data. `hud2d.create` uses host three-file intent v14 with recovery. Only explicit new HUD creation writes it; old logs keep their own readers.

Member `hud2d:{format:"viento-hud2d-plan",schemaVersion:1,manifest,document}` freezes source revisions. `scene.hud2d` must appear in member/assembly union/adapter/actual output admission; deleting markers cannot make unsupported engines ignore content.

Godot's HUD inner layer is0.45, distinct from the [current execution descriptor/outer layers](PROJECT_BUILD.md#current-project-protocol-selection). It reads initial shared state then refreshes on state revision/viewport change, per visit, releasing on exit. It preserves inner protocols/media/camera/no-HUD output and independently validates inner/outer inventories. Bevy rejects unsupported HUD.

Resource packages derive scene closure and validate actual scene/back-references after restore. Excluding dependencies may defer only scene-unavailable diagnostics; selecting an existing target still checks actual source/registration. Author migration differs from `.viento-build.zip`, which still requires Godot. See [HUD evidence](test-results/scene-hud2d/README.md). Native replacement should preserve declaration/display/admission/recovery semantics, not DOM or Godot node structure.

## Legacy inbound links

These compatibility anchors retain existing links; the maintained operations are described above.

<a id="场景-hud屏幕文本与数值条"></a>

## Additional historical references

These retained references describe their original execution conditions; they do not extend current support.

- [Reference 1](SCENE_RETRY.md)
