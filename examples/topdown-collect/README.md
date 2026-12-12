# Crystal Courtyard

[Retained Chinese reference](README.zh-CN.md) · [Documentation policy](../../docs/DOCUMENTATION.md)

An editable top-down collection reference connects definitions, a player projection, four scenes, actual physics triggers, camera, HUD, animation, audio, menus, pause and restart. **Copy the complete directory before editing.** The [in-project author guide](documents/guide.md) retains its original language and includes author steps, gameplay and licensing.

Move with the arrow keys. Collect three gold crystals to open the cyan gate, then reach the exit to win. Entering the red hazard costs one health; three hits cause failure. Start/win/loss menus accept clicks or Tab/arrows plus Enter/Space. **P pauses/resumes; R restarts the current level during play.** The pause menu resumes or finishes; resume before restarting. **Escape ends preview, rather than pausing.**

```sh
npm run project:build -- --command plan --root examples/topdown-collect --target documents/projects/game.json
VIENTO_GODOT_BIN=/absolute/path/to/Godot npm run project:build -- \
  --command build --root examples/topdown-collect --target documents/projects/game.json
```

In Studio choose Build and run → Project assembly, open documents/projects/game.json, check/build and launch a window. Direct generated-project execution requires Godot asset import; the ordinary Studio chain handles it. Gameplay remains registered TXT author scripts. The [title script](documents/scripts/start.txt) builds the opening choices through the existing menu port. The result pages, pause menu, pause action and restart action use the official starters. The legacy retry script stays registered without a second input binding.

Player history stays in its definition and the projection references it. Collected triggers hide/stop monitoring; an open gate disables collision without losing logical identity until scene exit. A new attempt explicitly resets score=0, health=3, door_open=false and rebuilds instances; pause preserves position/progress.

## Save and continue

The ordinary editor preview runs without a player slot. To enable checkpoints, build this assembly and use the same Godot tool to launch the frozen build from the repository root.

```sh
node scripts/project-build.mjs --command run --interactive --window \
  --build /absolute/build --tool /absolute/path/to/Godot --timeout-ms 120000 \
  --progress-profile "$PWD/examples/topdown-collect/progress-profile.json" \
  --progress-data-root /absolute/player-data
```

The [profile](progress-profile.json) is an external host choice kept alongside the sample's workspace manifest. Author archives do not carry this file or your player slot. After copying or rebuilding, confirm `gameId` and `assemblyId` against `snapshot.json`. Use the same external data root and profile on the next launch.

Choose **New Game**, collect a crystal, then press **S** during play. Wait for **Saved** before leaving. On relaunch choose **Continue** to restore the collected crystal identities and remaining health at the safe starting point. The game derives the score and gate state from those crystals. Movement, animation and exact player position start fresh. **R**, retrying and **New Game** leave the previous checkpoint intact until you explicitly save again.

The game checks `matches_profile(1, ["collected", "health"])` before using the slot. Invalid game values or an incompatible selection disable saving and Continue. A conflict or uncertain reply stops further writes from this controller. [Inspect the slot](../../docs/GAME_PROGRESS.md#cli) before reopening the game. See [checkpoint rules](../../docs/GAME_PROGRESS.md#continue-crystal-courtyard) for the full contract.

## Scope and licensing

This reference covers bounded sessions. Thirty-minute play, standalone games and installed-candidate acceptance remain separate tasks. Godot is still required. Runtime labels are English pending font dependency closure. See [Status](../../docs/STATUS.md) and [combined-flow evidence](../../docs/test-results/topdown-game-flow/README.md).

All data is synthetic. Six original SVGs and three short WAVs are **CC0-1.0**; scripts/other text use the repository's [GNU GPL v3 license](../../LICENSE). The complete author archive preserves its in-project guide/license text; this top-level README is not author source.

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="crystal-courtyard--晶石庭院"></a>
