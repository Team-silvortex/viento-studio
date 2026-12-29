# Edit and run an existing Godot 4 project

Open an existing Godot 4 project from the Linux Library or a local browser session. Follow a reported error into source, review the fix and rerun from the same window. Playing requires a local graphical session.

**Saving changes the selected project.** Check the paths in the review before confirming a file or a batch. **Running uses a temporary copy.** Open a spare copy or use `--read-only` if you only want to explore.

This window uses the [shared source workspace](SOURCE_WORKSPACE.md). The Godot adapter supplies scene and UID resolution, configuration shortcuts, diagnostics, trust confirmation and execution. For independent source trees, choose **Open source folder** in the Library.

**ƒ** opens the shared [language services panel](LANGUAGE_SERVICES.md). Use **Ctrl+Shift+O** to list GDScript declarations and **F12** to find a declaration by name, including unsaved changes. The index can show multiple candidates. It does not launch Godot or type-check scripts. Use the existing preview controls for engine diagnostics.

## Open and run

1. Close any open Studio editor. In the desktop **Library**, choose **Open Godot project** and select the project's `project.godot` file.
2. If the host has no configured editor, select a trusted **Godot 4 editor executable** outside the project. Cancel the executable picker to browse only. A launcher can set [VIENTO_GODOT_BIN](GODOT_TOOLCHAIN.md) in advance.
3. Review the main scene, inspect **Project settings** and filter **Project files** by name, path or kind. Choose **Find** or press **Ctrl+F** to search the open file. Press **Enter** or **Shift+Enter** to move between individual occurrences, including repeats on a line.
4. Choose **Run project**. Confirm the name, entry scene and short snapshot ID. Choose **Trust and run** only for a project you trust. Import can execute editor plugins before the game window opens.
5. Watch **Output** and **Problems**. Studio follows the first linked error, even when a game stays open after a runtime error. Choosing another file or output tab takes priority. Select any linked problem to show its source line. **F8** and **Shift+F8** cycle through linked problems, skipping entries without a location. The Lese task reader follows the selected problem index.
6. Close the game window to finish, or choose **Stop preview** to cancel. To run another project, close the preview editor and return to the Library.

In highlighted source, click an indexed `res://` string to follow a scene, script or asset. The configured main-scene UID can also resolve to its scene. Use the header arrows or **Alt+←** and **Alt+→** to return to a file and its previous scroll position and filter. The viewer remembers up to 50 positions within a review. Refreshing clears that history. Dynamic expressions, unrecognized references and very large files shown as plain text remain literal.

**Project code runs with your operating system permissions.** A temporary copy keeps normal imports and saves separate. It cannot prevent scripts or plugins from opening files elsewhere, starting programs or using the network.

The desktop Library can come to the front while a preview is active. The current session can be resumed or closed there. Opening a Godot folder creates no World, recent workspace, lock file, generated build or `.viento` directory in the author's project.

## Repair a problem and rerun

1. Choose **Edit source** or double-click a displayed line. When a game is still active, choose **Stop and edit**. Studio waits for cleanup and opens the selected location if it is still current. The editor selects the target line, including indentation. After a successful **Find**, **Edit source** selects only the match.
2. Edit the text. Use **Tab** and **Shift+Tab** to change indentation, **Ctrl+F** to find text in the draft and **Esc** to return to the match. The footer shows the caret location and file format. During input method composition the editor uses native text and waits for the candidate to be committed before enabling review. You can also ask [Lese for a one-line draft](LESELANG_CONTROL.md#suggest-a-godot-source-change).
3. Press **Ctrl+S** or choose **Review save** for the active draft. Compare the path, affected lines, format and two versions. Arrow controls cycle between separate groups of changed lines when line counts align. Insertions and deletions can show a single range spanning unchanged lines. **Back to editor** keeps the draft.
4. Choose **Save changes** to save this file. Other drafts stay open on the new snapshot. **Save and run** is available when the review covers all unsaved files and a Godot executable is configured. It also confirms the displayed project, entry scene and proposed snapshot for a new run. Studio follows the next linked error. A failed run leaves your saved edits in place.
5. Choose **Undo last save** to load the previous file or batch into drafts. For a single save, select the saved file first. Review and confirm to write back the originals. This one-step history lives only in the host session while the saved snapshot still matches.

## Edit several files

Each file you edit gets a tab. A dot marks unsaved work. The file list, history, search matches and **F8** can move between files without discarding changes. A tab remembers its own selection and scroll position. Asset inspection can leave a modified tab in the background.

- **Ctrl+S** reviews the active modified file. With only background changes, the shortcut opens the set.
- **Ctrl+Shift+S** or **Review all** includes every dirty file. Check the file buttons above the comparison. The highlighted button identifies the current diff. The save button confirms the entire listed set.
- **Review and run** includes all dirty tabs. This also lets a change to a scene UID and its reference in `project.godot` pass entry validation together.
- Open up to 32 tabs. A batch covers up to 32 existing files. The original files and the proposed versions each have a combined limit of 4 MiB. Save smaller groups with **Ctrl+S** if necessary.

### Find in files

1. Press **Ctrl+Shift+F** or choose **Find in files**. Enter literal text and press **Enter**. Use **Aa** for exact case and **ab** for whole words. Letters, combining marks, numbers and connector punctuation count as word characters. **Path contains** filters relative file paths without regard to case.
2. Results include the latest draft in place of its saved text. Choose a row or press **F4** or **Shift+F4** to follow a match. Rows and Unicode code point columns start at one. The host scans indexed text files in path order. Invalid text is skipped and counted. Up to 500 occurrences are shown. A truncated result or a search spanning more than 32 files starts unchecked. Narrow the search to find later occurrences.
3. Select occurrences by row, file or the checkbox above the list. Enter a replacement or leave it empty to delete. **Ctrl+Shift+H** focuses the replacement field once a query is present. The query, path filter and replacement are single lines, limited to 256, 256 and 4,096 UTF-16 units respectively. Matches do not overlap. Dollar signs and backslashes are literal.
4. Choose **Replace in drafts** or **Delete in drafts**. The host rechecks the numbered matches against the query, snapshot and draft contents. A changed selection requires another search. The optional [Ask Lese](LESELANG_CONTROL.md#search-a-godot-project-and-propose-replacements) route works on saved files only.
5. Inspect the staged tabs. **Undo replace** restores the previous draft set before further edits. Review all to save. Searching and filling drafts leave the project unchanged.

### Protect your draft

- **Cancel editing** and the tab close button affect just that tab. Refreshing lists all unsaved files before clearing the workspace. Desktop close checks background drafts and pending operations. A browser may show a leave warning. Unsaved tabs live in memory and a page reload discards them.
- If another editor changed the project, use **Compare with disk** and inspect each affected file. The comparison prioritizes outstanding differences. **Keep draft against this version** rechecks the snapshot and updates the baseline without saving or running the project. If the disk changed again, compare again. Tabs marked **Matches disk** can stay open without another write. Merge wanted external changes before confirming another save. See [conflicts and recovery](SOURCE_WORKSPACE.md#conflicts-and-recovery).
- If the save reply is lost, Studio asks for its receipt once. Use **Verify saved result** if the outcome remains uncertain. Studio never resends the save or launches the game on a recovered reply. If the session ended, reopen the file and compare before saving again.
- With a missing or invalid entry scene, repair the entry externally before opening the project. A proposed change to `project.godot` or a scene UID must still resolve the configured main scene. Godot checks script syntax and behavior on import and execution.

## Start from a terminal

Use Node.js 24 and the [source checkout](../README.md#run-from-source). The host selects both paths. Keep the printed local session URL private.

```sh
export VIENTO_GODOT_BIN=/absolute/path/to/Godot
npm run godot:preview -- --project /work/Station/project.godot
```

Open the printed URL in a browser. Append `--read-only` to the open command to disable Studio saves and Lese proposals. A configured editor can still run the project. The command-line host can edit without an engine. Reloading the page reconnects to the same job. Closing the browser tab leaves the terminal host running. Press **Ctrl+C** in that terminal to stop the host, cancel any active preview and drain its cleanup.

For an explicit command-line run, first inspect the project. This reads the directory without starting the engine. Copy the **full** `snapshotId` from the JSON response into the run command.

```sh
npm run --silent godot:preview -- --command inspect --project /work/Station/project.godot
npm run --silent godot:preview -- --command run --project /work/Station/project.godot \
  --expected-snapshot 'sha256:REPLACE_WITH_THE_REVIEWED_DIGEST'
```

The CLI accepts an explicit `--godot /absolute/path/to/Godot` in place of the environment setting. A run reports its job, diagnostics and bounded log tail. A failed or cancelled command exits with a nonzero status.

### Review and apply a file from the CLI

Keep the candidate **outside** the indexed tree. Use the complete `snapshotId` from `inspect` as `BASE`. The input is the entire proposed UTF-8 file. The review prints changed text, so keep its output private.

```sh
PROJECT=/work/Station/project.godot
CANDIDATE=/work/drafts/start.gd
BASE='sha256:REPLACE_WITH_THE_ORIGINAL_SNAPSHOT'
npm run --silent godot:preview -- --command review-edit --project "$PROJECT" \
  --file scripts/start.gd --input "$CANDIDATE" --expected-snapshot "$BASE"
```

Check the relative path, `changes`, formats, entry scene and `nextSnapshotId`. To confirm that exact replacement, copy the review's full `digest` into `EDIT`.

```sh
EDIT='sha256:REPLACE_WITH_THE_EDIT_DIGEST'
npm run --silent godot:preview -- --command apply-edit --project "$PROJECT" \
  --file scripts/start.gd --input "$CANDIDATE" --expected-snapshot "$BASE" --expected-edit "$EDIT"
```

The CLI reconstructs the review and checks file identity, original snapshot and proposed bytes. Use the **returned** `snapshotId` for a separately confirmed `run`. The CLI exits after each command, so keep a backup for rollback. If the result reports a directory sync warning, verify the saved contents before running.

### Search and review a batch from the CLI

Use the inspected `BASE` and selected `PROJECT` from the single-file example. Keep manifests and output outside the project. They can contain private source text. These examples use `jq` to select two matches after inspecting the listing.

```sh
npm run --silent godot:preview -- --command search --project "$PROJECT" \
  --expected-snapshot "$BASE" --query broken_call --in-path scripts/ --whole-word --match-case > hits.json
jq '{truncated, skipped, hits}' hits.json

# Check that IDs 0 and 1 are the intended calls.
jq '{query, digest, selection: [0, 1], replacement: "print"}' hits.json > batch.json
npm run --silent godot:preview -- --command review-batch --project "$PROJECT" \
  --expected-snapshot "$BASE" --input batch.json > review.json
jq '{files, changes, mainScene, nextSnapshotId, digest}' review.json
```

Alternatively supply a JSON array of `{"path":"scripts/start.gd","content":"…"}` objects with each complete candidate. Paths must exactly match indexed relative names. Each file occurs once. After inspecting the entire review, apply its **review digest**. This differs from the search digest in the selection manifest.

```sh
npm run --silent godot:preview -- --command apply-batch --project "$PROJECT" \
  --expected-snapshot "$BASE" --input batch.json --expected-edit "$(jq -r .digest review.json)"
```

A changed input, replaced file identity or different project snapshot requires a new review. Use the saved snapshot for a separate `run`.

### Recover an interrupted batch

A batch stages replacements and backups beside their targets. Each rename is atomic. External programs can observe intermediate states. While publishing, Studio keeps a per-project recovery record in `$XDG_STATE_HOME/io.viento.studio/godot-edits` (by default `~/.local/state/io.viento.studio/godot-edits`). This private directory must be outside the project. Source bodies stay in the project. Keep the same project location and user state directory until the operation finishes.

If a write fails, Studio rolls back the published files under the same lock. An interruption can leave a pending record. In a writable project window, choose **Review interrupted save**, inspect the file list and choose **Restore files**. If the reply is lost, inspect the record again and [compare any unsaved drafts](SOURCE_WORKSPACE.md#conflicts-and-recovery). The equivalent CLI flow uses a fresh recovery digest.

```sh
npm run --silent godot:preview -- --command inspect-recovery --project "$PROJECT"
npm run --silent godot:preview -- --command recover-batch --project "$PROJECT" \
  --expected-edit 'sha256:REPLACE_WITH_THE_RECOVERY_DIGEST'
```

A pending record blocks a new project scan. An external change stops automatic restoration. Keep a copy of any external work and check the listed original SHA-256 and backup location before manually restoring that file. Review recovery again to finish. Hidden `.viento-*.tmp` files may remain after abrupt termination. Leave them in place until recovery finishes. Keep independent backups.

## What Studio checks

- The Godot 4 configuration must use `config_version=5`. The main scene must resolve to an indexed `res://` scene or a unique `uid://` declared in a text scene header. The viewer reads a small subset of the configuration format. Godot owns import, script compilation and gameplay.
- The scan skips dot-prefixed entries except `.gdignore`, and folders named `build`, `exports` or `node_modules`. Check dependencies on hidden, generated or external files before running. Symbolic links and special files in the scanned set are rejected.
- Studio indexes up to 16,384 files and 32,768 directory entries. Limits include 32 nested directories, 1,024 UTF-8 bytes per relative path, 128 MiB per file and 512 MiB in total. Supported text files up to 1 MiB include `project.godot`, `.gd`, `.gdshader`, `.gdshaderinc`, `.tscn`, `.tres`, `.cs`, `.lese`, `.cfg`, `.gdextension` and `.json`. Other resources show size and digest. Editing text does not install a language toolchain.
- Source edits require valid UTF-8 without NUL characters. The text area preserves an existing BOM, uses the original line ending convention and retains unchanged runs in mixed-ending files. CLI candidates supply their own bytes.
- The Linux writer requires `/proc/self/fd`, `/usr/bin/flock`, writable directories and owner-writable regular files owned by the current user. It rejects hard links and special permission bits. The writer locks the project directory for cooperating writers, verifies the snapshot, original identities and staged files, and preserves groups and ordinary permission bits. Extended attributes and custom ACLs are outside that guarantee. An unrelated program can ignore the advisory lock. Avoid simultaneous writes.
- Directory names, relative file names, sizes and SHA-256 digests identify the reviewed snapshot. Reads recheck the selected file. A confirmed run rechecks the copy before calling the editor. A changed snapshot requires a fresh review. Each confirmation is consumed once. If a reply is lost, check the current job before issuing another command.
- Each run gets a private project copy, user data and cache. Godot verifies its version, imports headlessly, then starts the project's configured game window. Import has two minutes and the window has one hour. Ending the run removes its temporary project, regular preview saves and import cache. Leave space for both the source copy and Godot's generated data.
- The host keeps the latest 32,768 UTF-16 code units and up to 64 engine errors. It links a reported `res://path:line` only to readable files in the reviewed index. A nonzero exit, timeout, excessive output or reported engine error can fail a run. Consult **Problems** even if the game appeared. Audio initialization errors may indicate a missing output device.

## Automation and delivery

The [preview task scope](LESELANG_CONTROL.md#read-an-existing-project-preview) lets Lese read status, logs and indexed problems with the current job ID. The [source scope](LESELANG_CONTROL.md#suggest-a-godot-source-change) reads one file and can propose a line. The [search scope](LESELANG_CONTROL.md#search-a-godot-project-and-propose-replacements) inspects saved matches and proposes one replacement for explicitly selected IDs. The host owns confirmation, publication, recovery and process control. Printed game text cannot publish Studio events.

For Studio-authored scenes, use [Build and run](PROJECT_BUILD.md). Its [generated project catalog](BACKEND_PROJECTS.md), runtime assertions, exports and progress profiles remain independent. Project conversion, player packaging and platform services remain outside this workflow.

See the [verification procedure](TESTING.md#existing-godot-projects) and [local evidence](test-results/godot-project-preview/README.md).
