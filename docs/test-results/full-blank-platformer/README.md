# Sky Crossing – Second Chance from Blank

13 December 2026 · Linux x86_64 · Viento Studio 0.3.8 working tree

[Download the editable workspace](Sky%20Crossing%20-%20Second%20Chance.viento.zip) · [Recreate the game](../../SECOND_2D_GAME.md) · [Versions, commands and digests](verification.json)

This project began with the official Blank layout and zero documents or assets. The test drove the Studio browser interface through Chrome. All 20 documents, three registered assets and their links were saved through the editor. No scene, behavior document, registration or archive from the [earlier integration fixture](../character-health/README.md) was supplied.

## What was authored

| Step | Checked result |
| --- | --- |
| Create definitions and import media | One Runner, a reusable platform, spikes and a media page. The two SVGs and WAV imported through the file input match the original [CC0 assets](../../../examples/topdown-collect/README.md). |
| Create both scenes and the assembly | Five distinct instances in the level and one in the loss scene. The same platform definition supplies all three decks. The level is the assembly entry. |
| Review and save physics | Five bodies. Changing lift speed invalidates the review. Rechecking and saving writes exactly the reviewed declaration and two registrations. Reopening resolves the same body IDs. |
| Add feedback | [Health HUD](health-hud.png), a behavior-triggered effect track and a 0.6-second instance clip with eleven keys on two tracks. Applying the clip updates the draft. Only an ordinary Save changes its file. |
| Connect gameplay | Seven scripts from **New script**, six bindings on the level and one on the loss scene. The native Lese worker matched 19 parameter edits, one menu addition and one retry value edit. The editor performed every author write. |
| Reopen and export | Studio reviewed the saved two-scene assembly. The complete workspace download preserved all 48 author files, including metadata and templates. |
| Restore and build | The desktop Rust importer restored the ZIP into a new directory. A fresh editor selected the assembly, repeated review and built the same snapshot. Lese checked the completed review, build and both run tasks. |

## Window checks

Both runs started with **Window preview** in the restored editor. The input driver used a private X display, ordinary key presses and window captures. It never moved a game object directly. The tests read the resulting session records and measured HUD and player pixels.

- **Activate the checkpoint.** Walk onto the spikes and wait. [Health falls to one](hit.png) and stays there. Cross the checkpoint, turn back and lose the second point. The [loss menu](failure.png) offers retry first. Enter restores full health at [X = 296](retry.png). Walk off the edge, respawn there again and jump across the moving platforms to [finish with one fall](finish.png).
- **Stay before the checkpoint.** Enter the spikes, back away and re-enter. Enter restores full health at [X = 120](early.png). Repeat both hits, choose Exit preview and finish in the menu. No checkpoint or completion event occurs.

The checkpoint route delivered ten project events with seven handled subscriptions. Both hits requested the declared effect track and the player's own animation clip. The first animation finished. The loss transition cut the second short. Speaker output was not measured. Both previews preserved all 155 tracked build files, all author bytes and the desktop workspace marker. First-open indexes under `.viento/cache/` are disposable and absent from the download.

## Reproduce

Follow the [test environment guide](../../TESTING.md). Set `VIENTO_STUDIO_CORE_BIN`, `VIENTO_LESELANG_WORKER` and `VIENTO_GODOT_BIN`. The Linux run also uses Chrome, Xvfb, X11 input tools, Python and Pillow. Use the output directory printed by the authoring command and an absolute path to the archive tool.

```sh
cargo build --locked --offline --manifest-path src-tauri/Cargo.toml --example workspace-archive
node scripts/tests/from-blank-platformer-smoke.mjs /absolute/path/to/chrome --second-chance
node scripts/tests/second-chance-replay-smoke.mjs /absolute/path/to/chrome /tmp/viento-blank-platformer-XXXXXX /absolute/path/to/workspace-archive
```

Compare the [editor receipt](browser.json.gz) and [restored preview receipt](play.json.gz) from one run. New projects get fresh IDs. The [regression log](tests.tap.gz) covers the related creation, export, build and control services. The original single-scene authoring and earlier fixture-driven command-line preview were also rerun.

The harness initialized the empty layout and invoked the native archive importer. The desktop library's folder picker, installed application, standalone export, interrupted migration and thirty-minute play are separate checks. This is a portable author project requiring Godot to preview.
