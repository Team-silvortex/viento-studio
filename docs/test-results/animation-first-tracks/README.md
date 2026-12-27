# Three motions in the first animation save

[Try the form](../../SCENE_ANIMATION.md#add-animation-to-a-scene-for-the-first-time) · [Use Lese](../../LESELANG_CONTROL.md#create-animation-tracks) · [Build the entire game](../../FIRST_2D_GAME.md) · [File checksums](checks.json)

On 2026-12-27 (Asia/Shanghai), the Linux source editor created a three-track animation through two independent entry points. We also made two complete games from a blank template and ran each in its original and relocated project.

## Author and reopen

| Form | Lese console | Competing save |
| --- | --- | --- |
| [![Inspect three tracks and their individual targets](form-en-1280.png)](form-en-1280.png) | [![The Lese review in Japanese](lese-ja-390.png)](lese-ja-390.png) | [![The editor keeps the local settings after a conflict](conflict-zh-CN-390.png)](conflict-zh-CN-390.png) |

The [three browser cases](browser.json) used separate copies of the same scene. The form and Lese reviewed and committed equivalent ordered tracks with distinct IDs. Both opened the exact saved source in the editor. The checks compare authored values and sampled motion across the two runs. The third case introduced a different saved document between review and application. Studio rejected the stale review, kept both local tracks available for copying and left the competing file intact. The [single-track path](single.json.gz) was rerun independently.

The browser checked the interface at 390 CSS pixels in Chinese and Japanese and 1,280 in English. The native Rust VM used LeseLang 0.5.1. Its isolated `animation-create` catalog has four reads and one reviewed proposal. The 32 operations under the default World scope are unchanged. A missing grant, cancellation, a stale scene and a second application cannot silently write a file. A lost reply after dispatch requires checking the saved result before another attempt.

## Follow the same crystal art into a playable game

Both blank projects finished with 32 registered documents, nine assets, four scenes, 11 physics bodies and 17 behavior bindings, including 14 in Level. Three different crystals rotate from zero to 360 degrees in two seconds. For the second author, the original single track was saved first and the other two were copied in the saved-source editor. The verification compares target IDs with the saved Lese catalog and observes the artwork separately from its physics body.

| Authoring route | Editor | Real Godot windows | Steps per window | Rotation checks per window |
| --- | --- | --- | ---: | ---: |
| One initial review | [Browser](initial-browser.json.gz) | [Original and relocated](initial-game.json.gz) | 18 over 7 visits | 43 samples |
| Copy after Save | [Browser](copy-after-save-browser.json.gz) | [Original and relocated](copy-after-save-game.json.gz) | 18 over 7 visits | 43 samples |

All four windows showed all three animated artwork nodes, crossed four quadrants and wrapped. The maximum observed angle error was below 0.000031 degrees. The checks also covered fixed bodies, pause, keyboard and pointer play, loss, victory and restart. The source and example inventories were unchanged. The relocated package here is the generated Godot project. [Independent Linux player export](../linux-player/README.md) has its own test.

## Repeat

Use a disposable checkout with the core WASM, Chrome, Xvfb, software rendering and a private home. Point `VIENTO_GODOT_BIN` and `VIENTO_LESELANG_WORKER` at the verified local binaries. Use an empty `$case` directory. These commands do not need a running user project.

```sh
set -eu
export PULSE_SERVER=unix:/nonexistent
node scripts/tests/animation-track-workflow-smoke.mjs
for route in initial copy-after-save
do
  VIENTO_TOPDOWN_ANIMATION="$route" VIENTO_FULL_BLANK_TOPDOWN_OUTPUT="$case/$route" \
    node scripts/tests/full-blank-topdown-smoke.mjs
  xvfb-run -a -s "-screen 0 1280x800x24 -nolisten tcp" \
    node scripts/tests/full-blank-topdown-native-smoke.mjs "$case/$route/author-final" "$case/$route-game"
done
```

The focused run passed 1,016 tests across 91 files with the native worker, Rust core, WASM and Godot enabled. An earlier sprite test could not decode the framed run until the test reader received the generated project's actual capabilities. The corrected reader checks all frames and the original assertions still apply. This editor change keeps the animation file format, Godot adapter and runtime protocols intact.

The two blank-project browser and two window logs omit absolute tool and scratch paths. [Checksums](checks.json) distinguish the source receipts from the stored gzip files. Only the illustrated screenshots are included here. This scope used virtual displays and dummy audio. Installed-software and physical device checks remain open.
