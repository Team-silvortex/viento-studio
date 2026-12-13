# Scene, assembly and build boundaries

On 13 December 2026 the 0.3.9 working tree passed the checks below on Linux x86_64 with Node 24.21.0 and Chrome 159. The [architecture guide](../../ARCHITECTURE.md#scene-and-project-editor-boundaries) describes which decisions belong to each module.

## What the checks establish

| Path | Result |
| --- | --- |
| 2D and 3D preview | Selection and navigation track the source revision. A stale response cannot replace the current selection. The 3D view can keep the last valid frame during an invalid edit. |
| Assembly | Review preserves unchanged source bytes. An edited draft retains member order and a chosen entry. Returning from map creation checks the original inputs. Save reconciliation requires a matching receipt. |
| Build and inspection | A changed member invalidated review before task allocation. Explicit generation used the reviewed snapshot. The catalog reader and frozen-project validator can inspect results without importing the build dispatcher. |
| Repair | The editor distinguished four files with overlapping diagnostics and repeated names. Each save changed only the intended file. Rechecks followed the same assembly to a clean plan. The Rust worker exercised the [task reads](../../LESELANG_CONTROL.md#host-task-read-scope). |
| Runtime and delivery | Godot opened the second scene of a two-scene project. Closing and reopening the panel retained its running task. Explicit cancellation stopped that window. The verified download ran separately with the same entry. The Bevy 0.3.0 headless runtime built all members and ran the entry in the offline delivery test. |

## How to read the evidence

- The [test log](tests.tap.gz) records 2,596 passes across 218 files with no skips. The 983 inputs captured around this run stayed unchanged.
- The [focused log](focused.tap.gz) records 26 passes. It overlaps the main run and adds five registry and canvas checks. Follow the [focused command](../../TESTING.md#mainline-editor-and-lese) to repeat it.
- The [browser record](browser-checks.json.gz) lists 244 reported steps across 30 successful workflows, including 21 for 3D. It retains driver names, timings, checks and original report hashes. Screenshots and generated projects stayed outside this record.
- The [source inventory](sources.json.gz) covers 1,077 distinct inputs across the runs. The [verification record](verification.json) includes the test command, tool hashes and checksums of the compressed files.

Three initial screenshot comparisons included the orientation badge drawn above WebGL. The corrected probes for framing, pan, projection and standard views omit the measured badge and a two-pixel margin. Across twelve captures, all 1,424 visible pixels matched within three levels per channel. The tests still require more than 30 samples per capture and reject graphics errors.

## Environment and limits

The host used local binaries selected by `VIENTO_STUDIO_CORE_BIN`, `VIENTO_GODOT_BIN` and `VIENTO_BEVY_BIN`. Both `VIENTO_LESELANG_WORKER` and `VIENTO_LESELANG_TEST_WORKER` pointed to the trusted Rust worker. The archive and mobile storage tests used `VIENTO_TEST_ARCHIVE_BINARY` and `VIENTO_MOBILE_STORE_BIN`.

Browser checks used the local HTTP editor with disposable projects. Desktop and 390 px layouts covered Chinese, English and Japanese in assembly review. Window checks used a virtual display and software graphics. This run did not verify the installed Tauri application, Android, physical touch or hardware GPU behavior.
