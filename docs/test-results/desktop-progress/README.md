# Saving a playtest file from the Linux desktop

[Try this flow](../../EDITOR_PROGRESS.md#move-a-playtest-save-between-editors) · [Transfer format](../../PROGRESS_TRANSFER.md) · [Standalone delivery](../../LINUX_PLAYER.md) · [Application inventory and checksums](checks.json)

On 2026-12-27 (Asia/Shanghai) we tested two exports that use the native file picker. The result is specific to a temporary Linux x86_64 Tauri prefix with WebKit and the bundled Node. The [previous host-only checks](../prepared-editor/README.md) cover complementary work in Chrome. The installed Studio and user projects were left alone.

## What reached disk

| Restored author copy | Save | Saved game ZIP |
| --- | --- | --- |
| Sky Crossing | [700 bytes](crossing-save.json) · checkpoint | [44,945,173 bytes](crossing-game.json) |
| Crystal Courtyard | [604 bytes](courtyard-save.json) · collected count and health | [44,925,533 bytes](courtyard-game.json) |

| Cancel the chooser | Save and verify |
| --- | --- |
| [![A cancelled export leaves the slot available](result-cancel.png)](result-cancel.png) | [![The desktop editor reports the saved transfer](result-save.png)](result-save.png) |

Each run opened a separate library in an empty test home. The save cases used a temporary sender with one known generation, a freshly restored project, the actual profile chooser, import review and a second slot review. Cancelling the export created no file. A new click saved exactly one file. The check reopened the bytes, compared the full transfer summary with the Rust VM's `studio.progress.transfer.export_plan()`, and verified the sender still had its original snapshot. The 53 and 106 author files respectively stayed unchanged. The session locks were released.

The game ZIP cases used the two [portable author projects](../portable-author-games/README.md). Their two native dialogs also ran cancellation followed by an explicit save. The 49 and 85 original files respectively stayed unchanged. Both ZIPs launched in English, Chinese and Japanese on a clean filesystem with bundled fonts. The same-size font substitution was refused. The ZIPs are session-only. Save transfer is for **hosted playtests**.

## Why two fixes were necessary

* A WebKit window reported a requested browser download while the destination directory remained empty. In the Linux desktop editor the host now checks the original build, reviewed slot and file revision again. The native picker receives bounded bytes from the local host and checks the digest and suggested name. A cancelled picker drops the transfer. If contact is lost after dispatch, the editor reports an unknown outcome and never retries on its own.
* An early standalone export stopped during a write. The temporary filesystem still showed free capacity, but the user quota was exhausted. The same frozen project exported successfully with its temporary working directory on disk. The build service now uses its own build cache for staging. It distinguishes a quota limit, a full filesystem and tool failure. The panel clears the previous progress line on failure.

The first attempts with the old handler and temporary-storage layout are excluded from the table. A first scripted run also assumed the wrong previously selected document in the second project. The test now reads the actual selection. An older migration fixture expected an unchanged count when the template had no compatibility guard. It now verifies the generated guard in the working copy and reads external bindings through the normal project resolver. The original file list and contents are checked separately.

## Verification and scope

The focused runs passed 96 host/transfer checks and 174 delivery and task checks. These suites overlap. The opt-in real player CLI run passed seven checks, including cancellation, publication conflicts, late input changes and cleanup. The Rust release suite passed 68 checks with the normally optional migration enabled. It restored 1,131 files (69,129,628 bytes) from the large fixture and nine files (1,823 bytes) from the external-asset fixture. The migration check uses generated test data. No user workspace was migrated.

Use the [staged editor setup](../prepared-editor/README.md#repeat-on-a-disposable-copy), the matching working tree, native archive tool and a writable disk-backed `TMPDIR` with room for export templates. The Windows, macOS and Android delivery paths are outside this test. No physical display, GPU or speakers are required.

```sh
set -eu
export VIENTO_TEST_DESKTOP_RUNTIME="$prefix/lib/Viento Studio/runtime"
sidecar="$prefix/bin/viento-node"
export PULSE_SERVER=unix:/nonexistent
for game in crossing courtyard
do
  VIENTO_PLAYER_GAME="$game" "$sidecar" scripts/tests/desktop-progress-smoke.mjs
  VIENTO_PLAYER_GAME="$game" "$sidecar" scripts/tests/desktop-player-smoke.mjs
done
"$sidecar" --test --test-concurrency=1 scripts/tests/linux-player-cli-smoke.mjs
```

[The receipt](checks.json) records the executable and runtime inventory for these four runs, checksums of the stored results and exact hashes of the local test logs. It excludes the generated games, save values, home directories and large build caches.
