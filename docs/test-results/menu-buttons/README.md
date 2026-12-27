# Editing menu buttons in the working tree

The button form uses the same saved scene and assembly as the Lese `menu-edit` examples. Neither a typed edit nor a console result saves the author document. See the [author guide](../../PROJECT_MENU.md#edit-button-text-and-actions) and the [control interface](../../LESELANG_CONTROL.md#edit-a-menu-fragment).

## From a blank game

The source editor started from an initialized blank template, with an empty document and media registry. A separate sample supplied media. Chrome created the four scenes, their scripts, 17 bindings, the input map and assembly. The resulting registry has 32 documents and nine assets. The first menu in each scene started with the official Exit action. Eight button operations across the four scenes were compared to the Rust VM, including removing a temporary restart and inserting and moving Resume in the paused menu. All 98 VM calls used the saved project or local fragments. The editor performed the author writes.

The Linux game window and a fresh offline copy both passed 18 stages over seven visits with 22 captured frames each. The three animated visuals had 44 and 43 rotation samples respectively. The game in this check still supplied the action-based restart override as a string.

[Browser report](game-browser.json.gz) · [Game windows](game-windows.json.gz) · Paused menu at 390 px in [English](pause-en.png), [Japanese](pause-ja.png) and [Chinese](pause-zh-CN.png)

## Editing a saved menu

The separate menu exercise checked first creation, cancellation, reopening, changing a saved button and preserving an unrelated binding. A pending button edit paused the parent controls without retiring the earlier review. Cancelling restored the controls. Inserting the edit retired that review. The four console examples for adding, moving, removing and renaming returned matching fragments without creating write proposals. Only the regular editor Save updated the existing binding.

A copy made before behavior creation used six separate VM runs and explicit proposal review. The editor project and the Lese project both passed five stages over five visits in each of their original and offline windows. A further browser-only run exercised the input map return, two cancellations, selection retention, explicit save and a Lese lookup at the saved revision. It registered 11 documents instead of ten.

[Rename](rename.png) · [Console](compare.png) · [Menu browser](menu-browser.json.gz) · [Input map return](input-map.json.gz) · [Editor windows](menu-windows.json.gz) · [Lese windows](lese-windows.json.gz)

## Reproduce

Use a clean temporary directory, installed development dependencies, Chrome, Xvfb, Python with the Linux display libraries, the [native worker](../../LESELANG_CONTROL.md) and the project Godot binary. Set `VIENTO_LESELANG_WORKER`, `VIENTO_LESELANG_TEST_WORKER` and `VIENTO_GODOT_BIN` to those executables. The recorded tools were Node 24.21.0, LeseLang 0.5.1 and Godot 4.7.2 with the Viento audio shutdown fix. The reports include executable hashes.

```sh
case_dir="$(mktemp -d)"
export LIBGL_ALWAYS_SOFTWARE=1 PULSE_SERVER=unix:/nonexistent
VIENTO_FULL_BLANK_TOPDOWN_OUTPUT="$case_dir/game" node scripts/tests/full-blank-topdown-smoke.mjs
xvfb-run -a -s "-screen 0 1280x800x24 -nolisten tcp" node scripts/tests/full-blank-topdown-native-smoke.mjs "$case_dir/game/author-final" "$case_dir/game-windows"
VIENTO_CREATE_MENU_OUTPUT="$case_dir/menu" node scripts/tests/scene-behavior-create-menu-smoke.mjs
xvfb-run -a -s "-screen 0 1280x800x24 -nolisten tcp" node scripts/tests/menu-target-authoring-native-smoke.mjs "$case_dir/menu" "$case_dir/editor-windows"
xvfb-run -a -s "-screen 0 1280x800x24 -nolisten tcp" node scripts/tests/menu-target-authoring-native-smoke.mjs "$case_dir/menu/lese" "$case_dir/lese-windows"
VIENTO_CREATE_MENU_INPUT_RETURN=1 VIENTO_CREATE_MENU_OUTPUT="$case_dir/return" node scripts/tests/scene-behavior-create-menu-smoke.mjs
```

## Scope and reruns

The 15-file menu group passed all 197 checks, including real Godot windows. The focused command-line and VM group passed 51 checks. These groups overlap with the larger regression run.

The first 99-file regression run had 1,220 passes and one failure. The older parameter-repair test expected protocol 7 for a state controller. This project uses the existing protocol 10 for state entry triggers. The corrected test checks the precise initial, event and completion triggers in both the original build and reopened ZIP. All three checks in that test file passed in isolation. The complete 99-file rerun passed all 1,221 tests with no skips. The [regression summary](regression.json) records both attempts and hashes of the source reports.

The first test checkout lacked one earlier pause fixture. After restoring that fixture from the repository, the menu checks passed on the virtual display. Earlier browser assertions conflated disabling Save with losing review, and expected discard to forget the selected retry. The corrected checks verify both review retention and draft ownership. An offline game window disappeared during X11 discovery. The harness now takes a brief snapshot on its private display and releases it before waiting. A separate browser read raced HUD publication and received `world_recovery_required`. The harness now waits for the editor to finish both camera and HUD saves before checking the registry. The complete game was created again and both windows passed. No project recovery rule was relaxed.

[Checks and SHA-256 digests](checks.json) cover the compressed reports and selected screenshots. Local executable and workspace paths were removed. The reports retain the original run counts and screenshot hashes. Virtual displays, a software renderer and dummy audio were used. This exercise does not establish installed desktop parity, audible playback, hardware performance or a release.
