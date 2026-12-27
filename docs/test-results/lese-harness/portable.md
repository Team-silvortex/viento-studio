# Field suggestions in a prepared desktop runtime

[Host contract](../../LESE_HARNESS.md) · [Local browser checks](README.md) · [Recorded results](portable.json)

27 December 2026. Linux x86_64 source after 0.4.2. We compared the development entry point with a separately staged Linux runtime using its bundled Node v24.20.0. All model replies were local. These results cover the host integration and program checks. A production provider and the installed application were outside this comparison.

## What the driver received

We repeated the same `Add 25` goal on a numeric field containing `100`. The first complete reply requested an observation. The second proposed `125`. We grew the [fixture](../../../scripts/tests/fixtures/predecessor/v3.json) by adding registered sibling documents with unrelated text. The added documents included instruction-like sentences so an accidental inclusion would change the messages.

| Registered objects | Saved World in bytes | First card | Card after observation |
| ---: | ---: | ---: | ---: |
| 2 | 37,747 | 931 | 895 |
| 18 | 127,619 | 931 | 895 |
| 66 | 397,235 | 931 | 895 |
| 130 | 756,723 | 931 | 895 |

Each column measures the UTF-8 length of the corresponding `JSON.stringify` output. **The card hashes matched across all four sizes and both hosts.** The second card no longer offered the read operation. Its short numeric observation used fewer bytes than the removed instructions. A longer field or goal will change the size. This experiment makes no claim about startup time, local World construction cost, model tokens or billing.

Submitting a previous World revision after each expansion stopped the run before the adapter was called. When another editor modified a sibling during the first request, the selection became stale. No second card left the host. The external change and the selected source were both retained.

## What the editor could save

We ran 17 scalar edits in each runtime. Every case compared a complete reply with a stream carrying the same Lese program, including a chunk boundary inside an emoji. Both reviews had to agree before an independent host action could preview and apply the new text. The driver had no save operation.

| Source | Cases | Checks |
| --- | ---: | --- |
| Markdown | 5 | Multilingual name, boolean, 26-digit number, exponent spelling and a 4,096-byte value |
| JSON | 6 | The same cases plus an embedded quote and newline |
| YAML | 6 | The same six cases with retained inline comment and spacing |

Each script used its own disposable fixture. The initial object started with a name, a numeric field and a boolean. The structured variants also updated the registration to point at the matching file extension. Checks compared the anticipated bytes, BOM and line endings, the revised World and the value from a new reader. The nine other fixture files remained intact. An additional 4,097-byte replacement per format was refused after one request with correction enabled. It caused no write.

## What shipped in the test directory

The prepared runtime contained **1,455 files** and 15,072,034 bytes. Its SHA-256 inventory, the worker identity and the individual field receipts are in the [record](portable.json). The ordinary CLI example produced byte-identical output in both environments.

For the additional browser run we copied all 1,455 runtime files to a new directory and added sixteen smoke-test files and a test-only parser under `scripts/tests`. The application files were compared before and after the run. The standalone staging directory contained no fixture driver. The browser used the prepared host, local Rust worker and a test startup module on one reload. It rechecked a dropped save acknowledgement and independently recovered the same saved value of `134`. The later field suggestion of `159` ended in the draft.
