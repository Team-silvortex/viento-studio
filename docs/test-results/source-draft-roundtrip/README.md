# Source draft review, undo and save

Linux x86_64 · 2026-12-29 · working tree based on `375bff3f` (0.4.5)

The [pipe checks](../language-stdio/README.md) covered transport. This pass followed the result into source tabs, review, publication and recovery. All files came from disposable folders.

## Reproduced and corrected

| Entry point | Before | Observed after the fix |
| --- | --- | --- |
| [Edit or clear a line](../../../engine/source-text.mjs) | Clearing `B` in `A\rB\nC` joined two breaks into one CRLF. The review showed a deleted row. | The candidate is `A\r\r\nC`. Review replaces one row with one empty row. The [CLI test](../../../scripts/tests/source-folder.test.mjs) checked two files, checked originals before confirmation and rejected reuse of the old snapshot. |
| [Refill an unsaved row](../../../web/source-workspace/input.js) | A temporary CRLF remained after a Lese line edit, a tab switch and typing a replacement. | In [Chrome](../../../scripts/tests/source-folder-smoke.mjs) the confirmed file matched the original bytes except for the word. The editor reuses the saved LF only for aligned rows with matching delimiters apart from the protected breaks. A genuine CRLF stays intact. |
| [Undo a format](../../../web/source-workspace/edit.js) | When formatting matched the saved text, switching files hid undo. Closing an unrelated clean tab erased it. The old undo path rebuilt the entire tab set. | Undo restored the handwritten indentation, left `index.ts` open and kept `logic.ts` closed. Closing the formatted file itself retired undo. |
| [Verify a save](../../../scripts/tests/source-language-smoke.mjs) | After the save reply and the first receipt reply were dropped, undo could empty the submitted buffer and prevent a second lookup. | The submitted text stayed visible and locked. One apply and two lookups used the same edit ID. The second lookup recovered the save. **Undo last save** then restored the original to a draft without writing again. |
| [Change the selected file](../../../web/source-workspace/language.js) | A failed UTF-8 read left another file's formatting preview on screen. | The old preview and actions disappeared, including after returning to the original file. Following a diagnostic in the same file kept its result list. |

The lost replies were injected in the temporary page after the local host responded. The test compared the actual file on disk with the submitted draft. It covers an interrupted reply in a live session. It does not establish recovery after a host restart.

## Shared control and scope

The [Rust VM test](../../../scripts/tests/source-language-lese.test.mjs) used the existing file, search and language grants. A one-line edit, a selected replacement and a deterministic formatter each cleared the same two spaces. All three candidates matched. Only review and explicit apply wrote the candidate. The previous version retained its exact bytes. Other checks exercised denied and revoked grants, cancellation, stale reviews and an external save during confirmation. No Lese operation or permission changed.

| Local check | Result |
| --- | --- |
| Source tools, folder, Godot source, module boundaries and Lese | 330 passed, zero skips |
| Document editors and mobile draft logic | 292 passed, zero skips |
| Desktop close and library, translations, Lese workload and field rules | 44 passed, zero skips on the ordinary host. The restricted environment denied a loopback listener. |
| Function atlas, review and source archive | 78 passed, zero skips on the ordinary host |
| Isolated web runtime | 10 scenarios passed |
| Headless Chrome 159.0.8154.112 | Source folder and language flows passed, including the read-only Godot session |

An additional local sweep varied three separators, the final break and the UTF-8 signature over 216 files. It compared displayed text for 102,060 input edits and 102,060 formatter edits, plus 2,592 line and 2,592 literal replacements. All 864 clear-and-refill checks matched the expected raw text.

## Repeat

Use Node 24.21.0 and the [test tool paths](../../TESTING.md#source-language-services). The run used TypeScript 6.0.3, rust-analyzer 0.3.3121, clangd 19.1.2 and the LeseLang 0.5.1 Rust worker with protocol 4. Run from the checkout in Bash with loopback access.

```bash
node --test --test-concurrency=2 \
  scripts/tests/source-{diagnostic*,history,indentation*,language*,location*,position*,reveal,search*}.test.mjs \
  scripts/tests/source-folder.test.mjs scripts/tests/godot-source-*.test.mjs \
  scripts/tests/project-module-boundaries.test.mjs
export VIENTO_LESELANG_WORKER="$VIENTO_LESELANG_TEST_WORKER"
VIENTO_TYPESCRIPT_LIB="$VIENTO_TEST_TYPESCRIPT" node scripts/tests/source-language-smoke.mjs /usr/bin/google-chrome
node scripts/tests/source-folder-smoke.mjs /usr/bin/google-chrome
```

No installed Studio, native Godot editor, physical device or external model service was used.
