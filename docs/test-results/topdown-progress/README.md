# Crystal Courtyard checkpoints

**Passed on 2026-12-12 in the 0.3.5 working tree on Linux x86_64.** [Play the game](../../GAME_PROGRESS.md#continue-crystal-courtyard) · [Results and tool digests](verification.json) · [Window records](workflow.json.gz) · [Two TAP runs](tests.tap.gz)

The [window test](../../../scripts/tests/topdown-progress-native-smoke.mjs) builds the [editable reference game](../../../examples/topdown-collect/README.md) once. Each run uses a fresh CLI process and a real Godot window on a private Xvfb display. The [input driver](../../../scripts/tests/helpers/topdown-progress-input.py) uses XTest, checks focus, releases keys and captures only the game window. The game runs without an observer script or changes to generated code. Its normal event stream, host receipts and separately read slot determine the assertions.

| Run | Player action | Result |
| --- | --- | --- |
| First | New Game, pick up one crystal, enter a hazard, hold S and leave after the acknowledgment | Generation 1 contains crystal 302 and 2 HP. One save request. |
| Continue | Relaunch, accept the [focused menu item](continue-menu.png) and revisit the collected crystal | Score stays at 1 with no second collection. The player starts at the safe spawn. |
| New | Tab to New Game | Score 0, 3 HP, gate closed. Generation 1 survives. |
| Restart | Continue, press R and collect the first crystal again | A fresh visit earns it exactly once. No storage change. |
| Collect | Continue, collect crystals 303 and 304, press S | [Generation 2](all-crystals.png) holds all three identities and 2 HP. |
| Gate | Relaunch and walk through the open gate | The game publishes completion and shows the [win screen](win.png). |
| Conflict | Change the slot through a separate writer after startup, then press S twice in the game | One rejected request. The competing generation survives. |
| Invalid | Supply a valid storage envelope with a repeated crystal identity, enter and press S | No Continue overlay and no write. The invalid slot remains untouched. |
| Disabled | Run without a grant, enter and press S | Ordinary three-key game state. No progress record or change to the slot. |

Both gameplay saves precede any independent write. After the restart check, two real Rust VM calls read `collected` and `health` at generation 1's exact revision with no proposals. The game derives score and gate state. The host has no crystal-specific logic. All 108 author files and 142 frozen inventory files matched their initial hashes after the last run.

## Boundaries and regressions

Each startup pins its own snapshot. A save belongs to the current visit and binding. The level waits for a receipt, suppresses repeated input while pending and stops accepting saves on conflict or uncertainty. A late response cannot update a new visit's label. The game does not retry an uncertain publication. Preserve unknown owners and pending candidates. [Storage diagnosis](../../GAME_PROGRESS.md) and recovery are separate work.

The first pilot exposed an integer versus floating-point comparison that hid Continue for a valid slot. The [native title test](../../../scripts/tests/topdown-progress-title-native.test.mjs) now checks both representations, invalid numbers and malformed crystal selections, including first save. The final focused suite passed 101 tests. Two additional [ordinary gameplay tests](../../../scripts/tests/topdown-collect-native.test.mjs) passed with a read-only observer, including a generated project ZIP extracted with the original paths unavailable. The [separate port fixture](../game-progress-runtime/README.md) was rerun with the current host and passed four Godot processes and three VM reads, including pause and relocation.

These windows exercise selected values through an interactive Node grant. The test does not cover physical keys, authoring from blank, an installed Studio Run action, a full scene snapshot, standalone storage, thirty-minute sessions or recovery after an interrupted publication. The [milestone](../../MILESTONE_0.5.0.md) remains open.

## Repeat

Use Node 24, Python 3 with Pillow and XCB, Xvfb, xwininfo, X11 and XTest libraries, software rendering, and the trusted Godot and Rust worker binaries recorded above. Set `VIENTO_GODOT_BIN` and `VIENTO_LESELANG_WORKER` to their absolute paths. The driver uses timed input. A machine too slow to keep up may need investigation of the captured frames and session events.

```sh
export NODE_OPTIONS=--max-old-space-size=448
export VIENTO_LESELANG_TEST_WORKER="$VIENTO_LESELANG_WORKER"
node scripts/tests/topdown-progress-native-smoke.mjs "$(mktemp -d /tmp/viento-checkpoints-XXXXXXXX)"
node scripts/tests/game-progress-runtime-smoke.mjs "$(mktemp -d /tmp/viento-port-XXXXXXXX)"
VIENTO_XVFB_TEST=1 xvfb-run -a -s "-screen 0 1280x800x24 -nolisten tcp" \
  node --test --test-concurrency=1 scripts/tests/topdown-collect-native.test.mjs
```

[Verification](verification.json) includes the focused test arguments and sampled process-tree RSS. The local watchdog used a 1450 MiB limit per serial job. The compressed records keep the source hashes, frozen inventory, per-run inputs, events, screenshot digests and Lese results. Three representative screenshots are retained here.
