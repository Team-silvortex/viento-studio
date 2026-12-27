# Build and run after the panel and service split

On 2026-12-27 we prepared a second private Linux resource tree with 1,445 files. This snapshot includes the profile form, separated build editors, control catalog and build service. It predates the later text-editor changes. The running window used Tauri and WebKitGTK on a virtual display, a private session bus, private clipboard and isolated audio. Each run used a new copy of Sky Crossing or Crystal Courtyard.

## Checks through the editor

| Route | Evidence in each game |
| --- | --- |
| Set up here | Enter a duplicate field, observe the refusal, correct the form, select all JSON and compare the clipboard bytes. Review the imported slot, cancel the export, then export it. The Lese export plan and saved bytes agree. |
| Load profile | Start again using the file chooser. The respective exported payloads are 700 and 604 bytes. |
| Short playtest | Drive the game window and finish with the event queue drained. The recorded game clocks were 33 and 32 seconds. A separate Chrome run checked each source workflow and inspected active and finished tasks through the Rust VM. |
| Interrupted progress | For each game, recover a pending write and acknowledge an already published one in separate sessions. After each decision, run with saves and then launch an ordinary session. All eight launches completed in the repeat. |
| Linux player | Cancel once and then save the ZIP. Check a fresh extraction, English launch, Chinese and Japanese font coverage, rejection of a malformed font and cleanup. The two archives measured 44,945,183 and 44,925,532 bytes. |

The independent [browser profile check](browser.json.gz) repeated the [original form workflow](../progress-profile/README.md) in three languages. Six launches succeeded. Two attempts with an externally changed slot stopped before dispatch. The check also verified eight native reads.

## Failures and limits

The first accessibility selector assumed that the field name excluded its current value. WebKit exposed both. The driver now recognizes the labelled field and still checks the entered value. Three first attempts reached the saved game but timed out starting the ordinary window. One measurement at a 1,450 MiB soft memory threshold counted 81,351 high-pressure events. It recorded no out-of-memory kill. This observation alone does not establish the cause.

All four recovery cases were repeated at a 1,696 MiB soft threshold. The 1,760 MiB hard limit, disabled swap and 50-second window deadline stayed fixed. No repeat recorded an out-of-memory event. A separate 92-test source regression passed. See [measurements, attempts and source hashes](checks.json) and [14 successful sessions](sessions.json.gz).

Use the [staged Linux instructions](../../TESTING.md#staged-linux-build-and-run) to repeat the checks. The [30-minute sessions](../desktop-playtest/README.md) and [earlier recovery runs](../desktop-recovery/README.md) used an earlier resource tree. This receipt establishes neither a long run on the new tree nor acceptance of an installed build, physical audio output or hardware rendering.
