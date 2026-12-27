# Player transfer in two hosted games

**Passed in the post-0.4.2 source tree on 2026-12-27 local time** on Linux x86_64. Read the [transfer guide](../../PROGRESS_TRANSFER.md) for the actual commands. This run used disposable games and data roots, a separate copy of each frozen assembly, Xvfb, software graphics, synthetic keyboard input and silent audio.

The [driver](../../../scripts/tests/game-progress-transfer-smoke.mjs) ran the [Crystal Courtyard example](../../../examples/topdown-collect/README.md) in a fresh copy and imported [Sky Crossing with its checkpoint companion](../checkpoint-progress/README.md) through the desktop archive library. The two profiles came from their respective projects. Only interactive gameplay produced the source values.

## Observations

[The verified run](verification.json.gz) contains eight Godot 4.7.2 audiofix1 sessions, 56 separate progress CLI invocations, ten LeseLang 0.5.1 Rust VM reads, two interrupted import processes, build inventories and source hashes. Each game had four fresh launches. The sender and recipient used different roots and different locations for the same frozen assembly.

| Game | First save | Recipient continued and saved | Returned to sender | Post-interruption relaunch |
| --- | --- | --- | --- | --- |
| Crystal Courtyard | One crystal, 2 HP | [All three, 2 HP](courtyard-continued.png) | [Gate open](courtyard-returned.png) | [Published candidate](courtyard-recovered.png) |
| Sky Crossing | Active flag, no recorded fall | [One fall and respawn](crossing-continued.png) | [X = 296, one fall](crossing-returned.png) | [Acknowledged published save](crossing-recovered.png) |

For each direction the VM's export digest matched the file and its import plan matched the CLI. An empty receiver remained absent after review. The first write created local generation 1 with its own commit. The original review could not be replayed. An identical import left the generation unchanged.

The recipient then played and saved again. On the return trip, omitting the replacement confirmation or supplying the incoming slot revision preserved the receiving slot. Only the exact target revision authorized replacement. The two generation-2 saves contained equal values and distinct revisions. Existing source and relocated build inventories were unchanged.

For the recovery run, a dedicated child process stopped itself after syncing the pending file in Crystal Courtyard and after syncing the published directory in Sky Crossing. A new import review reported a blocked slot. Recovery review through the CLI and VM preserved every interrupted file and agreed on the action. Explicit recovery produced each planned revision once, then a new game window resumed with the expected values.

## Regression and limits

The [focused suite](focused.tap.gz) passed 304 tests across 21 files with no skips. It includes external input replacement immediately before publication, cancellation on both sides of publication, competing destination writes, stale targets, profile mismatches, key deletion, denied authority and late reads. A preliminary isolated test invocation could not collect six child process replies. The rerun used normal local process communication.

A new [timing regression](late-read-before.tap.gz) reproduced a destination change during the final transfer read. The host now checks the slot once more after reading that file. The focused suite and the complete two-game run were repeated after the correction. The [earlier gameplay record](previous.json.gz) is retained separately. The original [storage checks](storage-regression.json) also repeated 17 CLI invocations and seven Rust VM observations. [Application history](application-history.json) distinguishes the first Linux player catalog failure, the corrected rerun and the next full run with the checkpoint starter, before transfer support.

The runs cover cooperating local writers. They do not simulate power loss, another filesystem, a physical GPU, audible output, a second computer, a public distribution or a newly installed Studio. No standalone save grant was added. The Lese operations inspect data only. They do not choose a path or publish a file.

## Repeat the check

Set the trusted tool paths described in the [checkpoint setup](../checkpoint-progress/README.md#repeat-the-check). The two commands require separate, empty output locations. Neither command needs anyone's original project or save.

```sh
case_root=$(mktemp -d /tmp/viento-transfer-XXXXXXXX)
node scripts/tests/game-progress-transfer-smoke.mjs "$case_root/games"
node scripts/tests/game-progress-workflow-smoke.mjs "$case_root/storage"
```
