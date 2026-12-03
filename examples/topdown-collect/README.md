# Crystal Courtyard

[Retained Chinese reference](README.zh-CN.md) · [Documentation policy](../../docs/DOCUMENTATION.md)

An editable top-down collection reference connects definitions, a player projection, four scenes, actual physics triggers, camera, HUD, animation, audio, menus, pause and restart. **Copy the complete directory before editing.** The [in-project author guide](documents/guide.md) retains its original language and includes author steps, gameplay and licensing.

Move with the arrow keys. Collect three gold crystals to open the cyan gate, then reach the exit to win. Entering the red hazard costs one health; three hits cause failure. Start/win/loss menus accept clicks or Tab/arrows plus Enter/Space. **P pauses/resumes; R restarts the current level during play.** The pause menu resumes or finishes; resume before restarting. **Escape ends preview, rather than pausing.**

```sh
npm run project:build -- --command plan --root examples/topdown-collect --target documents/projects/game.json
VIENTO_GODOT_BIN=/absolute/path/to/Godot npm run project:build -- \
  --command build --root examples/topdown-collect --target documents/projects/game.json
```

In Studio choose Build and run → Project assembly, open documents/projects/game.json, check/build and launch a window. Direct generated-project execution requires Godot asset import; the ordinary Studio chain handles it. Gameplay remains registered TXT author scripts. Menu/pause/restart use the exact existing official starter sources; the old retry script stays registered but is not simultaneously bound on menu pages.

Player history stays in its definition and the projection references it. Collected triggers hide/stop monitoring; an open gate disables collision without losing logical identity until scene exit. A new attempt explicitly resets score=0, health=3, door_open=false and rebuilds instances; pause preserves position/progress.

This is a bounded-session reference, not complete from-blank, persistent-save, thirty-minute-play, standalone-game or installed-candidate acceptance. Godot is still required. Runtime labels are English pending font dependency closure. See [Status](../../docs/STATUS.md) and [combined-flow evidence](../../docs/test-results/topdown-game-flow/README.md).

All data is synthetic. Six original SVGs and three short WAVs are **CC0-1.0**; scripts/other text use the repository's [GNU GPL v3 license](../../LICENSE). The complete author archive preserves its in-project guide/license text; this top-level README is not author source.

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="crystal-courtyard--晶石庭院"></a>
