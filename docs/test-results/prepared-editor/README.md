# Rehearsing delivery in an isolated Linux application

[Milestone](../../MILESTONE_0.5.0.md) · [Playtest](../../PROJECT_PLAYTEST.md) · [Save handling](../../EDITOR_PROGRESS.md) · [Game export](../../LINUX_PLAYER.md) · [Receipts and checksums](prepared.json)

On 2026-12-27 (Asia/Shanghai) we staged the Linux x86_64 application in a temporary prefix. A tester can now exercise the binaries and desktop resources together before changing any installation. [The inventory](prepared.json) identifies the exact Studio binary, bundled Node v24.20.0, core WASM and 1,384 packaged files (14,942,021 bytes). The harness checks the package before and after use. An explicit package selection cannot silently switch to checkout files.

## Native window and delivery

1. Import one of the [two author archives](../portable-author-games/README.md) into a disposable library using the desktop file chooser.
2. Open World, filter out the previous selection, return to it and search for the assembly. With one match, press Enter to select it. Open **Actions and outputs**, review the plan and build.
3. Open **Export Linux game** and create the package. Cancel the first native save, save again, close the application and check the session lock and author tree.
4. Run the exact saved bytes in a separate filesystem without the editor, host fonts or network. Check English, Chinese and Japanese and replace a packaged font with different bytes of the same length in an isolated copy. The changed copy must refuse to start.

| [Sky Crossing](crossing-desktop.json) | [Crystal Courtyard](courtyard-desktop.json) |
| --- | --- |
| [![World selection inside the desktop window](selected.png)](selected.png) | [![The desktop application offers to save the game](prepared.png)](prepared.png) |
| 49 unchanged author files, three clean starts | 85 unchanged author files, three clean starts |

Both windows ran Tauri and WebKit under Xvfb with a private D-Bus session, accessible controls and XTest input. The World filter now hides the actions for an out-of-view object while keeping the selection and draft. A committed Enter chooses a unique match. IME composition, repeated keys and ambiguous filters leave the selection alone. This changes navigation only. The existing Lese identity, build review and task operations keep their permissions and signatures. The focused search and object regression suite passed 154 checks.

## Packaged host with a separate Chrome window

These tests launched the same prepared editor files through the bundled Node. The browser drove the real editor and the Godot window received test input. Each timed run reached both wall and in-game thresholds in one session.

| Game | Wall seconds | Game seconds | Cycles | Visits | Published events | State changes | Samples kept |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Sky Crossing](crossing-soak.json.gz) | 1,803.099 | 1,802.999 | 607 | 1,215 | 3,642 | 3,036 | 16 of 1,798 |
| [Crystal Courtyard](courtyard-soak.json.gz) | 1,804.252 | 1,802.083 | 802 | 804 | 802 | 3,211 | 16 of 1,803 |

Each session closed with empty pending queues, a final receipt, unchanged source and frozen files, and Lese observations during play and after exit. An earlier Sky Crossing attempt ended with status 143 after its last recorded sample at 867.599 game seconds. It has no terminal receipt and contributes nothing to either total.

* [Playtest with saves](preview.json.gz) recorded four successful tasks, two cancellations and two expected failures for stale input. Eight Lese reads checked the results.
* [Transfer](transfer.json.gz) covered six launches across isolated data roots, twelve Lese plans and ten task reads.
* [Recovery](recovery.json.gz) covered eight launches, including six interrupted test writers, stale choices and eight Lese recovery reads plus twelve task reads.

The native ZIP picker and Chrome save flows measure different surfaces. These observations leave installed from-blank authoring, physical GPU, display and speaker checks open. The standalone games in this run use session-only progress.

## Repeat on a disposable copy

Use the [author host](../../LINUX_PLAYER.md#prepare-the-author-host) and [project playtest](../project-playtest/README.md) prerequisites. Stage a matching application and resource tree under a temporary `$prefix` ending in `usr`. Set `VIENTO_GODOT_BIN`, `VIENTO_LESELANG_WORKER`, `VIENTO_TEST_ARCHIVE_BINARY` and the player kit paths to the verified tools. Use an empty evidence directory, an isolated home and enough local storage. The Linux checks also require Chrome, Xvfb, GTK accessibility bindings, XTest, D-Bus and bubblewrap.

```sh
set -eu
export VIENTO_TEST_DESKTOP_RUNTIME="$prefix/lib/Viento Studio/runtime"
sidecar="$prefix/bin/viento-node"
export PULSE_SERVER=unix:/nonexistent
unset VIENTO_PREVIEW_TRANSFER VIENTO_PREVIEW_RECOVERY
for game in crossing courtyard
do
  VIENTO_PLAYER_GAME="$game" "$sidecar" scripts/tests/desktop-player-smoke.mjs
  VIENTO_PLAYTEST_GAME="$game" VIENTO_PLAYTEST_SECONDS=1800 "$sidecar" scripts/tests/project-playtest-smoke.mjs
done
VIENTO_PREVIEW_EVIDENCE="$case/preview" "$sidecar" scripts/tests/project-progress-preview-smoke.mjs
VIENTO_PREVIEW_TRANSFER=1 VIENTO_PREVIEW_EVIDENCE="$case/transfer" "$sidecar" scripts/tests/project-progress-preview-smoke.mjs
VIENTO_PREVIEW_RECOVERY=1 VIENTO_PREVIEW_EVIDENCE="$case/recovery" "$sidecar" scripts/tests/project-progress-preview-smoke.mjs
```

The JSON files compressed with gzip retain the full run records. To verify an artifact, compare its raw bytes to the entry under `artifacts` in [prepared.json](prepared.json) before decompressing.
