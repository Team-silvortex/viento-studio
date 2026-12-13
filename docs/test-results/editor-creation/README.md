# Document creation and input modes

On 13 December 2026 the 0.3.9 working tree passed the [editor checks](../../TESTING.md#mainline-editor-and-lese) on Linux x86_64 with Node 24.21.0 and Chrome 159. The [architecture guide](../../ARCHITECTURE.md#document-creation-and-input-modes) describes which parts of the workflow run independently of the page.

## Creating and reopening a character

The [browser driver](../../../scripts/tests/editor-creation-smoke.mjs) used the editor on a temporary copy of the scene behavior example. The test added a character template with a byte order mark, CRLF line endings and trailing spaces.

| Action | Observed result |
| --- | --- |
| Open a script and choose **New** | The editor suggested the script directory and a text filename. |
| Choose the character type | The editor loaded the project Markdown template and changed the proposed path. |
| Enter an invalid path and attempt both saves | Neither the keyboard shortcut nor the toolbar caused a write. Correcting the filename enabled Save. |
| Edit a field and decline the next type change | The path and field draft survived. The source reflected only the intended edit. |
| Save without typing an extension | The editor created `documents/characters/draft-journey.md` and registered it once. |
| Reload, edit a paragraph and edit a field | Both changes appeared in the source before a second save. |
| Save again | The request used the revision of the created file. The byte order mark, line endings, trailing spaces and unrelated files were intact. |

The [browser record](browser-checks.json.gz) contains 119 checks across 12 workflows. It includes the two template reads, two field requests, the confirmation and both writes. Neither save forced an overwrite. The separate Lese workflow confirmed one Apply through the Rust worker.

## Regression checks

The [regression run](tests.tap.gz) passed 2,937 tests across 228 files with no failures, cancellations or skips. The [focused run](focused.tap.gz) covers 400 of those tests. Controlled reads exercised interrupted template loading, changes of target while loading fields and draft recovery. Scene tools can read the source while the field view is unavailable. Saving through that view requires a working validator. The Rust worker tests also covered stale source revisions, denied reads and cancellation.

The [verification record](verification.json) includes the command and evidence digests. The [inventory](sources.json.gz) records 1,064 input hashes. The browser used a local project service. This run did not exercise an installed desktop application or an Android device.
