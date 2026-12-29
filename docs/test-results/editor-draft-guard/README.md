# Document conflict and draft checks

On 2026-12-28, the local working tree based on `375bff3fad36e9671a5e9cff06b6e8b3aa5ee942` (0.4.5) was checked on Linux with Node 24.21.0. All author data came from disposable fixtures. No installed app, user project, release or external model service was changed.

## Reproductions

The same seven new editor cases failed their assertions on the unmodified 0.4.5 implementation and passed in the working tree. They are included in the 292 editor and draft checks below.

| Entry point | Before the fix | Verified outcome |
| --- | --- | --- |
| [Save and confirm overwrite](../../../scripts/tests/editor-save.test.mjs) | The editor showed version B and overwrote version C saved during confirmation. | The real Node store refused the second request. C survived on disk. The author retained the draft and the original A lock. A new Save and two confirmations for C produced exactly one publication and one refresh. |
| [Conflict shortcuts](../../../scripts/tests/editor-keyboard.test.mjs) | A modified digit such as Ctrl+1 could select discard and reload. | Modified digits, repeated keys, IME input and keys in a foreground dialog leave the decision alone. Plain Esc cancels. [Language changes](../../../scripts/tests/editor-language.test.mjs) preserve the target and update the warning. |
| [Source and Blocks](../../../scripts/tests/editor-draft.test.mjs) | Clearing a line could combine a preceding CR and a following LF into one break. Two separate edits could also rewrite untouched middle lines. | Saving and reopening keeps the blank line. Aligned unchanged lines retain their delimiters. Line-count changes can still use the document style inside a replaced span. |
| [Fields](../../../scripts/tests/editor-fields.test.mjs) | Opening JSON or YAML with escaped CR or CRLF marked the document dirty. Saving another field rewrote those escapes. | The textarea displays LF while the original scalar survives a row reset, batch undo, a neighboring save and return to Source. |

## Scope and checks

The [save coordinator](../../../engine/editor-save.mjs) checks session and draft identity each time the author confirms. The storage comparison uses the full revision. A second conflict ends the attempt and releases the controls. Existing missing-receipt cases keep the draft and do not automatically retry. The check covers changes visible at the storage comparison. It does not establish exclusion of an independent OS writer between comparison and file replacement.

The [Lese field handoff](../../../engine/workload-fields.mjs) keeps its existing grants and one-use review. Two additional local checks connected the Rust worker to the editor's field port with synthetic replies. After a handwritten author change and one accepted fill, an external edit invalidated the next suggestion. Undo and **Keep draft** retained the handwritten change, the escaped text and the external file in both JSON and YAML. No write permission or new Lese operation was added.

| Local run | Result |
| --- | --- |
| All editor tests and mobile drafts | 292 passed |
| Workload and live field rules with LeseLang 0.5.1, protocol 4 | 23 passed, including denied grants, revocation and cancellation |
| Template rules and sections | 19 passed, one native archive and mobile transfer test skipped |
| Document read cancellation, mobile platform and project templates | 22 passed, two native storage tests skipped |
| Field, media and translation cases selected for offline execution, plus catalogue coverage | 20 and 3 passed |
| Portable engine scenarios and atlas view tests | 10 scenarios passed in the isolated web runtime and 21 view tests passed |
| Source tools, history, search and language services | 264 passed, 7 failed, 3 optional providers skipped |

The seven failures in [source-language-ports](../../../scripts/tests/source-language-ports.test.mjs) also occurred on a clean copy of the same 0.4.5 commit. A standalone Node child using piped standard streams exited without returning its output in this environment. The fixture responded through shell pipes. The affected cases remain unverified here. The optional providers were TypeScript, rust-analyzer and clangd. Native storage and archive examples were unavailable.

An additional delimiter sweep used 108 four-line inputs with LF, CR, CRLF and an optional final break. All 34,560 edits per mode preserved the displayed text on round trip. The HTML event fixture also exercised Save and both overwrite buttons in Chinese, English and Japanese. These were in-process controller checks. Installed WebKit, browser layout, physical keyboards and Android devices were outside the run.

## Reproduce the focused checks

Set `VIENTO_LESELANG_TEST_WORKER` to the absolute path of the [local Rust worker](../../LESELANG_CONTROL.md#prepare-the-local-execution-tool). Run from the repository root with Node 24.

```sh
node --test --test-isolation=none scripts/tests/editor-*.test.mjs scripts/tests/mobile-drafts.test.mjs
node --test --test-isolation=none scripts/tests/leselang-workload.test.mjs scripts/tests/leselang-field-rule.test.mjs
node --test --test-isolation=none scripts/tests/i18n-coverage.test.mjs
```

For the file check, edit a temporary document at A, save B externally and choose **Save changes → Overwrite**. Save C externally while the confirmation is open. Confirm once and verify that C is still on disk and the draft remains editable. Start a fresh save only after comparing the two versions.
