# Rebind the restart key in an authored game

Working tree after 0.4.2, Linux x86_64, 2026-12-27. We started with the disposable [from-blank game](../behavior-state/README.md) and changed just `restart_game` from `KeyR` to `KeyT`. The map is already attached to the assembly. The working source, the game assembly and the behavior script did not need new identifiers.

| Entry | Saved result | Independently exercised |
| --- | --- | --- |
| [Input form](editor-review.png) | Applied a reviewed source draft, then one ordinary revision-checked save | Original and offline build from that copy |
| [Lese console](lese-review.png) | Reviewed the typed replacement, then approved a single existing field | Original and offline build from an independent copy |
| [External edit](lese-conflict.png) | Changed the saved key before a second approval. The old approval returned 409 and left the external bytes intact | First observed a confusing “unconfirmed” message. The rerun distinguished a verified refusal from a lost response. |

Both paths changed only `documents/inputs/keyboard.json`. All 84 resulting files matched across the two paths. The field at `/actions/1/keys/0` changed in place. No reformatting was needed. The driver retained the successful copies before testing the conflict. At 390 CSS pixels, the replacement control was 44 pixels high with no horizontal overflow in [English](replace-en.png), [Japanese](replace-ja.png) or [Simplified Chinese](replace-zh-CN.png).

All four real Godot windows completed 19 stages over seven visits. At visit two, pressing **R** kept the level and score of one. Holding **T** produced visit three, the same level and zero score. The remaining stages checked the gate, win, hazard, failure, retry and pause. Each window captured 22 frames. Godot ran with a virtual display, software graphics and dummy audio. This check covers rebuilt projects and offline exports. It makes no claim about sound, physical keyboards, a system installation or a new standalone distribution.

## Reproduce

Use the [blank-game setup](../behavior-state/README.md) to obtain a temporary `author-final` under `/tmp` and configure the native Studio core, Lese 0.5.1 worker, Chrome and Godot 4.7.2 as there. Keep `work` separate from the input. The driver expects a new destination and refuses links in the source tree.

```sh
work="$(mktemp -d /tmp/viento-rebind-XXXXXXXX)"
export VIENTO_REBIND_SOURCE="$blank/author-final"
export VIENTO_REBIND_OUTPUT="$work/editor-run"
node scripts/tests/input-map-rebind-smoke.mjs
for route in editor lese
do
  VIENTO_TOPDOWN_RESTART_KEY=KeyT xvfb-run -a -s "-screen 0 1280x800x24 -nolisten tcp" \
    node scripts/tests/full-blank-topdown-native-smoke.mjs \
    "$VIENTO_REBIND_OUTPUT/$route-final" "$work/$route-play"
done
```

## Records and boundaries

[Checks and digests](checks.json) pair each browser run with its game windows, sampled keyboard states and event counts. Each browser run covered both editors. The first provided the form sample. The second, after the refusal wording fix, provided the Lese sample. The game window summaries omit local absolute paths. The keyboard summaries contain every stage and action, with hashes of the original continuous records. [Regression groups](regression.json) overlap. The focused 51 files passed 619 checks. The expanded native run passed 433 after switching from an unavailable rustup component to an existing standalone language server. The earlier failed attempt is retained.

See the [manual workflow](../../PROJECT_ASSEMBLY.md#replace-a-key) and [review contract](../../LESELANG_CONTROL.md#rebind-a-saved-input-key). The caller cannot create a map, edit the assembly or run the game with a rebind grant.
