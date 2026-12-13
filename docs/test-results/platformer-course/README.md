# Sky Crossing with checkpoints and completion

13 December 2026 · Linux x86_64 · working tree after Viento Studio 0.3.8

[Download the editable course](Sky%20Crossing.viento.zip) · [Author it in Studio](../../SCENE_BEHAVIORS.md#author-a-platformer-course) · [Test inputs and hashes](verification.json)

Import the workspace, select its assembly in **Build and run**, build with Godot and open the game window. The yellow Runner starts on the left. Use the arrow keys to move and Space to jump. The checkpoint changes from gold to green. The purple region marks the finish. Escape closes the completed game.

## A three-visit run

| Play action | Verified result |
| --- | --- |
| Walk off the left edge before reaching the checkpoint | The character crossed Y = 580 and the scene restarted. The player settled at the initial X = 120. |
| Walk right through the [checkpoint](active.png), then off the edge | One activation and one more death. In the [third visit](after.png) the player settled at X = 296, distinct from the original X = 120 and the checkpoint center X = 292. |
| Jump right onto the [moving platform](jump.png) and jump again into the finish | All six project events settled in order. The player stopped inside the finish area. The project paused once and the [result](finish.png) showed two falls. Escape ended the same session. |

The window used the ordinary Studio project runner and X11 key input on a private display. No observer, script patch or position override drove the player. The archive importer restored all 16 author files. The desktop compatibility marker was checked separately. The build matched the editor's reviewed snapshot and all 98 frozen files retained their hashes.

A separate two-scene fixture added a destination and a one-unit-wide finish strip. The normal project smoke crossed the strip, published one completion for the bound character and entered the requested member. The single-scene input replay rejects multi-scene runs, so this check used the project clock. The downloadable workspace keeps the in-place result.

## Authoring and control

- [Chrome](browser.json.gz) started from the [earlier movement archive](../from-blank-platformer/README.md). The editor saved the starter, selected Runner, filled ten defaults and changed the proposed spawn X from 300 to 296. This retired approval. The next review and save wrote exactly the behavior and two registrations, leaving the scene and physics source unchanged.
- [Native Lese](lese.json.gz) matched the numeric edit and located the instance, source and spawn after reopening. On a disposable restore, revoked permission, cancellation and stale source checks prevented changes. A separately approved proposal wrote the same behavior bytes once under a fresh registration.
- [Godot](native.json.gz) verified the restored project and the separate destination. [623 targeted tests](tests.tap.gz) passed without skips across 70 files. The lifecycle unit test uses a real Godot character with simulated ports to check the precise initial coordinates, flag consumption and binding isolation. Live evidence comes from the window and two-scene runs.

## Reproduce

Use the [test environment](../../TESTING.md) with the native core, Lese worker, Chrome, Godot, Xvfb, X11 input helpers, Python and Pillow. Build the desktop archive tool. Replace the browser directory below with the first command's printed output directory and use the absolute path of the compiled tool.

```sh
cargo build --locked --offline --manifest-path src-tauri/Cargo.toml --example workspace-archive
env -u VIENTO_GODOT_BIN node scripts/tests/platformer-course-smoke.mjs /absolute/path/to/chrome
node scripts/tests/platformer-course-lese-smoke.mjs /tmp/viento-platformer-course-XXXXXX /absolute/path/to/workspace-archive
node scripts/tests/platformer-course-native-smoke.mjs /tmp/viento-platformer-course-XXXXXX /absolute/path/to/workspace-archive --window
```

IDs vary on each authoring run. Compare the receipts from the same run. The window test uses timed key presses, so positions can vary slightly. It verifies the actual event order, selected instance, death threshold, player and platform bounds and pause transition.

This is a project-session checkpoint. Closing the game starts a fresh session next time. The starter uses a simple result display. Separate damage, a full loss path, reusable menus, HUD, sound and animation, standalone delivery and installed-editor checks remain open.
