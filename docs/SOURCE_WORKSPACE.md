# Edit a source folder

On Linux, Studio can open a folder of existing source files directly. No engine, compiler, project import or Lese installation is required for manual editing.

## Choose the right entry

| What you have | Linux Library | Local command | What opens |
| --- | --- | --- | --- |
| Rust, TypeScript, scripts, configuration or notes | **Open source folder** | `npm run source:open -- --folder /work/Northwind` | Source editor with search, draft tabs and reviewed saves |
| A game with `project.godot` | **Open Godot project** | `npm run godot:preview -- --project /work/Station/project.godot` | The same editor with [Godot entry checks, diagnostics and optional execution](GODOT_PROJECT_PREVIEW.md) |
| A Viento project | **Open library** | [Local document service](GETTING_STARTED.md#open-an-existing-workspace-in-a-browser) | The authoring workspace with registered resources, builds and backups |

Start the [desktop host](GETTING_STARTED.md#start-the-desktop-host) for the Library, or use Node.js 24 in the repository root for the commands above. For a browser session, open the URL printed by the command. Keep that URL private. Append `--read-only` to the open command to disable Studio saves and Lese proposals. Closing a browser tab leaves the host running. **Ctrl+C** in the terminal closes it.

Opening a source folder does not add it to recent Viento projects, create metadata, start a build or execute its code. **Saving replaces the selected files in place.** Use a copy to try out the workflow.

## Navigate and check code

**Ctrl+F** finds individual occurrences, including repeats on one line. Type in Find and use **Enter** or **Shift+Enter** to move between them. Close it with **Esc**, the close button or **Find** again. **Esc** also works after tabbing to the arrow buttons. You can now copy the match or choose **Edit source** to edit it. On a host without custom highlights, the reader marks the row until you close Find.

Drag across the text to choose a different passage, even across blank lines. **Edit source** keeps your selection and follows the end you dragged to. Double-click a word to edit it directly. If you extend a query until it no longer matches, editing starts just after the previous match. The current line stays available for line suggestions.

Choose **ƒ** beside **Find in files**. **Ctrl+Shift+O** lists symbols, **F12** follows a definition and **Ctrl+Shift+M** checks the active file where supported. See [language services](LANGUAGE_SERVICES.md) for coverage, optional TypeScript, rust-analyzer and clangd configuration, read-only use and formatting review.

## Try a two-file change

**Source 0.4.7.** Undo and redo belong to the text pane currently being edited. An Undo in an empty Find or file filter leaves the draft alone. Changing files keeps open drafts but can clear native typing history. Redo in the next file must never bring back text or blank lines discarded in the first.

When clearing a file and then entering new lines, Undo can take you back to an empty pane before it restores the old text. In the [keyboard checks](test-results/editor-draft-continuity/README.md#undo-across-views-and-empty-text), Redo restored the first line as well as the following lines. An empty pane can still have a file signature. Check the format indicator before saving.

- **Tab** indents selected lines, including the single line selected by **Edit source**. A selection ending at the start of another line leaves that line alone. **Shift+Tab** removes indentation. Without a selection, **Tab** inserts one indent at the caret.
- After a search misses or you clear the query, the previous search hit is no longer selected for replacement. A different selection you made by hand stays in place.
- If the open text is unchanged, look for the unsaved count on other tabs. Closing a background tab returns focus to your draft. Closing the current tab returns to **Edit source** when available.
- **Undo last save** prepares a draft for review. The previous version may have different line endings or a UTF-8 signature even when the words look identical. Check the format comparison before saving. Switching tabs and reversing a local edit should keep that pending difference.

The [text pane and reader check](../scripts/tests/source-text-input-smoke.mjs) uses in-memory examples. See its [scope and limits](test-results/editor-draft-continuity/README.md).

1. Open a directory containing a Rust declaration and a TOML setting that both mention `SignalLoop`. If a README contains the same name, keep it as a reference. A recognized top-level README opens first when available.
2. Choose **Find in files** or press **Ctrl+Shift+F**. Enter `SignalLoop`, choose **ab** for whole words and press **Enter**. **Aa** enables exact case. **Path contains** filters relative paths without regard to case.
3. Use **F4** and **Shift+F4** to visit matches. Clear the README checkbox. Press **Ctrl+Shift+H**, enter `StoryLoop` and choose **Replace in drafts**. Pressing **Enter** in the replacement field leaves your checked rows alone. Starting a fresh search can select all its matches again. An empty replacement deletes just the checked occurrences. **Undo replace** restores the previous drafts until the next edit.
4. Switch between draft tabs. Each tab keeps its position. **Ctrl+F** searches the active file. **Alt+Left** and **Alt+Right** revisit locations within this index. Manual searches include unsaved text.
5. **Ctrl+S** reviews the current modified draft. If only background tabs have changes, it opens the set. **Ctrl+Shift+S** reviews all changes. Check each path, line range, encoding and before/after text. Return to editing to revise a candidate. Only confirming the save writes the reviewed versions.
6. **Undo last save** loads the previous set into drafts. For a single file, select it first. Review again and confirm to restore the original bytes.

The editor keeps unsaved drafts in window memory and one previous save in the current host session. Save before reloading, closing or switching projects. Returning to the Library keeps the current editor open. The optional [Lese controls](LESELANG_CONTROL.md#inspect-a-source-folder) read saved text and can suggest a line or selected replacements for review.

## Files and limits

- [Recognized names](../engine/source-folder.mjs) include Rust, shader, C-family, Python, JavaScript, TypeScript, HTML, CSS, Lua, GDScript and Lese source, JSON, TOML, YAML, Markdown, plain text and common files such as `Makefile` and `Cargo.lock`.
- The folder reader skips dot names, unsupported files and directories named `build`, `dist`, `exports`, `node_modules`, `target` or `__pycache__`. A directory with `workspace.json`, `.viento` or `project.godot` is treated as a separate project. Select its dedicated entry at the root. A parent folder skips its contents.
- Choose a real directory, below the filesystem root. The Linux host uses `/proc` and `flock`. Links and special files at indexed paths are refused. Saves require owned, writable, single-link regular files. File creation, deletion and renaming are outside this editor.
- The index admits up to 16,384 files, 32,768 visited entries, 32 directory levels, 512 MiB combined and 128 MiB per indexed file. Text buffers have a separate 1 MiB limit. Search skips invalid UTF-8 and counts skipped text. The editor retains the UTF-8 signature and original line endings when replacing text.
- Up to 32 draft tabs and 32 files per save are supported. When all tabs are occupied, **F4** can still show a match in the reader. Close a clean tab, then choose **Edit source** to edit that match or **Suggest line edit** to propose a change to the line. The originals and candidates each have a 4 MiB combined limit. Split larger changes into reviewed batches.
- **Find in files** matches non-overlapping literal text on one line. Text and path filters accept 256 UTF-16 units each. Replacement accepts 4,096. The view stops at 500 matches. Truncated searches and results spanning more than 32 files start unchecked. Narrow the query to inspect later matches.

## Conflicts and recovery

If another editor saves a file, choose **Compare with disk**. The comparison starts with an external change that still differs from your draft. **Matches disk** means the bytes already agree. **Back to editor** keeps the current drafts and their original baselines.

Choose **Keep draft against this version** to recheck the indexed files. If the snapshot changed again, compare again. If a draft's file is missing or unreadable, restore a readable UTF-8 file at the indicated path and retry. The drafts stay open during these checks.

On success, Studio updates the comparison baseline without writing files. It retains readable tabs in order and reloads externally changed clean tabs. Only drafts that still differ need a save. Merge any external changes you want to keep, then review and confirm the remaining edits. See the [conflict checks](test-results/source-disk-comparison/README.md).

After a lost reply, use **Verify saved result**. The editor keeps the submitted draft unchanged while it checks the existing receipt. Formatting and replacement undo stay disabled until you resolve the save. If it succeeded, **Undo last save** puts the previous bytes into a new draft. You can inspect that draft before confirming another save.

When a line begins after a CR and ends with LF, clearing its contents leaves two separate breaks. The editor encodes the empty row with CR followed by CRLF. If you refill it before saving and the line endings still align with the saved file, the original LF returns. The [source checks](test-results/source-draft-roundtrip/README.md) include this case across tabs.

In Studio 0.4.7, deleting and restoring whole lines also recovers their original line endings when the restored text matches the saved passage between two unique neighbors, even if an earlier edit moved that passage. Repeated or missing neighbors can leave the original line endings ambiguous. Check the format summary before saving a mixed file.

Each file is replaced by rename under a shared directory lock. Multiple renames can be visible to other applications. Studio stages originals beside the targets and records an in-progress batch under `$XDG_STATE_HOME/io.viento.studio/source-edits` (by default `~/.local/state/io.viento.studio/source-edits`). Godot keeps its existing `godot-edits` records. A failed batch rolls back in reverse order where safe.

When Studio detects an interrupted batch, choose **Review interrupted save** in a writable window for that folder. Inspect the list before choosing **Restore files**. A read-only window can refresh after recovery. If a file or backup changed externally, keep the files and the recovery record intact while reconciling the differences. The host refuses to overwrite a conflicting change.

If the recovery reply is lost, choose **Review interrupted save** again. Studio checks for a remaining record before offering another restore. When the record is gone, it refreshes a clean workspace or offers **Compare with disk** for unsaved drafts. You can return to editing and reopen the comparison later. See the [recovery checks](test-results/source-workspace-sweep/README.md).

## Review from the terminal

Keep candidate files, manifests and command output outside the folder. They can contain source text. The following example uses a complete proposed version of `core/dispatch.rs` and the full IDs from each preceding response.

```sh
FOLDER=/work/Northwind
CANDIDATE=/work/review/dispatch.rs
npm run --silent source:open -- --folder "$FOLDER" --command inspect

BASE='sha256:…'
npm run --silent source:open -- --folder "$FOLDER" --command search \
  --expected-snapshot "$BASE" --query SignalLoop --whole-word
npm run --silent source:open -- --folder "$FOLDER" --command review-edit \
  --expected-snapshot "$BASE" --file core/dispatch.rs --input "$CANDIDATE"
```

Inspect the diff, expected path and next snapshot. A review also compares the line breaks at matching line numbers. When their types differ, the optional `lineEndings` field reports the count, the first one-based line and its `before` and `after` separators. A batch gives this information per file in `changes`. A row insertion can shift line numbers. Check the text diff alongside this count.

To apply that exact candidate, pass the review's full `digest` as `EDIT`.

```sh
EDIT='sha256:…'
npm run --silent source:open -- --folder "$FOLDER" --command apply-edit \
  --expected-snapshot "$BASE" --file core/dispatch.rs --input "$CANDIDATE" --expected-edit "$EDIT"
```

For a batch, use `review-batch` and `apply-batch` with `--input` and omit `--file`. Supply a JSON array of `{"path":"relative/file","content":"entire proposed text"}` objects, or a JSON object with the search response's `query` and `digest`, an explicit array of zero-based match IDs in `selection` and a `replacement` string. The apply command also requires the batch review digest in `--expected-edit`. Changing the input or snapshot requires another review.

For recovery, request `--command inspect-recovery` and check the returned list. Confirm restoration with `--command recover-batch --expected-edit` followed by the recovery digest. Both commands take the original `--folder`. The plain folder host has no run command.

See [architecture](ARCHITECTURE.md#source-workspaces), [verification](test-results/source-workspace/README.md) and [test commands](TESTING.md#source-folders).
