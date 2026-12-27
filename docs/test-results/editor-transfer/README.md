# Transfer a save between two source editors

**Both Godot games completed the round trip on Linux x86_64 on 2026-12-27 local time.** Follow the [editor procedure](../../EDITOR_PROGRESS.md#move-a-playtest-save-between-editors) to repeat it.

## Author and tester workflow

Each game started with two private Studio data directories and independent copies of the same author content. The [browser driver](../../../scripts/tests/project-progress-preview-smoke.mjs) and [transfer steps](../../../scripts/tests/helpers/editor-progress-transfer.mjs) selected the assembly from World, compared the build action against the Rust VM, reviewed it and built it from the selected snapshot. Returning to the sender used its original preview data, another fresh browser profile, a new workspace copy and another build. All three build IDs differed. The frozen snapshot stayed the same.

| Stage | Sky Crossing | Crystal Courtyard |
| --- | --- | --- |
| Save and export | [Checkpoint active](crossing-export.png) | One collected crystal and two health points |
| Receive | Import as local generation 1 | [Review an empty destination](courtyard-create.png) |
| Repeat the same comparison | No apply offered | [No changed fields or values](courtyard-unchanged.png) |
| Continue and send back | Add one death, retain the checkpoint | Collect the two remaining crystals |
| Confirm replacement | [Japanese at 390 px](crossing-replace-ja.png) | [Chinese](courtyard-replace-zh-CN.png) and [English](courtyard-replace-en.png) |
| Resume on the original slot | [X 296, Y about 420, one death](crossing-returned.png) | [Score 3, health 2, door open](courtyard-returned.png) |

Every file came from the browser download and returned through the editor's file input. Selecting a profile or transfer sent no request. Each export digest matched the downloaded bytes. The review and application carried the same file. Repeating a comparison made no write. The driver also issued a separate conditional save while a replacement confirmation was displayed. This advanced the local generation with identical values. [The old decision was refused](crossing-conflict.png) with HTTP 409. A fresh comparison and explicit confirmation produced local generation 3. The first sender and receiver versions were never copied as commit records.

No normal player data appeared. The comparison of author bytes accounts for the expected v2 workspace marker on the raw example's first opening. The restored checkpoint archive already contains this marker. All of the frozen backend files matched their hashes after the run.

## Checks and limits

Each complete pass covers six builds, six Godot window launches, twelve native transfer plan reads and ten native progress task reads. Three full runs are stored as [first passing run](repeat.json.gz), [repeat](second.json.gz) and [final verification](verification.json.gz). Each record includes source and tool digests, sanitized command outcomes, scripted inputs and the observed gameplay state. [Focused tests](focused.tap.gz) also check permission denial, cancellation, changed inputs, stale decisions and a lost completion receipt.

[History](history.json) preserves the [first browser failure](initial.json.gz) and a UI regression. The storage guard refused a stale import, but the initial HTTP response used a generic 500. The host now identifies the refusal as a conflict. The next two browser runs passed. A focused regression then caught a loss of the original error code for forbidden storage locations. The final run verified the corrected host. The location tests require the original code and HTTP 403. A separate repeated-click test showed that clearing the profile too early could hide a write receipt. The UI now locks the selection as soon as apply begins.

These observations cover the source editor on localhost with Chromium, a real Node host, Rust LeseLang 0.5.1, the desktop archive importer and the prepared Godot 4.7.2 audiofix1 engine. Inputs were scripted on an isolated X11 display with software rendering. Both local roots were on one machine. This check excludes installed candidate validation, standalone saves, internet delivery, physical GPU and sound output and a sustained play session.

## Reproduce

Use the [same tools as the save preview](../editor-progress/README.md#reproduce). Choose a new empty parent for each run.

```sh
case_root="$(mktemp -d /tmp/viento-editor-transfer-XXXXXXXX)"
export VIENTO_PREVIEW_EVIDENCE="$case_root/games"
export VIENTO_PREVIEW_TRANSFER=1
node scripts/tests/project-progress-preview-smoke.mjs
```

Keep generated downloads and browser profiles private. Only use disposable data in this test. The sender's concurrent save is intentionally written to its temporary test slot.
