# Field suggestion input and save checks

[Try it](../../LESE_HARNESS.md) · [Results](limits.json) · [Run records](limits.json.gz) · [Desktop](desktop-byte-limit.png) · [390 px](narrow-byte-limit.png)

Linux x86_64, 27 December 2026. This follow-up used a new build of the 0.4.2 working tree and the same local LeseLang 0.5.1 worker. **363 focused tests passed with no skips** across [the same 29 files](README.md#reproduce). The additional test compares the editor and host at the UTF-8 limits. The earlier [362-test run](README.md) and [desktop run](desktop.md) remain separate records.

## What the author sees

A long paste could lose part of the goal or program before the local checker saw it. In Chrome, an 8,213-byte reply ended in a second instruction. The browser retained just 8,192 bytes. The remaining valid program reached review. A different 8,220-byte reply in Chinese fit under the old character limit, then failed the byte check and disappeared. Neither case published a change.

The editor now uses the [same text check](../../../engine/leselang-values.mjs) and [limits](../../../engine/leselang-property-draft.mjs) as the host. The input stays editable, the author sees the relevant limit and the affected button stays disabled. Shortening the same text restores the button. Nothing is sent while the input is over the limit.

| Input | How to reproduce | Observed |
| --- | --- | --- |
| Goal, 2,049 bytes | Repeat `旅` 682 times and append `OK!` | All bytes retained, request blocked. Removing `!` allowed a card containing the full goal in Chrome. |
| Goal, 2,060 bytes | Type 2,048 ASCII letters and append ` do not send` | Chrome retained the final instruction in all three locales. |
| Reply, 8,213 bytes | Right-pad a valid ASCII program with spaces to 8,192 bytes and append ` a second instruction` | Validation blocked. Chrome accepted the exact 8,192-byte single program after shortening. |
| Reply, 8,220 bytes | Repeat `星` 2,740 times | The whole reply stayed in the focused editor. The original property remained `100`. |

## Verification

- The [browser test](../../../scripts/tests/leselang-harness-smoke.mjs) used real text insertion. It checked the entire value, focus, disabled button, feedback position, request count and unchanged project. Chinese, English and Japanese goal warnings fit a 390 px viewport.
- Chrome ran twice on the source checkout and once using a copy of all 1,455 prepared runtime files with the bundled Node executable. Sixteen test files and a test parser were supplied separately. The pinned checkout and packaged runs agreed on all recorded fields except timestamps. The other run dropped the save response after publication. It recovered through a fresh read with one ordinary apply and no Lese apply.
- The [four conversation replays](adapter.md) and the separate 19-case process experiment produced the previous results with both hosts. Each process experiment made 27 local requests. The two JSON reports matched the [recorded examples](adapter-vectors.json) byte for byte.
- On a private desktop, WebKitGTK received real clipboard input. The 2,049-, 8,213- and 8,220-byte pastes all retained every byte and focus. The author then requested a read, reviewed `125`, filled the draft, previewed the edit and applied it once. Exactly one of ten project files changed. A fresh process read the same `125`. Editing the draft manually revoked the earlier review even after undo.
- In another copy the external editor wrote `109` before adoption and `111` before application. Both stale actions stopped. The author retained `134` in the editor. Checking the saved value wrote nothing. After explicitly discarding the test draft, the editor displayed `111`.

The first desktop attempt could not read the visible size warning as AT-SPI status text. The completed run checked the exact rendered English warning through screenshot text recognition and verified the control state, input contents and focus through AT-SPI. **Screen reader announcement remains unverified.** The isolated build did not replace an installation. No remote model or account was used.

The compressed record contains the 363 ordered test titles, three browser reports and their 167 shared input hashes. The JSON summary records the desktop runs, original reproduction, screenshot hashes, test files and build identity. Counts from the different runs overlap.
