# Playtest a game with saves

Use **Playtest with saves** in the Linux source editor to test Continue or checkpoint logic across launches. Each launch uses one frozen Godot assembly and one reviewed Studio slot. Running a build will open a game window and execute its scripts. Use a project you trust.

[2D workflow](FIRST_2D_GAME.md) · [Save format](GAME_PROGRESS.md) · [Extended playtest](PROJECT_PLAYTEST.md) · [Task read](LESELANG_CONTROL.md#inspect-a-playtest-save)

## Try a complete example

| Game | Project copy | Save profile | First launch | Next launch |
| --- | --- | --- | --- | --- |
| Crystal Courtyard | Copy [the example](../examples/topdown-collect/README.md) into a workspace | [progress-profile.json](../examples/topdown-collect/progress-profile.json) | Choose **New Game**, collect a crystal and press **S**. Wait for the save receipt. | Choose **Continue**. Check the crystal stays collected and health is restored. |
| Sky Crossing | Import [the checkpoint project](test-results/checkpoint-progress/Sky-Crossing-Checkpoint.viento.zip) | [checkpoint-profile.json](test-results/checkpoint-progress/checkpoint-profile.json) | Run right to the checkpoint and press **S**. Wait for the save receipt. | Press **C** to return to the checkpoint. |

1. Start the [source editor](../README.md#run-from-source) with the local Godot adapter available. Choose the **assembly** under **World & objects**, review its build plan and continue to **Build and run**.
2. Select **Build project**. A previously generated assembly can also be verified and selected in the backend project list. Changes to author files require a new build.
3. Expand **Playtest with saves**. Choose a JSON profile or [set it up in the editor](#draft-a-profile-in-the-editor). A profile names the game, assembly, slot, content version and permitted keys. It contains no player values. A profile on its own cannot add saving to a game.
4. Select **Review save slot**. Check the slot name and content version. Expand **Allowed fields** for the exact list. An empty slot creates no file. A populated one shows its generation, field count and revision prefix.
5. Select **Play with this slot**. This uses the interactive window runner, including its five-minute timeout. During gameplay, only an explicit save request by a behavior can write values. Observe the receipt below the controls.
6. Close the game or select **Cancel task**. Closing the build dialog only stops observing that window. It leaves the host task running. Review the slot again for the next launch. Each review can launch at most once.

A profile must be valid UTF-8 JSON up to 64 KiB. Use a separate slot ID for independent experiments. Copies with identical game, assembly and slot IDs deliberately share the same Studio slot. Content version and selected keys govern compatibility. The current frozen assembly must support the progress port.

## Draft a profile in the editor

The [desktop walkthrough](test-results/desktop-panels/README.md) covers both inline entry and loading a profile file in each example game.

1. Select a frozen assembly with save support. Open **Playtest with saves** and choose **Set up here**. The game and assembly IDs come from the verified build. If those IDs are unavailable, use an existing profile or rebuild the assembly.
2. Use the default slot `main` and content version `1` for the first test. A slot starts with a lowercase ASCII letter and contains up to 32 lowercase letters, digits or hyphens. The content version is an integer from 1 to 1,000,000,000.
3. In **Save fields**, list 1 to 32 distinct shared-state keys separated by commas or line breaks. Use the exact spelling and case from the scripts. The draft sorts the keys. Invalid or repeated entries require correction.
4. Check **View profile JSON**. **Select all JSON** selects the entire profile so you can copy it and keep a file for a later session. Closing the dialog discards the draft.
5. Select **Review save slot** before starting a game. Editing a field invalidates the review even if an autofill operation skipped the normal input event. A stale review cannot launch the game.

The form prepares a description in memory. It never reads or writes a slot while you type. The [Lese form of the same operation](LESELANG_CONTROL.md#draft-a-playtest-profile) starts with a saved assembly, so rebuild after editing it before comparing the two profiles.

## Move a playtest save between editors

Use this when a tester needs to hand off one playthrough. Install or rebuild the same trusted game in both editors. Supply the same profile separately. A project ZIP may be used to move the **game**. The transfer file carries the **save**.

1. **Send.** Stop the game, review its slot, open **Transfer a playtest save** and select **Export save**. A ready slot is required. In the Linux desktop build, choose a location for the new `.viento-progress.json` and confirm **Save**. In Chrome, check the browser downloads. Expand **Transfer file SHA-256** to compare the whole digest with the recipient. Store the file privately outside workspaces and build output. It contains plaintext gameplay data.
2. **Compare.** In the other editor, review the destination slot. Select **Choose transfer file**, then **Review import**. Choosing a file alone sends nothing. Review sends the file to the local host. Check the source and destination versions, the full file digest and the four groups of field names. A matching digest only detects changes to the file. Confirm its origin separately.
3. **Decide.** Select **Import into empty slot** to create a save. Replacing a save is a full replacement, including any fields listed as removed. Export the previous save before replacing it if you need a backup. Check the confirmation box and select **Replace save**. Equal fields and values need no write. **Back to slot and recheck** drops the comparison and refreshes the target without importing.
4. **Resume.** Verify the new local generation and revision. Review the slot again and select **Play with this slot**. To carry progress back, export the new save from this editor and perform the comparison again at the original destination.

A fresh import starts at local generation 1. A replacement advances the destination generation by one. Neither imports the source commit history. A change to the selected file, profile, reviewed build or destination invalidates the reviewed operation. Review again after five minutes of inactivity. If an import response is missing or uncertain, inspect the slot before doing anything else. Closing the panel cannot undo a dispatched write.

In the [Linux desktop check](test-results/desktop-progress/README.md), the file chooser appears only after the host checks the reviewed build, slot and file digest again. Cancelling leaves the slot unchanged. Keep the file outside project, resource and preview-data folders. If Studio cannot confirm the save, check the destination and compare the digest before considering another export. A browser download request alone cannot confirm a write to disk.

The editor and [command line](PROGRESS_TRANSFER.md) share the same file format and comparison rules. The interactive import uses a short-lived review in the local build host. Only the comparison, revision pins and final outcome go back to the panel. A [Lese plan query](LESELANG_CONTROL.md#compare-a-reviewed-playtest-transfer) can check the active comparison without reading player values. See the [two-way browser exercise](test-results/editor-transfer/README.md) for a complete round trip.

## Recover an interrupted playtest save

Close the game and review the same profile in **Playtest with saves**. Keep the current assembly selected. A blocked slot cannot be opened or transferred. A review reads the existing transaction. The decision is yours.

| What Studio finds | What to do |
| --- | --- |
| A live writer or a lock it cannot verify | Let the writer finish. Review later. The panel offers no recovery action. |
| An unowned pending file | Preserve the files and inspect the slot. Studio will not infer an owner or discard a candidate. |
| A complete candidate and the unchanged previous save | Check the proposed generation, save ID and digest. **Restore this save** replaces any previous progress with the exact pending bytes. |
| A save already published with its transaction still pending | **Acknowledge save** confirms that version. The stored file and generation stay unchanged. |

Expand **Check the save ID and digests** to compare the full identity and transaction evidence, then tick the confirmation box before applying. **Decide later** releases the decision and leaves the files in place. Reopening a decision requires a new slot review.

After confirmation, verify the displayed generation and digest. Select **Review save slot** again before continuing or exporting. A concurrent confirmation or a changed file invalidates the proposal. If the outcome is uncertain, inspect the same slot. Recovery can change from **Restore this save** to **Acknowledge save** after publication. Never repeat a previously dispatched recovery.

This uses the [existing Linux save transaction](GAME_PROGRESS.md#recover-an-interrupted-save) with the Studio preview root. The [native Lese query](LESELANG_CONTROL.md#inspect-a-reviewed-playtest-recovery) can compare the decision. Only an explicit user action applies it. See the [interrupted editor sessions](test-results/editor-recovery/README.md).

The [desktop recovery checks](test-results/desktop-recovery/README.md) repeated both decisions in both example games. Each test confirmed the same revision through Lese and compared the resumed checkpoint or score with a fresh ordinary run.

[The prepared editor report](test-results/prepared-editor/README.md) covers all three checks with a separate Chrome window and the packaged Linux host. It records native ZIP delivery separately.

## Decide which run to use

| Entry | Duration or purpose | Save access |
| --- | --- | --- |
| Window preview | Short check of the selected build | None |
| Extended playtest | Up to 45 minutes of aggregated observations | None |
| Playtest with saves | Short interactive run, 5 minutes per launch | One explicitly reviewed Studio slot |
| Headless test and replay | Finite automated checks | None |
| Linux standalone export | Independent player | Session only |

The panel is available only in the loopback Linux build host with the compatible Godot adapter. Set `VIENTO_DISABLE_PROGRESS_PREVIEW=1` on that host to turn it off. The source editor has separate [browser and engine evidence](test-results/editor-progress/README.md). The installed candidate still needs its own acceptance.

## Understand the result

- **Saved** counts confirmed commits. Stopping the game afterwards preserves these commits. A successful run with zero saves made no durable change through this port.
- **Rejected** means a request was refused. Check the game identity, profile selection, slot revision and the game's own save conditions.
- **Unknown** means the host cannot confirm the final result. Stop the game and inspect the slot before trying another write. A failed or cancelled task alone does not determine the outcome of a save.
- **Save unopened** means the run did not open a slot. If another process changed it after review, the host stops before launching the game. Read the new revision and review again.
- Busy, interrupted, incompatible, corrupt and foreign slots cannot start a run. Leave an active writer alone. [Review interrupted Studio writes](#recover-an-interrupted-playtest-save) in this panel. Keep a damaged slot intact and use a separate slot for experiments.

## Data ownership

Studio keeps its own preview data under `${XDG_DATA_HOME:-$HOME/.local/share}/io.viento.studio/preview-data`. The store appends `game-progress/<gameId>/<assemblyId>/<slotId>/progress.json`. The normal hosted CLI's default player root is the parent of `preview-data`. Author workspaces, source delivery, standalone ZIPs and build caches do not carry these files.

After stopping the game, inspect the same slot from a terminal in the source checkout with the editor's account and XDG settings. Use the identical profile. Keep the resulting values private.

```sh
profile=docs/test-results/checkpoint-progress/checkpoint-profile.json
preview="${XDG_DATA_HOME:-$HOME/.local/share}/io.viento.studio/preview-data"
node scripts/game-progress.mjs --command inspect --profile "$profile" --data-root "$preview"
```

Use [reviewed progress transfer](PROGRESS_TRANSFER.md) for explicit local migration. The [Lese task query](LESELANG_CONTROL.md#inspect-a-playtest-save) sees receipt counts and identifiers. It cannot retrieve player values, choose a path or request a write. The regular runtime inspector and local session records can contain gameplay values.

For host implementers, [review input](../engine/project-progress-preview.mjs), [file comparisons and import receipts](../engine/project-progress-transfer.mjs), [recovery decisions](../engine/project-progress-recovery.mjs) and [task results](../engine/project-progress-task.mjs) are portable data contracts. The [build host](../scripts/lib/project-progress-preview.mjs) owns the selected directory, verifies the frozen assembly and retains a single pending selection. The runtime pins the reviewed revision, including the absence of a file. Later writes use the same conditional save and recovery machinery as the hosted CLI.
