# Editing state values for action retry and restart

In a saved behavior or a new binding, authors can choose individual reset values, review them in the containing behavior and decide when to save. The [editor guide](../../SCENE_BEHAVIORS.md#edit-retry-and-restart-values) describes the controls. The [Lese guide](../../LESELANG_CONTROL.md#edit-retry-and-restart-values) covers the matching read and three pure edits.

## From an empty workspace

The [first game](../../FIRST_2D_GAME.md) was assembled twice from a blank template. The first animation route creates all three tracks together. The second copies a track after saving. Each run saved 32 documents and imported nine assets. Of the 17 bindings, 14 belong to the playable level. The restart form started with health 100. An invalid draft was discarded. The form then kept score 0, changed health to 3 and added the boolean `door_open` with value `false`. The flow did not supply the table with prebuilt state JSON.

Both runs compared the complete resulting parameters with a read, a replacement, two individual sets and a removal in the real Rust VM. Each full browser run recorded 101 VM calls, zero proposals and zero VM author writes. The editor owned the saves. On a 390 CSS pixel viewport, Apply and Discard were visible and the parent actions stayed locked. Screenshots cover [English](restart-en.png), [Japanese](restart-ja.png) and [Chinese](restart-zh-CN.png). The final first-save route also checked keyboard focus after applying the values.

| Animation route | Browser report | Game report | Original / relocated |
| --- | --- | --- | --- |
| First save | [Report with 23 capture hashes](game-browser.json.gz) | [Both windows](game-windows.json.gz) | 7 visits and 18 stages each |
| Copy after saving | [Report with 23 capture hashes](copy-browser.json.gz) | [Both windows](copy-windows.json.gz) | 7 visits and 18 stages each |

The four actual game windows used keyboard input and each produced 22 screenshots. The browser's 84-file author inventory matched the inputs and final inventories from its game verification. The replay exercised in-play restart and menu-driven retry. The games ran on Godot from the original project and an extracted generated-source ZIP. These rows do not establish that the independent action retry script was used by the blank-game menus.

## Reopening, saving and changing a dependency

The driver started with two fresh copies of the bundled project. One kept the existing action restart on Level. The other used the saved retry starter on the failure page, with the same destination and values as its original Retry button. Only the copy's setup changed. The original example was fingerprinted before and after each test.

| Operation | Result |
| --- | --- |
| Edit, discard and re-enter | [Retry form](retry-edit.png) restored 100 on discard. Explicitly applying 3 returned focus to the right parameter. |
| Check, apply to the source and save | Each case issued one version-checked ordinary Save. It changed only the affected behavior document. The full bytes matched the expected correction and the reopened form showed 3. |
| Load each [console example](restart-console.png) | Four examples per case returned the exact expected text. Each used one read. No new save or application appeared. |
| Edit the script after review | [Conflict](retry-conflict.png) retired stale approval. The form kept health 2, the unsaved source kept a separate whitespace change, disk kept health 3 and the external script stayed intact. |

See the [retry](retry-browser.json.gz) and [restart](restart-browser.json.gz) reports for the per-file hashes, saved request, focus target, returned values and conflict checks. The console load-example confirmation was accepted only for that precise prompt.

## Repeat the checks

Use a fresh temporary directory and the repository development dependencies. The recorded Linux runs used Node 24.21.0, Chrome 159, Xvfb, Python, the native LeseLang 0.5.1 worker and Godot 4.7.2 with the Viento audio shutdown fix. Set `VIENTO_LESELANG_WORKER`, `VIENTO_LESELANG_TEST_WORKER` and `VIENTO_GODOT_BIN` to the matching executables. Keep the worker and engine available for the browser and child processes.

```bash
case_dir=$(mktemp -d /tmp/viento-state-check-XXXXXXXX)
for kind in retry restart
do
  VIENTO_STATE_VALUES_KIND="$kind" VIENTO_STATE_VALUES_OUTPUT="$case_dir/$kind" node scripts/tests/scene-behavior-state-values-smoke.mjs
done
for route in initial copy-after-save
do
  VIENTO_TOPDOWN_ANIMATION="$route" VIENTO_FULL_BLANK_TOPDOWN_OUTPUT="$case_dir/$route" node scripts/tests/full-blank-topdown-smoke.mjs
  xvfb-run -a -s "-screen 0 1280x800x24 -nolisten tcp" node scripts/tests/full-blank-topdown-native-smoke.mjs "$case_dir/$route/author-final" "$case_dir/$route-windows"
done
```

## Scope and earlier attempts

The final 115-file regression run passed all 1,297 checks without a skip. It included the separate native action retry and restart cases, the original and relocated keyboard flows, the desktop browser modules, CLI, HTTP and real Rust VM. The smaller groups in the [regression record](regression.json) overlap. The record retains failed attempts, their test names and report digests.

An early console fixture lacked the new scope. A test realm passed a foreign parameter declaration to a strict validator. Fixing the fixture exposed a real lock error that prevented the owning form from applying its own values. An early browser assertion omitted the workspace prefix, and another run waited for the example confirmation. A separate Chrome check found that the old Apply button held focus while the parent was still disabled. The final tests check the destination after unlocking it.

One earlier game run terminated on SIGTERM after the last capture. It is excluded from the passing pairs. A fresh replay passed before the final browser and game runs. The copy-after-save route predates the keyboard focus fix. Both saved forms and the from-blank first-save route ran again with that fix.

[Report hashes and limitations](checks.json) list the compressed evidence and selected screenshots. Local paths were removed from the shared reports. Only selected screenshots are included. The game checks used virtual displays, software rendering and dummy audio. They establish neither audible device output nor installed desktop parity.
