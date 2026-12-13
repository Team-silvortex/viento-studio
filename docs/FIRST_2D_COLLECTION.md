# Build a first 2D collection prototype

Use a blank workspace and the built-in editors to create a moving character, a physical collectible and a live score display. This is a small authoring task for source 0.3.8: one collectible, two scenes and no imported media. The [editable Crystal Courtyard reference](../examples/topdown-collect/README.md) is the source of two explicitly reused ordinary scripts, not a prepared scene or project to copy.

This task uses direct definition references. [Game projections](OBJECT_PROJECTIONS.md) remain available when one OC needs several representations. It does not cover victory/loss, a gate, menus, cross-launch progress, standalone export or installed Studio acceptance. See [Status](STATUS.md), [Roadmap](ROADMAP.md) and the [current scoped verification](test-results/scene-physics2d-multibody-creation/README.md).

## Prepare a blank workspace

Follow [Get started](GETTING_STARTED.md) to select the blank template and a prepared Godot 4 tool. Keep the generic **Document** type: the forms below save registered JSON/TXT/Markdown under the same document root. Each tool has its own review and save owner; applying a field edit to the source draft still requires ordinary **Save**.

Create and save two ordinary documents:

| Path | Source |
| --- | --- |
| `documents/player.md` | `# Player`, followed by a short description |
| `documents/token.md` | `# Token`, followed by a short description |

After saving each definition, **Return to reading** before creating the next ordinary document.

## Create Start and Level

Open **Build & Run → Create 2D scene**. Use a 640 × 540 viewport and enable scene instances if the form requires it. Save `documents/scenes/start.json` with the name **Start collection**, a dark background and one Player at `[120,260]`; set controls to None and speed to 0.

Create `documents/scenes/level.json`, named **Collect one token**, with these two objects:

| Definition | Position | Size | Controls | Speed | Color |
| --- | --- | --- | --- | --- | --- |
| Player | `[120,260]` | `[32,32]` | Arrow keys | 160 | `#81d8b9` |
| Token | `[320,260]` | `[40,40]` | None | 0 | `#ffd36b` |

Use **Review → Save** for each scene. The form allocates independent instance identities. The later reference picker distinguishes a definition's document identity from the Player instance in Level.

## Save the ordinary scripts

Use **New script → Empty Node** for each of the first two files. Replace the new source draft with the complete linked reference source, then save normally:

| New path | Source to reuse | Purpose |
| --- | --- | --- |
| `documents/scripts/controller.txt` | [Controller TXT](../examples/topdown-collect/documents/scripts/controller.txt) | Subscribes to collection events, increments score and updates `door_open` when the score goal is met |
| `documents/scripts/zone.txt` | [Zone TXT](../examples/topdown-collect/documents/scripts/zone.txt) | Connects the sensor's real body entry, publishes one collection event, then hides and disables the consumed sensor |
| `documents/scripts/retry.txt` | Built-in **Godot / Retry level on action** starter | Enters Level with explicit shared-state defaults when Enter is pressed |

These remain ordinary editable TXT files. The generic parameter form does not infer arbitrary source exports; use the parameter names/types below. The controller requires `score`, `health` and `door_open` to be initialized before it runs.

## Connect input, assembly and HUD

Use **Input map** to create `documents/input/keyboard.json`. Rename the initial action to `start_retry`, add Enter and explicitly remove the initial sample KeyA binding so this action contains only Enter. Review, prepare the source draft and save it normally.

In **Build & Run → Project assembly → New**, create `documents/projects/collect.json`, named **From blank collection**. Add both scenes, choose Start as entry and explicitly select the saved keyboard map. Review and save. The generic Arrow-key scene controls handle Player movement; the custom map supplies the retry action.

For Level, open **Scene HUD** and save `documents/hud/level.json`. Add two state labels:

| State key | Prefix | Position | Size | Font size | Missing value text |
| --- | --- | --- | --- | --- | --- |
| `score` | `Score: ` | `[40,48]` | `[400,48]` | 32 | `not initialized` |
| `health` | `Health: ` | `[40,104]` | `[400,48]` | 32 | `not initialized` |

## Give the Player and Token physics

Select Level in Build & Run and open **Scene physics**. Configure Player, then use **Add initial body** to select Token. The initial-body list switches between them and retains each body's fields; no source document is saved yet.

| Setting | Player | Token |
| --- | --- | --- |
| Kind / response | Character / Stop | Sensor |
| Shape | Box `[32,32]` | Box `[40,40]` |
| Offset | `[0,0]` | `[0,0]` |
| Layer / mask | 1 / 1 | 2 / 1 |

Choose `documents/physics/level.json`, **Review** the complete two-body source and both relations, then **Save physics and relations** once. It creates the source, registration and scene relationship together. There is no intermediate Save/Open/append step. **Add initial body** uses the next unbound saved instance; **Remove selected body** affects only this local draft. At least one valid body is required to review/save, with at most 128 and one body per instance. Later edits still use **Open 2D physics source → Edit 2D physics → Apply to source draft → ordinary Save**.

## Configure the first behaviors

For Start, use **Add scene behavior** and select the retry TXT. The typed parameter form starts with `{}`. Create Text parameters and explicitly insert them:

| Name | Value |
| --- | --- |
| `action_name` | `start_retry` |
| `target_scene_id` | Initially empty; fill Level from **Connect behavior parameters by name → Load connection references → Assembly → Scenes in the assembly** |
| `state_values_json` | `{"score":0,"health":3,"door_open":false}` |

The last value is a script-defined **String containing JSON**, not a nested object parameter. Review the complete declaration and save it as `documents/behaviors/start.json`. This first save creates the source, registration and scene relationship together.

For Level, add its first behavior document with two bindings:

| Binding | Instance | TXT | Parameters |
| --- | --- | --- | --- |
| Controller | Player | `controller.txt` | Number `score_goal` = `1` |
| Collector | Token | `zone.txt` | Text `kind` = `collect`; Text `player_instance_id` initially empty, then select Player from the named **Instances in this scene** directory |

Switching bindings retains each parameter fragment. Use the named directory for identities rather than typing a UUID. Review both complete bindings and save `documents/behaviors/level.json`. Initial event mappings remain empty: these scripts publish/subscribe through the project event port; a script-signal observation alias is a different facility.

## Run and inspect

Build and run the **assembly**, not Level alone. The retry and controller require the visit-bound project ports.

1. Press Enter in Start. Level should show `Score: 0` and `Health: 3`.
2. Hold Right until the Player crosses Token. Score becomes 1, health stays 3 and the Token disappears. Shared state `door_open` becomes true because the goal is 1; there is no actual door in this prototype.
3. Move Left past the former Token position and cross Right again. Score must remain 1; the consumed sensor cannot publish another collection.
4. Press Escape to end the preview. Reload the saved behavior normally to check the author source remains intact.

The [verification](test-results/scene-physics2d-multibody-creation/README.md) joins ordinary Chrome authoring to a separately built real Godot window and admitted runtime events. Test input is synthetic XTest under Xvfb/Mesa; it does not establish a physical-device, installed-editor or clean-machine delivery gate.

## Lese control and next steps

GUI parameter insertion and `studio.behavior.creation.parameters.set` share the same pure transformations. The verification compares complete retry/controller/zone fragments with the actual Rust VM and reads saved object identities. The physics slice adds two saved-context reads and one separately granted `studio.physics2d.propose_create` publisher. The current source has 32 saved-World operations and [eight separate task reads](LESELANG_CONTROL.md#host-task-read-scope). A physics proposal uses the same complete-source preview and three-file transaction as the GUI, then requires separate explicit host apply. The 4 KiB VM String budget can admit fewer bodies than the GUI; overflow rejects rather than truncates. Pure behavior parity and physics reads are not an independently automated author project. Existing physics editing, input-map/assembly publication and wider scene authoring remain [Lese mapping gaps](LESELANG_CONTROL.md#coverage-and-control-gaps).

Continue with the separate [complete first-game tutorial](FIRST_2D_GAME.md): gates, damage/outcomes, menus, pause/restart, media and the saved-project runtime route. Its [scoped acceptance](test-results/full-blank-topdown/README.md) is independent of this smaller prototype. The next mainline contract is cross-launch progress; sustained play, complete author-archive recovery, standalone delivery and current installed acceptance still have their own [0.5.0 gates](MILESTONE_0.5.0.md).
