# Source editor recovery, selection and Lese drafts

Linux x86_64 · 2026-12-29 · working tree based on `375bff3f` (0.4.5)

Three checks follow the shared source editor across a folder, a Godot project and a language service. All writes used disposable fixtures. The [folder browser test](../../../scripts/tests/source-folder-smoke.mjs) and [navigation checks](../../../scripts/tests/helpers/source-navigation.mjs) exercise the ordinary author controls.

## Interrupted save

The [test writer](../../../scripts/tests/helpers/source-folder.mjs) exits after the first rename of a two-file batch. A second window has an unsaved README. Before the fix, opening a source could report the interruption without offering recovery. A read-only window offered a restore it could never perform.

- A writable window now offers **Review interrupted save** on the failed read. Changing the second file externally disables restoration. Cancelling preserves the external bytes.
- After restoring the expected input and confirming recovery, going back from comparison keeps the README draft and **Compare with disk**. Comparing again succeeds. The original three files match byte for byte.
- In a separate run the browser drops the reply after restoration. A second inspection finds no pending record and reloads the workspace. The host received exactly one restore request. A read-only window showed instructions and sent no restore.

## Find, edit and replace

| Reproduction | Before | Verified |
| --- | --- | --- |
| Click line 3, open Find, get no matches, then suggest a line edit | Suggested line 1 | Line 3 and its original indentation reach the dialog |
| Search for `cue` after an emoji in a UTF-8 BOM file with CRLF and LF | The reader counted two lines and Edit selected a whole line | Reader, editor and file search agree on four occurrences. The second is `CUE` at UTF-16 offset 7 |
| Click line 4 in a 4,100-line file, then find the last line and click line 4,098 | Line 1 or the old search result remained the target | A real pointer click changes the suggestion target and the text selected by Edit. The rendered text has no extra final newline |
| Follow a file search hit with all 32 tabs occupied, close one clean tab and edit | The selection expanded from the match to its whole line | Only the matched digits are selected |

With only the second occurrence checked, `studio.source.propose_replace` produced a draft with `Cue Story cue`. Review showed the BOM and both separator types. **Undo replace** restored the selection and text. The original bytes on disk stayed unchanged.

## Proposal acceptance

With 32 open tabs the editor used to reject the next draft while the Lese panel claimed success. The author can still inspect the saved source. Requesting a line edit at capacity now reports the limit before opening a dialog or dispatching a VM call.

After a tab closed, the test held a fully received, verified `studio.source.propose_line` response and switched back to the author's draft. Navigation cancelled the request. Releasing the bytes left one dirty tab and the original draft intact. A fresh proposal opened the intended second draft. Returning to the author tab cleared the previous file's success message. Neither file was saved.

The shared editor still owns draft admission, review and confirmation. The [Rust VM tests](../../../scripts/tests/source-folder.test.mjs) and [Godot controls](../../../scripts/tests/godot-source-control.test.mjs) retain the existing read and propose grants, including checks for cancellation, changed sources and rejected permissions. The VM has no new write, recovery or execution operation.

## Local results

| Check | Outcome |
| --- | --- |
| Source, language tools, Godot, module boundaries and translations | 364 passed, zero skips |
| Desktop close and library, Lese workloads and field rules | 41 passed, zero skips |
| Portable runtime with isolated web globals | 10 scenarios passed |
| Chrome 159.0.8154.112 and the LeseLang 0.5.1 Rust worker, protocol 4 | Source folder and [language service](../../../scripts/tests/source-language-smoke.mjs) workflows passed, including stale formatting refusal and save receipt lookup |
| [Native Godot project](../../../scripts/tests/godot-preview-smoke.mjs) in Xvfb with dummy audio | Godot 4.5 stable `876b29033` passed diagnostic navigation, stop and edit, Lese repair, confirmed reruns, partial saves and batch undo |

Use Node 24.21.0 and the [local tool setup](../../TESTING.md#source-folders). The [previous comparison run](../source-disk-comparison/README.md#repeat) lists the same test commands. The folder test now includes all three checks. The interruptions are simulated in a separate writer process and the lost or delayed replies are injected only in the temporary browser page.

This run covered the checkout on Linux. It excluded the installed desktop application, other operating systems, real author projects and model providers.
