# Language services for source folders and Godot projects

On Linux, starting with Studio 0.4.2, **Library → Open source folder** and **Library → Open Godot project** use the same language panel. Select an indexed file and choose **ƒ** next to **Find in files**. The panel displays the provider and the actions available for the current file. Opening a folder alone starts no language tools.

## Try it with no tools installed

1. Open a folder containing two GDScript files. Put `func depart():` in one and call `depart()` in the other. A [Godot project](GODOT_PROJECT_PREVIEW.md) also works.
2. Select the declaration file and press **Ctrl+Shift+O**. Select the function in the outline to highlight its exact name.
3. In the other file, place the caret on the call. **F12** follows a single match. **Go to definition** lists candidates so you can choose a location. **Alt+Left** returns to the caller. Edit the other tab's declaration and try again before saving.
4. Select a JSON file. **Ctrl+Shift+M** checks syntax. Click a diagnostic to visit its source range. **Preview formatting** shows a suggested change. Choose **Use in draft** to try it, then **Undo formatting** to restore the previous draft before editing further. **Ctrl+S** opens the ordinary [save review](SOURCE_WORKSPACE.md#try-a-two-file-change).
5. Choose **Cancel** or press **Escape** during analysis. Editing, refreshing, navigating away or closing the session also retires pending work. Moving the caret retires an automatic jump.

You can follow several diagnostics in one file without rerunning the tool. Switching files or failing to load the selected file clears the previous results. If formatting restores the saved text, **Undo formatting** still recovers your handwritten draft after a tab switch. You can open and close other unmodified tabs without losing undo. Closing the formatted tab ends that undo.

Only reviewing and confirming a save publishes changes. Read-only sessions still support inspection and navigation. A saved-only [Lese proposal](LESELANG_CONTROL.md#inspect-a-language-result) is available from the formatting preview when there are no dirty tabs. If the Lese worker is missing, the manual preview stays available.

## What each provider understands

| Provider | Input | Actions | Scope |
| --- | --- | --- | --- |
| Declaration index, built in | GDScript, Rust, Python, Lese, JS and TS families | Outline and name lookup | Line-based declaration patterns. May miss declarations or match text in multiline comments or strings. No scope or type resolution. |
| JSON, built in | `.json` | Syntax and formatting | Strict JSON. Preserves token spelling, escapes, duplicate keys and large numeric literals. |
| TypeScript, optional | `.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, `.cjs` | Outline, definition, diagnostics and formatting | A virtual project of indexed scripts and the compiler's bundled standard types. No automatic package loading, plugins or `tsconfig.json`. |
| rust-analyzer, optional | `.rs` | Outline, definition and pull diagnostics | A [non-Cargo project](https://rust-analyzer.github.io/book/non_cargo_based_projects.html) with one synthetic Rust 2021 crate. The root is the first of `src/lib.rs`, `src/main.rs`, `lib.rs`, `main.rs` or the selected document. No Cargo workspace, procedural macros, build scripts or cargo check. |
| clangd, optional | `.c`, `.cc`, `.cpp`, `.h`, `.hpp` | Outline, definition, diagnostics and formatting | Header and source mirror using fallback flags. Studio supplies no compilation database or per-project configuration. |

Optional providers take precedence for the actions they implement. A tool failure is shown as a failure. A successful empty diagnostic report covers only that tool's current inputs. The GDScript index does not contact a running Godot editor. Engine import, execution, job logs and runtime errors stay under the Godot project controls.

## Opt into local tools

Set only the absolute paths you trust in the process that starts the host. Use the TypeScript compiler library and standalone server binaries. Restart the host to pick up changes. For example, in a Linux shell you can enable one or more of these before opening the editor.

```sh
export VIENTO_TYPESCRIPT_LIB=/opt/typescript/lib/typescript.js
export VIENTO_RUST_ANALYZER=/opt/tools/rust-analyzer
export VIENTO_CLANGD=/opt/llvm/bin/clangd
npm run source:open -- --folder /work/sources
```

These examples are placeholders for your own installations. The [Godot CLI](GODOT_PROJECT_PREVIEW.md) uses the same settings. A desktop shortcut may have a different environment from your terminal. Studio does not install tools or discover executable paths in a project. A configured tool runs under your account and may process unsaved source. The isolated input directories and filtered environment do not sandbox external programs. Use trusted tools and source trees.

## Inspect saved files from the CLI

```sh
root=/work/sources
snapshot=$(node scripts/source-folder.mjs --folder "$root" --command inspect | node -p 'JSON.parse(require("fs").readFileSync(0, "utf8")).snapshotId')
node scripts/source-folder.mjs --folder "$root" --command language \
  --expected-snapshot "$snapshot" --file src/main.rs --action definition --line 2 --column 15
```

Replace the file and caret with an identifier in your tree. Choose `symbols`, `definition`, `diagnostics` or `format`. Positions default to line 1, column 1. The same options work with `scripts/godot-preview.mjs --project /work/game/project.godot`. The formatting command returns proposed text without saving. Capture its output outside the source tree if needed. Run `inspect` again if a source changed.

## Provider and host contract

The [portable contract](../engine/source-language.mjs) resolves a file extension and action. A provider declares an ID, extension-to-language mapping, actions, the subset needing related files, and `analyze({ action, document, documents, offset, signal })`. [Host composition](../scripts/adapters/node-languages.mjs) registers providers once. A new carrier can use the same rules with its own implementations.

- A document has an index, relative path, `viento-source://` URI scoped to the review, language ID, version digest of the exact UTF-8 bytes and display text. Display text omits one initial signature and normalizes line endings to LF. Internal provider offsets count UTF-16 units. Public ranges have one-based lines and columns with an exclusive end.
- For locations, return `{ items: [{ index, start, end, label }] }`. Diagnostics also carry a severity. Formatting returns `{ edits: [{ start, end, text }] }` against the current document. The host rejects unknown documents, invalid boundaries, overlapping changes and extra edit fields. There is no provider write port.
- [Standard I/O adapters](../scripts/adapters/stdio-language.mjs) use a subset of [LSP 3.17](https://microsoft.github.io/language-server-protocol/specifications/lsp/3.17/specification/). They translate positions to zero-based UTF-16, map mirrored file URIs back to indexed documents, decline server-initiated requests to apply edits and discard external definition targets. One query owns one server, one version of the open document and a private temporary tree. Shutdown drains before slot reuse. A compiler worker handles TypeScript separately.
- The authenticated source host exposes the capability table on `GET project`. Relative to `/api/workspace/` or `/api/godot/`, `POST language` takes `reviewId`, `snapshotId`, nonnegative draft `revision`, `drafts` and an exact `query` with `index`, `action`, `line` and `column`. `POST language/check` replaces `query` with the returned `resultId`. This rechecks the saved snapshot and the exact overlay before navigation or draft handoff. Only the latest result is current. A result ID cannot authorize an edit.
- Budgets are 256 related documents and 8 MiB of input per request, 1 MiB per text buffer, 256 rows with a truncation flag and 4,096 formatting edits. Drafts retain the [workspace limits](SOURCE_WORKSPACE.md#files-and-limits). The UI shortens long formatting excerpts to 4,096 units per side. Review the draft before saving. The host allows one provider call and one successor waiting up to 300 ms for cleanup. The analysis deadline is 15 seconds.

World document authoring, completion, rename, an external editor bridge and persistent language-server sessions are outside this slice. See [test commands](TESTING.md#source-language-services) and [observed results](test-results/language-services/README.md).
