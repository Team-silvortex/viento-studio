# Source conflicts and the next save

Linux x86_64 · 2026-12-29 · working tree based on `375bff3f` (0.4.5)

This check follows [source draft editing](../source-draft-roundtrip/README.md) through a second editor's save, comparison, another save and undo. It used disposable source folders and the synthetic Twilight Station project.

## Reproduction

1. Leave a clean README open. Replace a name in a Rust file and a TOML file using a reviewed Lese selection. Open **Review all**.
2. Add a file that sorts before both paths. Externally save the exact Rust draft and a different TOML version. Confirm the old save. Studio refuses it.
3. Open **Compare with disk**. Change the Rust file again while the dialog is open. Choose **Keep draft against this version**.

Before the fix, the comparison selected a fictitious change on line 5 of a four-line file. Accepting it cleared the Rust draft's unsaved marker even though disk now held different bytes. It also dropped the clean README. The original disk file was never overwritten by the comparison.

The [browser regression](../../../scripts/tests/helpers/source-conflicts.mjs) now checks the following results.

| Case | Observed result |
| --- | --- |
| One exact match, one conflict | The TOML conflict opens first. The Rust file reads **Matches disk** and has no empty diff. |
| Cancel or change a file again before confirmation | The original revision and both dirty tabs remain. The user can compare again. |
| Invalid UTF-8 or missing draft target | The notice identifies the relative path. Restoring the file makes a retry possible without discarding drafts. |
| Accept a current comparison | The clean README remains open. An externally changed clean tab shows the new text. Only the different TOML draft needs saving. |
| All drafts match | Confirming the comparison writes nothing. The file keeps its inode. The Rust VM subsequently observes the README at its new index. |
| CRLF and LF change positions outside the text diff | The dialog reports two differences starting at line 2. Saving and then reviewing and confirming undo restores the exact external bytes. |

## Authority and limits

The [portable tab model](../../../engine/source-workspace.mjs) captures the draft revision and maps paths into the inspected index. The [editor](../../../web/source-workspace/edit.js) obtains a fresh inspection on confirmation. A different snapshot or draft revision retires the displayed comparison before it can replace live tabs. The successful path adopts the new review ID. Clean tabs absent from the index or no longer readable as text are omitted. An unreadable dirty tab blocks the entire update.

The second inspection reads the indexed tree again. It gives a point-in-time comparison and holds no write lock across the dialog. A later change still has to pass the ordinary host checks at review and publication. Authors merge wanted edits themselves. The [CLI](../../../scripts/lib/source-cli.mjs) and [dialog](../../../web/source-workspace/review.js) report line ending differences at shared line numbers, so insertions can shift which breaks are compared.

The [language flow](../../../scripts/tests/source-language-smoke.mjs) lost a successful save reply and the first receipt reply in a temporary page. The author opened and cancelled a matching comparison. The submitted draft stayed locked. One apply and two receipt queries used the same edit ID. The second query verified the result. This exercises current-session recovery only.

The [source folder tests](../../../scripts/tests/source-folder.test.mjs) also cover late draft changes, mismatched file identities, invalid text, a cancelled VM request and denied proposal permission. The editor owns acceptance. Lese retains its existing read and propose grants. No comparison publishes a file or starts a Godot process.

## Local results

| Check | Outcome |
| --- | --- |
| Source, language tools, Godot, translations and module boundaries | 363 passed, zero skips |
| Desktop close and library, Lese workload and field rules | 41 passed, zero skips |
| Portable runtime | 10 scenarios passed |
| Chrome 159.0.8154.112 | Source folder and language workflows passed with the LeseLang 0.5.1 Rust worker, protocol 4 |
| [Godot preview](../../../scripts/tests/godot-preview-smoke.mjs) in Xvfb | Godot 4.5 stable `876b29033` with dummy audio passed diagnostic navigation, stop and edit, conflict handling, partial save, batch undo and confirmed reruns |

A separate in-memory check compared all pairs of zero through four separators chosen from CR, LF and CRLF, with a present or absent UTF-8 signature on each side. All 58,564 comparisons matched the expected counts and first difference. In 5,856 pairs the format labels were identical despite a difference. A pair of 1,000,000-byte inputs reported all 400,000 changed breaks.

## Repeat

Use Node 24.21.0, Bash, the local tools in [Testing](../../TESTING.md#source-language-services), the absolute path of a trusted Godot 4 editor in `VIENTO_GODOT_BIN` and a disposable state directory. Browser checks need local loopback access.

```bash
node --test --test-concurrency=2 \
  scripts/tests/source-{diagnostic*,history,indentation*,language*,location*,position*,reveal,search*}.test.mjs \
  scripts/tests/source-folder.test.mjs scripts/tests/godot-{source-*,preview*}.test.mjs \
  scripts/tests/project-module-boundaries.test.mjs scripts/tests/i18n*.test.mjs
node --test --test-isolation=none scripts/tests/leselang-{workload,field-rule}.test.mjs \
  scripts/tests/desktop-{close,library}.test.mjs
node --experimental-vm-modules scripts/tests/portable-engine-runtime.mjs
export VIENTO_LESELANG_WORKER="$VIENTO_LESELANG_TEST_WORKER"
env -u VIENTO_GODOT_BIN node scripts/tests/source-folder-smoke.mjs /usr/bin/google-chrome
VIENTO_TYPESCRIPT_LIB="$VIENTO_TEST_TYPESCRIPT" node scripts/tests/source-language-smoke.mjs /usr/bin/google-chrome
xvfb-run -a -s '-screen 0 1580x900x24' node scripts/tests/godot-preview-smoke.mjs /usr/bin/google-chrome
```

The tests ran from the checkout. The installed desktop application, other operating systems, real author projects and model services were outside this run.
