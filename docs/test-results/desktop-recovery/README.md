# Recovering a playtest save in a Linux desktop window

[Recovery steps](../../EDITOR_PROGRESS.md#recover-an-interrupted-playtest-save) · [Reproduce](../../TESTING.md#staged-linux-build-and-run) · [Four decisions and eight launches](checks.json)

On 2026-12-27 we used the same private Linux prefix as the [long desktop playtests](../desktop-playtest/README.md). Each case began with fresh author and data directories. A test child wrote the next generation and stopped at one known step. Studio was then opened on the disposable copy.

| Interrupted step | What Studio found | Confirmed action | Games |
| --- | --- | --- | --- |
| Pending data synced | The previous slot and a complete candidate | Restore this save | Sky Crossing, Crystal Courtyard |
| Slot published | The new slot and a pending acknowledgement | Acknowledge save | Sky Crossing, Crystal Courtyard |

In each case the operator first chose **Decide later**, then reviewed the slot again and confirmed. The Rust VM's `studio.progress.recovery.review` agreed with the storage service before and after. The final digest matched the candidate and its file identity was preserved. Generation 2 became ready with no outstanding recovery.

The first game launched with that exact generation. The ordinary run used a distinct session on the same frozen build and omitted the progress channel. Crossing resumed at x = 296 and started normally at x = 120, both near y = 420. Courtyard resumed with score 1 and health 2 and started normally with score 0 and health 3. Neither launch rewrote the slot. Author files, frozen inputs and the released project lock were checked as well.

Early attempts exposed a fixture naming error and a timeout while locating the ordinary run after the saved launch. We repeated the entire sequence in new directories. These tests cover controlled writer interruptions in a private Linux desktop session. They do not simulate power loss, physical disk failure or an installed upgrade. The [browser checks](../editor-recovery/README.md) cover the separate browser path.
