# Sky Crossing – Second Chance

13 December 2026 · Linux x86_64 · working tree after Viento Studio 0.3.8

[Download the editable workspace](Sky%20Crossing%20-%20Second%20Chance.viento.zip) · [Configure a character](../../SCENE_BEHAVIORS.md#character-health-and-recovery) · [Test inputs and hashes](verification.json)

Import the workspace and build its assembly with Godot. Open the game window. Move with the arrow keys, jump with Space, choose a menu item with the arrow keys and confirm with Enter. Escape closes the game. Try the following routes in separate runs.

## Lose after activating the checkpoint

| Action | Observed result |
| --- | --- |
| Walk right onto the spikes and wait | [Health drops to 1/2](hit.png). The 170-pixel bar shrinks to 85 pixels. Remaining on the sensor causes no further damage. |
| Continue through the checkpoint and walk left into the spikes | A second hit writes zero and emits one depletion event. The [loss menu](failure.png) opens in its own scene. |
| Press Enter to try again | [The player returns at X = 296](retry.png), with full health and the checkpoint active. |
| Walk off the right edge | The scene restarts at the same X. The fall counter advances to one and health remains at two. |
| Jump to the moving platform and jump again toward the finish | The project pauses on the [completion result](finish.png). Escape ends the run. |

The four visits produced ten project events and seven handled deliveries. Each hit selected and played the same instance clip and requested playback of the declared effect track. The first clip finished in 0.6 seconds. The loss transition interrupted the second. The checks cover runtime commands, clip completion and HUD pixels. Speaker output was not measured.

## Lose before activating the checkpoint

Walk onto the spikes, retreat left and walk onto them again. Try again from the loss menu. [The player returns at X = 120](early.png) with full health. Repeat the two hits, press Down and confirm **Exit preview**. The second session ended from the loss scene. No checkpoint or course completion event occurred.

## What the checks cover

- The browser starts with the [motion-only workspace](../from-blank-platformer/README.md). It creates the editable health TXT, binds Runner, fills defaults, changes `max_health` from 3 to 2, reviews, saves and reopens. The native Lese worker resolves the eight edited source locations. Its independent proposal in a clean copy produces the same behavior bytes after one explicit apply. Cancellation, missing and revoked grants and a changed script revision all prevent writes.
- The [composition helper](../../../scripts/tests/helpers/sky-crossing-health.mjs) joins the saved health binding to the [existing course](../platformer-course/README.md). It adds ordinary declarations for the sensor, feedback, loss scene and retry menu. The character, spikes and hurt sound come from the [CC0 example](../../../examples/topdown-collect/README.md). This test assembles those pieces programmatically. A complete pass through the editor for every binding remains open.
- The desktop archive tool restores all 46 author files. Building the restored assembly matches the source snapshot. Both sessions use real window input under a private X display, with no injected player movement. The test checks all 155 tracked build files and both author trees for changes. Session state clears on exit.
- A separate [repair run](repair.json.gz) deliberately changed the retry value to 100. The editor and native worker both located the menu's exact `items_json` literal. One guarded save restored every original author byte. Returning to the same assembly resolved the single diagnostic.
- The retained [browser](browser.json.gz), [Lese](lese.json.gz) and [Godot](native.json.gz) records separate authoring from integration. The [regression run](tests.tap.gz) passed 838 tests. Its six display-dependent cases [passed separately](windows.tap.gz) under Xvfb. This run covers the source workspace and a Godot project. Installed-editor acceptance, standalone game packaging and sustained play remain open.

## Reproduce

Follow the [test environment guide](../../TESTING.md) with the native Studio core and Lese worker, Chrome, Godot, Xvfb, X11 input tools, Python and Pillow. Use the browser command's output directory for the remaining checks. Use the absolute path to the built archive tool.

```sh
cargo build --locked --offline --manifest-path src-tauri/Cargo.toml --example workspace-archive
env -u VIENTO_GODOT_BIN node scripts/tests/character-health-smoke.mjs /absolute/path/to/chrome
node scripts/tests/character-health-smoke.mjs --proposal /tmp/viento-character-health-XXXXXX /absolute/path/to/workspace-archive
node scripts/tests/character-health-repair-smoke.mjs /absolute/path/to/chrome /tmp/viento-character-health-XXXXXX /absolute/path/to/workspace-archive
node scripts/tests/character-health-native-smoke.mjs /tmp/viento-character-health-XXXXXX /absolute/path/to/workspace-archive --window
```

The browser creates fresh object IDs on each run. Compare digests within the same run. The native driver checks the original course archive digest before composing the fixture. Timed key presses can vary by a few physics steps.
