# Document session, save and preview

On 13 December 2026 the 0.3.9 working tree passed the [document workflow checks](../../TESTING.md#mainline-editor-and-lese) on Linux x86_64 with Node 24.21.0 and Chrome 159. The [ownership guide](../../ARCHITECTURE.md#recovery-save-and-preview) describes what runs in the engine and what stays in the host.

## Browser workflows

Each driver opened a disposable project. The [browser record](browser-checks.json.gz) contains all 98 checks, driver paths, selected observations and hashes of the original reports.

| Workflow | Checks | Observation |
| --- | ---: | --- |
| Document editor | 12 | External edits produced three conflicts. A shortcut inside the prompt sent no extra write. Ordinary editing, reload, save and creation preserved the expected files. |
| Saved scene preview | 11 | The scene and its frozen images remained available with runtime execution disabled. |
| Draft preview | 5 | Visible scene changes came from unsaved text with its BOM and CRLF intact. Invalid edits retained the last good picture. |
| Composition preview | 7 | Saved and unsaved recipe previews retained independent inputs. |
| Review across files | 29 | Navigation through filtered diagnostics returned to the original review. |
| Repair and recheck | 8 | The editor resolved four scene issues, including repeated filenames, to a clean plan. |
| Studio startup | 9 | Repeating initialization kept the current selection, draft, feature plan and editor controls. |
| 3D source navigation | 8 | Reordered objects retained exact declaration ranges. Stale input prevented navigation. |
| Lese control | 9 | The trusted Rust worker prepared a proposal. A single explicit Apply changed only the intended character document. |

## Controlled regression checks

The [selected regression](tests.tap.gz) passed 2,755 tests across 206 files with no failures, cancellations or skips. The [505 focused checks](focused.tap.gz) are a subset. The [verification record](verification.json) contains the command, tool hashes and evidence digests. The [inventory](sources.json.gz) records 1,014 checked inputs.

- Recovery retains the draft's original write revision after the catalog gives the file a new row. Discard shows the most recent verified read.
- An unusable revision, a negative response, a different file or a delayed conflict reload cannot replace a newer draft. Reload accepts an equivalent source path with the legacy prefix.
- Repainting the same draft sends status counts to the view without repeating a recovery write.
- A later catalog supersedes an earlier rebuild. A foreign workspace blocks draft preview, composition reads and reindexing. Returning to the original workspace restores access.
- Snapshots of the same baseline share a digest. A rejected digest can be retried. A stale error cannot introduce diagnostic links or re-enable layout editing on the retained picture.

Malformed replies, interrupted reads, native close and startup timing used controlled fixtures. Browser checks used local HTTP and software rendering. This run did not install a desktop package or exercise a physical Android device or hardware GPU. The changes leave the v1 recovery format, document API and Lese operations unchanged.
