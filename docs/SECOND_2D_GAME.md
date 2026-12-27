# Make a second 2D game from Blank

[Download Sky Crossing – Second Chance](test-results/menu-recovery-order/Sky%20Crossing%20-%20Second%20Chance.viento.zip) · [Editor and playback checks](test-results/menu-recovery-order/README.md) · [First 2D game](FIRST_2D_GAME.md)

Start with **Blank** and the Godot backend. The player must get across a gap using moving platforms. Spikes cost one point on entry. The player can recover at a checkpoint, lose all health and retry, or finish on the far side. Everything below uses the built-in editor.

## Create the actors and import their media

Create three ordinary documents named Runner, Platform and Spikes. Use the same Platform document for all three decks. Create a fourth document for media, open it in the editor and insert [player.svg](../examples/topdown-collect/assets/player.svg), [hazard.svg](../examples/topdown-collect/assets/hazard.svg) and [hurt.wav](../examples/topdown-collect/assets/hurt.wav). Save the page. These original assets from [Crystal Courtyard](../examples/topdown-collect/README.md) are CC0.

In **Build and run**, create a 960 × 540 scene called Sky Crossing. Use the following centers and sizes in scene units. Pick the saved images and give both image actors a white tint. Use arrow controls at speed 220 for Runner. Other actors have no controls and speed zero.

| Actor | Center | Display size | Image or color |
| --- | --- | --- | --- |
| Runner | 120, 388 | 48 × 48 | player.svg |
| Platform, starting deck | 180, 456 | 360 × 32 | `#599b99` |
| Platform, moving deck | 460, 388 | 144 × 20 | `#9cedcb` |
| Platform, lift | 760, 348 | 156 × 24 | `#b294ee` |
| Spikes | 195, 418 | 54 × 48 | hazard.svg |

Save. Create another scene called **Out of health** at the same resolution. Place one stationary Runner instance at (480, 115). This instance will host the menu.

## Set up physics and the assembly

Select Sky Crossing, open **2D physics** and follow the [crossing setup](SCENE_PHYSICS2D.md#build-a-crossing-from-blank). Keep Runner's collision rectangle at **32 × 40** even though the artwork is larger. Use platformer movement, slide response, gravity 980, jump speed 420 and maximum fall speed 1100. Use static rectangles the size of each deck. Set one-way margin 3 and horizontal travel +128 at speed 64 on the moving deck. Set vertical travel −96 at speed 48 on the lift.

Add a fifth body for Spikes. Select **sensor**, use a 32 × 24 rectangle with offset (0, 4), layer 2 and mask 1. The other bodies use layer and mask 1. Review the five bodies and save.

Create an assembly from Sky Crossing, add Out of health and keep Sky Crossing as the entry. Save the assembly before picking scene references in the behavior editor.

## Create feedback in the level

1. Add a HUD state label and a bar anchored at the top right. Both use the key `health`. Give the label prefix `Health ` and suffix ` / 2`. Place the 170 × 14 bar at (−24, 44) with range 0–2 and fallback 2. Preview a numeric sample of 1. [See the checked HUD](test-results/full-blank-platformer/health-hud.png).
2. Create an audio track for `hurt.wav`. Choose effect, volume 0.45, no loop and behavior start. It should stay silent on entry.
3. Create a 0.6-second animation on Runner with a scale track. Open the saved animation in the animation editor and add an opacity track for the same instance. Set playback to **Instance** and add a non-looping clip named `Hurt` from 0 to 0.6 seconds. Apply the draft and save the document.

| Linear track | Key times in seconds | Values in order |
| --- | --- | --- |
| Scale | 0, 0.09, 0.19, 0.33, 0.6 | (1, 1), (1.2, 0.72), (0.94, 1.12), (1, 1), (1, 1) |
| Opacity | 0, 0.12, 0.23, 0.34, 0.46, 0.6 | 1, 0.4, 1, 0.4, 1, 1 |

## Bind the scripts

Use **New script** and save each Godot starter as a separate TXT. Leave its body unchanged. On Sky Crossing, create a behavior document and add these six rows. Fill available defaults first. For other fields, use the typed parameter editor. Use the reference pickers for instances, tracks, clips and scene destinations.

| Bind to | Starter | Settings |
| --- | --- | --- |
| Runner | [Checkpoint, fall recovery and finish](SCENE_BEHAVIORS.md#author-a-platformer-course) | Set `spawn_x` to 296. Leave the finish target empty. |
| Runner | [Character health and damage](SCENE_BEHAVIORS.md#character-health-and-recovery) | Set `max_health` to 2. Keep the default damage of 1. |
| Spikes | Physics sensor | Set `entered_event` to `hazard.entered` and leave `exited_event` empty. |
| Runner | Project event audio | Set `event_name` to `health.hurt`. Pick the effect track and Runner instance. |
| Runner | Event animation clip | Set `event_name` to `health.hurt` and select Hurt. |
| Runner | Switch scene on event | Set `event_name` to `health.depleted`. Pick Out of health as destination and Runner as payload filter. |

Review all six rows and save. The menu reads Runner's saved course and health settings.

## Put Try again first

1. On the Out of health scene, bind the project menu starter to the stationary instance. Set the title to **Out of health** and choose scene mode. Load the assembly, add a `retry` button named **Try again** targeting Sky Crossing and select **Append navigation button**.
2. Load the menu targets again and select the same assembly. Under **Menu state initial values**, choose **Try again** and select **Load current button values**.
3. Under **Character recovery**, select **Runner** and **Return to checkpoint with full health**. Choose **Add to state draft**. Check that the maximum health is 2, then select **Insert button state values**.
4. **Menu button order** now selects **Try again**. Choose **Move up** to place it above **Exit**. Review the behavior and save.

[See both controls](test-results/menu-recovery-order/README.md) or read about [other recovery modes](PROJECT_MENU.md#configure-character-recovery).

## Test a clean copy

Reopen the assembly and review it. Use **Export → Complete workspace** and download the ZIP. Import it into a fresh location. Select the assembly again, review, continue to **Build and run**, build the project and open **Window preview**.

- Walk right onto the spikes and wait. Health stays at 1/2. Cross the checkpoint, turn back, hit the spikes and press Enter. You should return with full health at the checkpoint. Walk off the right edge once. After respawning, jump right with Space twice to reach the finish. Escape closes the result.
- Launch another preview. Touch the spikes twice without crossing the checkpoint. Retry should now return to the starting deck. Lose again, press Down and confirm **Exit**.

To try many retries in one window, choose [Extended playtest](PROJECT_PLAYTEST.md) on the restored assembly. Repeat the second route with **Try again**. The visit count should increase each time and the final summary should show no pending work after a normal close.

If Runner returns with the wrong health or position, check the target scene and saved bindings. Reload the menu targets and add the recovery settings again after changing a binding or maximum health. The runtime clears the checkpoint when the session ends.

## Add optional checkpoint saves

This extension starts with a saved **Second Chance** assembly. Keep a separate copy if you want to compare the two versions. To try the finished example, import the [checkpoint workspace](test-results/checkpoint-progress/Sky-Crossing-Checkpoint.viento.zip) into an empty location. Keep its [matching profile](test-results/checkpoint-progress/checkpoint-profile.json) outside the workspace. If you made your own project, follow the steps below to get a profile for its own IDs.

1. Choose **New script → Godot / Save and resume a checkpoint**. Save the unmodified TXT as `documents/scripts/checkpoint.txt`. Keep the original course on Runner.
2. In the input editor, create or edit a map with `save_checkpoint` on **S** and `continue_checkpoint` on **C**. Remove placeholder keys. Each action needs a physical key of its own. Check the draft, apply and save. For an existing map, retain the other actions.
3. Open the saved assembly, select the input map, review both member scenes and the entry, then save. In Sky Crossing's behavior management, register the new script as a reference. This saves the link only.
4. Open the existing behavior list. Add one binding to **Runner** and choose the saved checkpoint script. Fill missing parameters. Under named references, load the saved assembly, pick the checkpoint on this character and select the `course_binding_id` row. Insert it. Resolve missing or shared keys before choosing **Download save profile**. The JSON describes the selected keys and slot. It contains no player values.
5. Review the seventh binding and apply the draft. Use ordinary **Save**. Check the assembly again and rebuild. If you change the course or its input map later, reload the references and check the profile again.
6. [Launch with the explicit profile](GAME_PROGRESS.md#run-a-godot-project-with-progress) and a separate player data root. Reach the checkpoint, press **S**, wait for **Saved** and close the game. Reopen it with the same grant and press **C** before crossing the flag. [Continue Sky Crossing](GAME_PROGRESS.md#continue-sky-crossing) describes fall counts, retry and recovery.

The original six bindings and the standard preview still work without a profile. The [acceptance run](test-results/checkpoint-progress/README.md) follows an actual Studio export through restore, rebuild, interrupted saves and relaunch.
