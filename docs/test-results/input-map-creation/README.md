# Alternate keyboard layout from a saved game

Working tree, Linux, 2026-12-27. A disposable [blank-authored game](../behavior-state/README.md) already had four scenes and an input map. The editor and Lese each created a second map in their own copy. The player presses P to pause and T to restart. The original R layout remains available.

| Step | Observation |
| --- | --- |
| Start from the saved author project | The same 84 original files at entry and exit |
| Create through the map form | Opened from the assembly, checked the draft and returned after ordinary non-forced Save |
| Create through Studio's Lese console | Five scoped calls and one explicit approval by ID. A later run also read the saved actions and keys by their new document ID |
| Inspect before selecting | Exactly two additions in each copy, the alternate JSON and its registration. The assembly still selected the original ID |
| Select and save in the assembly form | One versioned update to `documents/projects/game.json`. Both input files, registration records and every other file stayed unchanged |
| Build each result and run both source and offline projects | Four Godot windows. Each completed seven visits, 19 stages and 22 captured frames. R kept score 1 on visit 2. T restarted the same scene once on visit 3 with score 0 |

[Checks and file digests](checks.json) link the two browser runs to their respective window pairs. The author files were compared again after play. The browser summaries include both creation routes. Each run uses fresh object IDs. The [form](form-create.png), [console](lese-create.png) and [assembly selection](lese-attach.png) captures are from the second run. Narrow screens were checked at 390 pixels in [English](create-en.png), [Japanese](create-ja.png) and [Chinese](create-zh-CN.png). The first Japanese button measured 29 pixels. It now measures at least 44 pixels and the review title remains reachable after a language change.

## Reproduce

Use the [blank-game setup](../behavior-state/README.md) to obtain a temporary `author-final` under `/tmp`. Configure the native Studio core, Lese 0.5.1 worker, Chrome and Godot 4.7.2 as there. Use a fresh output directory and a copy without links.

```sh
work="$(mktemp -d /tmp/viento-alternate-XXXXXXXX)"
export VIENTO_CREATE_MAP_SOURCE="$blank/author-final"
export VIENTO_CREATE_MAP_OUTPUT="$work/editor-run"
node scripts/tests/input-map-create-smoke.mjs
for route in editor lese
do
  VIENTO_TOPDOWN_MAP_VARIANT=alternate VIENTO_TOPDOWN_RESTART_KEY=KeyT \
    xvfb-run -a -s "-screen 0 1280x800x24 -nolisten tcp" \
    node scripts/tests/full-blank-topdown-native-smoke.mjs \
    "$VIENTO_CREATE_MAP_OUTPUT/$route-final" "$work/$route-play"
done
```

## Additional regression checks

The [overlapping groups](regression.json) include 113 control checks and 58 native window and animation checks, both with zero skips. The creation cases include access denial, stale identity, cancellation, interrupted publication, lost replies and rejection of replay. The grant does not authorize rebinding, assembly publication, builds or execution.

An earlier native group passed 47 of 48. The two targeted animation tests had assigned an artificial request count and produced an invalid request instead of exhausting the execution budget. They now consume capacity with valid requests. The limit probe checked 256 accepted requests, 255 applied, one discarded and zero pending. The complete state ledger verifies that a rejected play did not add a successful transition. The visible event tail can roll past the initial state. The failed probes and corrections are retained in the regression record. This change affected test setup and assertions only.

All runs used disposable samples. The display, keyboard events and audio device were virtual. No installed build, signed distribution, hardware audio or physical keyboard is certified here.
