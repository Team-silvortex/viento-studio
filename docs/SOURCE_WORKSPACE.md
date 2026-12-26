# Edit a source folder

On Linux, Studio 0.4.2 can open a folder of existing source files directly. No engine, compiler, project import or Lese installation is required for manual editing.

## Choose the right entry

| What you have | Linux Library | Local command | What opens |
| --- | --- | --- | --- |
| Rust, TypeScript, scripts, configuration or notes | **Open source folder** | `npm run source:open -- --folder /work/Northwind` | Source editor with search, draft tabs and reviewed saves |
| A game with `project.godot` | **Open Godot project** | `npm run godot:preview -- --project /work/Station/project.godot` | The same editor with [Godot entry checks, diagnostics and optional execution](GODOT_PROJECT_PREVIEW.md) |
| A Viento project | **Open library** | [Local document service](GETTING_STARTED.md#open-an-existing-workspace-in-a-browser) | The authoring workspace with registered resources, builds and backups |

Start the [desktop host](GETTING_STARTED.md#start-the-desktop-host) for the Library, or use Node.js 24 in the repository root for the commands above. For a browser session, open the URL printed by the command. Keep that URL private. Append `--read-only` to the open command to disable Studio saves and Lese proposals. Closing a browser tab leaves the host running. **Ctrl+C** in the terminal closes it.

Opening a source folder does not add it to recent Viento projects, create metadata, start a build or execute its code. **Saving replaces the selected files in place.** Use a copy to try out the workflow.

## Navigate and check code

Choose **ƒ** beside **Find in files**. **Ctrl+Shift+O** lists symbols, **F12** follows a definition and **Ctrl+Shift+M** checks the active file where supported. See [language services](LANGUAGE_SERVICES.md) for coverage, optional TypeScript, rust-analyzer and clangd configuration, read-only use and formatting review.

## Try a two-file change

1. Open a directory containing a Rust declaration and a TOML setting that both mention `SignalLoop`. If a README contains the same name, keep it as a reference. A recognized top-level README opens first when available.
2. Choose **Find in files** or press **Ctrl+Shift+F**. Enter `SignalLoop`, choose **ab** for whole words and press **Enter**. **Aa** enables exact case. **Path contains** filters relative paths without regard to case.
3. Use **F4** and **Shift+F4** to visit matches. Clear the README checkbox. Press **Ctrl+Shift+H**, enter `StoryLoop` and choose **Replace in drafts**. An empty replacement deletes just the checked occurrences. **Undo replace** restores the previous drafts until the next edit.
4. Switch between draft tabs. Each tab keeps its position. **Ctrl+F** searches the active file. **Alt+Left** and **Alt+Right** revisit locations within this index. Manual searches include unsaved text.
5. **Ctrl+S** reviews the current draft. **Ctrl+Shift+S** reviews all changes. Check each path, line range, encoding and before/after text. Return to editing to revise a candidate. Only confirming the save writes the reviewed versions.
6. **Undo last save** loads the previous set into drafts. For a single file, select it first. Review again and confirm to restore the original bytes.

The editor keeps unsaved drafts in window memory and one previous save in the current host session. Save before reloading, closing or switching projects. Returning to the Library keeps the current editor open. The optional [Lese controls](LESELANG_CONTROL.md#inspect-a-source-folder) read saved text and can suggest a line or selected replacements for review.

## Files and limits

- [Recognized names](../engine/source-folder.mjs) include Rust, shader, C-family, Python, JavaScript, TypeScript, HTML, CSS, Lua, GDScript and Lese source, JSON, TOML, YAML, Markdown, plain text and common files such as `Makefile` and `Cargo.lock`.
- The folder reader skips dot names, unsupported files and directories named `build`, `dist`, `exports`, `node_modules`, `target` or `__pycache__`. A directory with `workspace.json`, `.viento` or `project.godot` is treated as a separate project. Select its dedicated entry at the root. A parent folder skips its contents.
- Choose a real directory, below the filesystem root. The Linux host uses `/proc` and `flock`. Links and special files at indexed paths are refused. Saves require owned, writable, single-link regular files. File creation, deletion and renaming are outside this editor.
- The index admits up to 16,384 files, 32,768 visited entries, 32 directory levels, 512 MiB combined and 128 MiB per indexed file. Text buffers have a separate 1 MiB limit. Search skips invalid UTF-8 and counts skipped text. The editor retains the UTF-8 signature and original line endings when replacing text.
- Up to 32 draft tabs and 32 files per save are supported. The originals and candidates each have a 4 MiB combined limit. Split larger changes into reviewed batches.
- Searches match non-overlapping literal text on one line. Text and path filters accept 256 UTF-16 units each. Replacement accepts 4,096. The view stops at 500 matches. Truncated searches and results spanning more than 32 files start unchecked. Narrow the query to inspect later matches.

## Conflicts and recovery

If another editor saves a file, choose **Compare with disk**. Review external changes before choosing **Keep draft against this version**. That updates the comparison baseline. Merge any wanted changes into the draft yourself and review again. After a lost reply, use **Verify saved result**. The editor checks the existing receipt without resending the write.

Each file is replaced by rename under a shared directory lock. Multiple renames can be visible to other applications. Studio stages originals beside the targets and records an in-progress batch under `$XDG_STATE_HOME/io.viento.studio/source-edits` (by default `~/.local/state/io.viento.studio/source-edits`). Godot keeps its existing `godot-edits` records. A failed batch rolls back in reverse order where safe.

After interruption, reopen the same directory in the same mode with write access. Choose **Review interrupted save**, check the list and choose **Restore files**. If a file or backup changed externally, keep the files and the recovery record intact while reconciling the differences. The host refuses to overwrite a conflicting change.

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

Inspect the diff, expected path and next snapshot. To apply that exact candidate, pass the review's full `digest` as `EDIT`.

```sh
EDIT='sha256:…'
npm run --silent source:open -- --folder "$FOLDER" --command apply-edit \
  --expected-snapshot "$BASE" --file core/dispatch.rs --input "$CANDIDATE" --expected-edit "$EDIT"
```

For a batch, use `review-batch` and `apply-batch` with `--input` and omit `--file`. Supply a JSON array of `{"path":"relative/file","content":"entire proposed text"}` objects, or a JSON object with the search response's `query` and `digest`, an explicit array of zero-based match IDs in `selection` and a `replacement` string. The apply command also requires the batch review digest in `--expected-edit`. Changing the input or snapshot requires another review.

For recovery, request `--command inspect-recovery` and check the returned list. Confirm restoration with `--command recover-batch --expected-edit` followed by the recovery digest. Both commands take the original `--folder`. The plain folder host has no run command.

See [architecture](ARCHITECTURE.md#source-workspaces), [verification](test-results/source-workspace/README.md) and [test commands](TESTING.md#source-folders).
