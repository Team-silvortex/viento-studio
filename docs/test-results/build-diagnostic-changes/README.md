# Compare consecutive plan diagnostics

13 December 2026 · Linux x86_64 · Working tree after 0.3.6 · [Author workflow](../../PROJECT_BUILD.md#compare-consecutive-plan-reports) · [Host-task read](../../LESELANG_CONTROL.md#compare-two-plans-through-lese)

## Three plans for one assembly

The local editor opened a non-entry scene in a two-scene assembly. Each issue had the same diagnostic code, `build_actor_value`. The author changed field values in the ordinary source editor. Each Save preserved the BOM, CRLF, Unicode title and all unrelated author bytes. Only explicit review clicks submitted new plans.

| Step | Current fields in report order | Resolved | Remaining | New |
| --- | --- | --- | --- | --- |
| First plan | Color, speed | No prior report | — | — |
| Fix speed, introduce invalid size | Size, color | Speed | Color | Size |
| Open the new size issue, fix both values | None | Size, color | None | None |

The color error moved from index 0 to 1 and its UTF-16 offset changed. The editor and Rust VM agreed on both comparisons. Old locations had no navigation buttons. Opening the new problem selected the correct current array. After both repairs the assembly still had its distinct entry scene. An external edit prevented another submission without replacing the editor contents or the disk change.

At 390 CSS pixels the comparison fit in Chinese, English and Japanese. Switching languages preserved the expanded historical list, the review heading and the correct return action. A separate explicit Godot generation used the exact reviewed assembly snapshot.

## Evidence

| Record | Result |
| --- | --- |
| [Single repair](simple.json.gz) | 9 browser checks, one guarded Save and one comparison |
| [Mixed repairs](mixed.json.gz) | 10 browser checks, two guarded saves and two comparisons |
| [Generation regression](godot.json.gz) | 8 checks, one explicit Generate action |
| [Matcher, editor and translations](ui.tap.gz) | 322 passed |
| [Host and native Lese](lese.tap.gz) | 90 passed |
| [HTTP and related controls](http.tap.gz) | 102 passed |

[Verification metadata](verification.json) records exact test arguments, worker identity and source and artifact hashes. All three TAP runs finished without skips. Browser records include screenshot names. Screenshots and generated projects remain outside the repository.

## Reproduce

Use Node 24, Chrome and the prepared protocol 4 worker. Set `VIENTO_LESELANG_WORKER` and `VIENTO_LESELANG_TEST_WORKER` to that worker. Leave `VIENTO_GODOT_BIN` unset for both repair runs. Use fresh temporary result directories.

```sh
node scripts/tests/world-build-repair-smoke.mjs /absolute/path/to/chrome
node scripts/tests/world-build-repair-smoke.mjs /absolute/path/to/chrome --mixed
VIENTO_GODOT_BIN=/absolute/path/to/godot node scripts/tests/world-build-review-smoke.mjs /absolute/path/to/chrome --generate
```

Only consecutive complete plans for the same workspace, target and backend are comparable. The task read returns grouped indices. It neither exposes old jobs nor persists author history. Comparisons across generation or runtime jobs, installed desktop, mobile and Bevy acceptance remain outside this evidence.
