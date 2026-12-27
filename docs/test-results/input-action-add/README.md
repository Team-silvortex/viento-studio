# Repair a missing action from Build review

Local working tree, 27 December 2026. Chrome 159, native LeseLang 0.5.1 and Godot 4.7.2 with the repository's audio cleanup patch ran on Linux. Each repair used a fresh, disposable copy of [Sky Crossing with checkpoint saves](../checkpoint-progress/README.md). All four repairs resolved warning 0 on the original assembly and survived a fresh build and relaunch.

## What the author saw

The input form already supported **Add action**. A saved warning now opens it with the missing name and an available physical key. The [source diagnostic](warning.png) led to the [complete before and after text](form.png). Discarding the first draft produced no request and no saved change. Reopening, checking and applying still required an ordinary Save. The form displays the map path as read-only while editing. [The second game check](creation.json.gz) separately created a map in Crystal Courtyard and returned to the original assembly through both authoring paths.

The console ran the suggestion, preview and proposal programs. A single explicit application submitted only the proposal ID. The original and proposed source stayed visible and unchanged through language switches. Both interfaces were checked at 390 by 844 pixels in English, Simplified Chinese and Japanese. See the [form in Japanese](editor-ja.png), [console in Chinese](lese-zh-CN.png) and [same-target recheck](resolved.png).

| Initial layout | Saved addition | Independent launches for each of the form and console |
| --- | --- | --- |
| Continue on C, no save action | `save_checkpoint` on S | Reach the flag and save once. Reopen and continue with C. |
| Save on S, menu on P and C, no continue action | `continue_checkpoint` on A | Save. Reopen and try C alone. Reopen again and continue with A. |

Only the input map changed in each 53-file snapshot. Both surfaces produced equal source bytes and equal build snapshot IDs for the same layout. The two layouts had different snapshot IDs. All 156 original files per build stayed unchanged. Each of ten launches produced exactly one new session record, identical to its CLI receipt. Each private profile advanced to generation one once. Relaunches left it unchanged.

In both fallback cases the old **C** key left the character at x = 120 with no respawn and one scene visit. The [prompt displayed A](continue-on-a.png). Pressing **A** generated one `course.respawn`, two visits and a [return to x = 296](continued.png) with full health and zero falls. The menu kept both shortcuts. This checks that C no longer continues a saved game. The sample has no menu behavior bound to that action.

## Checks and limits

- [Source and capture hashes](checks.json), [browser and real VM results](editor.json.gz), [runtime receipts and positions](runtime.json.gz) and [test groups](regression.json). The groups overlap. The final run covers 78 files and 824 tests, with no failures or skips.
- The first VM fixture asked to suggest a key for an existing action. It correctly returned no suggestion. The corrected case uses a missing action. The first runtime inventory comparison rejected two expected session records. The final check pins every original file, permits exactly the new named record and verifies its complete contents on each launch.
- The tests cover stale sources, lost permission, cancellation, expiry, altered receipts, no replay, complete source preservation, denied cross-scope approval and secondary keys. A real checkout installation, hardware keyboards and running arbitrary user scripts are outside this check. The source form and console used temporary development servers. The game ran on private X displays and isolated audio.

## Reproduce

Use an empty private directory below `/tmp` and the test tools from the [checkpoint check](../checkpoint-progress/README.md). Set `VIENTO_LESELANG_WORKER` and `VIENTO_LESELANG_TEST_WORKER` to the same verified 0.5.1 executable and `VIENTO_GODOT_BIN` to the tested Godot executable. Import the companion author archive into a fresh directory using Studio's workspace importer. Supply the imported author root, including its registration files.

```sh
export VIENTO_CHECKPOINT_INPUT_SOURCE="$imported_copy"
export VIENTO_CHECKPOINT_ACTION_OUTPUT="$work/editor"
node scripts/tests/checkpoint-action-smoke.mjs
node scripts/tests/checkpoint-action-native-smoke.mjs "$work/editor" "$work/games"
```

The optional creation repeat takes the blank tutorial's separate `author-final` folder in `VIENTO_CREATE_MAP_SOURCE` and a fresh `VIENTO_CREATE_MAP_OUTPUT` directory. Run `node scripts/tests/input-map-create-smoke.mjs`. Use the [control guide](../../LESELANG_CONTROL.md#add-an-action-to-a-saved-layout) for scope and review details.
