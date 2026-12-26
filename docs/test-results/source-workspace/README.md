# Source workspace checks

Linux x86_64 working tree after 0.4.1 · 2026-12-26

These checks used disposable source trees. They covered the shared editor through both of its entry points. No user project, installed package or game distribution was needed. See [test commands](../../TESTING.md#source-folders) and the [source guide](../../SOURCE_WORKSPACE.md).

| Path | Exercise | Observed result |
| --- | --- | --- |
| Linux Library → Open source folder | Open a temporary tree with a README, Rust and TOML in a Tauri debug build. Search for a shared name, edit both files, request close, cancel and review each path. | The drafts survived cancellation. The two originals stayed intact until confirmation. The saved Rust text used LF and the TOML text retained CRLF. Closing returned to an empty recent list. |
| [Browser with no engine](../../../scripts/tests/source-folder-smoke.mjs) | Start the folder CLI, change English, Japanese and Chinese settings, navigate results and invoke the real Lese worker on two selected occurrences. | Three indexed files, two drafts. The README stayed unchanged. A delayed F4 response kept focus in the replacement field. Review, save, undo and reload restored the full source fingerprint, including a UTF-8 signature and a missing final newline. |
| [Folder host and CLI](../../../scripts/tests/source-folder.test.mjs) | Inspect managed and nested layouts, change a file after review, interrupt a child writer, restore the batch, and use read-only HTTP and VM scopes. | The host refused an invalid review or conflicting restoration, required explicit recovery and exposed no engine or apply operation to Lese. A saved-file read survived task admission but retired on a refreshed file index. |
| [Godot project](../../../scripts/tests/godot-preview-smoke.mjs) | Run a disposable project with Godot 4.7.2 and the Rust worker. Navigate live errors, edit and review two scripts, select replacements, rerun and undo. | The job remained controllable across reload. The confirmed rerun succeeded. External edits required review. The folder host did not receive the Godot extension. |
| [Module boundaries](../../../scripts/tests/project-module-boundaries.test.mjs) | Traverse imports from the plain folder CLI, shared session, Lese dispatcher and browser entry. | The engine-independent paths stayed separate from engine execution, project builds and task output. Godot used the same session and browser shell. |

A second desktop pass opened a minimal Godot project through the same Library, searched for a marker in its script and cancelled closing with an unsaved replacement. **Save and run** printed the replacement marker in the Godot 4.7.2 console. Only the selected script changed in the original tree.

A separate local check used 1,024 disposable Rust files. A broad query stopped at 500 results. Cancelling a search left the session usable. A path filter selected 32 files for one confirmed save. After opening the directory read-only, all 1,024 files matched the expected bytes. This check describes one sample and carries no performance guarantee.

The browser run used Chrome 159 and the local Lese protocol 4 worker. The desktop check exercised manual editing. These checks make no claim about installers, Android, other operating systems, language servers, new-file creation or interruption of every possible filesystem operation. A multi-file save remains a series of recoverable file replacements.
