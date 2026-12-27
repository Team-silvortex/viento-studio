# Add and remove keys in a saved input map

On 2026-12-27 the editor and the Lese console produced the same two frozen inputs on separate copies of [Sky Crossing](../checkpoint-progress/README.md). Each edit changed one file out of 53. Four builds kept their 156 frozen files unchanged across 12 Godot processes. The control copy matched its initial hashes at the end.

## Repair and add an alternative

1. Keep S on `save_checkpoint`. Put S after P on the pause action. Recheck the assembly and open the warning on `/actions/2/keys/1`. The editor selects the exact second key. Discard the first proposal, reopen the warning, remove S from pause and review the text. In the other copy inspect, preview and approve the same operation through `input-map-bindings`. In both cases the previous warning cleared, pause kept P and the saved map kept S on save.
2. Play each repair in three fresh processes with the same private save slot. After a hazard hit, S recorded one checkpoint. T did nothing at the start (x = 120). C continued once at x = 296. Each launch that read the slot used its exact saved revision and left it unchanged.
3. Reopen each saved repair and add T to `continue_checkpoint` alongside C. Repeat the save and try C and T separately. Each key produced one `course.respawn` at x = 296 with two health points and zero falls. The example prompt shows its first key, C. The edit did not rewrite the game's prompt or scripts.

| Check | Evidence |
| --- | --- |
| Entry and draft | [Build issue](diagnostic.png) · [Remove](removal.png) · [Add](addition.png) · [Recheck](rechecked.png) |
| Small displays | [Chinese editor](form-zh-CN.png) · [Japanese console](console-ja.png). Both surfaces also passed the English layout check at 390 × 844 with action heights of at least 44 CSS pixels. |
| Game response | [T before](inactive.png) · [T after](continued.png) |
| Receipts | [Summary and hashes](checks.json) · [Editor](editor.json.gz) · [Game](runtime.json.gz) |

## Failures and repeat checks

The first editor run saved successfully but lost the next action during index replacement. A second run held the new index response and reproduced the problem. The World button could open against an index about to disappear. The fixed editor holds the entry during save and index replacement. The third run verified that an attempted click did nothing, and that the author could explicitly open it after the new index arrived. The trace includes the failed attempts.

The initial game driver read an option before initialization. Its corrected run produced all 12 session receipts. A missing assertion import also broke the first shared VM test run. The repeated group passed 9/9. [Regression results](regression.json) include intermediate runs and the final 970/970 checks across 86 files. Groups overlap. Checks include stale source edits, permission withdrawal, cancellation, replay, position and key ownership, exact text preservation, and limits on the last and sixteenth keys.

A [separate repeat](legacy.json) of the [missing-action workflow](../input-action-add/README.md) passed all four routes across ten additional processes. The original fallback case still left C with the menu, ignored C for continue and accepted A. These sessions are separate from the 12 above.

## Reproduce

Use Linux, a private X display, isolated sound, the [checkpoint prerequisites](../checkpoint-progress/README.md) and an empty private directory below `/tmp`. Import [the companion](../checkpoint-progress/Sky-Crossing-Checkpoint.viento.zip) with Studio's workspace importer. Use the disposable imported author root including registration files. Set `VIENTO_LESELANG_WORKER` and `VIENTO_LESELANG_TEST_WORKER` to the verified 0.5.1 worker and `VIENTO_GODOT_BIN` to the tested local Godot 4.7.2 build with the audio shutdown fix.

```sh
export VIENTO_CHECKPOINT_INPUT_SOURCE="$imported_copy"
export VIENTO_CHECKPOINT_BINDING_OUTPUT="$work/editor"
node scripts/tests/checkpoint-binding-smoke.mjs
node scripts/tests/checkpoint-action-native-smoke.mjs "$work/editor" "$work/games" --bindings
```

The editor ran from a Linux source checkout in Chrome 159 on Node 24.21.0. This check covers one existing action at a time, a specific saved assembly and a native Lese worker. It does not verify a desktop installation, keyboard hardware, arbitrary game scripts or automatic rewriting of prompts.
