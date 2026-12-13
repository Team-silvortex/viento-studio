# Author a complete 2D collection game from blank

Create Crystal Courtyard through Studio's ordinary editors: saved definitions → a game projection → scenes and facilities → behavior bindings → project assembly → build and run. The game has three collectibles, a locked physical gate, damage, victory/failure scenes, menus, pause, restart, animation and sound. Start with the official **Blank** template, rather than copying the prepared reference project.

To inspect the finished tutorial, [download the editable Blank project](test-results/portable-author-games/Full%20from%20blank%20Crystal%20Courtyard.viento.zip?raw=true) and [import the archive](EXPORT.md#complete-author-archives). This copy uses the original title menu.

This **0.3.5 working-tree workflow was accepted on 2026-12-07** within the [recorded source-authoring and Godot scope](test-results/full-blank-topdown/README.md): one real Chrome author task saves 32 documents and nine assets, and the same exact author files supply the original and relocated native gameplay runs. The earlier [first collection task](FIRST_2D_COLLECTION.md) remains a smaller, separately recorded route. Current installation, persistent saves, sustained play and standalone distribution have their own [0.5.0 gates](MILESTONE_0.5.0.md).

The prepared example now also includes [optional checkpoints](GAME_PROGRESS.md#continue-crystal-courtyard). This tutorial keeps the standard title menu. Its controller and sensors work without a progress grant. The separate checkpoint profile and custom title depend on the example's registered identities.

## Prepare the workspace and source material

Follow [Get started](GETTING_STARTED.md) to open an editable blank workspace and select a prepared trusted Godot 4 tool. Keep its generic **Document** type for the Markdown definitions, TXT scripts and JSON declarations below. Every saved document receives its own registered identity; choose references from named directories instead of copying identities from the sample.

Use the public [Crystal Courtyard source material](../examples/topdown-collect/README.md) for six SVGs, three WAVs and three ordinary gameplay scripts. Do not copy its scenes, behavior JSON, metadata, workspace or preassigned identities. Five other scripts come from Studio's existing starters. Complete ordinary TXT programs are legitimate author input: enter them into the source editor and save normally.

The six original SVGs and three short WAVs use **CC0-1.0**. Scripts and other text retain the repository's [GNU GPL v3 license](../LICENSE). Preserve this distinction in the project and any author archive. The media are synthetic; they contain no external samples, SVG scripts, fonts or remote references.

## Save seven definitions and import nine media files

Use **New document → Document**, enter each path and ordinary Markdown text, then **Save**. Keep Player's background in the definition; its game projection will reference it. After each Save, return to reading before starting another document.

| Path | Title and meaning |
| --- | --- |
| `documents/definitions/player.md` | **Traveler**; background: a traveler crossing the crystal courtyard |
| `documents/definitions/crystal.md` | **Crystal**; a one-use collectible |
| `documents/definitions/gate.md` | **Gate**; a locked physical doorway |
| `documents/definitions/hazard.md` | **Hazard**; entering costs one health |
| `documents/definitions/wall.md` | **Wall**; a solid courtyard boundary |
| `documents/definitions/exit.md` | **Exit**; finish after opening the gate |
| `documents/definitions/media.md` | **Courtyard media**; record the CC0 media and GPL v3 script/text notice above |

Edit the media document and use **Insert media → Import** to select these nine files from the public example's `assets/` directory:

| Images | Sounds |
| --- | --- |
| `player.svg`, `crystal.svg`, `gate.svg`, `hazard.svg`, `wall.svg`, `floor.svg` | `pickup.wav`, `hurt.wav`, `win.wav` |

Import through the real file picker and save the resulting ordinary media document. Studio allocates new asset identities and stores the imported bytes in the workspace. Later selectors show the registered assets; changing a filename must not invent a new content digest or silently reuse an old sample identity. See [Media resources](MEDIA_RESOURCES.md).

## Give Player a reusable game projection

Open **World & Objects**, select the saved Player definition and choose **Create projection**. Select **Game → RPG player**, retain **Document**, and set:

| Setting | Value |
| --- | --- |
| Name | `Player · Game projection` |
| Source path | `documents/projections/player-game.json` |
| Width / height | `40` / `40` |
| Color | `#ffffff` |
| Speed | `260` |
| Controls | Arrow keys |
| Image | The newly imported `player.svg` |

**Preview** the complete declaration, check the source object and image, then **Save projection**. This transaction creates the projection source and its registration together. The `projection-source` relation keeps the original Player definition as its owner of narrative information; the image is a registered resource binding. Return to the editor and reopen the saved projection to inspect it. See [Object projections](OBJECT_PROJECTIONS.md).

## Create four scenes

For each scene, open **Build & Run → Create 2D scene**, select **Document**, set the viewport to **960 × 540**, and configure its actors before **Review → Save**.

| Scene | Path | Title | Background |
| --- | --- | --- | --- |
| Start | `documents/scenes/start.json` | `Crystal Courtyard · From blank` | `#162334` |
| Level | `documents/scenes/level.json` | `Collect three crystals. Reach the exit.` | `#101b29` |
| Win | `documents/scenes/win.json` | `Courtyard complete` | `#163628` |
| Fail | `documents/scenes/fail.json` | `Try the courtyard again` | `#361d29` |

Start, Win and Fail each contain one decorative actor referencing the ordinary Player definition: position `[480,450]`, size `[40,40]`, color `#ffffff`, `player.svg`, controls None and speed 0. Their menu scripts bind to that scene's actor.

Level contains the following **eleven** actors. Add them in this order to make the later table easy to follow; the form allocates a distinct instance identity for each. The complete project therefore has fourteen scene instances, including the three decorative menu actors.

| Level instance role | Definition or projection | Position | Visual size | Image |
| --- | --- | --- | --- | --- |
| Player | Saved RPG player projection | `[140,380]` | Inherit `[40,40]` | Inherit `player.svg` |
| Crystal 1 | Crystal definition | `[300,240]` | `[40,48]` | `crystal.svg` |
| Crystal 2 | Crystal definition | `[570,480]` | `[40,48]` | `crystal.svg` |
| Crystal 3 | Crystal definition | `[900,240]` | `[40,48]` | `crystal.svg` |
| Hazard | Hazard definition | `[600,300]` | `[128,96]` | `hazard.svg` |
| Gate | Gate definition | `[1080,380]` | `[28,560]` | `gate.svg` |
| Exit | Exit definition | `[1180,380]` | `[64,140]` | `floor.svg` |
| Top wall | Wall definition | `[640,100]` | `[1280,24]` | `wall.svg` |
| Bottom wall | Wall definition | `[640,660]` | `[1280,24]` | `wall.svg` |
| Left wall | Wall definition | `[36,380]` | `[24,560]` | `wall.svg` |
| Right wall | Wall definition | `[1244,380]` | `[24,560]` | `wall.svg` |

Keep **Use projection defaults** enabled for Player: size, color, speed, controls and image come from the saved projection. All other Level actors use explicit color `#ffffff`, controls None and speed 0. The scene viewport is the camera view, while the courtyard extends over a larger world area. See [2D scenes](SCENE_AUTHORING.md).

## Save eight ordinary scripts

Use **New script**, choose the listed starter, retain **Document**, and save each generated or edited TXT draft normally.

| New path under `documents/scripts/` | Starter or ordinary source | Purpose |
| --- | --- | --- |
| `controller.txt` | Empty Node, replaced with the complete public [controller TXT](../examples/topdown-collect/documents/scripts/controller.txt) | Shared score/health, collection deduplication, gate state and outcome events |
| `zone.txt` | Empty Node, replaced with the complete public [zone TXT](../examples/topdown-collect/documents/scripts/zone.txt) | Actual sensor entry: collect, hazard or exit |
| `door.txt` | Empty Node, replaced with the complete public [door TXT](../examples/topdown-collect/documents/scripts/door.txt) | Disable the gate's collision after `game.door_open` |
| `event-navigation.txt` | **Godot / Switch scene on event** | Route completion and failure events to a named scene |
| `event-audio.txt` | **Godot / Play audio on a project event** | Play the selected saved scene-audio track |
| `menu.txt` | **Godot / Runtime menu** | Start, outcome and paused menus |
| `pause.txt` | **Godot / Pause and resume on action** | Pause/resume on the named input action |
| `restart.txt` | **Godot / Restart current level on action** | Recreate the current scene and reset selected shared state |

Use the three linked programs as ordinary editable source, with their original licensing. This workflow does not require copying prepared author JSON or writing metadata by hand. Arbitrary gameplay source does not automatically gain a recognized parameter interface; the generic typed parameter form remains available. See [Scripts](SCENE_BEHAVIORS.md#create-scripts-in-studio).

## Connect the input map and project assembly

Create `documents/inputs/keyboard.json` through **Input map** with exactly two actions:

| Action | Physical key |
| --- | --- |
| `pause` | `KeyP` |
| `restart_game` | `KeyR` |

Explicitly remove the starter's sample `KeyA` binding from each action. Review, prepare the ordinary source draft and **Save**. Player's arrow movement comes from scene controls; menu navigation uses the menu runtime and does not require an additional custom action.

Open **Build & Run → Project assembly → New**. Save `documents/projects/game.json` as **From blank Crystal Courtyard**, add Start, Level, Win and Fail, select **Start** as entry, and select the saved keyboard map. Review all four member identities and save the assembly. See [Input maps](PROJECT_ASSEMBLY.md#project-keyboard-input-maps) and [Project assembly](PROJECT_ASSEMBLY.md).

## Add camera, sound, HUD and animation

These are separate scene-owned declarations. Select the appropriate scene in Build & Run before opening each facility; use its own **Review → Save** route so source, registration and scene relation are committed together.

### Follow camera

For Level, create `documents/cameras/level.json`: mode **Follow**, target the named Player instance, offset `[0,0]`, zoom `1`. Enable world limits with left `0`, top `0`, right `1280`, bottom `720`. This controls the game camera; editor pan/zoom is independent. See [2D camera](SCENE_CAMERA2D.md).

### Audio tracks and Win cue

| Scene / path | Resource | Role | Volume | Loop | Start mode |
| --- | --- | --- | --- | --- | --- |
| Level / `documents/audio/level.json` | `pickup.wav` | Effect | `0.35` | Off | Behavior |
| Same Level document, second track | `hurt.wav` | Effect | `0.35` | Off | Behavior |
| Win / `documents/audio/win.json` | `win.wav` | Effect | `0.35` | Off | Timeline, play at `0.05` seconds |

Level's tracks do not play merely because they exist: later event-audio bindings select them by name. Win's explicit timeline cue supplies its own play trigger. See [Scene audio](SCENE_AUDIO.md).

### State HUD

Create `documents/hud/level.json` for Level with two **State label** elements:

| State key | Prefix | Position | Size | Font size | Missing text |
| --- | --- | --- | --- | --- | --- |
| `score` | `Score: ` | `[40,48]` | `[400,48]` | `32` | `not initialized` |
| `health` | `Health: ` | `[40,104]` | `[400,48]` | `32` | `not initialized` |

Keep suffixes empty. These English runtime labels do not establish packaged Chinese/Japanese font closure. See [2D HUD](SCENE_HUD2D.md).

### Three crystal rotation tracks

For Level, create `documents/animations/crystals.json`, initially targeting Crystal 1. Choose **2D rotation**, duration `2` seconds, loop On, start `0` degrees and end `360` degrees. Review and save the first track.

Open the saved animation source, then **Edit animation**. In **Copy track**, select the saved Crystal 1 rotation track and choose Crystal 2 as target. Apply that copy locally; repeat from the same original track to Crystal 3. Review all three distinct track identities and targets, then **Apply to source draft → ordinary Save**. Copying tracks inside this editor does not publish author files until that final Save. See [Scene animation](SCENE_ANIMATION.md).

## Save eleven physics bodies together

Select Level and open **Scene physics**. Configure the first body, then use **Add initial body** for each remaining instance. Each body is a Box with offset `[0,0]` and collision mask `1`.

| Instance | Kind | Box size | Layer | Character response |
| --- | --- | --- | --- | --- |
| Player | Character | `[32,32]` | `1` | Slide |
| Crystal 1, 2 and 3 | Sensor, one body each | `[40,48]` | `2` | — |
| Hazard | Sensor | `[128,96]` | `2` | — |
| Gate | Static | `[28,560]` | `1` | — |
| Exit | Sensor | `[64,140]` | `2` | — |
| Top / bottom wall | Static, one body each | `[1280,24]` | `1` | — |
| Left / right wall | Static, one body each | `[24,560]` | `1` | — |

Save as `documents/physics/level.json`. Review the complete eleven-body source and registration changes before **Save physics and relations** once. The visual Player is 40 × 40 while its physical box is 32 × 32. The gate is initially a real collision obstacle; its script later disables collision without changing the instance identity. See [2D physics](SCENE_PHYSICS2D.md).

## Configure fourteen Level behavior bindings

Select Level → **Add scene behavior**, choose **Document** and `documents/behaviors/level.json`. Add a binding for every row below. The Instance selector means the saved scene instance, rather than its definition or projection document.

Use the generic parameter editor to insert **Number**, **Text** or **Boolean** values explicitly. Strings containing JSON are still **Text** parameters. After each binding, keep it in the local binding list before adding the next. Named pickers below load the saved context; they do not create missing scenes, actions or tracks.

| Binding(s) | Instance | Script | Parameters / named connections |
| --- | --- | --- | --- |
| 1: controller | Player | `controller.txt` | Number `score_goal` = `3` |
| 2–4: collectors | Crystal 1 / 2 / 3 | `zone.txt` | Text `kind` = `collect`; Text `player_instance_id` initially empty, then select Player from **Instances in this scene** |
| 5: damage zone | Hazard | `zone.txt` | Text `kind` = `hazard`; select the same Player for `player_instance_id` |
| 6: exit zone | Exit | `zone.txt` | Text `kind` = `exit`; select the same Player for `player_instance_id` |
| 7: physical door | Gate | `door.txt` | No additional parameters |
| 8: victory navigation | Player | `event-navigation.txt` | Text `event_name` = `game.complete`; Text `payload_filter` = `win`; select Win for Text `target_scene_id` |
| 9: failure navigation | Player | `event-navigation.txt` | Text `event_name` = `game.failed`; Text `payload_filter` = `lose`; select Fail for Text `target_scene_id` |
| 10: collection sound | Player | `event-audio.txt` | Text `event_name` = `game.collect`; select the saved Level `pickup.wav` track for Text `track_id` |
| 11: damage sound | Player | `event-audio.txt` | Text `event_name` = `game.hazard`; select the saved Level `hurt.wav` track for Text `track_id` |
| 12: pause action | Player | `pause.txt` | Select `pause` for Text `action_name`; Text `paused_text` = `Paused`; Text `resume_text` = `Release controls to resume` |
| 13: paused menu | Player | `menu.txt` | Text `title` = `Courtyard paused`; Text `display_mode` = `paused`; Text `items_json` as shown below |
| 14: in-play restart | Player | `restart.txt` | Select `restart_game` for Text `action_name`; Text `state_values_json` as shown below |

For scene or action connections, use **Connect behavior parameters by name → Load connection references**, select the saved assembly, then **Scenes in the assembly** or **Input actions**. Instance references use **Instances in this scene**. The audio helper loads the current scene's tracks; choose the track and `track_id`, then insert its identity.

Enter the paused menu's complete `items_json` value through one generic **Text** parameter:

```json
[{"id":"resume","label":"Resume game","command":"resume"},{"id":"finish","label":"Exit preview","command":"finish"}]
```

Enter restart's `state_values_json` through another **Text** parameter:

```json
{"score":0,"health":3,"door_open":false}
```

These small script-defined strings configure menu/state semantics; they are not scene or behavior documents to inject. The paused-menu string is currently manual author input, with no claim of a dedicated paused-menu item designer. Initial signal/event mappings remain empty: these scripts use the project event port directly.

Review all fourteen bindings and complete source, then **Save** once. First behavior creation commits its source, registration and scene relation together. See [Scene behaviors](SCENE_BEHAVIORS.md).

## Configure Start, Win and Fail menus

Create one first-behavior document for each remaining scene: `documents/behaviors/start.json`, `documents/behaviors/win.json` and `documents/behaviors/fail.json`. Each binds `menu.txt` to its own decorative Player instance.

| Scene | Text `title` | Text `display_mode` | Additional retry item |
| --- | --- | --- | --- |
| Start | `Crystal Courtyard` | `scene` | ID `start`, label `Start game` |
| Win | `You opened the courtyard` | `scene` | ID `retry`, label `Play again` |
| Fail | `Try the courtyard again` | `scene` | ID `retry`, label `Try again` |

For each, first insert Text `items_json` containing:

```json
[{"id":"finish","label":"Exit preview","command":"finish"}]
```

Then open the first-create menu helper, load the saved assembly and append the table's item with command **Retry** and named target **Level**. Appending changes the parameter fragment and invalidates the previous menu-directory capture. Explicitly **Load** the directory again and select the saved assembly again before editing state values; the reset is a fresh-read requirement, not an automatic save or an error. Select the new item in **Retry state values**, **Load** its values, and add Number `score` = `0`, Number `health` = `3` and Boolean `door_open` = `false`. Apply those values to the local parameter fragment. Review and save each behavior document normally.

Do not also bind the older retry-on-action starter to these menu pages. Choosing the retry menu item both enters Level and initializes its state. There are seventeen behavior bindings in the whole project: fourteen in Level and one on each of the other three scenes. See [Project menu](PROJECT_MENU.md), [Pause](PROJECT_PAUSE.md) and [Scene restart](SCENE_RESTART.md).

## Review, save, reopen and run the assembly

Reload Studio and reopen all four behavior documents through the ordinary sidebar. Check that their source and references survive. Inspect the assembled plan: four scenes, Start as entry, Level's eleven bodies and fourteen behavior bindings, a follow camera, two Level audio tracks, three crystal animation tracks and the score/health HUD. Imported media and Player's definition/projection relationship must remain intact.

Build and run **the assembly** `documents/projects/game.json`, rather than Level by itself. The scripts need the visit-bound project event/state ports, and menu retry supplies the initial values.

1. Choose **Start game** by click or menu focus navigation. Level begins with score 0, health 3 and a closed gate.
2. Move with the arrow keys. Collect all three crystals; each disappears and stops monitoring after its first accepted entry. Repeat crossings must not increase score again.
3. Approach the gate before collecting everything to check that it physically blocks passage. At score 3 it opens; pass through and enter Exit to reach Win.
4. Choose **Play again**. The new attempt restores all collectibles, Player's initial position, health 3, score 0 and the closed gate.
5. Enter, leave and reenter Hazard. One entry costs one health; merely remaining inside does not repeatedly damage. Three separate hits reach Fail; **Try again** resets the attempt.
6. During play press **P** or use the pause/resume controls. Movement, gameplay time and state stay frozen while paused. If movement was held at resume, release it before fresh input is admitted. Losing focus pauses; returning focus alone must not resume gameplay.
7. Resume before pressing **R** to restart the same Level. Check reset state and recreated instances. Use the paused menu's **Exit preview**, or Escape, to finish. Escape ends preview rather than acting as Pause.

Menus support clicks and keyboard focus/activation. In the acceptance driver, keyboard and mouse routes also check held-gesture release and scene-visit identity. Sound verification observes admitted collection/hazard play commands and Win's timed cue; that is separate from proving audible output on physical speakers. Camera and rotation-animation checks in this round establish ordinary GUI creation, saved declarations and inclusion in the build plan; they do not add independent runtime assertions for camera tracking or rotation progression.

## Lese control stays scoped to the author task

The saved-World catalog remains **32 operations: 23 reads, six pure parameter edits and three proposal operations**. The [eight host-task reads](LESELANG_CONTROL.md#host-task-read-scope) use a separate grant. Starting and cancelling jobs remain host actions. No worker, profile, grant or operation is added merely because this game combines existing editors.

The author probe compares the same complete GUI parameter fragments with the real Rust VM: generic scalar edits, named-reference insertion, menu append and retry-state edits. After normal Save/reopen, VM reads check actual saved document identities and the physics creation directory. Those runs request no proposals and produce no author writes. The program does not create the entire game autonomously.

Property edits, first behavior creation and first physics creation have existing separately reviewed proposal routes. Projection, scene, resource/subsystem creation, existing behavior/physics structural edits, input-map/assembly publication, build start/cancel and export/delivery remain control gaps. A saved read or pure edit does not grant any of those effects. The existing SDK's 32-operation World registry is full; further domain additions need deliberate scope design and normal permission/revision/preview/apply/recovery checks. Complete VM Strings still have a 4 KiB budget and must reject overflow rather than truncate. See [Lese coverage](LESELANG_CONTROL.md#coverage-and-control-gaps).

## Reproduce the separate probes

The [browser author driver](../scripts/tests/full-blank-topdown-smoke.mjs) and its [facility](../scripts/tests/helpers/full-blank-topdown-authoring.mjs) and [projection](../scripts/tests/helpers/full-blank-topdown-projection.mjs) helpers specify concrete inputs and operate real controls. Their complete JavaScript task constants are a scenario specification; they do not prepopulate the author scenes or metadata. Only official empty-template boilerplate is initialized by the harness. Project-library creation, native folder selection and an installed Studio session are outside that browser case.

With prepared absolute tool paths, run from the repository root and use fresh evidence directories:

```sh
VIENTO_LESELANG_WORKER=/absolute/path/to/leselang-agent-worker \
VIENTO_GODOT_BIN=/absolute/path/to/godot \
VIENTO_FULL_BLANK_TOPDOWN_OUTPUT=/tmp/new-full-blank-browser \
  node scripts/tests/full-blank-topdown-smoke.mjs /usr/bin/google-chrome

VIENTO_GODOT_BIN=/absolute/path/to/godot \
  xvfb-run -a node scripts/tests/full-blank-topdown-native-smoke.mjs \
  /tmp/new-full-blank-browser/author-final /tmp/new-full-blank-native
```

The [native driver](../scripts/tests/full-blank-topdown-native-smoke.mjs) consumes the retained GUI-authored workspace, resolves its actual registered identities, builds unchanged generated output and exercises real Godot windows. A second route tests a relocated generated-project ZIP with the staged author/original build paths unavailable; the retained browser author workspace remains preserved. Such a ZIP still requires Godot and its import/build phases. It is not a standalone game, a clean engine-free recipient environment or a current Studio installer.

Keep browser authoring, native gameplay, relocated source delivery and future installed acceptance as separate evidence. This task does not establish cross-launch progress, thirty-minute bounded sessions, platformer completion, other-backend parity, mobile/physical-device/GPU behavior, packaged multilingual fonts or standalone distribution.
