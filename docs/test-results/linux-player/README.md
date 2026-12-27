# Standalone Linux games from both reference assemblies

**Passed on 2026-12-26** in the post-0.4.2 source editor on Ubuntu 26.04.1 x86_64. The recipient checks used extracted release binaries in isolated Linux roots.

[Export guide](../../LINUX_PLAYER.md) · [Reproduce the checks](../../TESTING.md#standalone-linux-games) · [Measurements and file fingerprints](results.json) · [CLI checks](cli.tap.gz) · [Focused tests](focused.tap.gz)

| Observation | Crystal Courtyard | Sky Crossing |
| --- | --- | --- |
| Durable author files compared byte for byte | 85 unchanged | 49 unchanged |
| Cancelled in the editor | During Godot export | After ZIP writing began |
| Verified retry and browser download | 44,925,534 bytes | 44,945,181 bytes |
| Ordinary start and Escape | Exit 0 | Exit 0 |
| Controls using the bundled font at the audit point | 7 with SC and JP | 20 with SC and JP |
| Gameplay with synthetic keys | Start, pause, resume and collect one crystal | Deplete health and open Try again |
| Invalid font in disposable extraction | Removed, exit 1 | One byte changed, exit 1 |
| Changed cached ZIP after download | HTTP 410 and removed | HTTP 410 and removed |

## Editor and host observations

The [browser driver](../../../scripts/tests/linux-player-smoke.mjs) verified and extracted both [portable author archives](../portable-author-games/README.md) to fresh roots. It selected the assembly in World, reviewed the target, built it with the local Godot 4.7.2 audiofix1 editor and opened **View project details → Export Linux game**. Chrome 159 checked the Chinese, English and Japanese buttons and horizontal bounds at 390 × 844. The editor retained no cancelled download. The Rust LeseLang 0.5.1 worker observed the same running, cancelled and completed task identities as Studio. Its terminal receipt matched the downloaded ZIP.

| [Verified result](courtyard-ready.png) | [Narrow Japanese layout](crossing-mobile-ja.png) |
| --- | --- |
| ![Completed export in Chinese with the SHA-256 and file list](courtyard-ready.png) | <img src="crossing-mobile-ja.png" alt="Japanese confirmation and prepare action" width="195"> |

The official 4.7.2 exporter and Linux release template came from the [separate pinned profile](../../LINUX_PLAYER.md#prepare-the-author-host). The ZIP contains a release executable, PCK, CJK font, four notices, instructions and manifest. The CLI rechecked both renamed copies against the browser digests and matched both complete receipts. The release archives remain outside this repository. Each new build has its own identity and archive digest.

## Recipient observations

After closing the editor and service, the driver extracted each ZIP to a path containing spaces and non-ASCII characters. [The isolated launcher](../../../scripts/tests/helpers/linux-player-root.py) mounted the extracted folder read-only. Each process saw only a private home, OS runtime libraries, loader, minimal shell and X11 support, graphics configuration and a private X socket. Studio, author files, Godot editor, Cargo, system fonts and the network were absent.

| [Ordinary game launch](courtyard-entry-en.png) | [Japanese face and multilingual audit](crossing-entry-ja.png) |
| --- | --- |
| ![Original Crystal Courtyard title menu](courtyard-entry-en.png) | ![Japanese and Chinese glyphs rendered using the bundled JP face](crossing-entry-ja.png) |
| ![One crystal collected after pausing and resuming](courtyard-level.png) | ![Sky Crossing retry menu after losing health](crossing-level.png) |

Each game opened once with no Viento diagnostic argument and twice with the optional font audit. The audit checked the loaded typeface name, collection index, menu or HUD binding, representative glyphs and disabled fallback. Authored text, including the first game's “Exit preview” button, was preserved. [Pause capture](courtyard-pause.png) documents the intermediate menu. Tests used Xvfb, llvmpipe and Dummy audio. Both games emitted the expected unsupported VSync warning on this driver. No physical GPU or speaker output was tested.

## Failure checks and limits

[Five CLI scenarios](../../../scripts/tests/linux-player-cli-smoke.mjs), their parent test and one separate host-lifetime test passed. They cover interruption and cleanup, successful retry and verification, existing and concurrent destination files, a changed frozen source map after ZIP creation, and a derived file changed during compression. The last two cases preserved the external edit and published no file. Separately, each browser run damaged the private cached copy after downloading and verified rejection and cleanup.

An initial host cancellation during compression reported `export_failed` to the caller while the task had recorded `player_cancelled`. The service now reports the same cancellation code through both ports. The repeat also confirmed that a previous job ID cannot cancel the new export, a second build cannot take its slot, and host shutdown drains the writer and clears partial files. These direct host tests followed the browser runs. The observation file keeps the earlier browser fingerprints and the changed files for the follow-up run separately.

The first broad application check found two Lese scope tests still expecting nine task operations. The revised checks require all ten to use the read grant. The expanded focused run passed **333 tests across 27 files**, with no skips. It covered the original generated-project channel, cancellation, archive and download handling, UI translations, task ownership, Lese grant denial, invalid receipts and replaced jobs. The delivery checks establish short standalone sessions. The [thirty-minute sessions](../project-playtest/README.md) used the hosted player. Persistent standalone saves, the installed Studio workflow, other systems and signing remain outside this run.

After correcting the two catalog expectations, the full `npm run check -- --app-only` rerun passed version and API checks, syntax checks on 2,292 files and the application suite across 1,047 files. It reported 10,936 passed, 674 skipped, zero failed and zero cancelled. This count predates the subsequent checkpoint starter.
