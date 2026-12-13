# Sky Crossing from Blank

13 December 2026 · Linux x86_64 · working tree after Viento Studio 0.3.8

[Import the editable workspace](Sky%20Crossing.viento.zip) or [rebuild the scene using the same settings](../../SCENE_PHYSICS2D.md#build-a-crossing-from-blank). Use **Build and run** to review the saved assembly and launch it with Godot. Wait for the yellow character to land. Hold Right, press Space near the edge of the ground, then release Right over the green platform.

The check answers one question. Can an author reuse a platform definition three times and configure different collisions and motion in one initial physics save?

## What passed

| Step | Observation |
| --- | --- |
| Author in Studio | The harness initialized the official Blank template with no documents or assets. Chrome drove the editor to create two definitions, four instances, the physics document and a one-scene assembly. The three uses of Platform became stationary ground, a moving one-way platform and a lift. |
| Review and reopen | Editing lift speed invalidated the first review. One confirmed save wrote the reviewed source and both registrations. Reopening the link from the scene led to the same saved source. |
| Inspect with Lese | The native worker returned the current task and the saved physics summary. The summary matched both source revisions, schema 6, four bodies and the active motion counts. The captured plan preserved the entire declaration and all five required physics capabilities. |
| Replay in Godot | Two independent 30-step runs at 60 Hz produced identical samples. The character landed on step 15 and jumped on step 21. The body and ground contacts resolved to exact instance IDs, body IDs, source ranges and revisions. |
| Play in a window | With the direction key released, the character and the platform each moved 39 pixels left between captures. The lift moved 29 pixels down. The checks compared colored object bounds in a 960 × 540 window. |
| Export and reopen | The desktop Rust archive tool imported the source ZIP, exported it and imported that copy. Each restore retained all 12 author file hashes. The desktop compatibility marker was checked separately. A fresh Godot build of the second restore matched the reviewed snapshot. Its 30 samples, including all contact sources and ranges, matched the original replay. The original 12 files and all 89 frozen build files remained unchanged after play. |

[Landing](landing.png) · [After releasing Right](carry.png) · [Inputs, commands and SHA-256 digests](verification.json)

The archive contains source and registrations. Supply a local engine to build it. This exercise verifies motion and instance reuse. Riding the lift, fall recovery, checkpoints, damage, completion and reuse of menus, HUD, sound and animation still need a full playthrough. The desktop archive test used the Rust tool directly. Installed editor, mobile and standalone acceptance remain separate.

## Repeat the check

Use the [local test setup](../../TESTING.md) with the Studio core, the native Lese worker, Chrome and Godot. The window check also needs the Linux display and input helpers and Pillow. Run the browser check first. Substitute its printed output directory for the second command's final path argument.

```sh
env -u VIENTO_GODOT_BIN node scripts/tests/from-blank-platformer-smoke.mjs /absolute/path/to/chrome
node scripts/tests/from-blank-platformer-native-smoke.mjs /tmp/viento-blank-platformer-XXXXXX --window
```

The first run leaves a portable author copy and the [browser record](browser.json.gz). The second checks that copy against the reviewed snapshot before building and writes the [native record](native.json.gz). Omit `--window` for replay only. New runs allocate fresh IDs. Compare source and snapshot identities within each run.

To check the retained ZIP independently, build the desktop archive tool and pass its absolute path to the archive check. Append the native run’s output directory to check a newly authored ZIP. The script imports twice in fresh directories, rebuilds from the second restore and compares each step with the recorded Godot run.

```sh
cargo build --locked --offline --manifest-path src-tauri/Cargo.toml --example workspace-archive
node scripts/tests/from-blank-platformer-archive-smoke.mjs /absolute/path/to/workspace-archive
```

The final targeted logs cover [physics and localization](author.tap.gz) (798), [Lese](leseFull.tap.gz) (254) and [Godot platform behavior](platformFinal.tap.gz) (88). No selected test was skipped. The Godot group runs five files under Xvfb with each window capture enabled. An earlier broad physics sweep hit the nine-minute limit. These counts exclude exploratory runs. The live tests now compare versions against the selected adapter and read relocated events with the build’s own capabilities. Direct historical generation checks retain their frozen versions.

The browser used the normal save action. Separate worker tests checked proposals, explicit application, cancellation, permissions, stale sources and byte preservation. The editor and Lese both use the existing creation command.
