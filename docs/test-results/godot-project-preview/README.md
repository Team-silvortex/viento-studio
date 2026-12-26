# Existing Godot project preview checks

Checked on Linux x86-64 on 2026-12-26, using the working tree after 0.4.1. The browser fixture is generated locally and includes one text scene and two GDScript files. No external game files are required.

## Repeatable checks

Run the [preview checks](../../TESTING.md#existing-godot-projects) from the repository root.

| Surface | Evidence | Observed result |
| --- | --- | --- |
| Project index and runner | [Service tests](../../../scripts/tests/godot-preview.test.mjs) | Unique scene UIDs resolved. A changed script blocked launch. Restoring the reviewed bytes and refreshing allowed another run. Symlinks and oversized inputs were rejected. The runner cleaned up after success, import or game errors, timeout and excess output. |
| Host and Lese | [HTTP and control tests](../../../scripts/tests/godot-preview-http.test.mjs) | Two requests for one review admitted exactly one task. Cancelling and closing removed temporary trees. A real Rust VM read a linked error and a cancelled job. A stale task, missing grant and attempts to call unregistered operations failed. Cancelling an inspection left the game running. |
| Save and undo | [Publication tests](../../../scripts/tests/godot-source-edit.test.mjs) | Recomputed scene UIDs and the next snapshot matched a new scan. A replaced file, unrelated change, competing writer, interrupted stage or failed rename blocked publication. A failed directory flush after commit produced a warning and a retrievable receipt. Undo preserved original UTF-8, BOM and line endings. |
| Workspace | [Search, review and recovery tests](../../../scripts/tests/godot-source-workspace.test.mjs) | Literal selection preserved signatures, mixed separators and unrelated text. A coordinated config and scene UID edit passed together. A failed second rename rolled back. Killing a test writer left an inspectable record. Recovery stopped on changed files and could resume after manual reconciliation. |
| Source control | [HTTP and Rust VM](../../../scripts/tests/godot-source-control.test.mjs) | Independent grants bound file and search observations. The VM proposed one line or a selected set. Changed files, withdrawn grants and cancellation after execution prevented a usable result. No proposal saved or launched a project. |
| Browser | [Chrome workflow](../../../scripts/tests/godot-preview-smoke.mjs) | Chinese, English and Japanese switched in the editor. Chinese and Japanese composition kept review disabled until commit. The host rejected a stale launch. A manual repair of line 3 led to a runtime problem in another file on line 4. A verified Lese draft and confirmed rerun produced output from both scripts. Undo opened a draft, a running game survived reload, **F8** and **Shift+F8** matched both live problems to their Lese indices, a live error supported **Stop and edit**, and a concurrent change required another review before saving. |
| Library | [Library tests](../../../scripts/tests/desktop-library.test.mjs) | The picker respected platform availability, in-flight selection and the shared editor guard. An active preview never appeared as a recent World. |

The recorded browser runs used Node.js 24.21.0, Chrome 159.0.8154.112, Godot 4.7.2 stable official ed1daf0bf, software OpenGL under Xvfb and a local Lese Rust worker using protocol 4. The following result was recorded after the source editor was connected.

```json
{
  "browser": "Chrome/159.0.8154.112",
  "engine": "4.7.2.stable.official.ed1daf0bf",
  "stale": "godot_source_changed",
  "line": 3,
  "nextLine": 4,
  "nextFile": "scripts/follow.gd",
  "rerun": "succeeded",
  "afterReload": "cancelled",
  "liveStopAndEdit": true,
  "keyboardAndLeseAgree": true,
  "externalChangeReviewed": true,
  "onlyReviewedSaves": true,
  "batchRerun": true,
  "preservedDecoy": true,
  "batchUndo": true,
  "savedAndDraftSearch": true,
  "leseSelectedReplace": true,
  "partialSaveKeepsDraft": true,
  "conflictFocused": true
}
```

A separate browser check changed the file outside Studio while the confirmation was open, then dropped the successful save response after the user reviewed the conflict. The editor preserved the draft, queried the receipt once and issued no duplicate write or game launch. English and Japanese review dialogs, a 760 × 540 viewport and BOM with CRLF were exercised. A 10,100-line CRLF example retained line 7,988 through a lost reply and an interrupted first receipt check. Explicit verification found the save. Restoring the previous file through review recovered the exact bytes.

The two-script pass used **Ctrl+Shift+F** and whole-word search to find three occurrences in two broken scripts. Two checked calls became verified drafts. Undoing the replacement restored the pre-existing tabs. Applying the same selection manually kept the third occurrence in a comment. **Ctrl+S** offered a single-file save. **Ctrl+Shift+S** reviewed both files, the game ran successfully and reviewing the undo set recovered the pre-save fingerprint.

Additional interactive checks covered unsaved background tabs, cursor and selection restoration through image inspection, cross-file search over drafts, single-file save with a pending second tab, external disk comparison for a batch, one lost batch acknowledgement and a cancelled recovery. The lost reply yielded one apply request, one receipt read and no automatic run. A separate interrupted three-file save exposed the affected paths, blocked on an external edit and recovered after the original was restored. Read-only search selected the exact occurrence. A three-region comparison cycled in both directions.

An additional browser pass checked the 32-file selection budget, selected 500 of 540 matches, verified that the other 40 survived, and dropped a late response after cancellation. A synthetic 1,203-file tree (8,131,098 bytes) produced the same ordered results and digest with sequential and four-file reads. Five alternating warm runs for a late match had local medians of 218 ms and 78 ms respectively. These measurements describe one machine and fixture. The automated close test blocks four reads and checks that closing drains every file handle.

## Desktop scope

A local Tauri debug build with separate settings opened a disposable copy of an existing project through the native picker. The editor followed a deliberately broken initializer to the correct line. Cancelling the [desktop close prompt](../../../scripts/tests/desktop-close.test.mjs) retained the draft. **Ctrl+S** displayed the comparison. **Save and run** restored the exact script bytes, opened the game and allowed a full local round to finish. Both **Stop preview** and closing the preview during a later run removed the game window and private copy. No original project content is included in this record.

A second disposable desktop project contained 826 indexed files, 122 scripts and six scenes. Two deliberately invalid declarations produced a failed import. Search found both scripts. Tab changes, a cancelled close and review of the two diffs kept the edits intact. **Save and run** restored both scripts byte for byte, launched the project and reached its home screen. Stopping the preview removed the private run copy. The original project fingerprint stayed unchanged. An incremental Cargo check also rebuilt the Library after adding and removing a generated language module.

A virtual desktop without a working audio endpoint reported an ALSA initialization error and Godot fell back to its dummy driver. The viewer retained this error. Check the host audio endpoint before interpreting a failed preview. No audio fidelity, installed package, platform-service, mobile, custom editor build or large-project performance claim follows from these checks.
