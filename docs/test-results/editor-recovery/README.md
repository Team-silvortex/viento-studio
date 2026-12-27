# Recover a Studio playtest save

Checked on the Linux x86_64 source editor on 2026-12-27. Both reference games used a fresh project copy, a separate local Studio data root and a new frozen Godot assembly. The [author guide](../../EDITOR_PROGRESS.md#recover-an-interrupted-playtest-save) explains when each action becomes available.

## What the author sees

| Step | Observed result |
| --- | --- |
| Save twice in a real game | Two distinct states survived stopping their game processes. The slot advanced to generation 2. |
| Review while a writer holds the lock | [Studio shows a busy slot](courtyard-busy.png). There was no recovery, export, import or play action. The writer finished as generation 3. |
| Stop the next writer after the candidate reaches disk | [Restore this save](courtyard-publish-en.png) offered generation 4. [Japanese at 390 px](crossing-publish-ja.png) showed the same choice. Review and **Decide later** preserved every file, digest and inode. A new review offered the same evidence and a different approval. |
| Confirm, inspect and continue | The pending file became the saved file with the same inode and bytes. [Sky Crossing](crossing-published.png) returned to its checkpoint with zero falls. [Crystal Courtyard](courtyard-published.png) resumed with one pickup, two health and a closed gate. |
| Interrupt after publication and let a second owner confirm | The editor [refused the old confirmation](crossing-changed.png) with HTTP 409. The winner's saved data did not change. |
| Interrupt after publication once more | [Acknowledge save](crossing-acknowledge-zh-CN.png) offered generation 6. [The narrow layout](courtyard-acknowledge-ja.png) kept the full details and confirmation available. The action completed the transaction without rewriting the saved file. |
| Review, export and play | The exported values matched the second game state. [Sky Crossing](crossing-acknowledged.png) resumed at the checkpoint with one fall. [Crystal Courtyard](courtyard-acknowledged.png) resumed with three pickups, two health and an open gate. Both stayed at generation 6. |

The [editor driver](../../../scripts/tests/project-progress-preview-smoke.mjs) opened each ordinary assembly through World. The [recovery steps](../../../scripts/tests/helpers/editor-progress-recovery.mjs) used browser controls, file selection and actual game windows on Xvfb. The [test writer](../../../scripts/tests/helpers/interrupt-preview-save.mjs) used the real save store and the two sets of values earned in each game. Only that disposable child received SIGKILL. This exercises the two transaction boundaries deterministically. It does not simulate loss of power or physical storage failure.

## Evidence

- [Final session](verification.json.gz) and [independent repeat](repeat.json.gz) each record eight game launches, two live writers, six interrupted writers, two stale decisions, eight native Lese recovery reads and twelve live or final task reads. Both actions were checked in English, Chinese and Japanese. Neither translation changes nor review submitted a write.
- [First attempt](initial.json.gz) stopped when the test expected an absent live fall counter. The save omits the first zero and Continue initializes the live value to zero. [Second attempt](profile-check.json.gz) stopped on a shared ID prefix. The profile legitimately identifies the assembly and game. The corrected check compares the whole profile and restricts the remaining fields, including the recovery summary.
- [Focused tests](focused.tap.gz) include lost publication receipts, stale selections, concurrent changes, cancellation and the separate [Lese recovery grant](../../LESELANG_CONTROL.md#inspect-a-reviewed-playtest-recovery). [Run history](history.json) also records the earlier transport count mismatch. All 517 focused checks passed without skips.
- The originals, ordinary player data and already installed application were outside this test. The sessions used software rendering and isolated audio. These are short source-editor checks. The installed candidate, sustained runs and standalone persistence are separate questions.

## Reproduce

Prepare the [save preview tools](../editor-progress/README.md#reproduce). Use a new temporary parent for every run. Keep the writer and its temporary game directories isolated.

```sh
case_root="$(mktemp -d /tmp/viento-editor-recovery-XXXXXXXX)"
unset VIENTO_PREVIEW_TRANSFER
export VIENTO_PREVIEW_EVIDENCE="$case_root/games"
export VIENTO_PREVIEW_RECOVERY=1
node scripts/tests/project-progress-preview-smoke.mjs
```
