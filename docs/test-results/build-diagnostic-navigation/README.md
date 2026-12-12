# Filter plan problems and step through saved sources

13 December 2026 · Linux x86_64 · Working tree after 0.3.6 · [Editor guide](../../PROJECT_BUILD.md#navigate-filtered-problems) · [Lese guide](../../LESELANG_CONTROL.md#read-navigable-diagnostic-indices)

## Observed workflow

The local editor opened a two-scene assembly with errors in its non-entry member. An ordinary Save removed the speed issue, introduced a size error and left the color issue in place. The native Rust VM and the Problems view agreed on these zero-based indices.

| Change | Matching indices | Fields |
| --- | --- | --- |
| New | 0 | `/actors/0/size` |
| Remaining | 1 | `/actors/0/color` |
| All | 0, 1 | Size, then color |

Chrome combined the change filter with severity and a field search. An empty result disabled both buttons. Global comparison totals stayed intact. After clearing the filters, F8 in the search box selected the size array, Shift+F8 in source wrapped to the color string, and F8 wrapped back. Both source buttons selected the same fields. The checks compared actual textarea selection offsets after CRLF conversion in a file with a BOM, Chinese title and emoji. These steps started no jobs and wrote no files.

A dirty edit blocked the shortcuts without moving the caret. A guarded Save retired the old list. Explicit review kept the assembly and its separate entry scene. A later external change blocked the next submission. Editor harness tests separately checked switching documents, replacement of the host job and changes to the destination before a read completed.

## Evidence

| Record | Result |
| --- | --- |
| [Filtered navigation](mixed.json.gz) | 14 browser checks including Rust VM parity, exact source ranges, both controls and a 390-pixel viewport |
| [Single repair](simple.json.gz) | 9 browser checks with one initial diagnostic and one Save |
| [Godot generation](godot.json.gz) | 8 browser checks including explicit generation of the reviewed assembly snapshot |
| [Editor and matching](ui.tap.gz) | 336 passed, including source guards, wraparound and three interface languages |
| [Native Lese and host](lese.tap.gz) | 94 passed, including expired task IDs, permissions, cancellation and comparison scope |
| [HTTP and other control paths](http.tap.gz) | 102 passed |

No TAP cases were skipped. [Verification metadata](verification.json) records test arguments, tool identities and file hashes. The compressed reports refer to screenshots by name. Screenshots and temporary projects stay outside the repository.

## Reproduce

Use Node 24, Chrome and the prepared protocol 4 Lese worker. Set `VIENTO_LESELANG_WORKER` and `VIENTO_LESELANG_TEST_WORKER` to that worker. Leave `VIENTO_GODOT_BIN` unset for the first two runs.

```sh
node scripts/tests/world-build-repair-smoke.mjs /absolute/path/to/chrome --mixed
node scripts/tests/world-build-repair-smoke.mjs /absolute/path/to/chrome
VIENTO_GODOT_BIN=/absolute/path/to/godot node scripts/tests/world-build-review-smoke.mjs /absolute/path/to/chrome --generate
```

The browser walk used two fields in the same member. Cross-file navigation was exercised in the editor harness. The task read exposes indices only. Localized keyword matching and cursor control belong to the editor. Installed desktop, mobile and Bevy acceptance remain outside this record.
